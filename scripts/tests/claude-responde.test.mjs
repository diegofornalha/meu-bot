// "O Claude responde nesta máquina?": a regra do shell rodada de verdade em sh, bash e zsh, contra o registro que o
// backend (contas-claude.js) grava, e a mesma regra no disco deste Mac. Depois, o que a tela faz com a resposta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const contasClaude = require("../../backend-colima/contas-claude.js");
const { CLAUDE_LOGIN_SH, CONTAS_PRONTAS_ECHO_SH, claudeRespondeSh, contasProntasEm, lerAuthInfo } = require("../../dist/main/agente/claude-responde-core.js");
const { cartoesDeConta, claudeResponde, contagemDasContas, linhaDoClaude, resumoDasContas, soPelasContas } = await import("../../dist/renderer/lib/contas-claude.js");
const { TUTORIAIS, emptyContext, emptyFlags, guideView, visibleTutorials } = await import("../../dist/renderer/lib/tutoriais.js");
const { welcomeMessage } = await import("../../dist/renderer/lib/onboarding.js");

const SHELLS = ["/bin/sh", "/bin/bash", "/bin/zsh"].filter((s) => existsSync(s));
const sh = (home, script) => SHELLS.map((s) => spawnSync(s, ["-c", script], { encoding: "utf8", env: { PATH: "/usr/bin:/bin", HOME: home } }).stdout.trim());
const todos = (v) => SHELLS.map(() => v);

/** Um HOME descartável com o backend das contas de verdade: é ele quem grava o registro e cria as pastas. */
function maquina({ padrao = false } = {}) {
  const home = mkdtempSync(path.join(tmpdir(), "meu bot responde-")); // com espaço no caminho
  const claudeHome = path.join(home, ".claude");
  mkdirSync(claudeHome, { recursive: true });
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ hasCompletedOnboarding: true, ...(padrao ? { oauthAccount: { emailAddress: "a@b.c" } } : {}) }));
  const reg = contasClaude.abrir({ base: path.join(home, ".local", "share", "meu-bot"), claudeHome, claudeJson: path.join(home, ".claude.json"), temCredencial: () => false });
  const logar = (c) => { const f = path.join(c.home, ".claude.json"); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), oauthAccount: { emailAddress: "x@y.z" } })); };
  return { home, reg, logar, fim: () => rmSync(home, { recursive: true, force: true }) };
}
/** As duas formas da regra têm de dar o mesmo número: o shell (máquina por SSH) e o disco (este Mac). */
function prontas(m) {
  const doShell = sh(m.home, CONTAS_PRONTAS_ECHO_SH);
  const n = contasProntasEm(m.home);
  assert.deepEqual(doShell, todos(`contas=${n}`), "o shell e o disco contam igual");
  return n;
}
const login = (m) => { const r = sh(m.home, CLAUDE_LOGIN_SH); assert.deepEqual(r, todos(r[0])); return r[0]; };

test("contas prontas: nada instalado, só o login padrão ou só o Global não contam conta nenhuma", () => {
  assert.ok(SHELLS.length > 0);
  const vazia = maquina();
  assert.equal(prontas(vazia), 0);
  assert.equal(login(vazia), "login=0");
  vazia.fim();
  const comPadrao = maquina({ padrao: true });
  assert.equal(prontas(comPadrao), 0);
  assert.equal(login(comPadrao), "login=1", "o login padrão responde, como sempre");
  comPadrao.fim();
  const comGlobal = maquina();
  mkdirSync(path.join(comGlobal.home, ".local", "share", "meu-bot"), { recursive: true });
  writeFileSync(path.join(comGlobal.home, ".local", "share", "meu-bot", "claude-global.json"), JSON.stringify({ url: "http://127.0.0.1:8790", chave: "k".repeat(40) }, null, 1));
  assert.equal(prontas(comGlobal), 0);
  assert.equal(login(comGlobal), "login=1", "o Claude Code Global responde, como sempre");
  comGlobal.fim();
});

test("contas prontas: a conta adicionada conta quando está logada e ligada; sem o login padrão ela basta", () => {
  const m = maquina();
  const a = m.reg.criar("");
  assert.equal(prontas(m), 0, "criada e ainda sem login: não responde");
  assert.equal(login(m), "login=0");
  m.logar(a);
  assert.equal(prontas(m), 1);
  assert.equal(login(m), "login=1", "o caso de 21 dez 2026: login padrão fora, conta adicionada respondendo");
  const b = m.reg.criar(""); m.logar(b);
  const c = m.reg.criar(""); m.logar(c);
  assert.equal(prontas(m), 3);
  // Desligada sai da conta (o rodízio não a escolhe); religada volta.
  m.reg.atualizar(b.id, { ativa: false });
  assert.equal(prontas(m), 2);
  m.reg.atualizar(a.id, { ativa: false }); m.reg.atualizar(c.id, { ativa: false });
  assert.equal(prontas(m), 0);
  assert.equal(login(m), "login=0", "todas desligadas e sem login padrão: nada responde");
  m.reg.atualizar(c.id, { ativa: true });
  assert.equal(prontas(m), 1);
  // Removida: a pasta some e o registro também.
  m.reg.remover(c.id);
  assert.equal(prontas(m), 0);
  m.fim();
});

test("contas prontas: credencial em arquivo vale como login; pasta sem registro e registro ilegível não contam", () => {
  const m = maquina();
  const a = m.reg.criar("rótulo com } chave e \"aspas\"");
  writeFileSync(path.join(a.home, ".credentials.json"), "{\"claudeAiOauth\":{}}");
  assert.equal(prontas(m), 1, "login só com .credentials.json (Linux)");
  // O que a pessoa escreveu no rótulo não confunde a leitura do registro: desligada é desligada.
  m.reg.atualizar(a.id, { ativa: false });
  assert.equal(prontas(m), 0);
  m.reg.atualizar(a.id, { ativa: true, rotulo: "\"ativa\": false" });
  assert.equal(prontas(m), 1);
  // Sobra de uma conta removida: a pasta está lá, logada, mas o registro não a conhece.
  const sobra = path.join(m.home, ".local", "share", "meu-bot", "contas-claude", "c-0badc0de", "home");
  mkdirSync(sobra, { recursive: true });
  writeFileSync(path.join(sobra, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "s@s.s" } }));
  // Pasta que não é de conta.
  mkdirSync(path.join(m.home, ".local", "share", "meu-bot", "contas-claude", "outra coisa", "home"), { recursive: true });
  assert.equal(prontas(m), 1);
  writeFileSync(path.join(m.home, ".local", "share", "meu-bot", "contas-claude.json"), "{ não é json");
  assert.deepEqual(sh(m.home, CONTAS_PRONTAS_ECHO_SH), todos("contas=0"));
  assert.equal(contasProntasEm(m.home), 0);
  m.fim();
});

test("o trecho de shell não deixa escapar nada na saída e convive com as variáveis de um script maior", () => {
  const m = maquina();
  const a = m.reg.criar(""); m.logar(a);
  // O script do WhatsApp e a sondagem têm as variáveis deles (C, L, N, P…): o trecho não as pisa.
  assert.deepEqual(sh(m.home, `C=claude; N=7; P=9; c=x; d=y; if ${claudeRespondeSh(true)}; then echo "sim $C $N $P $c $d"; else echo nao; fi`), todos("sim claude 7 9 x y"));
  m.reg.atualizar(a.id, { ativa: false });
  assert.deepEqual(sh(m.home, `if ${claudeRespondeSh(true)}; then echo sim; else echo nao; fi`), todos("nao"));
  // O agente do WhatsApp aceita também a credencial do login padrão em arquivo.
  writeFileSync(path.join(m.home, ".claude", ".credentials.json"), "{}");
  assert.deepEqual(sh(m.home, `if ${claudeRespondeSh(true)}; then echo sim; else echo nao; fi`), todos("sim"));
  assert.deepEqual(sh(m.home, `if ${claudeRespondeSh()}; then echo sim; else echo nao; fi`), todos("nao"));
  m.fim();
});

test("lerAuthInfo: o login padrão, o Global e as contas adicionadas, cada um no seu campo", () => {
  assert.deepEqual(lerAuthInfo('{"loggedIn":true}\n__EMAIL__\na@b.c\n__GLOBAL__\n\n__CONTAS__\ncontas=0\n'), { loggedIn: true, email: "a@b.c" });
  assert.deepEqual(lerAuthInfo('{"loggedIn":false}\n__EMAIL__\n\n__GLOBAL__\n\n__CONTAS__\ncontas=10\n'), { loggedIn: false, email: null, contas: 10 });
  assert.deepEqual(lerAuthInfo('{"loggedIn":true}\n__EMAIL__\na@b.c\n__GLOBAL__\n\n__CONTAS__\ncontas=2\n'), { loggedIn: true, email: "a@b.c", contas: 2 });
  // Global: a conta é do admin, sem e-mail; as contas próprias não entram na linha.
  assert.deepEqual(lerAuthInfo('{"loggedIn":false}\n__EMAIL__\n\n__GLOBAL__\nGLOBAL=1\n__CONTAS__\ncontas=1\n'), { loggedIn: true, email: null, global: true });
  // Este Mac: não há o trecho das contas na saída; o número vem do disco.
  assert.deepEqual(lerAuthInfo('{"loggedIn":false}\n__EMAIL__\n\n', 3), { loggedIn: false, email: null, contas: 3 });
  assert.deepEqual(lerAuthInfo('{"loggedIn":true}\n__EMAIL__\na@b.c\n', 0), { loggedIn: true, email: "a@b.c" });
  // Máquina de antes (sem o trecho) e saída vazia: deslogado, sem contas.
  assert.deepEqual(lerAuthInfo('{"loggedIn":false}\n__EMAIL__\n\n__GLOBAL__\n\n'), { loggedIn: false, email: null });
  assert.deepEqual(lerAuthInfo(""), { loggedIn: false, email: null });
  assert.deepEqual(lerAuthInfo('{}\n__EMAIL__\nlixo\n__GLOBAL__\n\n__CONTAS__\ncontas=abc\n'), { loggedIn: false, email: null });
});

test("claudeResponde e a linha da lateral: só com as contas adicionadas a linha fica ligada e diz quantas", () => {
  assert.equal(claudeResponde(null), null);
  assert.equal(claudeResponde({ loggedIn: false, email: null }), false);
  assert.equal(claudeResponde({ loggedIn: true, email: "a@b.c" }), true);
  assert.equal(claudeResponde({ loggedIn: true, email: null, global: true }), true);
  assert.equal(claudeResponde({ loggedIn: false, email: null, contas: 10 }), true);
  assert.equal(soPelasContas({ loggedIn: false, email: null, contas: 10 }), 10);
  assert.equal(soPelasContas({ loggedIn: true, email: "a@b.c", contas: 10 }), 0, "com o login padrão, a linha é a dele");
  assert.equal(soPelasContas({ loggedIn: false, email: null }), 0);
  assert.equal(soPelasContas(null), 0);

  assert.deepEqual(linhaDoClaude({ loggedIn: true, email: "a@b.c", contas: 2 }), { texto: "Claude Code · a@b.c", ligada: true, botao: "sair", dica: "Conta do Claude Code nesta máquina" });
  assert.deepEqual(linhaDoClaude({ loggedIn: true, email: null }).texto, "Claude Code · logado");
  assert.deepEqual(linhaDoClaude({ loggedIn: false, email: null }), { texto: "Claude Code · deslogado", ligada: false, botao: "entrar", dica: "Conta do Claude Code nesta máquina" });
  const dez = linhaDoClaude({ loggedIn: false, email: null, contas: 10 });
  assert.equal(dez.texto, "Claude Code · 10 contas"); assert.equal(dez.ligada, true); assert.equal(dez.botao, null, "o Claude já responde: nada de \"entrar\"");
  assert.match(dez.dica, /pelas 10 contas adicionadas/);
  assert.equal(linhaDoClaude({ loggedIn: false, email: null, contas: 1 }).texto, "Claude Code · 1 conta");
});

const NOW = 1_800_000_000_000;
const conta = (over = {}) => ({ id: "c-00000001", rotulo: "Claude · conta 2", email: "b@x.y", padrao: false, home: "/h", ordem: 1, ativa: true, logada: true, uso: { sessao: null, semanal: null, estado: "ok", motivo: null, ate: null, vistoEm: null }, ...over });
const padrao = (over = {}) => conta({ id: "padrao", rotulo: "Login padrão", email: null, padrao: true, home: null, ordem: 1000, logada: false, ...over });
const vista = (contas, atual = null) => ({ contas, limiares: { sessao: 90, semanal: 95 }, atual, proximaEm: null });
const DONO = { superAdmin: false, tiraDoRodizio: false, travada: false };

test("cartão do Login padrão: deslogado some quando outra conta responde; logado ou sozinho, fica", () => {
  // O caso da tela: dez contas prontas e o Login padrão "não logada" no fim da lista.
  const t = cartoesDeConta(vista([conta(), conta({ id: "c-00000002", email: "c@x.y" }), padrao()], "c-00000001"), DONO, NOW);
  assert.deepEqual(t.proprias.map((k) => k.titulo), ["b@x.y", "c@x.y"]);
  assert.deepEqual(contagemDasContas(t), ["2 contas", "1 em uso"], "a contagem do topo é a dos cartões");
  // Logado, é uma conta como as outras, com o "Sair".
  const logado = cartoesDeConta(vista([conta(), padrao({ logada: true, email: "a@b.c" })]), DONO, NOW);
  assert.deepEqual(logado.proprias.map((k) => k.titulo), ["b@x.y", "a@b.c"]);
  assert.ok(logado.proprias[1].acoes.includes("sair"));
  // Sozinho na máquina, ou só com contas que ainda não logaram: é o caminho para entrar.
  const sozinho = cartoesDeConta(vista([padrao()]), DONO, NOW);
  assert.deepEqual(sozinho.proprias.map((k) => [k.titulo, k.acoes[0]]), [["Login padrão", "entrar"]]);
  const pelaMetade = cartoesDeConta(vista([conta({ logada: false }), padrao()]), DONO, NOW);
  assert.deepEqual(pelaMetade.proprias.map((k) => k.titulo), ["b@x.y", "Login padrão"]);
  // Com o Claude Code Global do admin respondendo, o deslogado também não aparece.
  const global = { id: "global", rotulo: "Claude Code Global", email: null, padrao: false, global: true, home: null, ordem: 0, ativa: true, logada: true, rodizio: null, uso: conta().uso };
  const comGlobal = cartoesDeConta(vista([global, padrao()], "global"), DONO, NOW);
  assert.deepEqual(comGlobal.proprias, []);
  assert.equal(comGlobal.rodizio.length, 1);
});

test("tutorial 2: sem o login padrão, o resumo não fala em \"principal\"", () => {
  assert.equal(resumoDasContas({ contasExtras: 10, global: false }), "10 contas além da principal");
  assert.equal(resumoDasContas({ contasExtras: 10, global: false, soContas: true }), "10 contas");
  assert.equal(resumoDasContas({ contasExtras: 1, global: false, soContas: true }), "1 conta");
  assert.equal(resumoDasContas({ contasExtras: 2, global: true, soContas: false }), "2 contas suas no rodízio");
});

test("tutorial 1 e boas-vindas: com as contas adicionadas respondendo, ninguém manda \"entrar no Claude Code\"", () => {
  const t1 = TUTORIAIS.find((t) => t.id === "claude-login");
  const base = emptyContext();
  const feito = (claude, flags = emptyFlags()) => t1.steps.map((s) => s.done(null, flags, { ...base, claude: { ...base.claude, ...claude } }));
  // Deslogado de tudo: os três passos pendentes.
  assert.deepEqual(feito({ loggedIn: false }), [false, false, false]);
  // Só as contas adicionadas: tudo feito, como no Global. Não há e-mail na linha para conferir, e quem tem contas
  // adicionadas já passou pelo tutorial 1 (o 2 só abre depois dele): pendente, ele esconderia o tutorial das contas.
  assert.deepEqual(feito({ loggedIn: true, soContas: true }), [true, true, true]);
  // O login padrão segue como era: sem e-mail, "conferir" espera o "Vi minha conta".
  assert.deepEqual(feito({ loggedIn: true, firstReply: true }), [true, false, true]);
  assert.deepEqual(feito({ loggedIn: true, email: "a@b.c", firstReply: true }), [true, true, true]);
  assert.equal(guideView(t1, null, emptyFlags(), { ...base, claude: { ...base.claude, loggedIn: true, soContas: true } }).finished, true);
  // Com o tutorial 1 concluído, o das contas entra na trilha (é ele que a linha da lateral abre).
  const visiveis = (claude) => visibleTutorials({ ...base, claude: { ...base.claude, ...claude } }, (t) => guideView(t, null, emptyFlags(), { ...base, claude: { ...base.claude, ...claude } }).finished).map((t) => t.id);
  assert.ok(visiveis({ loggedIn: true, soContas: true }).includes("contas-claude"));
  assert.ok(!visiveis({ loggedIn: false }).includes("contas-claude"));

  assert.match(welcomeMessage("box", claudeResponde({ loggedIn: false, email: null })), /falta \*\*entrar no Claude Code\*\*/);
  assert.doesNotMatch(welcomeMessage("box", claudeResponde({ loggedIn: false, email: null, contas: 10 })), /falta \*\*entrar/);
});
