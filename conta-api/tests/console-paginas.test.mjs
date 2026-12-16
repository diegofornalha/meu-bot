// Páginas das tabelas do console (public/console/paginas-core.js): a fatia de cada página e o que o paginador mostra.
import { test } from "node:test";
import assert from "node:assert/strict";
import { POR_PAGINA, estadoDoPaginador, fatiaDaPagina, prenderPagina, totalDePaginas } from "../public/console/paginas-core.js";

const itens = (n) => Array.from({ length: n }, (_, i) => i + 1);

test("quantas páginas uma lista dá: a vazia ainda tem a primeira, e a última pode vir incompleta", () => {
  assert.equal(POR_PAGINA, 25);
  assert.deepEqual([0, 1, 25, 26, 50, 51].map((n) => totalDePaginas(n)), [1, 1, 1, 2, 2, 3]);
  assert.equal(totalDePaginas(-3), 1);
  assert.equal(totalDePaginas(undefined), 1);
  assert.equal(totalDePaginas(21, 10), 3);
});

test("a página pedida fica presa às que existem", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 99].map((p) => prenderPagina(p, 60)), [1, 1, 2, 3, 3, 3]);
  assert.deepEqual([undefined, null, "x", NaN, -2, 2.9, "2"].map((p) => prenderPagina(p, 60)), [1, 1, 1, 1, 1, 2, 2]);
  assert.equal(prenderPagina(5, 0), 1, "a lista esvaziou (filtro, limpeza): volta para a primeira");
});

test("a fatia da página: 25 linhas, o resto na última, e a página que não existe mais vira a última", () => {
  const l = itens(60);
  assert.deepEqual(fatiaDaPagina(l, 1), itens(25));
  assert.deepEqual([fatiaDaPagina(l, 2)[0], fatiaDaPagina(l, 2).length], [26, 25]);
  assert.deepEqual(fatiaDaPagina(l, 3), [51, 52, 53, 54, 55, 56, 57, 58, 59, 60]);
  assert.deepEqual(fatiaDaPagina(l, 9), fatiaDaPagina(l, 3));
  assert.deepEqual(fatiaDaPagina([], 1), []);
  assert.deepEqual(fatiaDaPagina(itens(5), 1), [1, 2, 3, 4, 5]);
});

test("o paginador: some quando tudo cabe numa página e diz o intervalo, o total e a página", () => {
  assert.deepEqual(estadoDoPaginador(1, 0), { pagina: 1, paginas: 1, visivel: false, temAnterior: false, temProxima: false, texto: "0–0 de 0 · página 1 de 1" });
  assert.equal(estadoDoPaginador(1, 25).visivel, false);
  assert.deepEqual(estadoDoPaginador(1, 26), { pagina: 1, paginas: 2, visivel: true, temAnterior: false, temProxima: true, texto: "1–25 de 26 · página 1 de 2" });
  assert.deepEqual(estadoDoPaginador(2, 312), { pagina: 2, paginas: 13, visivel: true, temAnterior: true, temProxima: true, texto: "26–50 de 312 · página 2 de 13" });
  assert.deepEqual(estadoDoPaginador(13, 312), { pagina: 13, paginas: 13, visivel: true, temAnterior: true, temProxima: false, texto: "301–312 de 312 · página 13 de 13" });
  assert.equal(estadoDoPaginador(40, 312).texto, "301–312 de 312 · página 13 de 13", "página além da última mostra a última");
});
