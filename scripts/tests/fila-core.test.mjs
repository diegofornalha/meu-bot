import { test } from "node:test";
import assert from "node:assert/strict";
const { enfileirar, proximaDaFila, removerDaFila, deveDespachar, pausaAFila, pausaNaVolta, tituloDaFila, faseAoTerminar } = await import("../../dist/renderer/lib/fila-core.js");

test("faseAoTerminar: com a aba fechada no meio da resposta, a fase do botão Enviar não fica guardada", () => {
  assert.equal(faseAoTerminar(false, "streaming"), null, "senão a conversa reabre com o botão em Parar para sempre");
  assert.equal(faseAoTerminar(false, "sending"), null);
  assert.equal(faseAoTerminar(false, "done"), null);
  assert.equal(faseAoTerminar(false, undefined), null);
  assert.equal(faseAoTerminar(true, "streaming"), null, "aba aberta: a resposta acabou, o botão volta a Enviar");
  assert.equal(faseAoTerminar(true, "done"), "done", "aba aberta: o ✓ de 900 ms continua");
});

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

test("pausaNaVolta: mensagem que entrou na fila depois de um fim ruim não trava sem saída", () => {
  // chat:done (cancelado) ou chat:error com a fila vazia; a pessoa escreve antes da volta do invoke.
  for (const fim of ["cancelado", "recusado", "erro", null]) {
    assert.equal(pausaNaVolta(fim, 1), true, `${fim} com fila pausa na volta`);
    assert.equal(pausaNaVolta(fim, 0), false, `${fim} sem fila não pausa nada`);
  }
  assert.equal(pausaNaVolta("ok", 2), false, "terminou bem: a fila anda");
  // Pausada, a fila não anda sozinha e o "Enviar agora" aparece (não fica parada sem saída).
  assert.equal(deveDespachar("erro", pausaNaVolta("erro", 1)), false);
});

test("tituloDaFila: singular, plural e pausada", () => {
  assert.equal(tituloDaFila(1, false), "1 na fila · sai quando a resposta terminar");
  assert.equal(tituloDaFila(3, false), "3 na fila · saem quando a resposta terminar");
  assert.equal(tituloDaFila(2, true), "Pausada · 2 na fila", "pausada vem primeiro: a reticência não a corta");
});
