/** Tirar e devolver as páginas de adicional da lateral (src/renderer/lib/paginas-na-lateral-core.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lerForaDaLateral, mudarForaDaLateral, PAGINAS_TIRAVEIS } from "../../dist/renderer/lib/paginas-na-lateral-core.js";
import { PAGINAS_DE_ADICIONAL } from "../../dist/shared/paginas-de-adicional.js";
const fonte = (p) => readFileSync(new URL(`../../src/renderer/${p}`, import.meta.url), "utf8");

test("as cinco páginas de adicional podem sair; nada escolhido = todas à mostra", () => {
  assert.deepEqual(PAGINAS_TIRAVEIS.map((p) => p.id).sort(), [...PAGINAS_DE_ADICIONAL].sort());
  for (const t of [null, "[]", "{estragado", '{"computador":true}', '["tutoriais","modulos",7]']) assert.deepEqual(lerForaDaLateral(t), [], String(t));
});
test("tirar e devolver uma não mexe nas outras", () => {
  const um = mudarForaDaLateral([], "computador", false);
  assert.deepEqual(um, ["computador"]);
  const dois = mudarForaDaLateral(um, "gmail", false);
  assert.deepEqual([...dois].sort(), ["computador", "gmail"]);
  assert.deepEqual(mudarForaDaLateral(dois, "gmail", false), dois, "tirar de novo não repete");
  assert.deepEqual(mudarForaDaLateral(dois, "computador", true), ["gmail"]);
  assert.deepEqual(mudarForaDaLateral([], "modulos", false), [], "Módulos nunca sai: é por ela que as outras voltam");
  assert.deepEqual(lerForaDaLateral(JSON.stringify(dois)), dois);
});
test("cada linha tem o seu ×, com nome para o leitor de tela, que nasce escondido", () => {
  const html = fonte("index.html");
  for (const p of PAGINAS_TIRAVEIS) assert.match(html, new RegExp(`<div class="modulo-lateral-item pagina-lateral"><button [^>]*id="${p.linha}".*data-tirar-pagina="${p.id}" aria-label="Tirar ${p.rotulo} da lateral"[^>]* hidden>`), p.id);
});
test("a repintura dos módulos não apaga as páginas, e a escolha não mexe no semPaginas", () => {
  const r = fonte("renderer.ts");
  assert.match(r, /querySelectorAll\("\.modulo-lateral-item:not\(\.pagina-lateral\)"\)/);
  const f = r.slice(r.indexOf("function pintarPaginasNaLateral(): void {"), r.indexOf("for (const x of document.querySelectorAll<HTMLButtonElement>(\"[data-tirar-pagina]\")"));
  assert.doesNotMatch(f, /semPaginas|closePage/, "é só a linha: a página e o Navegador do agente continuam");
  assert.match(fonte("style.css"), /\.pagina-lateral\[data-fora\] \{ display: none; \}/);
});
