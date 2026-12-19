// A navegação das Configurações cobre todo assunto do index.html, e abre sempre um que a janela mostra.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { NAVEGACAO, listaNaTelaAoAbrir, ordemDaNavegacao, primeiroAssunto } = await import("../../dist/renderer/lib/config-nav.js");
const { ehIcone } = await import("../../dist/renderer/lib/icones.js");
const html = readFileSync(new URL("../../src/renderer/index.html", import.meta.url), "utf8");
const dialogo = html.slice(html.indexOf('id="settings-dialog"'), html.indexOf("</dialog>", html.indexOf('id="settings-dialog"')));
const grupos = [...dialogo.matchAll(/<details class="group" data-group="([a-z]+)"/g)].map((m) => m[1]);

test("todo assunto das Configurações tem linha na navegação, e vice-versa", () => {
  assert.ok(grupos.length >= 8);
  assert.deepEqual([...grupos].sort(), NAVEGACAO.map((i) => i.id).sort());
});

test("cada linha tem um desenho que existe", () => {
  for (const i of NAVEGACAO) assert.ok(ehIcone(i.icone), `ícone de ${i.id}: ${i.icone}`);
});

test("os avançados ficam por último", () => {
  const ordem = ordemDaNavegacao(grupos).map((i) => i.avancado);
  assert.deepEqual(ordem, [...ordem].sort((a, b) => Number(a) - Number(b)));
  assert.deepEqual(ordemDaNavegacao(["mcp", "conta"]).map((i) => i.id), ["conta", "mcp"]);
});

test("abre o assunto pedido se a janela o mostra; senão o primeiro que ela mostra", () => {
  assert.equal(primeiroAssunto(["sobre", "aparencia", "espaco"], "espaco"), "espaco");
  assert.equal(primeiroAssunto(["sobre", "aparencia"], "espaco"), "aparencia");
  assert.equal(primeiroAssunto(["sobre", "aparencia"], null), "aparencia");
  assert.equal(primeiroAssunto(["sobre", "conta"], "nao-existe"), "conta");
  assert.equal(primeiroAssunto([], null), null);
});

test("os assuntos do deep link existem na página", async () => {
  const { createRequire } = await import("node:module");
  const { GRUPOS_CONFIG } = createRequire(import.meta.url)("../../dist/main/conta/deep-link-core.js");
  for (const g of GRUPOS_CONFIG) assert.ok(grupos.includes(g), g);
});

test("linha da navegação escondida some de verdade (o display da classe não vence o hidden)", () => {
  const css = readFileSync(new URL("../../src/renderer/style.css", import.meta.url), "utf8");
  assert.match(css, /\.config-nav-item\[hidden\][^{]*\{\s*display:\s*none;/);
});

test("Duo fechado: abrir pelo botão mostra a lista; deep link para um assunto que a janela tem vai direto a ele", () => {
  assert.equal(listaNaTelaAoAbrir(["conta", "aparencia"], null), true);
  assert.equal(listaNaTelaAoAbrir(["conta", "aparencia"], "conta"), false);
  assert.equal(listaNaTelaAoAbrir(["aparencia"], "conta"), true, "assunto escondido nesta janela: começa pela lista");
  assert.equal(listaNaTelaAoAbrir(["aparencia"], "nao-existe"), true);
});

test("Duo fechado: a lista e o assunto se alternam pela classe do form, e o voltar existe na página", () => {
  const css = readFileSync(new URL("../../src/renderer/style.css", import.meta.url), "utf8");
  assert.match(dialogo, /id="settings-voltar"/);
  assert.match(css, /body\.duo-fechado #settings-dialog form\.lista-na-tela > \.config-conteudo, body\.duo-fechado #settings-dialog form:not\(\.lista-na-tela\) > \.config-lado \{ display: none; \}/);
  assert.match(css, /\n\.config-voltar \{ display: none; \}/, "fora do Duo fechado o voltar não aparece");
});
