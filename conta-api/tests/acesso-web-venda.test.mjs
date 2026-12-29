import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Acesso pela web (add-on meu-bot-acesso-web): vale pela licença da conta, e o Pro não o inclui.
const { ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");
const ID = "meu-bot-acesso-web";

test("pagamento sem pedido de liberar na máquina, e incluso para o super admin", () => {
  assert.equal(semLiberarNaMaquina(ID), true); assert.equal(ADDONS_SO_CORTESIA[ID], "Acesso pela web");
  assert.ok(licencaDoSuper({ plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] }, catalogoComCortesia([])).produtos.includes(ID));
});

test("a ficha diz que o Pro não inclui e o que o computador precisa", () => {
  const f = FICHAS[ID];
  assert.equal(f.slug, "acesso-pela-web"); assert.match(f.descricao, /o Pro não a inclui/); assert.match(f.descricao, /precisa estar ligado/);
  const item = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: ID, produto: "prod_x", centavos: 9700, rotulo: "Acesso pela web" }], extras: [] }).find((i) => i.id === ID);
  assert.equal(item.centavos, 9700); assert.equal(item.adicionalDe, undefined);
});

test("ainda sem produto: fora dos catálogos e \"Em breve\" na vitrine, entre os módulos", async () => {
  assert.doesNotMatch(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"), /meu-bot-acesso-web/);
  const { categoriaDoItem, comPrevistos } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: ID, tipo: "app" }), "modulos");
  const p = comPrevistos([]).find((i) => i.id === ID); assert.equal(p.previsto, true); assert.equal(p.centavos, 9700);
  assert.equal(comPrevistos([{ id: ID, nome: "x", tipo: "app" }]).filter((i) => i.id === ID).length, 1);
});
