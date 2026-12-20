import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Controle externo (MCP) (add-on meu-bot-controle-externo): vale pela licença da conta, sem o passo "Liberar na máquina"; o Pro também o libera.
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");

test("o pagamento do controle externo não abre o pedido de liberar na máquina", () => {
  assert.ok(ADDONS_DA_CONTA.includes("meu-bot-controle-externo"));
  assert.equal(semLiberarNaMaquina("meu-bot-controle-externo"), true);
});

test("super admin: o controle externo vem na licença mesmo com o catálogo do ambiente vazio", () => {
  assert.equal(ADDONS_SO_CORTESIA["meu-bot-controle-externo"], "Controle externo (MCP)");
  const gravada = { plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] };
  assert.ok(licencaDoSuper(gravada, catalogoComCortesia([])).produtos.includes("meu-bot-controle-externo"));
});

test("a ficha do Marketplace: app próprio, com a página /controle-externo, os grupos e o Pro citados", () => {
  const f = FICHAS["meu-bot-controle-externo"];
  assert.equal(f.slug, "controle-externo");
  assert.equal(f.tipo, "app");
  assert.equal(f.nome, "Controle externo (MCP)");
  assert.match(f.descricao, /o plano Pro também o libera/);
  assert.match(f.descricao, /Conversas, Interface do app, Navegador, Terminais e tela dividida, Estado e diagnóstico/);
  const [, item] = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: "meu-bot-controle-externo", produto: "prod_x", centavos: 9700, rotulo: "Controle externo (MCP)" }], extras: [] });
  assert.equal(item.id, "meu-bot-controle-externo");
  assert.equal(item.centavos, 9700);
  assert.equal(item.adicionalDe, undefined, "vale em qualquer app, sem um app base");
});

test("à venda só no staging (R$ 97, produto do Modo Teste) até a compra de teste", () => {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const catalogos = [...toml.matchAll(/^ABACATEPAY_ADDONS = '(.*)'$/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(catalogos.length, 2, "produção ([vars]) e staging");
  const [producao, staging] = catalogos;
  assert.equal(producao["meu-bot-controle-externo"], undefined, "produção numa PR à parte, depois da compra de teste");
  assert.deepEqual(staging["meu-bot-controle-externo"], { produto: "prod_qXEnf4J3MK5umeEUULpQqTdY", centavos: 9700, rotulo: "Controle externo (MCP)" });
  assert.match(toml, /^# .*prod_XrWaU3NQ50xBd3FZeX6WMfYM/m, "o id de produção fica no comentário");
});

test("na vitrine do console, o controle externo é um módulo com ícone próprio, \"Em breve\" onde não está à venda", async () => {
  const { categoriaDoItem, comPrevistos, iconeDo, MODULOS_PREVISTOS } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: "meu-bot-controle-externo", tipo: "app" }), "modulos");
  assert.ok(MODULOS_PREVISTOS.some((p) => p.id === "meu-bot-controle-externo"));
  assert.equal(comPrevistos([{ id: "meu-bot-controle-externo", nome: "Controle externo (MCP)", tipo: "app" }]).filter((i) => i.id === "meu-bot-controle-externo").length, 1, "à venda, sai dos previstos");
  assert.notEqual(iconeDo({ id: "meu-bot-controle-externo", tipo: "app" }).caminho, iconeDo({ id: "meu-bot-x", tipo: "app" }).caminho);
});
