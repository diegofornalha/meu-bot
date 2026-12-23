// A cortesia que nasce com o pagamento do Claude Code Compartilhado, de ponta a ponta no site: D1 local com as
// migrações e o handler do Worker chamado direto. A primeira cobrança grava 3 dias de cortesia do add-on, a máquina
// passa a dispensar a conta do Claude própria até lá, a renovação não dá outra, quem já tem cortesia mais longa não
// ganha uma por cima, e o encerramento do add-on pelo admin (reembolso) leva a cortesia junto.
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
const M = "meu-box-compartilhado", CCC = "meu-bot-compartilhado", TOKEN = "p".repeat(40), DIA = 86400000;
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;

test("cortesia ao pagar: a primeira cobrança do Compartilhado dá 3 dias sem conta própria; renovação não; o reembolso a encerra", async () => {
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
    const { assinarJwt } = await import("../dist/sessao-core.js");
    const { CHAVE_HMAC_ABACATEPAY, hmacBase64 } = await import("../dist/pagamento-core.js");
    const { CORTESIA_AO_PAGAR_MOTIVO } = await import("../dist/acesso-core.js");
    const { privateKey } = generateKeyPairSync("ed25519");
    const HMAC = Buffer.from("k".repeat(32)).toString("base64"), SEGREDO = "s".repeat(40);
    const env = { ...px.env, DB, GA_ID: "", SESSAO_HMAC_KEY: HMAC, LICENCA_PRIVATE_KEY: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), ADMIN_BOOTSTRAP_EMAIL: "ninguem@exemplo.com", PROVISIONADOR_TOKEN: TOKEN, ABACATEPAY_KEY: "abc_dev_x", ABACATEPAY_WEBHOOK_SECRET: SEGREDO, ABACATEPAY_ADDONS: JSON.stringify({ [CCC]: { produto: "prod_compartilhado1", centavos: 24900, rotulo: "Claude Code Compartilhado" } }) };
    const agora = new Date().toISOString(), daqui = (d) => new Date(Date.now() + d * DIA).toISOString();
    // 1: admin · 2: paga sem cortesia nenhuma · 3: paga já tendo 30 dias de cortesia do admin
    for (const [n, email] of [[1, "adm@exemplo.com"], [2, "pagou@exemplo.com"], [3, "convidada@exemplo.com"]]) {
      await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4)").bind(id(n), "uid-" + n, email, agora).run();
      await DB.prepare("INSERT INTO licencas (conta_id, plan, status, interval, member_since, expires_at, device_limit, produtos, updated_at, updated_by) VALUES (?1, 'free', 'free', NULL, ?2, NULL, 2, '[]', ?2, 'system')").bind(id(n), agora).run();
    }
    await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('adm@exemplo.com', 'admin', ?1)").bind(agora).run();
    for (const n of [2, 3]) await DB.prepare("INSERT INTO acessos (id, conta_id, maquina, estado, usuario, criado_em, atualizado_em) VALUES (?1, ?2, ?3, 'pronto', ?4, ?5, ?5)").bind(id(n).replace("1111", "3333"), id(n), M, "box-" + n, agora).run();
    await DB.prepare("INSERT INTO cortesias (id, conta_id, tipo, produto, quantidade, inicio, fim, motivo, por, encerrada_em) VALUES (?1, ?2, 'addon', ?3, 1, ?4, ?5, 'convite', 'adm@exemplo.com', NULL)").bind(id(7), id(3), CCC, agora, daqui(30)).run();

    const s = Math.floor(Date.now() / 1000);
    const tok = (n, adm = null) => assinarJwt({ sub: id(n), sid: "s", dev: null, adm, iat: s, exp: s + 3600 }, HMAC);
    const chamar = async (metodo, caminho, corpo, bearer) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { ...(bearer ? { authorization: "Bearer " + bearer } : {}), "content-type": "application/json" }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), env, { waitUntil() {} }); return { status: r.status, corpo: await r.json() }; };
    const regra = async (usuario) => (await chamar("GET", `/provisionador/regras?maquina=${M}`, undefined, TOKEN)).corpo.usuarios[usuario];
    const cortesias = async (n) => (await DB.prepare("SELECT fim, motivo, por, encerrada_em FROM cortesias WHERE conta_id = ?1 ORDER BY inicio").bind(id(n)).all()).results;
    // A AbacatePay de mentira: devolve a página de pagamento ao checkout e confirma o cancelamento da assinatura.
    globalThis.fetch = async (url, init) => (String(url).startsWith("https://api.abacatepay.com/") ? new Response(JSON.stringify({ success: true, data: { id: "bill_teste", url: "https://app.abacatepay.com/pay/bill_teste", status: "CANCELLED" } }), { status: 200, headers: { "content-type": "application/json" } }) : fetchReal(url, init));
    let k = 0;
    const webhook = async ({ evento = "subscription.completed", ref, subs }) => {
      k++;
      const corpo = JSON.stringify({ id: `log_${k}`, event: evento, apiVersion: 2, devMode: true, data: { subscription: { id: subs, amount: 24900, currency: "BRL", method: "CARD", status: "ACTIVE" }, checkout: { id: `bill_${k}`, externalId: ref, frequency: "SUBSCRIPTION" }, payment: { id: `card_${k}`, amount: 24900, paidAmount: 24900, status: "APPROVED", updatedAt: new Date().toISOString() } } });
      const resp = await worker.fetch(new Request("https://api.local/pagamentos/abacatepay", { method: "POST", headers: { "content-type": "application/json", "x-webhook-secret": SEGREDO, "x-webhook-signature": await hmacBase64(CHAVE_HMAC_ABACATEPAY, corpo) }, body: corpo }), env, { waitUntil() {} });
      assert.equal(resp.status, 200);
      return (await DB.prepare("SELECT resultado FROM webhook_eventos WHERE id = ?1").bind(`log_${k}`).first())?.resultado ?? null;
    };
    const checkout = async (n) => {
      const r = await chamar("POST", "/conta/assinatura", { produto: CCC }, await tok(n));
      assert.equal(r.status, 200, r.corpo.erro);
      return (await DB.prepare("SELECT ref FROM pagamento_checkouts WHERE conta_id = ?1 ORDER BY criado_em DESC").bind(id(n)).first()).ref;
    };

    // ---- antes de pagar: quem tem usuário na máquina e nenhuma cortesia é exigido
    assert.deepEqual(await regra("box-2"), { exige: true, cortesiaAte: null });

    // ---- a primeira cobrança: o add-on vale um mês e a cortesia de 3 dias nasce sozinha
    const antes = Date.now();
    const ref2 = await checkout(2);
    let w = await webhook({ ref: ref2, subs: "subs_ccc_2" });
    assert.match(w, /^meu-bot-compartilhado liberado até \S+ · cortesia de 3 dias até \S+$/);
    let cs = await cortesias(2);
    assert.equal(cs.length, 1);
    assert.equal(cs[0].por, "sistema"); assert.equal(cs[0].motivo, CORTESIA_AO_PAGAR_MOTIVO); assert.equal(cs[0].encerrada_em, null);
    const fim = Date.parse(cs[0].fim);
    assert.ok(fim >= antes + 3 * DIA && fim <= Date.now() + 3 * DIA, "3 dias a partir da cobrança");
    assert.deepEqual(await regra("box-2"), { exige: false, cortesiaAte: cs[0].fim }, "a máquina dispensa a conta própria até o fim da cortesia");
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'cortesia.dada' AND conta_id = ?1").bind(id(2)).first()).n, 1);
    // A pessoa vê a cortesia marcada como a do pagamento, sem quem deu nem o motivo; o add-on dela continua o pago.
    let conta = (await chamar("GET", "/conta", undefined, await tok(2))).corpo;
    assert.ok(conta.licenca.produtos.includes(CCC));
    assert.equal(conta.cortesias.length, 1);
    assert.equal(conta.cortesias[0].aoPagar, true); assert.equal(conta.cortesias[0].fim, cs[0].fim);
    assert.equal("por" in conta.cortesias[0] || "motivo" in conta.cortesias[0], false);

    // ---- a renovação não dá outra cortesia
    w = await webhook({ evento: "subscription.renewed", ref: ref2, subs: "subs_ccc_2" });
    assert.match(w, /^meu-bot-compartilhado liberado até \S+$/);
    assert.equal((await cortesias(2)).length, 1);

    // ---- quem já tem cortesia do admin valendo além dos 3 dias paga e não ganha outra por cima
    w = await webhook({ ref: await checkout(3), subs: "subs_ccc_3" });
    assert.match(w, /^meu-bot-compartilhado liberado até \S+$/);
    cs = await cortesias(3);
    assert.equal(cs.length, 1); assert.equal(cs[0].por, "adm@exemplo.com");
    assert.equal("aoPagar" in (await chamar("GET", "/conta", undefined, await tok(3))).corpo.cortesias[0], false, "a cortesia do admin não leva a marca");

    // ---- o admin encerra o add-on pago (reembolso): a cortesia do pagamento sai junto, e a do admin fica
    let r = await chamar("POST", `/admin/contas/${id(2)}/addons/${CCC}/encerrar`, { motivo: "reembolso" }, await tok(1, "admin"));
    assert.equal(r.status, 200, r.corpo.erro);
    cs = await cortesias(2);
    assert.notEqual(cs[0].encerrada_em, null);
    conta = (await chamar("GET", "/conta", undefined, await tok(2))).corpo;
    assert.equal(conta.licenca.produtos.includes(CCC), false, "sem o pago e sem a cortesia, o add-on sai na hora");
    assert.deepEqual(await regra("box-2"), { exige: true, cortesiaAte: null });
    r = await chamar("POST", `/admin/contas/${id(3)}/addons/${CCC}/encerrar`, { motivo: "reembolso" }, await tok(1, "admin"));
    assert.equal(r.status, 200, r.corpo.erro);
    assert.equal((await cortesias(3))[0].encerrada_em, null, "a cortesia dada à mão não é a do pagamento");
    assert.equal((await regra("box-3")).exige, false);
  } finally { globalThis.fetch = fetchReal; await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
