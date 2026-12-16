// Uso do compartilhado no console (public/console/uso-core.js): o que a tela mostra a partir de GET /admin/uso-compartilhado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LEGENDA_DO_USO, PERIODOS_DO_USO, colunasDaCurva, contasDoUso, estadoDoUso, fatiaTexto, linhasDoUso, tokensCurto, tokensTexto } from "../public/console/uso-core.js";
import { montarRanking, USO_PERIODOS } from "../dist/uso-core.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const linha = (dia, usuario, peso, extra = {}) => ({ dia, usuario, contaClaude: "padrao", modelo: "claude-opus-5-5", pedidos: 2, entrada: 1000, cacheEscrita: 500, cacheLeitura: 20000, saida: 3000, peso, ...extra });
const ranking = () => montarRanking({
  desde: "2026-12-05", ate: "2026-12-11",
  linhas: [linha("2026-12-11", "box-c1", 600), linha("2026-12-10", "box-c1", 150, { contaClaude: "b2", modelo: "claude-haiku-5-5" }), linha("2026-12-11", "box-c2", 5), linha("2026-12-11", "box-2", 245), linha("2026-12-09", "box-1", 1000)],
  usuarios: [{ dia: "2026-12-11", usuario: "box-c1", limites: 3, semLeitura: 1, ultimaEm: "2026-12-11T20:00:00.000Z" }, { dia: "2026-12-11", usuario: "box-2", limites: 0, semLeitura: 0, ultimaEm: "2026-12-11T21:00:00.000Z" }],
  clientes: [
    { usuario: "box-c1", estado: "pronto", conta: { id: "c-1", nome: "Francisco", email: "francisco@exemplo.com" } },
    { usuario: "box-c2", estado: "suspenso", conta: { id: "c-2", nome: null, email: "ana@exemplo.com" } },
    { usuario: "box-c3", estado: "pronto", conta: { id: "c-3", nome: " ", email: "novo@exemplo.com" } },
  ],
});
const resposta = () => ({ maquina: "meu-box-compartilhado", dias: 7, recebidoEm: "2026-12-11T21:05:00.000Z", contas: [{ id: "padrao", rotulo: "Conta padrão", sessaoPct: 12.4, semanalPct: 81, estado: "aviso", vistoEm: "2026-12-11T21:04:00.000Z" }, { id: "b2", rotulo: "", sessaoPct: null, semanalPct: 100, estado: "esgotada", vistoEm: "2026-12-11T21:04:00.000Z" }], ...ranking() });

test("quantidades de relance: tokens em mil e mi, fatia em por cento, e o traço quando não houve uso", () => {
  assert.equal(tokensCurto(950), "950");
  assert.equal(tokensCurto(12_300), "12,3 mil");
  assert.equal(tokensCurto(1_240_000), "1,2 mi");
  assert.equal(tokensCurto(-5), "0"); assert.equal(tokensCurto("x"), "0");
  assert.equal(fatiaTexto(0.424), "42%"); assert.equal(fatiaTexto(0.004), "menos de 1%"); assert.equal(fatiaTexto(0), "—"); assert.equal(fatiaTexto(undefined), "—");
  assert.equal(tokensTexto({ pedidos: 2, saida: 3000, entrada: 1000, cacheLeitura: 20000, cacheEscrita: 500 }), "saída 3 mil · entrada 1 mil · cache 20,5 mil");
  assert.equal(tokensTexto({}), "—");
});

test("ranking: os clientes do maior peso para o menor, com nome e e-mail, e os outros da máquina somados na última linha", () => {
  const l = linhasDoUso(resposta());
  assert.deepEqual(l.map((x) => x.titulo), ["Francisco", "ana@exemplo.com", "novo@exemplo.com", "Outros usuários da máquina"]);
  const [francisco, ana, novo, outros] = l;
  assert.equal(francisco.sub, "francisco@exemplo.com · box-c1"); assert.equal(francisco.contaId, "c-1");
  assert.equal(francisco.fatia, "38%"); assert.equal(francisco.fracao, 0.375);
  assert.equal(francisco.pedidos, 4); assert.equal(francisco.limites, 3); assert.equal(francisco.semLeitura, 1);
  assert.equal(francisco.ultimaEm, "2026-12-11T20:00:00.000Z");
  assert.deepEqual(francisco.curva, [0, 0, 0, 0, 0, 150, 600], "um peso por dia do período, do mais antigo ao mais novo");
  assert.deepEqual(francisco.detalhe, [
    { dia: "11/12", conta: "Conta padrão", modelo: "claude-opus-5-5", pedidos: 2, tokens: "saída 3 mil · entrada 1 mil · cache 20,5 mil", parte: "80%" },
    { dia: "10/12", conta: "b2", modelo: "claude-haiku-5-5", pedidos: 2, tokens: "saída 3 mil · entrada 1 mil · cache 20,5 mil", parte: "20%" },
  ], "a conta do Claude aparece pelo rótulo; sem rótulo, pelo id");
  assert.equal(ana.sub, "box-c2 · acesso suspenso", "sem nome, o e-mail é o título e não se repete");
  assert.equal(ana.fatia, "menos de 1%");
  assert.equal(novo.fatia, "—"); assert.equal(novo.tokens, "—"); assert.equal(novo.ultimaEm, null); assert.deepEqual(novo.detalhe, []);
  assert.equal(outros.outros, true); assert.equal(outros.contaId, null);
  assert.equal(outros.sub, "2 usuários que não são de cliente, somados");
  assert.equal(outros.fatia, "62%"); assert.deepEqual(outros.detalhe, [], "dos outros não se abre detalhe nem nome");
  assert.ok(!JSON.stringify(l).includes("box-2") && !JSON.stringify(l).includes("box-1"), "o nome de quem não é cliente não chega à tela");
});

test("sem ninguém de fora, a linha dos outros não aparece; com um só, o texto é no singular", () => {
  const v = resposta();
  assert.equal(linhasDoUso({ ...v, outros: { ...v.outros, usuarios: 0 } }).some((l) => l.outros), false);
  assert.match(linhasDoUso({ ...v, outros: { ...v.outros, usuarios: 1 } }).at(-1).sub, /^1 usuário que não é de cliente/);
});

test("contas do Claude: os percentuais da semana e da sessão, o estado em palavras e o tom", () => {
  assert.deepEqual(contasDoUso(resposta()), [
    { id: "padrao", titulo: "Conta padrão", email: null, sessao: "12%", semana: "81%", estado: "perto do limite", tom: "aviso", vistoEm: "2026-12-11T21:04:00.000Z" },
    { id: "b2", titulo: "b2", email: null, sessao: "—", semana: "100%", estado: "no limite", tom: "mau", vistoEm: "2026-12-11T21:04:00.000Z" },
  ]);
  assert.deepEqual(contasDoUso({}), []); assert.deepEqual(contasDoUso(null), []);
});

test("contas do Claude: o título é o número fixo do rodízio, o e-mail vem embaixo e a desligada não diz \"disponível\"", () => {
  const c = contasDoUso({ contas: [
    { id: "padrao", rotulo: "Login padrão", numero: 2, email: "root@exemplo.com", ativa: true, estado: "ok", sessaoPct: 77, semanalPct: 83 },
    { id: "c-07467750", rotulo: "Claude · conta 1", numero: 1, email: "antiga@exemplo.com", ativa: false, estado: "ok", sessaoPct: 15, semanalPct: 96 },
    { id: "c-c61a54cb", rotulo: "Claude · conta 3", numero: 4, email: "duas\nlinhas@exemplo.com", ativa: true, estado: "esgotada" },
    { id: "c-55cabb63", rotulo: "Claude · conta 5", numero: 0, email: 7, ativa: null, estado: "ok" },
  ] });
  assert.deepEqual(c.map((x) => [x.titulo, x.email, x.estado, x.tom]), [
    ["Conta 2", "root@exemplo.com", "disponível", "ok"],
    ["Conta 1", "antiga@exemplo.com", "desligada", "neutro"],
    ["Conta 4", null, "no limite", "mau"],
    ["Claude · conta 5", null, "disponível", "ok"],
  ], "o número é o mesmo que o app mostra; e-mail fora da forma não aparece; sem número (máquina de antes), o rótulo");
});

test("a frase de cima: o período, as conversas, o último envio e o que passou sem leitura; antes do primeiro envio, o que falta", () => {
  const frase = estadoDoUso(resposta(), () => "há 3 min");
  assert.equal(frase, "De 05/12 a 11/12: 10 conversas na máquina. Último envio há 3 min. 1 conversa passou sem dar para ler os tokens.");
  assert.match(estadoDoUso({ ...resposta(), dias: 1 }), /^Hoje: /);
  assert.match(estadoDoUso({ ...resposta(), recebidoEm: null }), /ainda não mandou nenhum uso/);
});

test("curva por dia: uma coluna por dia com uso, a maior com a altura inteira, e nada quando não houve uso", () => {
  const c = colunasDaCurva([0, 150, 600], 60, 16);
  assert.deepEqual(c, [{ x: 20, y: 12, w: 19, h: 4 }, { x: 40, y: 0, w: 19, h: 16 }]);
  assert.equal(colunasDaCurva([1, 100000], 60, 16)[0].h, 1, "dia com pouco uso não some");
  assert.deepEqual(colunasDaCurva([0, 0, 0]), []); assert.deepEqual(colunasDaCurva([]), []); assert.deepEqual(colunasDaCurva(null), []);
});

test("resposta fora do formato não quebra a tela", () => {
  for (const v of [null, undefined, "x", 3, [], { clientes: "x", contas: 4, outros: [] }, { clientes: [null, 7, { conta: 3, porDia: "x", detalhe: [null] }] }]) {
    assert.doesNotThrow(() => { linhasDoUso(v); contasDoUso(v); estadoDoUso(v); }, JSON.stringify(v));
  }
});

test("os períodos da tela são os que a API aceita, e a legenda diz que a fatia é estimativa", () => {
  assert.deepEqual(PERIODOS_DO_USO.map(([d]) => d), [...USO_PERIODOS]);
  assert.match(LEGENDA_DO_USO, /estimativa/); assert.match(LEGENDA_DO_USO, /não publica/);
});

test("console: a seção é só do super admin, com menu escondido, rota e marcação", () => {
  const js = readFileSync(join(aqui, "..", "public", "console", "console.js"), "utf8");
  const html = readFileSync(join(aqui, "..", "public", "console", "index.html"), "utf8");
  assert.match(html, /<a href="\/account\/usage" data-secao="usage" id="menu-usage" hidden>/, "o menu nasce escondido");
  assert.match(html, /<section data-secao="usage" hidden>/);
  for (const id of ["uso-periodos", "uso-recarregar", "uso-estado", "uso-contas", "uso-ranking", "uso-legenda"]) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(js, /\$\("menu-usage"\)\.hidden = !\(admin && c\.admin === "super"\);/);
  assert.match(js, /secao === "usage"\) && !\(admin && c\.admin === "super"\)/, "quem não é super e cai no endereço volta para a visão geral");
  assert.match(js, /const SECOES = \[[^\]]*"usage"/);
  assert.ok(!/innerHTML/.test(js.slice(js.indexOf("// ---- uso do compartilhado"), js.indexOf("// ---- organizações"))), "nome e e-mail entram como texto, nunca como HTML");
});
