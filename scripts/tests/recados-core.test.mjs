// Recados do meu-bot no app (src/main/conta/recados-core.ts): a resposta da conta-api, o que vira notificação e o que
// o admin lê. O botão só passa com link https, a segunda trava antes do shell.openExternal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const c = require("../../dist/main/conta/recados-core.js");

const A = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11", B = "1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22";

test("recados da resposta: formato, botão só https, repetido e lixo ficam de fora", () => {
  const lista = c.recadosDaResposta({ recados: [
    { id: A, texto: "  Oi, Raphael!\nSua máquina está sem o backend.  ", botao: { rotulo: "Falar no WhatsApp", url: "https://wa.me/5521923670743" } },
    { id: B, texto: "Sem botão seguro", botao: { rotulo: "Abrir", url: "file:///etc/passwd" } },
    { id: A, texto: "repetido" },
    { id: "nao-e-uuid", texto: "x" },
    { id: "2d2f8e3f-8f3f-4d9f-9e77-2f8c5f3e4f33", texto: "   " },
    "lixo",
  ] });
  assert.deepEqual(lista, [
    { id: A, texto: "Oi, Raphael!\nSua máquina está sem o backend.", botao: { rotulo: "Falar no WhatsApp", url: "https://wa.me/5521923670743" } },
    { id: B, texto: "Sem botão seguro", botao: null },
  ]);
  assert.deepEqual(c.recadosDaResposta(null), []);
  assert.deepEqual(c.recadosDaResposta({ recados: "x" }), []);
  assert.equal(c.linkSeguro("javascript:alert(1)"), false);
  assert.equal(c.linkSeguro("https://user:x@exemplo.com"), false);
});

test("só o recado novo vira notificação, e a lista de notificados guarda os mais novos", () => {
  const r = (id) => ({ id, texto: "t", botao: null });
  const primeira = c.novosRecados([r(A), r(B)], [A]);
  assert.deepEqual(primeira.novos.map((x) => x.id), [B]);
  assert.deepEqual(primeira.notificados, [B, A]);
  assert.deepEqual(c.novosRecados([r(A)], primeira.notificados).novos, [], "dispensado em outro computador não toca de novo aqui");
  assert.deepEqual(c.lerNotificados([A, "lixo", 3]), [A]);
  assert.deepEqual(c.lerNotificados({}), []);
  assert.equal(c.corpoDaNotificacao("\nPrimeira linha\nsegunda"), "Primeira linha");
  assert.equal(c.corpoDaNotificacao("x".repeat(300)).length, 180);
});

test("admin: lista, prévia e envio viram o resultado da tela, com o erro da API quando falha", () => {
  const lido = c.parseRecadosDoAdmin(200, {
    segmentos: [{ nome: "free", rotulo: "Plano Free" }],
    recados: [{ id: A, texto: "oi", botao: { rotulo: "Ir", url: "http://inseguro" }, alvo: { tipo: "conta", conta: B, email: "rapha@exemplo.com" }, criadoPor: "adm@exemplo.com", criadoEm: "2026-12-20T12:00:00.000Z", expiraEm: "2027-01-03T12:00:00.000Z", canceladoEm: null, contas: 1, entregues: 1, dispensados: 0, clicados: 1 }],
  });
  assert.equal(lido.estado, "ok");
  assert.deepEqual(lido.segmentos, [{ nome: "free", rotulo: "Plano Free" }]);
  assert.equal(lido.recados[0].botao, null, "link sem https não vira botão nem na lista");
  assert.deepEqual(lido.recados[0].alvo, { tipo: "conta", conta: B, email: "rapha@exemplo.com" });
  assert.deepEqual(c.parseRecadosDoAdmin(403, { erro: "só admin" }), { estado: "sem-resposta", motivo: "só admin" });
  assert.deepEqual(c.parsePreviaDoSegmento(200, { rotulo: "Plano Free", recebem: 3, noSegmento: 5, recusaram: 1, travadas: 1 }), { estado: "ok", rotulo: "Plano Free", recebem: 3, noSegmento: 5, recusaram: 1, travadas: 1 });
  assert.deepEqual(c.parseEnvioDoRecado(200, { ok: true, contas: 2 }), { ok: true, contas: 2 });
  assert.deepEqual(c.parseEnvioDoRecado(409, { erro: "nenhuma conta recebe este recado agora (veja a prévia)" }), { ok: false, erro: "nenhuma conta recebe este recado agora (veja a prévia)" });
  assert.deepEqual(c.parseEnvioDoRecado(0, null), { ok: false, erro: "sem resposta da API da conta" });
});
