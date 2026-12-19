// Trilho de ícones (19 dez 2026): no Duo aberto da lateral nova, recolher a lista deixa uma coluna de ícones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHAVE_LATERAL, CLASSE_TRILHO, estadoDaLateral, preferenciaDaLateral, proximaLateral } from "../../dist/renderer/lib/dobra.js";

const ler = (arquivo) => readFileSync(new URL(`../../src/renderer/${arquivo}`, import.meta.url), "utf8");
const html = ler("index.html"), css = ler("style.css"), fonte = ler("renderer.ts");
const corpo = (nome) => { const m = new RegExp(`function ${nome}\\([^)]*\\): [^{]+\\{([\\s\\S]*?)\\n\\}`).exec(fonte); assert.ok(m, `${nome} existe`); return m[1]; };

test("a preferência nova manda; sem ela, a chave de antes: lista à mostra segue aberta, o resto vira trilho", () => {
  assert.equal(preferenciaDaLateral("aberta", "0"), "aberta");
  assert.equal(preferenciaDaLateral("trilho", "1"), "trilho");
  assert.equal(preferenciaDaLateral(null, "1"), "aberta");
  assert.equal(preferenciaDaLateral(null, "0"), "trilho");
  assert.equal(preferenciaDaLateral(null, null), "trilho", "quem nunca abriu a lista ganha o trilho");
  assert.equal(preferenciaDaLateral("qualquer", "1"), "aberta", "valor estranho não vale");
  assert.deepEqual(CHAVE_LATERAL, { preferencia: "lateral", escondida: "lateralEscondida", antiga: "sidebarShown" });
});

test("estado: no Duo fechado só gaveta ou nada; no aberto, a preferência, a não ser com tudo recolhido", () => {
  assert.equal(estadoDaLateral("trilho", "aberto", false), "trilho");
  assert.equal(estadoDaLateral("aberta", "aberto", false), "aberta");
  assert.equal(estadoDaLateral("aberta", "aberto", true), "escondida");
  assert.equal(estadoDaLateral("trilho", "fechado", false), "escondida", "no Duo fechado não há trilho");
  assert.equal(estadoDaLateral("trilho", "fechado", false, true), "gaveta");
  assert.equal(estadoDaLateral("aberta", "fechado", true, true), "gaveta");
});

test("o botão da lista alterna aberta e trilho; com tudo recolhido, volta ao lembrado", () => {
  assert.equal(proximaLateral("aberta", "aberta"), "trilho");
  assert.equal(proximaLateral("trilho", "trilho"), "aberta");
  assert.equal(proximaLateral("escondida", "trilho"), "trilho");
  assert.equal(proximaLateral("escondida", "aberta"), "aberta");
});

test("o trilho tem a lupa, o relógio e o agente, cada um com nome", () => {
  assert.match(html, /<button type="button" id="trilho-busca" class="trilho-bt" title="Buscar conversas" aria-label="Buscar conversas">/);
  assert.match(html, /<button type="button" id="trilho-historico" class="trilho-bt" title="Conversas: mostrar a lista" aria-label="Conversas: mostrar a lista">/);
  assert.match(html, /<button type="button" id="trilho-agente" class="trilho-bt trilho-agente" hidden>/);
  // A ordem do Tab: máquina, busca, agente (logo abaixo da máquina, como o cartão na lateral aberta), páginas, conversas.
  const ord = (s) => html.indexOf(s);
  assert.ok(ord('id="lateral-maquina"') < ord('id="trilho-busca"') && ord('id="trilho-busca"') < ord('id="trilho-agente"') && ord('id="trilho-agente"') < ord('id="atalhos"') && ord('id="atalhos"') < ord('id="trilho-historico"'));
  // O agente ganha nome e ponto âmbar a cada pintura do cartão.
  const ag = corpo("pintarAgente");
  assert.match(ag, /trilhoAgente\.classList\.toggle\("warn", r\.tom !== "ok"\);/);
  assert.match(ag, /trilhoAgente\.setAttribute\("aria-label", trilhoAgente\.title\);/);
});

test("CSS: 64 px, só ícones, nomes fora da vista mas para quem ouve; os botões do trilho não aparecem em outro lugar", () => {
  assert.equal(CLASSE_TRILHO, "trilho");
  assert.match(css, /body\.lateral-nova \.sidebar\.trilho \{ width: 64px; \}/);
  assert.match(css, /^\.trilho-bt \{ display: none; \}$/m);
  assert.match(css, /body\.lateral-nova \.sidebar\.trilho :is\(\.lateral-maquina-nome, #atalhos \.wa-line > \.grow\) \{ position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset\(50%\);/);
  assert.match(css, /body:not\(\.lateral-nova\) :is\([^)]*\.trilho-bt\) \{ display: none; \}/);
  // O nome da máquina volta à barra do topo quando a lateral é só o trilho.
  assert.match(css, /body:has\(#sidebar:not\(\[hidden\]\):not\(\.trilho\)\) \.topbar \.topbar-host \{ display: none; \}/);
});

test("renderer: o botão alterna aberta e trilho, Cmd+B esconde tudo e volta ao lembrado, a gaveta não tem trilho", () => {
  assert.match(corpo("toggleSidebar"), /if \(lateralNova\(\)\) \{ definirLateral\(force === undefined \? proximaLateral\(/);
  assert.match(corpo("setInterfaceRecolhida"), /definirLateral\(recolhida \? "escondida" : preferenciaLateral\)/);
  assert.match(corpo("applyNarrow"), /if \(lateralNova\(\)\) sidebarEl\.classList\.remove\(CLASSE_TRILHO\);/);
  assert.match(corpo("applyNarrow"), /if \(lateralNova\(\)\) pintarLateral\(\);/);
  assert.match(corpo("pintarBotoesDaLista"), /aria-expanded", String\(listaAberta\(\)\)/);
  // Quem pergunta "a lista está à mostra?" fora do renderer usa listaAberta (o trilho não é a lista).
  assert.match(ler("whatsapp/conversas.ts"), /if \(!ctx\.listaAberta\(\)\) ctx\.toggleSidebar\(true\);/);
  assert.match(ler("app/paginas.ts"), /ctx\.listaAberta\(\)\) \{ ctx\.toggleSidebar\(false\);/);
});
