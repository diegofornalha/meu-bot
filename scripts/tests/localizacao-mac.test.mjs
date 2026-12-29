import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compilarLocalizacao } from "../nativo/compilar.mjs";
const require = createRequire(import.meta.url);
const c = require("../../dist/main/navegador/localizacao-mac-core.js");
const p = require("../../dist/main/navegador/nav-permissoes-core.js");

/** Módulo nativo de mentira: `estados` é o que estado() devolve a cada leitura (o último vale daí em diante). */
function nativo(estados) {
  const n = { lidas: 0, pedidos: 0, estado() { const e = estados[Math.min(n.lidas, estados.length - 1)]; n.lidas++; return e; }, pedir() { n.pedidos++; } };
  return n;
}
const contador = () => { const k = { pausas: 0, pausa: async () => { k.pausas++; } }; return k; };

test("autorização já decidida: liberada ou negada na hora, sem perguntar ao macOS nem esperar", async () => {
  for (const [estado, esperado] of [[3, "liberada"], [4, "liberada"], [2, "negada"], [1, "negada"]]) {
    const n = nativo([estado]), k = contador();
    assert.equal(await c.autorizacaoDoMac(n, k.pausa), esperado);
    assert.equal(n.pedidos, 0); assert.equal(k.pausas, 0);
  }
});

test("primeira vez: pergunta uma vez só e espera até a pessoa responder", async () => {
  const sim = nativo([0, 0, 0, 0, 3]), k = contador();
  assert.equal(await c.autorizacaoDoMac(sim, k.pausa), "liberada");
  assert.equal(sim.pedidos, 1); assert.equal(k.pausas, 3);
  const nao = nativo([0, 0, 2]);
  assert.equal(await c.autorizacaoDoMac(nao, contador().pausa), "negada"); assert.equal(nao.pedidos, 1);
});

test("sem resposta: para no limite da espera e não libera", async () => {
  const n = nativo([0]), k = contador();
  assert.equal(await c.autorizacaoDoMac(n, k.pausa, 5), "sem-resposta");
  assert.equal(n.pedidos, 1); assert.equal(k.pausas, 5);
  const padrao = contador();
  assert.equal(await c.autorizacaoDoMac(nativo([0]), padrao.pausa), "sem-resposta"); assert.equal(padrao.pausas, 480);
});

test("módulo nativo ausente: indisponível, sem esperar; o aviso não manda ligar nos Ajustes o que não está na lista", async () => {
  const k = contador();
  assert.equal(await c.autorizacaoDoMac(null, k.pausa), "indisponivel"); assert.equal(k.pausas, 0);
  const aviso = p.avisoDoMac(["localizacao"], "meu-bot", "sem-localizacao");
  assert.match(aviso, /não consegue pedir a localização ao macOS.*Atualize ou reinstale o meu-bot/); assert.doesNotMatch(aviso, /Ajustes do Sistema/);
  assert.match(p.avisoDoMac(["localizacao"], "meu-bot", "bloqueado"), /Serviços de Localização/);
});

test("uma pergunta por vez: pedidos simultâneos dividem a mesma resposta; depois dela, pergunta de novo (também após falha)", async () => {
  let chamadas = 0, soltar;
  const f = c.umaPorVez(() => { chamadas++; return new Promise((ok) => { soltar = ok; }); });
  const a = f(), b = f();
  assert.equal(chamadas, 1); soltar("liberada");
  assert.deepEqual(await Promise.all([a, b]), ["liberada", "liberada"]);
  const d = f(); assert.equal(chamadas, 2); soltar("negada"); assert.equal(await d, "negada");
  let vez = 0;
  const g = c.umaPorVez(async () => { if (++vez === 1) throw new Error("caiu"); return "liberada"; });
  await assert.rejects(g(), /caiu/); assert.equal(await g(), "liberada");
});

test("empacotar sem o clang: o erro diz o que instalar, em vez do ENOENT cru", () => {
  const vazio = mkdtempSync(join(tmpdir(), "sem-clang-")), antes = process.env.PATH;
  process.env.PATH = vazio;
  try { assert.throws(() => compilarLocalizacao(join(vazio, "localizacao.node"), "arm64"), /módulo de localização do macOS.*xcode-select --install/); }
  finally { process.env.PATH = antes; rmSync(vazio, { recursive: true, force: true }); }
});
