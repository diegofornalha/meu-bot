// O arrasto das divisórias (src/renderer/lib/arrasto.ts) sempre termina: se o fim se perde, o body fica com "dragging",
// as páginas embutidas param de aceitar clique e a alça segue o mouse sem botão apertado.
import { test } from "node:test";
import assert from "node:assert/strict";
const { arrastarAlca } = await import("../../dist/renderer/lib/arrasto.js");

function cena() {
  const classes = new Set(), capturas = [];
  const alca = new EventTarget();
  alca.setPointerCapture = (id) => { capturas.push(["pega", id]); };
  alca.releasePointerCapture = (id) => { capturas.push(["solta", id]); };
  const amb = { corpo: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } }, documento: new EventTarget(), janela: new EventTarget() };
  const movimentos = []; let soltou = 0;
  const acoes = { mover: (e) => movimentos.push(e.clientX), soltar: () => { soltou++; } };
  const mexe = (alvo, tipo, dados = {}) => alvo.dispatchEvent(Object.assign(new Event(tipo), dados));
  const comeca = (id = 7) => arrastarAlca(alca, { pointerId: id, buttons: 1, clientX: 100, clientY: 0, preventDefault() {} }, acoes, amb);
  return { alca, amb, classes, capturas, movimentos, mexe, comeca, soltou: () => soltou };
}

test("arrasto normal: move com o botão apertado e termina no pointerup da alça", () => {
  const c = cena(); c.comeca();
  assert.ok(c.classes.has("dragging")); assert.deepEqual(c.capturas, [["pega", 7]]);
  c.mexe(c.amb.documento, "pointermove", { buttons: 1, clientX: 120 }); c.mexe(c.amb.documento, "pointermove", { buttons: 1, clientX: 140 });
  assert.deepEqual(c.movimentos, [120, 140]);
  c.mexe(c.alca, "pointerup");
  assert.equal(c.classes.has("dragging"), false); assert.equal(c.soltou(), 1);
  c.mexe(c.amb.documento, "pointermove", { buttons: 1, clientX: 300 });
  assert.deepEqual(c.movimentos, [120, 140], "depois do fim ninguém ouve mais o movimento");
  c.mexe(c.alca, "lostpointercapture"); c.mexe(c.amb.documento, "pointerup");
  assert.equal(c.soltou(), 1, "soltar roda uma vez só");
});

for (const [nome, sinal] of [
  ["a captura cai (a alça sumiu no meio do arrasto)", (c) => c.mexe(c.alca, "lostpointercapture")],
  ["o botão é solto fora da alça", (c) => c.mexe(c.amb.documento, "pointerup")],
  ["o sistema cancela o ponteiro", (c) => c.mexe(c.alca, "pointercancel")],
  ["a janela perde o foco", (c) => c.mexe(c.amb.janela, "blur")],
]) test(`sem o pointerup na alça, o arrasto termina quando ${nome}`, () => {
  const c = cena(); c.comeca(); sinal(c);
  assert.equal(c.classes.has("dragging"), false, "as páginas embutidas voltam a aceitar clique");
  assert.equal(c.soltou(), 1);
  c.mexe(c.amb.documento, "pointermove", { buttons: 1, clientX: 500 });
  assert.deepEqual(c.movimentos, []);
});

test("movimento sem botão apertado termina o arrasto e não mexe na divisória (era o 'arrasta sem clicar')", () => {
  const c = cena(); c.comeca();
  c.mexe(c.amb.documento, "pointermove", { buttons: 0, clientX: 400 });
  assert.deepEqual(c.movimentos, []); assert.equal(c.classes.has("dragging"), false); assert.equal(c.soltou(), 1);
});

test("um arrasto novo na mesma alça termina o anterior que ficou preso", () => {
  const c = cena(); c.comeca(7);
  let soltouAntesDeVoltar = null; const fim2 = c.comeca(8); soltouAntesDeVoltar = c.soltou();
  assert.equal(soltouAntesDeVoltar, 1, "o `soltar` do primeiro roda dentro da chamada do segundo: quem liga estado próprio liga depois dela");
  assert.equal(typeof fim2, "function"); assert.ok(c.classes.has("dragging"), "o segundo está em curso");
  c.mexe(c.amb.documento, "pointermove", { buttons: 1, clientX: 130 });
  assert.deepEqual(c.movimentos, [130], "um ouvinte só, não dois");
  c.mexe(c.alca, "pointerup");
  assert.equal(c.soltou(), 2); assert.equal(c.classes.has("dragging"), false);
});

test("sem captura de ponteiro (ponteiro que já se foi) o arrasto começa assim mesmo e termina pelos outros sinais", () => {
  const c = cena(); c.alca.setPointerCapture = () => { throw new Error("InvalidPointerId"); };
  const fim = c.comeca();
  assert.ok(c.classes.has("dragging"));
  fim();
  assert.equal(c.classes.has("dragging"), false); assert.equal(c.soltou(), 1);
});
