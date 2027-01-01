import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Esforço do Claude (add-on meu-bot-esforco): vale pela licença da conta, e o Pro não o inclui.
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, catalogoComCortesia, licencaDoSuper, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");
const ID = "meu-bot-esforco";

test("pagamento sem pedido de liberar na máquina, cortesia antes da venda e incluso para o super admin", () => {
  assert.ok(ADDONS_DA_CONTA.includes(ID));
  assert.equal(semLiberarNaMaquina(ID), true); assert.equal(ADDONS_SO_CORTESIA[ID], "Esforço do Claude");
  assert.ok(licencaDoSuper({ plan: "free", status: "free", interval: null, expiresAt: null, trialEnd: null, produtos: [] }, catalogoComCortesia([])).produtos.includes(ID));
});

test("a ficha diz o que vale sem o adicional, que o Pro não inclui e o que acontece ao cancelar", () => {
  const f = FICHAS[ID];
  assert.equal(f.slug, "esforco-do-claude"); assert.equal(f.tipo, "app");
  assert.match(f.descricao, /^Sem este adicional, o agente responde no esforço Baixo/);
  assert.match(f.descricao, /o plano Pro não inclui/); assert.match(f.descricao, /voltam ao esforço Baixo/);
  // Adicional com repositório: depois da compra falta instalar o módulo, uma vez em cada máquina.
  assert.match(f.exige, /instale em Módulos › Esforço do Claude: o módulo já sai ligado e o medidor aparece na conversa\. Instale uma vez em cada máquina/);
  assert.match(f.exige, /sem o módulo ligado, a máquina responde no esforço Baixo/);
  assert.doesNotMatch(f.exige, /sem nada para instalar/);
  // A máquina anuncia os cinco níveis ou nenhum (backend-colima/esforco-claude.js › cliTemEsforco): não há "só os mais altos".
  assert.match(f.exige, /O medidor depende do Claude Code da máquina: numa versão antiga dele \(antes da 2\.1\.111\), ele não aparece\./);
  assert.doesNotMatch(f.exige, /os mais altos só aparecem/);
  const item = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: ID, produto: "prod_x", centavos: 9700, rotulo: "Esforço do Claude" }], extras: [] }).find((i) => i.id === ID);
  assert.equal(item.centavos, 9700); assert.equal(item.adicionalDe, undefined);
});

test("ainda sem produto: fora dos catálogos e \"Em breve\" na vitrine, entre os módulos", async () => {
  assert.doesNotMatch(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"), /meu-bot-esforco/);
  const { categoriaDoItem, comPrevistos, iconeDo } = await import("../public/console/vitrine-core.js");
  assert.equal(categoriaDoItem({ id: ID, tipo: "app" }), "modulos");
  const p = comPrevistos([]).find((i) => i.id === ID); assert.equal(p.previsto, true); assert.equal(p.centavos, 9700);
  assert.equal(comPrevistos([{ id: ID, nome: "x", tipo: "app" }]).filter((i) => i.id === ID).length, 1);
  assert.notEqual(iconeDo({ id: ID, tipo: "app" }).caminho, iconeDo({ id: "meu-bot-x", tipo: "app" }).caminho, "ícone próprio");
});
