import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

// Teste grátis do meu-bot (decisão do dono, 19 dez 2026): nos 3 dias a pessoa testa com todos os recursos, inclusive
// os adicionais que o Pro não traz (Anexos, Fila de mensagens); acabou o teste, volta ao Free.
const { testeOk, proOk } = require("../../dist/main/licenca/licenca.js");
const fila = require("../../dist/main/conversa/fila-core.js");
const janelaFila = await import("../../dist/renderer/lib/fila-core.js");
const janelaAnexos = await import("../../dist/renderer/lib/anexos-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const HOJE = Date.parse("2026-12-19T12:00:00Z");
const FIM_TESTE = "2026-12-21T12:00:00Z", ONTEM = "2026-12-18T12:00:00Z";
const lic = (o) => ({ plan: "pro", status: "trialing", interval: null, expiresAt: FIM_TESTE, trialEnd: FIM_TESTE, produtos: [], deviceLimit: 2, ...o });

test("testeOk: só o Pro em teste, dentro do prazo", () => {
  assert.equal(testeOk(lic({}), HOJE), true, "conta nova (expiresAt = trialEnd, db.ts)");
  assert.equal(testeOk(lic({ expiresAt: null }), HOJE), true, "teste sem expiresAt vale pelo trialEnd");
  assert.equal(testeOk(lic({ expiresAt: null, trialEnd: ONTEM }), HOJE), false, "trialEnd passado: acabou");
  assert.equal(testeOk(lic({ expiresAt: ONTEM, trialEnd: ONTEM }), HOJE), false, "depois do 3º dia");
  assert.equal(testeOk(lic({ status: "active" }), HOJE), false, "o Pro assinado não é teste");
  assert.equal(testeOk(lic({ plan: "free", status: "free", expiresAt: null, trialEnd: null }), HOJE), false, "Free");
  assert.equal(testeOk(lic({ status: "expired" }), HOJE), false);
  // O teste continua valendo como Pro para os módulos que o Pro traz (Navegador, Google, Computador, CRM, Status line, Acervo).
  assert.equal(proOk(lic({}), HOJE), true);
  assert.equal(proOk(lic({ expiresAt: ONTEM, trialEnd: ONTEM }), HOJE), false);
});

test("Fila de mensagens: no teste, liberada e ligada sem escolha; fora dele, como antes", () => {
  assert.deepEqual(fila.acessoAFila("ausente", false, null, true), { liberado: true, ligado: true, incluido: false, peloTeste: true });
  assert.deepEqual(fila.acessoAFila("ausente", false, false, true), { liberado: true, ligado: false, incluido: false, peloTeste: true }, "desligar à mão vale");
  assert.deepEqual(fila.acessoAFila("ausente", false, true), { liberado: false, ligado: false, incluido: false }, "teste acabou: sai");
  assert.deepEqual(fila.acessoAFila("ok", false, null, true), { liberado: true, ligado: false, incluido: false }, "comprou no teste: vale o adicional");
  assert.deepEqual(fila.acessoAFila("ausente", true, null, true), { liberado: true, ligado: true, incluido: true }, "super admin como antes");
});

const estado = (o = {}) => ({ liberado: true, ligado: true, incluido: false, logado: true, aVenda: null, ...o });

test("cartões de Módulos dizem que veio do teste", () => {
  assert.match(janelaFila.cartaoFila(estado({ peloTeste: true })).linha, /^Incluída no seu teste grátis\./);
  assert.match(janelaAnexos.cartaoAnexos(estado({ peloTeste: true })).linha, /^Incluído no seu teste grátis\./);
  assert.match(janelaAnexos.cartaoAnexos(estado({})).linha, /^Assinado na sua conta\./);
});

test("Anexos na conversa: teste, add-on, super admin, teste vencido e Free", () => {
  const { acessoAosAnexos } = require("../../dist/main/conversa/anexos-core.js");
  // Teste em vigor, sem o add-on: liberado e ligado sem escolha; desligar à mão vale.
  assert.deepEqual(acessoAosAnexos("ausente", false, null, true), { liberado: true, ligado: true, incluido: false, peloTeste: true });
  assert.deepEqual(acessoAosAnexos("ausente", false, false, true), { liberado: true, ligado: false, incluido: false, peloTeste: true });
  assert.deepEqual(acessoAosAnexos("unknown", false, null, true), { liberado: true, ligado: true, incluido: false, peloTeste: true }, "add-on fora do catálogo do ambiente");
  // Add-on em dia: ligado só com a escolha (no teste também: vale o que foi comprado).
  assert.deepEqual(acessoAosAnexos("ok", false, null, false), { liberado: true, ligado: false, incluido: false });
  assert.deepEqual(acessoAosAnexos("ok", false, true, false), { liberado: true, ligado: true, incluido: false });
  assert.deepEqual(acessoAosAnexos("ok", false, null, true), { liberado: true, ligado: false, incluido: false });
  // Super admin: incluído e ligado sem escolha; desligar à mão vale.
  assert.deepEqual(acessoAosAnexos("ok", true, null, false), { liberado: true, ligado: true, incluido: true });
  assert.deepEqual(acessoAosAnexos("ok", true, false, false), { liberado: true, ligado: false, incluido: true });
  // Teste vencido (testeOk falso) e Free, com ou sem a escolha antiga gravada: a oferta.
  for (const escolha of [null, true, false]) {
    assert.deepEqual(acessoAosAnexos("ausente", false, escolha, false), { liberado: false, ligado: false, incluido: false });
    assert.deepEqual(acessoAosAnexos("expirada", false, escolha, false), { liberado: false, ligado: false, incluido: false });
  }
  // A ponta: o teste vencido não passa no testeOk que alimenta `teste`.
  assert.equal(testeOk(lic({ expiresAt: ONTEM, trialEnd: ONTEM }), HOJE), false);
});

test("selo PRO do topo: só com o Pro em vigor (o teste vencido continua plan pro + trialing)", async () => {
  const { proEmVigor } = await import("../../dist/renderer/lib/pro.js");
  assert.equal(proEmVigor(lic({}), HOJE), true, "teste em vigor: aceso");
  assert.equal(proEmVigor(lic({ expiresAt: ONTEM, trialEnd: ONTEM }), HOJE), false, "teste vencido: apagado");
  assert.equal(proEmVigor(lic({ expiresAt: null, trialEnd: ONTEM }), HOJE), false, "teste vencido só pelo trialEnd: apagado");
  assert.equal(proEmVigor(lic({ status: "active", expiresAt: "2027-01-19T00:00:00Z", trialEnd: ONTEM }), HOJE), true, "Pro ativo (trialEnd antigo não conta): aceso");
  assert.equal(proEmVigor(lic({ status: "active", expiresAt: null }), HOJE), true, "Pro sem prazo (super admin): aceso");
  assert.equal(proEmVigor(lic({ status: "active", expiresAt: ONTEM }), HOJE), false, "Pro vencido: apagado");
  assert.equal(proEmVigor(lic({ plan: "free", status: "free", expiresAt: null, trialEnd: null }), HOJE), false, "Free");
  assert.equal(proEmVigor(null, HOJE), false);
  assert.equal(proEmVigor(undefined, HOJE), false);
  // Quem pinta o selo usa a regra do prazo, não só o plano.
  assert.match(ler("src/renderer/licenca/licenca.ts"), /setPlanBadge\(proEmVigor\(license\?\.license\)\)/);
  assert.match(ler("src/renderer/renderer.ts"), /onPlan: \(l\) => setPlanBadge\(proEmVigor\(l\)\)/);
});
