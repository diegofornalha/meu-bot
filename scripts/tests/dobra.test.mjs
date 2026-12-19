import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLASSE_DUO_FECHADO, LIMITE_DUO_FECHADO, estadoDaLargura, listaNaTelaDoDuo, mediaDuoFechado } from "../../dist/renderer/lib/dobra.js";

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

test("Duo fechado: o ‹/Cmd+B alterna entre a lista e a conversa", () => {
  assert.equal(listaNaTelaDoDuo(undefined, true, false), false, "lista na tela + conversa atrás: vai para a conversa");
  assert.equal(listaNaTelaDoDuo(undefined, false, false), true, "conversa na tela: volta para a lista");
  assert.equal(listaNaTelaDoDuo(true, true, false), true);
  assert.equal(listaNaTelaDoDuo(false, true, false), false);
});

test("Duo fechado com nada na frente: a lista não sai da tela (nunca fica vazia)", () => {
  assert.equal(listaNaTelaDoDuo(undefined, true, true), true, "‹ ou Cmd+B com a lista e nada atrás");
  assert.equal(listaNaTelaDoDuo(false, true, true), true, "nem pedindo para esconder");
  assert.equal(listaNaTelaDoDuo(undefined, false, true), true);
});

test("gaveta (lateral nova): a pessoa sempre pode fechar a lista, mesmo com nada na frente", () => {
  assert.equal(listaNaTelaDoDuo(undefined, true, true, true), false, "× ou Cmd+B com a gaveta aberta e nada atrás: fecha, fica a tela de início");
  assert.equal(listaNaTelaDoDuo(false, true, true, true), false);
  assert.equal(listaNaTelaDoDuo(undefined, false, true, true), true, "o botão da barra a traz de volta");
  assert.equal(listaNaTelaDoDuo(true, false, false, true), true);
  assert.equal(listaNaTelaDoDuo(undefined, true, false, true), false);
  // Sem dizer que é gaveta, vale a regra de antes (a do admin).
  assert.equal(listaNaTelaDoDuo(false, true, true), true);
});

test("fechar a última aba no Duo fechado põe a lista na tela", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /listaNaTelaDoDuo\(force, !sidebarEl\.hidden, nadaNaFrente\(\), lateralNova\(\)\)/);
  const depois = r.slice(r.indexOf("function afterTabGone"), r.indexOf("async function closeTab"));
  assert.match(depois, /CLASSE_DUO_FECHADO\) && pageActive === null\) mostrarListaNoDuo\(true\)/);
});
