// Peças das Configurações (src/renderer/configuracoes/pecas-config.ts) e a ordem das leituras da licença
// (lib/leitura-mais-nova.ts). A linha de ajuste montada no código (Recursos) e as linhas fixas do index.html têm de
// ter a mesma marcação, e os ids que o código procura seguem no HTML. Sem DOM: um `document` mínimo faz os nós.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

class No {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.className = ""; this.textContent = ""; this.children = []; }
  append(...filhos) { this.children.push(...filhos); }
}
globalThis.document = { createElement: (tag) => new No(tag) };

const { linhaDeAjuste } = await import("../../dist/renderer/configuracoes/pecas-config.js");
const { leiturasEmOrdem } = await import("../../dist/renderer/lib/leitura-mais-nova.js");
const html = readFileSync(new URL("../../src/renderer/index.html", import.meta.url), "utf8");
const dialogo = html.slice(html.indexOf('id="settings-dialog"'), html.indexOf("</dialog>", html.indexOf('id="settings-dialog"')));

/** As linhas `.cfg-ajuste` do index.html que levam interruptor: o que vem depois da abertura até o primeiro `</div>`. */
const linhasComInterruptor = () =>
  [...dialogo.matchAll(/<div(?: id="[^"]+")? class="cfg-ajuste">([\s\S]*?)<\/div>/g)].map((m) => m[1]).filter((c) => c.includes('class="switch'));

test("linhaDeAjuste: .cfg-ajuste com label.switch.switch-row (checkbox, trilho, nome) e a explicação em p.hint", () => {
  const { raiz, input, dica } = linhaDeAjuste("Ligar o recurso", "O que ele faz.");
  assert.equal(raiz.tagName, "DIV");
  assert.equal(raiz.className, "cfg-ajuste");
  const [rotulo, p] = raiz.children;
  assert.equal(raiz.children.length, 2);
  assert.equal(rotulo.tagName, "LABEL");
  assert.equal(rotulo.className, "switch switch-row");
  assert.deepEqual(rotulo.children.map((c) => `${c.tagName.toLowerCase()}.${c.className}`), ["input.", "span.track", "span.switch-label"]);
  assert.equal(rotulo.children[0], input);
  assert.equal(input.type, "checkbox");
  assert.equal(rotulo.children[2].textContent, "Ligar o recurso");
  assert.equal(p, dica);
  assert.equal(p.tagName, "P");
  assert.equal(p.className, "hint");
  assert.equal(p.textContent, "O que ele faz.");
});

test("o index.html usa a mesma marcação da peça nas linhas com interruptor", () => {
  const linhas = linhasComInterruptor();
  assert.ok(linhas.length >= 5, `achei ${linhas.length} linhas`);
  const marcacao = /^\s*<label class="switch switch-row"><input id="[^"]+" type="checkbox"[^>]*\/><span class="track"><\/span><span class="switch-label">[^<]+<\/span><\/label>\s*<p class="hint"[^>]*>/;
  for (const l of linhas) assert.match(l, marcacao);
});

test("os ids que o código procura seguem nas Configurações", () => {
  for (const id of ["tema-rotulo", "tema-escolha", "alert-wa", "alerts-hint", "corretor-ortografico", "notificacoes-ligadas", "notificacao-som",
    "notificacao-testar", "notificacao-teste-linha", "recursos-app-group", "recursos-app-lista", "recursos-avancados-linha", "recursos-avancados",
    "aceleracao-hardware"]) {
    assert.ok(dialogo.includes(`id="${id}"`), `#${id} sumiu do index.html`);
  }
  // A lista de Recursos é um cartão de linhas: as linhas da peça entram direto nele.
  assert.match(dialogo, /<section id="recursos-app-lista" class="cfg-cartao"><\/section>/);
});

test("leituras da licença: a mais velha que responde por último não pinta por cima da nova", async () => {
  const leituras = leiturasEmOrdem();
  const pintado = [];
  const ler = async (valor, demora) => {
    const aindaAMaisNova = leituras.comecar();
    await new Promise((r) => setTimeout(r, demora));
    if (aindaAMaisNova()) pintado.push(valor);
  };
  await Promise.all([ler("velha", 30), ler("nova", 5)]);
  assert.deepEqual(pintado, ["nova"]);
});

test("leituras da licença: uma leitura sozinha pinta, e cada contador é independente", () => {
  const a = leiturasEmOrdem(), b = leiturasEmOrdem();
  const primeira = a.comecar();
  assert.equal(primeira(), true);
  const outra = b.comecar();
  assert.equal(primeira(), true);
  assert.equal(outra(), true);
  const segunda = a.comecar();
  assert.equal(primeira(), false);
  assert.equal(segunda(), true);
});

// A escolha do tema: "Igual ao do computador" é bem mais longo que "Claro" e "Escuro". Com os três botões da mesma
// largura e altura fixa, ele quebrava e saía por baixo do botão (19 dez 2026). Cada botão parte da largura do próprio
// texto, e nenhuma regra dele fixa a altura: se faltar largura, o texto quebra dentro e o botão cresce.
test("os botões do tema partem da largura do texto e não têm altura fixa", () => {
  const css = readFileSync(new URL("../../src/renderer/style.css", import.meta.url), "utf8");
  const regras = [...css.matchAll(/^([^{}\n]*#tema-escolha button)\s*\{([^}]*)\}/gm)].filter((m) => !m[1].includes(":focus-visible"));
  assert.ok(regras.length >= 1, "a regra dos botões do tema sumiu do style.css");
  assert.ok(regras.some((m) => /flex:\s*1 1 auto/.test(m[2])), "os botões do tema voltaram a dividir a largura por igual");
  for (const m of regras) assert.doesNotMatch(m[2], /(^|[;\s])height:/, `altura fixa em "${m[1].trim()}"`);
});
