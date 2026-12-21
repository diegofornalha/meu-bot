import { test } from "node:test";
import assert from "node:assert/strict";
const { TEXTO_RETOMADA, MARGEM_MS, SEM_HORA_MS, HORIZONTE_MS, VALIDADE_MS, MAX_SEGUIDAS, NOVAS_TENTATIVAS_MS, lerErroDoTurno, planoDeRetomada, passoDaRetomada, novaTentativa, horaDaRetomada, avisoDaRetomada, avisoDaNovaTentativa, retomarEmGuardado } = await import("../../dist/shared/retomada.js");

const AGORA = new Date(2026, 11, 21, 3, 39, 0).getTime(); // 21 dez, 03:39, hora local
const H = 3_600_000;

test("lerErroDoTurno: só o combinado com o backend passa; resets inválido sai, o código fica", () => {
  assert.deepEqual(lerErroDoTurno({ code: "conta_limite", resets: 1798000000 }), { code: "conta_limite", resets: 1798000000 });
  assert.deepEqual(lerErroDoTurno({ code: "timeout" }), { code: "timeout" });
  assert.deepEqual(lerErroDoTurno({ code: "conta_limite", resets: "amanhã" }), { code: "conta_limite" });
  assert.deepEqual(lerErroDoTurno({ code: "conta_limite", resets: -1 }), { code: "conta_limite" });
  for (const v of [undefined, null, "conta_limite", 7, {}, { code: "" }, { code: 3 }, { resets: 1798000000 }]) assert.equal(lerErroDoTurno(v), undefined);
});

test("planoDeRetomada: na hora do reset mais a folga; sem hora, daqui a meia hora", () => {
  const resets = Math.floor((AGORA + 4 * H + 41 * 60_000) / 1000); // 08:20
  assert.equal(planoDeRetomada({ agora: AGORA, resets, seguidas: 1 }), resets * 1000 + MARGEM_MS);
  assert.equal(planoDeRetomada({ agora: AGORA, resets: null, seguidas: 1 }), AGORA + SEM_HORA_MS);
  assert.equal(planoDeRetomada({ agora: AGORA, resets: Number.NaN, seguidas: 1 }), AGORA + SEM_HORA_MS);
});

test("planoDeRetomada: reset que já passou tenta logo; o limite semanal (dias) ainda retoma; longe demais não marca", () => {
  const passou = Math.floor((AGORA - 10 * 60_000) / 1000);
  assert.equal(planoDeRetomada({ agora: AGORA, resets: passou, seguidas: 1 }), AGORA + MARGEM_MS);
  const semanal = Math.floor((AGORA + 4 * 24 * H) / 1000);
  assert.equal(planoDeRetomada({ agora: AGORA, resets: semanal, seguidas: 1 }), semanal * 1000 + MARGEM_MS);
  const longe = Math.floor((AGORA + HORIZONTE_MS + H) / 1000);
  assert.equal(planoDeRetomada({ agora: AGORA, resets: longe, seguidas: 1 }), null);
});

test("planoDeRetomada: depois de muitas respostas seguidas paradas no limite, para de insistir", () => {
  const resets = Math.floor((AGORA + H) / 1000);
  assert.notEqual(planoDeRetomada({ agora: AGORA, resets, seguidas: MAX_SEGUIDAS }), null);
  assert.equal(planoDeRetomada({ agora: AGORA, resets, seguidas: MAX_SEGUIDAS + 1 }), null);
  assert.equal(planoDeRetomada({ agora: AGORA, resets: null, seguidas: MAX_SEGUIDAS + 1 }), null);
});

test("passoDaRetomada: espera a hora, espera o agente desocupar, envia, e vence se a hora passou há muito", () => {
  const em = AGORA + H;
  assert.equal(passoDaRetomada({ agora: em - 1, em, ocupada: false }), "esperar");
  assert.equal(passoDaRetomada({ agora: em, em, ocupada: false }), "enviar");
  assert.equal(passoDaRetomada({ agora: em + 5 * 60_000, em, ocupada: true }), "esperar");
  // O computador dormiu e acordou depois: ainda vale dentro da validade, não depois dela.
  assert.equal(passoDaRetomada({ agora: em + VALIDADE_MS, em, ocupada: false }), "enviar");
  assert.equal(passoDaRetomada({ agora: em + VALIDADE_MS + 1, em, ocupada: false }), "vencida");
  assert.equal(passoDaRetomada({ agora: em + VALIDADE_MS + 1, em, ocupada: true }), "vencida");
});

test("novaTentativa: algumas esperas crescentes e depois desiste", () => {
  NOVAS_TENTATIVAS_MS.forEach((ms, i) => assert.equal(novaTentativa({ agora: AGORA, feitas: i }), AGORA + ms));
  assert.equal(novaTentativa({ agora: AGORA, feitas: NOVAS_TENTATIVAS_MS.length }), null);
  assert.ok(NOVAS_TENTATIVAS_MS.every((ms, i) => i === 0 || ms > NOVAS_TENTATIVAS_MS[i - 1]));
});

test("os avisos dizem a hora local; em outro dia, a data também", () => {
  const hoje = new Date(2026, 11, 21, 8, 21, 0).getTime();
  const outroDia = new Date(2026, 11, 25, 18, 1, 0).getTime();
  assert.equal(horaDaRetomada(hoje, AGORA), "às 08:21");
  assert.equal(horaDaRetomada(outroDia, AGORA), "em 25/12 às 18:01");
  assert.equal(avisoDaRetomada(hoje, AGORA), "As contas do Claude desta máquina chegaram no limite de uso. Retomo sozinho às 08:21, de onde parei.");
  assert.equal(avisoDaNovaTentativa(hoje, AGORA), "Ainda não deu para retomar. Tento de novo às 08:21.");
  assert.match(avisoDaNovaTentativa(null, AGORA), /Não consegui retomar sozinho.*mande "continue"/);
  assert.equal(TEXTO_RETOMADA, "Continue de onde parou.");
});

test("retomarEmGuardado: do disco só passa um instante válido", () => {
  assert.equal(retomarEmGuardado(AGORA), AGORA);
  for (const v of [undefined, null, "1798000000000", 0, -5, Number.NaN, Number.POSITIVE_INFINITY, {}]) assert.equal(retomarEmGuardado(v), undefined);
});
