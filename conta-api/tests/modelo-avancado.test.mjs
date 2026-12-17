// O adicional do modelo mais avançado, de ponta a ponta no site: D1 local com as migrações e o handler do Worker chamado
// direto. O checkout só abre para quem tem o Claude Code Compartilhado; o webhook libera o adicional sem pedir
// "Liberar na máquina"; e as regras que o provisionador lê dizem, por usuário da máquina, quem tem o modelo, mas só com
// o adicional à venda no ambiente (o catálogo é o interruptor).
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
const M = "meu-box-compartilhado", CCC = "meu-bot-compartilhado", MODELO = "meu-bot-modelo-avancado", TOKEN = "p".repeat(40);
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;

test("modelo mais avançado: checkout só com o Compartilhado, webhook sem pedido de liberação, e as regras da máquina por usuário", async () => {
  const persist = mkdtempSync(join(tmpdir(), "conta-d1-"));
  const { getPlatformProxy } = req("wrangler");
  const px = await getPlatformProxy({ configPath: api + "/wrangler.toml", environment: "staging", persist: { path: persist } });
  const pedidosAbacate = [], fetchReal = globalThis.fetch;
  try {
    const DB = px.env.DB;
    for (const f of readdirSync(api + "/migrations").sort()) {
      const sql = readFileSync(api + "/migrations/" + f, "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
      for (const st of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(st).run();
    }
    const worker = (await import("../dist/index.js")).default;
    const { assinarJwt } = await import("../dist/sessao-core.js");
    const { CHAVE_HMAC_ABACATEPAY, hmacBase64 } = await import("../dist/pagamento-core.js");
    const { privateKey } = generateKeyPairSync("ed25519");
    const HMAC = Buffer.from("k".repeat(32)).toString("base64"), SEGREDO = "s".repeat(40);
    const SO_CCC = JSON.stringify({ [CCC]: { produto: "prod_compartilhado1", centavos: 24900, rotulo: "Claude Code Compartilhado" } });
    const COM_MODELO = JSON.stringify({ [CCC]: { produto: "prod_compartilhado1", centavos: 24900, rotulo: "Claude Code Compartilhado" }, [MODELO]: { produto: "prod_modeloavancado1", centavos: 9700, rotulo: "Modelo mais avançado" } });
    const base = { ...px.env, DB, GA_ID: "", SESSAO_HMAC_KEY: HMAC, LICENCA_PRIVATE_KEY: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), ADMIN_BOOTSTRAP_EMAIL: "ninguem@exemplo.com", PROVISIONADOR_TOKEN: TOKEN, ABACATEPAY_KEY: "abc_dev_x", ABACATEPAY_WEBHOOK_SECRET: SEGREDO };
    const semVenda = { ...base, ABACATEPAY_ADDONS: SO_CCC }, env = { ...base, ABACATEPAY_ADDONS: COM_MODELO };
    const agora = new Date().toISOString(), futuro = "2099-01-01T00:00:00.000Z", passado = "2020-01-01T00:00:00.000Z";
    // 1: super admin · 2: tem o Compartilhado pago · 3: não tem o Compartilhado · 4: tem o Compartilhado e ainda não tem box
    for (const [n, email] of [[1, "super@exemplo.com"], [2, "pagou@exemplo.com"], [3, "semccc@exemplo.com"], [4, "novo@exemplo.com"]]) {
      await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4)").bind(id(n), "uid-" + n, email, agora).run();
      await DB.prepare("INSERT INTO licencas (conta_id, plan, status, interval, member_since, expires_at, device_limit, produtos, updated_at, updated_by) VALUES (?1, 'free', 'free', NULL, ?2, NULL, 2, '[]', ?2, 'system')").bind(id(n), agora).run();
    }
    await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('super@exemplo.com', 'super', ?1)").bind(agora).run();
    for (const n of [2, 4]) await DB.prepare("INSERT INTO addons_pagos (conta_id, produto, assinatura_id, expires_at, atualizado_em) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id(n), CCC, "subs_ccc_" + n, futuro, agora).run();
    // Os usuários da máquina: o super, quem pagou e (sem box ainda) ninguém mais.
    for (const [n, usuario] of [[1, "box-1"], [2, "box-2"], [3, "box-3"]]) await DB.prepare("INSERT INTO acessos (id, conta_id, maquina, estado, usuario, criado_em, atualizado_em) VALUES (?1, ?2, ?3, 'pronto', ?4, ?5, ?5)").bind(id(n).replace("1111", "3333"), id(n), M, usuario, agora).run();

    const s = Math.floor(Date.now() / 1000);
    const tok = (n) => assinarJwt({ sub: id(n), sid: "s", dev: null, adm: null, iat: s, exp: s + 3600 }, HMAC);
    const chamar = async (e, metodo, caminho, corpo, bearer) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { ...(bearer ? { authorization: "Bearer " + bearer } : {}), "content-type": "application/json" }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), e, { waitUntil() {} }); return { status: r.status, corpo: await r.json() }; };
    const regras = async (e) => (await chamar(e, "GET", `/provisionador/regras?maquina=${M}`, undefined, TOKEN)).corpo.usuarios;
    const modelos = async (e = env) => Object.fromEntries(Object.entries(await regras(e)).map(([u, r]) => [u, r.modeloAvancado]));
    // A AbacatePay de mentira: guarda o que o checkout pediu e devolve uma url de pagamento.
    globalThis.fetch = async (url, init) => { if (!String(url).startsWith("https://api.abacatepay.com/")) return fetchReal(url, init); pedidosAbacate.push(JSON.parse(init.body)); return new Response(JSON.stringify({ data: { id: "bill_teste", url: "https://app.abacatepay.com/pay/bill_teste" } }), { status: 200, headers: { "content-type": "application/json" } }); };

    // ---- o catálogo é o interruptor: sem o adicional à venda, a regra não leva o campo (a máquina não barra ninguém)
    assert.deepEqual(await regras(semVenda), { "box-1": { exige: false, cortesiaAte: null, tiraContas: true }, "box-2": { exige: true, cortesiaAte: null }, "box-3": { exige: true, cortesiaAte: null } });
    assert.deepEqual(await regras({ ...env, ABACATEPAY_KEY: undefined }), await regras(semVenda), "com os pagamentos desligados o adicional não está à venda");
    // ---- à venda: o campo vai para todos; o super admin sempre tem, os demais só com o adicional valendo
    assert.deepEqual(await regras(env), { "box-1": { exige: false, cortesiaAte: null, tiraContas: true, modeloAvancado: true }, "box-2": { exige: true, cortesiaAte: null, modeloAvancado: false }, "box-3": { exige: true, cortesiaAte: null, modeloAvancado: false } });
    assert.doesNotMatch(JSON.stringify(await regras(env)), /@|exemplo|1111-4111/, "nenhum e-mail nem id de conta vai para a máquina");

    // ---- o checkout: fora do catálogo, super admin, sem o Compartilhado, e com ele
    let r = await chamar(semVenda, "POST", "/conta/assinatura", { produto: MODELO }, await tok(2));
    assert.equal(r.status, 400, "fora do catálogo do ambiente não está à venda");
    r = await chamar(env, "POST", "/conta/assinatura", { produto: MODELO }, await tok(1));
    assert.equal(r.status, 409); assert.match(r.corpo.erro, /super admin já tem o Modelo mais avançado/);
    r = await chamar(env, "POST", "/conta/assinatura", { produto: MODELO }, await tok(3));
    assert.equal(r.status, 409, r.corpo.erro); assert.equal(r.corpo.erro, "o Modelo mais avançado vale junto com o Claude Code Compartilhado; contrate-o primeiro");
    assert.equal(pedidosAbacate.length, 0, "a recusa vem antes de falar com a AbacatePay");
    r = await chamar(env, "POST", "/conta/assinatura", { produto: MODELO }, await tok(2));
    assert.equal(r.status, 200, r.corpo.erro); assert.equal(r.corpo.url, "https://app.abacatepay.com/pay/bill_teste");
    assert.equal(pedidosAbacate.at(-1).items[0].id, "prod_modeloavancado1");
    const ck = await DB.prepare("SELECT ref, produto FROM pagamento_checkouts WHERE conta_id = ?1").bind(id(2)).first();
    assert.equal(ck.produto, MODELO);
    // Quem tem o Compartilhado de cortesia também contrata.
    await DB.prepare("INSERT INTO cortesias (id, conta_id, tipo, produto, quantidade, inicio, fim, motivo, por, encerrada_em) VALUES (?1, ?2, 'addon', ?3, 1, ?4, ?5, 'teste', 'super@exemplo.com', NULL)").bind(id(7), id(3), CCC, agora, futuro).run();
    assert.equal((await chamar(env, "POST", "/conta/assinatura", { produto: MODELO }, await tok(3))).status, 200);

    // ---- o webhook: libera o adicional e não abre pedido "Liberar na máquina"
    let n = 0;
    const webhook = async ({ evento = "subscription.completed", ref, subs, pago = 9700 }) => {
      n++;
      const corpo = JSON.stringify({ id: `log_${n}`, event: evento, apiVersion: 2, devMode: true, data: { subscription: { id: subs, amount: 9700, currency: "BRL", method: "CARD", status: "ACTIVE" }, checkout: { id: `bill_${n}`, externalId: ref, frequency: "SUBSCRIPTION" }, payment: { id: `card_${n}`, amount: pago, paidAmount: pago, status: "APPROVED", updatedAt: new Date().toISOString() } } });
      const resp = await worker.fetch(new Request("https://api.local/pagamentos/abacatepay", { method: "POST", headers: { "content-type": "application/json", "x-webhook-secret": SEGREDO, "x-webhook-signature": await hmacBase64(CHAVE_HMAC_ABACATEPAY, corpo) }, body: corpo }), env, { waitUntil() {} });
      return { status: resp.status, resultado: (await DB.prepare("SELECT resultado FROM webhook_eventos WHERE id = ?1").bind(`log_${n}`).first())?.resultado ?? null };
    };
    let w = await webhook({ ref: ck.ref, subs: "subs_modelo_2", pago: 100 });
    assert.match(w.resultado, /^revisar/, "pago abaixo do preço não libera");
    assert.equal((await modelos())["box-2"], false);
    w = await webhook({ ref: ck.ref, subs: "subs_modelo_2" });
    assert.match(w.resultado, /^meu-bot-modelo-avancado liberado até /);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE conta_id = ?1 AND tipo = 'pagamento.liberar'").bind(id(2)).first()).n, 0, "o adicional não tem o passo de liberar na máquina");
    const conta = (await chamar(env, "GET", "/conta", undefined, await tok(2))).corpo;
    assert.ok(conta.licenca.produtos.includes(MODELO) && conta.licenca.produtos.includes(CCC));
    assert.deepEqual(conta.liberacoes, []);
    assert.deepEqual(await modelos(), { "box-1": true, "box-2": true, "box-3": false }, "pago: a regra da máquina passa a dizer que tem");
    r = await chamar(env, "POST", "/conta/assinatura", { produto: MODELO }, await tok(2));
    assert.equal(r.status, 409); assert.match(r.corpo.erro, /já tem uma assinatura ativa do Modelo mais avançado/);
    // Venceu (não renovou): volta a não ter.
    await DB.prepare("UPDATE addons_pagos SET expires_at = ?1 WHERE conta_id = ?2 AND produto = ?3").bind(passado, id(2), MODELO).run();
    assert.equal((await modelos())["box-2"], false);

    // ---- cortesia do adicional: vale enquanto não vence nem é encerrada
    const cortesia = (k, conta_, fim, encerrada = null) => DB.prepare("INSERT INTO cortesias (id, conta_id, tipo, produto, quantidade, inicio, fim, motivo, por, encerrada_em) VALUES (?1, ?2, 'addon', ?3, 1, ?4, ?5, 'teste', 'super@exemplo.com', ?6)").bind(id(k).replace("1111", "5555"), id(conta_), MODELO, agora, fim, encerrada).run();
    await cortesia(1, 2, passado); await cortesia(2, 2, futuro, agora);
    assert.equal((await modelos())["box-2"], false, "cortesia vencida ou encerrada não dá o modelo");
    await cortesia(3, 2, futuro);
    assert.equal((await modelos())["box-2"], true);
    assert.deepEqual((await regras(env))["box-2"], { exige: true, cortesiaAte: null, modeloAvancado: true }, "a cortesia do adicional não dispensa a conta própria no rodízio (essa é a do Compartilhado)");
    await DB.prepare("UPDATE cortesias SET encerrada_em = ?1 WHERE produto = ?2").bind(agora, MODELO).run();
    assert.equal((await modelos())["box-2"], false);

    // ---- concedido pelo admin nos produtos da licença: vale com a licença em dia
    await DB.prepare("UPDATE licencas SET produtos = ?2 WHERE conta_id = ?1").bind(id(3), JSON.stringify(["meu-bot-finance", MODELO])).run();
    assert.equal((await modelos())["box-3"], true);
    await DB.prepare("UPDATE licencas SET plan = 'pro', status = 'expired', expires_at = ?2 WHERE conta_id = ?1").bind(id(3), passado).run();
    assert.equal((await modelos())["box-3"], false, "licença vencida não carrega o que o admin concedeu");
    await DB.prepare("UPDATE licencas SET plan = 'free', status = 'free', expires_at = NULL, produtos = ?2 WHERE conta_id = ?1").bind(id(3), JSON.stringify(["meu-bot-modelo-avancado-x"])).run();
    assert.equal((await modelos())["box-3"], false, "nome parecido não é o adicional");
  } finally { globalThis.fetch = fetchReal; await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
