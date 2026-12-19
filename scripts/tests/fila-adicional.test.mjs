import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

// Fila de mensagens como adicional pago (add-on meu-bot-fila): quem tem a fila, a caixa e o cartão da página Módulos.
const core = require("../../dist/main/conversa/fila-core.js");
const { acessoAddonNaLicenca } = require("../../dist/main/licenca/licenca.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const janela = await import("../../dist/renderer/lib/fila-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const HOJE = Date.parse("2026-12-19T12:00:00Z");
const licenca = (produtos, expiresAt = null, status = "active") => ({ license: { plan: "pro", status, interval: "month", expiresAt, trialEnd: null, produtos, deviceLimit: 2 }, devices: [] });
const addon = (view) => acessoAddonNaLicenca(view, core.ADDON_FILA, HOJE);

test("o add-on existe no app e na cópia do backend, sem módulos e com licença", () => {
  const a = ADDONS.find((x) => x.nome === "meu-bot-fila");
  assert.ok(a);
  assert.equal(a.rotulo, "Fila de mensagens");
  assert.equal(a.modulos, false);
  assert.equal(a.semLicenca, false);
  assert.equal(core.ADDON_FILA, "meu-bot-fila");
  assert.match(ler("backend-colima/licenca.js"), /'meu-bot-fila'/);
});

test("com o adicional em dia: liberada, e ligada só depois de a pessoa ligar", () => {
  const ok = addon(licenca(["meu-bot-fila"], "2027-01-19T00:00:00Z"));
  assert.equal(ok, "ok");
  assert.deepEqual(core.acessoAFila(ok, false, null), { liberado: true, ligado: false, incluido: false }, "quem compra liga");
  assert.deepEqual(core.acessoAFila(ok, false, true), { liberado: true, ligado: true, incluido: false });
  assert.deepEqual(core.acessoAFila(ok, false, false), { liberado: true, ligado: false, incluido: false });
});

test("sem o adicional: nem liberada nem ligada, mesmo com a escolha antiga gravada", () => {
  const sem = addon(licenca(["meu-bot-anexos"], "2027-01-19T00:00:00Z"));
  assert.equal(sem, "ausente");
  for (const escolha of [null, true, false]) assert.deepEqual(core.acessoAFila(sem, false, escolha), { liberado: false, ligado: false, incluido: false });
  assert.deepEqual(core.acessoAFila(addon(null), false, true), { liberado: false, ligado: false, incluido: false }, "sem licença lida também não");
});

test("licença vencida: a fila sai, mesmo com o add-on na lista", () => {
  const venc = addon(licenca(["meu-bot-fila"], "2026-12-01T00:00:00Z"));
  assert.equal(venc, "expirada");
  assert.deepEqual(core.acessoAFila(venc, false, true), { liberado: false, ligado: false, incluido: false });
});

test("super admin: incluída e ligada por padrão, sem o add-on na licença (catálogo vazio não tira)", () => {
  assert.deepEqual(core.acessoAFila(addon(licenca([])), true, null), { liberado: true, ligado: true, incluido: true });
  assert.deepEqual(core.acessoAFila("unknown", true, null), { liberado: true, ligado: true, incluido: true });
  assert.deepEqual(core.acessoAFila("ok", true, false), { liberado: true, ligado: false, incluido: true }, "desligar à mão vale para ele também");
});

const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, logado: true, aVenda: { rotulo: "Fila de mensagens", centavos: 9700, slug: "fila" }, ...o });

test("a caixa durante a resposta: fila só liberada e ligada; sem o estado, como antes da fila", () => {
  assert.equal(janela.filaAtiva(null), false);
  assert.equal(janela.filaAtiva(estado()), false);
  assert.equal(janela.filaAtiva(estado({ liberado: true })), false);
  assert.equal(janela.filaAtiva(estado({ liberado: true, ligado: true })), true);
});

test("o cartão da página Módulos: Assinar, Ligar, Desligar e o super admin", () => {
  const oferta = janela.cartaoFila(estado());
  assert.equal(oferta.selo.texto, "R$ 97/mês");
  assert.deepEqual(oferta.acoes.map((a) => a.acao), ["assinar", "conferir"]);
  assert.match(oferta.caminho, /fila/);
  assert.deepEqual(janela.cartaoFila(estado({ logado: false })).acoes.map((a) => a.acao), ["marketplace"]);
  assert.deepEqual(janela.cartaoFila(estado({ aVenda: null })).acoes.map((a) => a.acao), ["marketplace", "conferir"]);
  const desligada = janela.cartaoFila(estado({ liberado: true, aVenda: null }));
  assert.deepEqual([desligada.selo.texto, desligada.acoes.map((a) => a.acao)], ["Desligado", ["ligar"]]);
  const sup = janela.cartaoFila(estado({ liberado: true, ligado: true, incluido: true, aVenda: null }));
  assert.deepEqual([sup.selo.texto, sup.acoes.map((a) => a.acao)], ["Ligado", ["desligar"]]);
  assert.match(sup.linha, /super admin/);
  assert.match(janela.DESCRICAO_FILA, /entram na fila e seguem sozinhas, uma de cada vez/);
});

test("a janela: sem a fila, a caixa trava durante a resposta e o Enter não enfileira; o cartão está em Adicionais", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /inputEl\.disabled = tab === null \|\| \(busy && !fila\);/);
  assert.match(r, /fila: !caps\.chat \? null : \{ estado: estadoDaFila/);
  assert.match(ler("src/renderer/conversa/envio.ts"), /if \(anexos\.length > 0 \|\| !comFila\(\)\) return;/);
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /deps\.fila === null \? null : novoAdicional\("Fila de mensagens"/);
});
