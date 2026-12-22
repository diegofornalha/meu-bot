/**
 * Seletor de modelo do Claude, parte pura: a escada do backend (backend-colima/modelo-claude.js), o que o app lê do
 * /status e monta no botão e no menu (src/shared/modelo-claude.ts) e a preferência por máquina (settings-normalize).
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { ADDON_MODELO_AVANCADO, ESCADA_CLAUDE, SLUG_MODELO_AVANCADO, botaoDoModeloClaude, degrauPedido, ehModeloClaude, escolhaAoClicar, escolhaBloqueada, lerModelosClaude, menuDeModelosClaude } from "../../dist/shared/modelo-claude.js";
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
  assert.equal(mc.rotulo("claude-opus-5-6"), "Opus 5.6");
  assert.equal(mc.rotulo("claude-sonnet-5-6-20261001"), "Sonnet 5.6");
  assert.equal(mc.rotulo("claude-opus-5"), "Opus 5");
  assert.equal(mc.rotulo("haiku"), "Haiku");
  assert.equal(mc.rotulo("modelo-da-casa"), "modelo-da-casa");
  assert.equal(mc.rotulo(""), null);
});

test("backend: o pedido do app só vale se for um degrau da escada", () => {
  for (const k of ["fable", "opus", "sonnet", "haiku"]) assert.equal(mc.lerPedido(k), k);
  assert.equal(mc.lerPedido(" Opus "), "opus");
  for (const v of [undefined, null, "", "claude-opus-5-6", "padrao", 3, ["opus"], "opus --dangerously"]) assert.equal(mc.lerPedido(v), null, String(v));
});

test("backend: o plano do turno parte do pedido ou da conta, e o degrau da conta sai sem --model", () => {
  const e = mc.criar();
  const fable = "claude-fable-5-2[1m]";
  assert.deepEqual(e.plano({ pedido: null, daConta: fable }), { chave: "fable", model: undefined, desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  assert.deepEqual(e.plano({ pedido: "fable", daConta: fable }), { chave: "fable", model: undefined, desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  assert.deepEqual(e.plano({ pedido: "haiku", daConta: fable }), { chave: "haiku", model: "claude-haiku-5-5", desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  // Conta no Opus só pelo apelido: pedir o Fable sobe (com o nome do modelo), e o Opus dela leva a versão da escada
  // (quem decide a versão é o backend, não o Claude Code da máquina).
  assert.equal(e.plano({ pedido: "fable", daConta: "opus" }).model, "claude-fable-5-2");
  assert.deepEqual(e.plano({ pedido: "opus", daConta: "opus" }), { chave: "opus", model: "claude-opus-5-6", desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: true });
  assert.deepEqual(e.plano({ pedido: null, daConta: " Opus " }), { chave: "opus", model: "claude-opus-5-6", desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: true });
  assert.equal(e.plano({ pedido: "sonnet", daConta: "opus" }).apelido, false, "escolhido no app não é apelido da conta");
  // Nome inteiro, ou apelido com sufixo, é escolha de quem configurou a conta: sai sem --model, como sempre.
  for (const daConta of ["claude-opus-4-8", "claude-opus-5-5[1m]", "opus[1m]"]) assert.deepEqual(e.plano({ pedido: null, daConta }), { chave: "opus", model: undefined, desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false }, daConta);
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: "opus" }), "opus"), "Opus 5.6");
  // Conta que não fixa modelo: sem pedido, o turno vai como sempre foi.
  assert.deepEqual(e.plano({ pedido: null, daConta: "" }), { chave: "padrao", model: undefined, desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: "" }), ""), null);
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: "sonnet", daConta: fable }), fable), "Sonnet 5.6");
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: fable }), fable), "Fable 5.2");
});

test("backend: no limite o plano desce só o que está no limite, um degrau por vez, e diz quando não há saída", () => {
  const e = mc.criar();
  const fable = "claude-fable-5-2";
  const com = (...ks) => (k) => ks.includes(k);
  assert.deepEqual(e.plano({ pedido: null, daConta: fable, limitado: com("fable") }), { chave: "opus", model: "claude-opus-5-6", desceu: true, semSaida: false, barrado: false, porRegra: false, apelido: false });
  assert.equal(e.plano({ pedido: null, daConta: fable, limitado: com("fable", "opus") }).chave, "sonnet");
  // O limite de um degrau de baixo não mexe em quem está acima dele.
  assert.deepEqual(e.plano({ pedido: null, daConta: fable, limitado: com("sonnet") }), { chave: "fable", model: undefined, desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  // Descendo, volta ao degrau da conta sem --model (conta no Opus, pedido Fable no limite).
  assert.deepEqual(e.plano({ pedido: "fable", daConta: "claude-opus-4-8", limitado: com("fable") }), { chave: "opus", model: undefined, desceu: true, semSaida: false, barrado: false, porRegra: false, apelido: false });
  assert.deepEqual(e.plano({ pedido: "fable", daConta: "opus", limitado: com("fable") }), { chave: "opus", model: "claude-opus-5-6", desceu: true, semSaida: false, barrado: false, porRegra: false, apelido: true });
  // Padrão desconhecido no limite: Opus, a reserva de sempre.
  assert.deepEqual(e.plano({ pedido: null, daConta: "", limitado: com("padrao") }), { chave: "opus", model: "claude-opus-5-6", desceu: true, semSaida: false, barrado: false, porRegra: false, apelido: false });
  // Tudo no limite: tenta o de partida assim mesmo e avisa que não há para onde descer.
  assert.deepEqual(e.plano({ pedido: "sonnet", daConta: fable, limitado: com("sonnet", "haiku") }), { chave: "sonnet", model: "claude-sonnet-5-6", desceu: false, semSaida: true, barrado: false, porRegra: false, apelido: false });
  assert.equal(e.abaixo("haiku"), null); assert.equal(e.abaixo("fable"), "opus"); assert.equal(e.abaixo("padrao"), "opus");
});

test("backend: a lista do botão usa o nome do modelo da conta no degrau dela, e o MODEL_FALLBACK antigo vira o nome do degrau da família", () => {
  assert.deepEqual(mc.criar().lista("claude-fable-5-1[1m]").map((d) => d.rotulo), ["Fable 5.1", "Opus 5.6", "Sonnet 5.6", "Haiku 5.5"]);
  assert.deepEqual(mc.criar().lista("").map((d) => d.chave), ["fable", "opus", "sonnet", "haiku"]);
  const antigo = mc.criar({ reserva: "claude-opus-4-8" });
  assert.equal(antigo.idDe("opus"), "claude-opus-4-8");
  assert.equal(antigo.plano({ pedido: null, daConta: "fable", limitado: (k) => k === "fable" }).model, "claude-opus-4-8");
  assert.equal(mc.criar({ reserva: "modelo-da-casa" }).idDe("opus"), "claude-opus-5-6", "reserva fora da escada não troca degrau nenhum");
});

test("backend: apelido da conta, e o nome de quem respondeu a cada pedido vale mais que o suposto", () => {
  for (const v of ["opus", " Sonnet ", "HAIKU", "fable"]) assert.equal(mc.ehApelido(v), true, v);
  for (const v of ["", null, undefined, "opus[1m]", "claude-opus-5-6", "mythos", "gpt-9"]) assert.equal(mc.ehApelido(v), false, String(v));
  assert.equal(mc.pedidoDe("Claude-Opus-5-6", "opus"), "claude-opus-5-6");
  assert.equal(mc.pedidoDe(undefined, " Opus[1m] "), "conta:opus[1m]");
  assert.equal(mc.pedidoDe(undefined, ""), "conta:"); assert.equal(mc.pedidoDe(undefined, null), "conta:");
  for (const v of ["claude-opus-5-6", "claude-opus-5-6-20261201", "claude-3-5-haiku-20241022"]) assert.equal(mc.ehNomeReal(v), true, v);
  for (const v of ["<synthetic>", "", null, 7, "opus", "claude-", "claude-x y"]) assert.equal(mc.ehNomeReal(v), false, String(v));

  const e = mc.criar();
  // Apelido: o menu já diz a versão da escada, sem esperar ninguém responder.
  assert.deepEqual(e.lista("opus").map((d) => d.rotulo), ["Fable 5.2", "Opus 5.6", "Sonnet 5.6", "Haiku 5.5"]);
  // Conta com apelido e sufixo: a CLI resolve; até alguém responder o nome fica sem número, depois é o de quem respondeu.
  assert.equal(e.lista("opus[1m]")[1].rotulo, "Opus");
  const vistos = { "conta:opus[1m]": "claude-opus-5-5", "claude-sonnet-5-6": "claude-sonnet-5-6-20261201", "claude-haiku-5-5": "claude-opus-5-6", "claude-fable-5-2": "<synthetic>" };
  assert.deepEqual(e.lista("opus[1m]", vistos).map((d) => d.rotulo), ["Fable 5.2", "Opus 5.5", "Sonnet 5.6", "Haiku 5.5"], "resposta de outra família não vira nome do degrau");
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: "opus[1m]" }), "opus[1m]", vistos), "Opus 5.5");
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: "opus[1m]" }), "opus[1m]"), "Opus");
  // Conta que não fixa modelo: sem ninguém ter respondido não há nome; depois, o de quem respondeu.
  assert.equal(e.rotuloDoPlano(e.plano({ pedido: null, daConta: "" }), "", { "conta:": "claude-opus-5-6" }), "Opus 5.6");
  // O visto de uma versão antiga da escada não vale para a nova: a chave é o pedido.
  assert.deepEqual(e.lista("opus", { "claude-opus-5-5": "claude-opus-5-5" }).map((d) => d.rotulo)[1], "Opus 5.6");
  for (const lixo of [null, undefined, "x", 3, []]) assert.equal(e.lista("opus", lixo)[1].rotulo, "Opus 5.6");
});

const STATUS = { lista: [{ chave: "fable", rotulo: "Fable 5.2" }, { chave: "opus", rotulo: "Opus 5.6" }, { chave: "sonnet", rotulo: "Sonnet 5.6" }, { chave: "haiku", rotulo: "Haiku 5.5" }], padrao: "fable", emUso: "fable", limitados: [], bloqueados: [] };

test("app: lê o campo `modelos` do /status; backend antigo ou lixo = sem botão", () => {
  assert.deepEqual(lerModelosClaude(STATUS), STATUS);
  for (const v of [undefined, null, "x", {}, { lista: [] }, { lista: [{ chave: "gpt" }] }]) assert.equal(lerModelosClaude(v), null, JSON.stringify(v));
  // Campo torto não derruba: degrau repetido ou desconhecido sai, rótulo vazio vira o nome, o resto ganha o padrão.
  assert.deepEqual(lerModelosClaude({ lista: [{ chave: "opus", rotulo: "  " }, { chave: "opus", rotulo: "outro" }, { chave: "x" }, null], padrao: "gpt", emUso: 7, limitados: ["opus", "x", 3] }),
    { lista: [{ chave: "opus", rotulo: "Opus" }], padrao: null, emUso: "padrao", limitados: ["opus"], bloqueados: [] });
  // Backend de antes do adicional não manda `bloqueados`: nenhum degrau com cadeado.
  const { bloqueados: _b, ...antigo } = STATUS;
  assert.deepEqual(lerModelosClaude(antigo).bloqueados, []);
  assert.deepEqual(lerModelosClaude({ ...STATUS, bloqueados: ["fable", "gpt", 3] }).bloqueados, ["fable"]);
  assert.deepEqual(lerModelosClaude({ ...STATUS, bloqueados: ["fable", "opus", "sonnet", "haiku"] }).bloqueados, [], "a escada inteira bloqueada é resposta torta: o menu não tranca");
  assert.deepEqual([...ESCADA_CLAUDE], ["fable", "opus", "sonnet", "haiku"]);
  assert.ok(ehModeloClaude("haiku")); assert.ok(!ehModeloClaude("padrao")); assert.ok(!ehModeloClaude(null));
});

test("app: o menu marca a escolha (ou o modelo da conta), diz qual é o padrão e o que está no limite", () => {
  const m = lerModelosClaude(STATUS);
  const semEscolha = menuDeModelosClaude(m, null);
  assert.deepEqual(semEscolha.map((i) => [i.chave, i.rotulo, i.atual]), [["fable", "Fable 5.2", true], ["opus", "Opus 5.6", false], ["sonnet", "Sonnet 5.6", false], ["haiku", "Haiku 5.5", false]]);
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
  assert.deepEqual(botaoDoModeloClaude({ ...m, emUso: "opus", limitados: ["fable"] }, null), { letra: "O", titulo: "Modelo do Claude: Fable 5.2 no limite de uso; respondendo com Opus 5.6", noLimite: true });
  assert.deepEqual(botaoDoModeloClaude({ ...m, emUso: "haiku", limitados: ["sonnet"] }, "sonnet"), { letra: "H", titulo: "Modelo do Claude: Sonnet 5.6 no limite de uso; respondendo com Haiku 5.5", noLimite: true });
});

test("preferências: o modelo do Claude por máquina só guarda degrau da escada em máquina de nome válido", () => {
  const s = normalizeSettings({ claudeModelByHost: { colima: "opus", "x y": "opus", local: "gpt-9", outra: "haiku", mais: null } });
  assert.deepEqual(s.claudeModelByHost, { colima: "opus", outra: "haiku" });
  assert.deepEqual(normalizeSettings({}).claudeModelByHost, {});
  assert.deepEqual(normalizeSettings({ claudeModelByHost: "x" }).claudeModelByHost, {});
});

// ---- O modelo do topo como adicional pago no Claude Code Compartilhado (17 dez 2026)

test("backend: sem o adicional, o turno não parte do topo nem do padrão desconhecido da conta, e sai com --model do degrau de baixo", () => {
  const e = mc.criar();
  const fable = "claude-fable-5-2[1m]";
  assert.equal(mc.TOPO, "fable");
  // Conta sem modelo fixo: sem --model a CLI escolheria, e pode ser o topo. Parte do Opus, com o nome dele.
  assert.deepEqual(e.plano({ pedido: null, daConta: "", semTopo: true }), { chave: "opus", model: "claude-opus-5-6", desceu: false, semSaida: false, barrado: false, porRegra: true, apelido: false });
  // O topo pedido pelo app, ou fixado no settings.json da conta: parte de baixo e diz que foi barrado.
  assert.deepEqual(e.plano({ pedido: "fable", daConta: "", semTopo: true }), { chave: "opus", model: "claude-opus-5-6", desceu: false, semSaida: false, barrado: true, porRegra: true, apelido: false });
  assert.deepEqual(e.plano({ pedido: null, daConta: fable, semTopo: true }), { chave: "opus", model: "claude-opus-5-6", desceu: false, semSaida: false, barrado: true, porRegra: true, apelido: false });
  // Degrau de baixo escolhido, ou fixado na conta: a regra não mexe (o da conta segue sem --model).
  assert.deepEqual(e.plano({ pedido: "sonnet", daConta: fable, semTopo: true }), { chave: "sonnet", model: "claude-sonnet-5-6", desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  assert.deepEqual(e.plano({ pedido: null, daConta: "opus[1m]", semTopo: true }), { chave: "opus", model: undefined, desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  // O limite continua descendo a partir do degrau de partida.
  assert.deepEqual(e.plano({ pedido: null, daConta: "", semTopo: true, limitado: (k) => k === "opus" }), { chave: "sonnet", model: "claude-sonnet-5-6", desceu: true, semSaida: false, barrado: false, porRegra: true, apelido: false });
  // Com o adicional (ou fora do Compartilhado) nada muda.
  for (const semTopo of [false, undefined, "sim"]) assert.deepEqual(e.plano({ pedido: null, daConta: "", semTopo }), { chave: "padrao", model: undefined, desceu: false, semSaida: false, barrado: false, porRegra: false, apelido: false });
  assert.equal(e.plano({ pedido: "fable", daConta: "", semTopo: false }).model, "claude-fable-5-2");
});

test("backend: o que é do topo (o que o Claude Code Global recusa a quem não tem o adicional)", () => {
  for (const m of ["fable", "claude-fable-5-2", "claude-fable-5-2[1m]", "claude-mythos-5-2", "Claude-Fable-5-2-20261101"]) assert.equal(mc.ehDoTopo(m), true, m);
  for (const m of ["opus", "claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5", "claude-3-5-haiku-20241022", "", null, undefined, "modelo-qualquer"]) assert.equal(mc.ehDoTopo(m), false, String(m));
});

const SEM_ADICIONAL = { ...STATUS, padrao: null, emUso: "opus", bloqueados: ["fable"] };

test("app: o degrau que pede o adicional sai com cadeado e preço, não é a escolha, e quem não escolheu está no primeiro livre", () => {
  const m = lerModelosClaude(SEM_ADICIONAL);
  assert.equal(degrauPedido(m, null), "opus");
  assert.equal(degrauPedido(m, "fable"), "opus", "escolha antiga num degrau bloqueado não vale");
  assert.equal(degrauPedido(m, "haiku"), "haiku");
  const itens = menuDeModelosClaude(m, null, "R$ 97");
  assert.deepEqual(itens.map((i) => [i.chave, i.atual, i.bloqueado]), [["fable", false, true], ["opus", true, false], ["sonnet", false, false], ["haiku", false, false]], "sem o item Padrão da conta: o padrão de quem não tem o adicional é o primeiro livre");
  assert.equal(itens[0].desc, "o mais capaz · adicional de R$ 97 por mês · toque para contratar");
  assert.equal(menuDeModelosClaude(m, null)[0].desc, "o mais capaz · adicional pago · toque para contratar", "sem o preço do catálogo, não inventa um");
  assert.equal(menuDeModelosClaude({ ...m, limitados: ["fable"] }, null)[0].limitado, false, "bloqueado não aparece como no limite");
  // A conta que fixa o topo no settings.json: o padrão dela também não vale.
  const fixa = lerModelosClaude({ ...SEM_ADICIONAL, padrao: "fable" });
  assert.equal(degrauPedido(fixa, null), "opus");
  assert.deepEqual(menuDeModelosClaude(fixa, null).filter((i) => i.atual).map((i) => i.chave), ["opus"]);
  // O botão mostra o que responde, sem dizer "no limite".
  assert.deepEqual(botaoDoModeloClaude(m, null), { letra: "O", titulo: "Modelo do Claude nesta máquina: Opus 5.6", noLimite: false });
  assert.deepEqual(botaoDoModeloClaude(m, "fable"), { letra: "O", titulo: "Modelo do Claude nesta máquina: Opus 5.6", noLimite: false });
  assert.equal(botaoDoModeloClaude({ ...m, emUso: "sonnet", limitados: ["opus"] }, null).noLimite, true, "o limite do degrau livre ainda aparece");
});

test("app: clicar no degrau bloqueado não grava escolha; a escolha antiga nele é desfeita", () => {
  const m = lerModelosClaude(SEM_ADICIONAL);
  assert.equal(escolhaAoClicar(m, "fable", null), null);
  assert.equal(escolhaAoClicar(m, "fable", "sonnet"), "sonnet", "fica a escolha que estava");
  assert.equal(escolhaAoClicar(m, "fable", "fable"), null);
  assert.equal(escolhaAoClicar(m, "opus", "sonnet"), null, "o primeiro livre é o padrão de quem não tem o adicional: volta a não escolher");
  assert.equal(escolhaAoClicar(m, "haiku", null), "haiku");
  assert.equal(escolhaBloqueada(m, "fable"), true);
  assert.equal(escolhaBloqueada(m, "opus"), false);
  assert.equal(escolhaBloqueada(m, null), false);
  // Sem bloqueio, tudo como antes.
  const livre = lerModelosClaude(STATUS);
  assert.equal(escolhaAoClicar(livre, "fable"), null);
  assert.equal(escolhaAoClicar(livre, "opus"), "opus");
  assert.equal(escolhaBloqueada(livre, "fable"), false);
  assert.equal(menuDeModelosClaude(livre, null).some((i) => i.bloqueado), false);
});

test("o adicional tem o mesmo nome no app e no backend da máquina", async () => {
  const { createRequire } = await import("node:module");
  const req = createRequire(import.meta.url);
  const { ADDONS } = req("../../dist/main/app/variant-core.js");
  const licenca = req("../../backend-colima/licenca.js");
  assert.equal(ADDON_MODELO_AVANCADO, "meu-bot-modelo-avancado");
  const a = ADDONS.find((x) => x.nome === ADDON_MODELO_AVANCADO);
  assert.ok(a, "o adicional está em ADDONS do app");
  assert.deepEqual([a.modulos, a.semLicenca], [false, false], "não traz módulos: quem aplica é a máquina compartilhada");
  assert.ok(licenca.ADDONS.includes(ADDON_MODELO_AVANCADO), "e em ADDONS do backend");
  assert.match(SLUG_MODELO_AVANCADO, /^[a-z0-9-]+$/);
});
