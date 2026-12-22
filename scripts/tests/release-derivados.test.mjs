// Regras da release dos apps derivados (scripts/release-core.mjs; o scripts/release-derivados.mjs só executa): a lista
// deste Mac, a conferência entre a ficha e o repositório onde se publica, a versão e os argumentos do gh.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PASTA_DE_CODIGO, recusaCommitDoDerivado, argsReleaseDerivado, decideAvisoDerivado, motivoDaFalhaDerivados, notasDoDerivado, parseDerivados, precisaDaChave, recusaDerivado, versaoDasTags, versaoStagingValida } from "../release-core.mjs";

test("lista de derivados: ausente é vazia; cada item tem repositório e pasta absoluta, sem repetição", () => {
  assert.deepEqual(parseDerivados(undefined), { itens: [] });
  assert.deepEqual(parseDerivados(null), { itens: [] });
  assert.deepEqual(parseDerivados([]), { itens: [] });
  const ok = [{ repo: "diegofornalha/meu-bot-vendas-app", pasta: "/Users/x/derivados/vendas" }, { repo: "outro/meu-bot-y", pasta: "/Users/x/derivados/y" }];
  const comNull = ok.map((x) => ({ ...x, commit: null }));
  assert.deepEqual(parseDerivados(ok), { itens: comNull }, "sem commit aprovado: segue o ramo padrão");
  // Campo a mais (uma anotação) não entra no item.
  assert.deepEqual(parseDerivados([{ ...ok[0], nota: "x" }]).itens, [comNull[0]]);
  // Commit aprovado: o hash inteiro; ramo, tag ou prefixo não servem (tem de ser exatamente o que foi lido).
  const hash = "e370fa82f45e89ba87189f267fe659f76abc50ea";
  assert.deepEqual(parseDerivados([{ ...ok[0], commit: hash }]).itens, [{ ...ok[0], commit: hash }]);
  for (const commit of ["main", "e370fa8", hash.toUpperCase(), `${hash}0`, "", 7]) assert.match(parseDerivados([{ ...ok[0], commit }]).erro, /commit tem de ser o hash inteiro/, String(commit));
  assert.match(parseDerivados({}).erro, /array/);
  assert.match(parseDerivados(["x"]).erro, /item 1/);
  for (const repo of ["meu-bot-x", "a/b/c", "https://github.com/a/b", "a/..", "a/b c", 7]) assert.match(parseDerivados([{ repo, pasta: "/x" }]).erro, /item 1: repo/, String(repo));
  for (const pasta of ["derivados/x", "~/x", "", 7]) assert.match(parseDerivados([{ repo: "a/b", pasta }]).erro, /pasta tem de ser o caminho absoluto/, String(pasta));
  assert.match(parseDerivados([ok[0], { repo: "DiegoFornalha/meu-bot-vendas-app", pasta: "/outra" }]).erro, /aparece duas vezes/, "o GitHub não distingue maiúsculas");
  assert.match(parseDerivados([ok[0], { repo: "a/b", pasta: ok[0].pasta }]).erro, /a pasta .* aparece duas vezes/);
});

test("só publica onde a ficha manda procurar: sem `releases`, com outro repositório ou fora do staging, recusa", () => {
  const p = { nome: "meu-bot-vendas-staging", canal: "staging", repoReleases: "diegofornalha/meu-bot-vendas-app" };
  assert.equal(recusaDerivado(p, "diegofornalha/meu-bot-vendas-app"), null);
  assert.equal(recusaDerivado(p, "DiegoFornalha/meu-bot-vendas-app"), null);
  // Sem `releases` o app procuraria no core e nunca acharia: os instalados ficariam "em dia" para sempre.
  assert.match(recusaDerivado({ ...p, repoReleases: null }, "a/b"), /não diz onde saem as releases.*"releases": "a\/b"/);
  assert.match(recusaDerivado(p, "outro/repo"), /manda procurar as releases em diegofornalha\/meu-bot-vendas-app.*publica em outro\/repo/);
  assert.match(recusaDerivado({ ...p, canal: "estavel" }, p.repoReleases), /canal staging/);
});

test("a versão do derivado é a staging do core: sai da tag do commit, ou é recusada", () => {
  assert.equal(versaoDasTags(["v1.2.3-staging.9"]), "1.2.3-staging.9");
  assert.equal(versaoDasTags(["v1.2.3", "v1.2.3-staging.8", "v1.2.3-staging.10", "lixo", ""]), "1.2.3-staging.10");
  assert.equal(versaoDasTags(["v1.2.3"]), null, "tag estável não serve");
  assert.equal(versaoDasTags([]), null);
  assert.equal(versaoStagingValida("1.2.3-staging.9"), true);
  for (const v of ["1.2.3", "v1.2.3-staging.9", "1.2.3-staging", "1.2-staging.1", "", undefined, null]) assert.equal(versaoStagingValida(v), false, String(v));
});

test("gh release create do derivado: sempre com -R do repositório dele, pre-release e o commit do derivado como alvo", () => {
  const a = argsReleaseDerivado({ tag: "v1.2.3-staging.9", repo: "diegofornalha/meu-bot-vendas-app", arquivos: ["out/a.zip", "out/a.zip.sig"], titulo: "meu-bot-vendas-staging 1.2.3-staging.9", notasArquivo: "out/notas.md", commitDerivado: "abc123" });
  assert.deepEqual(a, ["release", "create", "v1.2.3-staging.9", "out/a.zip", "out/a.zip.sig", "-R", "diegofornalha/meu-bot-vendas-app", "--title", "meu-bot-vendas-staging 1.2.3-staging.9", "--notes-file", "out/notas.md", "--prerelease", "--target", "abc123"]);
  const n = notasDoDerivado({ nome: "meu-bot-vendas-staging", versao: "1.2.3-staging.9", commitCore: "78653b01", commitDerivado: "abc123" });
  for (const pedaco of ["meu-bot-vendas-staging 1.2.3-staging.9", "core 78653b01", "abc123", "releases/tag/v1.2.3-staging.9"]) assert.ok(n.includes(pedaco), pedaco);
});

test("derivado atrasado: avisa uma vez por versão, tenta calado nas rodadas seguintes e registra quando volta a ficar em dia", () => {
  const v = "1.2.3-staging.10";
  assert.equal(decideAvisoDerivado({ versao: v, falhouAntes: null, ok: true }), "nada");
  assert.equal(decideAvisoDerivado({ versao: v, falhouAntes: undefined, ok: true }), "nada", "estado antigo, sem o campo");
  assert.equal(decideAvisoDerivado({ versao: v, falhouAntes: null, ok: false }), "avisar", "primeira falha na versão");
  assert.equal(decideAvisoDerivado({ versao: v, falhouAntes: v, ok: false }), "calar", "mesma versão: sem repetir o aviso a cada 10 min");
  assert.equal(decideAvisoDerivado({ versao: v, falhouAntes: "1.2.3-staging.9", ok: false }), "avisar", "versão nova que também falha avisa de novo");
  assert.equal(decideAvisoDerivado({ versao: v, falhouAntes: v, ok: true }), "limpar");
  assert.equal(decideAvisoDerivado({ versao: v, falhouAntes: "1.2.3-staging.9", ok: true }), "limpar");
});

test("o aviso diz por que falhou: a última linha de erro do script, sem o resumo", () => {
  const saida = ["▶ diegofornalha/meu-bot-a", "  falta publicar meu-bot-a 1.2.3-staging.10", "▶ lendo a chave da release no Chaveiro", "✗ diegofornalha/meu-bot-a: meu-bot-a.app não saiu notarizado", "", "✗ 1 de 2 derivado(s) não foram publicados"].join("\n");
  assert.equal(motivoDaFalhaDerivados(saida), "diegofornalha/meu-bot-a: meu-bot-a.app não saiu notarizado");
  assert.equal(motivoDaFalhaDerivados("✗ a chave da release não está no Chaveiro (ou o acesso foi negado): nada foi publicado\n"), "a chave da release não está no Chaveiro (ou o acesso foi negado): nada foi publicado");
  assert.equal(motivoDaFalhaDerivados("✗ primeiro\n✗ segundo\n✗ 2 de 2 derivado(s) não foram publicados"), "segundo");
  for (const vazio of ["", "nada de erro aqui", null, undefined, "✗ 1 de 1 derivado(s) não passaram na conferência"]) assert.equal(motivoDaFalhaDerivados(vazio), null);
  const longo = motivoDaFalhaDerivados(`✗ ${"x".repeat(400)}`);
  assert.equal(longo.length, 180); assert.ok(longo.endsWith("…"), "cabe na notificação");
});

test("a chave da release só é pedida quando há o que publicar: conferência e tudo em dia não tocam o Chaveiro", () => {
  assert.equal(precisaDaChave({ conferir: false, faltam: 2 }), true);
  assert.equal(precisaDaChave({ conferir: false, faltam: 0 }), false, "tudo em dia: é o caso de toda rodada do agente");
  assert.equal(precisaDaChave({ conferir: true, faltam: 2 }), false);
  assert.equal(precisaDaChave({ conferir: true, faltam: 0 }), false);
});

test("derivado com código só sai do commit aprovado na lista deste Mac; só de ficha e ícone segue o ramo padrão", () => {
  const a = "e370fa82f45e89ba87189f267fe659f76abc50ea", b = "0123456789abcdef0123456789abcdef01234567";
  assert.equal(PASTA_DE_CODIGO, "codigo");
  // Só ficha e ícone: sem commit aprovado pode (a ficha não traz código); com commit aprovado, é ele.
  assert.equal(recusaCommitDoDerivado({ repo: "a/b", temCodigo: false, commitAprovado: null, commitAtual: a }), null);
  assert.equal(recusaCommitDoDerivado({ repo: "a/b", temCodigo: false, commitAprovado: undefined, commitAtual: a }), null);
  assert.equal(recusaCommitDoDerivado({ repo: "a/b", temCodigo: false, commitAprovado: a, commitAtual: a }), null);
  // Com código e sem aprovação: recusa, e a frase já traz a linha a escrever na lista.
  const semAprovar = recusaCommitDoDerivado({ repo: "a/b", temCodigo: true, commitAprovado: null, commitAtual: a });
  assert.match(semAprovar, /traz código próprio \(pasta codigo\/\)/);
  assert.ok(semAprovar.includes(`"commit": "${a}"`));
  // Com código e aprovado: só aquele commit. Código novo no repositório não é assinado sozinho.
  assert.equal(recusaCommitDoDerivado({ repo: "a/b", temCodigo: true, commitAprovado: a, commitAtual: a }), null);
  assert.match(recusaCommitDoDerivado({ repo: "a/b", temCodigo: true, commitAprovado: a, commitAtual: b }), /está em 0123456789ab, e o commit aprovado é e370fa82f45e/);
  assert.match(recusaCommitDoDerivado({ repo: "a/b", temCodigo: false, commitAprovado: a, commitAtual: b }), /commit aprovado/);
});

test("arquivos da release de um derivado: zip e .sig; com windows, o instalador que o atualizador procura e o .sig dele", async () => {
  const { arquivosDoDerivado, passosWindowsDoDerivado } = await import("../release-core.mjs");
  const { createRequire } = await import("node:module");
  const { assetName } = createRequire(import.meta.url)("../../dist/main/atualizacao/updater-core.js");
  const { nomeDoInstalador } = await import("../instalador-win.mjs");
  const base = { nome: "meu-bot-vendas-staging", versao: "1.2.3-staging.9", arch: "arm64" };
  assert.deepEqual(arquivosDoDerivado({ ...base, windows: false }), { zip: "meu-bot-vendas-staging-1.2.3-staging.9-arm64.zip", dmg: "meu-bot-vendas-staging-1.2.3-staging.9-arm64.dmg", exe: null, lista: ["meu-bot-vendas-staging-1.2.3-staging.9-arm64.zip", "meu-bot-vendas-staging-1.2.3-staging.9-arm64.zip.sig", "meu-bot-vendas-staging-1.2.3-staging.9-arm64.dmg"] });
  const w = arquivosDoDerivado({ ...base, windows: true });
  assert.equal(w.exe, "meu-bot-vendas-staging-1.2.3-staging.9-x64-setup.exe");
  assert.equal(w.exe, assetName(base.nome, base.versao, "x64", "win32"), "o nome que o atualizador do Windows procura");
  assert.equal(w.exe, nomeDoInstalador(base.nome, base.versao), "o nome que o instalador-win.mjs grava");
  assert.equal(w.zip, assetName(base.nome, base.versao, "arm64", "darwin"), "o nome que o atualizador do Mac procura");
  assert.deepEqual(w.lista, [w.zip, `${w.zip}.sig`, w.dmg, w.exe, `${w.exe}.sig`], "o .dmg vai sem .sig: é o instalador do site, não o arquivo do atualizador");
  // O instalador: empacotar, fuses e instalador, os três para o mesmo derivado, na versão da release, em win32.
  const passos = passosWindowsDoDerivado({ pasta: "/tmp/d", versao: base.versao });
  assert.deepEqual(passos.map((p) => p[0]), ["scripts/package.mjs", "scripts/fuses.mjs", "scripts/instalador-win.mjs"]);
  for (const p of passos) assert.deepEqual(p.slice(1, 3), ["--produto", "/tmp/d"]);
  assert.ok(passos[0].includes("win32") && passos[1].includes("win32"));
  for (const i of [0, 2]) assert.equal(passos[i][passos[i].indexOf("--versao") + 1], base.versao);
  assert.ok(passos.every((p) => !p.includes("--canal")), "o de teste empacota com a ficha do repositório");
  // O estável: os três passos com --canal estavel, como o Mac (sem ele, sairia o instalador do app de teste).
  const est = passosWindowsDoDerivado({ pasta: "/tmp/d", versao: "1.5.0", estavel: true });
  for (const p of est) assert.deepEqual(p.slice(1, 5), ["--produto", "/tmp/d", "--canal", "estavel"]);
});

test("release estável de um derivado: versão X.Y.Z da tag do core, release mais nova do repositório, canal conferido", async () => {
  const { versaoEstavelValida, versaoEstavelDasTags, argsReleaseDerivado, recusaDerivado } = await import("../release-core.mjs");
  assert.equal(versaoEstavelValida("1.4.0"), true);
  for (const v of ["1.4.0-staging.2", "v1.4.0", "1.4", "", null]) assert.equal(versaoEstavelValida(v), false, String(v));
  assert.equal(versaoEstavelDasTags(["v1.4.0-staging.3", "v1.4.0", ""]), "1.4.0");
  assert.equal(versaoEstavelDasTags(["v1.4.0-staging.3"]), null, "só staging: este commit não foi promovido");
  const base = { tag: "v1.4.0", repo: "diegofornalha/meu-bot-vendas-app", arquivos: ["out/a.zip", "out/a.zip.sig"], titulo: "meu-bot-vendas 1.4.0", notasArquivo: "out/n.md", commitDerivado: "abc" };
  const e = argsReleaseDerivado({ ...base, estavel: true });
  assert.ok(e.includes("--latest") && !e.includes("--prerelease"), "o estável é a release mais nova: o atualizador dele lê /releases/latest");
  const t = argsReleaseDerivado(base);
  assert.ok(t.includes("--prerelease") && !t.includes("--latest"), "o de teste nunca vira a release mais nova");
  // Cada rodada publica um canal: produto do outro canal é recusado.
  const p = { nome: "meu-bot-vendas", canal: "estavel", repoReleases: "diegofornalha/meu-bot-vendas-app" };
  assert.equal(recusaDerivado(p, "diegofornalha/meu-bot-vendas-app", "estavel"), null);
  assert.match(recusaDerivado(p, "diegofornalha/meu-bot-vendas-app"), /é do canal estavel, e esta release é do canal staging/);
  assert.match(recusaDerivado({ ...p, canal: "staging" }, "diegofornalha/meu-bot-vendas-app", "estavel"), /é do canal staging, e esta release é do canal estavel/);
});

test("derivado que sai para Windows sem o .ico ao lado do .icns: recusado antes de empacotar, com o caminho", async () => {
  const { recusaIcoDoWindows } = await import("../release-core.mjs");
  const est = { nome: "meu-bot-compartilhado", windows: true, icone: "/tmp/d/assets/icon-estavel.icns" };
  assert.equal(recusaIcoDoWindows(est, (f) => f === "/tmp/d/assets/icon-estavel.ico"), null);
  assert.match(recusaIcoDoWindows(est, () => false), /falta \/tmp\/d\/assets\/icon-estavel\.ico para o instalador Windows de meu-bot-compartilhado/);
  assert.equal(recusaIcoDoWindows({ ...est, windows: false }, () => false), null, "sem Windows, o .ico não é pedido");
});

test("derivados estáveis: o agente publica o que falta na estável mais nova do core, onde quer que o worktree esteja", async () => {
  const { decideDerivadosEstavel, derivadosQueFaltam } = await import("../release-core.mjs");
  // A saída de verdade da conferência de 22 dez 2026, com a 1.15.0 do core promovida à mão e o main já na 1.16.0.
  const conferencia = [
    "", "▶ diegofornalha/meu-bot-diego-app", '  meu-bot-diego-staging não tem app estável (sem o bloco "estavel" na ficha): pulado',
    "", "▶ diegofornalha/meu-bot-video-app", "  publicaria meu-bot-video 1.15.0 em diegofornalha/meu-bot-video-app (ficha do commit 3bbb6a85ccc2, core 5952e2c6)",
    "", "▶ diegofornalha/meu-bot-compartilhado-app", "  publicaria meu-bot-compartilhado 1.15.0 em diegofornalha/meu-bot-compartilhado-app (ficha do commit 5e60e60f29d0, core 5952e2c6)",
    "", "✓ 3 derivado(s) conferido(s); nada foi publicado", "",
  ].join("\n");
  assert.deepEqual(derivadosQueFaltam(conferencia), ["meu-bot-video 1.15.0 em diegofornalha/meu-bot-video-app", "meu-bot-compartilhado 1.15.0 em diegofornalha/meu-bot-compartilhado-app"]);
  const emDia = "  meu-bot-video 1.15.0 já está em diegofornalha/meu-bot-video-app: em dia\n✓ 3 derivado(s) conferido(s); nada foi publicado\n";
  for (const nada of [emDia, "", null, undefined, "  falta publicar meu-bot-video 1.15.0 em x/y"]) assert.deepEqual(derivadosQueFaltam(nada), [], String(nada));

  const agora = Date.parse("2026-12-22T15:00:00Z"), esperaMs = 60 * 60 * 1000;
  const d = (o) => decideDerivadosEstavel({ versao: "1.15.0", conferiu: true, faltam: 0, agora, esperaMs, ...o }).acao;
  assert.equal(d({ versao: null }), "nada", "core sem estável nenhuma");
  assert.equal(d({}), "nada", "todos os derivados já têm a estável");
  assert.equal(d({ faltam: 2 }), "publicar", "falta em dois: empacota no commit da tag");
  assert.equal(d({ faltam: 1, conferiu: false }), "publicar", "um derivado recusado na conferência não segura o que dá para publicar");
  assert.equal(d({ conferiu: false }), "falhou", "a conferência não passou e nada há a publicar: só avisa");
  // Depois de uma falha na mesma versão, espera 1 h; estável nova ou a hora passada tentam de novo.
  assert.equal(d({ faltam: 2, falhouNa: "1.15.0", falhouEm: agora - 10 * 60_000 }), "esperar");
  assert.match(decideDerivadosEstavel({ versao: "1.15.0", conferiu: true, faltam: 2, falhouNa: "1.15.0", falhouEm: agora - 10 * 60_000, agora, esperaMs }).motivo, /em 50 min/);
  assert.equal(d({ faltam: 2, falhouNa: "1.15.0", falhouEm: agora - esperaMs }), "publicar");
  assert.equal(d({ faltam: 2, falhouNa: "1.14.0", falhouEm: agora - 60_000 }), "publicar", "a falha era de outra versão");
  assert.equal(d({ faltam: 2, falhouNa: "1.15.0", falhouEm: null }), "publicar", "estado antigo, sem a hora da falha");
});
