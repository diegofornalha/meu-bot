// Id repetido no index.html: o getElementById pega só o primeiro, e o clique do segundo fica sem dono (foi assim que o X
// do painel "Ao lado" deixou de fechar, 29 dez 2026: a gaveta da lateral já usava o id dele).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const ler = (p) => readFileSync(new URL(`../../src/renderer/${p}`, import.meta.url), "utf8");

test("index.html: cada id aparece uma vez só", () => {
  const ids = [...ler("index.html").replace(/<!--[\s\S]*?-->/g, "").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length > 100);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});
test("painel Ao lado: o X dele é o que o código liga", () => {
  const painel = /<aside id="lateral"[\s\S]*?<\/aside>/.exec(ler("index.html"))[0];
  const id = /<button[^>]*id="([^"]+)"[^>]*aria-label="Fechar o painel ao lado"/.exec(painel)[1];
  assert.ok(ler("conversa/lateral.ts").includes(`$("${id}").addEventListener("click", () => fechar())`));
});
