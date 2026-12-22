import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SELO_MAX, cortarSelo, horaDaConversa, nomeDaConversa } from "../../dist/renderer/lib/nav-selo.js";

// Hora em UTC, para o teste não depender do fuso de quem roda.
const utc = (d) => `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;

test("selo da conversa: o título vale; o começo do id (a data) nunca aparece", () => {
  assert.equal(nomeDaConversa("agendar-shorts", "2026-12-22T14-36-38-022Z-1", utc), "agendar-shorts");
  assert.equal(nomeDaConversa("  Vídeo   v157\nfariseu ", "2026-12-22T07-59-06-042Z-6", utc), "Vídeo v157 fariseu");
  // Sem título próprio (o que o app manda quando a conversa não tem título): a hora em que ela começou a distingue.
  for (const generico of ["conversa do meu-bot", "meu-bot", "", "Nova conversa"]) assert.equal(nomeDaConversa(generico, "2026-12-22T14-36-38-022Z-1", utc), "conversa das 14:36");
  assert.equal(nomeDaConversa("conversa do meu-bot", "id-de-outro-formato", utc), "conversa do meu-bot");
  for (const id of ["2026-12-22T14-36-38-022Z-1", "2026-12-22T14-36-38-022Z"]) assert.equal(horaDaConversa(id, utc), "14:36");
  for (const id of ["", "2026-12-", "2026-12-22", "meu-bot:sem-identificacao", "2026-12-22T14-36-38-022Z-1x"]) assert.equal(horaDaConversa(id, utc), null);
  assert.ok(!nomeDaConversa("conversa do meu-bot", "2026-12-22T14-36-38-022Z-1", utc).includes("2026"));
});

test("selo da conversa: cabe na faixa de abas e o corte é no limite exato", () => {
  assert.equal(cortarSelo("a".repeat(SELO_MAX)), "a".repeat(SELO_MAX));
  const cortado = cortarSelo("a".repeat(SELO_MAX + 1));
  assert.equal(cortado.length, SELO_MAX); assert.ok(cortado.endsWith("…"));
  assert.equal(cortarSelo("Vídeo v157 fariseu e publicano"), "Vídeo v157 farise…");
});

test("o Navegador usa o nome da conversa no selo e deixa montada a aba de agente fora da vista", () => {
  const nav = readFileSync(new URL("../../src/renderer/navegador/navegador.ts", import.meta.url), "utf8");
  assert.ok(nav.includes("nomeDaConversa(d.rotulo, d.id.replace(/^meu-bot:/, \"\"))"));
  assert.ok(!nav.includes("conv.slice(0, 8)"), "o selo não volta a mostrar o começo do id (a data)");
  const css = readFileSync(new URL("../../src/renderer/style.css", import.meta.url), "utf8");
  // Electron 44, medido: display:none dá página 0×0 (print vazio); visibility:hidden dá erro na captura.
  const fundo = /\.nav-view\[hidden\]\.nav-view-fundo \{([^}]*)\}/.exec(css);
  assert.ok(fundo !== null && /display: flex/.test(fundo[1]) && !/visibility/.test(fundo[1]));
  const painel = /\.nav-panel\[hidden\]\.nav-painel-fundo \{([^}]*)\}/.exec(css);
  assert.ok(painel !== null && /display: flex/.test(painel[1]) && /opacity: 0/.test(painel[1]) && !/visibility/.test(painel[1]));
});
