import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const N = require("../../dist/main/app/settings-normalize.js");
const fonte = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");

// O tema do app chega às páginas de módulo (e a todo <webview>) só pelo prefers-color-scheme, que o processo principal
// comanda com nativeTheme.themeSource: a página do módulo não tem preload nem IPC para saber do tema de outro jeito.
// Desde o Tema pelo chat (adicional), quem decide o themeSource é um arquivo só: src/main/tema/tema.ts.

test("tema: a configuração do app é, sem tradução, um valor do nativeTheme.themeSource", () => {
  for (const t of ["system", "light", "dark"]) assert.equal(N.isTheme(t), true, t);
  for (const t of ["", "auto", "Light", "escuro", null, undefined, 1]) assert.equal(N.isTheme(t), false, String(t));
  assert.equal(N.normalizeSettings({}).theme, "system");
  assert.equal(N.normalizeSettings({ theme: "light" }).theme, "light");
  assert.equal(N.normalizeSettings({ theme: "dark" }).theme, "dark");
  assert.equal(N.normalizeSettings({ theme: "rosa" }).theme, "system");
});

test("tema: um lugar só decide o themeSource, na partida e em toda troca (Configurações, controle externo, tema da pessoa)", () => {
  const arquivos = readdirSync(new URL("../../src/main/", import.meta.url), { recursive: true }).map((a) => String(a).replaceAll("\\", "/")).filter((a) => a.endsWith(".ts"));
  // A prova da moldura (só no CI do Windows) troca o tema para fotografar os dois e o devolve no fim.
  assert.deepEqual(arquivos.filter((a) => /nativeTheme\.themeSource = /.test(fonte(`main/${a}`))).sort(), ["app/moldura-prova.ts", "tema/tema.ts"]);
  // Sem tema da pessoa vale a configuração; com ele, o claro ou escuro do fundo dela.
  assert.match(fonte("main/tema/tema.ts"), /nativeTheme\.themeSource = t === null \? getTheme\(\) : derivarTema\(t\)\.modo;/);
  // Na partida, antes da primeira janela.
  assert.match(fonte("main/main.ts"), /loadSettings\(\);\s*(\/\/[^\n]*\n\s*)?ligarTema\(\);\s*void aplicarTema\(\);/);
  // Quem grava o tema aplica na mesma hora: é o que troca a página de módulo aberta, sem recarregar.
  assert.match(fonte("main/ipc/shared.ts"), /clean\.theme !== undefined \? temaDoAppEscolhido\(\) : aplicarTema\(\)/);
  assert.match(fonte("main/terminal/term-api.ts"), /updateSettings\(\{ theme: [^}]+\}\);\s*(\/\/[^\n]*\n\s*)?await temaDoAppEscolhido\(\);/);
});

test("tema: o fundo das janelas antes de o CSS chegar é o de tokens.css, no claro e no escuro", () => {
  const css = fonte("renderer/tokens.css"), corte = css.indexOf("@media (prefers-color-scheme: dark)");
  const cor = (trecho, nome) => new RegExp(`${nome}:\\s*(#[0-9a-f]{6})`).exec(trecho)?.[1];
  const main = fonte("main/tema/tema.ts");
  for (const [nome, trecho] of [["CLARO", css.slice(0, corte)], ["ESCURO", css.slice(corte)]]) {
    const m = new RegExp(`const ${nome}: [^\n]*= \\{ moldura: "(#[0-9a-f]{6})", fundo: "(#[0-9a-f]{6})", cartao: "(#[0-9a-f]{6})" \\};`).exec(main);
    assert.ok(m !== null, nome);
    assert.deepEqual(m.slice(1, 4), ["--frame", "--bg", "--card"].map((t) => cor(trecho, t)), nome);
  }
});

test("tema: as janelas do app e a página de módulo leem o mesmo sinal (prefers-color-scheme), sem ponte para o webview", () => {
  assert.match(fonte("renderer/tokens.css"), /@media \(prefers-color-scheme: dark\)/);
  const pagina = fonte("renderer/modulos/modulos-page.ts");
  assert.match(pagina, /contextIsolation=yes,sandbox=yes,nodeIntegration=no/);
  assert.doesNotMatch(pagina, /setAttribute\("preload"/);
});
