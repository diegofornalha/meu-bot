// Uma instalação por máquina de cada vez: a segunda chamada entra na primeira em vez de rodar junto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { umaPorVez } = createRequire(import.meta.url)("../../dist/main/maquina/uma-por-vez.js");

const adiado = () => { let solta; const p = new Promise((r) => { solta = r; }); return { p, solta }; };

test("a segunda chamada da mesma chave não roda: recebe o resultado e as linhas da primeira", async () => {
  const uma = umaPorVez("já em andamento", "espere");
  const d = adiado(); let rodadas = 0; let dizer;
  const a = [], b = [];
  const p1 = uma("box", "1", (l) => a.push(l), async (say) => { rodadas++; dizer = say; say("um"); await d.p; say("tres"); return "ok"; });
  await Promise.resolve();
  const p2 = uma("box", "1", (l) => b.push(l), async () => { rodadas++; return "outra"; });
  dizer("dois"); d.solta();
  assert.deepEqual(await Promise.all([p1, p2]), ["ok", "ok"]);
  assert.equal(rodadas, 1);
  assert.deepEqual(a, ["um", "dois", "tres"]);
  assert.deepEqual(b, ["já em andamento", "dois", "tres"]);
});

test("chaves diferentes rodam juntas, e a mesma chave roda de novo depois de terminar (ou falhar)", async () => {
  const uma = umaPorVez("x", "espere");
  let rodadas = 0;
  await Promise.all([uma("a", "1", undefined, async () => { rodadas++; }), uma("b", "1", undefined, async () => { rodadas++; })]);
  assert.equal(rodadas, 2);
  await assert.rejects(uma("a", "1", undefined, async () => { throw new Error("caiu"); }), /caiu/);
  assert.equal(await uma("a", "1", undefined, async () => "de novo"), "de novo");
});

test("ouvinte que quebra não derruba a instalação nem cala os outros", async () => {
  const uma = umaPorVez("x", "espere"); const d = adiado(); const b = [];
  const p1 = uma("box", "1", () => { throw new Error("janela fechada"); }, async (say) => { await d.p; say("fim"); return 1; });
  void uma("box", "1", (l) => b.push(l), async () => 2);
  d.solta();
  assert.equal(await p1, 1);
  assert.deepEqual(b, ["x", "fim"]);
});

test("ouvinte de quem entra depois também pode quebrar no aviso sem perder o resultado", async () => {
  const uma = umaPorVez("x", "espere"); const d = adiado();
  const p1 = uma("box", "1", undefined, async () => { await d.p; return "ok"; });
  const p2 = uma("box", "1", () => { throw new Error("janela fechada"); }, async () => "outra");
  d.solta();
  assert.deepEqual(await Promise.all([p1, p2]), ["ok", "ok"]);
});

test("outra variante (outra porta) não entra na que está rodando: espera e roda depois, nunca junto", async () => {
  const uma = umaPorVez("x", "espere"); const d = adiado(); const ordem = []; const b = [];
  const p1 = uma("box", "8080", undefined, async () => { ordem.push("a começa"); await d.p; ordem.push("a termina"); return "8080"; });
  const p2 = uma("box", "8081", (l) => b.push(l), async (say) => { ordem.push("b começa"); say("rodando"); return "8081"; });
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(ordem, ["a começa"]);
  d.solta();
  assert.deepEqual(await Promise.all([p1, p2]), ["8080", "8081"]);
  assert.deepEqual(ordem, ["a começa", "a termina", "b começa"]);
  assert.deepEqual(b, ["espere", "rodando"]);
  // A primeira falhar não impede a segunda de rodar.
  const p3 = uma("box", "1", undefined, async () => { throw new Error("caiu"); });
  const p4 = uma("box", "2", undefined, async () => "depois");
  await assert.rejects(p3, /caiu/);
  assert.equal(await p4, "depois");
});
