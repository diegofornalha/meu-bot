// Gaveta (19 dez 2026): no Duo fechado da lateral nova, a lista abre por cima da conversa, com véu, × e Esc.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ler = (arquivo) => readFileSync(new URL(`../../src/renderer/${arquivo}`, import.meta.url), "utf8");
const html = ler("index.html"), css = ler("style.css"), fonte = ler("renderer.ts");
const corpo = (nome) => { const m = new RegExp(`function ${nome}\\([^)]*\\): [^{]+\\{([\\s\\S]*?)\\n\\}`).exec(fonte); assert.ok(m, `${nome} existe`); return m[1]; };

test("o véu fica entre a lateral e a conversa, e o × ao lado do cartão da máquina", () => {
  assert.match(html, /<\/aside>\s*<!--[\s\S]*?-->\s*<div id="lateral-veu" class="lateral-veu" hidden><\/div>\s*<div class="content" id="content-root">/);
  const topo = /<div class="lateral-topo">([\s\S]*?)\n {8}<\/div>/.exec(html);
  assert.ok(topo, ".lateral-topo existe");
  assert.ok(topo[1].indexOf('id="lateral-maquina"') >= 0 && topo[1].indexOf('id="lateral-fechar"') > topo[1].indexOf('id="lateral-maquina"'));
  assert.match(topo[1], /<button type="button" id="lateral-fechar"[^>]*aria-label="Fechar a lista"/);
  // Os botões da barra dizem o que controlam e em que estado está; o ‹ de "voltar" ficou só no botão do admin.
  for (const id of ["btn-sidebar-topo", "btn-sidebar-mini"]) {
    const bt = new RegExp(`<button id="${id}"[^>]*>(.*?)</button>`).exec(html);
    assert.ok(bt, id);
    assert.match(bt[0], /aria-controls="sidebar" aria-expanded="false"/);
    assert.ok(!bt[1].includes("ic-voltar"), `${id} sem o ‹`);
  }
  assert.match(html, /<button id="btn-sidebar"[^>]*>.*ic-voltar.*<\/button>/);
});

test("a gaveta cobre a conversa e a caixa, com largura de gaveta e véu; a barra do topo fica de fora", () => {
  const gaveta = /body\.lateral-nova\.duo-fechado \.sidebar\.peek:not\(\[hidden\]\) \{([^}]*)\}/.exec(css);
  assert.ok(gaveta);
  assert.match(gaveta[1], /grid-column: 1 \/ -1; justify-self: start; width: min\(86vw, 320px\); z-index: 40;/);
  const veu = /body\.lateral-nova\.duo-fechado \.lateral-veu:not\(\[hidden\]\) \{([^}]*)\}/.exec(css);
  assert.ok(veu);
  assert.match(veu[1], /grid-column: 1 \/ -1; grid-row: 6 \/ 9; z-index: 39; background: var\(--veu\);/);
  assert.match(css, /body\.lateral-nova\.duo-fechado \.lateral-fechar \{ display: inline-grid; \}/);
  // Sem animação para quem pediu menos movimento.
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ body\.lateral-nova\.duo-fechado \.sidebar\.peek:not\(\[hidden\]\), body\.lateral-nova\.duo-fechado \.lateral-veu:not\(\[hidden\]\) \{ animation: none; \} \}/);
});

test("com a gaveta aberta a caixa de escrever continua na tela; só no admin a lista toma o lugar dela", () => {
  assert.match(css, /body\.duo-fechado\.lista-na-tela:not\(\.lateral-nova\) \.composer, body\.duo-fechado\.lista-na-tela:not\(\.lateral-nova\) \.ctx-row \{ display: none; \}/);
  assert.doesNotMatch(css, /body\.duo-fechado\.lista-na-tela \.composer/);
  // No admin o véu e o × não existem, e o cartão da máquina também não: a cabeça se desfaz como antes.
  assert.match(css, /body:not\(\.lateral-nova\) :is\(#lateral-maquina, #lateral-fechar, #lateral-veu,/);
});

test("abrir a gaveta deixa inerte o que fica atrás, e fechar devolve só o que ela mesma travou", () => {
  const pintar = corpo("pintarGaveta");
  assert.match(pintar, /lateralVeu\.hidden = !aberta;/);
  assert.match(pintar, /for \(const sel of \["\.content", "\.ctx-row", "\.composer"\]\)/);
  // O portão do add-on também põe `inert` na caixa: o que já estava inerte não entra na lista da gaveta.
  assert.match(pintar, /if \(e !== null && !e\.inert\) \{ e\.inert = true; inertesDaGaveta\.add\(e\); \}/);
  assert.match(pintar, /for \(const e of inertesDaGaveta\) e\.inert = false; inertesDaGaveta\.clear\(\);/);
  assert.match(corpo("mostrarListaNoDuo"), /pintarGaveta\(lista && lateralNova\(\)\);/);
  // Alargar a janela desfaz a gaveta: nada fica inerte com a lista ao lado.
  assert.match(corpo("applyNarrow"), /\} else \{\s*pintarGaveta\(false\);/);
});

test("a gaveta fecha no ×, no véu e com Esc, e o foco volta para o botão que a abre", () => {
  assert.match(fonte, /lateralFechar\.addEventListener\("click", \(\) => fecharGaveta\(\)\);/);
  assert.match(fonte, /lateralVeu\.addEventListener\("click", \(\) => fecharGaveta\(\)\);/);
  // Esc: depois do que estiver por cima (diálogo, paleta, busca na página).
  assert.match(fonte, /if \(ev\.key === "Escape" && gaveta\(\) && !sidebarEl\.hidden && paletteEl\.hidden && !buscaAberta\(\) && document\.querySelector\("dialog\[open\]"\) === null\) \{ ev\.preventDefault\(\); fecharGaveta\(\); return; \}/);
  const fechar = corpo("fecharGaveta");
  assert.match(fechar, /mostrarListaNoDuo\(false\);\s*botaoDaListaNaTela\(\)\?\.focus\(\);/);
  // Abrindo pelo botão ou por Cmd+B, o foco entra na gaveta (no ×).
  assert.match(corpo("alternarLista"), /if \(sidebarEl\.hidden\) botaoDaListaNaTela\(\)\?\.focus\(\); else lateralFechar\.focus\(\);/);
  assert.match(fonte, /if \(duoFechado\(\)\) alternarLista\(\); else setInterfaceRecolhida\(!interfaceRecolhida\(\)\);/);
});

test("mostrar tudo de volta não abre a gaveta por cima da conversa; o admin que nasce estreito não fica com gaveta", () => {
  assert.match(corpo("setInterfaceRecolhida"), /if \(recolhida \|\| !gaveta\(\)\) toggleSidebar\(!recolhida\);/);
  assert.match(fonte, /document\.body\.classList\.remove\("lateral-nova"\); setAtalhosAbertos\(atalhosLembrado\(\), \{ lembrar: false \}\);\s*\/\/[^\n]*\n\s*if \(duoFechado\(\)\) mostrarListaNoDuo\(!sidebarEl\.hidden \|\| nadaNaFrente\(\)\); else pintarBotoesDaLista\(\);/);
  // "Voltar para a lista" só onde a lista ainda troca de tela com a conversa.
  assert.match(corpo("pintarBotoesDaLista"), /const rotulo = duoFechado\(\) && !lateralNova\(\) \? "Voltar para a lista" : "Mostrar ou ocultar a lista";/);
});

test("faixa de depuração em janela estreita: uma parte por linha, sem cortar o build nem a saúde", () => {
  const m = /@media \(max-width: 460px\) \{\s*\.depuracao-bar \{ grid-template-columns: minmax\(0, 1fr\); \}\s*\.dep-build, \.dep-feed, \.dep-saude \{ grid-row: auto; \}\s*\.dep-build, \.dep-saude \{ white-space: normal; overflow-wrap: anywhere; \}\s*\}/.exec(css);
  assert.ok(m, "a regra existe");
});
