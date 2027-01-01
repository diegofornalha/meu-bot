// O encaixe da conversa para os recursos do app (src/renderer/conversa/ganchos.ts): o que cada recurso inscreveu, a
// repartição dos avisos, quem fica com a mensagem mandada durante a resposta, quem cuida dos arquivos das mensagens
// (contrato 3) e o que sai quando o recurso é desmontado. A conversa nunca quebra por causa de um recurso.
import { test } from "node:test";
import assert from "node:assert/strict";

const { criarGanchosDaConversa, lugarAcimaDaCaixa } = await import("../../dist/renderer/conversa/ganchos.js");

/** Os ganchos sobre uma conversa de mentira: anota o que a conversa foi chamada a fazer e o que ficou no registro. */
function conversa() {
  const feito = [], logs = [];
  const g = criarGanchosDaConversa((linha) => logs.push(linha));
  const app = {
    ativa: () => "c1",
    ocupada: (c) => c === "c1",
    enviar: (c, texto) => { feito.push(`enviar:${c}:${texto}`); return "ok"; },
    porNaCaixa: (c, texto) => { feito.push(`caixa:${c}:${texto}`); return c === "c1"; },
    focarCaixa: () => { feito.push("foco"); },
    criarAcimaDaCaixa: (recurso) => { feito.push(`criou:${recurso}`); return { recurso, remove() { feito.push(`tirou:${recurso}`); } }; },
    repintarCaixa: () => { feito.push("repintou"); },
    avisar: (c, texto) => { feito.push(`aviso:${c}:${texto}`); return c === "c1"; },
  };
  return { g, app, feito, logs };
}

test("antes de a conversa se apresentar: o recurso lê que não há conversa, e nada lança além do espaço acima da caixa", () => {
  const { g, logs } = conversa();
  const c = g.doRecurso("fila");
  assert.equal(c.ativa(), null);
  assert.equal(c.ocupada("c1"), false);
  assert.equal(c.enviar("c1", "oi"), "desconhecida");
  assert.equal(c.porNaCaixa("c1", "oi"), false);
  c.focarCaixa();
  assert.throws(() => c.acimaDaCaixa(), /a conversa ainda não está pronta/);
  assert.equal(g.quemFica(), null);
  // Avisos sem ninguém inscrito não fazem nada.
  g.caixaMudou(); g.turnoTerminou("c1", "ok"); g.conversaLiberou("c1", null); g.mandouAMao("c1"); g.conversaFechou("c1");
  assert.deepEqual(logs, []);
});

test("o que o recurso pede à conversa chega a ela; o que não é texto nem id de conversa não passa", () => {
  const { g, app, feito } = conversa();
  g.ligar(app);
  const c = g.doRecurso("fila");
  assert.equal(c.ativa(), "c1");
  assert.equal(c.ocupada("c1"), true);
  assert.equal(c.ocupada("c2"), false);
  assert.equal(c.enviar("c1", "a próxima"), "ok");
  assert.equal(c.porNaCaixa("c1", "de volta"), true);
  assert.equal(c.porNaCaixa("c2", "de volta"), false);
  c.focarCaixa();
  for (const [conversa, texto] of [[7, "oi"], ["c1", 7], [undefined, "oi"], ["c1", null], [{ toString: () => "c1" }, "oi"]]) {
    assert.equal(c.enviar(conversa, texto), "desconhecida");
    assert.equal(c.porNaCaixa(conversa, texto), false);
  }
  assert.deepEqual(feito, ["enviar:c1:a próxima", "caixa:c1:de volta", "caixa:c2:de volta", "foco"]);
});

test("os avisos vão a todos os recursos, na ordem em que montaram; o ouvinte que lança fica no registro e não cala os outros", () => {
  const { g, app, logs } = conversa();
  g.ligar(app);
  const visto = [];
  const a = g.doRecurso("aa"), b = g.doRecurso("bb");
  a.aoMudar(() => visto.push("aa mudou"));
  a.aoTerminarTurno((c, fim) => { visto.push(`aa terminou ${c} ${fim}`); throw new Error("quebrou"); });
  a.aoLiberar((c, fim) => visto.push(`aa liberou ${c} ${fim}`));
  a.aoMandarAMao((c) => visto.push(`aa mandou ${c}`));
  a.aoFechar((c) => visto.push(`aa fechou ${c}`));
  b.aoMudar(() => visto.push("bb mudou"));
  b.aoTerminarTurno((c, fim) => visto.push(`bb terminou ${c} ${fim}`));
  b.aoLiberar((c, fim) => visto.push(`bb liberou ${c} ${fim}`));
  g.caixaMudou();
  g.turnoTerminou("c1", "cancelado");
  g.conversaLiberou("c1", "cancelado");
  g.conversaLiberou("c2", null);
  g.mandouAMao("c1");
  g.conversaFechou("c2");
  assert.deepEqual(visto, ["aa mudou", "bb mudou", "aa terminou c1 cancelado", "bb terminou c1 cancelado", "aa liberou c1 cancelado", "bb liberou c1 cancelado", "aa liberou c2 null", "bb liberou c2 null", "aa mandou c1", "aa fechou c2"]);
  assert.deepEqual(logs, ["[recurso aa] conversa.aoTerminarTurno lançou: quebrou"]);
  for (const inscrever of [a.aoMudar, a.aoTerminarTurno, a.aoLiberar, a.aoMandarAMao, a.aoFechar]) assert.throws(() => inscrever("não é função"), /falta o ouvinte/);
});

test("mensagem mandada durante a resposta: fica com o primeiro recurso que se inscreveu; sem ninguém, a caixa espera", () => {
  const { g, app, feito, logs } = conversa();
  g.ligar(app);
  assert.equal(g.quemFica(), null);
  const guardado = [];
  const a = g.doRecurso("aa"), b = g.doRecurso("bb");
  assert.throws(() => a.aoMandarDuranteAResposta("", () => {}), /falta a dica da caixa de escrever/);
  assert.throws(() => a.aoMandarDuranteAResposta("   ", () => {}), /falta a dica da caixa de escrever/);
  assert.throws(() => a.aoMandarDuranteAResposta(7, () => {}), /falta a dica da caixa de escrever/);
  assert.throws(() => a.aoMandarDuranteAResposta("Dica"), /falta o ouvinte/);
  assert.equal(g.quemFica(), null, "a inscrição recusada não deixa nada");
  assert.deepEqual(feito, []);
  a.aoMandarDuranteAResposta("  Enter põe na fila…  ", (c, texto) => guardado.push(`aa:${c}:${texto}`));
  assert.deepEqual(feito, ["repintou"], "a caixa da conversa que responde destrava na hora");
  assert.throws(() => a.aoMandarDuranteAResposta("Outra", () => {}), /já foi chamado: um recurso se inscreve uma vez/);
  b.aoMandarDuranteAResposta("A do segundo", (c, texto) => guardado.push(`bb:${c}:${texto}`));
  const fica = g.quemFica();
  assert.equal(fica.dica, "Enter põe na fila…");
  assert.equal(fica.ficar("c1", "  como a pessoa escreveu  "), true);
  assert.deepEqual(guardado, ["aa:c1:  como a pessoa escreveu  "]);
  assert.deepEqual(logs, []);
});

test("o recurso que lança ao ficar com a mensagem não a engole: ela continua na caixa, e o motivo vai para o registro", () => {
  const { g, app, logs } = conversa();
  g.ligar(app);
  g.doRecurso("fila").aoMandarDuranteAResposta("Dica", () => { throw new Error("a fila quebrou"); });
  assert.equal(g.quemFica().ficar("c1", "não pode sumir"), false);
  assert.deepEqual(logs, ["[recurso fila] não ficou com a mensagem, ela continua na caixa: a fila quebrou"]);
});

test("o espaço acima da caixa: um elemento por recurso, criado na primeira chamada", () => {
  const { g, app, feito } = conversa();
  g.ligar(app);
  const a = g.doRecurso("aa");
  const el = a.acimaDaCaixa();
  assert.equal(el.recurso, "aa");
  assert.equal(a.acimaDaCaixa(), el);
  assert.equal(g.doRecurso("aa").acimaDaCaixa(), el, "o mesmo recurso recebe o mesmo elemento");
  assert.notEqual(g.doRecurso("bb").acimaDaCaixa(), el);
  assert.deepEqual(feito, ["criou:aa", "criou:bb"]);
});

test("recurso desmontado: os ouvintes somem, o que ele pôs acima da caixa sai, e a mensagem da resposta passa ao próximo (ou a caixa volta a esperar)", () => {
  const { g, app, feito } = conversa();
  g.ligar(app);
  const visto = [];
  const a = g.doRecurso("aa"), b = g.doRecurso("bb");
  a.acimaDaCaixa();
  a.aoMudar(() => visto.push("aa mudou"));
  a.aoMandarDuranteAResposta("Dica do aa", () => visto.push("aa ficou"));
  b.aoMudar(() => visto.push("bb mudou"));
  b.aoMandarDuranteAResposta("Dica do bb", () => visto.push("bb ficou"));
  feito.length = 0;
  g.soltar("aa");
  assert.deepEqual(feito, ["tirou:aa", "repintou"]);
  assert.equal(g.quemFica().dica, "Dica do bb");
  g.caixaMudou();
  assert.deepEqual(visto, ["bb mudou"]);
  feito.length = 0;
  g.soltar("bb");
  assert.deepEqual(feito, ["repintou"], "bb não tinha nada acima da caixa");
  assert.equal(g.quemFica(), null);
  g.soltar("bb"); g.soltar("nunca-montou");
  assert.deepEqual(feito, ["repintou"], "soltar de novo, ou o que nunca montou, não faz nada");
  // Montado de novo, começa do zero: pode se inscrever outra vez e ganha um elemento novo.
  const outraVez = g.doRecurso("aa");
  outraVez.aoMandarDuranteAResposta("De novo", () => {});
  outraVez.acimaDaCaixa();
  assert.deepEqual(feito, ["repintou", "repintou", "criou:aa"]);
});

test("recurso que só acompanhava (sem ficar com mensagens) sai sem repintar a caixa", () => {
  const { g, app, feito } = conversa();
  g.ligar(app);
  g.doRecurso("aa").aoFechar(() => {});
  g.soltar("aa");
  assert.deepEqual(feito, []);
});

test("recurso solto no meio de um aviso não ouve mais nada, nem o resto desse aviso", () => {
  const { g, app, logs } = conversa();
  g.ligar(app);
  const visto = [];
  const a = g.doRecurso("aa");
  a.aoLiberar(() => { visto.push("aa 1"); g.soltar("bb"); g.soltar("aa"); });
  a.aoLiberar(() => visto.push("aa 2"));
  g.doRecurso("bb").aoLiberar(() => visto.push("bb"));
  g.doRecurso("cc").aoLiberar(() => visto.push("cc"));
  g.conversaLiberou("c1", "ok");
  assert.deepEqual(visto, ["aa 1", "cc"], "o segundo ouvinte do aa e o bb já estavam soltos; o cc segue");
  g.conversaLiberou("c1", "ok");
  assert.deepEqual(visto, ["aa 1", "cc", "cc"]);
  assert.deepEqual(logs, []);
});

/** Quem cuida dos arquivos, de mentira: guarda por conversa e anota o que o core pediu. */
function cuidador(feito) {
  const guardado = new Map();
  return {
    chegaram: (conversa, arquivos, pastas) => { guardado.set(conversa, [...(guardado.get(conversa) ?? []), ...arquivos]); feito.push(`chegaram:${conversa}:${arquivos.length}:${pastas}`); },
    daVez: (conversa) => guardado.get(conversa) ?? [],
    sairam: (conversa) => { guardado.delete(conversa); feito.push(`sairam:${conversa}`); },
    voltaram: (conversa, arquivos) => { guardado.set(conversa, [...arquivos]); feito.push(`voltaram:${conversa}:${arquivos.length}`); },
  };
}

test("arquivos da mensagem: sem ninguém cuidando não há a quem entregar; quem se inscreve recebe os limites e a caixa é repintada", () => {
  const { g, app, feito } = conversa();
  assert.equal(g.quemCuidaDosArquivos(), null);
  g.ligar(app);
  assert.equal(g.quemCuidaDosArquivos(), null);
  const c = g.doRecurso("anexos");
  const quem = cuidador(feito);
  assert.deepEqual(c.cuidarDosArquivos(quem), { porMensagem: 10, bytesPorArquivo: 30 * 1024 * 1024 }, "os limites que o processo principal cobra");
  assert.deepEqual(feito, ["repintou"], "o clipe aparece na hora");
  const cuida = g.quemCuidaDosArquivos();
  const a = { caminho: "/tmp/a.pdf", nome: "a.pdf", bytes: 10 };
  assert.equal(cuida.chegaram("c1", [a], 2), true);
  assert.deepEqual(cuida.daVez("c1"), [a]);
  assert.deepEqual(cuida.daVez("c2"), []);
  cuida.sairam("c1");
  assert.deepEqual(cuida.daVez("c1"), []);
  cuida.voltaram("c1", [a]);
  assert.deepEqual(cuida.daVez("c1"), [a]);
  assert.deepEqual(feito, ["repintou", "chegaram:c1:1:2", "sairam:c1", "voltaram:c1:1"]);
  // Um recurso se inscreve uma vez, com as quatro funções; pedir errado não inscreve ninguém.
  assert.throws(() => c.cuidarDosArquivos(quem), /já foi chamado: um recurso se inscreve uma vez/);
  for (const falta of ["chegaram", "daVez", "sairam", "voltaram"]) assert.throws(() => g.doRecurso("outro").cuidarDosArquivos({ ...quem, [falta]: undefined }), new RegExp(`conversa\\.cuidarDosArquivos\\(\\): falta ${falta}\\(\\)`));
  for (const torto of [null, undefined, "x", 7]) assert.throws(() => g.doRecurso("outro").cuidarDosArquivos(torto), /conversa\.cuidarDosArquivos\(\): falta chegaram\(\)/);
  g.soltar("anexos");
  assert.equal(g.quemCuidaDosArquivos(), null, "as tentativas recusadas do outro recurso não o inscreveram");
});

test("arquivos da mensagem: o que o recurso devolve é conferido, e o recurso que lança não derruba o envio", () => {
  const { g, app, logs } = conversa();
  g.ligar(app);
  let devolve = [];
  g.doRecurso("anexos").cuidarDosArquivos({ chegaram: () => { throw new Error("quebrei ao receber"); }, daVez: () => devolve, sairam: () => { throw new Error("quebrei ao sair"); }, voltaram: () => { throw new Error("quebrei ao voltar"); } });
  const cuida = g.quemCuidaDosArquivos();
  const a = { caminho: "/tmp/a.pdf", nome: "a.pdf", bytes: 10 }, b = { caminho: "/tmp/b.png", nome: "b.png", bytes: 0 };
  // Só os bem formados, sem repetir o caminho; campo a mais não passa.
  devolve = [a, { ...a, nome: "de novo" }, null, "x", { caminho: "", nome: "sem caminho", bytes: 1 }, { caminho: "/tmp/c", nome: "", bytes: 1 }, { caminho: "/tmp/d", nome: "d", bytes: -1 }, { caminho: "/tmp/e", nome: "e", bytes: Number.NaN }, { caminho: "/tmp/f", nome: "f", bytes: "10" }, { caminho: 7, nome: "g", bytes: 1 }, { ...b, extra: "não passa" }];
  assert.deepEqual(cuida.daVez("c1"), [a, b]);
  // Até o limite do app, mesmo que o recurso guarde mais.
  devolve = Array.from({ length: 14 }, (_, i) => ({ caminho: `/tmp/${i}`, nome: `${i}`, bytes: 1 }));
  assert.equal(cuida.daVez("c1").length, 10);
  for (const torto of [null, undefined, "lista", 7, {}]) { devolve = torto; assert.deepEqual(cuida.daVez("c1"), [], JSON.stringify(torto)); }
  // O recurso que lança: nada entra, a mensagem segue, e o motivo fica no registro.
  assert.equal(cuida.chegaram("c1", [a], 0), false);
  cuida.sairam("c1");
  cuida.voltaram("c1", [a]);
  assert.deepEqual(logs, ["[recurso anexos] arquivos.chegaram lançou: quebrei ao receber", "[recurso anexos] arquivos.sairam lançou: quebrei ao sair", "[recurso anexos] arquivos.voltaram lançou: quebrei ao voltar"]);
  const outra = conversa();
  outra.g.ligar(outra.app);
  outra.g.doRecurso("anexos").cuidarDosArquivos({ chegaram() {}, daVez: () => { throw new Error("quebrei ao listar"); }, sairam() {}, voltaram() {} });
  assert.deepEqual(outra.g.quemCuidaDosArquivos().daVez("c1"), [], "a mensagem sai sem arquivo");
  assert.deepEqual(outra.logs, ["[recurso anexos] arquivos.daVez lançou: quebrei ao listar"]);
});

test("arquivos da mensagem: com mais de um inscrito vale o primeiro; desmontado, a caixa repinta e passa ao próximo", () => {
  const { g, app, feito } = conversa();
  g.ligar(app);
  const quem = (nome) => ({ chegaram() {}, daVez: () => [{ caminho: `/tmp/${nome}`, nome, bytes: 1 }], sairam() {}, voltaram() {} });
  g.doRecurso("aa").cuidarDosArquivos(quem("do-aa"));
  g.doRecurso("bb").cuidarDosArquivos(quem("do-bb"));
  assert.deepEqual(g.quemCuidaDosArquivos().daVez("c1").map((x) => x.nome), ["do-aa"]);
  feito.length = 0;
  g.soltar("aa");
  assert.deepEqual(feito, ["repintou"], "quem cuidava saiu: a caixa repinta, e o clipe acompanha");
  assert.deepEqual(g.quemCuidaDosArquivos().daVez("c1").map((x) => x.nome), ["do-bb"]);
  g.soltar("bb");
  assert.equal(g.quemCuidaDosArquivos(), null);
});

test("avisar: uma linha na conversa aberta; texto vazio, o que não é texto e conversa que não é desta janela não passam", () => {
  const { g, app, feito } = conversa();
  const c = g.doRecurso("anexos");
  assert.equal(c.avisar("c1", "antes de a conversa se apresentar"), false);
  g.ligar(app);
  assert.equal(c.avisar("c1", "  a.mov tem mais de 30 MB e ficou de fora.  "), true);
  assert.equal(c.avisar("c2", "conversa que não está aberta"), false);
  for (const [conversa, texto] of [["c1", ""], ["c1", "   "], ["c1", 7], [7, "oi"], [undefined, "oi"], ["c1", null]]) assert.equal(c.avisar(conversa, texto), false);
  assert.deepEqual(feito, ["aviso:c1:a.mov tem mais de 30 MB e ficou de fora.", "aviso:c2:conversa que não está aberta"]);
});

test("acima da caixa: os blocos ficam em ordem do id do recurso, monte quem montar primeiro", async () => {
  assert.equal(lugarAcimaDaCaixa([], "fila"), 0);
  // Os arquivos que esperam ficam acima da fila, como eram quando os dois moravam no app, nas duas ordens de montagem.
  assert.equal(lugarAcimaDaCaixa(["fila"], "anexos"), 0);
  assert.equal(lugarAcimaDaCaixa(["anexos"], "fila"), 1);
  assert.equal(lugarAcimaDaCaixa(["anexos", "fila"], "baixar-midia"), 1);
  assert.equal(lugarAcimaDaCaixa(["anexos", "fila"], "sugestoes"), 2);
  // Montar de novo o mesmo (o bloco antigo já saiu) cai no mesmo lugar.
  assert.equal(lugarAcimaDaCaixa(["fila"], "fila"), 1);
  const fs = await import("node:fs");
  const r = fs.readFileSync(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8");
  assert.match(r, /acimaDaCaixaEl\.insertBefore\(div, blocos\[lugarAcimaDaCaixa\(blocos\.map\(\(b\) => b\.dataset\["recurso"\] \?\? ""\), recurso\)\] \?\? null\);/);
  assert.doesNotMatch(r, /acimaDaCaixaEl\.append\(/, "o bloco não entra mais no fim, por ordem de chegada");
});
