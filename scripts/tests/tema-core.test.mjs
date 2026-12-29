// O tema que a pessoa pede na conversa (src/shared/tema.ts): o que se aceita, a paleta que sai dele e o CSS das janelas.
// O que chega vem do agente ou de um texto colado, então duas coisas precisam ser verdade sempre: o app continua legível
// com qualquer combinação de cores, e nada além de cor e fonte da lista entra no CSS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const T = require("../../dist/shared/tema.js");
const css = readFileSync(new URL("../../src/renderer/tokens.css", import.meta.url), "utf8");

const ROSA = { nome: "Rosa claro", destaque: "#d6336c", fundo: "#fff5f8", texto: "#2b1a21", lateral: "#fde7ef", contraste: 0.5, fonte: "padrao" };
const com = (o) => ({ ...ROSA, ...o });
const bloco = (json) => "```tema\n" + json + "\n```";
/** As cores `#rrggbb` de um bloco de tokens.css, a partir do texto que o abre. */
const coresDe = (abre) => { const i = css.indexOf(abre), trecho = css.slice(i, css.indexOf("}", i)); return Object.fromEntries([...trecho.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]])); };
const CLARO = coresDe(":root {"), ESCURO = { ...CLARO, ...coresDe("@media (prefers-color-scheme: dark)") };
const canais = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const distancia = (a, b) => Math.max(...canais(a).map((c, i) => Math.abs(c - canais(b)[i])));

test("cor: com ou sem #, três ou seis dígitos; o resto não é cor", () => {
  for (const [v, r] of [["#D6336C", "#d6336c"], ["d6336c", "#d6336c"], [" #f0a ", "#ff00aa"], ["f0a", "#ff00aa"]]) assert.equal(T.corValida(v), r, v);
  for (const v of ["", "rosa", "pink", "#12345", "#1234567", "#ff00aa80", "rgb(255,0,0)", "url(x)", "#ggg", 123, null, undefined, {}, ["#ffffff"]]) assert.equal(T.corValida(v), null, String(v));
});

test("ler um tema: campos, apelidos e limites; nunca estoura", () => {
  assert.deepEqual(T.lerTema(ROSA), { parcial: ROSA, padrao: false, erros: [] });
  assert.deepEqual(T.lerTema({ name: "Pink", accent: "#D6336C", background: "fff", text: "#000", sidebar: "#eee", contrast: 0.333, font: "serif" }),
    { parcial: { nome: "Pink", destaque: "#d6336c", fundo: "#ffffff", texto: "#000000", lateral: "#eeeeee", contraste: 0.33, fonte: "serifa" }, padrao: false, erros: [] });
  for (const [f, r] of [["Padrão", "padrao"], ["default", "padrao"], ["system", "padrao"], ["sistema", "padrao"], ["SERIFA", "serifa"], ["monospace", "mono"]]) assert.equal(T.lerTema({ fonte: f }).parcial.fonte, r, f);
  assert.deepEqual(T.lerTema({ padrao: true }), { parcial: {}, padrao: true, erros: [] });
  assert.deepEqual(T.lerTema({ nome: "  Noite\n\tde   verão " }).parcial, { nome: "Noite de verão" });
  assert.equal(T.lerTema({ nome: "a".repeat(90) }).parcial.nome.length, T.NOME_MAX);

  // O que não confere vira frase, e o que confere continua valendo.
  const ruim = T.lerTema({ destaque: "rosa", fundo: "#fff5f8", contraste: 2, fonte: "Comic Sans", nome: "   ", css: "body{}", padrao: "sim" });
  assert.deepEqual(ruim.parcial, { fundo: "#fff5f8" }); assert.equal(ruim.padrao, false);
  assert.deepEqual([...ruim.erros].sort(), ["contraste: use um número de 0 a 1", "css: campo desconhecido", "destaque: use uma cor no formato #rrggbb", "fonte: use padrao, serifa, mono", "nome: use um texto curto", "padrao: use true para voltar ao tema do app"]);
  assert.ok(T.lerTema({ ["x".repeat(500)]: 1 }).erros[0].length < 60, "o campo desconhecido não enche a tela");
  for (const v of [null, undefined, "rosa", 7, [], [ROSA], () => 1]) { const r = T.lerTema(v); assert.deepEqual(r.parcial, {}); assert.match(r.erros[0], /^o tema precisa ser um objeto JSON/); }
});

test("o tema guardado só vale inteiro", () => {
  assert.deepEqual(T.normalizarTema(ROSA), ROSA);
  const { nome, contraste, fonte, ...cores } = ROSA;
  assert.deepEqual(T.normalizarTema(cores), { ...cores, nome: T.NOME_PADRAO, contraste: 0.5, fonte: "padrao" });
  for (const campo of T.CORES_DO_TEMA) { assert.equal(T.normalizarTema(com({ [campo]: "rosa" })), null, campo); const sem = { ...ROSA }; delete sem[campo]; assert.equal(T.normalizarTema(sem), null, campo); }
  for (const v of [null, undefined, "", 1, []]) assert.equal(T.normalizarTema(v), null);
});

test("mesclar, comparar e o texto de copiar, que volta inteiro ao ser colado", () => {
  assert.deepEqual(T.mesclarTema(ROSA, { fundo: "#ffffff", destaque: undefined }), com({ fundo: "#ffffff" }));
  assert.ok(T.mesmoTema(ROSA, { ...ROSA })); assert.ok(!T.mesmoTema(ROSA, com({ contraste: 0.51 }))); assert.ok(!T.mesmoTema(ROSA, null)); assert.ok(T.mesmoTema(null, null));
  assert.equal(T.textoDoTema(ROSA), '{"nome":"Rosa claro","destaque":"#d6336c","fundo":"#fff5f8","texto":"#2b1a21","lateral":"#fde7ef","contraste":0.5,"fonte":"padrao"}');
  assert.deepEqual(T.lerTemaDeTexto(T.textoDoTema(ROSA)).parcial, ROSA);
  assert.deepEqual(T.lerTemaDeTexto(bloco(T.textoDoTema(ROSA))).parcial, ROSA);
});

test("os blocos de tema de uma resposta: só os fechados, e no texto colado vale o último", () => {
  const um = '{"destaque":"#111111"}', dois = '{"destaque":"#222222"}';
  assert.deepEqual(T.blocosDeTema(`Pronto:\n\n${bloco(um)}\n\nou\n\n${bloco(dois)}\n`), [um, dois]);
  assert.deepEqual(T.blocosDeTema("Pronto:\n```tema\n" + um), [], "a resposta ainda vem vindo");
  assert.deepEqual(T.blocosDeTema("```tema\n" + um + "\n``"), [], "a cerca ainda não fechou");
  assert.deepEqual(T.blocosDeTema("```json\n" + um + "\n```"), []); assert.deepEqual(T.blocosDeTema("```temas\n" + um + "\n```"), []);
  assert.deepEqual(T.blocosDeTema("use ```tema no texto``` corrido"), []);
  assert.deepEqual(T.blocosDeTema("```tema\r\n" + um + "\r\n```\r\n"), [um], "quebra de linha do Windows");
  assert.deepEqual(T.lerTemaDeTexto(`${bloco(um)}\n${bloco(dois)}`).parcial, { destaque: "#222222" });
  assert.deepEqual(T.lerTemaDeTexto("deixe rosa"), { parcial: {}, padrao: false, erros: ["não é um JSON válido"] });
});

test("os temas de partida são o app: as cores de tokens.css, e a paleta que sai delas é a de sempre", () => {
  // A maior diferença, num canal de 0 a 255, que cada propriedade pode ter; quem não está na lista tem de sair igual.
  const folga = { light: { "--muted": 9, "--fg-2": 5, "--line-strong": 5, "--line": 3, "--user": 3, "--control-hover": 2, "--code": 1 },
    dark: { "--accent-fg": 16, "--user": 11, "--muted": 10, "--line-strong": 6, "--fg-2": 5, "--line": 4, "--control-hover": 4, "--card": 2, "--control": 2, "--assistant": 2, "--code": 1 } };
  for (const [escuro, app] of [[false, CLARO], [true, ESCURO]]) {
    const t = T.temaInicial(escuro), d = T.derivarTema(t), modo = escuro ? "dark" : "light";
    assert.deepEqual([t.destaque, t.fundo, t.texto, t.lateral], ["--accent", "--bg", "--fg", "--frame"].map((n) => app[n]), modo);
    assert.equal(d.modo, modo); assert.deepEqual(d.ajustes, []); assert.equal(d.fonte, null);
    for (const nome of T.TOKENS_DO_TEMA) assert.ok(distancia(d.tokens[nome], app[nome]) <= (folga[modo][nome] ?? 0), `${modo} ${nome}: ${d.tokens[nome]} no lugar de ${app[nome]}`);
  }
});

test("todo tema fica legível, até o que ninguém pediria: a paleta corrige o que não se lê", () => {
  const LE = T.CONTRASTE_DO_TEXTO, VE = T.CONTRASTE_DO_DESTAQUE;
  assert.deepEqual([LE, VE], [4.5, 3]);
  const TELAS = ["--bg", "--card"], TUDO = ["--bg", "--card", "--control", "--control-hover", "--code", "--user", "--assistant", "--frame"];
  const pares = [["--fg", TUDO, LE], ["--fg-2", TUDO, LE], ["--muted", TELAS, LE], ["--muted", ["--frame", "--control", "--control-hover", "--user"], VE],
    ["--accent", [...TELAS, "--frame"], VE], ["--accent-fg", ["--accent"], LE], ["--ok", [...TELAS, "--frame"], VE], ["--bad", [...TELAS, "--frame"], VE], ["--warn", [...TELAS, "--frame"], VE]];
  const c = ["00", "33", "66", "80", "aa", "ff"], ruins = []; let n = 0;
  for (const r of c) for (const g of c) for (const b of c) {
    for (const contraste of [0, 0.5, 1]) for (const texto of ["#1c1f23", "#ff0000"]) for (const lateral of ["#808080", "#ff69b4", "#ffffff"]) for (const destaque of ["#d6336c", "#ffffff", "#0000ff"]) {
      const t = com({ fundo: `#${r}${g}${b}`, texto, lateral, destaque, contraste }), d = T.derivarTema(t); n++;
      for (const [frente, fundos, minimo] of pares) for (const f of fundos) { const x = T.contrasteEntre(d.tokens[frente], d.tokens[f]); if (x < minimo) ruins.push(`${frente} em ${f}: ${x.toFixed(2)} (${T.textoDoTema(t)})`); }
    }
  }
  assert.equal(n, 11664); assert.deepEqual(ruins.slice(0, 5), [], `${ruins.length} combinações ilegíveis`);
});

test("o app conta o que precisou corrigir, e só isso", () => {
  assert.deepEqual(T.derivarTema(ROSA).ajustes, []); assert.equal(T.fraseDosAjustes([]), "");
  const d = T.derivarTema(com({ texto: "#fde7ef" }));
  assert.deepEqual(d.ajustes, ["texto"]); assert.notEqual(d.tokens["--fg"], "#fde7ef"); assert.equal(d.tokens["--bg"], ROSA.fundo, "o fundo escolhido nunca muda");
  assert.equal(T.fraseDosAjustes(["texto"]), "O app ajustou o texto, para ele se ler sobre o fundo.");
  assert.match(T.fraseDosAjustes(["texto", "destaque"]), /^O app ajustou o texto, .+; e o destaque, .+\.$/);
  // Claro ou escuro sai do fundo, não da configuração do app: é o que segue para os controles nativos.
  for (const [fundo, modo] of [["#ffffff", "light"], ["#ff69b4", "light"], ["#7755ff", "dark"], ["#000000", "dark"]]) assert.equal(T.derivarTema(com({ fundo })).modo, modo, fundo);
});

test("o CSS só leva cor #rrggbb, claro ou escuro e fonte da lista, com força para vencer o tokens.css", () => {
  const so = /^:root:root\{color-scheme:(light|dark);(--[a-z0-9-]+:#[0-9a-f]{6};?)+(--sans:[A-Za-z ,"-]+)?\}$/;
  for (const fonte of T.FONTES_DO_TEMA) for (const fundo of ["#fff5f8", "#111317"]) assert.match(T.cssDoTema(com({ fonte, fundo })), so);
  assert.match(T.cssDoTema(ROSA), /--bg:#fff5f8;/); assert.doesNotMatch(T.cssDoTema(ROSA), /--sans/); assert.match(T.cssDoTema(com({ fonte: "serifa" })), /--sans:Charter/);
  // O nome é texto livre e fica fora do CSS; o que tenta escapar por uma cor nem chega a ser tema.
  assert.ok(!T.cssDoTema(com({ nome: "}body{display:none" })).includes("display"));
  assert.equal(T.normalizarTema(com({ fundo: "#fff;}body{display:none" })), null);
  // Toda propriedade que o tema troca existe em tokens.css: nome errado seria uma cor que nunca muda.
  for (const nome of T.TOKENS_DO_TEMA) assert.ok(CLARO[nome] !== undefined, nome);
});

test("a fonte do tema chega a toda janela: o body de cada folha pega a família de --sans", () => {
  // O tema troca a fonte por --sans. Folha com a família escrita à mão no body ficaria com a fonte de sempre, e a
  // escolha "Serifa" ou "Mono" não mudaria nada nela (era o caso da janela principal e da entrada rápida).
  for (const folha of ["style.css", "quick-entry.css", "picker.css", "relief.css"]) {
    const m = /(?:^|\n)body\s*\{[^}]*?font:\s*([^;]+);/.exec(readFileSync(new URL(`../../src/renderer/${folha}`, import.meta.url), "utf8"));
    assert.ok(m !== null, folha); assert.match(m[1], /var\(--sans\)$/, folha);
  }
  assert.match(css, /--sans:\s*-apple-system/, "a família de sempre continua em tokens.css");
});

test("só o meu-bot leva o tema: nem os apps de admin, nem o Claude Code Compartilhado, nem os de página única", () => {
  const app = { chat: true, maquinaFixa: null, paginaUnica: null };
  assert.ok(T.temTema(app));
  for (const o of [{ chat: false }, { maquinaFixa: "box" }, { paginaUnica: "crm" }]) assert.ok(!T.temTema({ ...app, ...o }), JSON.stringify(o));
});
