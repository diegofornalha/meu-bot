import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import zlib from "node:zlib";

const require = createRequire(import.meta.url);
const uso = require("../../backend-colima/claude-global-uso.js");

/** Uma resposta em streaming como a Anthropic manda: message_start com o uso da entrada, deltas, message_delta com a saída. */
const sse = ({ modelo = "claude-opus-5-5", entrada = 12, escrita = 2000, escrita1h = 0, leitura = 50000, saida = 345 } = {}) => [
  `event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: modelo, content: [], usage: { input_tokens: entrada, cache_creation_input_tokens: escrita, cache_read_input_tokens: leitura, cache_creation: { ephemeral_5m_input_tokens: escrita - escrita1h, ephemeral_1h_input_tokens: escrita1h }, output_tokens: 1 } } })}\n\n`,
  `event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n`,
  `event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"segredo da conversa: message_delta não é evento aqui"}}\n\n`,
  `event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n`,
  `event: message_delta\ndata: ${JSON.stringify({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: saida } })}\n\n`,
  `event: message_stop\ndata: {"type":"message_stop"}\n\n`,
].join("");
/** Passa `corpo` pelo leitor em pedaços de `passo` bytes e devolve o que ele entregou no fim. */
const ler = (headers, corpo, passo = 37) => new Promise((resolve) => {
  const l = uso.leitorDeUso(headers, resolve);
  const b = Buffer.isBuffer(corpo) ? corpo : Buffer.from(corpo);
  for (let i = 0; i < b.length; i += passo) l.escrever(b.subarray(i, i + passo));
  l.fim();
});
const SSE = { "content-type": "text/event-stream; charset=utf-8" };

test("leitor: streaming em pedaços quebrados no meio da linha dá modelo, entrada, cache e saída", async () => {
  for (const passo of [1, 7, 37, 100000]) {
    const u = await ler(SSE, sse(), passo);
    assert.deepEqual(u, { modelo: "claude-opus-5-5", entrada: 12, cacheEscrita: 2000, cacheEscrita1h: 0, cacheLeitura: 50000, saida: 345 }, `passo ${passo}`);
  }
  // Acento partido entre dois pedaços e fim de linha do Windows não atrapalham.
  const crlf = await ler(SSE, sse({ modelo: "claude-fable-5-2" }).replace(/\n/g, "\r\n"), 3);
  assert.equal(crlf.modelo, "claude-fable-5-2"); assert.equal(crlf.saida, 345);
});

test("leitor: o message_delta que traz os totais de entrada vale no lugar do message_start", async () => {
  const corpo = `data: ${JSON.stringify({ type: "message_start", message: { model: "claude-sonnet-5-5", usage: { input_tokens: 5, output_tokens: 1 } } })}\n\n`
    + `data: ${JSON.stringify({ type: "message_delta", delta: {}, usage: { input_tokens: 9, cache_read_input_tokens: 700, output_tokens: 20 } })}\n\n`;
  assert.deepEqual(await ler(SSE, corpo), { modelo: "claude-sonnet-5-5", entrada: 9, cacheEscrita: 0, cacheEscrita1h: 0, cacheLeitura: 700, saida: 20 });
});

test("leitor: resposta sem streaming (JSON inteiro) e a parte da escrita de cache que é de 1 h", async () => {
  const corpo = JSON.stringify({ id: "msg_2", type: "message", model: "claude-haiku-5-5", content: [{ type: "text", text: "oi" }], usage: { input_tokens: 30, cache_creation_input_tokens: 400, cache_read_input_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 300 }, output_tokens: 8 } });
  assert.deepEqual(await ler({ "content-type": "application/json" }, corpo), { modelo: "claude-haiku-5-5", entrada: 30, cacheEscrita: 400, cacheEscrita1h: 300, cacheLeitura: 0, saida: 8 });
});

test("leitor: resposta comprimida (gzip, br, deflate) é aberta numa cópia", async () => {
  for (const [cod, fn] of [["gzip", zlib.gzipSync], ["br", zlib.brotliCompressSync], ["deflate", zlib.deflateSync]]) {
    const u = await ler({ ...SSE, "content-encoding": cod }, fn(Buffer.from(sse({ saida: 77 }))), 11);
    assert.equal(u?.saida, 77, cod); assert.equal(u?.cacheLeitura, 50000, cod);
  }
});

test("leitor: resposta cortada no meio conta o que chegou (a entrada); antes do message_start, nada", async () => {
  const inteiro = sse();
  const ateODelta = inteiro.slice(0, inteiro.indexOf("event: message_delta"));
  const u = await ler(SSE, ateODelta);
  assert.equal(u.entrada, 12); assert.equal(u.cacheLeitura, 50000); assert.equal(u.saida, 1, "a saída é a do message_start");
  assert.equal(await ler(SSE, inteiro.slice(0, 40)), null);
  // Comprimida e cortada: vale o que deu para abrir.
  const gz = zlib.gzipSync(Buffer.from(inteiro));
  const cortada = await ler({ ...SSE, "content-encoding": "gzip" }, gz.subarray(0, gz.length - 12));
  assert.ok(cortada === null || cortada.entrada === 12);
});

test("leitor: o que não é mensagem devolve null e nunca lança (erro da API, HTML, lixo, codificação desconhecida, linha gigante)", async () => {
  assert.equal(await ler({ "content-type": "application/json" }, JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "x" } })), null);
  assert.equal(await ler({ "content-type": "application/json" }, "{não é json"), null);
  assert.equal(await ler({ "content-type": "text/html" }, "<html>"), null);
  assert.equal(await ler({}, "qualquer coisa"), null);
  assert.equal(await ler(undefined, "qualquer coisa"), null);
  assert.equal(await ler({ ...SSE, "content-encoding": "x-desconhecida" }, sse()), null);
  assert.equal(await ler({ ...SSE, "content-encoding": "gzip" }, "isto não é gzip"), null);
  assert.equal(await ler(SSE, "data: {\"type\":\"message_start\",\"message\":null}\n\ndata: [1]\n\ndata: message_delta\n\n"), null);
  // Uma linha de 5 MB sem quebra é descartada, e o uso que vem depois dela ainda é lido.
  const gigante = `data: ${"x".repeat(5 * 1024 * 1024)}\n` + sse({ saida: 9 });
  assert.equal((await ler(SSE, gigante, 65536)).saida, 9);
  // O retorno que lança não sobe para quem chama, e é chamado uma vez só.
  let n = 0; const l = uso.leitorDeUso(SSE, () => { n += 1; throw new Error("quebrei"); });
  l.escrever(Buffer.from(sse())); l.fim(); l.fim(); l.escrever(Buffer.from("x"));
  assert.equal(n, 1);
});

test("peso: a proporção dos preços públicos, por tipo de token e por modelo", () => {
  const t = (p) => ({ entrada: 0, cacheEscrita: 0, cacheEscrita1h: 0, cacheLeitura: 0, saida: 0, ...p });
  const M = 1_000_000;
  // Opus 5.5: US$ 4 de entrada, 20 de saída, leitura de cache a 0,05×.
  assert.equal(uso.pesoDe(t({ entrada: M }), "claude-opus-5-5"), 4 * M);
  assert.equal(uso.pesoDe(t({ saida: M }), "claude-opus-5-5"), 20 * M);
  assert.equal(uso.pesoDe(t({ cacheLeitura: M }), "claude-opus-5-5"), 0.2 * M);
  assert.equal(uso.pesoDe(t({ cacheEscrita: M }), "claude-opus-5-5"), 5 * M, "5 min: 1,25×");
  assert.equal(uso.pesoDe(t({ cacheEscrita: M, cacheEscrita1h: M }), "claude-opus-5-5"), 8 * M, "1 h: 2×");
  // Fable 5.2: US$ 8 e 40, leitura a 0,025×. O sufixo [1m] e a data não mudam o preço.
  assert.equal(uso.pesoDe(t({ entrada: M, saida: M, cacheLeitura: M }), "claude-fable-5-2"), 48.2 * M);
  assert.equal(uso.pesoDe(t({ saida: M }), "claude-fable-5-2[1m]"), 40 * M);
  assert.deepEqual(uso.precoDe("claude-mythos-5-2"), [8, 0.025]);
  assert.deepEqual(uso.precoDe("claude-fable-5-1"), [10, 0.025]);
  assert.deepEqual(uso.precoDe("claude-fable-5"), [10, 0.1]);
  assert.deepEqual(uso.precoDe("claude-opus-5"), [5, 0.1]);
  assert.deepEqual(uso.precoDe("claude-opus-4-8"), [5, 0.1]);
  assert.deepEqual(uso.precoDe("claude-sonnet-5-5"), [2, 0.05]);
  // Os 5.6 (22 dez 2026) têm o preço dos 5.5: caem na linha geral da família.
  assert.deepEqual(uso.precoDe("claude-opus-5-6"), [4, 0.05]);
  assert.deepEqual(uso.precoDe("claude-sonnet-5-6"), [2, 0.05]);
  assert.equal(uso.pesoDe(t({ entrada: M, saida: M }), "claude-opus-5-6"), uso.pesoDe(t({ entrada: M, saida: M }), "claude-opus-5-5"));
  assert.deepEqual(uso.precoDe("claude-sonnet-5"), [2, 0.1]);
  assert.deepEqual(uso.precoDe("claude-sonnet-4-6"), [3, 0.1]);
  assert.deepEqual(uso.precoDe("claude-haiku-5-5"), [0.1, 0.1]);
  assert.deepEqual(uso.precoDe("claude-haiku-4-5-20251001"), [1, 0.1]);
  // Modelo novo de família conhecida segue o mais novo dela; o desconhecido, o Opus anterior.
  assert.deepEqual(uso.precoDe("claude-fable-6"), [8, 0.025]);
  assert.deepEqual(uso.precoDe("modelo-que-nao-existe"), [5, 0.1]);
  assert.equal(uso.pesoDe(null, "claude-opus-5-5"), 0);
  // O mesmo pedido pesa mais no Fable que no Opus, e muito mais que no Haiku.
  const pedido = t({ entrada: 200, cacheLeitura: 80000, cacheEscrita: 1500, saida: 900 });
  assert.ok(uso.pesoDe(pedido, "claude-fable-5-2") > uso.pesoDe(pedido, "claude-opus-5-5"));
  assert.ok(uso.pesoDe(pedido, "claude-opus-5-5") > 20 * uso.pesoDe(pedido, "claude-haiku-5-5"));
});

test("dia: vira à meia-noite de São Paulo, não à do servidor", () => {
  assert.equal(uso.diaDe(Date.UTC(2026, 11, 12, 2, 59, 59)), "2026-12-11", "23:59 em São Paulo");
  assert.equal(uso.diaDe(Date.UTC(2026, 11, 12, 3, 0, 0)), "2026-12-12", "00:00 em São Paulo");
  assert.equal(uso.diaMenos("2026-03-01", 1), "2026-02-28");
  assert.equal(uso.diaMenos("2027-01-01", 120), "2026-09-03");
});

test("soma no dia: por usuário, conta do root e modelo; pedido sem leitura fica à vista; limite conta à parte", () => {
  const doc = uso.abrirDoc(null);
  const lido = { modelo: "claude-opus-5-5", entrada: 10, cacheEscrita: 100, cacheEscrita1h: 0, cacheLeitura: 1000, saida: 50 };
  const agora = Date.UTC(2026, 11, 11, 15, 0, 0);
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-c1", conta: "padrao", uso: lido, agora });
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-c1", conta: "padrao", uso: lido, agora: agora + 5000 });
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-c1", conta: "c-aaaaaaaa", uso: { ...lido, modelo: "claude-haiku-5-5" }, agora });
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-c1", conta: "padrao", uso: null, agora });
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-2", conta: "padrao", uso: lido, agora });
  uso.somarLimite(doc, { dia: "2026-12-11", usuario: "box-c1", agora });
  const c1 = doc.dias["2026-12-11"]["box-c1"];
  const peso = uso.pesoDe(lido, "claude-opus-5-5");
  assert.deepEqual(c1.contas.padrao["claude-opus-5-5"], { pedidos: 2, entrada: 20, cacheEscrita: 200, cacheLeitura: 2000, saida: 100, peso: 2 * peso });
  assert.equal(c1.contas["c-aaaaaaaa"]["claude-haiku-5-5"].pedidos, 1);
  assert.equal(c1.semLeitura, 1); assert.equal(c1.limites, 1);
  assert.equal(c1.ultima, Math.floor(agora / 1000));
  assert.equal(doc.dias["2026-12-11"]["box-2"].contas.padrao["claude-opus-5-5"].pedidos, 1);
  // Nome de modelo estranho não vira chave perigosa nem cresce sem fim.
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-2", conta: "padrao", uso: { ...lido, modelo: "__proto__" }, agora });
  assert.ok(doc.dias["2026-12-11"]["box-2"].contas.padrao.desconhecido);
  for (let i = 0; i < 60; i += 1) uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-2", conta: "padrao", uso: { ...lido, modelo: `claude-x-${i}` }, agora });
  const modelos = Object.keys(doc.dias["2026-12-11"]["box-2"].contas.padrao);
  assert.ok(modelos.length <= 41 && modelos.includes("outros"));
  // Dia torto ou usuário vazio não entram; arquivo estragado vira documento vazio.
  uso.somarNoDia(doc, { dia: "ontem", usuario: "box-2", conta: "padrao", uso: lido, agora });
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "", conta: "padrao", uso: lido, agora });
  assert.deepEqual(Object.keys(doc.dias), ["2026-12-11"]);
  for (const ruim of [null, [], "x", { v: 2, dias: {} }, { v: 1, dias: [] }]) assert.deepEqual(uso.abrirDoc(ruim), { v: 1, dias: {} });
});

test("poda e resumo: guarda 120 dias; o resumo dos 7 dias soma por usuário e não olha o que é mais velho", () => {
  const doc = uso.abrirDoc(null);
  const lido = { modelo: "claude-opus-5-5", entrada: 10, cacheEscrita: 0, cacheEscrita1h: 0, cacheLeitura: 0, saida: 10 };
  const peso = uso.pesoDe(lido, lido.modelo);
  for (const dia of ["2026-08-01", "2026-08-13", "2026-12-04", "2026-12-05", "2026-12-11"]) uso.somarNoDia(doc, { dia, usuario: "box-c1", conta: "padrao", uso: lido, agora: Date.UTC(2026, 11, 11) });
  uso.somarNoDia(doc, { dia: "2026-12-11", usuario: "box-c2", conta: "padrao", uso: { ...lido, modelo: "claude-fable-5-2" }, agora: Date.UTC(2026, 11, 11) });
  uso.somarLimite(doc, { dia: "2026-12-10", usuario: "box-c2", agora: Date.UTC(2026, 11, 10) });
  doc.dias.lixo = {};
  const r7 = uso.resumir(doc, "2026-12-11", 7);
  assert.equal(r7["box-c1"].pedidos, 2, "5 e 11 de dezembro; o dia 4 é o oitavo");
  assert.equal(r7["box-c1"].peso, 2 * peso);
  assert.equal(r7["box-c2"].limites, 1); assert.equal(r7["box-c2"].saida, 10);
  assert.ok(r7["box-c2"].peso > r7["box-c1"].peso / 2, "Fable pesa o dobro do Opus");
  assert.equal(uso.resumir(doc, "2026-12-11", 1)["box-c1"].pedidos, 1);
  assert.equal(uso.podar(doc, "2026-12-11"), 2, "1º de agosto e o lixo saem; 13 de agosto é o 120º dia");
  assert.deepEqual(Object.keys(doc.dias).sort(), ["2026-08-13", "2026-12-04", "2026-12-05", "2026-12-10", "2026-12-11"]);
});
