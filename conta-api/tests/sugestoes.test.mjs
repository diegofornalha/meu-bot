import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Sugestões (add-on meu-bot-sugestoes): o módulo se instala na máquina, mas o direito é da conta e quem o confere é o
// app, a cada mensagem. Por isso a compra não pede "Liberar na máquina", ao contrário do Tema pelo chat. O Pro não o inclui.
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");
const { categoriaDoItem, comPrevistos, iconeDo, MODULOS_PREVISTOS } = await import("../public/console/vitrine-core.js");
const ID = "meu-bot-sugestoes";

test("pagamento sem pedido de liberar na máquina, cortesia antes da venda e incluso para o super admin", () => {
  assert.ok(ADDONS_DA_CONTA.includes(ID));
  assert.equal(semLiberarNaMaquina(ID), true); assert.equal(ADDONS_SO_CORTESIA[ID], "Sugestões");
  assert.ok(licencaDoSuper({ plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] }, catalogoComCortesia([])).produtos.includes(ID));
});

test("a ficha diz como se usa, onde vale, que o Pro não inclui e o que acontece ao cancelar", () => {
  const f = FICHAS[ID];
  assert.equal(f.slug, "sugestoes"); assert.equal(f.tipo, "app");
  assert.match(f.descricao, /^Quando o agente precisa de uma decisão sua/); assert.match(f.descricao, /modos Agente e Planejar do Claude/);
  assert.match(f.descricao, /o plano Pro não inclui/); assert.match(f.descricao, /o agente volta a perguntar em texto/);
  assert.match(f.exige, /instale em Módulos › Sugestões/); assert.match(f.exige, /Claude Code 2\.1\.358 ou mais novo/);
  assert.match(f.exige, /pelo celular e no WhatsApp o agente continua perguntando em texto/);
  const item = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: ID, produto: "prod_x", centavos: 9700, rotulo: "Sugestões" }], extras: [] }).find((i) => i.id === ID);
  assert.equal(item.centavos, 9700); assert.equal(item.adicionalDe, undefined);
});

test("à venda só no staging (R$ 97, produto do Modo Teste) até a compra de teste", () => {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const catalogos = [...toml.matchAll(/^ABACATEPAY_ADDONS = '(.*)'$/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(catalogos.length, 2, "produção ([vars]) e staging");
  const [producao, staging] = catalogos;
  assert.equal(producao[ID], undefined, "produção numa PR à parte, depois da compra de teste");
  assert.deepEqual(staging[ID], { produto: "prod_6h1gqaejpXkpDjzdBaWjc4EK", centavos: 9700, rotulo: "Sugestões" });
  assert.equal(staging[ID].centavos, MODULOS_PREVISTOS.find((i) => i.id === ID).centavos, "o \"Em breve\" da produção anuncia o mesmo preço");
});

test("na vitrine do console, entre os módulos, com ícone próprio; \"Em breve\" onde não está à venda", () => {
  assert.equal(categoriaDoItem({ id: ID, tipo: "app" }), "modulos");
  const p = comPrevistos([]).find((i) => i.id === ID); assert.equal(p.previsto, true); assert.equal(p.centavos, 9700); assert.equal(p.resumo, FICHAS[ID].resumo);
  const aVenda = comPrevistos([{ id: ID, nome: "x", tipo: "app" }]).filter((i) => i.id === ID);
  assert.equal(aVenda.length, 1); assert.equal(aVenda[0].previsto, undefined, "à venda (staging): vale o item do catálogo, sem o \"Em breve\"");
  assert.notEqual(iconeDo({ id: ID, tipo: "app" }).caminho, iconeDo({ id: "meu-bot-x", tipo: "app" }).caminho, "ícone próprio");
  assert.notEqual(iconeDo({ id: ID, tipo: "app" }).caminho, iconeDo({ id: "meu-bot-tema", tipo: "app" }).caminho);
});
