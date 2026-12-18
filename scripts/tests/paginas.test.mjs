import { test } from "node:test";
import assert from "node:assert/strict";
import { fatiar } from "../../dist/renderer/lib/paginas.js";
import { POR_PAGINA } from "../../dist/renderer/admin/auditoria-page.js";

test("páginas: fatia, texto do paginador e página que não existe mais vira a última", () => {
  assert.equal(POR_PAGINA, 25);
  assert.deepEqual(fatiar(327, 25, 0), { pagina: 0, paginas: 14, ini: 0, fim: 25, texto: "1–25 de 327 · página 1 de 14" });
  assert.deepEqual(fatiar(327, 25, 1), { pagina: 1, paginas: 14, ini: 25, fim: 50, texto: "26–50 de 327 · página 2 de 14" });
  assert.deepEqual(fatiar(327, 25, 13), { pagina: 13, paginas: 14, ini: 325, fim: 327, texto: "326–327 de 327 · página 14 de 14" });
  // O filtro encolheu a lista com a tela na página 9: cai na última que existe; negativa ou quebrada vira a primeira.
  assert.equal(fatiar(30, 25, 9).pagina, 1); assert.equal(fatiar(30, 25, -3).pagina, 0); assert.equal(fatiar(30, 25, NaN).pagina, 0); assert.equal(fatiar(30, 25, 1.9).pagina, 1);
  // Cabe numa página: uma só (a tela não mostra o paginador); página cheia exata não cria uma vazia depois.
  assert.equal(fatiar(25, 25, 0).paginas, 1); assert.equal(fatiar(26, 25, 0).paginas, 2); assert.equal(fatiar(50, 25, 5).pagina, 1);
  assert.deepEqual(fatiar(0, 25, 3), { pagina: 0, paginas: 1, ini: 0, fim: 0, texto: "0 de 0" });
});
