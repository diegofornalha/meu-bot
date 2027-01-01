import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Fila de mensagens (add-on meu-bot-fila): vale pela licença da conta, sem o passo "Liberar na máquina".
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");

test("o pagamento da fila não abre o pedido de liberar na máquina", () => {
  assert.ok(ADDONS_DA_CONTA.includes("meu-bot-fila"));
  assert.equal(semLiberarNaMaquina("meu-bot-fila"), true);
});

test("super admin: a fila vem na licença mesmo com o catálogo do ambiente vazio", () => {
  assert.equal(ADDONS_SO_CORTESIA["meu-bot-fila"], "Fila de mensagens");
  const gravada = { plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] };
  assert.ok(licencaDoSuper(gravada, catalogoComCortesia([])).produtos.includes("meu-bot-fila"));
});

test("a ficha do Marketplace: app próprio, com a página /fila e o texto combinado", () => {
  const f = FICHAS["meu-bot-fila"];
  assert.equal(f.slug, "fila");
  assert.equal(f.tipo, "app");
  assert.equal(f.nome, "Fila de mensagens");
  assert.match(f.resumo, /entram na fila e seguem sozinhas, uma de cada vez/);
  assert.match(f.exige, /instale em Módulos › Fila de mensagens: o módulo já sai ligado\. Instale uma vez em cada máquina/);
  assert.doesNotMatch(f.exige, /sem nada para instalar/);
  const [, item] = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: "meu-bot-fila", produto: "prod_x", centavos: 9700, rotulo: "Fila de mensagens" }], extras: [] });
  assert.equal(item.id, "meu-bot-fila");
  assert.equal(item.centavos, 9700);
  assert.equal(item.adicionalDe, undefined, "vale em qualquer app, sem um app base");
});

test("à venda só no staging (R$ 97, produto do Modo Teste) até a compra de teste", () => {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const catalogos = [...toml.matchAll(/^ABACATEPAY_ADDONS = '(.*)'$/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(catalogos.length, 2, "produção ([vars]) e staging");
  const [producao, staging] = catalogos;
  assert.equal(producao["meu-bot-fila"], undefined, "produção numa PR à parte, depois da compra de teste");
  assert.deepEqual(staging["meu-bot-fila"], { produto: "prod_cr0UZ0efn3x2WtTeK6maTLZS", centavos: 9700, rotulo: "Fila de mensagens" });
});

test("na vitrine do console, a fila é um módulo (como os anexos), não um app", async () => {
  const { categoriaDoItem, MODULOS_PREVISTOS } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: "meu-bot-fila", tipo: "app" }), "modulos");
  assert.equal(MODULOS_PREVISTOS.some((p) => p.id === "meu-bot-fila"), false, "já está à venda no staging: não é previsto");
});
