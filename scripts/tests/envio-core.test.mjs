// O botão Enviar da conversa e a volta do turno, a parte pura (src/renderer/lib/envio-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { faseAoTerminar, voltaDoTurno, criarVoltaDoTurno, ESPERA_DO_FIM_MS } = await import("../../dist/renderer/lib/envio-core.js");
const ler = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

test("faseAoTerminar: com a aba fechada no meio da resposta, a fase do botão Enviar não fica guardada", () => {
  assert.equal(faseAoTerminar(false, "streaming"), null, "senão a conversa reabre com o botão em Parar para sempre");
  assert.equal(faseAoTerminar(false, "sending"), null);
  assert.equal(faseAoTerminar(false, "done"), null);
  assert.equal(faseAoTerminar(false, undefined), null);
  assert.equal(faseAoTerminar(true, "streaming"), null, "aba aberta: a resposta acabou, o botão volta a Enviar");
  assert.equal(faseAoTerminar(true, "sending"), null);
  assert.equal(faseAoTerminar(true, "done"), "done", "aba aberta: o ✓ de 900 ms continua");
});

/* ---------- a volta do turno: o aviso do fim e a resposta do envio chegam do main por caminhos diferentes ---------- */

/** Um relógio de mentira: os prazos ficam guardados e o teste dispara o que quiser. */
function volta() {
  const soltos = [], prazos = [];
  const v = criarVoltaDoTurno({
    soltar: (conversa) => { soltos.push(conversa); },
    agendar: (f, ms) => { const p = { f, ms, vivo: true }; prazos.push(p); return p; },
    cancelar: (p) => { p.vivo = false; },
  });
  return { v, soltos, prazos, vencer: (p) => { if (p.vivo) { p.vivo = false; p.f(); } } };
}

test("voltaDoTurno: a conversa só é solta sabendo como o turno terminou", () => {
  for (const fim of ["ok", "cancelado", "recusado", "erro"]) assert.equal(voltaDoTurno(true, fim), "agora", fim);
  assert.equal(voltaDoTurno(true, null), "esperar", "a resposta do envio chegou antes do aviso do fim");
  assert.equal(voltaDoTurno(false, null), "agora", "aba fechada: não há o que esperar");
  assert.ok(ESPERA_DO_FIM_MS >= 500 && ESPERA_DO_FIM_MS <= 5000, "o prazo cobre a diferença de milissegundos sem prender a conversa");
});

test("a volta do turno: na ordem de sempre (aviso, depois a resposta do envio), solta na hora", () => {
  const { v, soltos, prazos } = volta();
  v.envioRespondeu("c1", true, "ok");
  assert.deepEqual(soltos, ["c1"]);
  assert.equal(prazos.length, 0, "nada fica agendado");
  v.fimTratado("c1");
  assert.deepEqual(soltos, ["c1"], "ninguém esperava: o aviso não solta de novo");
});

test("a volta do turno: com os dois trocados, espera o aviso e solta uma vez só, depois dele", () => {
  const { v, soltos, prazos, vencer } = volta();
  v.envioRespondeu("c1", true, null);
  assert.deepEqual(soltos, [], "sem saber como o turno terminou, a conversa segue ocupada (era aqui que a fila pausava à toa)");
  assert.equal(prazos.length, 1);
  assert.equal(prazos[0].ms, ESPERA_DO_FIM_MS);
  v.fimTratado("c1");
  assert.deepEqual(soltos, ["c1"]);
  assert.equal(prazos[0].vivo, false, "o prazo sai junto");
  vencer(prazos[0]);
  v.fimTratado("c1");
  assert.deepEqual(soltos, ["c1"], "uma vez por turno");
  // Cada conversa espera a sua: o aviso de uma não solta a outra.
  v.envioRespondeu("c2", true, null);
  v.envioRespondeu("c3", true, null);
  v.fimTratado("c3");
  assert.deepEqual(soltos, ["c1", "c3"]);
  v.fimTratado("c2");
  assert.deepEqual(soltos, ["c1", "c3", "c2"]);
});

test("a volta do turno: sem aviso nenhum, o prazo solta; e o turno que começa por fora tira a espera do anterior", () => {
  const { v, soltos, prazos, vencer } = volta();
  v.envioRespondeu("c1", true, null);
  vencer(prazos[0]);
  assert.deepEqual(soltos, ["c1"], "o main recusou antes de começar: a conversa não fica presa");
  v.fimTratado("c1");
  assert.deepEqual(soltos, ["c1"]);
  // Aba fechada no meio da resposta: solta na hora (quem recebe limpa a fase do botão).
  v.envioRespondeu("c2", false, null);
  assert.deepEqual(soltos, ["c1", "c2"]);
  // Mensagem do celular começa outro turno enquanto o anterior esperava o aviso: quem solta é o fim do novo.
  v.envioRespondeu("c3", true, null);
  v.esquecer("c3");
  assert.equal(prazos.at(-1).vivo, false);
  v.fimTratado("c3");
  assert.deepEqual(soltos, ["c1", "c2"]);
  // Dois envios seguidos na mesma conversa não deixam prazo solto.
  v.envioRespondeu("c4", true, null);
  v.envioRespondeu("c4", true, null);
  assert.equal(prazos.filter((p) => p.vivo).length, 1);
});

test("o envio da janela usa a volta do turno: solta na resposta do envio ou ao fim do aviso, nunca sem passar por ela", () => {
  const envio = ler("src/renderer/conversa/envio.ts");
  assert.match(envio, /\} finally \{\n(\s*\/\/[^\n]*\n)*\s*volta\.envioRespondeu\(tab, ctx\.tabs\.has\(tab\.id\), tab\.fimDoTurno\);\n\s*\}/, "a resposta do envio");
  assert.match(envio, /const volta = criarVoltaDoTurno<Tab>\(\{\n\s*soltar: \(tab\) => \{ turnoVoltou\(tab\); \},/);
  // Os dois avisos do fim soltam quem esperava, e só depois de tratar a resposta (a última linha de cada um).
  assert.match(envio, /window\.meuBot\.on\("chat:done", \(done: DoneEvent\) => \{[\s\S]*?\n    volta\.fimTratado\(tab\);\n  \}\);/, "chat:done");
  assert.match(envio, /window\.meuBot\.on\("chat:error", \(e: ErrorEvent\) => \{[\s\S]*?\n    volta\.fimTratado\(tab\);\n  \}\);/, "chat:error");
  assert.match(envio, /export function receberDaWeb\(tab: Tab, text: string\): void \{\n(\s*\/\/[^\n]*\n)*\s*volta\.esquecer\(tab\);/, "a mensagem do celular");
  // Fora da volta, só a mensagem do celular solta a aba (o main avisa o fim dela pelo mesmo caminho dos outros avisos).
  const chamadas = [...envio.matchAll(/turnoVoltou\(tab\)/g)].length;
  assert.equal(chamadas, 2, "turnoVoltou(tab): dentro da volta e no chat:da-web-fim");
  assert.match(envio, /window\.meuBot\.on\("chat:da-web-fim"[^\n]*else if \(tab\.busy\) turnoVoltou\(tab\); \}\);/);
});
