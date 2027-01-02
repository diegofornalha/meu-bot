// Mais contas do Claude como adicional (add-on meu-bot-contas-claude): no plano gratuito, só a conta da pessoa; as que
// entram pelo teste grátis, pelo Pro ou pelo adicional ficam pausadas quando o direito acaba e voltam com ele.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Module, { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const regra = require("../../dist/shared/contas-claude-adicional.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const contasClaude = require("../../backend-colima/contas-claude.js");
const be = require("../../backend-colima/licenca.js");
const janela = await import("../../dist/renderer/lib/contas-claude-adicional-core.js");
const { cartoesDeConta } = await import("../../dist/renderer/lib/contas-claude.js");
const { TUTORIAIS, visibleTutorials, emptyContext } = await import("../../dist/renderer/lib/tutoriais.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const conta = (id, o = {}) => ({ id, rotulo: id, email: null, padrao: id === "padrao", global: false, home: null, ordem: 1, ativa: true, logada: true, uso: { sessao: null, semanal: null, estado: "ok", motivo: null, ate: null, vistoEm: null }, ...o });
const ADMIN = conta("global", { global: true, ordem: 0 });

test("o add-on existe no app e na cópia do backend", () => {
  assert.equal(regra.ADDON_CONTAS_CLAUDE, "meu-bot-contas-claude");
  assert.ok(ADDONS.some((a) => a.nome === regra.ADDON_CONTAS_CLAUDE && a.rotulo === "Mais contas do Claude" && !a.modulos && !a.semLicenca));
  assert.deepEqual(be.parseProdutos([regra.ADDON_CONTAS_CLAUDE]), [regra.ADDON_CONTAS_CLAUDE]);
});

test("adicionar: a primeira é livre; a segunda pede o adicional só onde ele está à venda", () => {
  const v = (o) => regra.vereditoDaNovaConta({ compartilhado: false, aVenda: true, liberado: false, contas: [conta("padrao")], ...o });
  assert.equal(v({}), "assinar");
  assert.equal(v({ liberado: true }), "do-plano");
  assert.equal(v({ aVenda: false }), "livre", "fora de venda, ou catálogo sem resposta: como antes");
  assert.equal(v({ compartilhado: true }), "livre", "no Compartilhado a pessoa precisa pôr a conta dela");
  assert.equal(v({ contas: [conta("padrao", { logada: false })] }), "livre", "sem o login da máquina, a primeira adicionada é a dela");
  assert.equal(v({ contas: [ADMIN] }), "livre", "a conta do admin não é a da pessoa");
  assert.equal(v({ contas: [conta("c-1", { logada: false })] }), "assinar", "a que ficou sem login se termina, não se soma");
});

test("acabou o teste: pausa só as que entraram pelo plano, e sempre sobra uma", () => {
  const extra = conta("c-1", { ordem: 1, doPlano: true }), outra = conta("c-2", { ordem: 2, doPlano: true }), antiga = conta("c-3", { ordem: 3 });
  assert.deepEqual(regra.pausasDevidas([conta("padrao"), extra, outra, antiga], "plano"), ["c-1", "c-2"], "as de antes da venda ficam");
  assert.deepEqual(regra.pausasDevidas([conta("padrao"), extra], null), [], "assinou: voltam");
  assert.deepEqual(regra.pausasDevidas([conta("padrao", { logada: false }), outra, extra], "plano"), ["c-2"], "sem o login da máquina, a mais antiga continua");
  assert.deepEqual(regra.pausasDevidas([ADMIN, extra], "plano"), [], "a conta do admin não conta como a da pessoa");
  // O módulo desligado pausa todas as contas a mais, entradas pelo plano ou não; sobra a da pessoa.
  const modulo = (...c) => regra.pausasDevidas(c, "modulo");
  assert.deepEqual(modulo(conta("padrao"), extra, outra, antiga), ["c-1", "c-2", "c-3"], "a do login da máquina fica");
  assert.deepEqual(modulo(ADMIN, conta("padrao", { logada: false }), outra, extra, antiga), ["c-2", "c-1"], "sem ela, fica a que não entrou pelo plano");
  assert.deepEqual(modulo({ ...antiga, ativa: false }, extra, outra), ["c-3", "c-2"], "a que a pessoa desligou não é a que sobra");
  assert.deepEqual(modulo(conta("c-1", { logada: false }), conta("c-2", { logada: false })), [], "ninguém logado: nada a pausar");
  assert.deepEqual(modulo(conta("padrao")), []);
  assert.equal(regra.pausasEmDia([{ ...extra, pausada: true }], ["c-1"]), true);
  assert.equal(regra.pausasEmDia([extra], ["c-1"]), false);
});

test("na máquina: a conta pausada sai do rodízio, guarda o login e volta; e no registro do root só as do plano se pausam", (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "meu-bot-mais-contas-")); t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const claudeHome = path.join(home, ".claude"); fs.mkdirSync(claudeHome, { recursive: true });
  fs.writeFileSync(path.join(home, ".claude.json"), "{}");
  const abrir = (atendeOutros = false) => contasClaude.abrir({ atendeOutros, base: path.join(home, "base"), claudeHome, claudeJson: path.join(home, ".claude.json"), agora: () => 1_800_000_000, temCredencial: () => false });
  const reg = abrir();
  const logar = (c) => { const f = path.join(c.home, ".claude.json"); fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, "utf8")), oauthAccount: { emailAddress: "x@y.z" } })); };
  const extra = reg.criar("Extra", { doPlano: true }), antiga = reg.criar("Antiga"); logar(extra); logar(antiga);
  // No root, as contas respondem por todos os usuários da máquina: o módulo não manda nelas, e a máquina diz isso.
  const root = abrir(true);
  assert.equal(root.pausar([antiga.id]), 0); assert.equal(root.listar().pausaPeloModulo, undefined); assert.equal(abrir().listar().pausaPeloModulo, true);
  // Na máquina da pessoa, qualquer conta a mais se pausa e volta; a do login da máquina, nunca.
  assert.equal(abrir().pausar(["padrao", extra.id, antiga.id]), 2);
  assert.deepEqual(abrir().listar().contas.filter((c) => c.pausada).map((c) => c.id).sort(), [extra.id, antiga.id].sort(), "vale depois de reabrir");
  assert.equal(abrir().escolher(), null);
  assert.equal(abrir().pausar([extra.id]), 1);
  const lida = abrir().listar().contas.find((c) => c.id === extra.id);
  assert.deepEqual([lida.pausada, lida.ativa, lida.logada], [true, true, true], "vale depois de reabrir, com o login guardado");
  assert.equal(abrir().escolher().id, antiga.id);
  assert.equal(abrir().escolher({ excluir: [antiga.id] }), null, "pausada não responde nem como reserva");
  assert.equal(abrir().listar().contas.find((c) => c.id === antiga.id).pausada, undefined);
  reg.pausar([]);
  assert.equal(abrir().escolher({ excluir: [antiga.id] }).id, extra.id);
});

test("a rota: PUT pausadas pausa pelos ids, um corpo inválido não pausa nada, e a lista vazia solta", { timeout: 60_000 }, async (t) => {
  const { spawn } = await import("node:child_process"), net = await import("node:net"), pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "meu-bot-pausadas-"))), root = path.join(home, "backend"), falso = path.join(home, "claude.sh");
  fs.cpSync(path.join(raiz, "backend-colima"), root, { recursive: true }); fs.mkdirSync(path.join(home, "wa"));
  fs.writeFileSync(falso, "#!/bin/sh\necho '2.1.310 (Claude Code)'\n", { mode: 0o755 });
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
  fs.writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nAGENT_KEY=ag\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "wa")}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "s.json") } });
  let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  t.after(async () => { const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } }; sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100); sinal("SIGKILL"); await pausa(50); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });
  for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(saida); await pausa(50); }
  const pedir = async (metodo, rota, corpo, chave = "k") => { const r = await fetch(`http://127.0.0.1:${port}/v1/meu-bot/contas-claude${rota}`, { method: metodo, headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" }, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }); return { status: r.status, ...(await r.json()) }; };
  const { conta: extra } = await pedir("POST", "", { rotulo: "Extra", doPlano: true }), { conta: livre } = await pedir("POST", "", { rotulo: "Livre" });
  assert.equal(extra.doPlano, true); assert.equal(livre.doPlano, undefined);
  const pausadas = (r) => { assert.equal(r.status, 200); return r.contas.filter((c) => c.pausada).map((c) => c.id); };
  const aud = () => { const f = path.join(home, ".local", "share", "meu-bot", "auditoria.jsonl"); return fs.existsSync(f) ? (fs.readFileSync(f, "utf8").match(/conta-claude\.plano/g) ?? []).length : 0; };
  for (const corpo of [{}, { ids: extra.id }, { ids: ["padrao"] }]) assert.deepEqual(pausadas(await pedir("PUT", "/pausadas", corpo)), []);
  assert.equal(aud(), 0, "sem mudança, nada na auditoria");
  assert.deepEqual(pausadas(await pedir("PUT", "/pausadas", { ids: [extra.id, livre.id] })).sort(), [extra.id, livre.id].sort());
  assert.notEqual((await pedir("PUT", "/pausadas", { ids: [] }, "ag")).status, 200, "o agente não solta as contas");
  assert.deepEqual(pausadas(await pedir("GET", "")).sort(), [extra.id, livre.id].sort()); assert.equal((await pedir("GET", "")).pausaPeloModulo, true);
  assert.deepEqual(pausadas(await pedir("PUT", "/pausadas", { ids: [] })), []);
  // A auditoria é gravada por um processo à parte (auditoria.py), sem segurar a resposta: espera ela chegar ao disco.
  for (let i = 0; aud() < 2 && i < 200; i++) await pausa(50);
  assert.equal(aud(), 2);
});

const estado = (o = {}) => ({ pedeModulo: true, liberado: false, ligado: false, incluido: false, peloPro: false, logado: true, aVenda: { rotulo: "Mais contas do Claude", centavos: 9700, slug: "mais-contas-do-claude" }, ...o });
const acoes = (v) => v.acoes.map((a) => a.acao);

/** O módulo do Mais contas como a página o vê nesta máquina (sem teste nem página: só liga e desliga). */
const ficha = (ligado) => ({ id: "contas-claude", rotulo: "Mais contas do Claude", testar: null, desatualizado: false, estado: { ligado, teste: null } });
const GERENCIAR = { acao: "configurar", rotulo: "Gerenciar contas", principal: false }, ABRIR = { acao: "abrir", rotulo: "Abrir o módulo", principal: false }, DESLIGAR = { acao: "desligar-modulo", rotulo: "Desligar", principal: false };

test("o cartão de Módulos: a oferta; com o direito, o cartão do módulo (Instalar, Ligar, Desligar); também antes da venda", () => {
  const oferta = janela.cartaoMaisContas(estado(), "fora");
  assert.equal(oferta.selo.texto, "R$ 97/mês"); assert.deepEqual(acoes(oferta), ["assinar", "conferir", "configurar"]);
  assert.match(oferta.linha, /assinou, é só instalar aqui\.$/);
  assert.match(oferta.caminho, /mais-contas-do-claude/);
  assert.deepEqual(acoes(janela.cartaoMaisContas(estado({ logado: false }), "fora")), ["marketplace"]);
  assert.deepEqual(janela.cartaoMaisContas(estado(), ficha(true)), oferta, "sem o direito, o módulo ligado não muda a oferta");
  // Fora de venda é de todos, e o cartão é o do módulo, com ou sem o direito: liga e desliga como os outros.
  for (const o of [{}, { liberado: true, incluido: true }]) {
    const sem = estado({ aVenda: null, ...o }), rotulos = (n) => [janela.cartaoMaisContas(sem, n).selo.texto, ...janela.cartaoMaisContas(sem, n).acoes.map((x) => x.rotulo)];
    assert.deepEqual(rotulos("fora"), ["Desligado", "Instalar", "Gerenciar contas"]);
    assert.deepEqual(rotulos(ficha(true)), ["Ligado", "Gerenciar contas", "Desligar", "Abrir o módulo"]);
    assert.deepEqual(rotulos(ficha(false)), ["Desligado", "Ligar", "Gerenciar contas", "Abrir o módulo"]);
    assert.match(janela.cartaoMaisContas(sem, ficha(true)).linha, o.liberado ? /super admin/ : /liberado para todos/);
  }
  // Onde o módulo não manda nas contas (o root, ou o backend de antes): liberado, só com o caminho da lista.
  for (const n of ["fora", ficha(true), ficha(false), "lendo"]) for (const aVenda of [null, estado().aVenda]) {
    const v = janela.cartaoMaisContas(estado({ pedeModulo: false, liberado: true, incluido: true, aVenda }), n);
    assert.equal(v.selo.texto, "Liberado"); assert.deepEqual(v.acoes, [GERENCIAR]);
  }
  for (const [o, texto] of [[{ incluido: true }, /super admin/], [{ peloPro: true }, /plano Pro/], [{ peloPro: true, peloTeste: true }, /teste grátis.*pausadas/], [{}, /Assinado/]]) {
    const tem = estado({ liberado: true, ligado: true, ...o });
    const falta = janela.cartaoMaisContas(tem, "fora");
    assert.equal(falta.selo.texto, "Desligado"); assert.match(falta.linha, texto);
    assert.match(falta.linha, /sem o módulo, as contas a mais ficam pausadas e a sua continua respondendo\.$/);
    assert.deepEqual(falta.acoes, [{ acao: "instalar", rotulo: "Instalar", principal: true }, GERENCIAR]);
    const desligado = janela.cartaoMaisContas(tem, ficha(false));
    assert.equal(desligado.selo.texto, "Desligado"); assert.match(desligado.linha, /Ligue o módulo para as contas a mais voltarem/);
    assert.deepEqual(desligado.acoes, [{ acao: "ligar", rotulo: "Ligar", principal: true }, GERENCIAR, ABRIR]);
    const ligado = janela.cartaoMaisContas(tem, ficha(true));
    assert.equal(ligado.selo.texto, "Ligado"); assert.match(ligado.linha, texto);
    assert.deepEqual(ligado.acoes, [GERENCIAR, DESLIGAR, ABRIR]);
    // A máquina ainda não respondeu, ou tem o módulo sem a ficha neste computador.
    for (const n of ["lendo", "sem-resposta"]) { const v = janela.cartaoMaisContas(tem, n); assert.equal(v.selo.texto, "Adicional"); assert.deepEqual(v.acoes, [GERENCIAR]); }
    assert.deepEqual([janela.cartaoMaisContas(tem, "desligado-sem-ficha").selo.texto, janela.cartaoMaisContas(tem, "desligado-sem-ficha").acoes], ["Desligado", []]);
    assert.deepEqual([janela.cartaoMaisContas(tem, "ligado-sem-ficha").selo.texto, janela.cartaoMaisContas(tem, "ligado-sem-ficha").acoes], ["Ligado", [GERENCIAR]]);
  }
});

test("a lista de contas: a oferta no lugar do botão, o aviso no teste, e as pausadas só com Remover", () => {
  const v = (...contas) => ({ contas, limiares: { sessao: 90, semanal: 90 }, atual: "padrao", proximaEm: null });
  const uma = v(conta("padrao"));
  assert.match(janela.adicionarNaLista(estado(), uma, false, true).oferta.botao, /R\$ 97\/mês/);
  assert.match(janela.adicionarNaLista(estado(), uma, false, false).oferta.botao, /R\$ 97\/mês/, "sem o direito, a oferta é a da assinatura, com ou sem o módulo");
  for (const [e, lista, comp] of [[null, uma, false], [estado({ aVenda: null }), uma, false], [estado({ aVenda: null, pedeModulo: false }), uma, false], [estado({ liberado: true, peloPro: true }), uma, false], [estado(), uma, true], [estado(), v(conta("padrao", { logada: false })), false]]) {
    assert.deepEqual(janela.adicionarNaLista(e, lista, comp, true), { oferta: null, aviso: null });
  }
  const teste = janela.adicionarNaLista(estado({ liberado: true, peloPro: true, peloTeste: true }), uma, false, true);
  assert.equal(teste.oferta, null); assert.match(teste.aviso, /teste grátis/);
  const pausada = conta("c-1", { doPlano: true, pausada: true });
  assert.match(janela.adicionarNaLista(estado(), v(conta("padrao"), pausada), false, true).oferta.titulo, /1 conta pausada/);
  const k = cartoesDeConta(v(conta("padrao"), pausada), { superAdmin: false, tiraDoRodizio: false, travada: false }).proprias.find((x) => x.id === "c-1");
  assert.deepEqual(k.acoes, ["remover"]); assert.equal(k.selos[0].texto, "pausada");
  // Com o direito e sem o módulo ligado nesta máquina: a lista manda instalar, em vez de oferecer o que a pessoa já tem.
  const tem = estado({ liberado: true, peloPro: true });
  const semModulo = janela.adicionarNaLista(tem, uma, false, false).oferta;
  assert.deepEqual([semModulo.titulo, semModulo.botao], ["O Mais contas do Claude está desligado", "Abrir Módulos"]);
  assert.match(semModulo.texto, /instale ou ligue o módulo Mais contas do Claude na página Módulos\.$/);
  const comPausada = janela.adicionarNaLista(tem, v(conta("padrao"), pausada), false, false).oferta;
  assert.equal(comPausada.titulo, "1 conta pausada"); assert.match(comPausada.texto, /não está ligado nesta máquina\. Ela volta sozinha quando você instalar ou ligar o módulo/);
  assert.doesNotMatch(comPausada.texto + comPausada.botao, /assinar|R\$/);
  assert.equal(janela.adicionarNaLista(estado({ aVenda: null }), uma, false, false).oferta.botao, "Abrir Módulos", "fora de venda também pede o módulo");
  assert.equal(janela.adicionarNaLista({ ...tem, pedeModulo: false }, uma, false, false).oferta, null, "no root, o botão de adicionar continua");
  // Primeira conta da pessoa, ou o Compartilhado: nada a dizer, com ou sem o módulo.
  assert.deepEqual(janela.adicionarNaLista(tem, v(conta("padrao", { logada: false })), false, false), { oferta: null, aviso: null });
  assert.deepEqual(janela.adicionarNaLista(tem, uma, true, false), { oferta: null, aviso: null });
});

test("o módulo: só o app que mostra o cartão o pede; com o direito e sem ele anotado, a máquina é perguntada", () => {
  const pede = regra.pedeModuloDasContas, app = { chat: true, maquinaFixa: null, paginaUnica: null, semPaginas: [] };
  assert.equal(pede(app), true, "o meu-bot");
  assert.equal(pede({ ...app, chat: false }), false, "o app de administração lê as contas das máquinas dos clientes e não pausa ninguém por isso");
  assert.equal(pede({ ...app, maquinaFixa: "ccc" }), false, "o Compartilhado não tem a trava");
  assert.equal(pede({ ...app, semPaginas: ["modulos"] }), false, "sem a página Módulos não há como instalar");
  assert.equal(pede({ ...app, paginaUnica: "modulos" }), true);
  assert.equal(pede({ ...app, paginaUnica: "navegador" }), false);
  assert.equal(regra.passoDoModulo(false, true, true), "sem-direito");
  assert.equal(regra.passoDoModulo(false, true, false), "sem-direito");
  assert.equal(regra.passoDoModulo(true, true, true), "vale");
  assert.equal(regra.passoDoModulo(true, true, false), "perguntar");
  assert.equal(regra.passoDoModulo(true, false, false), "vale", "o app que não pede o módulo segue só pelo direito");
  const tabela = require("../../dist/shared/modulos-do-app.js");
  assert.deepEqual(tabela.MODULOS_DO_APP.find((m) => m.modulo === "contas-claude"), { modulo: "contas-claude", repo: "https://github.com/meu-bot-modulos/meu-bot-contas-claude" });
});

/**
 * O main de verdade (dist/main/agente/contas-claude-adicional.js) com o resto do app de mentira: a conta (super admin
 * ou sem direito), o que o app anotou dos módulos, o que a máquina responde quando perguntada e o backend que pausa.
 */
function montarMain(t, o = {}) {
  const e = { superAdmin: true, anotado: false, maquina: false, aVenda: true, rede: true, caps: { chat: true, maquinaFixa: null, paginaUnica: null, semPaginas: [] }, perguntas: 0, pausas: [], anotou: [], logs: [], ...o };
  const M = path.join(raiz, "dist/main"), alvo = path.join(M, "agente/contas-claude-adicional.js");
  const falsos = {
    "../app/variant": { caps: () => e.caps },
    "../app/settings": { getModulosDoAppHosts: () => (e.anotado ? { "contas-claude": ["vps"] } : {}), isValidHost: () => true },
    "../conta/conta": { atualizarConta: async () => {}, contaView: () => ({ conta: { licenca: { semPrazo: e.superAdmin } } }), papelConfirmado: async () => (e.rede ? { email: "x", admin: null } : null) },
    "../licenca/acesso": { assertAcesso: async () => { throw new Error("sem acesso"); } },
    "../licenca/licenca-maquina": { lerLicenca: async () => null, licencaDaConta: () => null },
    "../maquina/backend": { fetchContasClaude: async () => e.lista ?? null, pausarContasClaude: async (host, ids) => { e.pausas.push([host, [...ids]]); return { contas: [], limiares: {}, atual: null, proximaEm: null, pausadas: [...ids] }; } },
    "../maquina/localBackend": { LOCAL_HOST: "local" },
    "../maquina/tunnel": { log: (l) => { e.logs.push(l); } },
    "../modulos/modulos": { modulosLigados: async (host, ids) => { e.perguntas++; return e.maquina === null ? null : Object.fromEntries(ids.map((id) => [id, e.maquina])); } },
    "../modulos/modulos-assinar": { assinarProduto: async () => ({ ok: true }), ofertaDoProduto: async () => (e.aVenda ? { aVenda: { slug: "mais-contas-do-claude", centavos: 9700 } } : null) },
    "../modulos/modulos-do-app": { moduloDoAppMudou: (host, id, ligado) => { e.anotou.push([host, id, ligado]); } },
  };
  const carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo]; const m = require(alvo);
  t.after(() => { Module._load = carregar; delete require.cache[alvo]; });
  return { e, m };
}
const listaDe = (...contas) => ({ pausaPeloModulo: true, contas, limiares: { sessao: 90, semanal: 90 }, atual: "padrao", proximaEm: null });
const DUAS = () => listaDe(conta("padrao"), conta("c-1", { doPlano: true, ordem: 2 }));

test("o main, com o direito: o módulo anotado vale sem ir à máquina; anotado como fora, só pausa com a máquina dizendo agora que ele não está ligado", async (t) => {
  // Módulo anotado: nada a pausar, e a máquina nem é perguntada.
  let { e, m } = montarMain(t, { anotado: true });
  let v = DUAS();
  assert.equal(await m.ajustarAoPlano("vps", v), v); assert.deepEqual([e.perguntas, e.pausas], [0, []]);
  // Anotado como fora e a máquina confirma: pausa a conta a mais, e o log diz o motivo.
  ({ e, m } = montarMain(t, { maquina: false }));
  await m.ajustarAoPlano("vps", DUAS());
  assert.deepEqual([e.perguntas, e.pausas], [1, [["vps", ["c-1"]]]]);
  assert.match(e.logs.join("\n"), /1 conta\(s\) a mais pausada\(s\): o módulo não está ligado na máquina em vps/);
  // A máquina não respondeu: fica como está.
  ({ e, m } = montarMain(t, { maquina: null }));
  v = DUAS();
  assert.equal(await m.ajustarAoPlano("vps", v), v); assert.deepEqual([e.perguntas, e.pausas], [1, []]);
  // A anotação estava velha (outro computador instalou): a máquina diz ligado, o app anota, e nada se pausa.
  ({ e, m } = montarMain(t, { maquina: true }));
  v = DUAS();
  assert.equal(await m.ajustarAoPlano("vps", v), v); assert.deepEqual(e.pausas, []);
  assert.deepEqual(e.anotou, [["vps", "contas-claude", true]]);
  // E quem estava pausado por falta do módulo volta quando ele aparece, sem entrar de novo.
  ({ e, m } = montarMain(t, { anotado: true }));
  await m.ajustarAoPlano("vps", listaDe(conta("padrao"), conta("c-1", { doPlano: true, pausada: true, ordem: 2 })));
  assert.deepEqual(e.pausas, [["vps", []]]); assert.match(e.logs.join("\n"), /contas a mais de volta em vps/);
});

test("o main: o módulo desligado vale à venda ou não, com ou sem conta do plano; e não manda no root, no Compartilhado nem no app de administração", async (t) => {
  const antigas = () => listaDe(conta("padrao"), conta("c-1", { ordem: 2 }));
  // Fora de venda, sem rede, e com a conta de antes da venda: desligado é desligado.
  for (const [nome, o] of [["fora de venda", { aVenda: false }], ["fora de venda, sem o direito", { aVenda: false, superAdmin: false }], ["sem rede", { rede: false }], ["à venda, com o direito", {}]]) {
    const { e, m } = montarMain(t, o);
    await m.ajustarAoPlano("vps", antigas());
    assert.deepEqual([e.perguntas, e.pausas], [1, [["vps", ["c-1"]]]], nome); assert.match(e.logs.join("\n"), /o módulo não está ligado na máquina/, nome);
  }
  // Ligou: voltam todas.
  const volta = montarMain(t, { anotado: true, aVenda: false, superAdmin: false });
  await volta.m.ajustarAoPlano("vps", listaDe(conta("padrao"), conta("c-1", { ordem: 2, pausada: true })));
  assert.deepEqual(volta.e.pausas, [["vps", []]]);
  // Uma conta só: nada a fazer, e a máquina nem é perguntada.
  const so = montarMain(t), umaSo = listaDe(conta("padrao")); assert.equal(await so.m.ajustarAoPlano("vps", umaSo), umaSo); assert.equal(so.e.perguntas, 0);
  // Quem fica de fora: o root e o backend de antes (sem `pausaPeloModulo`), o Compartilhado e o app de administração.
  const caps = (x) => ({ caps: { chat: true, maquinaFixa: null, paginaUnica: null, semPaginas: [], ...x } });
  for (const [nome, o, v] of [["o root", {}, { ...antigas(), pausaPeloModulo: undefined }], ["o Compartilhado", caps({ maquinaFixa: "ccc" }), antigas()], ["o app de administração", caps({ chat: false }), antigas()]]) {
    const { e, m } = montarMain(t, { ...o, lista: v });
    assert.equal(await m.ajustarAoPlano("vps", v), v, nome); assert.deepEqual([e.perguntas, e.pausas], [0, []], nome);
    assert.equal((await m.estadoDasMaisContas("vps")).pedeModulo, false, nome);
  }
  const normal = montarMain(t, { lista: antigas() }); assert.equal((await normal.m.estadoDasMaisContas("vps")).pedeModulo, true);
});

test("o main: sem o direito, à venda, quem manda é o plano: pausa as que entraram por ele, nunca as de antes, e só com o servidor confirmando", async (t) => {
  const tres = () => listaDe(conta("padrao"), conta("c-1", { doPlano: true, ordem: 2 }), conta("c-2", { ordem: 3 }));
  const sem = montarMain(t, { superAdmin: false });
  await sem.m.ajustarAoPlano("vps", tres());
  assert.deepEqual([sem.e.perguntas, sem.e.pausas], [0, [["vps", ["c-1"]]]]); assert.match(sem.e.logs.join("\n"), /o plano acabou/);
  const semRede = montarMain(t, { superAdmin: false, rede: false }), v = tres();
  assert.equal(await semRede.m.ajustarAoPlano("vps", v), v); assert.deepEqual(semRede.e.pausas, []);
  // O catálogo não respondeu (parece fora de venda): a pausa do plano não se solta por isso.
  const mudo = montarMain(t, { superAdmin: false, aVenda: false, anotado: true }), p = listaDe(conta("padrao"), conta("c-1", { doPlano: true, pausada: true, ordem: 2 }));
  assert.equal(await mudo.m.ajustarAoPlano("vps", p), p); assert.deepEqual(mudo.e.pausas, []);
});

test("o main: a conta nova. A primeira é livre; a segunda pede o módulo ligado na máquina, com a frase de onde instalar", async (t) => {
  const uma = listaDe(conta("padrao"));
  // A primeira conta da pessoa nem pergunta do módulo.
  let { e, m } = montarMain(t);
  assert.deepEqual(await m.autorizarNovaConta("vps", listaDe(conta("padrao", { logada: false }))), { doPlano: false }); assert.equal(e.perguntas, 0);
  // A segunda, com o direito: módulo anotado entra pelo plano; fora (confirmado pela máquina), recusa com onde instalar.
  ({ e, m } = montarMain(t, { anotado: true }));
  assert.deepEqual(await m.autorizarNovaConta("vps", uma), { doPlano: true }); assert.equal(e.perguntas, 0);
  ({ e, m } = montarMain(t, { maquina: false }));
  await assert.rejects(m.autorizarNovaConta("vps", uma), { message: regra.ERRO_SEM_MODULO_DAS_CONTAS }); assert.equal(e.perguntas, 1);
  assert.match(regra.ERRO_SEM_MODULO_DAS_CONTAS, /em Módulos › Adicionais, clique em Instalar no cartão Mais contas do Claude\.$/);
  // A máquina não respondeu: não recusa por falta do módulo nem deixa passar; pede para tentar de novo.
  ({ e, m } = montarMain(t, { maquina: null }));
  await assert.rejects(m.autorizarNovaConta("vps", uma), { message: regra.ERRO_SEM_RESPOSTA_DO_MODULO });
  // A anotação velha não recusa quem instalou por outro computador.
  ({ e, m } = montarMain(t, { maquina: true }));
  assert.deepEqual(await m.autorizarNovaConta("vps", uma), { doPlano: true }); assert.deepEqual(e.anotou, [["vps", "contas-claude", true]]);
  // Sem o direito, a frase continua a da assinatura; fora de venda, é de todos, com o módulo ligado.
  ({ e, m } = montarMain(t, { superAdmin: false }));
  await assert.rejects(m.autorizarNovaConta("vps", uma), /No plano gratuito você usa só a sua conta do Claude/); assert.equal(e.perguntas, 0);
  ({ e, m } = montarMain(t, { aVenda: false, superAdmin: false }));
  await assert.rejects(m.autorizarNovaConta("vps", uma), { message: regra.ERRO_SEM_MODULO_DAS_CONTAS });
  ({ e, m } = montarMain(t, { aVenda: false, superAdmin: false, anotado: true }));
  assert.deepEqual(await m.autorizarNovaConta("vps", uma), { doPlano: false });
  // No root o módulo não manda: a conta entra como sempre.
  ({ e, m } = montarMain(t, { aVenda: false }));
  assert.deepEqual(await m.autorizarNovaConta("vps", { ...uma, pausaPeloModulo: undefined }), { doPlano: false }); assert.equal(e.perguntas, 0);
});

test("o tutorial 2 some de quem só pode usar a própria conta, menos se já tem outras ou se a ficha o pede", () => {
  const c = emptyContext(), ve = (claude, filtro = null) => visibleTutorials({ ...c, claude: { ...c.claude, ...claude } }, () => true, filtro).some((t) => t.id === "contas-claude");
  assert.equal(TUTORIAIS.find((t) => t.id === "contas-claude").needsMaisContas, true);
  assert.equal(ve({}), true); assert.equal(ve({ umaConta: true }), false);
  assert.equal(ve({ umaConta: true, contasExtras: 1 }), true);
  assert.equal(ve({ umaConta: true }, ["claude-login", "contas-claude"]), true);
});

test("o main: criar passa pela trava, a lista ajusta as pausas, e só pausa com a conta confirmada no servidor", () => {
  const c = ler("src/main/ipc/client.ts");
  assert.match(c, /const \{ doPlano \} = await autorizarNovaConta\([^\n]+\n\s+const r = await criarContaClaude\(h\.host, rotulo, doPlano\)/);
  assert.match(c, /if \(doPlano && r\.conta\.doPlano !== true\) \{\s+await removerContaClaude\(h\.host, r\.conta\.id\);\s+throw/, "backend antigo ignora a marca: a conta não fica");
  assert.match(c, /"contas-claude:listar"[^\n]+ajustarAoPlano/);
  const a = ler("src/main/agente/contas-claude-adicional.ts");
  assert.ok(a.indexOf("papelConfirmado()) === null) return v;") > 0 && a.indexOf("papelConfirmado()) === null") < a.indexOf("await pausarContasClaude("));
  assert.match(ler("src/renderer/renderer.ts"), /maisContas: !caps\.chat \|\| caps\.maquinaFixa !== null \? null/);
  // O cartão segue o caminho comum dos que têm módulo, a lista lê o módulo desta máquina, e a janela relê as contas quando ele muda.
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /if \(mx !== null\) mx\.modulo = \{ id: MODULO_CONTAS_CLAUDE, repo: REPO_CONTAS_CLAUDE \};/);
  assert.match(ler("src/renderer/agente/contas-agente.ts"), /adicionarNaLista\(estadoDasMaisContas\(\), v, compartilhado, moduloDoAppNaMaquina\(ctx\.settings\?\.modulosDoApp, MODULO_CONTAS_CLAUDE, ctx\.windowHost\)\)/);
  assert.match(ler("src/renderer/renderer.ts"), /if \(contasMudou\) void refreshContasClaude\(\);/);
});
