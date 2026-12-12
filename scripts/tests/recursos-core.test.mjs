// Recursos do app, parte pura do processo principal (src/main/recursos/recursos-core.ts): o recurso.json, o que o
// código de um recurso declara no `ativar`, o despacho do canal `recurso:invoke` e quem ativar ou encerrar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const m = createRequire(import.meta.url)("../../dist/main/recursos/recursos-core.js");
const lanca = (f, frase) => assert.rejects(f, (e) => { assert.match(e.message, frase); return true; });
const MANIFESTO = { id: "baixar-midia", api: 1, rotulo: "Baixar vídeo e áudio", descricao: "Um ⬇ na barra do Navegador.", versao: "0.1.0" };

test("recurso.json: aceita o manifesto inteiro e diz o que falta em cada recusa", () => {
  assert.deepEqual(m.parseManifesto({ ...MANIFESTO, rotulo: "  Baixar vídeo e áudio  ", outro: 1 }), { ok: true, manifesto: MANIFESTO }, "apara os textos e larga o que não conhece");
  const casos = [
    [null, /tem de ser um objeto/], [[], /tem de ser um objeto/], ["x", /tem de ser um objeto/],
    [{ ...MANIFESTO, id: "Baixar" }, /"id" em minúsculas/], [{ ...MANIFESTO, id: "a" }, /"id" em minúsculas/], [{ ...MANIFESTO, id: "../fora" }, /"id" em minúsculas/], [{ ...MANIFESTO, id: 7 }, /"id" em minúsculas/],
    [{ ...MANIFESTO, api: 2 }, /"api" tem de ser 1 .* veio 2/], [{ ...MANIFESTO, api: "1" }, /"api" tem de ser 1/], [{ ...MANIFESTO, api: undefined }, /"api" tem de ser 1/],
    [{ ...MANIFESTO, rotulo: "" }, /falta "rotulo"/], [{ ...MANIFESTO, rotulo: "x".repeat(61) }, /falta "rotulo"/],
    [{ ...MANIFESTO, descricao: "   " }, /falta "descricao"/], [{ ...MANIFESTO, descricao: "x".repeat(301) }, /falta "descricao"/],
    [{ ...MANIFESTO, versao: 1 }, /falta "versao"/],
  ];
  for (const [raw, frase] of casos) { const r = m.parseManifesto(raw); assert.equal(r.ok, false, JSON.stringify(raw)); assert.match(r.erro, frase); }
});

test("registro: canais e inscrições só durante o ativar, com nome e tipos conferidos", () => {
  const r = m.criarRegistroDeRecurso();
  const h = async () => 1;
  r.canal("baixar", h);
  assert.equal(r.handler("baixar"), h);
  assert.equal(r.handler("constructor"), undefined, "nada herdado vira canal");
  assert.throws(() => r.canal("baixar", h), /registrado duas vezes/);
  for (const nome of ["", "Baixar", "a:b", "../x", "__proto__", 7, undefined]) assert.throws(() => r.canal(nome, h), /nome de canal inválido/);
  assert.throws(() => r.canal("outro"), /falta o handler/);
  for (const tipos of [[], ["other"], ["media", "script"], "media", undefined]) assert.throws(() => r.aoResponder(tipos, () => {}), /tipos aceitos: media, xhr/);
  assert.throws(() => r.aoResponder(["media"]), /falta o ouvinte/);
  assert.throws(() => r.aoNavegar(), /falta o ouvinte/);
  assert.throws(() => r.aoFechar("x"), /falta o ouvinte/);
  assert.deepEqual(r.tipos(), []);
  r.aoResponder(["xhr"], () => {});
  assert.deepEqual(r.tipos(), ["xhr"]);
  r.aoResponder(["xhr", "media"], () => {});
  assert.deepEqual(r.tipos(), ["media", "xhr"]);
  r.fechar();
  assert.throws(() => r.canal("tarde", h), /só pode ser chamado durante o ativar/);
  assert.throws(() => r.aoResponder(["media"], () => {}), /só pode ser chamado durante o ativar/);
  assert.throws(() => r.aoNavegar(() => {}), /só pode ser chamado durante o ativar/);
  assert.throws(() => r.aoFechar(() => {}), /só pode ser chamado durante o ativar/);
  assert.deepEqual(r.nomes(), ["baixar"]);
});

test("registro: cada resposta vai só a quem pediu o tipo dela, e o ouvinte que lança não cala os outros", () => {
  const r = m.criarRegistroDeRecurso();
  const visto = [], erros = [];
  r.aoResponder(["media"], (x) => { visto.push(`a:${x.url}`); });
  r.aoResponder(["xhr"], () => { throw new Error("quebrou"); });
  r.aoResponder(["media", "xhr"], (x) => { visto.push(`c:${x.url}`); });
  r.aoNavegar(() => { throw new Error("navegar quebrou"); });
  r.aoNavegar((a) => { visto.push(`nav:${a.maquina}:${a.aba}`); });
  r.aoFechar((a) => { visto.push(`fim:${a.aba}`); });
  r.fechar();
  const resp = (tipo, url) => ({ maquina: "pod", aba: 3, url, status: 200, tipo, cabecalhos: {}, pagina: null });
  r.entregarResposta(resp("media", "v"), (e) => erros.push(e.message));
  r.entregarResposta(resp("xhr", "x"), (e) => erros.push(e.message));
  r.entregarNavegou({ maquina: "pod", aba: 3 }, (e) => erros.push(e.message));
  r.entregarFechou({ maquina: "pod", aba: 3 }, (e) => erros.push(e.message));
  assert.deepEqual(visto, ["a:v", "c:v", "c:x", "nav:pod:3", "fim:3"]);
  assert.deepEqual(erros, ["quebrou", "navegar quebrou"]);
});

test("recurso:invoke: recusa payload torto, recurso que o app não tem, desligado, que não carregou e canal desconhecido", async () => {
  const registro = m.criarRegistroDeRecurso();
  const visto = [];
  registro.canal("eco", async (ctx, p) => { visto.push([ctx, p]); return p; });
  registro.canal("quebra", async () => { throw new Error("o handler recusou"); });
  registro.fechar();
  const estados = new Map([["ativo", { kind: "ativo", registro }], ["parado", { kind: "desligado" }], ["torto", { kind: "falhou" }]]);
  const de = (id) => estados.get(id);
  for (const torto of [undefined, null, "eco", 7, [], ["ativo", "eco"]]) await lanca(() => m.despacharRecursoInvoke(de, "pod", torto), /payload inválido/);
  for (const recurso of [undefined, 7, "", "Ativo", "../ativo", "__proto__", { toString: () => "ativo" }]) await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso, nome: "eco" }), /id de recurso inválido/);
  for (const nome of [undefined, 7, "", "Eco", "eco:x", "__proto__"]) await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "ativo", nome }), /nome de canal inválido/);
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "outro", nome: "eco" }), new RegExp(`^${m.ERRO_RECURSO_DESCONHECIDO}$`));
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "constructor", nome: "eco" }), new RegExp(`^${m.ERRO_RECURSO_DESCONHECIDO}$`));
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "parado", nome: "eco" }), /está desligado \(Configurações › Recursos\)/);
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "torto", nome: "eco" }), /não carregou/);
  for (const nome of ["outro", "constructor", "ec"]) await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "ativo", nome }), new RegExp(`o recurso ativo não tem o canal "${nome}"`));
  assert.deepEqual(visto, [], "nenhuma recusa chegou a um handler");
  // A máquina é a de quem chamou, mesmo que o payload traga outra; o payload vai cru e a resposta volta como veio.
  assert.deepEqual(await m.despacharRecursoInvoke(de, "pod-da-janela", { recurso: "ativo", nome: "eco", payload: { maquina: "outra", a: [1] }, maquina: "outra" }), { maquina: "outra", a: [1] });
  assert.equal(await m.despacharRecursoInvoke(de, "pod-da-janela", { recurso: "ativo", nome: "eco" }), undefined);
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "ativo", nome: "quebra" }), /^o handler recusou$/);
  assert.deepEqual(visto, [[{ maquina: "pod-da-janela" }, { maquina: "outra", a: [1] }], [{ maquina: "pod-da-janela" }, undefined]]);
});

test("quem ativar e quem encerrar: só o que o app leva, e o que já foi tentado não é tentado de novo sozinho", () => {
  assert.deepEqual(m.decidirRecursos([], ["a"], []), { ativar: [], encerrar: [] }, "ligado em outro app, este não leva");
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], [], []), { ativar: [], encerrar: [] }, "vem desligado");
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], ["bb", "zz"], []), { ativar: ["bb"], encerrar: [] });
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], ["bb"], ["bb"]), { ativar: [], encerrar: [] }, "ativo ou falhou: fica como está");
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], ["aa"], ["bb"]), { ativar: ["aa"], encerrar: ["bb"] });
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], [], ["aa", "bb"]), { ativar: [], encerrar: ["aa", "bb"] });
});

test("mostrar arquivo: só o que está dentro das pastas do recurso", () => {
  const pastas = ["/Users/ana/Downloads", "/Users/ana/Library/app/recursos/x/"];
  assert.equal(m.dentroDe("/Users/ana/Downloads/a.mp4", pastas, "/"), true);
  assert.equal(m.dentroDe("/Users/ana/Library/app/recursos/x/a/b.txt", pastas, "/"), true);
  assert.equal(m.dentroDe("/Users/ana/Downloads", pastas, "/"), false, "a própria pasta não é um arquivo dentro dela");
  assert.equal(m.dentroDe("/Users/ana/Downloads-outra/a.mp4", pastas, "/"), false, "prefixo do nome não é estar dentro");
  assert.equal(m.dentroDe("/Users/ana/.ssh/id_rsa", pastas, "/"), false);
  assert.equal(m.dentroDe("/qualquer", [""], "/"), false, "pasta vazia não libera o disco inteiro");
  assert.equal(m.dentroDe("C:\\Users\\ana\\Downloads\\a.mp4", ["C:\\Users\\ana\\Downloads"], "\\"), true);
});
