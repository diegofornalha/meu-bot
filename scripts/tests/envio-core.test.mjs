// O botão Enviar da conversa, a parte pura (src/renderer/lib/envio-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
const { faseAoTerminar } = await import("../../dist/renderer/lib/envio-core.js");

test("faseAoTerminar: com a aba fechada no meio da resposta, a fase do botão Enviar não fica guardada", () => {
  assert.equal(faseAoTerminar(false, "streaming"), null, "senão a conversa reabre com o botão em Parar para sempre");
  assert.equal(faseAoTerminar(false, "sending"), null);
  assert.equal(faseAoTerminar(false, "done"), null);
  assert.equal(faseAoTerminar(false, undefined), null);
  assert.equal(faseAoTerminar(true, "streaming"), null, "aba aberta: a resposta acabou, o botão volta a Enviar");
  assert.equal(faseAoTerminar(true, "sending"), null);
  assert.equal(faseAoTerminar(true, "done"), "done", "aba aberta: o ✓ de 900 ms continua");
});
