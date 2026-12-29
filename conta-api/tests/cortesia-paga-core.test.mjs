// Cortesia paga (src/cortesia-paga-core.ts): a compra avulsa dos dias de um add-on feita num link fixo da AbacatePay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lerEvento } from "../dist/pagamento-core.js";
import { compraDeCortesia, cortesiaPagaEntra, cortesiaPagaRecusa, recusaDaCortesiaPagaNaPagina, emailMascarado, fimDaCortesiaPaga, lerCortesiaPaga, motivoDaCortesiaPaga, pedidoDaCortesiaPaga } from "../dist/cortesia-paga-core.js";
import { paginaDaCortesiaPaga, precoCheioDaOferta } from "../dist/cortesia-paga-pagina.js";

const BASE = { produto: "prod_tresdias1", addon: "meu-bot-compartilhado", dias: 3, centavos: 297 };
const OFERTA = { ...BASE, obrigado: null, descontoPix: null };
const REF = "mb_0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11";
const evento = (checkout = {}, customer = { id: "cust_abc123", name: "Maria Santos", email: " Maria@Exemplo.com ", taxId: "529.***.247-**" }, envelope = {}) =>
  lerEvento({ id: "log_1", event: "checkout.completed", apiVersion: 2, devMode: false, ...envelope, data: { checkout: { id: "bill_1", externalId: null, amount: 300, paidAmount: 297, items: [{ id: "prod_tresdias1", quantity: 1 }], status: "PAID", frequency: "ONE_TIME", ...checkout }, customer } });

test("lerCortesiaPaga: só a oferta completa e dentro da forma liga o caminho", () => {
  assert.deepEqual(lerCortesiaPaga(JSON.stringify(BASE)), OFERTA, "os opcionais ausentes viram null");
  assert.deepEqual(lerCortesiaPaga(JSON.stringify({ ...BASE, descontoPix: 100, obrigado: "https://mkt.exemplo.com/obrigado/" })), { ...BASE, descontoPix: 100, obrigado: "https://mkt.exemplo.com/obrigado/" });
  for (const v of [undefined, "", "  ", "{", "[]", "null", JSON.stringify({ ...BASE, produto: "tresdias" }), JSON.stringify({ ...BASE, addon: "compartilhado" }), JSON.stringify({ ...BASE, dias: 0 }), JSON.stringify({ ...BASE, dias: 31 }), JSON.stringify({ ...BASE, dias: 1.5 }), JSON.stringify({ ...BASE, centavos: 0 }), JSON.stringify({ ...BASE, centavos: "297" }),
    JSON.stringify({ ...BASE, descontoPix: 0 }), JSON.stringify({ ...BASE, descontoPix: 9001 }), JSON.stringify({ ...BASE, descontoPix: "100" }), JSON.stringify({ ...BASE, obrigado: "http://mkt.exemplo.com/" }), JSON.stringify({ ...BASE, obrigado: "javascript:alert(1)" }), JSON.stringify({ ...BASE, obrigado: "https://u:s@mkt.exemplo.com/" }), JSON.stringify({ ...BASE, obrigado: 7 })]) assert.equal(lerCortesiaPaga(v), null, String(v));
});

test("lerEvento: traz os produtos do checkout e o e-mail de quem pagou, minúsculo", () => {
  const e = evento();
  assert.deepEqual(e.itens, ["prod_tresdias1"]); assert.equal(e.email, "maria@exemplo.com"); assert.equal(e.cliente, "cust_abc123");
  assert.deepEqual(evento({ items: [{ id: "prod_a1" }, { id: "x" }, null, { id: 7 }, { id: "prod_b2", quantity: 2 }] }).itens, ["prod_a1", "prod_b2"], "só ids de produto");
  assert.deepEqual(evento({ items: "prod_a1" }).itens, []);
  for (const email of [null, "", "semarroba", "a@b", "a b@c.d", "<x>@y.z", 7]) assert.equal(evento({}, { id: "", name: null, email, taxId: null }).email, null, String(email));
  assert.equal(lerEvento({ id: "log_2", event: "subscription.completed", apiVersion: 2, data: {} }).email, null);
});

test("compraDeCortesia: só o checkout avulso de fora com o produto da oferta; libera pago e com e-mail", () => {
  assert.deepEqual(compraDeCortesia(evento(), "producao", OFERTA), { acao: "liberar", email: "maria@exemplo.com", valor: 297 });
  assert.equal(compraDeCortesia(evento({ paidAmount: 300 }), "producao", OFERTA).acao, "liberar", "no cartão sai um pouco mais");
  // Não é a compra: segue o caminho de sempre do webhook.
  assert.equal(compraDeCortesia(evento(), "producao", null), null, "sem oferta no ambiente");
  assert.equal(compraDeCortesia(evento({ items: [{ id: "prod_outro1", quantity: 1 }] }), "producao", OFERTA), null, "outro produto");
  assert.equal(compraDeCortesia(evento({ externalId: REF }), "producao", OFERTA), null, "checkout criado pelo console: tem o nosso externalId e não é um pedido de /cortesia");
  assert.equal(compraDeCortesia(evento({}, undefined, { event: "checkout.refunded" }), "producao", OFERTA), null, "outro evento");
  // É a compra, mas não libera sozinha.
  assert.deepEqual(compraDeCortesia(evento({}, undefined, { devMode: true }), "producao", OFERTA), { acao: "ignorar", motivo: "evento do Modo Teste em produção" });
  assert.deepEqual(compraDeCortesia(evento(), "staging", OFERTA), { acao: "ignorar", motivo: "evento real no staging" });
  assert.equal(compraDeCortesia(evento({}, undefined, { devMode: true }), "staging", OFERTA).acao, "liberar");
  assert.deepEqual(compraDeCortesia(evento({ status: "PENDING" }), "producao", OFERTA), { acao: "ignorar", motivo: "checkout PENDING" });
  assert.deepEqual(compraDeCortesia(evento({ paidAmount: 100 }), "producao", OFERTA), { acao: "revisar", motivo: "cortesia paga: pago 100 centavos, abaixo de 297", email: "maria@exemplo.com", valor: 100 });
  assert.deepEqual(compraDeCortesia(evento({}, { id: "", name: null, email: null, taxId: null }), "producao", OFERTA), { acao: "revisar", motivo: "cortesia paga: checkout sem e-mail", email: null, valor: 297 });
});

test("compraDeCortesia: o pedido de /cortesia libera para o e-mail digitado no site, não para o do checkout", () => {
  const SEM_CLIENTE = { id: "", name: null, email: null, taxId: null };
  const pedido = (checkout = {}, customer = SEM_CLIENTE, envelope = {}) => evento({ externalId: REF, ...checkout }, customer, envelope);
  assert.deepEqual(compraDeCortesia(pedido(), "producao", OFERTA, "nina@exemplo.com"), { acao: "liberar", email: "nina@exemplo.com", valor: 297 });
  assert.deepEqual(compraDeCortesia(pedido({ paidAmount: 300 }, { id: "cust_x1", name: "Outra", email: "outra@exemplo.com", taxId: null }), "producao", OFERTA, "nina@exemplo.com"), { acao: "liberar", email: "nina@exemplo.com", valor: 300 }, "quem paga pode ser outra pessoa: vale o e-mail do pedido");
  assert.equal(compraDeCortesia(pedido({ items: [{ id: "prod_outro1", quantity: 1 }] }), "producao", OFERTA, "nina@exemplo.com"), null, "outro produto");
  assert.deepEqual(compraDeCortesia(pedido({ status: "PENDING" }), "producao", OFERTA, "nina@exemplo.com"), { acao: "ignorar", motivo: "checkout PENDING" });
  assert.deepEqual(compraDeCortesia(pedido({ status: "ACTIVE", paidAmount: null }), "producao", OFERTA, "nina@exemplo.com"), { acao: "ignorar", motivo: "checkout ACTIVE" }, "ACTIVE só é venda no link fixo");
  assert.deepEqual(compraDeCortesia(pedido({ paidAmount: 100 }), "producao", OFERTA, "nina@exemplo.com"), { acao: "revisar", motivo: "cortesia paga: pago 100 centavos, abaixo de 297", email: "nina@exemplo.com", valor: 100 });
  assert.deepEqual(compraDeCortesia(pedido({}, SEM_CLIENTE, { devMode: true }), "producao", OFERTA, "nina@exemplo.com"), { acao: "ignorar", motivo: "evento do Modo Teste em produção" });
});

test("pedidoDaCortesiaPaga e cortesiaPagaRecusa: o checkout de uma pessoa e quem é avisado antes de pagar", () => {
  const volta = { concluiu: "https://site.exemplo/cortesia?pago=1", desistiu: "https://site.exemplo/cortesia" };
  assert.deepEqual(pedidoDaCortesiaPaga(OFERTA, REF, volta), { items: [{ id: "prod_tresdias1", quantity: 1 }], methods: ["PIX", "CARD"], externalId: REF, completionUrl: volta.concluiu, returnUrl: volta.desistiu, metadata: { produto: "cortesia-paga", addon: "meu-bot-compartilhado" } });
  const cheia = pedidoDaCortesiaPaga({ ...OFERTA, descontoPix: 100, obrigado: "https://mkt.exemplo.com/obrigado/" }, REF, volta);
  assert.equal(cheia.completionUrl, "https://mkt.exemplo.com/obrigado/"); assert.equal(cheia.returnUrl, volta.desistiu);
  assert.deepEqual(cheia.pix, { discount: { kind: "PERCENTAGE", value: 100, stackWithCoupons: false } });
  assert.doesNotMatch(JSON.stringify(cheia), /@/, "o e-mail da pessoa não vai à AbacatePay");
  assert.equal(cortesiaPagaRecusa({ jaAplicadas: 0, esperando: 0, addonPagoValendo: false }, 3), null);
  assert.match(cortesiaPagaRecusa({ jaAplicadas: 1, esperando: 0, addonPagoValendo: false }, 3), /já usou os 3 dias/);
  assert.match(cortesiaPagaRecusa({ jaAplicadas: 0, esperando: 1, addonPagoValendo: false }, 3), /já pagou os 3 dias: baixe o app/);
  assert.match(cortesiaPagaRecusa({ jaAplicadas: 1, esperando: 1, addonPagoValendo: true }, 3), /já assina/);
  // O que a página pública mostra é uma frase só, que serve aos três casos sem dizer qual é.
  assert.match(recusaDaCortesiaPagaNaPagina(3), /^este e-mail não pode comprar esta oferta: .*uma vez por pessoa.*já assina.*já pagou os 3 dias, baixe o app/);
});

test("paginaDaCortesiaPaga: a página mostra o preço e os dias da oferta do ambiente", () => {
  const modelo = "<title>{{DIAS}} por {{PRECO}}</title><p><!--PIX-->{{PRECO_PIX}} no Pix. <!--/PIX-->Abre na AbacatePay.</p><li>{{PRECO}}<!--PIX--> ({{PRECO_PIX}} no Pix)<!--/PIX-->.</li>";
  assert.equal(precoCheioDaOferta({ ...OFERTA, descontoPix: 100 }), 300); assert.equal(precoCheioDaOferta(OFERTA), 297);
  assert.equal(paginaDaCortesiaPaga(modelo, { ...OFERTA, descontoPix: 100 }), "<title>3 dias por R$ 3,00</title><p>R$ 2,97 no Pix. Abre na AbacatePay.</p><li>R$ 3,00 (R$ 2,97 no Pix).</li>");
  assert.equal(paginaDaCortesiaPaga(modelo, { ...OFERTA, dias: 1, centavos: 500 }), "<title>1 dia por R$ 5,00</title><p>Abre na AbacatePay.</p><li>R$ 5,00.</li>", "sem desconto, a frase do Pix some");
});

test("compraDeCortesia: no link de pagamento a venda chega ACTIVE e sem paidAmount; o valor é o amount", () => {
  // O formato da primeira compra de teste (23 dez 2026), que o site ignorou com "checkout ACTIVE".
  const link = (checkout = {}) => evento({ status: "ACTIVE", paidAmount: null, amount: 300, ...checkout });
  // O aviso real não traz o comprador (customer vazio): a venda vai para a revisão, dizendo ao admin o que fazer.
  assert.deepEqual(compraDeCortesia(link({}), "producao", OFERTA), { acao: "liberar", email: "maria@exemplo.com", valor: 300 }, "se um dia o link trouxer o e-mail, libera");
  const semCliente = evento({ status: "ACTIVE", paidAmount: null, amount: 297 }, { id: "", name: null, email: null, taxId: null });
  assert.deepEqual(compraDeCortesia(semCliente, "producao", OFERTA), { acao: "revisar", motivo: "cortesia paga: venda pelo link fixo, que não diz quem pagou; ache o comprador no painel da AbacatePay e libere à mão", email: null, valor: 297 });
  assert.deepEqual(compraDeCortesia(link({ amount: 297 }), "producao", OFERTA), { acao: "liberar", email: "maria@exemplo.com", valor: 297 });
  assert.equal(compraDeCortesia(link({ paidAmount: 297 }), "producao", OFERTA).valor, 297, "se um dia vier o pago, é ele que vale");
  assert.deepEqual(compraDeCortesia(link({ amount: 100 }), "producao", OFERTA), { acao: "revisar", motivo: "cortesia paga: pago 100 centavos, abaixo de 297", email: "maria@exemplo.com", valor: 100 });
  assert.equal(compraDeCortesia(link({ amount: null }), "producao", OFERTA).acao, "revisar", "sem valor nenhum não libera");
  // Só o link empresta o amount: checkout de uso único pago sem paidAmount segue para a revisão, e os outros estados não são venda.
  assert.equal(compraDeCortesia(evento({ paidAmount: null }), "producao", OFERTA).acao, "revisar");
  for (const status of ["PENDING", "EXPIRED", "CANCELLED", "REFUNDED", "UNDER_DISPUTE", ""]) assert.equal(compraDeCortesia(link({ status }), "producao", OFERTA).acao, "ignorar", status);
});

test("a página de verdade: sem marca sobrando, fora dos buscadores e só servida pela rota /cortesia", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = new URL("../public/site/", import.meta.url);
  const html = paginaDaCortesiaPaga(readFileSync(new URL("cortesia.html", dir), "utf8"), { ...OFERTA, descontoPix: 100 });
  assert.doesNotMatch(html, /\{\{|\}\}|<!--\/?PIX-->/, "nenhuma marca do modelo chega à pessoa");
  assert.match(html, /<title>Claude Code Compartilhado: 3 dias por R\$ 3,00 · meu-bot<\/title>/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /<button class="btn btn-primary" type="submit">Pagar R\$ 3,00<\/button>/);
  assert.match(html, /R\$ 2,97 no Pix\. O pagamento abre na AbacatePay/);
  assert.match(html, /<input id="cortesia-email" name="email" type="email"[^>]* required>/);
  const { paginaDaCortesiaDesligada } = await import("../dist/site-core.js");
  for (const c of ["/site/cortesia.html", "/site/cortesia", "/site/cortesia/"]) assert.equal(paginaDaCortesiaDesligada(c, false), true, c);
  assert.equal(paginaDaCortesiaDesligada("/site/cortesia.js", false), false, "o script da página é servido");
  // Nenhuma outra página do site, o llms.txt ou o robots.txt leva a /cortesia: quem a linka é a página de vendas.
  // A de vendas do Vídeos mora neste site: ela, e só ela, leva a /cortesia/videos (e nunca a /cortesia).
  const texto = (f) => { const t = readFileSync(new URL(f, dir), "utf8"); return f === "lp-meu-bot-video.html" ? t.replaceAll('"/cortesia/videos"', '""') : t; };
  for (const f of readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(html|txt)$/.test(f) && f !== "cortesia.html")) assert.doesNotMatch(texto(f), /["(]\/cortesia\b/, `${f} não pode linkar a página da cortesia`);
});

test("cortesiaPagaEntra: uma por conta, e não para quem já paga o add-on", () => {
  assert.deepEqual(cortesiaPagaEntra({ jaAplicadas: 0, addonPagoValendo: false }), { entra: true });
  assert.match(cortesiaPagaEntra({ jaAplicadas: 1, addonPagoValendo: false }).motivo, /já usou a cortesia paga/);
  assert.match(cortesiaPagaEntra({ jaAplicadas: 0, addonPagoValendo: true }).motivo, /já paga o add-on/);
});

test("prazo, motivo e e-mail mascarado", () => {
  const agora = Date.parse("2026-12-23T19:33:21.000Z");
  assert.equal(fimDaCortesiaPaga(agora, 3), "2026-12-26T19:33:21.000Z", "os dias contam da liberação");
  assert.equal(motivoDaCortesiaPaga(3, 297, "bill_1"), "paga na página de vendas: 3 dias por R$ 2,97 (bill_1)");
  assert.equal(motivoDaCortesiaPaga(1, 300, null), "paga na página de vendas: 1 dia por R$ 3,00");
  assert.equal(emailMascarado("maria@exemplo.com"), "ma***@exemplo.com"); assert.equal(emailMascarado("a@b.co"), "a***@b.co"); assert.equal(emailMascarado("@b.co"), "***");
});
