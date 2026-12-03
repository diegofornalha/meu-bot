import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLASSE_DUO_FECHADO, LIMITE_DUO_FECHADO, estadoDaLargura, mediaDuoFechado } from "../../dist/renderer/lib/dobra.js";

const ler = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("iPhone Duo first: até 760 px é o Duo fechado (uma coluna); acima, aberto", () => {
  assert.equal(estadoDaLargura(360), "fechado");
  assert.equal(estadoDaLargura(759), "fechado");
  assert.equal(estadoDaLargura(LIMITE_DUO_FECHADO), "fechado");
  assert.equal(estadoDaLargura(761), "aberto");
  assert.equal(estadoDaLargura(1200), "aberto");
  assert.equal(estadoDaLargura(NaN), "fechado", "largura inválida: o lado seguro");
});

test("a media query do renderer é o mesmo corte da regra", () => {
  assert.equal(mediaDuoFechado, `(max-width: ${LIMITE_DUO_FECHADO}px)`);
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /window\.matchMedia\(mediaDuoFechado\)/);
  assert.doesNotMatch(r, /matchMedia\("\(max-width: 760px\)"\)/, "nenhum 760 solto fora de lib/dobra.ts");
  assert.match(ler("src/renderer/style.css"), new RegExp(`body\\.${CLASSE_DUO_FECHADO} \\.sidebar\\.peek`));
});

test("janela da máquina: abre com 640 e encolhe até 360 (a tela do Duo fechado)", () => {
  const w = ler("src/main/app/windows.ts");
  assert.match(w, /export const LARGURA_PADRAO_JANELA = 640;/);
  assert.match(w, /export const LARGURA_MIN_JANELA = 360;/);
  assert.match(w, /minWidth: LARGURA_MIN_JANELA,/);
  assert.match(w, /posicaoNoCanto\(area, LARGURA_PADRAO_JANELA,/);
});

test("abrir o Duo com a lista na tela deixa a lista ao lado da conversa", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /sidebarEl\.hidden = !\(sidebarAutoHidden \|\| listaNaTela\);/);
});
