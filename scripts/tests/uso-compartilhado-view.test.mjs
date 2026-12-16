// Uso do compartilhado na janela Contas do meu-bot-admin-gestao: o parse da resposta da conta (main/conta/conta-core.ts)
// e a montagem da tela (renderer/lib/uso-compartilhado-view.ts), que é um porte da do console: confere a paridade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as doApp from "../../dist/renderer/lib/uso-compartilhado-view.js";
import * as doConsole from "../../conta-api/public/console/uso-core.js";

const { PERIODOS_DO_USO, parseUsoCompartilhado, rotaDoUsoCompartilhado } = createRequire(import.meta.url)("../../dist/main/conta/conta-core.js");
const aqui = dirname(fileURLToPath(import.meta.url));

const soma = (peso, extra = {}) => ({ pedidos: 4, entrada: 2000, cacheEscrita: 1000, cacheLeitura: 40000, saida: 6000, peso, ...extra });
/** O que GET /admin/uso-compartilhado devolve (conta-api/src/rotas/uso.ts), escrito à mão: este teste roda antes do build da conta. */
const resposta = () => ({
  maquina: "meu-box-compartilhado", dias: 7, desde: "2026-12-05", ate: "2026-12-11", recebidoEm: "2026-12-11T21:05:00.000Z",
  contas: [{ id: "padrao", rotulo: "Conta padrão", sessaoPct: 12.4, semanalPct: 81, estado: "aviso", vistoEm: "2026-12-11T21:04:00.000Z" }, { id: "b2", rotulo: null, sessaoPct: null, semanalPct: 100, estado: "esgotada", vistoEm: "2026-12-11T21:04:00.000Z" }],
  total: { ...soma(2000, { pedidos: 10 }), limites: 3, semLeitura: 1 },
  clientes: [
    { ...soma(750), usuario: "box-c1", estado: "pronto", conta: { id: "c-1", nome: "Francisco", email: "francisco@exemplo.com" }, fatia: 0.375, limites: 3, semLeitura: 1, ultimaEm: "2026-12-11T20:00:00.000Z",
      porDia: [{ dia: "2026-12-10", peso: 150, pedidos: 2 }, { dia: "2026-12-11", peso: 600, pedidos: 2 }],
      detalhe: [{ ...soma(600, { pedidos: 2 }), dia: "2026-12-11", contaClaude: "padrao", modelo: "claude-opus-5-5" }, { ...soma(150, { pedidos: 2 }), dia: "2026-12-10", contaClaude: "b2", modelo: "claude-haiku-5-5" }] },
    { ...soma(5, { pedidos: 1 }), usuario: "box-c2", estado: "suspenso", conta: { id: "c-2", nome: null, email: "ana@exemplo.com" }, fatia: 0.0025, limites: 0, semLeitura: 0, ultimaEm: null, porDia: [], detalhe: [] },
    { pedidos: 0, entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0, peso: 0, usuario: "box-c3", estado: "pronto", conta: { id: "c-3", nome: null, email: "novo@exemplo.com" }, fatia: 0, limites: 0, semLeitura: 0, ultimaEm: null, porDia: [], detalhe: [] },
  ],
  outros: { ...soma(1245), usuarios: 2, fatia: 0.6225, limites: 0, semLeitura: 0, ultimaEm: "2026-12-11T21:00:00.000Z" },
});

test("paridade: a janela Contas monta as mesmas linhas, contas, frase e curva que o console", () => {
  const quando = (iso) => `em ${iso}`;
  for (const v of [resposta(), { ...resposta(), dias: 1 }, { ...resposta(), recebidoEm: null }, { ...resposta(), outros: { usuarios: 0 } }, { ...resposta(), clientes: [], contas: [] }, {}, null, { clientes: [null, 7, { conta: 3, porDia: "x", detalhe: [null] }], contas: "x" }]) {
    assert.deepEqual(doApp.linhasDoUso(v), doConsole.linhasDoUso(v));
    assert.deepEqual(doApp.contasDoUso(v), doConsole.contasDoUso(v));
    assert.equal(doApp.estadoDoUso(v, quando), doConsole.estadoDoUso(v, quando));
  }
  for (const c of [[0, 150, 600], [1, 100000], [0, 0], [], [5], Array.from({ length: 30 }, (_, i) => i * 7 % 11)]) assert.deepEqual(doApp.colunasDaCurva(c), doConsole.colunasDaCurva(c));
  for (const n of [0, 950, 12_300, 1_240_000, 3_400_000_000, -1, NaN]) assert.equal(doApp.tokensCurto(n), doConsole.tokensCurto(n), String(n));
  for (const f of [0, 0.004, 0.01, 0.424, 1, 2, -1]) assert.equal(doApp.fatiaTexto(f), doConsole.fatiaTexto(f), String(f));
  assert.deepEqual(doApp.PERIODOS_DO_USO, doConsole.PERIODOS_DO_USO);
  assert.equal(doApp.LEGENDA_DO_USO, doConsole.LEGENDA_DO_USO);
  assert.deepEqual(Object.keys(doApp).sort(), Object.keys(doConsole).sort(), "as duas partes puras exportam o mesmo");
});

test("o que o parse entrega à tela é o que a tela mostra da resposta crua", () => {
  const lido = parseUsoCompartilhado(200, resposta(), Date.parse("2026-12-11T21:06:00.000Z"));
  assert.equal(lido.estado, "ok"); assert.equal(lido.lidoEm, "2026-12-11T21:06:00.000Z");
  assert.deepEqual(doApp.linhasDoUso(lido.uso), doConsole.linhasDoUso(resposta()));
  assert.deepEqual(doApp.contasDoUso(lido.uso), doConsole.contasDoUso(resposta()));
  assert.equal(doApp.estadoDoUso(lido.uso), doConsole.estadoDoUso(resposta()));
  assert.deepEqual(doApp.linhasDoUso(lido.uso).map((l) => l.titulo), ["Francisco", "ana@exemplo.com", "novo@exemplo.com", "Outros usuários da máquina"]);
});

test("contas com número, e-mail e ligada: o parse os entrega e as duas telas mostram o mesmo cartão", () => {
  const r = resposta();
  r.contas = [
    { id: "padrao", rotulo: "Login padrão", numero: 2, email: "root@exemplo.com", ativa: true, estado: "ok", sessaoPct: 77, semanalPct: 83, vistoEm: "2026-12-11T21:04:00.000Z" },
    { id: "c-07467750", rotulo: "Claude · conta 1", numero: 1, email: "antiga@exemplo.com", ativa: false, estado: "ok", sessaoPct: 15, semanalPct: 96, vistoEm: "2026-12-11T21:04:00.000Z" },
    { id: "c-c61a54cb", rotulo: "Claude · conta 3", numero: 4000, email: "duas\nlinhas@exemplo.com", ativa: "sim", estado: "esgotada", sessaoPct: null, semanalPct: null, vistoEm: "2026-12-11T21:04:00.000Z" },
  ];
  const lido = parseUsoCompartilhado(200, r, Date.parse("2026-12-11T21:06:00.000Z"));
  assert.deepEqual(lido.uso.contas.map((c) => [c.id, c.numero, c.email, c.ativa]), [["padrao", 2, "root@exemplo.com", true], ["c-07467750", 1, "antiga@exemplo.com", false], ["c-c61a54cb", null, null, null]]);
  assert.deepEqual(doApp.contasDoUso(lido.uso), doConsole.contasDoUso(r));
  assert.deepEqual(doApp.contasDoUso(lido.uso).map((c) => [c.titulo, c.email, c.estado, c.tom]), [["Conta 2", "root@exemplo.com", "disponível", "ok"], ["Conta 1", "antiga@exemplo.com", "desligada", "neutro"], ["Claude · conta 3", null, "no limite", "mau"]]);
  // No detalhe do cliente, a conta do Claude aparece pelo mesmo título do cartão.
  r.clientes[0].detalhe[0].contaClaude = "padrao";
  assert.equal(doConsole.linhasDoUso(r)[0].detalhe[0].conta, "Conta 2");
});

test("parse: o que vem da conta é dado de fora (número finito, dia no formato, texto cortado, listas com teto)", () => {
  const r = resposta();
  r.clientes[0].usuario = "u".repeat(500); r.clientes[0].conta = { id: "não é id!", nome: "x", email: "y" };
  r.clientes[0].peso = Infinity; r.clientes[0].saida = -5; r.clientes[0].fatia = 7; r.clientes[0].ultimaEm = "ontem";
  r.clientes[0].detalhe = Array.from({ length: 5000 }, () => ({ dia: "11/12", contaClaude: "c".repeat(400), modelo: 7, peso: "muito" }));
  r.clientes[1] = "x"; r.clientes[2] = { usuario: 9 };
  r.contas = [{ id: "", rotulo: "sem id" }, { id: "a", rotulo: 3, sessaoPct: 400, semanalPct: "x", estado: null, vistoEm: 5 }];
  r.dias = 9999; r.desde = "<b>"; r.recebidoEm = "x"; r.outros = "nada"; r.total = null;
  const lido = parseUsoCompartilhado(200, r);
  assert.equal(lido.estado, "ok");
  const u = lido.uso;
  assert.equal(u.clientes.length, 1, "linha sem usuário é pulada");
  const c = u.clientes[0];
  assert.equal(c.usuario.length, 40); assert.equal(c.conta, null); assert.equal(c.peso, 0); assert.equal(c.saida, 0); assert.equal(c.fatia, 1); assert.equal(c.ultimaEm, null);
  assert.equal(c.detalhe.length, 1500); assert.deepEqual(c.detalhe[0], { pedidos: 0, entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0, peso: 0, dia: "", contaClaude: "c".repeat(40), modelo: "" });
  assert.deepEqual(u.contas, [{ id: "a", rotulo: "", sessaoPct: 100, semanalPct: null, estado: "", vistoEm: null, numero: null, email: null, ativa: null }]);
  assert.equal(u.dias, 7); assert.equal(u.desde, ""); assert.equal(u.recebidoEm, null);
  assert.deepEqual(u.outros, { pedidos: 0, entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0, peso: 0, usuarios: 0, fatia: 0, limites: 0, semLeitura: 0, ultimaEm: null });
  assert.equal(u.total.pedidos, 0);
});

test("parse: o que impede a leitura vira motivo que a pessoa entende", () => {
  assert.match(parseUsoCompartilhado(404, null).motivo, /ainda não tem o uso do compartilhado/);
  assert.match(parseUsoCompartilhado(403, { erro: "só o super admin vê o uso do compartilhado" }).motivo, /só o super admin/);
  assert.match(parseUsoCompartilhado(200, { clientes: "x" }).motivo, /fora do formato/);
  assert.match(parseUsoCompartilhado(200, []).motivo, /fora do formato/);
  assert.equal(parseUsoCompartilhado(500, { erro: "caiu" }).estado, "sem-resposta");
});

test("rota: só os períodos que a API aceita; qualquer outro pedido vira 7 dias", () => {
  assert.deepEqual([...PERIODOS_DO_USO], doApp.PERIODOS_DO_USO.map(([d]) => d));
  assert.equal(rotaDoUsoCompartilhado(1), "/admin/uso-compartilhado?dias=1");
  assert.equal(rotaDoUsoCompartilhado(30), "/admin/uso-compartilhado?dias=30");
  for (const d of [0, 2, "30", null, undefined, "7&maquina=x", NaN]) assert.equal(rotaDoUsoCompartilhado(d), "/admin/uso-compartilhado?dias=7", String(d));
});

test("janela Contas: o canal do uso é só da janela e o HTML tem onde pôr o seletor da visão", () => {
  const janela = readFileSync(join(aqui, "..", "..", "src", "main", "admin", "contas-janela.ts"), "utf8");
  assert.match(janela, /handleAdmin\("contas:uso-compartilhado", async \(event, payload: unknown\) => \{\s*soDaJanela\(event\);/);
  assert.ok(readFileSync(join(aqui, "..", "..", "src", "renderer", "contas.html"), "utf8").includes('id="ct-visao"'));
  const pagina = readFileSync(join(aqui, "..", "..", "src", "renderer", "admin", "uso-compartilhado-page.ts"), "utf8");
  assert.ok(!/innerHTML|setAttribute\("style"/.test(pagina), "texto entra como texto e nada de style em atributo (a CSP da janela recusa)");
});
