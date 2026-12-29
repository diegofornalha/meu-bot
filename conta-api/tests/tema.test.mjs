import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Tema pelo chat (add-on meu-bot-tema): o módulo mora na máquina, então a licença vai até ela, e o Pro não o inclui.
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");
const ID = "meu-bot-tema";

test("a licença vai para a máquina (as regras do módulo dependem dela), cortesia antes da venda e incluso para o super admin", () => {
  assert.equal(ADDONS_DA_CONTA.includes(ID), false); assert.equal(semLiberarNaMaquina(ID), false);
  assert.equal(ADDONS_SO_CORTESIA[ID], "Tema pelo chat");
  assert.ok(licencaDoSuper({ plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] }, catalogoComCortesia([])).produtos.includes(ID));
});

test("a ficha diz como se usa, que o Pro não inclui e o que acontece ao cancelar", () => {
  const f = FICHAS[ID];
  assert.equal(f.slug, "tema-pelo-chat"); assert.equal(f.tipo, "app");
  assert.match(f.descricao, /^Escreva na conversa como quer o app/); assert.match(f.descricao, /Configurações › Aparência/);
  assert.match(f.descricao, /o plano Pro não inclui/); assert.match(f.descricao, /o app volta ao tema de sempre e o seu fica guardado/);
  assert.match(f.exige, /instale em Módulos › Tema pelo chat/);
  const item = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: ID, produto: "prod_x", centavos: 9700, rotulo: "Tema pelo chat" }], extras: [] }).find((i) => i.id === ID);
  assert.equal(item.centavos, 9700); assert.equal(item.adicionalDe, undefined);
});

test("ainda sem produto: fora dos catálogos e \"Em breve\" na vitrine, entre os módulos", async () => {
  assert.doesNotMatch(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"), /meu-bot-tema/);
  const { categoriaDoItem, comPrevistos, iconeDo } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: ID, tipo: "app" }), "modulos");
  const p = comPrevistos([]).find((i) => i.id === ID); assert.equal(p.previsto, true); assert.equal(p.centavos, 9700); assert.equal(p.resumo, FICHAS[ID].resumo);
  assert.equal(comPrevistos([{ id: ID, nome: "x", tipo: "app" }]).filter((i) => i.id === ID).length, 1);
  assert.notEqual(iconeDo({ id: ID, tipo: "app" }).caminho, iconeDo({ id: "meu-bot-x", tipo: "app" }).caminho, "ícone próprio");
});
