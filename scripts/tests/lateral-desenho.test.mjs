// Lateral nova (19 dez 2026): três andares no HTML, coluna de altura inteira na grade da janela, e o admin como era.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ehIcone } from "../../dist/renderer/lib/icones.js";

const ler = (arquivo) => readFileSync(new URL(`../../src/renderer/${arquivo}`, import.meta.url), "utf8");
const html = ler("index.html"), css = ler("style.css"), fonte = ler("renderer.ts");
const ordem = (texto, ...trechos) => trechos.map((t) => texto.indexOf(t));
const crescente = (ns) => ns.every((n, i) => n >= 0 && (i === 0 || n > ns[i - 1]));

test("a lateral tem cabeça (máquina), meio que rola (Agente, páginas, seletor de lista, busca, conversas) e pé (arquivadas)", () => {
  const lateral = /<aside id="sidebar"[^>]*>([\s\S]*?)<\/aside>/.exec(html);
  assert.ok(lateral, "#sidebar existe");
  assert.ok(crescente(ordem(lateral[1], 'class="sidebar-head"', 'id="lateral-maquina"', 'class="lateral-rola"', 'class="lateral-agente"', 'id="agente-grupo"', 'id="atalhos-toggle"', 'id="atalhos"', 'class="lateral-lista-topo"', 'id="list-mode"', 'id="sidebar-search"', 'id="sidebar-list"', 'class="sidebar-foot"', 'id="sidebar-status"')));
  // A busca tem nome para leitor de tela (o ícone ao lado não é rótulo) e o cartão da máquina é um botão com o nome dentro.
  assert.match(html, /<input id="sidebar-search"[^>]*aria-label="Buscar conversas"/);
  assert.match(html, /<button type="button" id="lateral-maquina"[^>]*>.*id="lateral-maquina-nome".*data-icone="chevrons-up-down".*<\/button>/);
  assert.ok(ehIcone("chevrons-up-down"));
});

test("o botão da lista mora nas duas barras do topo, logo no começo; o da linha das abas fica para o admin", () => {
  assert.match(html, /<header class="topbar">\s*<div class="drag-region"><\/div>\s*<button id="btn-sidebar-topo"[^>]*aria-label="[^"]+"/);
  assert.match(html, /<div id="topbar-mini"[^>]*>\s*<div class="drag-region"><\/div>\s*(?:<!--[\s\S]*?-->\s*)?<button id="btn-sidebar-mini"[^>]*aria-label="[^"]+"/);
  assert.match(html, /<div class="tabs-menu-cell">\s*<button id="btn-sidebar"/);
  assert.match(css, /body\.lateral-nova #btn-sidebar \{ display: none; \}/);
  assert.match(css, /body:not\(\.lateral-nova\) :is\([^)]*#btn-sidebar-topo, #btn-sidebar-mini(?:, [^)]*)?\) \{ display: none; \}/);
  // Os três fazem o mesmo e trocam de rótulo juntos no Duo fechado; o onboarding pulsa os três.
  assert.match(fonte, /for \(const bt of botoesDaLista\) bt\.addEventListener\("click", \(\) => alternarLista\(\)\);/);
  assert.match(fonte, /for \(const bt of botoesDaLista\) \{ bt\.title = rotulo; bt\.setAttribute\("aria-label", rotulo\); bt\.setAttribute\("aria-expanded", String\(listaAberta\(\)\)\); \}/);
  assert.match(ler("inicio/inicio.ts"), /sidebar: ctx\.botoesDaLista/);
});

test("a janela nasce com a lateral nova; o admin e a página única ficam com a de antes", () => {
  assert.match(html, /<body class="lateral-nova">/);
  assert.match(fonte, /if \(caps\.supportAdmin \|\| caps\.paginaUnica !== null\) \{\s*document\.body\.classList\.remove\("lateral-nova"\);/);
  // Sem a classe os andares se desfazem e as peças voltam à ordem de antes: seta com o nome, páginas, seletor, busca, lista.
  assert.match(css, /body:not\(\.lateral-nova\) :is\(\.sidebar-head, \.lateral-topo, \.lateral-rola, \.lateral-lista-topo, \.lateral-busca, \.agente-cartao\) \{ display: contents; \}/);
  const ord = (sel) => { const m = new RegExp(`body:not\\(\\.lateral-nova\\) ${sel} \\{ order: (\\d+);`).exec(css); assert.ok(m, sel); return Number(m[1]); };
  assert.ok(crescente([ord("#atalhos-toggle"), ord("#atalhos"), ord("#list-mode"), ord("#sidebar-search"), ord("#sidebar-list"), ord("\\.sidebar-foot"), ord("\\.lateral-agente"), ord("#sidebar-status")].map((n) => n)));
});

test("lateral nova: coluna da janela, da barra do topo ao rodapé, e o painel da conversa vira o cartão", () => {
  assert.match(css, /body\.lateral-nova \{ grid-template-columns: auto minmax\(0, 1fr\); \}/);
  // Toda faixa atravessa as duas colunas; só a conversa, a linha de uso e a caixa ficam na segunda.
  assert.match(css, /body\.lateral-nova > \* \{ grid-column: 1 \/ -1; \}/);
  assert.match(css, /body\.lateral-nova > \.body \{ display: contents; \}/);
  assert.match(css, /body\.lateral-nova \.sidebar \{ grid-column: 1; grid-row: 6 \/ 9;/);
  assert.match(css, /body\.lateral-nova \.content \{ grid-column: 2; grid-row: 6; \}/);
  assert.match(css, /body\.lateral-nova > \.ctx-row, body\.lateral-nova > \.composer \{ grid-column: 2; \}/);
  assert.match(css, /body\.lateral-nova \.content > \.panels \{[^}]*border: 1px solid var\(--line\); border-radius: var\(--r-4\);/);
  // Duo fechado: a gaveta sai da coluna dela e fica por cima das duas (scripts/tests/lateral-gaveta.test.mjs).
  assert.match(css, /body\.lateral-nova\.duo-fechado \.sidebar\.peek:not\(\[hidden\]\) \{[^}]*grid-column: 1 \/ -1;/);
});

test("o cartão da máquina abre o seletor; no app de máquina fixa vira rótulo, sem clique", () => {
  assert.match(fonte, /document\.getElementById\("lateral-maquina"\)\?\.addEventListener\("click", \(\) => \{ void window\.meuBot\.openPicker\(\); \}\);/);
  const fixa = /if \(caps\.maquinaFixa !== null\) \{([\s\S]*?)\n  \}/.exec(fonte);
  assert.ok(fixa, "o arranque trata a máquina fixa");
  assert.match(fixa[1], /document\.createElement\("div"\)/);
  assert.match(fixa[1], /bt\.replaceWith\(rotulo\)/);
  assert.match(css, /\.lateral-maquina\.fixa \.lateral-maquina-setas \{ display: none; \}/);
});

test("barra recolhida em janela estreita: a versão cede o lugar ao botão da lista", () => {
  assert.match(css, /@media \(max-width: 420px\) \{ body\.lateral-nova \.topbar-mini \.app-version \{ display: none; \} \}/);
});
