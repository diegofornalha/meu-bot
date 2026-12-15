// Barra de progresso das instalações do seletor: a porcentagem estimada e o tempo decorrido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { marcoDasLinhas, pctDaInstalacao, rotuloDoProgresso, tempoDecorrido, TETO_ANTES_DE_TERMINAR } from "../../dist/renderer/lib/progresso-instalacao.js";

test("começa em 0 e nunca passa do teto antes de terminar", () => {
  assert.equal(pctDaInstalacao("install", [], 0), 0);
  assert.equal(pctDaInstalacao("install", [], 24 * 3600_000), TETO_ANTES_DE_TERMINAR);
  assert.equal(pctDaInstalacao("claude", [], Number.NaN), 0);
  assert.equal(pctDaInstalacao("claude", [], -5), 0);
});

test("só o tempo: sobe sempre, cada vez mais devagar", () => {
  let antes = -1;
  for (let t = 0; t <= 600_000; t += 5_000) { const p = pctDaInstalacao("install", [], t); assert.ok(p >= antes, `voltou em ${t} ms`); antes = p; }
  const a = pctDaInstalacao("install", [], 30_000) - pctDaInstalacao("install", [], 0);
  const b = pctDaInstalacao("install", [], 330_000) - pctDaInstalacao("install", [], 300_000);
  assert.ok(a > b);
});

test("os marcos do backend adiantam a barra, e linha fora de ordem não a faz voltar", () => {
  assert.equal(marcoDasLinhas("install", ["enviando 31 arquivos para box:~/.meu-bot-install/backend…"]), 5);
  assert.equal(marcoDasLinhas("install", ["rodando o instalador…", "pasta do backend: /home/box/meu-bot-backend", "node: v22.23.4 em /usr/bin/node"]), 55);
  assert.equal(marcoDasLinhas("install", ["node: v22 em x", "rodando o instalador…"]), 55);
  assert.equal(marcoDasLinhas("install", [".env criado"]), 70);
  assert.equal(marcoDasLinhas("reinstall", ["supervisord gerencia meu-bot-backend: reiniciando por ele"]), 85);
  assert.equal(pctDaInstalacao("install", ["node: v22 em x"], 1_000), 55);
  // As outras instalações não têm marcos: a mesma linha não mexe nelas.
  assert.equal(marcoDasLinhas("claude", ["node: v22 em x"]), 0);
});

test("a faixa encaixa cada fase num pedaço da barra", () => {
  assert.equal(pctDaInstalacao("claude", [], 0, [0, 35]), 0);
  assert.ok(pctDaInstalacao("claude", [], 3600_000, [0, 35]) <= 35);
  assert.equal(pctDaInstalacao("install", [], 0, [35, 100]), 35);
  assert.equal(pctDaInstalacao("install", [], 3600_000, [35, 100]), TETO_ANTES_DE_TERMINAR);
});

test("tempo decorrido como a pessoa lê", () => {
  assert.equal(tempoDecorrido(0), "0 s");
  assert.equal(tempoDecorrido(42_900), "42 s");
  assert.equal(tempoDecorrido(65_000), "1 min 05 s");
  assert.equal(tempoDecorrido(3_725_000), "1 h 02 min");
  assert.equal(tempoDecorrido(-1), "0 s");
  assert.equal(rotuloDoProgresso(42, 65_000), "42% · 1 min 05 s");
});
