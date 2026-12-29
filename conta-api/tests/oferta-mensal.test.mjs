// A promoção mensal (28 a 3): a janela no dia de São Paulo, o preço, quem vê, e a compra de ponta a ponta na rota e no
// webhook. Junto, o reajuste do device extra: a renovação de quem assinou por R$ 47 continua valendo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fimDaOferta, lerOfertaMensal, precoNaOferta } from "../dist/oferta-core.js";
import { lerExtras, precoDaCobranca } from "../dist/pagamento-core.js";
import { corpoDoItem } from "../dist/marketplace-pagina.js";
import { itensDoMarketplace } from "../dist/marketplace-core.js";
import { varsDoWrangler } from "../../scripts/release-core.mjs";
import { ofertaDoItem, pedidoAssinar } from "../public/console/plano-core.js";

const api = join(dirname(fileURLToPath(import.meta.url)), ".."), req = createRequire(import.meta.url);
const BRUTO = '{"cupom":"PROMO90","percentual":90,"preco":9700,"deDia":28,"ateDia":3}', O = lerOfertaMensal(BRUTO);
const sp = (t) => Date.parse(`${t}-03:00`);

test("janela: todo mês do dia 28 ao dia 3, no horário de São Paulo", () => {
  const fim = (t) => fimDaOferta(O, sp(t));
  assert.equal(fim("2026-12-27T23:59:59"), null);
  assert.equal(Date.parse(fim("2026-12-28T00:00:00")), sp("2027-01-03T23:59:59"), "vira o ano");
  assert.equal(Date.parse(fim("2027-01-03T23:59:58")), sp("2027-01-03T23:59:59"));
  assert.equal(fim("2027-01-04T00:00:00"), null);
  assert.equal(Date.parse(fim("2027-01-31T22:00:00")), sp("2027-02-03T23:59:59"), "dia 31 em São Paulo, dia 1º em UTC");
  assert.equal(Date.parse(fim("2027-02-28T10:00:00")), sp("2027-03-03T23:59:59"), "fevereiro curto");
  assert.equal(fim("2027-02-15T10:00:00"), null);
});

test("configuração e preço: fora da forma desliga; só o item do preço dela entra", () => {
  assert.equal(precoNaOferta(O, 9700), 970);
  for (const c of [4700, 24900, 99700]) assert.equal(precoNaOferta(O, c), null);
  const com = (x) => lerOfertaMensal(JSON.stringify({ ...JSON.parse(BRUTO), ...x }));
  for (const x of [{ cupom: "" }, { percentual: 100 }, { percentual: "90" }, { deDia: 30 }, { ateDia: 28 }, { preco: 500, percentual: 90 }]) assert.equal(com(x), null, JSON.stringify(x));
  for (const x of [undefined, "", "lixo", "[]", "null"]) assert.equal(lerOfertaMensal(x), null);
  const v = varsDoWrangler(readFileSync(join(api, "wrangler.toml"), "utf8"));
  assert.deepEqual(lerOfertaMensal(v.producao.OFERTA_MENSAL), O); assert.deepEqual(lerOfertaMensal(v.staging.OFERTA_MENSAL), O);
  const pagina = readFileSync(join(api, "public/site/oferta.html"), "utf8");
  assert.match(pagina, /do dia 28 ao dia 3/); assert.match(pagina, /R\$ 9,70/);
});

test("tela: a oferta só no item do preço dela que a conta não assinou; o pedido leva `oferta`, menos no Pix e no cupom", () => {
  const agora = sp("2026-12-29T12:00:00"), of = { cupom: "PROMO90", preco: 9700, precoCentavos: 970, ate: fimDaOferta(O, agora), jaAssinou: ["pro"] };
  assert.deepEqual(ofertaDoItem(of, "extra-device", 9700, agora), { precoCentavos: 970, ate: of.ate, cupom: "PROMO90" });
  assert.equal(ofertaDoItem(of, "pro", 9700, agora), null); assert.equal(ofertaDoItem(of, "meu-bot-finance", 99700, agora), null);
  assert.equal(ofertaDoItem(of, "extra-device", 9700, sp("2027-01-04T00:00:00")), null, "a tela ficou aberta e o prazo acabou");
  assert.equal(ofertaDoItem(null, "pro", 9700, agora), null);
  const o = ofertaDoItem(of, "extra-device", 9700, agora);
  assert.deepEqual(pedidoAssinar("extra-assento", null, false, false, "acme", o), { produto: "extra-assento", org: "acme", oferta: true });
  assert.deepEqual(pedidoAssinar(null, null, false, false, null, o), { oferta: true });
  assert.deepEqual(pedidoAssinar("extra-device", null, true, false, null, o), { produto: "extra-device" });
  assert.deepEqual(pedidoAssinar(null, null, true, false, null, o), {}); assert.deepEqual(pedidoAssinar(null, null, false, true, null, o), { cupom: true });
  assert.deepEqual(pedidoAssinar(null, { precoCentavos: 100 }, false, false, null, o), { promo: true }, "a do primeiro mês por R$ 1 vem antes");
});

test("site: a página do item mostra o primeiro mês só com a promoção aberta", () => {
  const [pro] = itensDoMarketplace({ precoPro: 9700, addons: [], extras: [] });
  assert.doesNotMatch(corpoDoItem(pro), /Primeiro mês/);
  assert.match(corpoDoItem({ ...pro, oferta: { centavos: 970, ate: fimDaOferta(O, sp("2026-12-29T12:00:00")) } }), /Primeiro mês por <strong>R\$ 9,70<\/strong> até 3 de janeiro/);
});

test("reajuste: a renovação aceita o preço antigo; a compra nova, não", () => {
  const extras = lerExtras('{"device":{"produto":"prod_abc12345","centavos":9700,"renovaCentavos":4700,"rotulo":"Device extra"}}');
  const p = (evento, over = {}) => precoDaCobranca({ evento, checkout: { produto: "extra-device", promo: false, ...over }, precoPro: 9700, addons: [], extras, promoCentavos: 100, jaPagou: false });
  assert.equal(p("subscription.renewed"), 4700); assert.equal(p("subscription.completed"), 9700);
  assert.equal(p("subscription.renewed", { cupomCentavos: 970 }), 4700, "o cupom não vale na renovação");
  assert.equal(lerExtras('{"device":{"produto":"prod_abc12345","centavos":4700,"renovaCentavos":9700,"rotulo":"Device extra"}}')[0].renovaCentavos, undefined);
});

test("de ponta a ponta: a conta vê, compra por R$ 9,70, não repete, e fora da janela nada sai com desconto", async () => {
  const persist = mkdtempSync(join(tmpdir(), "conta-d1-")), { getPlatformProxy } = req("wrangler");
  const px = await getPlatformProxy({ configPath: api + "/wrangler.toml", environment: "staging", persist: { path: persist } });
  const relogio = Date.now, fetchReal = globalThis.fetch;
  try {
    const DB = px.env.DB;
    for (const f of readdirSync(api + "/migrations").sort()) {
      const sql = readFileSync(api + "/migrations/" + f, "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
      for (const st of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(st).run();
    }
    const worker = (await import("../dist/index.js")).default, { assinarJwt } = await import("../dist/sessao-core.js"), { CHAVE_HMAC_ABACATEPAY, hmacBase64 } = await import("../dist/pagamento-core.js");
    const { privateKey } = generateKeyPairSync("ed25519"), HMAC = Buffer.from("k".repeat(32)).toString("base64"), SEGREDO = "s".repeat(40);
    const env = { ...px.env, DB, GA_ID: "", ABACATEPAY_KEY: "k", ABACATEPAY_WEBHOOK_SECRET: SEGREDO, OFERTA_MENSAL: BRUTO, ADMIN_BOOTSTRAP_EMAIL: "dona@exemplo.com", SESSAO_HMAC_KEY: HMAC, LICENCA_PRIVATE_KEY: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
      ABACATEPAY_EXTRAS: '{"device":{"produto":"prod_deviceextra1","centavos":9700,"renovaCentavos":4700,"rotulo":"Device extra"}}', ABACATEPAY_ADDONS: '{"meu-bot-statusline":{"produto":"prod_statusline1","centavos":9700,"rotulo":"Status line"},"meu-bot-finance":{"produto":"prod_financas1","centavos":99700,"rotulo":"Finanças"}}' };
    const A = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11", agora = new Date().toISOString();
    await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, 'u', 'ana@exemplo.com', 1, ?2, ?2)").bind(A, agora).run();
    await DB.prepare("INSERT INTO licencas (conta_id, plan, status, interval, member_since, expires_at, device_limit, produtos, updated_at, updated_by) VALUES (?1, 'pro', 'trialing', NULL, ?2, '2099-01-01T00:00:00.000Z', 1, '[]', ?2, 'system')").bind(A, agora).run();
    const em = async (t) => { Date.now = () => sp(t); const s = Math.floor(Date.now() / 1000); tok = await assinarJwt({ sub: A, sid: "s", dev: null, adm: null, iat: s, exp: s + 3600 }, HMAC); };
    let tok = "", n = 0, idNaLoja = "PROMO90"; const criados = [];
    const chamar = async (metodo, caminho, corpo) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), env, { waitUntil() {} }); return { status: r.status, corpo: await r.json().catch(() => ({})) }; };
    const comprar = (corpo) => { return DB.prepare("DELETE FROM limites").run().then(() => chamar("POST", "/conta/assinatura", corpo)); };
    const webhook = async (evento, ref, subs, pago) => {
      n++; const corpo = JSON.stringify({ id: `log_${n}`, event: evento, apiVersion: 2, devMode: true, data: { subscription: { id: subs, amount: 9700, method: "CARD", status: "ACTIVE" }, checkout: { id: `bill_${n}`, externalId: ref, frequency: "SUBSCRIPTION" }, payment: { id: `card_${n}`, paidAmount: pago, status: "PAID" } } });
      await worker.fetch(new Request("https://api.local/pagamentos/abacatepay", { method: "POST", headers: { "content-type": "application/json", "x-webhook-secret": SEGREDO, "x-webhook-signature": await hmacBase64(CHAVE_HMAC_ABACATEPAY, corpo) }, body: corpo }), env, { waitUntil() {} });
      return (await DB.prepare("SELECT resultado FROM webhook_eventos WHERE id = ?1").bind(`log_${n}`).first())?.resultado;
    };
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (!u.startsWith("https://api.abacatepay.com/")) return fetchReal(url, init);
      if (u.includes("/coupons/list")) return new Response(JSON.stringify({ data: [{ id: idNaLoja, status: "ACTIVE", discountKind: "PERCENTAGE", discount: 9000, maxRedeems: -1, redeemsCount: 0 }] }), { status: 200 });
      if (u.includes("/subscriptions/create")) { criados.push(JSON.parse(init.body)); return new Response(JSON.stringify({ data: { id: `bill_c${criados.length}`, url: "https://app.abacatepay.com/pay/x" } }), { status: 200 }); }
      return new Response("{}", { status: 404 });
    };

    // Fora da janela: a conta não vê, a rota recusa, e o "Tenho um cupom" não aceita o PROMO90, que segue ativo na loja.
    await em("2027-01-15T12:00:00");
    assert.equal((await chamar("GET", "/conta")).corpo.ofertaMensal, null);
    let r = await comprar({ produto: "meu-bot-statusline", oferta: true });
    assert.equal(r.status, 409); assert.equal(r.corpo.ofertaAcabou, true); assert.equal(criados.length, 0);
    // Com o id escrito de outro jeito na loja também não: o checkout normaliza o código antes de usar.
    for (idNaLoja of [" promo90 ", "promo90", "PROMO90"]) { r = await comprar({ cupom: true }); assert.equal(r.status, 200); assert.deepEqual(criados.pop().coupons, ["PRIMEIROMES1"], JSON.stringify(idNaLoja)); }

    // Dentro: o adicional sai só no cartão, com o cupom, e R$ 9,70 libera; a assinatura vale R$ 97 por mês.
    await em("2026-12-29T12:00:00");
    const of = (await chamar("GET", "/conta")).corpo.ofertaMensal;
    assert.deepEqual([of.cupom, of.preco, of.precoCentavos, of.jaAssinou], ["PROMO90", 9700, 970, []]); assert.equal(Date.parse(of.ate), sp("2027-01-03T23:59:59"));
    r = await comprar({ produto: "meu-bot-statusline", oferta: true }); assert.equal(r.status, 200, r.corpo.erro);
    const c1 = criados.at(-1); assert.deepEqual([c1.methods, c1.coupons, c1.items[0].id], [["CARD"], ["PROMO90"], "prod_statusline1"]);
    await comprar({ produto: "meu-bot-statusline", oferta: true }); const c2 = criados.at(-1);
    assert.match(await webhook("subscription.completed", c1.externalId, "subs_1", 970), /^meu-bot-statusline liberado/);
    assert.equal((await DB.prepare("SELECT valor_centavos AS v FROM assinaturas WHERE id = 'subs_1'").first()).v, 9700);
    assert.equal((await DB.prepare("SELECT valor_centavos AS v FROM pagamentos WHERE assinatura_id = 'subs_1'").first()).v, 970);
    // Uma vez por item: o segundo checkout aberto antes não libera por R$ 9,70, a conta deixa de ver, e a renovação é cheia.
    assert.match(await webhook("subscription.completed", c2.externalId, "subs_2", 970), /^revisar/);
    assert.deepEqual((await chamar("GET", "/conta")).corpo.ofertaMensal.jaAssinou, ["meu-bot-statusline"]);
    assert.match(await webhook("subscription.renewed", c1.externalId, "subs_1", 970), /^revisar/);
    assert.match(await webhook("subscription.renewed", c1.externalId, "subs_1", 9700), /liberado/);
    await DB.prepare("UPDATE assinaturas SET status = 'CANCELLED'").run();
    assert.equal((await comprar({ produto: "meu-bot-statusline", oferta: true })).status, 409, "cancelou e voltou: preço normal");
    // Item de outro preço fica de fora; sem `oferta` no pedido, o checkout é o normal, com Pix.
    assert.equal((await comprar({ produto: "meu-bot-finance", oferta: true })).status, 409);
    r = await comprar({ produto: "meu-bot-finance" }); assert.equal(r.status, 200); assert.equal(criados.at(-1).coupons, undefined);
    // O Pro também, inclusive durante o teste grátis.
    r = await comprar({ oferta: true }); assert.equal(r.status, 200, r.corpo.erro);
    assert.match(await webhook("subscription.completed", criados.at(-1).externalId, "subs_pro", 970), /^Pro liberado/);
    // A unidade extra: a primeira com desconto; e a renovação de quem assinou por R$ 47 continua liberando.
    r = await comprar({ produto: "extra-device", oferta: true }); assert.equal(r.status, 200, r.corpo.erro);
    const cd = criados.at(-1).externalId;
    assert.match(await webhook("subscription.completed", cd, "subs_dev", 970), /^extra-device liberado/);
    assert.match(await webhook("subscription.renewed", cd, "subs_dev", 4700), /^extra-device liberado/);
  } finally { Date.now = relogio; globalThis.fetch = fetchReal; await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
