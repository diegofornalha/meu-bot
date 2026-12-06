import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const { decideUso, USO_LIMITE_SEG } = req("../../dist/main/app/uso-core.js");
const { OCIOSO_SEG, decideReinicioOcioso } = req("../../dist/main/atualizacao/updater-core.js");
const { SONDAS, resumoAcao } = req("../../dist/main/app/depuracao-core.js");

// A rota GET /uso do term.sock: é o que scripts/app-fechar.mjs pergunta antes de fechar um app para reinstalar.
const parado = { ociosoSeg: 3600, bloqueada: false, ocupado: false, terminais: 0, janelaEmFoco: false };

test("uso: Mac parado há mais de 10 min, sem conversa respondendo e sem terminal = pode fechar", () => {
  assert.equal(USO_LIMITE_SEG, 600); assert.equal(USO_LIMITE_SEG, OCIOSO_SEG, "o mesmo limite do reinício ocioso do atualizador");
  assert.deepEqual(decideUso(parado), { emUso: false, motivos: [], ociosoHaSeg: 3600, conversaOcupada: false, terminais: 0, janelaEmFoco: false });
  assert.equal(decideUso({ ...parado, ociosoSeg: 600 }).emUso, false, "600 s exatos já contam como parado");
  assert.equal(decideUso({ ...parado, janelaEmFoco: true }).emUso, false, "janela na frente com o Mac parado não é uso");
});

test("uso: cada motivo sozinho já segura o app, e vem escrito para a pessoa ler", () => {
  assert.deepEqual(decideUso({ ...parado, ocupado: true }).motivos, ["conversa respondendo"]);
  assert.deepEqual(decideUso({ ...parado, terminais: 2 }).motivos, ["2 terminais abertos"]);
  assert.deepEqual(decideUso({ ...parado, terminais: 1 }).motivos, ["1 terminal aberto"]);
  assert.deepEqual(decideUso({ ...parado, ociosoSeg: 40 }).motivos, ["você mexeu há 40 s"]);
  assert.deepEqual(decideUso({ ...parado, ociosoSeg: 40.9, janelaEmFoco: true }).motivos, ["você mexeu há 40 s, com o app na frente"]);
  assert.deepEqual(decideUso({ ...parado, ociosoSeg: 599 }).motivos, ["você mexeu há 9 min"]);
  const tudo = decideUso({ ociosoSeg: 5, bloqueada: false, ocupado: true, terminais: 3, janelaEmFoco: true });
  assert.deepEqual(tudo, { emUso: true, motivos: ["conversa respondendo", "3 terminais abertos", "você mexeu há 5 s, com o app na frente"], ociosoHaSeg: 5, conversaOcupada: true, terminais: 3, janelaEmFoco: true });
});

test("uso: sem saber há quanto tempo a pessoa mexeu, conta como em uso; tela bloqueada libera, mas conversa e terminal não", () => {
  const semRelogio = decideUso({ ...parado, ociosoSeg: null });
  assert.equal(semRelogio.emUso, true); assert.equal(semRelogio.ociosoHaSeg, null); assert.match(semRelogio.motivos[0], /não deu para saber/);
  assert.equal(decideUso({ ...parado, ociosoSeg: Number.NaN }).emUso, true);
  assert.equal(decideUso({ ...parado, ociosoSeg: 3, bloqueada: true }).emUso, false, "tela bloqueada agora mesmo: ninguém está usando");
  assert.equal(decideUso({ ...parado, ociosoSeg: null, bloqueada: true }).emUso, false);
  assert.deepEqual(decideUso({ ...parado, bloqueada: true, ocupado: true, terminais: 1 }).motivos, ["conversa respondendo", "1 terminal aberto"]);
});

test("uso: quando o atualizador reiniciaria sozinho, o app também não está em uso (as mesmas entradas)", () => {
  for (const ocupado of [false, true]) for (const terminais of [0, 2]) for (const [sistema, ociosoSeg, bloqueada] of [["idle", 900, false], ["locked", 2, true], ["active", 30, false]]) {
    const reinicia = decideReinicioOcioso({ ligado: true, pronta: true, sistema, ocupado, terminais });
    assert.equal(decideUso({ ociosoSeg, bloqueada, ocupado, terminais, janelaEmFoco: false }).emUso, !reinicia, `${sistema} ocupado=${ocupado} terminais=${terminais}`);
  }
});

test("uso: /uso é sonda (uma linha a cada 30 s na faixa de depuração) e o resumo diz o que o app respondeu", () => {
  assert.ok(SONDAS.has("/uso"));
  assert.equal(resumoAcao("terminal", "/uso", {}, { emUso: true, motivos: ["conversa respondendo", "você mexeu há 40 s"] }, null), "em uso: conversa respondendo; você mexeu há 40 s");
  assert.equal(resumoAcao("terminal", "/uso", {}, { emUso: false, motivos: [] }, null), "app parado (pode fechar)");
});
