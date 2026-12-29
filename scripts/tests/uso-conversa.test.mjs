import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import { fmtCustoUsd, fmtTokens, somarUso, totalDeTokens, usoDoChunk, usoGuardado } from "../../dist/shared/uso-conversa.js";
const require = createRequire(import.meta.url);
const usoTurno = require("../../backend-colima/uso-turno.js");
const { BACKEND_RUNTIME_FILES } = await import("../../dist/main/maquina/backend-bundle-core.js");

const ler = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
// O `usage` do evento `result` do Claude Code, como a CLI manda: o cache fica fora do input_tokens.
const RESULT = { input_tokens: 12, output_tokens: 840, cache_read_input_tokens: 152_300, cache_creation_input_tokens: 4_100, server_tool_use: { web_search_requests: 0 } };

test("backend: o custo da CLI viaja junto do usage, e o complemento sai só com o que houver", () => {
  assert.equal(usoTurno.comCusto(null, 0.2), null, "sem usage não há turno a contar");
  assert.equal(usoTurno.comCusto(RESULT, undefined), RESULT, "CLI antiga, sem custo: o usage segue como veio");
  assert.equal(usoTurno.comCusto(RESULT, 0), RESULT);
  assert.equal(usoTurno.comCusto(RESULT, "0.2"), RESULT, "custo que não é número não entra");
  const com = usoTurno.comCusto(RESULT, 0.2764);
  assert.equal(com.total_cost_usd, 0.2764);
  assert.equal(RESULT.total_cost_usd, undefined, "não mexe no objeto da CLI");
  assert.deepEqual(usoTurno.usoExtra(com), { cache_leitura: 152_300, cache_escrita: 4_100, custo_usd: 0.2764 });
  assert.deepEqual(usoTurno.usoExtra({ input_tokens: 5, output_tokens: 9, cache_read_input_tokens: 30 }), { cache_leitura: 30 });
  assert.equal(usoTurno.usoExtra({ input_tokens: 5, output_tokens: 9 }), null, "provedor fora do Claude Code: nada a acrescentar");
  assert.equal(usoTurno.usoExtra(null), null);
  assert.equal(usoTurno.usoExtra({ cache_read_input_tokens: -3, cache_creation_input_tokens: "7", total_cost_usd: Number.NaN }), null);
});

test("backend: o chunk de uso leva o complemento em x_meu_bot.uso e deixa o usage como os apps antigos leem", () => {
  const server = ler("backend-colima/server.js");
  assert.match(server, /usage = usoTurno\.comCusto\(ev\.usage \|\| null, ev\.total_cost_usd\);/);
  assert.match(server, /usage: \{ prompt_tokens: input, completion_tokens: output, total_tokens: input \+ output \}, \.\.\.\(extra === null \? \{\} : \{ x_meu_bot: \{ uso: extra \} \}\)/);
  assert.ok(BACKEND_RUNTIME_FILES.includes("uso-turno.js"), "o módulo vai no pacote da máquina");
});

test("main: o uso do turno sai do chunk, com o cache e o custo quando o backend manda", () => {
  assert.equal(usoDoChunk(undefined, { custo_usd: 1 }), undefined, "chunk sem usage não é uso");
  assert.deepEqual(usoDoChunk({ prompt_tokens: 12, completion_tokens: 840 }, undefined), { prompt: 12, completion: 840 }, "backend antigo ou outro provedor");
  assert.deepEqual(usoDoChunk({ prompt_tokens: 12, completion_tokens: 840 }, { cache_leitura: 152_300, cache_escrita: 4_100, custo_usd: 0.2764 }), { prompt: 12, completion: 840, cacheLeitura: 152_300, cacheEscrita: 4_100, custoUsd: 0.2764 });
  assert.deepEqual(usoDoChunk({}, { cache_leitura: "muito", custo_usd: -1 }), { prompt: 0, completion: 0 }, "o que não é número positivo não entra");
  assert.deepEqual(usoDoChunk({ prompt_tokens: 3.6, completion_tokens: 2 }, "texto"), { prompt: 4, completion: 2 });
});

test("a soma da conversa: cada turno com tokens conta uma resposta; turno vazio não conta", () => {
  assert.equal(somarUso(undefined, { prompt: 0, completion: 0 }), undefined, "resposta que não chegou a rodar não cria a linha");
  const um = somarUso(undefined, { prompt: 12, completion: 840, cacheLeitura: 152_300, cacheEscrita: 4_100, custoUsd: 0.2 });
  assert.deepEqual(um, { entrada: 12, saida: 840, cache: 156_400, turnos: 1, custoUsd: 0.2 });
  const dois = somarUso(um, { prompt: 8, completion: 160 });
  assert.deepEqual(dois, { entrada: 20, saida: 1000, cache: 156_400, turnos: 2, custoUsd: 0.2 }, "turno sem custo (outro provedor) soma os tokens e deixa o custo");
  assert.equal(somarUso(dois, { prompt: 0, completion: 0 }), dois, "turno vazio devolve a mesma soma");
  assert.equal(totalDeTokens(dois), 157_420);
  assert.deepEqual(um, { entrada: 12, saida: 840, cache: 156_400, turnos: 1, custoUsd: 0.2 }, "não altera a soma anterior");
});

test("o que vem do disco: só entra o que tem a forma certa", () => {
  assert.deepEqual(usoGuardado({ entrada: 20, saida: 1000, cache: 156_400, turnos: 2, custoUsd: 0.2 }), { entrada: 20, saida: 1000, cache: 156_400, turnos: 2, custoUsd: 0.2 });
  assert.deepEqual(usoGuardado({ entrada: 20, saida: 1000, turnos: 2 }), { entrada: 20, saida: 1000, cache: 0, turnos: 2, custoUsd: 0 });
  for (const ruim of [undefined, null, "uso", 3, [], {}, { entrada: 5, saida: 5, turnos: 0 }, { entrada: 0, saida: 0, cache: 0, turnos: 3 }, { entrada: "5", saida: -1, turnos: 2 }]) assert.equal(usoGuardado(ruim), undefined, JSON.stringify(ruim));
});

test("a conversa guarda a soma, o fim do turno a leva à janela e a cópia começa do zero", () => {
  const conv = ler("src/main/conversa/conversation.ts");
  assert.match(conv, /\.\.\.\(c\.uso === undefined \? \{\} : \{ uso: c\.uso \}\)/, "vai para o disco e para a lista da janela");
  assert.match(conv, /usoGuardado\(item\.uso\)/, "e volta do disco conferida");
  const backend = ler("src/main/maquina/backend.ts");
  assert.match(backend, /usage = usoDoChunk\(chunk\.usage, chunk\.x_meu_bot\?\.uso\)/);
  assert.match(backend, /const soma = somarUso\(conv\.uso, usage\); if \(soma !== undefined\) conv\.uso = soma; \}\n\s+out\.send\("chat:done", \{[^\n]*\.\.\.\(conv\.uso === undefined \? \{\} : \{ uso: conv\.uso \}\)/);
  assert.match(ler("src/renderer/conversa/envio.ts"), /if \(done\.uso !== undefined\) \{ const v = ctx\.index\.get\(done\.conversationId\); if \(v !== undefined\) ctx\.index\.set\(done\.conversationId, \{ \.\.\.v, uso: done\.uso \}\); \}/);
  const clone = conv.slice(conv.indexOf("function cloneFrom("), conv.indexOf("function cloneFrom(") + 1600);
  assert.ok(clone.length > 200 && !/\buso\b/.test(clone), "duplicar e ramificar não herdam o gasto da conversa de origem");
});

test("tokens no tamanho da linha: 950, 178,9 mil, 1,2 mi", () => {
  assert.equal(fmtTokens(0), "0");
  assert.equal(fmtTokens(950), "950");
  assert.equal(fmtTokens(1000), "1 mil");
  assert.equal(fmtTokens(178_904), "178,9 mil");
  assert.equal(fmtTokens(999_949), "999,9 mil");
  assert.equal(fmtTokens(999_950), "1 mi", "não vira \"1000 mil\"");
  assert.equal(fmtTokens(1_234_000), "1,2 mi");
  assert.equal(fmtTokens(Number.NaN), "0");
});

test("custo em dólar: duas casas, e abaixo de um centavo não vira zero", () => {
  assert.equal(fmtCustoUsd(0.2764), "US$ 0,28");
  assert.equal(fmtCustoUsd(12.5), "US$ 12,50");
  assert.equal(fmtCustoUsd(0.004), "menos de US$ 0,01");
  assert.equal(fmtCustoUsd(0), "");
  assert.equal(fmtCustoUsd(Number.NaN), "");
});
