// Abrir direto na conversa: só com sessão e um bot só; o resto vê o seletor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { aberturaDireta, sondagemPermiteAbrir } = createRequire(import.meta.url)("../../dist/main/maquina/abertura-direta-core.js");
const base = { podeAbrir: true, admin: false, hosts: ["local"], wsl: null };

test("sessão e um bot só: abre direto nele", () => {
  assert.equal(aberturaDireta(base), "local");
  assert.equal(aberturaDireta({ ...base, hosts: ["box-1"] }), "box-1");
});

test("dois bots ou nenhum: o seletor", () => {
  assert.equal(aberturaDireta({ ...base, hosts: ["local", "box-1"] }), null);
  assert.equal(aberturaDireta({ ...base, hosts: [] }), null);
});

test("sem sessão: o seletor (que mostra o cartão de login)", () => {
  assert.equal(aberturaDireta({ ...base, podeAbrir: false }), null);
});

test("admin (lista de pessoas) nunca abre direto", () => {
  assert.equal(aberturaDireta({ ...base, admin: true }), null);
});

test("Este Windows sozinho passa pelo seletor: o preparo do WSL só existe lá", () => {
  assert.equal(aberturaDireta({ ...base, hosts: ["meu-bot-wsl"], wsl: "meu-bot-wsl" }), null);
  assert.equal(aberturaDireta({ ...base, hosts: ["box-1"], wsl: "meu-bot-wsl" }), "box-1");
});

test("bot remoto só abre direto se a janela vai funcionar; qualquer outro estado pede o seletor", () => {
  const pronto = { reachable: true, backendInstalled: true, backendSumiu: false, backendPort: 8081, appPort: 8081 };
  assert.equal(sondagemPermiteAbrir(pronto), true);
  assert.equal(sondagemPermiteAbrir({ ...pronto, backendPort: null }), true, ".env sem PORT: vale a do app");
  assert.equal(sondagemPermiteAbrir(null), false, "a sondagem não voltou a tempo");
  assert.equal(sondagemPermiteAbrir({ ...pronto, reachable: false }), false, "inacessível");
  assert.equal(sondagemPermiteAbrir({ ...pronto, backendInstalled: false }), false, "sem backend");
  assert.equal(sondagemPermiteAbrir({ ...pronto, backendSumiu: true }), false, "arquivos sumiram");
  assert.equal(sondagemPermiteAbrir({ ...pronto, backendPort: 8083 }), false, "porta diferente da do app");
});
