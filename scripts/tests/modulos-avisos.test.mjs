// Avisos de módulo: o contrato (`"avisos": true`, GET /__meu-bot/avisos), não repetir, e o pedido ao serviço de verdade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const A = require("../../dist/main/modulos/modulos-avisos-core.js");
const core = require("../../dist/main/modulos/modulos-core.js");
const fonte = (rel) => readFileSync(new URL(`../../src/${rel}`, import.meta.url), "utf8");

const modulo = (extra) => core.parseManifesto({ produto: "meu-bot-x", modulos: [{ id: "xis", versao: "1.0.0", ...extra }] }).modulos[0];
const pagina = { rotulo: "X", porta: 8899 };

test("manifesto: avisos é opcional, só true liga, e só com página própria", () => {
  assert.equal(modulo({ pagina }).avisos, false);
  assert.equal(modulo({ pagina, avisos: true }).avisos, true);
  assert.equal(modulo({ pagina, avisos: "sim" }).avisos, false);
  assert.equal(modulo({ avisos: true }).avisos, false);
  assert.equal(modulo({ pagina: null, avisos: true }).avisos, false);
});

test("resposta: texto puro e curto, no máximo três, e lixo não vira 'nenhum aviso'", () => {
  for (const ruim of [null, [], {}, { avisos: "x" }, "x"]) assert.equal(A.lerAvisos(ruim), null);
  assert.deepEqual(A.lerAvisos({ avisos: [] }), []);
  assert.deepEqual(A.lerAvisos({ avisos: [{ id: "a", texto: "  Canvas\n\u0007 aberto \u202e" }, { id: "a", texto: "repetido" }, { id: "b c", texto: "id ruim" }, { id: "c" }, { id: "d", texto: " " }] }), [{ id: "a", texto: "Canvas aberto" }]);
  const muitos = A.lerAvisos({ avisos: Array.from({ length: 9 }, (_, i) => ({ id: `n${i}`, texto: "é".repeat(300) })) });
  assert.equal(muitos.length, 3);
  assert.equal([...muitos[0].texto].length, 120);
  assert.ok(muitos[0].texto.endsWith("…"));
});

test("aviso repetido não notifica; novo acende o ponto; sem aviso valendo, ele apaga", () => {
  const a = { id: "a", texto: "A" }, b = { id: "b", texto: "B" };
  let r = A.depoisDaConsulta({ vistos: [], ponto: false }, [a]);
  assert.deepEqual(r, { novos: [a], estado: { vistos: ["a"], ponto: true } });
  r = A.depoisDaConsulta({ ...r.estado, ponto: false }, [a]);
  assert.deepEqual(r, { novos: [], estado: { vistos: ["a"], ponto: false } }, "a pessoa já viu: o mesmo aviso não reacende");
  r = A.depoisDaConsulta(r.estado, [a, b]);
  assert.deepEqual([r.novos, r.estado.ponto], [[b], true]);
  r = A.depoisDaConsulta(r.estado, []);
  assert.deepEqual(r, { novos: [], estado: { vistos: ["a", "b"], ponto: false } });
  assert.deepEqual(A.depoisDaConsulta(r.estado, [a]).novos, [], "sumiu e voltou: não repete");
  assert.equal(A.corpoDosAvisos([a, b]), "A\nB");
  const cheio = A.depoisDaConsulta({ vistos: Array.from({ length: 100 }, (_, i) => `v${i}`), ponto: false }, [a]).estado.vistos;
  assert.deepEqual([cheio.length, cheio[0]], [A.VISTOS_MAX, "a"]);
});

test("o que fica guardado é por máquina e módulo, e arquivo estragado não derruba", () => {
  for (const ruim of [null, [], "x", { m: 1 }, { m: { "../x": { vistos: [] } } }]) assert.deepEqual(Object.keys(A.lerGuardado(ruim)), []);
  const g = A.lerGuardado(JSON.parse('{"m1":{"xis":{"vistos":["a",3,"b c"],"ponto":true},"constructor":{}},"__proto__":{"xis":{}}}'));
  assert.deepEqual([...g.m1.xis.vistos], ["a"]);
  assert.deepEqual(A.resumoDaMaquina(g, "m1"), { ligados: ["xis", "constructor"], pontos: ["xis"] });
  assert.deepEqual(A.resumoDaMaquina(g, "m2"), { ligados: [], pontos: [] });
  assert.equal({}.xis, undefined);
});

test("quem decide é a pessoa, e a consulta não religa o serviço nem manda o token para outro lugar", () => {
  const io = fonte("main/modulos/modulos-avisos.ts");
  assert.match(io, /settingsView\(\)\.notifications/);
  assert.match(io, /silent: true/);
  const f = fonte("main/modulos/modulos.ts"); const ini = f.indexOf("export async function avisosDoModulo"); const corpo = f.slice(ini, f.indexOf("\n}\n", ini));
  assert.match(corpo, /redirect: "error"/);
  assert.match(corpo, /await liberado\(host, id\)/);
  assert.doesNotMatch(corpo, /religar|ligarModulo|garantirPaginaNoAr/);
  const pg = fonte("renderer/modulos/modulos-page.ts");
  assert.match(pg, /if \(m\.avisos\) escolhas\.append\(caixaDosAvisos\(m\)\)/);
  assert.match(pg, /Este módulo pode avisar você/);
});
