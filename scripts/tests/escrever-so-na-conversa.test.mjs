// A seta "⌃ Escrever" (barra de escrever recolhida) só aparece com uma conversa na frente; numa página ela some.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ler = (arquivo) => readFileSync(new URL(`../../src/renderer/${arquivo}`, import.meta.url), "utf8");

test("o body ganha pagina-na-frente em toda troca do que está na frente", () => {
  const paginas = ler("app/paginas.ts");
  assert.match(paginas, /function pintarFrente\(\): void \{ document\.body\.classList\.toggle\("pagina-na-frente", pageActive !== null\); \}/);
  // Cada atribuição a pageActive é seguida de pintarFrente(): página que toma a frente e conversa que volta.
  const trocas = [...paginas.matchAll(/^ {2}pageActive = (page|null);\n {2}(\w+)\(\);/gm)].map((m) => [m[1], m[2]]);
  assert.deepEqual(trocas, [["page", "pintarFrente"], ["null", "pintarFrente"]]);
  assert.equal([...paginas.matchAll(/^\s*pageActive = /gm)].length, 2, "nenhuma outra troca ficou sem pintar");
});

test("com uma página na frente e a caixa recolhida, a seta \"Escrever\" não aparece; a regra vem depois da que a mostra", () => {
  // A faixa #composer-mini virou a seta do fim da linha de uso (#composer-toggle), que recolhida diz "Escrever".
  const css = ler("style.css");
  const mostra = css.indexOf("body.composer-hidden .composer-toggle .ic-mostrar, body.composer-hidden .composer-toggle .rot { display: inline-flex; }");
  const esconde = css.indexOf("body.pagina-na-frente.composer-hidden .composer-toggle { display: none; }");
  assert.ok(mostra >= 0 && esconde > mostra);
  assert.ok(!css.includes("composer-mini") && !ler("index.html").includes("composer-mini"), "a faixa antiga não volta");
});
