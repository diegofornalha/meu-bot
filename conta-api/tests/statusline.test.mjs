import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Status line (add-on meu-bot-statusline): vale pela licença da conta, sem o passo "Liberar na máquina"; o Pro também a libera.
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");

test("o pagamento da status line não abre o pedido de liberar na máquina", () => {
  assert.ok(ADDONS_DA_CONTA.includes("meu-bot-statusline"));
  assert.equal(semLiberarNaMaquina("meu-bot-statusline"), true);
});

test("super admin: a status line vem na licença mesmo com o catálogo do ambiente vazio", () => {
  assert.equal(ADDONS_SO_CORTESIA["meu-bot-statusline"], "Status line");
  const gravada = { plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] };
  assert.ok(licencaDoSuper(gravada, catalogoComCortesia([])).produtos.includes("meu-bot-statusline"));
});

test("a ficha do Marketplace: app próprio, com a página /statusline e o Pro citado", () => {
  const f = FICHAS["meu-bot-statusline"];
  assert.equal(f.slug, "statusline");
  assert.equal(f.tipo, "app");
  assert.equal(f.nome, "Status line");
  assert.match(f.descricao, /o plano Pro também a libera/);
  assert.match(f.descricao, /Os avisos de limite continuam para todo mundo/);
  // Desde 30 dez 2026 a Status line se instala: o módulo dela liga a linha em cada máquina (docs/guia/recursos.md).
  assert.match(f.exige, /instale em Módulos › Status line: o módulo já sai ligado e a linha aparece embaixo da conversa\. Instale uma vez em cada máquina/);
  assert.doesNotMatch(f.exige, /sem nada para instalar/);
  const [, item] = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: "meu-bot-statusline", produto: "prod_x", centavos: 9700, rotulo: "Status line" }], extras: [] });
  assert.equal(item.id, "meu-bot-statusline");
  assert.equal(item.centavos, 9700);
  assert.equal(item.adicionalDe, undefined, "vale em qualquer app, sem um app base");
});

test("à venda só no staging (R$ 97, produto do Modo Teste) até a compra de teste; o de produção só anotado", () => {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const catalogos = [...toml.matchAll(/^ABACATEPAY_ADDONS = '(.*)'$/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(catalogos.length, 2, "produção ([vars]) e staging");
  const [producao, staging] = catalogos;
  assert.equal(producao["meu-bot-statusline"], undefined, "produção numa PR à parte, depois da compra de teste");
  assert.deepEqual(staging["meu-bot-statusline"], { produto: "prod_5egyCunRuF10J1AgfjhBF25d", centavos: 9700, rotulo: "Status line" });
  assert.match(toml, /^# .*prod_UXzKypttKhPsQq4kjHdq0d2z/m, "o id de produção fica no comentário");
});

test("na vitrine do console, a status line é um módulo com ícone próprio, \"Em breve\" onde não está à venda", async () => {
  const { categoriaDoItem, comPrevistos, iconeDo, MODULOS_PREVISTOS } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: "meu-bot-statusline", tipo: "app" }), "modulos");
  assert.ok(MODULOS_PREVISTOS.some((p) => p.id === "meu-bot-statusline"));
  assert.equal(comPrevistos([{ id: "meu-bot-statusline", nome: "Status line", tipo: "app" }]).filter((i) => i.id === "meu-bot-statusline").length, 1, "à venda, sai dos previstos");
  assert.notEqual(iconeDo({ id: "meu-bot-statusline", tipo: "app" }).caminho, iconeDo({ id: "meu-bot-x", tipo: "app" }).caminho);
});
