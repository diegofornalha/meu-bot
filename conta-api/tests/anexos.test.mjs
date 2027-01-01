import { test } from "node:test";
import assert from "node:assert/strict";

// Anexos na conversa (add-on meu-bot-anexos): vale pela licença da conta, sem o passo "Liberar na máquina".
const { ADDONS_DA_CONTA, ADDONS_SO_CORTESIA, semLiberarNaMaquina } = await import("../dist/pagamento-core.js");
const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");

test("o pagamento dos anexos não abre o pedido de liberar na máquina; o de um add-on de máquina abre", () => {
  assert.deepEqual(ADDONS_DA_CONTA, ["meu-bot-anexos", "meu-bot-fila", "meu-bot-statusline", "meu-bot-controle-externo", "meu-bot-contas-claude", "meu-bot-acesso-web", "meu-bot-esforco", "meu-bot-sugestoes"]);
  assert.equal(semLiberarNaMaquina("meu-bot-anexos"), true);
  assert.equal(semLiberarNaMaquina("meu-bot-modelo-avancado"), true, "o adicional também não");
  assert.equal(semLiberarNaMaquina("meu-bot-video"), false);
  assert.equal(semLiberarNaMaquina(null), false, "o Pro segue pedindo");
});

test("antes de estar à venda, os anexos se dão por cortesia, com o nome que o console mostra", () => {
  assert.equal(ADDONS_SO_CORTESIA["meu-bot-anexos"], "Anexos na conversa");
});

test("a ficha do Marketplace: app próprio (não adicional de outro), com a página /anexos", () => {
  const f = FICHAS["meu-bot-anexos"];
  assert.equal(f.slug, "anexos");
  assert.equal(f.tipo, "app");
  // O adicional se instala pelo cartão, em cada máquina (o módulo vem do repositório dele): a ficha não promete o contrário.
  assert.match(f.exige, /instale em Módulos › Anexos na conversa: o módulo já sai ligado\. Instale uma vez em cada máquina/);
  assert.doesNotMatch(f.exige, /sem nada para instalar/);
  const [, item] = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: "meu-bot-anexos", produto: "prod_x", centavos: 9700, rotulo: "Anexos na conversa" }], extras: [] });
  assert.equal(item.id, "meu-bot-anexos");
  assert.equal(item.centavos, 9700);
  assert.equal(item.adicionalDe, undefined, "vale em qualquer app, sem um app base");
});
