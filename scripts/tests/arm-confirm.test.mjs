import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// O "Desligar" da ficha de um módulo chamava o armConfirm ao desenhar a página, com o clique vazio: o botão nascia em
// "Confirmar desligar?" por 4 s e nunca desligava. O armConfirm é o primeiro clique: toda chamada mora dentro de um
// retorno de chamada (o do addEventListener ou o do btn), nunca solta no corpo de quem desenha.
const CHAMADA = /(?<![A-Za-z0-9_$]|function |get )armConfirm\((?!btn[,:])/;
const recuo = (l) => l.length - l.trimStart().length;

/** As linhas de `texto` (1 = a primeira) com uma chamada de armConfirm fora de um retorno de chamada. */
function soltasEm(texto) {
  const linhas = texto.split("\n");
  const soltas = [];
  linhas.forEach((l, i) => {
    const m = CHAMADA.exec(l);
    if (m === null) return;
    if (l.slice(0, m.index).includes("=>")) return; // retorno de chamada na mesma linha
    // Chamada no começo da linha: o bloco que a contém (a linha anterior de recuo menor) tem de abrir um retorno.
    let j = i - 1;
    while (j >= 0 && (linhas[j].trim() === "" || recuo(linhas[j]) >= recuo(l))) j -= 1;
    if (j < 0 || !/=>\s*\{\s*$/.test(linhas[j])) soltas.push(i + 1);
  });
  return soltas;
}

test("soltasEm: acusa a chamada no desenho e aceita a de dentro do clique", () => {
  assert.deepEqual(soltasEm('if (x) {\n  const d = btn("Desligar", () => {});\n  deps.armConfirm(d, "Confirmar?", run);\n}'), [3]);
  assert.deepEqual(soltasEm('b.addEventListener("click", () => deps.armConfirm(b, "Confirmar?", run));'), []);
  assert.deepEqual(soltasEm('const go = btn("Restaurar", () => {\n  if (vazio) return;\n  deps.armConfirm(go, "Confirmar?", run);\n});'), []);
  assert.deepEqual(soltasEm("function armConfirm(btn: HTMLButtonElement, label: string): void {\n  armConfirm(btn: HTMLButtonElement): void;"), []);
});

test("toda chamada de armConfirm no renderer está dentro do clique, não no desenho da página", () => {
  const raiz = fileURLToPath(new URL("../../src/renderer", import.meta.url));
  const arquivos = readdirSync(raiz, { recursive: true }).map(String).filter((f) => f.endsWith(".ts"));
  assert.ok(arquivos.length > 50, "a varredura achou o renderer");
  let chamadas = 0;
  const soltas = [];
  for (const f of arquivos) {
    const texto = readFileSync(join(raiz, f), "utf8");
    chamadas += texto.split("\n").filter((l) => CHAMADA.test(l)).length;
    for (const n of soltasEm(texto)) soltas.push(`${f}:${n}`);
  }
  assert.ok(chamadas > 15, `a varredura achou as chamadas de armConfirm (${chamadas})`);
  assert.deepEqual(soltas, []);
});
