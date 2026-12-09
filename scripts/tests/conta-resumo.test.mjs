// Menu da conta: o selo e a linha de prazo a partir da licença da conta (trial com dias, Pro, Free, vencidos).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { resumoPlano } = createRequire(import.meta.url)("../../dist/renderer/lib/conta-resumo.js");
const AGORA = Date.parse("2026-11-07T12:00:00Z");
const lic = (x) => ({ licenca: { plan: "free", status: "free", interval: null, memberSince: "2026-11-01T00:00:00.000Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], pagamento: null, updatedAt: "2026-11-01T00:00:00.000Z", updatedBy: "system", ...x } });

test("resumoPlano: trial conta os dias; no último dia e vencido avisa", () => {
  assert.deepEqual(resumoPlano(lic({ plan: "pro", status: "trialing", trialEnd: "2026-11-21T12:00:00Z", expiresAt: "2026-11-21T12:00:00Z" }), AGORA), { selo: "trial", rotulo: "Trial", prazo: "14 dias de teste restantes", vencido: false });
  assert.equal(resumoPlano(lic({ plan: "pro", status: "trialing", trialEnd: "2026-11-08T11:00:00Z" }), AGORA).prazo, "1 dia de teste restante");
  assert.equal(resumoPlano(lic({ plan: "pro", status: "trialing", trialEnd: "2026-11-07T12:00:00Z" }), AGORA).prazo, "Último dia de teste");
  const v = resumoPlano(lic({ plan: "pro", status: "trialing", trialEnd: "2026-11-04T12:00:00Z" }), AGORA);
  assert.equal(v.vencido, true); assert.equal(v.selo, "free"); assert.match(v.prazo, /venceu há 3 dias/);
});
test("resumoPlano: Pro ativo com ou sem prazo; Pro vencido; expirado; free", () => {
  assert.deepEqual(resumoPlano(lic({ plan: "pro", status: "active" }), AGORA), { selo: "pro", rotulo: "Pro", prazo: null, vencido: false });
  assert.match(resumoPlano(lic({ plan: "pro", status: "active", expiresAt: "2027-01-31T00:00:00Z" }), AGORA).prazo, /^Pro até /);
  assert.equal(resumoPlano(lic({ plan: "pro", status: "active", expiresAt: "2026-11-01T00:00:00Z" }), AGORA).vencido, true);
  assert.deepEqual(resumoPlano(lic({ plan: "pro", status: "expired" }), AGORA), { selo: "free", rotulo: "Free", prazo: "Plano expirado", vencido: true });
  assert.deepEqual(resumoPlano(lic({}), AGORA), { selo: "free", rotulo: "Free", prazo: null, vencido: false });
});
test("resumoPlano: super admin (semPrazo) é Pro com \"∞ sem prazo\" e nunca vence", () => {
  const esperado = { selo: "pro", rotulo: "Pro", prazo: "∞ sem prazo", vencido: false };
  assert.deepEqual(resumoPlano(lic({ plan: "pro", status: "active", semPrazo: true }), AGORA), esperado);
  assert.deepEqual(resumoPlano(lic({ plan: "pro", status: "active", expiresAt: "2026-11-01T00:00:00Z", semPrazo: true }), AGORA), esperado, "nem uma data vencida muda");
  assert.equal(resumoPlano(lic({ plan: "pro", status: "expired", semPrazo: false }), AGORA).vencido, true, "só o true vale");
});
test("resumoPlano: só o compartilhado mostra CCC e o prazo dele, não o Pro nem o teste", () => {
  const ccc = (l, ate = { "meu-bot-compartilhado": "2027-01-10T12:00:00Z" }) => ({ ...lic({ produtos: ["meu-bot-compartilhado"], ...l }), addonsAte: ate });
  const ate = `CCC até ${new Date("2027-01-10T12:00:00Z").toLocaleDateString("pt-BR")}`;
  assert.deepEqual(resumoPlano(ccc({}), AGORA), { selo: "addon", rotulo: "CCC", prazo: ate, vencido: false });
  assert.equal(resumoPlano(ccc({ plan: "pro", status: "trialing", trialEnd: "2026-11-21T12:00:00Z" }), AGORA).prazo, ate, "em teste: vale o que a pessoa tem");
  assert.equal(resumoPlano(ccc({ plan: "pro", status: "trialing", trialEnd: "2026-11-04T12:00:00Z" }), AGORA).vencido, false, "teste vencido não vira aviso");
  assert.equal(resumoPlano(ccc({ plan: "pro", status: "active", expiresAt: "2026-11-01T00:00:00Z" }), AGORA).prazo, ate, "Pro vencido");
  assert.deepEqual(resumoPlano(lic({ produtos: ["meu-bot-compartilhado"] }), AGORA), { selo: "addon", rotulo: "CCC", prazo: null, vencido: false }, "API antiga, sem o prazo: só o selo");
  assert.equal(resumoPlano(ccc({}, { "meu-bot-compartilhado": "2026-11-01T00:00:00Z" }), AGORA).prazo, null, "prazo passado não é mostrado");
});
test("resumoPlano: com o Pro valendo, o Pro continua na frente; outro add-on não muda nada", () => {
  const c = { ...lic({ plan: "pro", status: "active", expiresAt: "2027-01-31T00:00:00Z", produtos: ["meu-bot-compartilhado"] }), addonsAte: { "meu-bot-compartilhado": "2027-01-10T12:00:00Z" } };
  assert.match(resumoPlano(c, AGORA).prazo, /^Pro até /);
  assert.equal(resumoPlano({ ...lic({ plan: "pro", status: "active", semPrazo: true, produtos: ["meu-bot-compartilhado"] }) }, AGORA).prazo, "∞ sem prazo");
  assert.deepEqual(resumoPlano({ ...lic({ produtos: ["meu-bot-finance"] }), addonsAte: { "meu-bot-finance": "2027-01-10T12:00:00Z" } }, AGORA), { selo: "free", rotulo: "Free", prazo: null, vencido: false });
});
