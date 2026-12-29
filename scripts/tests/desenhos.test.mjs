/** Gráficos e diagramas na resposta: o JSON do gráfico, as contas do eixo, o bloco inteiro e o aviso ao agente. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { emPlanilha, fatias, formatar, lerGrafico, marcas } from "../../dist/renderer/lib/grafico-core.js";
import { CABECALHO_DESENHOS } from "../../dist/shared/desenhos.js";

const desenhos = createRequire(import.meta.url)("../../backend-colima/desenhos.js");
const g = (o = {}) => ({ tipo: "barras", titulo: "Vendas", unidade: "R$", rotulos: ["Jan", "Fev"], series: [{ nome: "Loja", valores: [10, 20.5] }], ...o });
const ler = (o) => lerGrafico(JSON.stringify(o));
const nb = (s) => s.replace(/\u00a0/g, " ");

test("o gráfico certo é lido; o duvidoso continua como código", () => {
  assert.deepEqual(ler(g()), g()); assert.deepEqual(ler(g({ titulo: undefined, unidade: undefined, rotulos: [2025, 2026] })), g({ titulo: "", unidade: "", rotulos: ["2025", "2026"] }));
  assert.equal(ler(g({ series: [{ valores: [1, null] }, { valores: [1, 2] }] })).series[1].nome, "Série 2");
  const s = (valores) => ({ series: [{ nome: "a", valores }] });
  for (const [porque, v] of Object.entries({ tipo: g({ tipo: "radar" }), herdado: g({ tipo: "constructor" }), faltaValor: g(s([1])), texto: g(s(["1", "2"])), soVazios: g(s([null, null])), semRotulo: g({ rotulos: [], series: [{ valores: [] }] }), rotuloVazio: g({ rotulos: ["a", " "] }), muitas: g({ series: Array(7).fill({ valores: [1, 2] }) }), pizzaNegativa: g({ tipo: "pizza", ...s([1, -1]) }), pizzaZero: g({ tipo: "pizza", ...s([0, 0]) }), pizzaVazio: g({ tipo: "pizza", ...s([1, null]) }), pizzaDuas: g({ tipo: "pizza", series: [{ valores: [1, 2] }, { valores: [1, 2] }] }), lista: [], nulo: null }))
    assert.equal(ler(v), null, porque);
  for (const v of ["", "{", '{"tipo":"barras"', `${JSON.stringify(g())}${" ".repeat(20_000)}`]) assert.equal(lerGrafico(v), null);
  assert.equal(lerGrafico(JSON.stringify(g()).replace("20.5", "1e999")), null, "infinito");
});

test("eixo com passos redondos, números em português, pizza com Outros e tabela para a planilha", () => {
  assert.deepEqual(marcas([3, 97], false), [0, 50, 100]); assert.deepEqual(marcas([0.1, 0.3], false), [0, 0.1, 0.2, 0.3]); assert.deepEqual(marcas([-5, 10], true), [-5, 0, 5, 10]);
  assert.ok(marcas([980, 1000], false)[0] >= 900, "série estável não é esmagada contra o zero"); for (const v of [[0], [7], [-7], [5, 5]]) { const m = marcas(v, false); assert.ok(m.length >= 2 && m[0] <= v[0] && m.at(-1) >= v[0], String(v)); }
  assert.deepEqual([formatar(1234.5, "R$"), formatar(-3, "R$"), formatar(12.5, "%"), formatar(7, "kg"), formatar(null, "R$"), formatar(1_200_000, "", true)].map(nb), ["R$ 1.234,50", "-R$ 3", "12,5%", "7 kg", "–", "1,2 mi"]);
  const f = fatias(ler(g({ tipo: "pizza", rotulos: [..."abcdefgh"], series: [{ valores: [1, 2, 3, 4, 5, 6, 7, 0] }] })));
  assert.deepEqual(f.map((x) => [x.rotulo, x.valor]), [["g", 7], ["f", 6], ["e", 5], ["d", 4], ["c", 3], ["Outros (2)", 3]]); assert.ok(Math.abs(f.reduce((a, x) => a + x.parte, 0) - 1) < 1e-9);
  assert.equal(emPlanilha(ler(g({ series: [{ nome: "Loja", valores: [10.5, null] }] }))), "\tLoja\nJan\t10,5\nFev\t");
});

test("o agente só sabe dos desenhos quando o app avisa, e nunca no WhatsApp nem no turno de módulo", () => {
  assert.equal(CABECALHO_DESENHOS.toLowerCase(), "x-meu-bot-desenhos"); assert.equal(desenhos.regraDoTurno({}, "1"), desenhos.REGRA);
  for (const [p, h] of [[{}, undefined], [{}, "sim"], [{ nivel: "leitura" }, "1"], [{ semFerramentas: true }, "1"]]) assert.equal(desenhos.regraDoTurno(p, h), "");
  const exemplo = /um JSON válido, por exemplo (\{.*?\]\}\]?\}?)\. /.exec(desenhos.REGRA)?.[1]; assert.ok(lerGrafico(exemplo), `o exemplo ensinado ao agente é um gráfico válido: ${exemplo}`);
  assert.match(readFileSync("backend-colima/server.js", "utf8"), /desenhos\.regraDoTurno\(profile, req\.headers\['x-meu-bot-desenhos'\]\)/);
});

test("a política da página não afrouxou: o diagrama entra como imagem", () => {
  assert.match(readFileSync("src/renderer/index.html", "utf8"), /script-src 'self';/); const f = readFileSync("src/renderer/lib/desenhos.ts", "utf8");
  assert.match(f, /securityLevel: "strict"/); assert.doesNotMatch(f, /innerHTML|insertAdjacentHTML/);
});
