import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const N = require("../../dist/main/app/settings-normalize.js");
const fonte = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");

// O tema do app chega às páginas de módulo (e a todo <webview>) só pelo prefers-color-scheme, que o processo principal
// comanda com nativeTheme.themeSource: a página do módulo não tem preload nem IPC para saber do tema de outro jeito.

test("tema: a configuração do app é, sem tradução, um valor do nativeTheme.themeSource", () => {
  for (const t of ["system", "light", "dark"]) assert.equal(N.isTheme(t), true, t);
  for (const t of ["", "auto", "Light", "escuro", null, undefined, 1]) assert.equal(N.isTheme(t), false, String(t));
  assert.equal(N.normalizeSettings({}).theme, "system");
  assert.equal(N.normalizeSettings({ theme: "light" }).theme, "light");
  assert.equal(N.normalizeSettings({ theme: "dark" }).theme, "dark");
  assert.equal(N.normalizeSettings({ theme: "rosa" }).theme, "system");
});

test("tema: o themeSource segue a configuração na partida e em toda troca (Configurações e controle externo)", () => {
  assert.match(fonte("main/main.ts"), /loadSettings\(\);\s*nativeTheme\.themeSource = getTheme\(\);/);
  // Quem grava o tema aplica na mesma hora: é o que troca a página de módulo aberta, sem recarregar.
  assert.match(fonte("main/ipc/shared.ts"), /nativeTheme\.themeSource = view\.theme;/);
  assert.match(fonte("main/terminal/term-api.ts"), /updateSettings\(\{ theme: [^}]+\}\);\s*nativeTheme\.themeSource = view\.theme;/);
});

test("tema: as janelas do app e a página de módulo leem o mesmo sinal (prefers-color-scheme), sem ponte para o webview", () => {
  assert.match(fonte("renderer/tokens.css"), /@media \(prefers-color-scheme: dark\)/);
  const pagina = fonte("renderer/modulos/modulos-page.ts");
  assert.match(pagina, /contextIsolation=yes,sandbox=yes,nodeIntegration=no/);
  assert.doesNotMatch(pagina, /setAttribute\("preload"/);
});
