/**
 * Seletor de modelo do Claude, parte pura: a escada do backend (backend-colima/modelo-claude.js), o que o app lê do
 * /status e monta no botão e no menu (src/shared/modelo-claude.ts) e a preferência por máquina (settings-normalize).
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { ESCADA_CLAUDE, botaoDoModeloClaude, degrauPedido, ehModeloClaude, escolhaAoClicar, lerModelosClaude, menuDeModelosClaude } from "../../dist/shared/modelo-claude.js";
import { normalizeSettings } from "../../dist/main/app/settings-normalize.js";

const require = createRequire(import.meta.url);
const mc = require("../../backend-colima/modelo-claude.js");

test("backend: família e nome de um modelo, com apelido, nome inteiro, sufixo e data", () => {
  assert.equal(mc.familia("claude-fable-5-2[1m]"), "fable");
  assert.equal(mc.familia("claude-mythos-5-2"), "fable", "o Mythos é o mesmo degrau do Fable");
  assert.equal(mc.familia("opus"), "opus");
  assert.equal(mc.familia("Claude-Sonnet-5-5-20261001"), "sonnet");
  assert.equal(mc.familia("claude-haiku-5-5"), "haiku");
  for (const v of ["", null, undefined, "gpt-9", "fabled"]) assert.equal(mc.familia(v), null, String(v));
  assert.equal(mc.rotulo("claude-fable-5-2[1m]"), "Fable 5.2");
  assert.equal(mc.rotulo("claude-opus-5-5"), "Opus 5.5");
  assert.equal(mc.rotulo("claude-sonnet-5-5-20261001"), "Sonnet 5.5");
  assert.equal(mc.rotulo("claude-opus-5"), "Opus 5");
  assert.equal(mc.rotulo("haiku"), "Haiku");
  assert.equal(mc.rotulo("modelo-da-casa"), "modelo-da-casa");
  assert.equal(mc.rotulo(""), null);
});

test("backend: o pedido do app só vale se for um degrau da escada", () => {
  for (const k of ["fable", "opus", "sonnet", "haiku"]) assert.equal(mc.lerPedido(k), k);
  assert.equal(mc.lerPedido(" Opus "), "opus");
  for (const v of [undefined, null, "", "claude-opus-5-5", "padrao", 3, ["opus"], "opus --dangerously"]) assert.equal(mc.lerPedido(v), null, String(v));
});

test("backend: o plano do turno parte do pedido ou da conta, e o degrau da conta sai sem --model", () => {
  const e = mc.criar();
  const fable = "claude-fable-5-2[1m]";
  assert.deepEqual(e.plano({ pedido: null, daConta: fable }), { chave: "fable", model: undefined, desceu: false, semSaida: false });
  assert.deepEqual(e.plano({ pedido: "fable", daConta: fable }), { chave: "fable", model: undefined, desceu: false, semSaida: false });
  assert.deepEqual(e.plano({ pedido: "haiku", daConta: fable }), { chave: "haiku", model: "claude-haiku-5-5", desceu: false, semSaida: false });
  // Conta no Opus: pedir o Fable sobe (com o nome do modelo), pedir o Opus é o da conta.
  assert.equal(e.plano({ pedido: "fable", daConta: "opus" }).model, "claude-fable-5-2");
  assert.equal(e.plano({ pedido: "opus", daConta: "opus" }).model, undefined);
  // Conta que não fixa modelo: sem pedido, o turno vai como sempre foi.
  assert.deepEqual(e.plano({ pedido: null, daConta: "" }), { chave: "padrao", model: undefined, desceu: false, semSaida: false });
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: "" }), ""), null);
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: "sonnet", daConta: fable }), fable), "Sonnet 5.5");
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: fable }), fable), "Fable 5.2");
});

test("backend: no limite o plano desce só o que está no limite, um degrau por vez, e diz quando não há saída", () => {
  const e = mc.criar();
  const fable = "claude-fable-5-2";
  const com = (...ks) => (k) => ks.includes(k);
  assert.deepEqual(e.plano({ pedido: null, daConta: fable, limitado: com("fable") }), { chave: "opus", model: "claude-opus-5-5", desceu: true, semSaida: false });
  assert.equal(e.plano({ pedido: null, daConta: fable, limitado: com("fable", "opus") }).chave, "sonnet");
  // O limite de um degrau de baixo não mexe em quem está acima dele.
  assert.deepEqual(e.plano({ pedido: null, daConta: fable, limitado: com("sonnet") }), { chave: "fable", model: undefined, desceu: false, semSaida: false });
  // Descendo, volta ao degrau da conta sem --model (conta no Opus, pedido Fable no limite).
  assert.deepEqual(e.plano({ pedido: "fable", daConta: "opus", limitado: com("fable") }), { chave: "opus", model: undefined, desceu: true, semSaida: false });
  // Padrão desconhecido no limite: Opus, a reserva de sempre.
  assert.deepEqual(e.plano({ pedido: null, daConta: "", limitado: com("padrao") }), { chave: "opus", model: "claude-opus-5-5", desceu: true, semSaida: false });
  // Tudo no limite: tenta o de partida assim mesmo e avisa que não há para onde descer.
  assert.deepEqual(e.plano({ pedido: "sonnet", daConta: fable, limitado: com("sonnet", "haiku") }), { chave: "sonnet", model: "claude-sonnet-5-5", desceu: false, semSaida: true });
  assert.equal(e.abaixo("haiku"), null); assert.equal(e.abaixo("fable"), "opus"); assert.equal(e.abaixo("padrao"), "opus");
});

test("backend: a lista do botão usa o nome do modelo da conta no degrau dela, e o MODEL_FALLBACK antigo vira o nome do degrau da família", () => {
  assert.deepEqual(mc.criar().lista("claude-fable-5-1[1m]").map((d) => d.rotulo), ["Fable 5.1", "Opus 5.5", "Sonnet 5.5", "Haiku 5.5"]);
  assert.deepEqual(mc.criar().lista("").map((d) => d.chave), ["fable", "opus", "sonnet", "haiku"]);
  const antigo = mc.criar({ reserva: "claude-opus-4-8" });
  assert.equal(antigo.idDe("opus"), "claude-opus-4-8");
  assert.equal(antigo.plano({ pedido: null, daConta: "fable", limitado: (k) => k === "fable" }).model, "claude-opus-4-8");
  assert.equal(mc.criar({ reserva: "modelo-da-casa" }).idDe("opus"), "claude-opus-5-5", "reserva fora da escada não troca degrau nenhum");
});

const STATUS = { lista: [{ chave: "fable", rotulo: "Fable 5.2" }, { chave: "opus", rotulo: "Opus 5.5" }, { chave: "sonnet", rotulo: "Sonnet 5.5" }, { chave: "haiku", rotulo: "Haiku 5.5" }], padrao: "fable", emUso: "fable", limitados: [] };

test("app: lê o campo `modelos` do /status; backend antigo ou lixo = sem botão", () => {
  assert.deepEqual(lerModelosClaude(STATUS), STATUS);
  for (const v of [undefined, null, "x", {}, { lista: [] }, { lista: [{ chave: "gpt" }] }]) assert.equal(lerModelosClaude(v), null, JSON.stringify(v));
  // Campo torto não derruba: degrau repetido ou desconhecido sai, rótulo vazio vira o nome, o resto ganha o padrão.
  assert.deepEqual(lerModelosClaude({ lista: [{ chave: "opus", rotulo: "  " }, { chave: "opus", rotulo: "outro" }, { chave: "x" }, null], padrao: "gpt", emUso: 7, limitados: ["opus", "x", 3] }),
    { lista: [{ chave: "opus", rotulo: "Opus" }], padrao: null, emUso: "padrao", limitados: ["opus"] });
  assert.deepEqual([...ESCADA_CLAUDE], ["fable", "opus", "sonnet", "haiku"]);
  assert.ok(ehModeloClaude("haiku")); assert.ok(!ehModeloClaude("padrao")); assert.ok(!ehModeloClaude(null));
});

test("app: o menu marca a escolha (ou o modelo da conta), diz qual é o padrão e o que está no limite", () => {
  const m = lerModelosClaude(STATUS);
  const semEscolha = menuDeModelosClaude(m, null);
  assert.deepEqual(semEscolha.map((i) => [i.chave, i.rotulo, i.atual]), [["fable", "Fable 5.2", true], ["opus", "Opus 5.5", false], ["sonnet", "Sonnet 5.5", false], ["haiku", "Haiku 5.5", false]]);
  assert.match(semEscolha[0].desc, /padrão desta máquina/);
  assert.ok(semEscolha.slice(1).every((i) => !/padrão desta máquina/.test(i.desc)));
  assert.deepEqual(menuDeModelosClaude(m, "sonnet").filter((i) => i.atual).map((i) => i.chave), ["sonnet"]);
  const noLimite = menuDeModelosClaude({ ...m, emUso: "opus", limitados: ["fable"] }, null);
  assert.match(noLimite[0].desc, /no limite de uso agora/); assert.equal(noLimite[0].limitado, true); assert.equal(noLimite[1].limitado, false);
  // Clicar no degrau da conta apaga a escolha (o turno volta a ir sem --model); nos outros, grava o degrau.
  assert.equal(escolhaAoClicar(m, "fable"), null); assert.equal(escolhaAoClicar(m, "haiku"), "haiku"); assert.equal(escolhaAoClicar(m, null), null);
  assert.equal(degrauPedido(m, null), "fable"); assert.equal(degrauPedido(m, "opus"), "opus");
});

test("app: conta sem modelo fixo ganha o item \"Padrão da conta\" para a pessoa poder desfazer a escolha", () => {
  const m = lerModelosClaude({ ...STATUS, padrao: null, emUso: "padrao" });
  const itens = menuDeModelosClaude(m, null);
  assert.deepEqual(itens.map((i) => [i.chave, i.atual]), [[null, true], ["fable", false], ["opus", false], ["sonnet", false], ["haiku", false]]);
  assert.equal(itens[0].rotulo, "Padrão da conta");
  assert.deepEqual(menuDeModelosClaude(m, "opus").filter((i) => i.atual).map((i) => i.chave), ["opus"]);
  assert.equal(escolhaAoClicar(m, "fable"), "fable");
  assert.deepEqual(botaoDoModeloClaude(m, null), { letra: "C", titulo: "Modelo do Claude nesta máquina: o padrão da conta", noLimite: false });
});

test("app: o botão mostra a inicial do modelo que responde agora e avisa quando o limite tirou o turno do escolhido", () => {
  const m = lerModelosClaude(STATUS);
  assert.deepEqual(botaoDoModeloClaude(m, null), { letra: "F", titulo: "Modelo do Claude nesta máquina: Fable 5.2", noLimite: false });
  assert.deepEqual(botaoDoModeloClaude({ ...m, emUso: "haiku" }, "haiku"), { letra: "H", titulo: "Modelo do Claude nesta máquina: Haiku 5.5", noLimite: false });
  assert.deepEqual(botaoDoModeloClaude({ ...m, emUso: "opus", limitados: ["fable"] }, null), { letra: "O", titulo: "Modelo do Claude: Fable 5.2 no limite de uso; respondendo com Opus 5.5", noLimite: true });
  assert.deepEqual(botaoDoModeloClaude({ ...m, emUso: "haiku", limitados: ["sonnet"] }, "sonnet"), { letra: "H", titulo: "Modelo do Claude: Sonnet 5.5 no limite de uso; respondendo com Haiku 5.5", noLimite: true });
});

test("preferências: o modelo do Claude por máquina só guarda degrau da escada em máquina de nome válido", () => {
  const s = normalizeSettings({ claudeModelByHost: { colima: "opus", "x y": "opus", local: "gpt-9", outra: "haiku", mais: null } });
  assert.deepEqual(s.claudeModelByHost, { colima: "opus", outra: "haiku" });
  assert.deepEqual(normalizeSettings({}).claudeModelByHost, {});
  assert.deepEqual(normalizeSettings({ claudeModelByHost: "x" }).claudeModelByHost, {});
});
