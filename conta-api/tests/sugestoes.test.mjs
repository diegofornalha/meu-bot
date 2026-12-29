import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Sugestões (add-on meu-bot-sugestoes): o módulo se instala na máquina, mas o direito é da conta e quem o confere é o
// app, a cada mensagem. Por isso a compra não pede "Liberar na máquina", ao contrário do Tema pelo chat. O Pro não o inclui.
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");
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

test("ainda sem produto: fora dos catálogos e \"Em breve\" na vitrine, entre os módulos", async () => {
  assert.doesNotMatch(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"), /meu-bot-sugestoes/);
  const { categoriaDoItem, comPrevistos, iconeDo } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: ID, tipo: "app" }), "modulos");
  const p = comPrevistos([]).find((i) => i.id === ID); assert.equal(p.previsto, true); assert.equal(p.centavos, 9700); assert.equal(p.resumo, FICHAS[ID].resumo);
  assert.equal(comPrevistos([{ id: ID, nome: "x", tipo: "app" }]).filter((i) => i.id === ID).length, 1);
  assert.notEqual(iconeDo({ id: ID, tipo: "app" }).caminho, iconeDo({ id: "meu-bot-x", tipo: "app" }).caminho, "ícone próprio");
  assert.notEqual(iconeDo({ id: ID, tipo: "app" }).caminho, iconeDo({ id: "meu-bot-tema", tipo: "app" }).caminho);
});
