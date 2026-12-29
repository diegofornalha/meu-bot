import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const lt = require("../../backend-colima/limite-turno.js");
const { BACKEND_RUNTIME_FILES } = await import("../../dist/main/maquina/backend-bundle-core.js");

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

test("limites do turno: 15 min de silêncio e 2 h no total; o .env da máquina manda", () => {
  assert.deepEqual(lt.limitesDoTurno({}), { ociosoMs: 15 * 60_000, totalMs: 120 * 60_000 });
  assert.deepEqual(lt.limitesDoTurno(undefined), { ociosoMs: 15 * 60_000, totalMs: 120 * 60_000 });
  assert.deepEqual(lt.limitesDoTurno({ TURN_IDLE_MS: "60000", TURN_TIMEOUT_MS: "600000" }), { ociosoMs: 60_000, totalMs: 600_000 });
  for (const ruim of ["", "0", "-5", "abc"]) assert.deepEqual(lt.limitesDoTurno({ TURN_IDLE_MS: ruim, TURN_TIMEOUT_MS: ruim }), { ociosoMs: 15 * 60_000, totalMs: 120 * 60_000 }, `"${ruim}" vira o padrão`);
  assert.ok(lt.OCIOSO_PADRAO_MS > 10 * 60_000, "o silêncio tolera um Bash da CLI no limite dele (10 min)");
});

test("turno longo que continua produzindo não é cortado pelo relógio do silêncio", async () => {
  const estouros = [];
  const v = lt.vigiarTurno({ ociosoMs: 60, totalMs: 5000 }, (q) => estouros.push(q));
  for (let i = 0; i < 8; i++) { await espera(25); v.sinal(); } // 200 ms de trabalho, mais de três vezes o limite de silêncio
  assert.deepEqual(estouros, []);
  v.parar();
  await espera(120);
  assert.deepEqual(estouros, [], "depois de parar, nada dispara");
});

test("CLI calada estoura o silêncio, uma vez só", async () => {
  const estouros = [];
  const v = lt.vigiarTurno({ ociosoMs: 40, totalMs: 5000 }, (q) => estouros.push(q));
  await espera(120);
  v.sinal();
  await espera(80);
  assert.deepEqual(estouros, ["ocioso"]);
  v.parar();
});

test("o teto total vale mesmo com a CLI produzindo", async () => {
  const estouros = [];
  const v = lt.vigiarTurno({ ociosoMs: 1000, totalMs: 80 }, (q) => estouros.push(q));
  for (let i = 0; i < 6; i++) { await espera(25); v.sinal(); }
  assert.deepEqual(estouros, ["total"]);
  v.parar();
});

test("esperando a pessoa responder: o silêncio para (um sinal da CLI não o religa) e volta do zero; o teto total segue", async () => {
  const estouros = [];
  const v = lt.vigiarTurno({ ociosoMs: 60, totalMs: 5000 }, (q) => estouros.push(q));
  v.pausar(); await espera(100); v.sinal(); await espera(100);
  assert.deepEqual(estouros, [], "pausado: nem o tempo nem um sinal estouram o silêncio");
  v.retomar(); await espera(25);
  assert.deepEqual(estouros, [], "retomado: o silêncio conta do zero");
  await espera(110);
  assert.deepEqual(estouros, ["ocioso"]);
  v.pausar(); v.retomar(); v.parar();
  const doTotal = [];
  const w = lt.vigiarTurno({ ociosoMs: 1000, totalMs: 80 }, (q) => doTotal.push(q));
  w.pausar(); await espera(160);
  assert.deepEqual(doTotal, ["total"], "a pergunta parada não segura o turno para sempre");
  w.retomar(); await espera(30); assert.deepEqual(doTotal, ["total"], "depois do estouro, retomar não arma mais nada");
  const limites = lt.limitesDoTurno({});
  assert.match(lt.mensagemDoLimite("total", limites, true), /a pergunta ficou sem resposta e a mensagem passou de 2 h/);
  assert.doesNotMatch(lt.mensagemDoLimite("total", limites, true), /"continua"/, "não há trabalho pela metade a continuar: falta a resposta dela");
});

test("a mensagem do limite é para a pessoa: diz o tempo em minutos ou horas e como seguir", () => {
  const limites = lt.limitesDoTurno({});
  assert.match(lt.mensagemDoLimite("ocioso", limites), /15 min sem dar sinal/);
  assert.match(lt.mensagemDoLimite("total", limites), /passou de 2 h/);
  for (const q of ["ocioso", "total"]) { assert.match(lt.mensagemDoLimite(q, limites), /"continua"/); assert.doesNotMatch(lt.mensagemDoLimite(q, limites), /\d ms\b/); }
  assert.equal(lt.duracao(45_000), "45 s");
  assert.equal(lt.duracao(90 * 60_000), "1 h 30 min");
});

test("o servidor usa o vigia (sem o relógio fixo de 10 min) e o módulo vai no pacote da máquina", () => {
  const server = fs.readFileSync(new URL("../../backend-colima/server.js", import.meta.url), "utf8");
  assert.match(server, /limiteTurno\.vigiarTurno\(LIMITES_TURNO/);
  assert.match(server, /vigia\.sinal\(\)/);
  assert.doesNotMatch(server, /CLI excedeu/);
  assert.ok(BACKEND_RUNTIME_FILES.includes("limite-turno.js"));
});

test("passos por mensagem: o agente tem 250, o whatsapp fica em 30 e o corte avisa como seguir", () => {
  const server = fs.readFileSync(new URL("../../backend-colima/server.js", import.meta.url), "utf8");
  const passos = (perfil) => Number(new RegExp(`^  ${perfil}: \\{ maxTurns: (\\d+),`, "m").exec(server)?.[1]);
  assert.equal(passos("agente"), 250);
  assert.equal(passos("whatsapp"), 30);
  assert.equal(passos("claudecode"), 8);
  // O teto do turno é o maior entre o do perfil, o do Navegador e o da ação de um módulo: nenhum deles baixa o do agente.
  assert.match(server, /const maxTurns = Math\.max\(browser \? Math\.max\(profile\.maxTurns, BROWSER_MAX_TURNS\) : profile\.maxTurns,/);
  assert.match(server, /'--max-turns', String\(maxTurns\)/);
  assert.match(server, /error_max_turns' && text\) emit\(`[^`]*limite de \$\{maxTurns\} passos desta mensagem\. Mande "continua"/);
});
