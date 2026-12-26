// A cortesia paga de ponta a ponta no site: D1 local com as migrações e o handler do Worker chamado direto. A pessoa
// digita o e-mail em /cortesia, o site cria o checkout dela (a AbacatePay é simulada) e o `checkout.completed` volta
// com o nosso externalId: a cortesia de 3 dias entra na conta desse e-mail, na hora ou no primeiro login (um login de
// verdade, com o token do Firebase assinado por uma chave do teste). Compra repetida e conta que já paga são avisadas
// antes de pagar; a venda do link de pagamento fixo, que não diz quem pagou, vai para a revisão.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const M = "meu-box-compartilhado", CCC = "meu-bot-compartilhado", PROD = "prod_tresdias1", TOKEN = "p".repeat(40), DIA = 86400000;
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;

test("cortesia paga: o pedido de /cortesia dá os 3 dias à conta do e-mail, na hora ou no primeiro login; repetida e link fixo vão para revisão", async () => {
  const persist = mkdtempSync(join(tmpdir(), "conta-d1-"));
  const { getPlatformProxy } = req("wrangler");
  const px = await getPlatformProxy({ configPath: api + "/wrangler.toml", environment: "staging", persist: { path: persist } });
  const fetchReal = globalThis.fetch;
  try {
    const DB = px.env.DB;
    for (const f of readdirSync(api + "/migrations").sort()) {
      const sql = readFileSync(api + "/migrations/" + f, "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
      for (const st of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(st).run();
    }
    const worker = (await import("../dist/index.js")).default;
    const { assinarJwt, b64url } = await import("../dist/sessao-core.js");
    const { CHAVE_HMAC_ABACATEPAY, hmacBase64 } = await import("../dist/pagamento-core.js");
    const { JWKS_URL } = await import("../dist/firebase.js");
    const { privateKey } = generateKeyPairSync("ed25519");
    const HMAC = Buffer.from("k".repeat(32)).toString("base64"), SEGREDO = "s".repeat(40);
    const semOferta = { ...px.env, DB, GA_ID: "", SESSAO_HMAC_KEY: HMAC, LICENCA_PRIVATE_KEY: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), ADMIN_BOOTSTRAP_EMAIL: "ninguem@exemplo.com", PROVISIONADOR_TOKEN: TOKEN, ABACATEPAY_KEY: "abc_dev_x", ABACATEPAY_WEBHOOK_SECRET: SEGREDO, ABACATEPAY_CORTESIA_PAGA: "", ABACATEPAY_ADDONS: JSON.stringify({ [CCC]: { produto: "prod_compartilhado1", centavos: 24900, rotulo: "Claude Code Compartilhado" } }) };
    const env = { ...semOferta, ABACATEPAY_CORTESIA_PAGA: JSON.stringify({ produto: PROD, addon: CCC, dias: 3, centavos: 297, descontoPix: 100, obrigado: "https://mkt.exemplo.com/obrigado/" }) };
    const agora = new Date().toISOString(), daqui = (d) => new Date(Date.now() + d * DIA).toISOString();
    // 2: já tem conta quando paga · 3: já paga o Compartilhado · (a Nina paga antes de ter conta)
    for (const [n, email] of [[2, "ana@exemplo.com"], [3, "assinante@exemplo.com"]]) {
      await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4)").bind(id(n), "uid-" + n, email, agora).run();
      await DB.prepare("INSERT INTO licencas (conta_id, plan, status, interval, member_since, expires_at, device_limit, produtos, updated_at, updated_by) VALUES (?1, 'free', 'free', NULL, ?2, NULL, 2, '[]', ?2, 'system')").bind(id(n), agora).run();
    }
    await DB.prepare("INSERT INTO acessos (id, conta_id, maquina, estado, usuario, criado_em, atualizado_em) VALUES (?1, ?2, ?3, 'pronto', 'box-2', ?4, ?4)").bind(id(2).replace("1111", "3333"), id(2), M, agora).run();
    await DB.prepare("INSERT INTO addons_pagos (conta_id, produto, assinatura_id, expires_at, atualizado_em) VALUES (?1, ?2, 'subs_3', ?3, ?4)").bind(id(3), CCC, daqui(20), agora).run();

    const s = Math.floor(Date.now() / 1000);
    const tok = (contaId) => assinarJwt({ sub: contaId, sid: "s", dev: null, adm: null, iat: s, exp: s + 3600 }, HMAC);
    const chamar = async (metodo, caminho, corpo, bearer) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { ...(bearer ? { authorization: "Bearer " + bearer } : {}), "content-type": "application/json" }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), env, { waitUntil() {} }); return { status: r.status, corpo: await r.json() }; };
    const regra = async (usuario) => (await chamar("GET", `/provisionador/regras?maquina=${M}`, undefined, TOKEN)).corpo.usuarios[usuario];
    const cortesias = async (contaId) => (await DB.prepare("SELECT produto, fim, motivo, por FROM cortesias WHERE conta_id = ?1 ORDER BY inicio").bind(contaId).all()).results;
    const compras = async (email) => (await DB.prepare("SELECT estado, conta_id, cortesia_id, valor_centavos, detalhe FROM cortesias_pagas WHERE email = ?1 ORDER BY paga_em, id").bind(email).all()).results;
    let k = 0;
    const webhook = async ({ email, pago = 297, itens = [PROD], e = env, devMode = true, status = "PAID", bill = null, ref = null }) => {
      k++;
      const corpo = JSON.stringify({ id: `log_${k}`, event: "checkout.completed", apiVersion: 2, devMode, data: { checkout: { id: bill ?? `bill_${k}`, externalId: ref, amount: 300, paidAmount: pago, items: itens.map((i) => ({ id: i, quantity: 1 })), status, frequency: "ONE_TIME" }, customer: email === null ? { id: "", name: null, email: null, taxId: null } : { id: `cust_cliente${k}`, name: "Quem Pagou", email, taxId: "529.***.247-**" } } });
      const resp = await worker.fetch(new Request("https://api.local/pagamentos/abacatepay", { method: "POST", headers: { "content-type": "application/json", "x-webhook-secret": SEGREDO, "x-webhook-signature": await hmacBase64(CHAVE_HMAC_ABACATEPAY, corpo) }, body: corpo }), e, { waitUntil() {} });
      assert.equal(resp.status, 200);
      return (await DB.prepare("SELECT resultado FROM webhook_eventos WHERE id = ?1").bind(`log_${k}`).first())?.resultado ?? null;
    };

    // ---- sem a oferta no ambiente o evento segue ignorado, e o resultado diz que produto era (para configurar)
    assert.equal(await webhook({ email: "ana@exemplo.com", e: semOferta }), `ignorado: evento checkout.completed não é tratado (itens: ${PROD})`);
    assert.equal(await webhook({ email: "ana@exemplo.com", itens: ["prod_outracoisa1"] }), "ignorado: evento checkout.completed não é tratado (itens: prod_outracoisa1)", "outro produto não é a oferta");
    assert.equal(await webhook({ email: "ana@exemplo.com", devMode: false }), "ignorado: evento real no staging");
    assert.deepEqual(await cortesias(id(2)), []);
    assert.deepEqual(await regra("box-2"), { exige: true, cortesiaAte: null });

    // ---- quem já tem conta: a cortesia de 3 dias entra na hora do pagamento
    const antes = Date.now();
    let w = await webhook({ email: "Ana@Exemplo.com" });
    assert.match(w, /^cortesia de 3 dias de meu-bot-compartilhado até \S+$/);
    let cs = await cortesias(id(2));
    assert.equal(cs.length, 1);
    assert.equal(cs[0].produto, CCC); assert.equal(cs[0].por, "sistema"); assert.equal(cs[0].motivo, `paga na página de vendas: 3 dias por R$ 2,97 (bill_${k})`);
    assert.ok(Date.parse(cs[0].fim) >= antes + 3 * DIA && Date.parse(cs[0].fim) <= Date.now() + 3 * DIA, "3 dias a partir da liberação");
    let conta = (await chamar("GET", "/conta", undefined, await tok(id(2)))).corpo;
    assert.ok(conta.licenca.produtos.includes(CCC), "o add-on vale na conta: o app abre a máquina");
    assert.equal(conta.cortesias[0].fim, cs[0].fim);
    assert.deepEqual(await regra("box-2"), { exige: false, cortesiaAte: cs[0].fim });
    let cp = await compras("ana@exemplo.com");
    assert.equal(cp.length, 1); assert.equal(cp[0].estado, "aplicada"); assert.equal(cp[0].conta_id, id(2)); assert.notEqual(cp[0].cortesia_id, null);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'cortesia.dada' AND conta_id = ?1").bind(id(2)).first()).n, 1);

    // ---- pagar de novo não emenda outros 3 dias: vira pedido de revisão para o admin
    w = await webhook({ email: "ana@exemplo.com" });
    assert.match(w, /^revisar: esta conta já usou a cortesia paga/);
    assert.equal((await cortesias(id(2))).length, 1);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE conta_id = ?1 AND tipo = 'pagamento.revisar'").bind(id(2)).first()).n, 1);
    // ---- quem já paga o Compartilhado, e valor abaixo do combinado: revisão, sem cortesia
    assert.match(await webhook({ email: "assinante@exemplo.com" }), /^revisar: esta conta já paga o add-on/);
    assert.deepEqual(await cortesias(id(3)), []);
    assert.equal(await webhook({ email: "barato@exemplo.com", pago: 100 }), "revisar: cortesia paga: pago 100 centavos, abaixo de 297");
    assert.deepEqual((await compras("barato@exemplo.com")).map((c) => [c.estado, c.conta_id]), [["revisar", null]], "sem conta, a revisão fica só na auditoria");
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'pagamento.revisar' AND conta_id IS NULL AND detalhe LIKE '%barato@exemplo.com%'").first()).n, 1);
    // Valor abaixo com a conta do e-mail existindo: o pedido aparece em Suporte, na conta dela.
    assert.equal(await webhook({ email: "assinante@exemplo.com", pago: 100 }), "revisar: cortesia paga: pago 100 centavos, abaixo de 297");
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE conta_id = ?1 AND tipo = 'pagamento.revisar' AND detalhe LIKE 'cortesia paga: pago 100 centavos%'").bind(id(3)).first()).n, 1);

    // ---- quem paga antes de ter conta: a compra espera, e entra no primeiro login com o e-mail do checkout
    w = await webhook({ email: "nina@exemplo.com" });
    assert.equal(w, "cortesia paga de ni***@exemplo.com esperando o primeiro login");
    assert.deepEqual((await compras("nina@exemplo.com")).map((c) => [c.estado, c.conta_id]), [["pendente", null]]);
    assert.match((await DB.prepare("SELECT detalhe FROM auditoria WHERE acao = 'cortesia-paga.pendente'").first()).detalhe, /^nina@exemplo\.com · meu-bot-compartilhado por 3 dias/, "o admin acha na auditoria quem pagou e ainda não entrou");
    // O login de verdade (POST /sessao): token do Firebase assinado por uma chave do teste, servida no lugar do JWKS do Google.
    const { privateKey: rsa, publicKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    const jwk = await crypto.subtle.exportKey("jwk", publicKey), enc = new TextEncoder();
    globalThis.fetch = async (url, init) => (String(url) === JWKS_URL ? new Response(JSON.stringify({ keys: [{ kid: "k1", kty: "RSA", alg: "RS256", use: "sig", n: jwk.n, e: jwk.e }] }), { status: 200, headers: { "content-type": "application/json" } }) : fetchReal(url, init));
    const entrar = async (uid, email) => {
      const t = Math.floor(Date.now() / 1000);
      const corpo = `${b64url(enc.encode(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" })))}.${b64url(enc.encode(JSON.stringify({ iss: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`, aud: env.FIREBASE_PROJECT_ID, sub: uid, exp: t + 3600, iat: t - 10, auth_time: t - 10, email, email_verified: true, name: "Nina" })))}`;
      const idToken = `${corpo}.${b64url(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", rsa, enc.encode(corpo))))}`;
      return chamar("POST", "/sessao", { idToken, state: "s".repeat(32), challenge: "c".repeat(43), esquema: "meu-bot-compartilhado" });
    };
    // Outra pessoa entrando não leva a compra da Nina.
    let r = await entrar("uid-outra", "outra@exemplo.com");
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal((await compras("nina@exemplo.com"))[0].estado, "pendente");
    const antesDoLogin = Date.now();
    r = await entrar("uid-nina", "nina@exemplo.com");
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const nina = (await DB.prepare("SELECT id FROM contas WHERE email = 'nina@exemplo.com'").first()).id;
    cs = await cortesias(nina);
    assert.equal(cs.length, 1); assert.equal(cs[0].produto, CCC); assert.equal(cs[0].por, "sistema");
    assert.ok(Date.parse(cs[0].fim) >= antesDoLogin + 3 * DIA, "os 3 dias contam do login, não do pagamento");
    cp = await compras("nina@exemplo.com");
    assert.equal(cp[0].estado, "aplicada"); assert.equal(cp[0].conta_id, nina);
    assert.ok((await chamar("GET", "/conta", undefined, await tok(nina))).corpo.licenca.produtos.includes(CCC));
    // Entrar de novo não dá outra.
    assert.equal((await entrar("uid-nina", "nina@exemplo.com")).status, 200);
    assert.equal((await cortesias(nina)).length, 1);

    // ---- o link de pagamento fixo de verdade (os avisos de 23 dez 2026): toda venda chega com o MESMO bill_, status
    // ACTIVE, paidAmount null e customer vazio. Não dá para saber de quem é: revisão, uma por venda, sem cortesia.
    const LINK = { email: null, pago: null, status: "ACTIVE", bill: "bill_linkfixo" };
    assert.equal(await webhook(LINK), "revisar: cortesia paga: venda pelo link fixo, que não diz quem pagou; ache o comprador no painel da AbacatePay e libere à mão");
    assert.match(await webhook(LINK), /^revisar: cortesia paga: venda pelo link fixo/, "a segunda venda do mesmo link é outra venda");
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM cortesias_pagas WHERE checkout_id = 'bill_linkfixo' AND estado = 'revisar' AND valor_centavos = 300 AND email = ''").first()).n, 2, "o valor é o amount da cobrança");
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'pagamento.revisar' AND detalhe LIKE '%link fixo%bill_linkfixo%'").first()).n, 2, "o admin vê cada venda na auditoria");

    // ---- o caminho que libera sozinho: a pessoa digita o e-mail em /cortesia, o site cria o checkout DELA e o aviso
    // de pagamento volta com o nosso externalId. A AbacatePay é simulada; o que o site manda fica em `criados`.
    const SITE = env.SITE_ORIGIN, criados = [], comJwks = globalThis.fetch;
    let abacate = (n) => ({ status: 200, corpo: { data: { id: `bill_site${n}`, url: `https://app.abacatepay.com/pay/bill_site${n}`, amount: 300 }, error: null, success: true } });
    globalThis.fetch = async (url, init) => {
      if (String(url) !== "https://api.abacatepay.com/v2/checkouts/create") return comJwks(url, init);
      criados.push({ corpo: JSON.parse(init.body), auth: init.headers.authorization });
      const r = abacate(criados.length);
      return new Response(JSON.stringify(r.corpo), { status: r.status, headers: { "content-type": "application/json" } });
    };
    let ipN = 0;
    const pedir = async (corpo, { e = env, metodo = "POST", ip = `203.0.113.${++ipN}` } = {}) => { const r = await worker.fetch(new Request(SITE + "/cortesia/checkout", { method: metodo, headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: metodo === "POST" ? JSON.stringify(corpo) : undefined }), e, { waitUntil() {} }); return { status: r.status, corpo: await r.json() }; };
    const pedidoDe = async (email) => (await DB.prepare("SELECT ref, checkout_id FROM cortesia_paga_pedidos WHERE email = ?1 ORDER BY criado_em DESC LIMIT 1").bind(email).first());
    assert.equal((await pedir({ email: "bia@exemplo.com" }, { e: semOferta })).status, 404, "sem a oferta no ambiente não há o que vender");
    assert.equal((await pedir(undefined, { metodo: "GET" })).status, 405);
    for (const ruim of [{}, { email: "" }, { email: "semarroba" }, { email: 7 }]) assert.deepEqual(await pedir(ruim), { status: 400, corpo: { erro: "escreva o e-mail da sua conta Google" } });
    assert.equal(criados.length, 0, "nada foi pedido à AbacatePay até aqui");
    // Quem ainda não tem conta: paga, e a cortesia espera o primeiro login com o e-mail digitado.
    let p = await pedir({ email: " Bia@Exemplo.com " });
    assert.deepEqual(p, { status: 200, corpo: { url: "https://app.abacatepay.com/pay/bill_site1" } });
    let ped = await pedidoDe("bia@exemplo.com");
    assert.match(ped.ref, /^mb_[0-9a-f-]{36}$/); assert.equal(ped.checkout_id, "bill_site1");
    assert.equal(criados[0].auth, "Bearer abc_dev_x");
    assert.deepEqual(criados[0].corpo, { items: [{ id: PROD, quantity: 1 }], methods: ["PIX", "CARD"], externalId: ped.ref, completionUrl: "https://mkt.exemplo.com/obrigado/", returnUrl: `${SITE}/cortesia`, pix: { discount: { kind: "PERCENTAGE", value: 100, stackWithCoupons: false } }, metadata: { produto: "cortesia-paga", addon: CCC } });
    assert.doesNotMatch(JSON.stringify(criados[0].corpo), /bia@/, "o e-mail não vai à AbacatePay");
    assert.equal((await compras("bia@exemplo.com")).length, 0, "pedido sem pagamento não dá nada");
    // O aviso do checkout de uso único: PAID, com o valor pago; quem pagou o Pix pode ser outra pessoa (customer de outro e-mail).
    assert.equal(await webhook({ email: "pagador@exemplo.com", ref: ped.ref, bill: "bill_site1" }), "cortesia paga de bi***@exemplo.com esperando o primeiro login");
    assert.deepEqual((await compras("bia@exemplo.com")).map((c) => [c.estado, c.valor_centavos]), [["pendente", 297]]);
    assert.equal((await compras("pagador@exemplo.com")).length, 0);
    // A recusa é a MESMA frase em todo caso: a rota não tem login e não diz a um estranho o que o e-mail é.
    const RECUSA = { status: 409, corpo: { erro: "este e-mail não pode comprar esta oferta: ela vale uma vez por pessoa e não é para quem já assina o Claude Code Compartilhado. Se você já pagou os 3 dias, baixe o app e entre com ele" } };
    assert.deepEqual(await pedir({ email: "bia@exemplo.com" }), RECUSA, "pagar de novo antes de entrar: avisada antes de pagar");
    assert.equal((await entrar("uid-bia", "bia@exemplo.com")).status, 200);
    const bia = (await DB.prepare("SELECT id FROM contas WHERE email = 'bia@exemplo.com'").first()).id;
    cs = await cortesias(bia);
    assert.equal(cs.length, 1); assert.equal(cs[0].motivo, "paga na página de vendas: 3 dias por R$ 2,97 (bill_site1)");
    assert.ok((await chamar("GET", "/conta", undefined, await tok(bia))).corpo.licenca.produtos.includes(CCC));
    // Quem já tem conta: a cortesia entra na hora do pagamento, mesmo com o customer vazio no aviso.
    assert.equal((await entrar("uid-caio", "caio@exemplo.com")).status, 200);
    const caio = (await DB.prepare("SELECT id FROM contas WHERE email = 'caio@exemplo.com'").first()).id;
    p = await pedir({ email: "caio@exemplo.com" });
    assert.equal(p.status, 200);
    ped = await pedidoDe("caio@exemplo.com");
    assert.match(await webhook({ email: null, pago: 300, ref: ped.ref, bill: ped.checkout_id }), /^cortesia de 3 dias de meu-bot-compartilhado até \S+$/);
    assert.equal((await cortesias(caio)).length, 1);
    // O mesmo aviso de novo (a AbacatePay repete) e um externalId nosso que não é pedido de /cortesia: nada muda.
    assert.equal(await webhook({ email: null, ref: "mb_0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11" }), `ignorado: evento checkout.completed não é tratado (itens: ${PROD})`);
    assert.equal((await cortesias(caio)).length, 1);
    // Avisados ANTES de pagar: quem já usou e quem já assina. Nenhum checkout é criado para eles.
    const antesDasRecusas = criados.length;
    for (const email of ["caio@exemplo.com", "Ana@exemplo.com", "assinante@exemplo.com"]) assert.deepEqual(await pedir({ email }), RECUSA, email);
    assert.equal(criados.length, antesDasRecusas);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM cortesia_paga_pedidos WHERE email IN ('ana@exemplo.com', 'assinante@exemplo.com')").first()).n, 0, "recusa não abre pedido");
    // A AbacatePay recusando, ou devolvendo um valor abaixo do combinado: a pessoa não é mandada a pagar.
    abacate = () => ({ status: 500, corpo: { data: null, error: "boom", success: false } });
    assert.deepEqual(await pedir({ email: "dora@exemplo.com" }), { status: 502, corpo: { erro: "não deu para abrir o pagamento agora; tente de novo em instantes" } });
    abacate = () => ({ status: 200, corpo: { data: { id: "bill_barato", url: "https://app.abacatepay.com/pay/bill_barato", amount: 100 }, error: null, success: true } });
    assert.equal((await pedir({ email: "dora@exemplo.com" })).status, 502, "produto cadastrado por menos que o combinado");
    abacate = () => ({ status: 200, corpo: { data: { id: "bill_fora", url: "https://evil.exemplo/pay", amount: 300 }, error: null, success: true } });
    assert.equal((await pedir({ email: "dora@exemplo.com" })).status, 502, "endereço que não é da AbacatePay");
    globalThis.fetch = async (url, init) => { if (String(url) === "https://api.abacatepay.com/v2/checkouts/create") throw new Error("rede fora"); return comJwks(url, init); };
    assert.deepEqual(await pedir({ email: "dora@exemplo.com" }), { status: 502, corpo: { erro: "o pagamento não respondeu; tente de novo" } });
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM cortesia_paga_pedidos WHERE email = 'dora@exemplo.com'").first()).n, 0, "checkout que não abriu não deixa pedido na tabela");
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM cortesia_paga_pedidos WHERE checkout_id IS NULL").first()).n, 0);
    // Limite por IP por minuto: em 12 pedidos seguidos do mesmo IP, algum cai no limite (a janela pode virar no meio).
    const rajada = []; for (let i = 0; i < 12; i++) rajada.push((await pedir({ email: "x" }, { ip: "198.51.100.7" })).status);
    assert.ok(rajada.includes(429) && rajada[0] === 400, rajada.join(","));

    // ---- a segunda oferta (7 dias do Vídeos, em /cortesia/videos): mesmo caminho, cada compra libera só o seu add-on
    const VID = "meu-bot-video", PV = "prod_semana1", duas = { ...env, ABACATEPAY_CORTESIA_PAGA_VIDEO: JSON.stringify({ produto: PV, addon: VID, dias: 7, centavos: 9603, descontoPix: 100 }) }, semVideo = { ...env, ABACATEPAY_CORTESIA_PAGA_VIDEO: "" };
    criados.length = 0;
    abacate = (n) => ({ status: 200, corpo: { data: { id: `bill_v${n}`, url: `https://app.abacatepay.com/pay/bill_v${n}`, amount: 9700 }, error: null, success: true } });
    globalThis.fetch = async (url, init) => {
      if (String(url) !== "https://api.abacatepay.com/v2/checkouts/create") return comJwks(url, init);
      criados.push(JSON.parse(init.body)); const r = abacate(criados.length); return new Response(JSON.stringify(r.corpo), { status: r.status });
    };
    for (const oferta of ["videos", "outra", "toString", 7, null]) assert.equal((await pedir({ email: "caio@exemplo.com", oferta }, { e: semVideo })).status, 404, `${oferta}: desligada ou desconhecida`);
    assert.equal((await pedir({ email: "caio@exemplo.com", oferta: "videos" }, { e: { ...duas, ABACATEPAY_CORTESIA_PAGA_VIDEO: JSON.stringify({ produto: PV, addon: CCC, dias: 7, centavos: 9603 }) } })).status, 404, "a oferta do Vídeos só vende o Vídeos");
    assert.equal((await pedir({ email: "caio@exemplo.com", oferta: "videos" }, { e: duas })).status, 200, "quem já usou a do Compartilhado pode comprar a do Vídeos");
    assert.deepEqual([criados[0].items[0].id, criados[0].completionUrl, criados[0].returnUrl, criados[0].metadata.addon], [PV, `${SITE}/cortesia/videos?pago=1`, `${SITE}/cortesia/videos`, VID]);
    ped = await pedidoDe("caio@exemplo.com");
    assert.match(await webhook({ email: null, pago: 9603, itens: [PV], ref: ped.ref, bill: ped.checkout_id, e: duas }), /^cortesia de 7 dias de meu-bot-video até \S+$/);
    assert.deepEqual((await cortesias(caio)).map((c) => c.produto), [CCC, VID]);
    assert.equal((await cortesias(caio))[1].motivo, `paga na página de vendas: 7 dias por R$ 96,03 (${ped.checkout_id})`);
    p = await pedir({ email: "caio@exemplo.com", oferta: "videos" }, { e: duas });
    assert.equal(p.status, 409); assert.match(p.corpo.erro, /já assina o meu-bot-video\. Se você já pagou os 7 dias/);
    // Só o Vídeos comprado não libera o Compartilhado.
    assert.equal((await entrar("uid-eva", "eva@exemplo.com")).status, 200);
    const eva = (await DB.prepare("SELECT id FROM contas WHERE email = 'eva@exemplo.com'").first()).id;
    assert.equal((await pedir({ email: "eva@exemplo.com", oferta: "videos" }, { e: duas })).status, 200);
    ped = await pedidoDe("eva@exemplo.com");
    // Pedido de um add-on com o checkout de outro: revisão, sem liberar nada.
    assert.match(await webhook({ email: null, pago: 300, itens: [PROD], ref: ped.ref, e: duas }), /^revisar: cortesia paga: o pedido era de meu-bot-video e o checkout é de meu-bot-compartilhado/);
    assert.deepEqual(await cortesias(eva), []);
    assert.match(await webhook({ email: null, pago: 9603, itens: [PV], ref: ped.ref, e: duas }), /^cortesia de 7 dias de meu-bot-video/);
    const daEva = (await chamar("GET", "/conta", undefined, await tok(eva))).corpo.licenca.produtos;
    assert.ok(daEva.includes(VID) && !daEva.includes(CCC), "libera o Vídeos e só ele");
    // Valor abaixo do combinado: revisão, pela régua da oferta certa.
    assert.equal(await webhook({ email: "barato2@exemplo.com", pago: 297, itens: [PV], e: duas }), "revisar: cortesia paga: pago 297 centavos, abaixo de 9603");
    // As páginas: cada uma com a sua oferta; a do Vídeos desligada é a 404 do site.
    const pag = async (caminho, e) => { const r = await worker.fetch(new Request(SITE + caminho), { ...e, ASSETS: { fetch: async (q) => { const f = new URL(q.url).pathname; try { return new Response(readFileSync(api + "/public" + f, "utf8")); } catch { return new Response(null, { status: 404 }); } } } }, { waitUntil() {} }); return { status: r.status, html: await r.text() }; };
    const c1 = await pag("/cortesia", duas), c2 = await pag("/cortesia/videos", duas);
    assert.ok(c1.html.includes("<h1>3 dias por R$ 3,00</h1>") && c1.html.includes("Claude Code Compartilhado") && !c1.html.includes("meu-bot-video"));
    assert.ok(c2.html.includes("<h1>7 dias por R$ 97,00</h1>") && c2.html.includes('href="/meu-bot-video"') && !c2.html.includes("ompartilhad"));
    assert.equal((await pag("/cortesia/videos", semVideo)).status, 404);
    assert.equal((await pag("/cortesia", semVideo)).html, c1.html, "ligar a do Vídeos não muda a do Compartilhado");

    // ---- compra velha demais (mais de 30 dias esperando) não entra sozinha
    await webhook({ email: "tarde@exemplo.com" });
    await DB.prepare("UPDATE cortesias_pagas SET paga_em = ?1 WHERE email = 'tarde@exemplo.com'").bind(daqui(-31)).run();
    assert.equal((await entrar("uid-tarde", "tarde@exemplo.com")).status, 200);
    assert.equal((await compras("tarde@exemplo.com"))[0].estado, "pendente");
  } finally { globalThis.fetch = fetchReal; await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
