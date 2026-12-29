// Se o DOMPurify não conseguir limpar (devolve null desde a 3.5), a mensagem aparece como texto puro: nunca some nem
// vai como HTML. O DOMPurify e o DOM são trocados aqui; o resto é o código compilado do app.
import { test } from "node:test";
import assert from "node:assert/strict";
import DOMPurify from "../../dist/renderer/vendor/purify.es.mjs";
import { renderMarkdown } from "../../dist/renderer/lib/markdown.js";

test("renderMarkdown: sem limpeza possível, só o texto original, sem elementos", () => {
  const antes = DOMPurify.sanitize, documento = globalThis.document;
  const posto = [];
  DOMPurify.sanitize = () => null;
  globalThis.document = { createDocumentFragment: () => ({ append: (...n) => { posto.push(...n); } }) };
  try {
    const texto = "**oi** <img src=x onerror=alert(1)>";
    assert.ok(renderMarkdown(texto));
    assert.deepEqual(posto, [texto], "uma string: o DOM a põe como texto, não como HTML");
  } finally { DOMPurify.sanitize = antes; globalThis.document = documento; }
});
