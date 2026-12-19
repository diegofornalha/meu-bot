// O cartão recolhido das peças (admin/pecas.ts) quando a tela é remontada com frequência: o aberto/fechado é gravado no
// próprio clique, e o `toggle` de um nó que já saiu da página não vale. Sem DOM: `ouvirRecolhido` só usa o estado e os
// eventos, e o EventTarget do Node faz o papel do <details> e do <summary>.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ouvirRecolhido } from "../../dist/renderer/admin/pecas.js";

const no = (open, isConnected = true) => Object.assign(new EventTarget(), { open, isConnected });
const clique = () => new Event("click", { cancelable: true });

test("cartão recolhido: o clique no título avisa o estado novo antes de o toggle chegar", () => {
  const raiz = no(true), topo = new EventTarget(), visto = [];
  ouvirRecolhido(raiz, topo, (aberto) => visto.push(aberto));
  // Aberto, a pessoa clica para fechar: o navegador ainda não trocou `open`, e o aviso já diz "fechado".
  topo.dispatchEvent(clique());
  assert.deepEqual(visto, [false]);
  // Fechado, clica para abrir.
  raiz.open = false; topo.dispatchEvent(clique());
  assert.deepEqual(visto, [false, true]);
  // Clique que alguém cancelou não troca o estado, então não avisa.
  const outro = new EventTarget(), calado = [];
  outro.addEventListener("click", (ev) => ev.preventDefault());
  ouvirRecolhido(no(true), outro, (aberto) => calado.push(aberto));
  outro.dispatchEvent(clique());
  assert.deepEqual(calado, []);
});

test("cartão recolhido: o toggle vale de um nó que está na tela e é ignorado de um que já saiu", () => {
  const raiz = no(false), visto = [];
  ouvirRecolhido(raiz, new EventTarget(), (aberto) => visto.push(aberto));
  // Aberto por outro caminho (a busca da página), sem clique no título.
  raiz.open = true; raiz.dispatchEvent(new Event("toggle"));
  assert.deepEqual(visto, [true]);
  // A tela foi remontada: este nó saiu da página, e o toggle atrasado dele não pode regravar o estado.
  raiz.isConnected = false; raiz.open = false; raiz.dispatchEvent(new Event("toggle"));
  assert.deepEqual(visto, [true]);
});

test("cartão recolhido: fechar e remontar no mesmo instante mantém fechado (a corrida do tutorial 2)", () => {
  // O guia guarda o estado numa variável e remonta o cartão a cada leitura da máquina.
  let guardado = true;
  const montar = () => { const raiz = no(guardado), topo = new EventTarget(); ouvirRecolhido(raiz, topo, (a) => { guardado = a; }); return { raiz, topo }; };
  const antigo = montar();
  antigo.topo.dispatchEvent(clique()); antigo.raiz.open = false;   // a pessoa fecha
  antigo.raiz.isConnected = false; const novo = montar();           // a tela remonta antes de o toggle chegar
  assert.equal(novo.raiz.open, false, "o cartão novo já nasce fechado");
  antigo.raiz.dispatchEvent(new Event("toggle"));                  // o toggle atrasado do nó que saiu
  assert.equal(guardado, false);
});
