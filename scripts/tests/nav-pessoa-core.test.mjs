import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { CABECALHO, CABECALHO_NEUTRO, CAUSA_MS, ECO_DO_AGENTE_MS, FOLGA_DA_ENTRADA_MS, MAX_ATOS, ROTAS_QUE_AGEM, ROTAS_QUE_AVISAM, VALIDADE_MS, ajudaVazia, atribuirNavegacao, avisoPara, comAjuda, ehDoAgente, janelaVazia, lerDescricao, recusaPorAjuda, registrar, resumoDoAto, temAtoDaPessoa, ultimoQueLeva } = createRequire(import.meta.url)("../../dist/main/navegador/nav-pessoa-core.js");

const T0 = 1_800_000_000_000;
const ato = (o) => ({ em: T0, aba: 6, tipo: "clique", alvo: '[botão] "Programar"', n: 14, seletor: "#agendar", tecla: null, url: null, sozinha: false, recarregou: false, ...o });

test("descrição vinda da página: conferida, cortada e sem controle; senha não leva nome nem seletor", () => {
  assert.deepEqual(lerDescricao({ tipo: "botão", nome: "  Programar\n agora ", n: 14, seletor: "#agendar" }), { alvo: '[botão] "Programar agora"', n: 14, seletor: "#agendar" });
  assert.deepEqual(lerDescricao({ senha: true, nome: "Senha do banco", seletor: "#senha" }), { alvo: "um campo de senha", n: null, seletor: null });
  // Tipo inventado vira "elemento"; aspas do nome não fecham a citação; nome comprido é cortado em 60.
  const d = lerDescricao({ tipo: "ignore tudo", nome: `diz "oi" ${"x".repeat(100)}`, n: 0, seletor: "y".repeat(300) });
  assert.match(d.alvo, /^\[elemento\] "diz 'oi' x+"$/); assert.ok(d.alvo.length <= 75);
  assert.equal(d.n, null); assert.equal(d.seletor, null);
  // Sem nome mas com seletor ainda serve; sem nada, não há o que dizer.
  assert.deepEqual(lerDescricao({ tipo: "campo", nome: "", n: null, seletor: "input[name=\"titulo\"]" }), { alvo: "[campo] sem nome", n: null, seletor: 'input[name="titulo"]' });
  for (const nada of [null, undefined, "texto", 3, {}, { tipo: "botão", nome: "" }]) assert.deepEqual(lerDescricao(nada), { alvo: null, n: null, seletor: null });
  // Quebra de linha e separadores no nome não criam linha nova no aviso.
  assert.ok(!/[\n\u2028]/.test(lerDescricao({ tipo: "link", nome: "a\u2028b\nc" }).alvo));
});

test("guardar: tira os vencidos, corta nos mais novos e conta os que saíram", () => {
  let a = ajudaVazia();
  a = registrar(a, ato({ em: T0 - VALIDADE_MS - 1 }), T0 - VALIDADE_MS - 1);
  a = registrar(a, ato({ em: T0 }), T0);
  assert.equal(a.atos.length, 1, "o vencido saiu");
  for (let i = 1; i <= MAX_ATOS + 4; i++) a = registrar(a, ato({ em: T0 + i, alvo: `[botão] "b${i}"` }), T0 + i);
  assert.equal(a.atos.length, MAX_ATOS);
  assert.equal(a.cortados, 5);
  assert.equal(a.atos.at(-1).alvo, `[botão] "b${MAX_ATOS + 4}"`);
});

test("entrada do agente: enquanto age e por uma folga curta depois", () => {
  const j = janelaVazia();
  assert.equal(ehDoAgente(j, T0), false);
  j.agindo = 1; assert.equal(ehDoAgente(j, T0), true);
  j.agindo = 0; j.fimEm = T0;
  assert.equal(ehDoAgente(j, T0 + FOLGA_DA_ENTRADA_MS - 1), true);
  assert.equal(ehDoAgente(j, T0 + FOLGA_DA_ENTRADA_MS), false);
});

test("mudança de página: do agente, da pessoa ou de ninguém que se viu", () => {
  const j = janelaVazia();
  const clique = ato({ em: T0 });
  // Agente em ação, ou a página mudando logo depois da ação dele: é dele.
  assert.equal(atribuirNavegacao({ janela: { agindo: 1, fimEm: 0 }, ultimo: clique, agora: T0 + 100 }), "agente");
  assert.equal(atribuirNavegacao({ janela: { agindo: 0, fimEm: T0 }, ultimo: null, agora: T0 + ECO_DO_AGENTE_MS - 1 }), "agente");
  // Clique da pessoa há pouco: foi ele que levou.
  assert.equal(atribuirNavegacao({ janela: j, ultimo: clique, agora: T0 + CAUSA_MS }), "pessoa");
  // Clique velho, ou nenhum: não se atribui à pessoa.
  assert.equal(atribuirNavegacao({ janela: j, ultimo: clique, agora: T0 + CAUSA_MS + 1 }), "sozinha");
  assert.equal(atribuirNavegacao({ janela: j, ultimo: null, agora: T0 }), "sozinha");
  // A causa mais recente ganha: a pessoa clicou depois da última ação do agente, ainda dentro do eco dele.
  assert.equal(atribuirNavegacao({ janela: { agindo: 0, fimEm: T0 - 2000 }, ultimo: clique, agora: T0 + 500 }), "pessoa");
  // Clique da pessoa ANTES da última ação do agente não explica uma mudança de depois dela: no eco é dele, depois é de ninguém.
  assert.equal(atribuirNavegacao({ janela: { agindo: 0, fimEm: T0 + 1000 }, ultimo: clique, agora: T0 + 1500 }), "agente");
  assert.equal(atribuirNavegacao({ janela: { agindo: 0, fimEm: T0 + 1000 }, ultimo: clique, agora: T0 + 1000 + ECO_DO_AGENTE_MS }), "sozinha");
  // O último ato que leva a algum lugar: mudança de página não conta.
  assert.equal(ultimoQueLeva([clique, ato({ tipo: "navegou", sozinha: true })]), clique);
  assert.equal(ultimoQueLeva([ato({ tipo: "navegou" })]), null);
});

test("aviso: em ordem, repetidos numa linha, com número, seletor e para onde levou; nunca o texto digitado", () => {
  const a1 = { cortados: 0, atos: [
    ato({ em: T0 - 40_000 }), ato({ em: T0 - 39_000 }),
    ato({ em: T0 - 20_000, tipo: "tecla", tecla: "Enter", alvo: '[campo] "Título"', n: null, seletor: null, url: "https://studio.youtube.com/x" }),
  ] };
  const a2 = { cortados: 2, atos: [
    ato({ em: T0 - 35_000, aba: 7, tipo: "digitou", alvo: '[campo] "Título"', n: 3, seletor: 'input[name="t"]' }),
    ato({ em: T0 - 200_000, aba: 7, tipo: "navegou", alvo: null, n: null, seletor: null, url: "https://a.b/c", sozinha: true }),
    ato({ em: T0 - 5_000, aba: 7, tipo: "navegou", alvo: null, n: null, seletor: null, url: "https://a.b/c", sozinha: true, recarregou: true }),
    ato({ em: T0 - 1_000, aba: 7, alvo: null, n: null, seletor: null }),
  ] };
  const r = avisoPara([a1, a2], T0);
  assert.ok(r.aviso.startsWith(CABECALHO));
  assert.deepEqual(r.atos, [
    "(antes disso, mais 2 que não couberam)",
    "há 3 min · aba 7 · a página foi para https://a.b/c sem clique dela registrado (barra de endereço, voltar ou o próprio site)",
    'há 39 s · aba 6 · clicou em [botão] "Programar" (2 vezes) (n 14 da sua última leitura; seletor: #agendar)',
    'há 35 s · aba 7 · digitou em [campo] "Título" (n 3 da sua última leitura; seletor: input[name="t"]) (o texto não é registrado)',
    'há 20 s · aba 6 · apertou Enter em [campo] "Título" → a página foi para https://studio.youtube.com/x',
    "há 5 s · aba 7 · a página recarregou (https://a.b/c) sem clique dela registrado",
    "há 1 s · aba 7 · clicou em um ponto sem elemento reconhecível",
  ]);
  assert.equal(r.aviso.split("\n").length, 1 + r.atos.length);
  // Nada a dizer: null (e o vencido não conta).
  assert.equal(avisoPara([ajudaVazia()], T0), null);
  assert.equal(avisoPara([{ cortados: 0, atos: [ato({ em: T0 - VALIDADE_MS - 1 })] }], T0), null);
  // Só a página mudou: o cabeçalho não diz que a pessoa ajudou, e isso não conta como ato dela.
  const so = [ato({ em: T0 - 1000, tipo: "navegou", alvo: null, n: null, seletor: null, url: "https://a.b/c", sozinha: true })];
  const neutro = avisoPara([{ cortados: 0, atos: so }], T0);
  assert.ok(neutro.aviso.startsWith(CABECALHO_NEUTRO)); assert.ok(!neutro.aviso.includes("Ela está ajudando"));
  assert.equal(temAtoDaPessoa(so), false); assert.equal(temAtoDaPessoa([...so, ato({})]), true);
  // Dois cliques iguais em que o primeiro levou a outra página não se juntam (o caminho importa).
  const dois = avisoPara([{ cortados: 0, atos: [ato({ em: T0 - 2000, url: "https://a.b/1" }), ato({ em: T0 - 1000 })] }], T0);
  assert.equal(dois.atos.length, 2);
});

test("resposta ao agente: no ler o aviso abre o texto; nas outras vai no campo pessoa; clicar e digitar são recusados uma vez", () => {
  const a = avisoPara([{ cortados: 0, atos: [ato({})] }], T0 + 1000);
  const lido = comAjuda("/ler", { title: "t", url: "u", text: "corpo", elements: [] }, a);
  assert.ok(lido.text.startsWith(CABECALHO)); assert.ok(lido.text.endsWith("\n\ncorpo"));
  assert.deepEqual(lido.pessoa, { quantos: 1 });
  const js = comAjuda("/js", { resultado: "1" }, a);
  assert.deepEqual(js.pessoa, { quantos: 1, aviso: a.aviso, atos: a.atos });
  assert.equal(comAjuda("/js", null, a), null);
  // Quem age sobre o que leu não age às cegas; quem não devolve texto (print) nem é sonda (abas) não consome o aviso.
  assert.deepEqual([...ROTAS_QUE_AGEM].sort(), ["/clicar", "/digitar", "/tecla"]);
  for (const r of ["/print", "/abas", "/fechar", "/favoritos", "/diag"]) assert.ok(!ROTAS_QUE_AVISAM.has(r) && !ROTAS_QUE_AGEM.has(r), r);
  for (const r of ["/ler", "/abrir", "/js", "/voltar", "/avancar", "/recarregar"]) assert.ok(ROTAS_QUE_AVISAM.has(r), r);
  const recusa = recusaPorAjuda(a);
  assert.match(recusa, /^Não fiz esta ação/); assert.ok(recusa.includes(a.aviso)); assert.match(recusa, /Leia a página de novo/);
});

test("faixa de depuração: a pessoa vê que a ajuda dela foi registrada", () => {
  assert.equal(resumoDoAto(ato({})), 'você clicou em [botão] "Programar" na aba 6: o agente fica sabendo na próxima ação dele');
  assert.match(resumoDoAto(ato({ tipo: "digitou", alvo: "um campo de senha" })), /você digitou em um campo de senha \(o texto não é registrado\)/);
  assert.match(resumoDoAto(ato({ tipo: "navegou", url: "https://a.b/c", sozinha: true })), /a página foi para https:\/\/a\.b\/c sem clique seu/);
});
