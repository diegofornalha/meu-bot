import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

// Teste grátis do meu-bot (decisão do dono, 19 dez 2026): nos 3 dias a pessoa testa com todos os recursos, inclusive
// os adicionais que o Pro não traz (Anexos, Fila de mensagens); acabou o teste, volta ao Free.
const { testeOk, proOk } = require("../../dist/main/licenca/licenca.js");
// A Fila de mensagens e os Anexos na conversa têm repositório próprio (o módulo e o código da janela): quem dá o direito é o portão dos adicionais do app.
const { direitoAoAdicional } = require("../../dist/main/licenca/adicional-core.js");
const { regraDoAdicional } = require("../../dist/shared/adicionais.js");
const { vistaDoAdicional } = await import("../../dist/renderer/recursos/adicional-core.js");
const FILA = regraDoAdicional("meu-bot-fila"), ANEXOS = regraDoAdicional("meu-bot-anexos");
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

test("Fila de mensagens: no teste, o direito vem junto (falta só instalar o módulo na máquina); fora dele, como antes", () => {
  assert.equal(FILA.teste, true, "a regra da Fila diz que o teste a inclui");
  assert.deepEqual(direitoAoAdicional(FILA, "ausente", false, true), { liberado: true, incluido: false, peloTeste: true });
  assert.deepEqual(direitoAoAdicional(FILA, "ausente", false, false), { liberado: false, incluido: false }, "teste acabou: sai");
  assert.deepEqual(direitoAoAdicional(FILA, "ok", false, true), { liberado: true, incluido: false }, "comprou no teste: vale o adicional");
  assert.deepEqual(direitoAoAdicional(FILA, "ausente", true, true), { liberado: true, incluido: true }, "super admin como antes");
});

const estado = (o = {}) => ({ liberado: true, ligado: true, incluido: false, logado: true, aVenda: null, ...o });

test("cartões de Módulos dizem que veio do teste", () => {
  // O cartão da Fila, com o módulo ainda fora da máquina e com ele ligado: a origem é o teste nos dois.
  const daFila = { genero: "a", falta: "Instale.", ligado: "Ligada.", desligado: "Desligada.", venda: "Assine." };
  assert.equal(vistaDoAdicional(estado({ peloTeste: true }), "fora", daFila, FILA.slug).linha, "Incluída no seu teste grátis. Instale.");
  assert.equal(vistaDoAdicional(estado({ peloTeste: true }), { id: FILA.modulo, estado: { ligado: true }, desatualizado: false, teste: null, testar: null, versao: "0.1.0" }, daFila, FILA.slug).linha, "Incluída no seu teste grátis. Ligada.");
  // O dos Anexos é o mesmo cartão, no masculino.
  const dosAnexos = { genero: "o", falta: "Instale.", ligado: "Ligado.", desligado: "Desligado.", venda: "Assine." };
  assert.equal(vistaDoAdicional(estado({ peloTeste: true }), "fora", dosAnexos, ANEXOS.slug).linha, "Incluído no seu teste grátis. Instale.");
  assert.equal(vistaDoAdicional(estado({}), "fora", dosAnexos, ANEXOS.slug).linha, "Assinado na sua conta. Instale.");
});

test("Anexos na conversa: no teste, o direito vem junto (falta só instalar o módulo na máquina); fora dele, como antes", () => {
  assert.equal(ANEXOS.teste, true, "a regra dos Anexos diz que o teste os inclui");
  // Teste em vigor, sem o add-on (ou com ele fora do catálogo do ambiente): liberado, e a origem é o teste.
  assert.deepEqual(direitoAoAdicional(ANEXOS, "ausente", false, true), { liberado: true, incluido: false, peloTeste: true });
  assert.deepEqual(direitoAoAdicional(ANEXOS, "unknown", false, true), { liberado: true, incluido: false, peloTeste: true }, "add-on fora do catálogo do ambiente");
  // Add-on em dia: vale o que foi comprado, no teste também.
  assert.deepEqual(direitoAoAdicional(ANEXOS, "ok", false, false), { liberado: true, incluido: false });
  assert.deepEqual(direitoAoAdicional(ANEXOS, "ok", false, true), { liberado: true, incluido: false });
  // Super admin: incluído, com ou sem o add-on na licença.
  assert.deepEqual(direitoAoAdicional(ANEXOS, "ok", true, false), { liberado: true, incluido: true });
  assert.deepEqual(direitoAoAdicional(ANEXOS, "ausente", true, false), { liberado: true, incluido: true });
  // Teste vencido (testeOk falso) e Free: a oferta.
  assert.deepEqual(direitoAoAdicional(ANEXOS, "ausente", false, false), { liberado: false, incluido: false });
  assert.deepEqual(direitoAoAdicional(ANEXOS, "expirada", false, false), { liberado: false, incluido: false });
  // A ponta: o teste vencido não passa no testeOk que alimenta `teste`.
  assert.equal(testeOk(lic({ expiresAt: ONTEM, trialEnd: ONTEM }), HOJE), false);
  // Ligar e desligar deixou de ser uma escolha gravada no app: quem liga é o módulo, em cada máquina.
  assert.equal(require("../../dist/main/conversa/anexos-core.js").acessoAosAnexos, undefined);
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
