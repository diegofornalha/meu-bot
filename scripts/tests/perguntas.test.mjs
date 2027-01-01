/**
 * Perguntas com opções (módulo Sugestões): as regras puras do backend (perguntas.js, modulos.perguntasLigadas, o resumo
 * em tool-events.js) e, com o server.js de pé e um `claude` de mentira que fala em duas vias, o caminho inteiro: a
 * pergunta chega no stream, a resposta volta pela rota e a CLI recebe a linha certa. O que não pode acontecer: um turno
 * sem o pedido do app ou sem o módulo ir em duas vias, uma pergunta ficar esperando depois de o turno acabar, ou a CLI
 * ficar aberta depois do resultado.
 */
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const require = createRequire(import.meta.url);
const pg = require(path.join(BACKEND, "perguntas.js"));
const mb = require(path.join(BACKEND, "modulos.js"));
const te = require(path.join(BACKEND, "tool-events.js"));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

const COR = { question: "Qual cor você prefere?", header: "Cor", options: [{ label: "Azul", description: "O azul de sempre" }, { label: "Verde", description: "O verde novo" }], multiSelect: false };
const FRUTAS = { question: "Quais frutas você quer?", header: "Frutas", options: [{ label: "Maçã", description: "" }, { label: "Uva", description: "" }, { label: "Manga", description: "" }], multiSelect: true };

test("duas vias só com a CLI no piso, o pedido do app, a conversa ao vivo e um perfil de conversa", () => {
  assert.deepEqual(["2.1.357", "2.1.358 (Claude Code)", "2.1.400", "2.2.0", "3.0.0", "", null, "sem número"].map(pg.cliTemPerguntas), [false, true, true, true, true, false, false, false]);
  const ok = { nome: "agente", cabecalho: "1", live: true, versao: "2.1.358 (Claude Code)" };
  assert.equal(pg.pedido(ok), true); assert.equal(pg.pedido({ ...ok, nome: "planejar" }), true);
  for (const fora of [{ nome: "tarefa" }, { nome: "whatsapp" }, { nome: "lateral" }, { nome: "escritor" }, { nome: "claudecode" }, { cabecalho: undefined }, { cabecalho: "sim" }, { cabecalho: ["1"] }, { live: false }, { live: undefined }, { versao: "2.1.310" }, { versao: "" }]) assert.equal(pg.pedido({ ...ok, ...fora }), false, JSON.stringify(fora));
  assert.deepEqual(pg.ARGS, ["--input-format", "stream-json", "--permission-prompt-tool", "stdio"]);
  assert.deepEqual(pg.BLOQUEADAS, ["EnterPlanMode", "ExitPlanMode"], "o modo de plano da CLI fica fora: o do meu-bot é o perfil Planejar");
  assert.deepEqual(mb.unirBloqueadas(["Bash"], pg.BLOQUEADAS), ["Bash", "EnterPlanMode", "ExitPlanMode"], "passam pelo filtro de nomes do --disallowedTools");
});

test("o pedido vai à CLI numa linha JSON só, por mais linhas que tenha", () => {
  const linha = pg.linhaDoUsuario("oi\ncom duas linhas e \"aspas\"");
  assert.ok(linha.endsWith("\n")); assert.equal(linha.indexOf("\n"), linha.length - 1);
  assert.deepEqual(JSON.parse(linha), { type: "user", message: { role: "user", content: [{ type: "text", text: "oi\ncom duas linhas e \"aspas\"" }] }, parent_tool_use_id: null, session_id: "" });
});

test("a pergunta da CLI vira o que o app desenha; o que não dá para mostrar é recusado", () => {
  const n = pg.normalizar({ questions: [COR, FRUTAS] });
  assert.deepEqual(n, { perguntas: [
    { pergunta: "Qual cor você prefere?", cabecalho: "Cor", opcoes: [{ rotulo: "Azul", descricao: "O azul de sempre" }, { rotulo: "Verde", descricao: "O verde novo" }], multipla: false },
    { pergunta: "Quais frutas você quer?", cabecalho: "Frutas", opcoes: [{ rotulo: "Maçã", descricao: "" }, { rotulo: "Uva", descricao: "" }, { rotulo: "Manga", descricao: "" }], multipla: true },
  ] });
  const curta = pg.normalizar({ questions: [{ question: "P?", header: "x".repeat(200), options: [{ label: "A", description: "d".repeat(3000) }, { label: "B" }] }] });
  assert.equal(curta.perguntas[0].cabecalho.length, 60); assert.equal(curta.perguntas[0].opcoes[0].descricao.length, 1000); assert.equal(curta.perguntas[0].opcoes[1].descricao, ""); assert.equal(curta.perguntas[0].multipla, false);
  const op = (n2) => Array.from({ length: n2 }, (_, i) => ({ label: `o${i}` }));
  const ruins = [null, "texto", {}, { questions: "x" }, { questions: [] }, { questions: Array.from({ length: 7 }, (_, i) => ({ question: `p${i}`, options: op(2) })) }, { questions: [null] },
    { questions: [{ options: op(2) }] }, { questions: [{ question: "  ", options: op(2) }] }, { questions: [{ question: "x".repeat(2001), options: op(2) }] }, { questions: [COR, COR] },
    { questions: [{ question: "P?" }] }, { questions: [{ question: "P?", options: [] }] }, { questions: [{ question: "P?", options: op(9) }] }, { questions: [{ question: "P?", options: [null] }] },
    { questions: [{ question: "P?", options: [{ label: "" }] }] }, { questions: [{ question: "P?", options: [{ label: "A" }, { label: "A" }] }] }, { questions: [{ question: "P?", options: [{ label: "r".repeat(301) }] }] }];
  for (const r of ruins) assert.equal(pg.normalizar(r), null, JSON.stringify(r).slice(0, 80));
});

test("as respostas do app viram o que a CLI espera: o rótulo, a lista na múltipla escolha, o texto do Outro como veio", () => {
  const { perguntas } = pg.normalizar({ questions: [COR, FRUTAS] });
  assert.deepEqual(pg.montar(perguntas, ["Verde", ["Maçã", "Uva"]]), { "Qual cor você prefere?": "Verde", "Quais frutas você quer?": ["Maçã", "Uva"] });
  assert.deepEqual(pg.montar(perguntas, [["  Roxo, que não estava na lista "], "Manga"]), { "Qual cor você prefere?": "Roxo, que não estava na lista", "Quais frutas você quer?": ["Manga"] }, "apara, e aceita o formato da outra");
  assert.deepEqual(pg.montar(perguntas, ["Azul", ["Uva", " Uva", "Maçã"]])["Quais frutas você quer?"], ["Uva", "Maçã"], "sem repetidos");
  for (const r of [undefined, [], ["Verde"], ["Verde", ["Uva"], "a mais"], ["", ["Uva"]], ["Verde", []], [3, ["Uva"]], ["Verde", [""]], ["Verde", ["Uva", 7]], [["Azul", "Verde"], ["Uva"]], ["x".repeat(2001), ["Uva"]], ["Verde", Array.from({ length: 13 }, (_, i) => `f${i}`)]]) assert.equal(pg.montar(perguntas, r), null, String(JSON.stringify(r)).slice(0, 60));
});

test("as linhas de controle: aceita com as respostas junto da entrada original, recusa com a frase, erro para o que é desconhecido", () => {
  const entrada = { questions: [COR], campoNovoDaCli: 1 };
  assert.deepEqual(pg.permitida("r1", entrada, { "Qual cor você prefere?": "Verde" }), { type: "control_response", response: { subtype: "success", request_id: "r1", response: { behavior: "allow", updatedInput: { questions: [COR], campoNovoDaCli: 1, answers: { "Qual cor você prefere?": "Verde" } } } } });
  assert.deepEqual(pg.recusa("r2", "não"), { type: "control_response", response: { subtype: "success", request_id: "r2", response: { behavior: "deny", message: "não" } } });
  assert.deepEqual(pg.erroDeControle("r3", "sem suporte"), { type: "control_response", response: { subtype: "error", request_id: "r3", error: "sem suporte" } });
  assert.deepEqual(pg.chunk("c1", 7, "agente", { id: "p1", fim: true }), { id: "c1", object: "chat.completion.chunk", created: 7, model: "agente", choices: [{ index: 0, delta: {}, finish_reason: null }], x_meu_bot: { pergunta: { id: "p1", fim: true } } });
  assert.equal(pg.recusouAsOpcoes({ code: "cli_failed", stderr: "error: unknown option '--permission-prompt-tool'" }), true);
  assert.equal(pg.recusouAsOpcoes({ code: "cli_failed", message: "CLI saiu com código 1 sem texto", stderr: "Error: --input-format=stream-json requires --output-format" }), true);
  for (const e of [null, { code: "cli_failed", stderr: "segfault" }, { code: "timeout", stderr: "unknown option" }, { code: "auth", message: "permission-prompt-tool" }]) assert.equal(pg.recusouAsOpcoes(e), false);
});

test("a espera: só quem recebeu o id responde, resposta torta não gasta a pergunta, e ela vale uma vez", () => {
  const espera = pg.criarEspera(); const linhas = [];
  assert.equal(espera.registrar("req", { questions: [] }, () => {}), null, "pergunta que não dá para mostrar não entra");
  assert.equal(espera.registrar("", { questions: [COR] }, () => {}), null);
  const p = espera.registrar("req-1", { questions: [COR, FRUTAS] }, (linha, pulou) => linhas.push([linha, pulou]));
  assert.match(p.id, /^[0-9a-f]{24}$/); assert.equal(p.perguntas.length, 2); assert.equal(espera.esperando, 1);
  assert.deepEqual(espera.responder("outro-id", { respostas: ["Verde", ["Uva"]] }), { erro: pg.MSG_JA_NAO_ESPERA });
  for (const torta of [null, {}, { respostas: ["Verde"] }, { respostas: "Verde" }, { pular: "sim" }]) assert.deepEqual(espera.responder(p.id, torta), { erro: pg.MSG_RESPOSTA_INVALIDA }, JSON.stringify(torta));
  assert.equal(espera.esperando, 1); assert.equal(linhas.length, 0);
  assert.deepEqual(espera.responder(p.id, { respostas: ["Verde", ["Maçã", "Uva"]] }), { ok: true });
  assert.deepEqual(linhas, [[pg.permitida("req-1", { questions: [COR, FRUTAS] }, { "Qual cor você prefere?": "Verde", "Quais frutas você quer?": ["Maçã", "Uva"] }), false]]);
  assert.deepEqual(espera.responder(p.id, { respostas: ["Azul", ["Uva"]] }), { erro: pg.MSG_JA_NAO_ESPERA }); assert.equal(espera.esperando, 0);
  const q = espera.registrar("req-2", { questions: [COR] }, (linha, pulou) => linhas.push([linha, pulou]));
  assert.notEqual(q.id, p.id);
  assert.deepEqual(espera.responder(q.id, { pular: true }), { ok: true });
  assert.deepEqual(linhas[1], [pg.recusa("req-2", pg.MSG_PULOU), true]);
  const r = espera.registrar("req-3", { questions: [COR] }, () => { throw new Error("a CLI já fechou"); });
  assert.deepEqual(espera.responder(r.id, { respostas: ["Azul"] }), { erro: pg.MSG_JA_NAO_ESPERA }, "a CLI fechou no meio: a pessoa lê que a pergunta já não espera");
  const s = espera.registrar("req-4", { questions: [COR] }, () => {});
  assert.equal(espera.soltar(s.id), true); assert.equal(espera.soltar(s.id), false); assert.equal(espera.esperando, 0);
});

test("o módulo ligado na máquina: só o turno.json do produto das Sugestões, com `perguntas: true`, para o perfil do turno", () => {
  const base = mkdtempSync(path.join(tmpdir(), "meu-bot-perguntas-mod-"));
  try {
    const ligadas = (perfil) => mb.perguntasLigadas(perfil, pg.PRODUTO, { base });
    assert.equal(mb.perguntasLigadas("agente", pg.PRODUTO, { base: path.join(base, "nao-existe") }), false);
    assert.equal(ligadas("agente"), false, "sem módulo nenhum");
    const dir = path.join(base, "sugestoes"); mkdirSync(dir);
    const gravar = (t) => writeFileSync(path.join(dir, "turno.json"), typeof t === "string" ? t : JSON.stringify(t));
    gravar({ produto: "meu-bot-sugestoes", perfis: ["agente", "planejar"], perguntas: true });
    assert.equal(ligadas("agente"), false, "instalado, mas desligado");
    writeFileSync(path.join(dir, "ligado"), "");
    assert.deepEqual(["agente", "planejar", "whatsapp", "tarefa"].map(ligadas), [true, true, false, false]);
    gravar({ produto: "meu-bot-sugestoes", perfis: ["*"], perguntas: true }); assert.equal(ligadas("planejar"), true);
    for (const torto of [{ produto: "meu-bot-outro", perfis: ["agente"], perguntas: true }, { produto: "meu-bot-sugestoes", perfis: ["agente"], perguntas: "true" }, { produto: "meu-bot-sugestoes", perfis: ["agente"] }, { produto: "meu-bot-sugestoes", perfis: "agente", perguntas: true }, "{ quebrado", "null", "[]"]) { gravar(torto); assert.equal(ligadas("agente"), false, JSON.stringify(torto)); }
    // O campo não muda o resto do contrato: o módulo segue sem MCP, regra ou ferramenta bloqueada.
    gravar({ produto: "meu-bot-sugestoes", perfis: ["agente", "planejar"], perguntas: true });
    const doTurno = mb.paraPerfil("agente", () => true, { base, conf: base });
    assert.deepEqual([doTurno.ids, doTurno.mcp, doTurno.regras, doTurno.bloqueadas], [["sugestoes"], {}, [], []]);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test("na lista do que o agente fez: a pergunta em uma linha e, no resultado, o que a pessoa respondeu", () => {
  assert.equal(te.summarize("AskUserQuestion", { questions: [COR, FRUTAS] }), "Qual cor você prefere? · Quais frutas você quer?");
  assert.equal(te.summarize("AskUserQuestion", { questions: "x" }), ""); assert.equal(te.summarize("AskUserQuestion", { questions: [null, { question: 3 }, COR] }), "Qual cor você prefere?");
  const nomes = new Map();
  assert.deepEqual(te.toolEventsFrom({ type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "AskUserQuestion", input: { questions: [COR, FRUTAS] } }] } }, nomes), [{ kind: "use", name: "AskUserQuestion", summary: "Qual cor você prefere? · Quais frutas você quer?" }]);
  const respondida = { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: "Your questions have been answered: …" }] }, tool_use_result: { questions: [COR, FRUTAS], answers: { "Qual cor você prefere?": "Verde", "Quais frutas você quer?": ["Maçã", "Uva"] } } };
  assert.deepEqual(te.toolEventsFrom(respondida, nomes), [{ kind: "result", name: "AskUserQuestion", ok: true, text: "Qual cor você prefere? → Verde\nQuais frutas você quer? → Maçã, Uva" }]);
  const pulada = { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", is_error: true, content: pg.MSG_PULOU }] }, tool_use_result: `Error: ${pg.MSG_PULOU}` };
  // Fechar o cartão não é erro, e a frase da recusa é para o agente: a pessoa lê outra, na linha da ferramenta.
  assert.deepEqual(te.toolEventsFrom(pulada, nomes), [{ kind: "result", name: "AskUserQuestion", ok: true, text: "Fechada sem resposta." }]);
  const invalida = { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", is_error: true, content: [{ type: "text", text: pg.MSG_INVALIDA }] }] } };
  assert.deepEqual(te.toolEventsFrom(invalida, nomes), [{ kind: "result", name: "AskUserQuestion", ok: false, text: "Não deu para mostrar esta pergunta na tela: o agente pergunta em texto." }]);
  // Outra recusa da CLI (um erro dela) segue como veio; e a frase de fechar em outra ferramenta não é trocada.
  assert.deepEqual(te.toolEventsFrom({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", is_error: true, content: "Error: algo quebrou" }] } }, nomes), [{ kind: "result", name: "AskUserQuestion", ok: false, text: "Error: algo quebrou" }]);
  assert.deepEqual(pg.recusaParaAPessoa(undefined), null); assert.deepEqual(pg.recusaParaAPessoa(pg.MSG_SEM_PERMISSAO), null);
  nomes.set("t3", "Bash");
  assert.deepEqual(te.toolEventsFrom({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t3", is_error: true, content: pg.MSG_PULOU }] } }, nomes), [{ kind: "result", name: "Bash", ok: false, text: pg.MSG_PULOU }]);
  // Resultado de outra ferramenta não é tocado, mesmo que traga um campo `answers`.
  nomes.set("t2", "Bash");
  assert.deepEqual(te.toolEventsFrom({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t2", content: "ok" }] }, tool_use_result: { answers: { a: "b" } } }, nomes), [{ kind: "result", name: "Bash", ok: true, text: "ok" }]);
});

describe("com o server.js de pé e a CLI de mentira em duas vias", { timeout: 120_000 }, () => {
  let home, fakeDir, port, child, saida = "";
  const modulo = () => path.join(home, ".local", "share", "meu-bot", "modulos", "sugestoes");
  const arq = (f) => path.join(fakeDir, f);
  const ler = (f) => readFileSync(arq(f), "utf8");
  const chamada = () => Number(ler("n"));
  // Uma entrada do log por chamada ("nº|args"); o prompt de sistema tem várias linhas, por isso o corte é pelo número.
  const args = (n) => ler("log").split(/^(?=\d+\|)/m).find((l) => l.startsWith(`${n}|`));
  const controle = (n) => ler(`entrada-${n}`).trim().split("\n").map((l) => JSON.parse(l));
  const pedir = (rota, corpo, h = {}) => fetch(`http://127.0.0.1:${port}${rota}`, { method: corpo ? "POST" : "GET", headers: { Authorization: "Bearer k", "Content-Type": "application/json", ...h }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  const responder = async (corpo, h) => { const r = await pedir("/v1/meu-bot/pergunta", corpo, h); return r.status === 200 ? r.json() : { status: r.status }; };
  const COM = { "X-Meu-Bot-Perguntas": "1" };
  /** Um turno ao vivo, lido até o fim: o texto, as ferramentas, as perguntas e a ordem em que tudo chegou. */
  async function turno({ model = "agente", messages = [{ role: "user", content: "antes de começar, me pergunte a cor" }], cabecalhos = COM, aoPerguntar = null, signal, live = true } = {}) {
    const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: "POST", signal, headers: { Authorization: "Bearer k", "Content-Type": "application/json", ...(live ? { "X-Stream-Mode": "live" } : {}), ...cabecalhos }, body: JSON.stringify({ model, stream: true, messages }) });
    const visto = { status: r.status, texto: "", ferramentas: [], perguntas: [], fins: [], ordem: [], erro: null };
    assert.equal(r.status, 200, `${r.status}\n${saida}`);
    const dec = new TextDecoder(); let buf = "";
    for await (const pedaco of r.body) {
      buf += dec.decode(pedaco, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const bloco = buf.slice(0, i); buf = buf.slice(i + 2);
        for (const linha of bloco.split("\n")) {
          if (!linha.startsWith("data: ") || linha === "data: [DONE]") continue;
          const ev = JSON.parse(linha.slice(6)), d = ev.choices?.[0]?.delta?.content, x = ev.x_meu_bot ?? {};
          if (typeof d === "string" && d !== "") { visto.texto += d; visto.ordem.push("texto"); }
          if (x.tool) { visto.ferramentas.push(x.tool); visto.ordem.push(`ferramenta:${x.tool.kind}`); }
          if (x.erro) visto.erro = x.erro;
          if (x.pergunta && x.pergunta.fim === true) { visto.fins.push(x.pergunta.id); visto.ordem.push("fim"); }
          else if (x.pergunta) { visto.perguntas.push(x.pergunta); visto.ordem.push("pergunta"); if (aoPerguntar) await aoPerguntar(x.pergunta, visto); }
        }
      }
    }
    return visto;
  }
  const BOA = { respostas: ["Verde", ["Maçã", "Uva"]] };
  const DITO = '"Qual cor você prefere?"="Verde", "Quais frutas você quer?"="Maçã,Uva"';

  before(async () => {
    home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-perguntas-")));
    const root = path.join(home, "backend"); fakeDir = path.join(home, "fake");
    cpSync(BACKEND, root, { recursive: true });
    for (const d of [fakeDir, path.join(home, ".claude", "projects"), modulo()]) mkdirSync(d, { recursive: true });
    // A CLI de mentira roda com o mesmo Node do teste, sem depender do PATH nem do bit de execução do arquivo.
    const falso = arq("claude"); writeFileSync(falso, `#!/bin/sh\nexec "${process.execPath}" "${path.join(AQUI, "fixtures", "claude-falso-duas-vias.mjs")}" "$@"\n`, { mode: 0o755 });
    writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
    writeFileSync(path.join(modulo(), "turno.json"), JSON.stringify({ produto: "meu-bot-sugestoes", perfis: ["agente", "planejar"], perguntas: true }));
    writeFileSync(path.join(modulo(), "ligado"), "");
    port = await portaLivre();
    // O silêncio curto prova que a espera pela pessoa não conta como CLI travada.
    writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nMODULOS_KEY=m\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "wa")}\nTURN_IDLE_MS=2500\n`);
    child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "sessoes.json") } });
    for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
    for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(`backend não subiu:\n${saida}`); await pausa(50); }
    // A versão da CLI chega logo depois de subir: sem ela o modo fica desligado.
    let pronto = false; for (let i = 0; i < 100 && !pronto; i++) { pronto = (await (await pedir("/v1/meu-bot/status")).json()).perguntas === true; if (!pronto) await pausa(50); }
    assert.equal(pronto, true, `a máquina anuncia as perguntas\n${saida}`);
  });
  after(async () => {
    const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } };
    sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  test("a pergunta chega depois do texto, a resposta volta à CLI e ela fecha no fim do turno", async () => {
    writeFileSync(arq("cena"), "pergunta");
    const respostas = [];
    const v = await turno({ aoPerguntar: async (p) => {
      respostas.push(await responder({ id: p.id, respostas: ["Verde"] }), await responder({ id: "0".repeat(24), ...BOA }), await responder({ id: p.id, ...BOA }, { Authorization: "Bearer m" }), await responder({ id: p.id, ...BOA }), await responder({ id: p.id, ...BOA }));
    } });
    assert.deepEqual(respostas, [{ erro: pg.MSG_RESPOSTA_INVALIDA }, { erro: pg.MSG_JA_NAO_ESPERA }, { status: 403 }, { ok: true }, { erro: pg.MSG_JA_NAO_ESPERA }]);
    assert.equal(v.perguntas.length, 1); assert.match(v.perguntas[0].id, /^[0-9a-f]{24}$/);
    assert.deepEqual(v.perguntas[0].perguntas, pg.normalizar({ questions: [COR, FRUTAS] }).perguntas);
    assert.deepEqual(v.fins, [v.perguntas[0].id], "o app é avisado de que a pergunta já não espera");
    assert.ok(v.texto.startsWith("Antes de começar, uma dúvida.") && v.texto.endsWith(`Anotado: ${DITO}`), v.texto);
    assert.ok(v.ordem.indexOf("texto") < v.ordem.indexOf("pergunta") && v.ordem.indexOf("pergunta") < v.ordem.indexOf("fim"), `o texto retido sai antes do cartão: ${v.ordem.join(" ")}`);
    assert.deepEqual(v.ferramentas, [{ kind: "use", name: "AskUserQuestion", summary: "Qual cor você prefere? · Quais frutas você quer?" }, { kind: "result", name: "AskUserQuestion", ok: true, text: "Qual cor você prefere? → Verde\nQuais frutas você quer? → Maçã, Uva" }]);
    const n = chamada(), linha = args(n);
    assert.ok(linha.includes("--input-format stream-json --permission-prompt-tool stdio") && linha.includes("--dangerously-skip-permissions") && linha.includes("--disallowedTools EnterPlanMode,ExitPlanMode "), linha);
    assert.ok(linha.includes("Perguntas com opções: neste turno a ferramenta AskUserQuestion"), "o agente fica sabendo do cartão");
    assert.equal(ler(`prompt-${n}`), "User: antes de começar, me pergunte a cor", "o pedido chega inteiro, como em uma via");
    assert.deepEqual(controle(n), [pg.permitida("req-1", { questions: [COR, FRUTAS] }, { "Qual cor você prefere?": "Verde", "Quais frutas você quer?": ["Maçã", "Uva"] })]);
    assert.equal(ler(`fim-${n}`), "ok", "o stdin fecha depois do resultado, e a CLI sai sozinha");
  });

  test("esperar a pessoa não é silêncio da CLI: responder depois do limite de silêncio não derruba o turno", async () => {
    writeFileSync(arq("cena"), "pergunta");
    const v = await turno({ aoPerguntar: async (p) => { await pausa(4000); assert.deepEqual(await responder({ id: p.id, ...BOA }), { ok: true }); } });
    assert.equal(v.erro, null); assert.ok(v.texto.endsWith(`Anotado: ${DITO}`), v.texto); assert.equal(ler(`fim-${chamada()}`), "ok");
  });

  test("fechar o cartão: a CLI recebe a recusa com a frase de seguir pelo caminho seguro", async () => {
    writeFileSync(arq("cena"), "pergunta");
    const v = await turno({ aoPerguntar: async (p) => { assert.deepEqual(await responder({ id: p.id, pular: true }), { ok: true }); } });
    const n = chamada();
    assert.deepEqual(controle(n), [pg.recusa("req-1", pg.MSG_PULOU)]);
    assert.ok(v.texto.endsWith("Fiquei sem a resposta: sigo pelo caminho mais seguro."), v.texto);
    assert.deepEqual(v.ferramentas.at(-1), { kind: "result", name: "AskUserQuestion", ok: true, text: "Fechada sem resposta." });
    assert.deepEqual(v.fins, [v.perguntas[0].id]); assert.equal(ler(`fim-${n}`), "ok");
  });

  test("permissão de outra ferramenta é recusada sem ir à pessoa, e pedido desconhecido ganha erro", async () => {
    writeFileSync(arq("cena"), "permissao");
    let v = await turno({ aoPerguntar: async (p) => { await responder({ id: p.id, ...BOA }); } });
    let n = chamada();
    assert.deepEqual(controle(n)[0], pg.recusa("req-0", pg.MSG_SEM_PERMISSAO)); assert.equal(controle(n).length, 2); assert.equal(v.perguntas.length, 1);
    writeFileSync(arq("cena"), "desconhecido");
    v = await turno(); n = chamada();
    assert.deepEqual(controle(n), [pg.erroDeControle("req-0", "pedido de controle sem suporte: hook_callback")]);
    assert.equal(v.perguntas.length, 0); assert.equal(v.texto, "pedido desconhecido respondido com error"); assert.equal(ler(`fim-${n}`), "ok");
    writeFileSync(arq("cena"), "invalida");
    v = await turno(); n = chamada();
    assert.deepEqual(controle(n), [pg.recusa("req-1", pg.MSG_INVALIDA)]); assert.equal(v.perguntas.length, 0, "pergunta sem opções não chega à tela");
  });

  test("a CLI desiste da pergunta: o cartão sai da tela e a resposta atrasada é recusada", async () => {
    writeFileSync(arq("cena"), "cancelada"); rmSync(arq("cancelar"), { force: true });
    let depois = null;
    const v = await turno({ aoPerguntar: async () => { writeFileSync(arq("cancelar"), ""); } });
    depois = await responder({ id: v.perguntas[0].id, ...BOA });
    assert.deepEqual(v.fins, [v.perguntas[0].id]); assert.deepEqual(depois, { erro: pg.MSG_JA_NAO_ESPERA });
    assert.equal(existsSync(arq(`entrada-${chamada()}`)), false, "nada foi escrito para a CLI"); assert.equal(ler(`fim-${chamada()}`), "ok");
  });

  test("Parar no meio da pergunta: a CLI é encerrada e a pergunta deixa de esperar", async () => {
    writeFileSync(arq("cena"), "pergunta");
    const parar = new AbortController(); let id = null;
    await assert.rejects(turno({ signal: parar.signal, aoPerguntar: async (p) => { id = p.id; parar.abort(); } }), { name: "AbortError" });
    const n = chamada();
    // A CLI de mentira cria o arquivo e só depois escreve o sinal: com o runner carregado, dava para lê-lo ainda vazio.
    for (let i = 0; i < 100 && (!existsSync(arq(`fim-${n}`)) || ler(`fim-${n}`) === ""); i++) await pausa(50);
    assert.equal(ler(`fim-${n}`), "SIGTERM");
    assert.deepEqual(await responder({ id, ...BOA }), { erro: pg.MSG_JA_NAO_ESPERA });
  });

  test("Planejar em duas vias: a pergunta entra nas ferramentas do turno, fora das que rodam sem pedir", async () => {
    writeFileSync(arq("cena"), "pergunta");
    const v = await turno({ model: "planejar", aoPerguntar: async (p) => { await responder({ id: p.id, ...BOA }); } });
    const linha = args(chamada());
    assert.ok(linha.includes("--tools Read,Grep,Glob,WebSearch,WebFetch,AskUserQuestion --allowedTools Read,Grep,Glob,WebSearch,WebFetch --strict-mcp-config"), linha);
    assert.ok(linha.includes("--permission-mode default") && !linha.includes("--dangerously-skip-permissions") && linha.includes("--disallowedTools EnterPlanMode,ExitPlanMode "), linha);
    assert.equal(v.perguntas.length, 1); assert.ok(v.texto.endsWith(`Anotado: ${DITO}`), v.texto);
  });

  test("a conversa retomada segue em duas vias, com a mesma sessão", async () => {
    writeFileSync(arq("cena"), "texto");
    const conv = { ...COM, "X-Conversation-Id": "c-duas-vias", "X-Conversation-Seen": "0" };
    await turno({ cabecalhos: conv });
    const v = await turno({ cabecalhos: { ...conv, "X-Conversation-Seen": "2" }, messages: [{ role: "user", content: "antes de começar, me pergunte a cor" }, { role: "assistant", content: "só texto, em duas vias" }, { role: "user", content: "e agora?" }] });
    const n = chamada(), linha = args(n);
    assert.ok(linha.includes("--resume sess-0002-bbbb") && linha.includes("--permission-prompt-tool stdio"), linha);
    assert.equal(ler(`prompt-${n}`), "e agora?"); assert.equal(v.texto, "só texto, em duas vias"); assert.equal(ler(`fim-${n}`), "ok");
  });

  test("sem o pedido do app, sem o módulo ligado, fora da conversa ao vivo ou em outro perfil: uma via, como sempre", async () => {
    writeFileSync(arq("cena"), "pergunta");
    const umaVia = async (o, porque) => {
      const v = await turno(o); const n = chamada(), linha = args(n);
      assert.ok(!linha.includes("--input-format") && !linha.includes("--permission-prompt-tool") && !linha.includes("EnterPlanMode") && !linha.includes("Perguntas com opções"), `${porque}: ${linha}`);
      assert.equal(ler(`prompt-${n}`), "User: antes de começar, me pergunte a cor", porque); assert.equal(v.perguntas.length, 0, porque);
      return v;
    };
    assert.equal((await umaVia({ cabecalhos: {} }, "sem o cabeçalho")).texto, `resposta em uma via, chamada ${chamada()}`);
    await umaVia({ cabecalhos: { "X-Meu-Bot-Perguntas": "sim" } }, "cabeçalho com outro valor");
    await umaVia({ model: "tarefa" }, "tarefa agendada");
    await umaVia({ model: "whatsapp" }, "WhatsApp");
    await umaVia({ live: false }, "sem o stream ao vivo");
    rmSync(path.join(modulo(), "ligado"));
    await umaVia({}, "módulo desligado");
    writeFileSync(path.join(modulo(), "ligado"), "");
    assert.equal((await turno({ aoPerguntar: async (p) => { await responder({ id: p.id, pular: true }); } })).perguntas.length, 1, "ligou de novo: vale no turno seguinte, sem reiniciar");
  });

  // Fica por último: a rede de segurança desliga o modo até o backend reiniciar.
  test("a CLI recusa as opções de duas vias: o turno é refeito em uma via e o modo fica desligado", async () => {
    writeFileSync(arq("cena"), "recusa-opcoes");
    const antes = chamada();
    const v = await turno();
    assert.equal(chamada(), antes + 2, "duas chamadas: a recusada e a refeita");
    assert.ok(args(antes + 1).includes("--permission-prompt-tool stdio") && !args(antes + 2).includes("--permission-prompt-tool") && !args(antes + 2).includes("Perguntas com opções"));
    assert.equal(v.texto, `resposta em uma via, chamada ${antes + 2}`); assert.equal(v.erro, null);
    assert.match(saida, /perguntas: a CLI recusou as duas vias \(.*unknown option.*\); os turnos voltam a ir em uma via/);
    assert.equal((await (await pedir("/v1/meu-bot/status")).json()).perguntas, false);
    writeFileSync(arq("cena"), "pergunta");
    const depois = await turno();
    assert.equal(chamada(), antes + 3); assert.ok(!args(antes + 3).includes("--input-format")); assert.equal(depois.perguntas.length, 0);
  });
});

test("o servidor: a rota é só do app, a regra entra só em duas vias e o módulo vai no pacote da máquina", () => {
  const server = readFileSync(path.join(BACKEND, "server.js"), "utf8");
  assert.match(server, /url\.pathname === '\/v1\/meu-bot\/pergunta' && req\.method === 'POST'\) \{\n\s+if \(papelDe\(req\) !== 'app'\) return json\(res, 403/);
  assert.match(server, /if \(duasVias\) child\.stdin\.write\(perguntas\.linhaDoUsuario\(entrada\)\); else child\.stdin\.end\(entrada\);/);
  assert.match(server, /vigia\.pausar\(\)/); assert.match(server, /if \(esperando\.size === 0\) vigia\.retomar\(\)/);
  assert.match(server, /const perguntasNoTurno = \(name, live, req\) => !perguntasQuebradas && perguntas\.pedido\(\{ nome: name, live, cabecalho: req\.headers\['x-meu-bot-perguntas'\], versao: CLAUDE_VERSION \}\) && modulos\.perguntasLigadas\(name, perguntas\.PRODUTO\)/);
  assert.equal(readFileSync(path.join(BACKEND, "licenca.js"), "utf8").includes("'meu-bot-sugestoes'"), true);
});
