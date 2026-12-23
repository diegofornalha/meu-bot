// Cortesia paga (src/cortesia-paga-core.ts): a compra avulsa dos dias de um add-on feita num link fixo da AbacatePay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lerEvento } from "../dist/pagamento-core.js";
import { compraDeCortesia, cortesiaPagaEntra, emailMascarado, fimDaCortesiaPaga, lerCortesiaPaga, motivoDaCortesiaPaga } from "../dist/cortesia-paga-core.js";

const OFERTA = { produto: "prod_tresdias1", addon: "meu-bot-compartilhado", dias: 3, centavos: 297 };
const evento = (checkout = {}, customer = { id: "cust_abc123", name: "Maria Santos", email: " Maria@Exemplo.com ", taxId: "529.***.247-**" }, envelope = {}) =>
  lerEvento({ id: "log_1", event: "checkout.completed", apiVersion: 2, devMode: false, ...envelope, data: { checkout: { id: "bill_1", externalId: null, amount: 300, paidAmount: 297, items: [{ id: "prod_tresdias1", quantity: 1 }], status: "PAID", frequency: "ONE_TIME", ...checkout }, customer } });

test("lerCortesiaPaga: só a oferta completa e dentro da forma liga o caminho", () => {
  assert.deepEqual(lerCortesiaPaga(JSON.stringify(OFERTA)), OFERTA);
  for (const v of [undefined, "", "  ", "{", "[]", "null", JSON.stringify({ ...OFERTA, produto: "tresdias" }), JSON.stringify({ ...OFERTA, addon: "compartilhado" }), JSON.stringify({ ...OFERTA, dias: 0 }), JSON.stringify({ ...OFERTA, dias: 31 }), JSON.stringify({ ...OFERTA, dias: 1.5 }), JSON.stringify({ ...OFERTA, centavos: 0 }), JSON.stringify({ ...OFERTA, centavos: "297" })]) assert.equal(lerCortesiaPaga(v), null, String(v));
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
  assert.equal(compraDeCortesia(evento({ externalId: "mb_0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11" }), "producao", OFERTA), null, "checkout criado pelo console");
  assert.equal(compraDeCortesia(evento({}, undefined, { event: "checkout.refunded" }), "producao", OFERTA), null, "outro evento");
  // É a compra, mas não libera sozinha.
  assert.deepEqual(compraDeCortesia(evento({}, undefined, { devMode: true }), "producao", OFERTA), { acao: "ignorar", motivo: "evento do Modo Teste em produção" });
  assert.deepEqual(compraDeCortesia(evento(), "staging", OFERTA), { acao: "ignorar", motivo: "evento real no staging" });
  assert.equal(compraDeCortesia(evento({}, undefined, { devMode: true }), "staging", OFERTA).acao, "liberar");
  assert.deepEqual(compraDeCortesia(evento({ status: "PENDING" }), "producao", OFERTA), { acao: "ignorar", motivo: "checkout PENDING" });
  assert.deepEqual(compraDeCortesia(evento({ paidAmount: 100 }), "producao", OFERTA), { acao: "revisar", motivo: "cortesia paga: pago 100 centavos, abaixo de 297", email: "maria@exemplo.com", valor: 100 });
  assert.deepEqual(compraDeCortesia(evento({}, { id: "", name: null, email: null, taxId: null }), "producao", OFERTA), { acao: "revisar", motivo: "cortesia paga: checkout sem e-mail", email: null, valor: 297 });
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
