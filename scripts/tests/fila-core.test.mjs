import { test } from "node:test";
import assert from "node:assert/strict";
const { enfileirar, proximaDaFila, removerDaFila, deveDespachar, pausaAFila, tituloDaFila } = await import("../../dist/renderer/lib/fila-core.js");

test("enfileirar: apara, ignora vazio e não muda a fila de entrada", () => {
  const f = ["a"];
  assert.deepEqual(enfileirar(f, "  b \n"), ["a", "b"]);
  assert.deepEqual(enfileirar(f, "   "), ["a"]);
  assert.deepEqual(f, ["a"], "a fila original fica como estava");
});

test("proximaDaFila: a primeira sai, na ordem em que entrou", () => {
  assert.equal(proximaDaFila([]), null);
  assert.deepEqual(proximaDaFila(["1", "2", "3"]), { texto: "1", resto: ["2", "3"] });
  assert.deepEqual(proximaDaFila(["só"]), { texto: "só", resto: [] });
});

test("removerDaFila: tira só o índice pedido", () => {
  assert.deepEqual(removerDaFila(["a", "b", "c"], 1), ["a", "c"]);
  assert.deepEqual(removerDaFila(["a"], 5), ["a"]);
});

test("deveDespachar: só depois de uma resposta que terminou bem e com a fila livre", () => {
  assert.equal(deveDespachar("ok", false), true);
  assert.equal(deveDespachar("ok", true), false, "pausada espera a pessoa");
  for (const fim of ["cancelado", "recusado", "erro"]) {
    assert.equal(deveDespachar(fim, false), false, `${fim} não dispara a próxima`);
    assert.equal(pausaAFila(fim), true, `${fim} pausa a fila`);
  }
  assert.equal(deveDespachar(null, false), false, "sem fim conhecido não anda");
  assert.equal(pausaAFila("ok"), false);
});

test("tituloDaFila: singular, plural e pausada", () => {
  assert.equal(tituloDaFila(1, false), "1 na fila · sai quando a resposta terminar");
  assert.equal(tituloDaFila(3, false), "3 na fila · saem quando a resposta terminar");
  assert.equal(tituloDaFila(2, true), "Pausada · 2 na fila", "pausada vem primeiro: a reticência não a corta");
});
