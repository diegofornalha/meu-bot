import { test } from "node:test";
import { varsDoWrangler } from "../../scripts/release-core.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Mais contas do Claude (add-on meu-bot-contas-claude): vale pela licença da conta, sem "Liberar na máquina".
const { ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");
const ID = "meu-bot-contas-claude";

test("pagamento sem pedido de liberar na máquina, e incluso para o super admin", () => {
  assert.equal(semLiberarNaMaquina(ID), true);
  assert.equal(ADDONS_SO_CORTESIA[ID], "Mais contas do Claude");
  assert.ok(licencaDoSuper({ plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] }, catalogoComCortesia([])).produtos.includes(ID));
});

test("a ficha do Marketplace diz o que o Pro inclui e o que acontece ao cancelar", () => {
  const f = FICHAS[ID];
  assert.equal(f.slug, "mais-contas-do-claude");
  assert.match(f.descricao, /o plano Pro também a libera/); assert.match(f.descricao, /as outras ficam pausadas/);
  const item = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: ID, produto: "prod_x", centavos: 9700, rotulo: "Mais contas do Claude" }], extras: [] }).find((i) => i.id === ID);
  assert.equal(item.centavos, 9700); assert.equal(item.adicionalDe, undefined);
});

test("à venda só no staging, até a compra de teste; na produção, \"Em breve\" na vitrine, entre os módulos", async () => {
  const v = varsDoWrangler(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"));
  assert.equal(JSON.parse(v.staging.ABACATEPAY_ADDONS)[ID].centavos, 9700);
  assert.equal(JSON.parse(v.producao.ABACATEPAY_ADDONS)[ID], undefined);
  const { categoriaDoItem, comPrevistos } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: ID, tipo: "app" }), "modulos");
  const p = comPrevistos([]).find((i) => i.id === ID);
  assert.equal(p.previsto, true); assert.equal(p.centavos, 9700);
  assert.equal(comPrevistos([{ id: ID, nome: "x", tipo: "app" }]).filter((i) => i.id === ID).length, 1);
});
