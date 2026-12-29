// O cartão "Tema personalizado" de Configurações › Aparência (src/renderer/lib/tema-personalizado-core.ts): quando os
// campos aparecem, o que cada mudança manda ao processo principal e o que se faz com um texto colado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { temaInicial, textoDoTema } = require("../../dist/shared/tema.js");
const V = await import("../../dist/renderer/lib/tema-personalizado-core.js");
const ler = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

const ROSA = { nome: "Rosa claro", destaque: "#d6336c", fundo: "#fff5f8", texto: "#2b1a21", lateral: "#fde7ef", contraste: 0.5, fonte: "padrao" };
const estado = (o = {}) => ({ liberado: true, ligado: true, incluido: false, pelaMaquina: false, logado: true, aVenda: null, tema: null, escolhido: false, suspenso: false, desfazer: false, escuro: false, ...o });
const EM_USO = estado({ tema: ROSA, escolhido: true });

test("a seção aparece com o adicional e o módulo ligado, já com o tema da tela nos campos", () => {
  const v = V.vistaDoTema(estado({ escuro: true }));
  assert.deepEqual([v.opcao, v.emUso, v.cartao, v.selo.texto, v.ajustes], [true, false, "editar", "Fora de uso", ""]);
  assert.deepEqual(v.tema, temaInicial(true)); assert.match(v.frase, /^Mude um campo, ou escolha Personalizado/);
  for (const e of [null, estado({ liberado: false }), estado({ ligado: false }), estado({ liberado: false, tema: ROSA })]) { const x = V.vistaDoTema(e); assert.deepEqual([x.opcao, x.cartao, x.frase], [false, null, ""], JSON.stringify(e)); }
});

test("em uso, guardado e o que o app precisou corrigir", () => {
  const uso = V.vistaDoTema(EM_USO);
  assert.deepEqual([uso.emUso, uso.selo], [true, { texto: "Em uso", classe: "pill-on" }]); assert.match(uso.frase, /em todas as janelas do app/); assert.equal(uso.tema, ROSA);
  assert.deepEqual([V.vistaDoTema(estado({ tema: ROSA })).selo.texto, V.vistaDoTema(estado({ tema: ROSA })).emUso], ["Guardado", false]);
  assert.match(V.vistaDoTema(estado({ tema: { ...ROSA, texto: "#fff5f8" }, escolhido: true })).ajustes, /^O app ajustou o texto, para ele se ler sobre o fundo\.$/);
});

test("sem poder mudar por aqui, quem tem um tema vê o que está valendo, onde resolver e a volta; nunca um campo que recusa", () => {
  const sem = { ...EM_USO, liberado: false };
  const suspenso = V.vistaDoTema({ ...sem, suspenso: true });
  assert.deepEqual([suspenso.cartao, suspenso.opcao, suspenso.emUso], ["guardado", false, false]); assert.match(suspenso.frase, /o app voltou ao tema dele e guardou o "Rosa claro", que volta sozinho com a assinatura/);
  const semModulo = V.vistaDoTema({ ...EM_USO, ligado: false });
  assert.deepEqual([semModulo.cartao, semModulo.opcao], ["guardado", true]); assert.match(semModulo.frase, /ligue o módulo Tema pelo chat nesta máquina, em Módulos › Adicionais/);
  assert.match(V.vistaDoTema(sem).frase, /falta o adicional Tema pelo chat; voltar ao tema do app sempre dá/);
});

test("cada mudança: em uso vai só o campo; fora de uso vai o tema que a tela mostra, com a mudança por cima", () => {
  assert.deepEqual(V.pedidoDaMudanca(EM_USO, { fundo: "#ffffff" }, 7), { parcial: { fundo: "#ffffff" }, gesto: 7 });
  assert.deepEqual(V.pedidoDaMudanca(estado({ tema: ROSA }), { fundo: "#ffffff" }), { parcial: { ...ROSA, fundo: "#ffffff" } });
  assert.deepEqual(V.pedidoDaMudanca(estado(), { destaque: "#d6336c" }), { parcial: { ...temaInicial(false), destaque: "#d6336c" } });
  const depois = V.aposMudanca(estado({ tema: ROSA }), { nome: "Outro" });
  assert.deepEqual([depois.tema, depois.escolhido, depois.suspenso], [{ ...ROSA, nome: "Outro" }, true, false]);
  // Arrastar a cor manda dezenas: o que espera vira um pedido só, com o último valor de cada campo.
  const soma = V.somarPedidos(V.somarPedidos(null, { parcial: { fundo: "#111111", nome: "A" }, gesto: 1 }), { parcial: { fundo: "#222222" }, gesto: 2 });
  assert.deepEqual(soma, { parcial: { fundo: "#222222", nome: "A" }, gesto: 2 });
});

test("colar: o tema copiado daqui ou da conversa; o que veio certo vale, e o resto é dito", () => {
  assert.deepEqual(V.lerColado(textoDoTema(ROSA)), { acao: "usar", parcial: ROSA, aviso: "" });
  assert.deepEqual(V.lerColado("Pronto:\n```tema\n{\"padrao\":true}\n```"), { acao: "padrao" });
  assert.deepEqual(V.lerColado('{"fundo":"#fff","destaque":"rosa"}'), { acao: "usar", parcial: { fundo: "#ffffff" }, aviso: "Usei o que estava certo. Ficou de fora: destaque: use uma cor no formato #rrggbb." });
  assert.deepEqual(V.lerColado("  "), { acao: "nada", aviso: "Cole um tema no campo acima." }); assert.deepEqual(V.lerColado("{}"), { acao: "nada", aviso: "Isto não tem nenhum campo de tema." });
  assert.deepEqual(V.lerColado("deixe rosa"), { acao: "nada", aviso: "Não deu para usar: não é um JSON válido." });
});

test("a tela: a opção e o lugar do cartão nascem escondidos, e só o app que muda de tema liga a seção", () => {
  const html = ler("src/renderer/index.html"), r = ler("src/renderer/renderer.ts"), t = ler("src/renderer/configuracoes/tema-personalizado.ts");
  assert.match(html, /<button type="button" role="radio" data-tema="personalizado" hidden>Personalizado<\/button>/); assert.match(html, /<div id="tema-personalizado" hidden><\/div>/);
  assert.match(r, /if \(temTema\(caps\)\) ligarTema\(\);/); assert.match(r, /pintarEscolhaDoTema\(\);\s*rethemeTerminals\(\);/, "os terminais leem o claro ou escuro da janela depois de ele mudar");
  assert.match(ler("src/renderer/configuracoes/configuracoes.ts"), /if \(tema === "personalizado"\) \{ void usarTema\(true\); return; \}/, "Personalizado não é um valor da configuração de claro ou escuro");
  assert.match(t, /window\.meuBot\.on\("tema:changed"/); assert.match(t, /window\.meuBot\.on\("conta:changed"/); assert.match(t, /window\.meuBot\.on\("license:changed", \(\) => \{ void relerTema\(true\); \}\);/);
  assert.match(t, /if \(ev\.key === "Enter"\) \{ ev\.preventDefault\(\); i\.blur\(\); \}/, "Enter num campo não salva e fecha as Configurações");
});
