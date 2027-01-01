// O módulo importado pelo link que a máquina tem e este computador não consegue mostrar: a cópia do repositório não
// está aqui (outro computador importou) e não deu para baixar (sem o git, sem rede até o GitHub, ou importado de uma
// pasta do outro computador). A listagem da página Módulos o deixava de fora, e quem anota onde cada módulo está
// ligado (o Tema pelo chat, os módulos do app que se instalam e os adicionais com repositório) concluía que ele tinha
// saído da máquina: a Fila e o Tema paravam de valer nela até o app ler a máquina de novo, o Inspector parava, e o
// Acesso pela web era desligado e não voltava sozinho (a pessoa tinha de permitir de novo).
//
// Na janela era o mesmo engano: os cartões da página Módulos diziam "Falta instalar" e ofereciam instalar de novo o
// que estava instalado. E no main, o módulo de um produto com o mesmo id aparecia no lugar do fork que estava na
// máquina: o seletor religava os roteiros do produto por cima dele.
//
// Aqui a listagem é a de verdade (dist/main/modulos/modulos.js). A "máquina" é uma pasta temporária, onde o roteiro de
// verdade roda em bash; o git deste computador (modulos-repos) e o resto do app são de mentira. Os cartões da janela
// também são os de verdade (dist/renderer), com a leitura que a página faz da listagem, e quem anota os módulos do app
// é o main de verdade (dist/main/modulos/modulos-do-app.js).
//
// Os casos do fim vieram da segunda revisão independente: a leitura velha da máquina (outro computador importa o fork
// depois da última listagem daqui), a ação que vem antes de qualquer leitura, o agente sem ficha numa leitura sem
// resposta, a porta que a prévia de importar deixava de contar e a pasta de outro computador. Os da terceira: remover
// (ou trocar) o módulo ligado que este computador não mostra, duas leituras da máquina ao mesmo tempo, o `requer` do
// fork ao ligar com a leitura velha, a página com o serviço parado e a pasta que existe aqui sem ser repositório.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url), M = path.join(import.meta.dirname, "../../dist/main");
const { DESLIGADO_SEM_FICHA, ehSemFicha, fraseSemImportados, moduloLigadoNaListagem, moduloNaJanela } = require("../../dist/shared/modulos-listagem.js");
const { comMaquina, modulosDoAppNasListas } = require("../../dist/shared/modulos-do-app.js");
const { CATEGORIA_DE_AGENTE } = require("../../dist/shared/modelos.js");
const { conflito, conhecidosNaListagem, importadosNaoMostrados, moduloDoRepo, pastaLocal } = require(path.join(M, "modulos/modulos-importar-core.js"));
const { repoPadrao } = require(path.join(M, "modulos/modulos-fonte-core.js"));
const doAdicional = require(path.join(M, "licenca/adicional-core.js"));
const doTema = require(path.join(M, "tema/tema-core.js"));
const { vistaDoAdicional } = await import("../../dist/renderer/recursos/adicional-core.js");
const { cartaoTema } = await import("../../dist/renderer/modulos/modulos-tema-core.js");
const { cartaoSugestoes } = await import("../../dist/renderer/modulos/modulos-sugestoes-core.js");
const { cartaoCobrinha } = await import("../../dist/renderer/modulos/modulos-cobrinha.js");
const { cartaoAcessoWeb } = await import("../../dist/renderer/lib/acesso-web-core.js");
const { sugestaoDoConexoes } = await import("../../dist/renderer/lib/mcps-core.js");
const { MODULOS_GRATIS, cartaoGratis } = await import("../../dist/renderer/modulos/modulos-gratis-core.js");
const { agentesDepoisDaListagem } = await import("../../dist/renderer/modulos/modulos-lateral-core.js");
const PAGINA = fs.readFileSync(path.join(import.meta.dirname, "../../src/renderer/modulos/modulos-page.ts"), "utf8");
const IMPORTAR = fs.readFileSync(path.join(import.meta.dirname, "../../src/main/modulos/modulos-importar.ts"), "utf8");

const HOST = "maquina-de-teste";
const REPO = (id) => `https://github.com/meu-bot-modulos/meu-bot-${id}`;
const COMMIT = (n) => String(n).repeat(40);
const PRODUTO = "meu-bot-produto";
const umModulo = (id, pasta, versao, requer, extra = {}) => ({ id, rotulo: `Módulo ${id}`, descricao: "Um módulo de teste.", versao, pasta, instalar: "instalar.sh", desinstalar: "desinstalar.sh", ...(requer === undefined ? {} : { requer }), ...extra });
const manifesto = (id, requer, extra) => ({ produto: `meu-bot-${id}`, modulos: [umModulo(id, "modulo", "0.1.0", requer, extra)] });

/** Uma resposta que o teste solta quando quiser: é como um git ou uma ida à máquina ficam "a caminho". */
function adiado() { let soltar; const p = new Promise((ok) => { soltar = ok; }); return { p, soltar }; }
/** Deixa o que está pendente andar até `chegou()` valer (sem contar tempo: cada volta esvazia a fila de promessas). */
async function ate(chegou, oQue) {
  for (let i = 0; i < 500 && !chegou(); i++) await new Promise((ok) => setImmediate(ok));
  assert.ok(chegou(), `não chegou: ${oQue}`);
}
/** O resultado de uma ação sem lançar: { ok: o valor } ou { erro: o que ela lançou }. */
const tentar = (p) => p.then((ok) => ({ ok }), (erro) => ({ erro }));
/** Carrega um módulo do main de verdade com as dependências de mentira (só para ele; o carregador volta ao que era). */
function carregarCom(t, alvo, falsos) {
  const carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo];
  t.after(() => { delete require.cache[alvo]; });
  try { return require(alvo); } finally { Module._load = carregar; }
}

/**
 * A listagem de verdade com a máquina numa pasta temporária. `naMaquina`: os módulos que estão nela, por id, com
 * `ligado`, o `commit` de cada um (importado pelo link; sem `commit`, está só instalado, como o de um produto), a
 * `url` de onde veio (sem ela, o repositório de teste do id), o que ele `requer` e o que mais o manifesto dele traz
 * (`extra`: a página, a categoria). `produto`: os módulos (id, versão, `requer` e `extra`) do produto de módulos deste
 * app, já baixado neste computador.
 * `st.copias` são os commits cuja cópia está neste computador; `st.git` é o que o git deste computador responde ao
 * baixar uma que falta, e `st.gitDe[commit]` segura a resposta de um commit até o teste soltar (`adiado`);
 * `st.outroId` e `st.ilegiveis` estragam a cópia de um commit; `st.fora` deixa a máquina sem responder;
 * `st.semOrigens` e `st.semListagem` fazem falhar esse tanto de leituras só dos importados (a que a ação faz antes de
 * agir) ou de listagens; `st.licenca` é a leitura da licença, uma ida à máquina que o teste pode segurar;
 * `st.aoResponder` roda depois de a máquina responder e antes de o app receber (a resposta fica a caminho);
 * `st.pagina` é o que a máquina diz do serviço da página de um módulo. `st.ssh` anota o tipo de cada comando que foi à
 * máquina, `st.enviados` cada roteiro que o app mandou rodar nela e `st.roteiros` qual foi (instalar, desinstalar ou
 * testar). `importarDeFora` faz o que outro computador faria: grava o origem.json na máquina, sem este app ficar
 * sabendo. `criarCopia` deixa aqui a cópia de um commit com o modulos.json dela, como o git faz para a prévia de
 * importar. `importar()` carrega o importar e o remover de verdade (modulos-importar.js) por cima desta listagem, e
 * `maquina(id)` diz o que ficou na máquina (o commit do origem.json e a marca de ligado).
 */
function montar(t, naMaquina, produto = null) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "importado-sem-copia-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const st = { copias: new Set(), git: { ok: false, resultado: "sem-git", detalhe: "" }, gitDe: {}, ultimo: {}, pedidos: [], apagadas: [], fora: false, semOrigens: 0, semListagem: 0, outroId: {}, ilegiveis: new Set(), licenca: async () => null, aoResponder: null, pagina: null, ssh: [], enviados: [], roteiros: [], gravados: [] };
  const SEM_SSH = { code: 255, stdout: "", stderr: "ssh: connect to host maquina-de-teste: Operation timed out" };
  const pastaRepo = (commit) => path.join(home, "copias", commit);
  const pastaNaMaquina = (id) => path.join(home, ".local", "share", "meu-bot", "modulos", id);
  // O que a cópia de cada commit traz: a de um commit antigo segue legível depois que a máquina passa para outro.
  const porCommit = new Map();
  const copiaDe = (id, commit, mais) => {
    porCommit.set(commit, { id, requer: mais.requer ?? naMaquina[id]?.requer, extra: mais.extra ?? naMaquina[id]?.extra });
    fs.mkdirSync(path.join(pastaRepo(commit), "modulo"), { recursive: true });
    for (const roteiro of ["instalar.sh", "testar.sh"]) fs.writeFileSync(path.join(pastaRepo(commit), "modulo", roteiro), "#!/bin/bash\n");
  };
  const importarDeFora = (id, commit, url = REPO(id), mais = {}) => {
    copiaDe(id, commit, mais);
    fs.mkdirSync(pastaNaMaquina(id), { recursive: true });
    fs.writeFileSync(path.join(pastaNaMaquina(id), "origem.json"), JSON.stringify({ url, commit, em: "2026-12-29T12:00:00Z" }));
  };
  const criarCopia = (id, commit, mais = {}) => {
    copiaDe(id, commit, mais);
    fs.writeFileSync(path.join(pastaRepo(commit), "modulos.json"), JSON.stringify(manifesto(id, mais.requer, mais.extra)));
    st.copias.add(commit); st.ultimo[REPO(id)] = commit;
  };
  for (const [id, m] of Object.entries(naMaquina)) {
    fs.mkdirSync(pastaNaMaquina(id), { recursive: true });
    fs.writeFileSync(path.join(pastaNaMaquina(id), "VERSION"), "0.1.0\n");
    if (m.ligado) fs.writeFileSync(path.join(pastaNaMaquina(id), "ligado"), "");
    if (m.commit !== undefined) importarDeFora(id, m.commit, m.url);
  }
  if (produto !== null) {
    const fonte = path.join(home, "modulos-fonte");
    for (const m of produto) {
      fs.mkdirSync(path.join(fonte, PRODUTO, m.id), { recursive: true });
      for (const roteiro of ["instalar.sh", ...(m.extra?.testar === undefined ? [] : [m.extra.testar])]) fs.writeFileSync(path.join(fonte, PRODUTO, m.id, roteiro), "#!/bin/bash\n");
    }
    fs.writeFileSync(path.join(fonte, PRODUTO, "modulos.json"), JSON.stringify({ produto: PRODUTO, modulos: produto.map((m) => umModulo(m.id, m.id, m.versao, m.requer, m.extra)) }));
    fs.writeFileSync(path.join(fonte, `${PRODUTO}.json`), JSON.stringify({ url: repoPadrao(PRODUTO), commit: "abc1234", em: "2026-12-29T12:00:00Z" }));
  }
  const nada = () => undefined;
  const tipoDe = (script) => (script.endsWith("echo FIM=1\n") ? "origens" : /cred=ok/.test(script) ? "cred" : /opcoes=ok/.test(script) ? "opcoes" : /pagina token=/.test(script) ? "pagina" : /gw=/.test(script) ? "listagem" : "outro");
  const roteiroDe = (cmd) => (/ desligado"$/.test(cmd) ? "desinstalar" : / ligado \(/.test(cmd) ? "instalar" : "testar");
  const arquivos = (dir, rel = "") => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(dir, path.join(rel, e.name)) : [{ caminho: path.join(rel, e.name), bytes: 1, link: false }]));
  const falsos = {
    electron: { app: { getPath: () => home } },
    "../app/variant": { caps: () => ({ modulos: produto === null ? null : PRODUTO, addons: produto === null ? [] : [{ nome: PRODUTO, rotulo: "Produto de teste", modulos: true, semLicenca: true }], ponteLocal: false, ponteLocalPedida: false }) },
    "../app/settings": { getModulosRepo: () => "" },
    "../licenca/licenca-maquina": { lerLicenca: (host) => st.licenca(host) },
    "../licenca/licenca": { acessoAddon: () => "sem", acessoModulos: () => "sem" },
    "../maquina/backend": { log: nada },
    "../maquina/hostProbe": { enviarModulo: async (_host, id, pasta, cmd) => { st.enviados.push({ id, pasta }); st.roteiros.push(roteiroDe(cmd)); return { ok: true, log: [`✓ ${id}`] }; } },
    "../maquina/tunnel": { ensureForwardExtra: async () => null },
    "../maquina/localBackend": { LOCAL_HOST: "local" },
    "../google/planilha": { lerValoresPlanilha: async () => null },
    // O roteiro que a listagem monta roda de verdade, com a pasta temporária no lugar do HOME da máquina. O que grava
    // chaves ou opções não roda: fica anotado em `st.gravados`, com a resposta de quem gravou.
    "../whatsapp/whatsapp": {
      runSsh: async (_host, script) => {
        const tipo = tipoDe(script);
        st.ssh.push(tipo);
        if (st.fora) return SEM_SSH;
        // Só a leitura dos importados, a que a ação faz antes de agir, termina assim (a listagem lê tudo de uma vez).
        if (tipo === "origens" && st.semOrigens > 0) { st.semOrigens--; return SEM_SSH; }
        if (tipo === "listagem" && st.semListagem > 0) { st.semListagem--; return SEM_SSH; }
        let r;
        if (tipo === "cred" || tipo === "opcoes") { st.gravados.push(tipo); r = { code: 0, stdout: `${tipo}=ok\n`, stderr: "" }; }
        else if (tipo === "pagina" && st.pagina !== null) r = { code: 0, stdout: `${st.pagina}\n`, stderr: "" };
        else { const x = spawnSync("bash", ["-c", script], { env: { ...process.env, HOME: home }, encoding: "utf8" }); r = { code: x.status, stdout: x.stdout, stderr: x.stderr }; }
        // A máquina já respondeu (o comando rodou nela); `st.aoResponder` segura a resposta a caminho deste computador.
        if (st.aoResponder !== null) await st.aoResponder(tipo);
        return r;
      },
    },
    "../whatsapp/whatsapp-capacidades": { WA_MOTOR_SH: "MOTOR=" },
    "./modulos-repos": {
      copiaExiste: (_url, commit) => st.copias.has(commit),
      // Como o de verdade: a cópia que já está aqui serve, e a que falta é pedida ao git (`st.gitDe` segura a resposta
      // dele). Sem commit, é o último do repositório (o que a prévia de importar pede).
      garantirRepo: (url, pedido) => {
        const commit = pedido ?? st.ultimo[url.replace(/\.git$/, "")];
        st.pedidos.push(commit);
        const p = st.gitDe[commit]?.p ?? Promise.resolve(st.copias.has(commit) ? { ok: true, dir: pastaRepo(commit), commit, data: null } : st.git);
        return p.then((r) => { if (r.ok) st.copias.add(commit); return r; });
      },
      fraseRepo: (r) => `o git respondeu ${r.resultado}`,
      moduloDaCopia: (url, commit) => {
        if (st.ilegiveis.has(commit)) throw new Error("não li o modulos.json da cópia");
        const x = porCommit.get(commit), r = moduloDoRepo(manifesto(st.outroId[commit] ?? x.id, x.requer, x.extra));
        return { produto: r.produto, modulo: { ...r.modulo, repo: { url, commit } } };
      },
      pastaRepo: (_url, commit) => pastaRepo(commit),
      apagarCopia: async (_url, commit) => { st.apagadas.push(commit); st.copias.delete(commit); },
      arquivosDaCopia: (dir) => arquivos(dir),
      // O git deste computador não alcança o repositório do produto: a cópia que já está aqui continua valendo.
      git: async () => ({ code: 1, stdout: "", stderr: "" }),
      ultimaLinha: (s) => s,
    },
  };
  const m = carregarCom(t, path.join(M, "modulos/modulos.js"), falsos);
  const importar = () => carregarCom(t, path.join(M, "modulos/modulos-importar.js"), { "./modulos": m, "./modulos-repos": falsos["./modulos-repos"], "../whatsapp/whatsapp": falsos["../whatsapp/whatsapp"], "../maquina/backend": falsos["../maquina/backend"], "../auditoria/auditoria": { registrar: async () => undefined } });
  const maquina = (id) => { const origem = path.join(pastaNaMaquina(id), "origem.json"); return { commit: fs.existsSync(origem) ? JSON.parse(fs.readFileSync(origem, "utf8")).commit : null, ligado: fs.existsSync(path.join(pastaNaMaquina(id), "ligado")) }; };
  const lista = async (chave) => (await m.listarModulos(HOST)).find((l) => l.produto === chave);
  return { m, st, home, importarDeFora, criarCopia, importar, maquina, pastaDoProduto: (id) => path.join(home, "modulos-fonte", PRODUTO, id), pastaDaCopia: (commit) => path.join(pastaRepo(commit), "modulo"), meus: () => lista("importados"), doProduto: () => lista(PRODUTO), listar: () => m.listarModulos(HOST) };
}

/** Quem anota os módulos do app, de verdade (dist/main/modulos/modulos-do-app.js), com as configurações, as janelas e os dois recursos de mentira. */
function montarAnotador(t, inicio) {
  const e = { mapa: inicio, avisos: 0, parou: 0, semModulo: 0 };
  const falsos = {
    "../acesso-web/acesso-web": { acessoWebSemModulo: async () => { e.semModulo++; } },
    "../app/settings": {
      getModulosDoAppHosts: () => e.mapa, settingsView: () => ({}),
      setModuloDoAppHost: (modulo, host, ligado) => { const depois = comMaquina(e.mapa, modulo, host, ligado); if (depois === e.mapa) return false; e.mapa = depois; return true; },
    },
    "../app/windows": { broadcast: () => { e.avisos++; } },
    "../controle-remoto/controle-remoto": { desligarSemModulo: () => { e.semControle = (e.semControle ?? 0) + 1; } },
    "../inspector/inspector": { pararInspector: () => { e.parou++; } },
    "../maquina/backend": { log: () => undefined },
  };
  const alvo = path.join(M, "modulos/modulos-do-app.js"), carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo];
  let m;
  try { m = require(alvo); } finally { Module._load = carregar; }
  t.after(() => { delete require.cache[alvo]; });
  return { e, m };
}

test("a regra de quem anota: conta o que a página mostra e o que a máquina disse do que não deu para mostrar", () => {
  const lista = (modulos, naoMostrados, erroMaquina = null) => ({ erroMaquina, modulos: Object.entries(modulos).map(([id, ligado]) => ({ id, estado: { ligado } })), ...(naoMostrados === undefined ? {} : { naoMostrados }) });
  assert.equal(moduloLigadoNaListagem([lista({ fila: true })], "fila"), true);
  assert.equal(moduloLigadoNaListagem([lista({ fila: false })], "fila"), false);
  assert.equal(moduloLigadoNaListagem([lista({})], "fila"), false, "não está na máquina");
  assert.equal(moduloLigadoNaListagem([], "fila"), false);
  assert.equal(moduloLigadoNaListagem([lista({}, [{ id: "fila", ligado: true }])], "fila"), true, "a cópia não está aqui, mas a máquina disse que ele está ligado");
  assert.equal(moduloLigadoNaListagem([lista({}, [{ id: "fila", ligado: false }])], "fila"), false, "instalado e desligado na máquina");
  assert.equal(moduloLigadoNaListagem([lista({}, [{ id: "tema", ligado: true }])], "fila"), false, "o de outro módulo não conta");
  assert.equal(moduloLigadoNaListagem([lista({ tema: true }), lista({}, [{ id: "fila", ligado: true }])], "fila"), true, "em qualquer das listas");
  assert.equal(moduloLigadoNaListagem([lista({}, [{ id: "fila", ligado: true }]), lista({}, undefined, "a máquina não respondeu")], "fila"), null, "sem resposta, fica o que se sabia");
  // Os três que anotam passam pela mesma regra.
  const semCopia = [lista({ claude: true }), lista({}, [{ id: "fila", ligado: true }, { id: "tema", ligado: true }, { id: "acesso-web", ligado: true }, { id: "inspector", ligado: false }])];
  assert.equal(doAdicional.moduloLigadoNasListas(semCopia, "fila"), true);
  assert.equal(doTema.moduloLigadoNasListas(semCopia), true);
  assert.deepEqual(modulosDoAppNasListas(semCopia), { cobrinha: false, inspector: false, "acesso-web": true, "controle-externo": false, "contas-claude": false });
});

test("os importados que a listagem não mostra: os que estão na máquina e não entraram, com o que ela disse de cada um", () => {
  const estado = { fila: { ligado: true }, tema: { ligado: false }, cobrinha: { ligado: true } };
  assert.deepEqual(importadosNaoMostrados(["tema", "fila", "cobrinha"], ["cobrinha"], estado), [{ id: "fila", ligado: true }, { id: "tema", ligado: false }], "em ordem de id, sem o que foi mostrado");
  assert.deepEqual(importadosNaoMostrados(["fila"], ["fila"], estado), []);
  assert.deepEqual(importadosNaoMostrados([], [], estado), []);
  assert.deepEqual(importadosNaoMostrados(["anexos"], [], estado), [{ id: "anexos", ligado: false }], "a máquina não disse nada dele: não se dá por ligado");
  assert.deepEqual(importadosNaoMostrados(["fila", "fila"], [], estado), [{ id: "fila", ligado: true }], "sem repetir");
  // A porta é a do módulo de produto com o mesmo id, quando ele tem página; a de outro módulo não é emprestada.
  const doProduto = [{ id: "fila", pagina: { porta: 8890 } }, { id: "tema", pagina: null }, { id: "crm", pagina: { porta: 8700 } }];
  assert.deepEqual(importadosNaoMostrados(["tema", "fila", "anexos"], [], estado, doProduto), [{ id: "anexos", ligado: false }, { id: "fila", ligado: true, porta: 8890 }, { id: "tema", ligado: false }]);
});

test("a listagem num computador sem o git: o importado por outro computador não aparece, e segue ligado para quem anota", async (t) => {
  const { st, listar } = montar(t, { fila: { ligado: true, commit: COMMIT(1) }, tema: { ligado: true, commit: COMMIT(2) }, "acesso-web": { ligado: true, commit: COMMIT(3) }, cobrinha: { ligado: false, commit: COMMIT(4) } });
  const listas = await listar();
  const meus = listas.find((l) => l.produto === "importados");
  assert.equal(meus.erroMaquina, null);
  assert.deepEqual(meus.modulos, [], "sem a cópia do repositório, a página não tem o que mostrar");
  assert.deepEqual(st.pedidos.toSorted(), [COMMIT(1), COMMIT(2), COMMIT(3), COMMIT(4)], "tentou baixar cada uma");
  assert.equal(meus.avisos.length, 4, "e diz por que cada um ficou de fora");
  assert.ok(meus.avisos.some((a) => a === "não baixei fila (meu-bot-modulos/meu-bot-fila): o git respondeu sem-git"), meus.avisos.join(" | "));
  assert.deepEqual(meus.naoMostrados, [{ id: "acesso-web", ligado: true }, { id: "cobrinha", ligado: false }, { id: "fila", ligado: true }, { id: "tema", ligado: true }]);
  // Quem anota: nada do que está ligado na máquina vira desligado.
  assert.equal(doAdicional.moduloLigadoNasListas(listas, "fila"), true, "a Fila continua valendo na máquina");
  assert.equal(doTema.moduloLigadoNasListas(listas), true, "o Tema também");
  assert.deepEqual(modulosDoAppNasListas(listas), { cobrinha: false, inspector: false, "acesso-web": true, "controle-externo": false, "contas-claude": false }, "o Acesso pela web não é dado por removido; a cobrinha está desligada na máquina, e o Inspector nem está nela");
});

test("o main de verdade com essa listagem: o Inspector não para e o Acesso pela web não é desligado", async (t) => {
  const { listar } = montar(t, { inspector: { ligado: true, commit: COMMIT(1) }, "acesso-web": { ligado: true, commit: COMMIT(2) }, cobrinha: { ligado: true, commit: COMMIT(3) } });
  const inicio = { cobrinha: [HOST], inspector: [HOST], "acesso-web": [HOST] };
  const { e, m } = montarAnotador(t, inicio);
  m.anotarModulosDoApp(HOST, await listar());
  assert.deepEqual(e.mapa, inicio, "a máquina segue anotada nos três");
  assert.deepEqual([e.parou, e.semModulo, e.avisos], [0, 0, 0], "nada parou, nada foi desligado, nenhuma janela repintou");
  // A contraprova: quando a máquina responde que não tem mais nenhum dos três, aí sim o que estava de pé para.
  m.anotarModulosDoApp(HOST, [{ erroMaquina: null, modulos: [], naoMostrados: [] }]);
  assert.deepEqual(e.mapa, {});
  assert.deepEqual([e.parou, e.semModulo, e.avisos], [1, 1, 1]);
});

test("a listagem com a cópia neste computador: o módulo aparece, e nada fica de fora", async (t) => {
  const { st, meus } = montar(t, { fila: { ligado: true, commit: COMMIT(1) }, tema: { ligado: false, commit: COMMIT(2) } });
  st.copias.add(COMMIT(1));
  st.git = { ok: true, dir: "", commit: COMMIT(2), data: null };
  const l = await meus();
  assert.deepEqual(st.pedidos, [COMMIT(2)], "só baixa a cópia que falta");
  assert.deepEqual(l.modulos.map((m) => [m.id, m.estado.ligado, m.origem.commit]), [["fila", true, COMMIT(1)], ["tema", false, COMMIT(2)]]);
  assert.deepEqual(l.naoMostrados, []);
  assert.deepEqual(l.avisos, []);
  assert.equal(moduloLigadoNaListagem([l], "fila"), true); assert.equal(moduloLigadoNaListagem([l], "tema"), false);
});

test("a listagem com uma cópia aqui e outra não: cada módulo conta uma vez, pelo que a máquina disse", async (t) => {
  const { st, meus } = montar(t, { fila: { ligado: true, commit: COMMIT(1) }, tema: { ligado: true, commit: COMMIT(2) } });
  st.copias.add(COMMIT(1));
  const l = await meus();
  assert.deepEqual(l.modulos.map((m) => m.id), ["fila"]);
  assert.deepEqual(l.naoMostrados, [{ id: "tema", ligado: true }]);
  assert.equal(l.avisos.length, 1);
});

test("a cópia que não serve: o manifesto que não se lê e o que traz outro módulo também ficam de fora com o motivo", async (t) => {
  const { st, meus } = montar(t, { fila: { ligado: true, commit: COMMIT(1) }, tema: { ligado: false, commit: COMMIT(2) } });
  st.copias.add(COMMIT(1)); st.copias.add(COMMIT(2));
  st.ilegiveis.add(COMMIT(1)); st.outroId[COMMIT(2)] = "aparencia";
  const l = await meus();
  assert.deepEqual(st.pedidos, [], "as duas cópias estão aqui: não há o que baixar");
  assert.deepEqual(l.modulos, []);
  assert.deepEqual(l.naoMostrados, [{ id: "fila", ligado: true }, { id: "tema", ligado: false }], "seguem com o que a máquina disse");
  assert.deepEqual(l.avisos, ["fila: não li o modulos.json da cópia", "tema: meu-bot-modulos/meu-bot-tema traz o módulo aparencia nesse commit, não o tema"], "um motivo para cada um: é o que a frase de Meus módulos promete");
});

test("a máquina que não respondeu: a listagem vem com o erro, e quem anota não conclui nada", async (t) => {
  const { st, listar } = montar(t, { fila: { ligado: true, commit: COMMIT(1) } });
  // Uma primeira listagem deu certo (o app guarda os importados que leu); na seguinte, a máquina não responde.
  assert.deepEqual((await listar()).find((l) => l.produto === "importados").naoMostrados, [{ id: "fila", ligado: true }]);
  st.fora = true;
  const listas = await listar();
  const meus = listas.find((l) => l.produto === "importados");
  assert.match(meus.erroMaquina, /não consegui ler os módulos na máquina/);
  assert.deepEqual(meus.naoMostrados, [], "sem resposta, a listagem não inventa o que a máquina teria dito");
  assert.equal(doAdicional.moduloLigadoNasListas(listas, "fila"), null);
  assert.equal(doTema.moduloLigadoNasListas(listas), null);
  assert.equal(modulosDoAppNasListas(listas), null);
});

/* ---------- o fork no lugar do módulo de um produto: sem a cópia aqui, os roteiros do produto não rodam por cima dele ---------- */

test("o produto com o mesmo id de um fork que este computador não mostra: a ficha do produto sai da lista, com o motivo", async (t) => {
  // Na máquina está o fork da Fila (0.1.0), importado por outro computador; o produto deste app traz a Fila 0.2.0.
  const { st, m, meus, doProduto } = montar(t, { fila: { ligado: true, commit: COMMIT(1) }, tema: { ligado: true } }, [{ id: "fila", versao: "0.2.0" }, { id: "tema", versao: "0.2.0" }]);
  const p = await doProduto();
  assert.deepEqual(p.modulos.map((x) => [x.id, x.estado.ligado, x.desatualizado]), [["tema", true, true]], "só o que é mesmo do produto na máquina");
  assert.deepEqual(p.avisos, ["no lugar de fila esta máquina tem o importado pelo link, que este computador não conseguiu mostrar (o motivo está em Meus módulos)"]);
  assert.deepEqual((await meus()).naoMostrados, [{ id: "fila", ligado: true }]);
  // O seletor atualiza sozinho o que está ligado numa versão anterior: o Tema do produto, e não a Fila do fork.
  const linhas = [];
  await m.atualizarModulos(HOST, (l) => linhas.push(l));
  assert.deepEqual(st.enviados.map((e) => e.id), ["tema"], linhas.join(" | "));
  assert.ok(!linhas.some((l) => l.includes("fila")), linhas.join(" | "));
  // Com a máquina sem responder, a ficha do produto continua fora (o app já sabe do fork), e a lista não promete um
  // motivo que Meus módulos, sem ter lido a máquina, não traz.
  st.fora = true;
  const mudo = await doProduto();
  assert.match(mudo.erroMaquina, /não consegui ler os módulos na máquina/);
  assert.deepEqual([mudo.modulos.map((x) => x.id), mudo.avisos], [["tema"], []]);
});

test("ligar ou desligar o fork sem a cópia aqui: a ação falha com o motivo, e nada do produto roda na máquina", async (t) => {
  const { st, m } = montar(t, { fila: { ligado: true, commit: COMMIT(1) } }, [{ id: "fila", versao: "0.2.0" }]);
  await assert.rejects(m.ligarModulo(HOST, "fila"), /^Error: não baixei fila \(meu-bot-modulos\/meu-bot-fila\): o git respondeu sem-git$/);
  await assert.rejects(m.desligarModulo(HOST, "fila"), /^Error: não baixei fila \(meu-bot-modulos\/meu-bot-fila\): o git respondeu sem-git$/);
  assert.deepEqual(st.enviados, []);
  // A cópia que chega e traz outro módulo também não libera os roteiros do produto.
  st.copias.add(COMMIT(1)); st.outroId[COMMIT(1)] = "outro";
  await assert.rejects(m.ligarModulo(HOST, "fila"), /^Error: fila está nesta máquina, importado pelo link \(meu-bot-modulos\/meu-bot-fila\), e este computador não conseguiu mostrá-lo: o motivo está em Meus módulos$/);
  assert.deepEqual(st.enviados, []);
});

test("as contraprovas do produto: sem fork na máquina o seletor atualiza o módulo dele, e com a cópia aqui quem age é o fork", async (t) => {
  // Sem importado nenhum: a Fila ligada na máquina é a do produto, numa versão anterior, e o seletor a atualiza.
  const semFork = montar(t, { fila: { ligado: true } }, [{ id: "fila", versao: "0.2.0" }]);
  assert.deepEqual((await semFork.doProduto()).modulos.map((x) => [x.id, x.desatualizado]), [["fila", true]]);
  await semFork.m.atualizarModulos(HOST, () => undefined);
  assert.deepEqual(semFork.st.enviados, [{ id: "fila", pasta: path.join(semFork.home, "modulos-fonte", PRODUTO, "fila") }]);
  // Com a cópia do fork neste computador: a ficha é a dele (Meus módulos), e desligar roda os roteiros dele.
  const comCopia = montar(t, { fila: { ligado: true, commit: COMMIT(1) } }, [{ id: "fila", versao: "0.2.0" }]);
  comCopia.st.copias.add(COMMIT(1));
  assert.deepEqual((await comCopia.doProduto()).modulos, []);
  assert.deepEqual((await comCopia.meus()).modulos.map((x) => x.id), ["fila"]);
  await comCopia.m.desligarModulo(HOST, "fila");
  assert.deepEqual(comCopia.st.enviados, [{ id: "fila", pasta: path.join(comCopia.home, "copias", COMMIT(1), "modulo") }]);
});

test("ligar um módulo que requer outro sem ficha aqui: ligado na máquina, serve; desligado, a frase diz o que há", async (t) => {
  const maquina = (baseLigado) => ({ painel: { ligado: false, commit: COMMIT(1), requer: ["base"] }, base: { ligado: baseLigado, commit: COMMIT(2) } });
  const ligado = montar(t, maquina(true));
  ligado.st.copias.add(COMMIT(1));
  assert.equal((await ligado.m.ligarModulo(HOST, "painel")).ok, true);
  assert.deepEqual(ligado.st.enviados.map((e) => e.id), ["painel"], "o requerido já está ligado na máquina: só o Painel é ligado");
  const desligado = montar(t, maquina(false));
  desligado.st.copias.add(COMMIT(1));
  assert.deepEqual(await desligado.m.ligarModulo(HOST, "painel"), { ok: false, log: ["Módulo painel precisa do módulo base, que está nesta máquina desligado e este computador não conseguiu mostrar para ligar: o motivo está em Meus módulos"] });
  assert.deepEqual(desligado.st.enviados, []);
  // O que a máquina não tem mesmo continua com a frase de sempre.
  const semBase = montar(t, { painel: { ligado: false, commit: COMMIT(1), requer: ["base"] } });
  semBase.st.copias.add(COMMIT(1));
  assert.match((await semBase.m.ligarModulo(HOST, "painel")).log[0], /precisa do módulo base, que esta máquina não tem: importe-o/);
});

test("o requerido preso: nada é ligado antes da recusa, e numa cadeia a frase cita quem o requer", async (t) => {
  const preso = (quem) => `${quem} precisa do módulo base, que está nesta máquina desligado e este computador não conseguiu mostrar para ligar: o motivo está em Meus módulos`;
  // O Painel requer o Outro (com ficha aqui, desligado) e a Base (sem ficha). Com a Base desligada, o Outro era ligado
  // e só depois vinha a recusa: a máquina ficava com metade do caminho.
  const maquina = (baseLigada) => ({ painel: { ligado: false, commit: COMMIT(1), requer: ["outro", "base"] }, outro: { ligado: false, commit: COMMIT(3) }, base: { ligado: baseLigada, commit: COMMIT(2) } });
  const dois = montar(t, maquina(false));
  dois.st.copias.add(COMMIT(1)); dois.st.copias.add(COMMIT(3));
  assert.deepEqual(await dois.m.ligarModulo(HOST, "painel"), { ok: false, log: [preso("Módulo painel")] });
  assert.deepEqual(dois.st.enviados, [], "nem o Outro, que dava para ligar");
  // A contraprova: com a Base ligada na máquina, o Outro é ligado antes e o Painel depois.
  const serve = montar(t, maquina(true));
  serve.st.copias.add(COMMIT(1)); serve.st.copias.add(COMMIT(3));
  assert.equal((await serve.m.ligarModulo(HOST, "painel")).ok, true);
  assert.deepEqual(serve.st.enviados.map((e) => e.id), ["outro", "painel"]);
  // Na cadeia (o Painel requer o Meio, que requer a Base), quem precisa da Base é o Meio, e a frase diz isso. O Alheio
  // também requer a Base, mas não está no caminho do Painel: não é ele que a frase cita.
  const cadeia = montar(t, { painel: { ligado: false, commit: COMMIT(1), requer: ["meio"] }, meio: { ligado: false, commit: COMMIT(3), requer: ["base"] }, base: { ligado: false, commit: COMMIT(2) }, alheio: { ligado: false, commit: COMMIT(4), requer: ["base"] } });
  for (const n of [1, 3, 4]) cadeia.st.copias.add(COMMIT(n));
  assert.deepEqual(await cadeia.m.ligarModulo(HOST, "painel"), { ok: false, log: [preso("Módulo meio")] });
  assert.deepEqual(cadeia.st.enviados, []);
});

/* ---------- a leitura da máquina que este app tem em mãos pode estar velha, ou nem existir ---------- */
const PRODUTO_FILA = [{ id: "fila", versao: "0.2.0", extra: { testar: "testar.sh" } }];
const NAO_BAIXEI_FILA = /^Error: não baixei fila \(meu-bot-modulos\/meu-bot-fila\): o git respondeu sem-git$/;
/** As ações da página que rodam um roteiro do módulo ou gravam na máquina. */
const ACOES = {
  desligar: (m) => m.desligarModulo(HOST, "fila"),
  testar: (m) => m.testarModulo(HOST, "fila"),
  ligar: (m) => m.ligarModulo(HOST, "fila"),
  "salvar as opções": (m) => m.salvarOpcoes(HOST, "fila", {}),
  "salvar as chaves": (m) => m.salvarCredenciais(HOST, "fila", {}),
};

test("a leitura velha: outro computador importa o fork depois da última listagem daqui, e nenhuma ação roda por cima dele", async (t) => {
  for (const [nome, agir] of Object.entries(ACOES)) {
    const { st, m, doProduto, importarDeFora } = montar(t, { fila: { ligado: true } }, PRODUTO_FILA);
    // Este app lê a máquina: a Fila é a do produto. Depois, outro computador importa um fork com o mesmo id.
    assert.deepEqual((await doProduto()).modulos.map((x) => x.id), ["fila"], nome);
    importarDeFora("fila", COMMIT(1));
    await assert.rejects(agir(m), NAO_BAIXEI_FILA, nome);
    assert.deepEqual([st.enviados, st.gravados], [[], []], `${nome}: nada rodou nem foi gravado na máquina`);
  }
});

test("as contraprovas da leitura velha: sem fork cada ação segue pelo produto, e com o git aqui quem age é o fork", async (t) => {
  const esperado = { desligar: [["fila"], []], testar: [["fila"], []], ligar: [["fila"], []], "salvar as opções": [["fila"], ["opcoes"]], "salvar as chaves": [[], ["cred"]] };
  for (const [nome, agir] of Object.entries(ACOES)) {
    const { st, m, home, doProduto } = montar(t, { fila: { ligado: true } }, PRODUTO_FILA);
    await doProduto();
    await agir(m);
    assert.deepEqual([st.enviados.map((e) => e.id), st.gravados], esperado[nome], nome);
    for (const e of st.enviados) assert.equal(e.pasta, path.join(home, "modulos-fonte", PRODUTO, "fila"), `${nome}: os roteiros são os do produto`);
  }
  // Com o git neste computador, a leitura que a ação faz traz a cópia do fork, e é o desinstalar dele que roda.
  const comGit = montar(t, { fila: { ligado: true } }, PRODUTO_FILA);
  await comGit.doProduto();
  comGit.importarDeFora("fila", COMMIT(1));
  comGit.st.git = { ok: true, dir: "", commit: COMMIT(1), data: null };
  await comGit.m.desligarModulo(HOST, "fila");
  assert.deepEqual(comGit.st.enviados, [{ id: "fila", pasta: path.join(comGit.home, "copias", COMMIT(1), "modulo") }]);
});

test("a leitura que a ação faz é só dos origem.json: das cópias que faltam, ela baixa a do módulo em que age", async (t) => {
  // A máquina tem a Fila do produto e o Tema, importado por outro computador e sem a cópia aqui.
  const { st, m, doProduto, importarDeFora } = montar(t, { fila: { ligado: true }, tema: { ligado: true, commit: COMMIT(2) } }, PRODUTO_FILA);
  await doProduto();
  assert.deepEqual(st.pedidos, [COMMIT(2)], "a listagem tenta baixar a que falta");
  st.pedidos.length = 0;
  await m.desligarModulo(HOST, "fila");
  assert.deepEqual([st.enviados.map((e) => e.id), st.pedidos], [["fila"], []], "desligar a Fila não tenta de novo a cópia do Tema: cada tentativa do git pode levar minutos");
  importarDeFora("fila", COMMIT(1));
  await assert.rejects(m.testarModulo(HOST, "fila"), NAO_BAIXEI_FILA);
  assert.deepEqual(st.pedidos, [COMMIT(1)], "só a do módulo da ação");
});

test("a ação antes de qualquer leitura: sem conseguir ler os importados, o que roda ou grava na máquina falha com o motivo", async (t) => {
  const semLer = /^Error: não consegui ler os módulos importados na máquina: ssh: connect to host maquina-de-teste: Operation timed out$/;
  // Desligar, testar e salvar as chaves lêem os importados e agem. Ligar e salvar as opções listam a máquina antes, e
  // é a listagem que acha o fork.
  const recusa = { desligar: semLer, testar: semLer, ligar: NAO_BAIXEI_FILA, "salvar as opções": NAO_BAIXEI_FILA, "salvar as chaves": semLer };
  for (const [nome, agir] of Object.entries(ACOES)) {
    // Na máquina está o fork que outro computador importou; este app acabou de abrir e ainda não leu nada dela. A
    // primeira leitura dos importados falha (a conexão caiu e voltou): a falha era engolida, e a ação seguia pelo
    // módulo do produto.
    const { st, m } = montar(t, { fila: { ligado: true, commit: COMMIT(1) } }, PRODUTO_FILA);
    st.semOrigens = 1;
    await assert.rejects(agir(m), recusa[nome], nome);
    // A leitura seguinte dá certo, e a recusa passa a ser a do fork sem a cópia aqui.
    await assert.rejects(agir(m), NAO_BAIXEI_FILA, nome);
    assert.deepEqual([st.enviados, st.gravados], [[], []], nome);
  }
});

test("o importado de uma pasta de outro computador: o motivo é a pasta que não existe aqui, e não um repositório privado", async (t) => {
  const { st, m, home, meus, importarDeFora } = montar(t, { painel: { ligado: true } });
  const pasta = path.join(home, "pasta-do-outro-computador"), url = `file://${pasta}`;
  assert.equal(pastaLocal(url), pasta, "a pasta temporária cabe no formato das pastas de origem");
  importarDeFora("painel", COMMIT(1), url);
  // O git, com uma pasta que não acha, responde como responde a um repositório que não consegue ler.
  st.git = { ok: false, resultado: "sem-acesso", detalhe: "" };
  const semPasta = `não baixei painel (${pasta}): a pasta não existe neste computador (é de outro computador, ou foi apagada ou movida daqui)`;
  const recusaCom = (frase) => (e) => e instanceof Error && e.message === frase;
  assert.deepEqual((await meus()).avisos, [semPasta]);
  await assert.rejects(m.desligarModulo(HOST, "painel"), recusaCom(semPasta), "a ação que relê a máquina");
  await assert.rejects(m.ligarModulo(HOST, "painel"), recusaCom(semPasta), "e a que segue pelo que o app leu");
  // A pasta que existe aqui e não é repositório git (outra pasta no mesmo caminho): o git responde igual, e a frase
  // também não é a do repositório privado.
  fs.mkdirSync(pasta);
  const semRepositorio = `não baixei painel (${pasta}): a pasta que existe neste computador não é um repositório git (a importada é de outro computador, ou o .git saiu dela)`;
  assert.deepEqual((await meus()).avisos, [semRepositorio]);
  await assert.rejects(m.desligarModulo(HOST, "painel"), recusaCom(semRepositorio));
  // Com o .git, é um repositório que o git não conseguiu ler: aí a frase é a dele.
  fs.mkdirSync(path.join(pasta, ".git"));
  assert.deepEqual((await meus()).avisos, [`não baixei painel (${pasta}): o git respondeu sem-acesso`]);
  await assert.rejects(m.desligarModulo(HOST, "painel"), recusaCom(`não baixei painel (${pasta}): o git respondeu sem-acesso`));
  assert.deepEqual(st.enviados, []);
});

test("a porta do importado sem ficha: a prévia de importar conta a do módulo de produto com o mesmo id", async (t) => {
  // Na máquina, os forks do Estúdio e da Fila que outro computador importou. O produto deste app traz o Estúdio com a
  // página na porta 8890, e a Fila, que não tem página.
  const pagina = (porta) => ({ rotulo: "Página", porta, caminho: "/" });
  const { listar } = montar(t, { estudio: { ligado: true, commit: COMMIT(1) }, fila: { ligado: false, commit: COMMIT(2) } }, [{ id: "estudio", versao: "0.2.0", extra: { pagina: pagina(8890) } }, { id: "fila", versao: "0.2.0" }]);
  const listas = await listar();
  assert.deepEqual(listas.find((l) => l.produto === PRODUTO).modulos, [], "as duas fichas do produto saíram da lista, e a porta do Estúdio ia junto");
  assert.deepEqual(listas.find((l) => l.produto === "importados").naoMostrados, [{ id: "estudio", ligado: true, porta: 8890 }, { id: "fila", ligado: false }], "sem página no produto, a chave nem existe");
  const previa = (id, porta) => ({ url: REPO(id), modulo: moduloDoRepo(manifesto(id, undefined, { pagina: pagina(porta) })).modulo });
  assert.deepEqual(conflito(previa("painel", 8890), conhecidosNaListagem(listas, "painel")), { atual: null, substitui: null, recusa: "a porta 8890 já é do módulo estudio; os dois não podem ficar na mesma máquina. Troque a porta da página no modulos.json do módulo" });
  assert.deepEqual(conflito(previa("painel", 8891), conhecidosNaListagem(listas, "painel")), { atual: null, substitui: null, recusa: null }, "outra porta cabe");
  // O sem ficha com o id da prévia fica de fora: importar por cima dele ainda sai sem a confirmação de "substitui"
  // (docs/guia/modulos.md, "O que ainda não avisa").
  assert.deepEqual(conhecidosNaListagem(listas, "estudio"), []);
  assert.deepEqual(conflito(previa("estudio", 8890), conhecidosNaListagem(listas, "estudio")), { atual: null, substitui: null, recusa: null });
  // A regra, sem a listagem: as fichas de todas as listas e, dos sem ficha, só os que têm porta conhecida.
  const origem = { url: REPO("crm"), repositorio: "meu-bot-modulos/meu-bot-crm", commit: COMMIT(5), em: null };
  const duas = [{ modulos: [{ id: "fila", rotulo: "Fila", pagina: null, origem: null }], naoMostrados: [{ id: "estudio", ligado: true, porta: 8890 }, { id: "tema", ligado: false }] }, { modulos: [{ id: "crm", rotulo: "CRM", pagina: pagina(8700), origem }] }];
  assert.deepEqual(conhecidosNaListagem(duas, "painel"), [{ id: "fila", rotulo: "Fila", porta: null, origem: null }, { id: "crm", rotulo: "CRM", porta: 8700, origem }, { id: "estudio", rotulo: "estudio", porta: 8890, origem: null }]);
  assert.equal(conflito(previa("painel", 8700), conhecidosNaListagem(duas, "painel")).recusa, "a porta 8700 já é do módulo CRM (crm); os dois não podem ficar na mesma máquina. Troque a porta da página no modulos.json do módulo", "com a ficha, o nome e o id, como sempre");
  assert.match(IMPORTAR, /const previa: ModuloPrevia = \{ \.\.\.res\.previa, \.\.\.conflito\(res\.previa, conhecidosNaListagem\(listas, res\.previa\.modulo\.id\)\) \};/, "a prévia usa a regra");
});

/* ---------- remover e trocar: quem decide é o que a máquina tem agora, com a ficha aqui ou sem ela ---------- */
const SEM_RESPOSTA = /^Error: não consegui ler os módulos na máquina: ssh: connect to host maquina-de-teste: Operation timed out$/;

test("remover o importado ligado que este computador não mostra: sem rodar o desinstalar.sh dele, nada sai da máquina", async (t) => {
  const recusa = { ok: false, log: ["não removi painel, ligado nesta máquina: o desinstalar.sh dele não rodou (não baixei painel (meu-bot-modulos/meu-bot-painel): o git respondeu sem-git); o módulo continua importado"] };
  const painelLigado = () => montar(t, { painel: { ligado: true, commit: COMMIT(1) } });
  // O que este computador nunca conseguiu mostrar: o canal do remover aceita o id, e o módulo era dado por desligado.
  // O origem.json e a marca de ligado saíam da máquina, e os serviços dele ficavam no ar.
  const nunca = painelLigado();
  assert.deepEqual((await nunca.meus()).naoMostrados, [{ id: "painel", ligado: true }]);
  assert.deepEqual(await nunca.importar().moduloRemover(HOST, "painel"), recusa);
  assert.deepEqual([nunca.st.roteiros, nunca.maquina("painel"), nunca.st.apagadas], [[], { commit: COMMIT(1), ligado: true }, []]);
  // A página velha: ela mostrava o Painel (a cópia do commit 1 está aqui) quando outro computador o atualizou para o
  // commit 3, que este não baixa. O "Remover" ainda está na tela.
  const velha = painelLigado();
  velha.st.copias.add(COMMIT(1));
  assert.deepEqual((await velha.meus()).modulos.map((x) => [x.id, x.origem.commit]), [["painel", COMMIT(1)]]);
  velha.importarDeFora("painel", COMMIT(3));
  assert.deepEqual(await velha.importar().moduloRemover(HOST, "painel"), recusa);
  assert.deepEqual([velha.st.roteiros, velha.maquina("painel"), velha.st.apagadas], [[], { commit: COMMIT(3), ligado: true }, []], "nem a cópia do commit antigo é apagada");
  // Com o git aqui, a cópia do commit de agora chega: roda o desinstalar.sh dela, e é ela que sai deste computador.
  const comGit = painelLigado();
  comGit.st.copias.add(COMMIT(1));
  await comGit.meus();
  comGit.importarDeFora("painel", COMMIT(3));
  comGit.st.git = { ok: true, dir: "", commit: COMMIT(3), data: null };
  const removido = await comGit.importar().moduloRemover(HOST, "painel");
  assert.deepEqual([removido.ok, removido.log.at(-1)], [true, "✓ Módulo painel removido desta máquina. Os dados dele ficam; importar de novo volta com eles."]);
  assert.deepEqual([comGit.st.roteiros, comGit.st.enviados.map((e) => e.pasta), comGit.maquina("painel"), comGit.st.apagadas], [["desinstalar"], [comGit.pastaDaCopia(COMMIT(3))], { commit: null, ligado: false }, [COMMIT(3)]]);
  // Desligado na máquina e sem ficha aqui: não há o que desinstalar, e ele sai (sem a ficha, o nome que se tem é o id).
  const desligado = montar(t, { painel: { ligado: false, commit: COMMIT(1) } });
  assert.deepEqual(await desligado.importar().moduloRemover(HOST, "painel"), { ok: true, log: ["✓ painel removido desta máquina. Os dados dele ficam; importar de novo volta com eles."] });
  assert.deepEqual([desligado.st.roteiros, desligado.maquina("painel")], [[], { commit: null, ligado: false }]);
  // A máquina não responde à listagem e volta logo depois: sem saber se ele está ligado, nada é removido. O remover
  // seguia pelo que o app sabia (a ficha, sem o estado), e tirava o módulo ligado sem o desinstalar.sh.
  const muda = painelLigado();
  muda.st.copias.add(COMMIT(1));
  await muda.meus();
  muda.st.semListagem = 1;
  await assert.rejects(muda.importar().moduloRemover(HOST, "painel"), SEM_RESPOSTA);
  assert.deepEqual([muda.st.roteiros, muda.maquina("painel")], [[], { commit: COMMIT(1), ligado: true }]);
});

test("importar no lugar de outro: o fork que chegou depois da prévia, ligado e sem ficha aqui, não é trocado sem o desinstalar.sh dele", async (t) => {
  // A máquina tem a Fila do produto, ligada. A prévia do fork (commit 1) diz que ele entra no lugar dela.
  const comPrevia = async () => {
    const a = montar(t, { fila: { ligado: true } }, [{ id: "fila", versao: "0.2.0" }]);
    a.criarCopia("fila", COMMIT(1));
    const imp = a.importar(), p = await imp.moduloPrevia(HOST, REPO("fila"));
    assert.deepEqual([p.ok, p.previa?.substitui, p.previa?.recusa], [true, { id: "fila", rotulo: "Módulo fila", repositorio: null }, null]);
    return { ...a, imp };
  };
  // O caminho de sempre: o desinstalar.sh do produto roda, e o fork é instalado no lugar.
  const sempre = await comPrevia();
  const r = await sempre.imp.moduloInstalar(HOST, COMMIT(1), true);
  assert.equal(r.ok, true, r.log.join(" | "));
  assert.deepEqual([sempre.st.roteiros, sempre.st.enviados.map((e) => e.pasta), sempre.maquina("fila")], [["desinstalar", "instalar"], [sempre.pastaDoProduto("fila"), sempre.pastaDaCopia(COMMIT(1))], { commit: COMMIT(1), ligado: true }]);
  // Entre a prévia e o Instalar, outro computador põe no lugar um fork de outro repositório (commit 5), que este não
  // mostra. Ele era dado por desligado: o origem.json era trocado e o instalador novo rodava por cima do que estava lá.
  const depois = await comPrevia();
  depois.importarDeFora("fila", COMMIT(5), "https://github.com/outra-pessoa/meu-bot-fila");
  assert.deepEqual(await depois.imp.moduloInstalar(HOST, COMMIT(1), true), { ok: false, log: ["não desinstalei Módulo fila (não baixei fila (outra-pessoa/meu-bot-fila): o git respondeu sem-git); nada foi trocado"] });
  assert.deepEqual([depois.st.roteiros, depois.maquina("fila")], [[], { commit: COMMIT(5), ligado: true }], "o fork do outro computador fica como estava");
  // A máquina não responde à listagem da troca e volta logo depois: sem saber o que está ligado, nada é trocado.
  const muda = await comPrevia();
  muda.st.semListagem = 1;
  await assert.rejects(muda.imp.moduloInstalar(HOST, COMMIT(1), true), SEM_RESPOSTA);
  assert.deepEqual([muda.st.roteiros, muda.maquina("fila")], [[], { commit: null, ligado: true }]);
  // O que ainda não avisa (docs/guia/modulos.md): com o módulo já sem ficha quando a prévia é pedida, ela não diz
  // "substitui", e o Instalar entra por cima sem rodar o desinstalar.sh do que estava. O que entrou tem ficha e pode
  // ser removido: é por aí que sai deste computador um módulo ligado cuja cópia não vem mais.
  const preso = montar(t, { painel: { ligado: true, commit: COMMIT(4) } });
  preso.criarCopia("painel", COMMIT(6));
  const imp = preso.importar(), previa = (await imp.moduloPrevia(HOST, REPO("painel"))).previa;
  assert.deepEqual([previa?.atual, previa?.substitui, previa?.recusa], [null, null, null]);
  assert.equal((await imp.moduloInstalar(HOST, COMMIT(6), false)).ok, true);
  assert.deepEqual([preso.st.roteiros, preso.st.enviados.map((e) => e.pasta), preso.maquina("painel")], [["instalar"], [preso.pastaDaCopia(COMMIT(6))], { commit: COMMIT(6), ligado: true }]);
  assert.equal((await imp.moduloRemover(HOST, "painel")).ok, true);
  assert.deepEqual([preso.st.roteiros, preso.maquina("painel")], [["instalar", "desinstalar"], { commit: null, ligado: false }]);
});

test("ligar com a leitura velha: o que o módulo requer é o do fork que está na máquina, e sem resposta a frase é a do erro", async (t) => {
  // O app leu a Fila do produto, que não requer nada. Depois outro computador importou o fork dela, que requer a Base
  // (desligada, com a cópia aqui), e a cópia do fork chegou a este computador.
  const a = montar(t, { fila: { ligado: false }, base: { ligado: false, commit: COMMIT(2) } }, [{ id: "fila", versao: "0.2.0" }]);
  a.st.copias.add(COMMIT(2));
  await a.listar();
  a.importarDeFora("fila", COMMIT(1), undefined, { requer: ["base"] });
  a.st.copias.add(COMMIT(1));
  assert.equal((await a.m.ligarModulo(HOST, "fila")).ok, true);
  assert.deepEqual(a.st.enviados.map((e) => e.id), ["base", "fila"], "a Base é ligada antes: era pulada, pelo `requer` do módulo do produto");
  // Listar antes não custa uma ida a mais: o módulo que não requer nenhum outro é ligado com uma listagem só, e a
  // licença é lida na máquina duas vezes, pela listagem e pela procura do módulo (eram três: ele era procurado uma vez
  // para ler o `requer` e outra para ligar).
  const simples = montar(t, { fila: { ligado: false } }, [{ id: "fila", versao: "0.2.0" }]);
  let licencas = 0;
  simples.st.licenca = async () => { licencas++; return null; };
  assert.equal((await simples.m.ligarModulo(HOST, "fila")).ok, true);
  assert.deepEqual([simples.st.ssh, licencas, simples.st.enviados.map((e) => e.id)], [["listagem"], 2, ["fila"]]);
  // Numa cadeia, cada módulo é ligado com a listagem dele antes de ser procurado: o fork da Base que outro computador
  // importa depois da primeira listagem do ligar (aqui, enquanto a licença do Painel é lida) não recebe o instalador
  // da Base do produto.
  const cadeia = montar(t, { painel: { ligado: false }, base: { ligado: false } }, [{ id: "painel", versao: "0.2.0", requer: ["base"] }, { id: "base", versao: "0.2.0" }]);
  let lidas = 0;
  cadeia.st.licenca = async () => { if (++lidas === 2) cadeia.importarDeFora("base", COMMIT(7)); return null; };
  await assert.rejects(cadeia.m.ligarModulo(HOST, "painel"), /^Error: não baixei base \(meu-bot-modulos\/meu-bot-base\): o git respondeu sem-git$/);
  assert.deepEqual([cadeia.st.enviados, cadeia.maquina("base")], [[], { commit: COMMIT(7), ligado: false }]);
  // A máquina sem responder e um requerido sem ficha aqui: a frase dizia que a máquina não tinha a Base.
  const muda = montar(t, { painel: { ligado: false, commit: COMMIT(1), requer: ["base"] }, base: { ligado: true, commit: COMMIT(2) } });
  muda.st.copias.add(COMMIT(1));
  await muda.listar();
  muda.st.fora = true;
  assert.deepEqual(await muda.m.ligarModulo(HOST, "painel"), { ok: false, log: ["não consegui ler os módulos na máquina: ssh: connect to host maquina-de-teste: Operation timed out"] });
});

test("abrir a página com o serviço parado: o religar lê a máquina antes, e o instalador do produto não roda por cima do fork", async (t) => {
  // Abrir a página segue pelo que o app leu por último, mas não "só lê a máquina": com o serviço parado ela religa o
  // módulo. Vale desde que o ligar lista antes de procurar o módulo; faltava o teste por este caminho.
  // O app leu a Fila do produto, que tem página. Depois outro computador importou o fork dela (sem a cópia aqui).
  const a = montar(t, { fila: { ligado: true } }, [{ id: "fila", versao: "0.2.0", extra: { pagina: { rotulo: "Página", porta: 8890, caminho: "/" } } }]);
  await a.listar();
  a.importarDeFora("fila", COMMIT(1));
  // O serviço da página parou (a máquina reiniciou) com o módulo ligado: abrir a página religa o módulo.
  a.st.pagina = `pagina token=${"t".repeat(48)} rodando=0 ligado=1`;
  await assert.rejects(a.m.abrirPaginaModulo(HOST, "fila"), NAO_BAIXEI_FILA);
  assert.deepEqual([a.st.ssh.includes("pagina"), a.st.enviados], [true, []]);
});

/* ---------- duas leituras da máquina ao mesmo tempo: fica a que foi pedida por último ---------- */
test("a listagem antiga que termina no meio de uma ação não põe a leitura dela por cima: quem age é o fork", async (t) => {
  const SEM_REDE = { ok: false, resultado: "sem-rede", detalhe: "" };
  // A máquina: a Fila do produto (com teste de conexão e uma chave) e o Tema, importado por outro computador, sem a
  // cópia aqui. Uma listagem lê a máquina e fica esperando o git do Tema (sem rede, são minutos). Enquanto isso outro
  // computador importa o fork da Fila, e a pessoa age nela: a ação lê a máquina de novo e espera a cópia do fork.
  const comChave = [{ id: "fila", versao: "0.2.0", extra: { testar: "testar.sh", credenciais: [{ chave: "TOKEN", rotulo: "Token" }] } }];
  const semListar = { desligar: (m) => m.desligarModulo(HOST, "fila"), testar: (m) => m.testarModulo(HOST, "fila"), "salvar as chaves": (m) => m.salvarCredenciais(HOST, "fila", { TOKEN: "x" }) };
  for (const [nome, agir] of Object.entries(semListar)) {
    const a = montar(t, { fila: { ligado: true }, tema: { ligado: true, commit: COMMIT(2) } }, comChave), { st, m } = a;
    await a.listar();
    st.gitDe[COMMIT(2)] = adiado(); st.pedidos.length = 0;
    const antiga = m.listarModulos(HOST);
    await ate(() => st.pedidos.includes(COMMIT(2)), "a listagem antiga leu a máquina e espera o git do Tema");
    a.importarDeFora("fila", COMMIT(1), undefined, { extra: { testar: "testar.sh" } });
    st.gitDe[COMMIT(1)] = adiado();
    const acao = tentar(agir(m));
    await ate(() => st.pedidos.includes(COMMIT(1)), `${nome}: a ação leu a máquina de novo e espera a cópia do fork`);
    // O git do Tema desiste e a listagem antiga termina, com a leitura em que a Fila ainda era a do produto.
    st.gitDe[COMMIT(2)].soltar(SEM_REDE);
    await antiga;
    st.gitDe[COMMIT(1)].soltar({ ok: true, dir: "", commit: COMMIT(1), data: null });
    const r = await acao;
    // O fork não tem a chave do produto: salvar as chaves recusa, em vez de gravar pelo manifesto do produto.
    if (nome === "salvar as chaves") assert.match(String(r.erro), /^Error: credencial desconhecida: TOKEN$/);
    else assert.deepEqual([r.erro, st.enviados], [undefined, [{ id: "fila", pasta: a.pastaDaCopia(COMMIT(1)) }]], `${nome}: o roteiro é o do fork`);
    assert.deepEqual(st.gravados, [], nome);
  }
  // Ligar e salvar as opções listam a máquina antes de procurar o módulo, e a licença (outra ida à máquina) é lida
  // entre uma coisa e outra: a listagem antiga pode terminar bem aí.
  const comOpcao = [{ id: "fila", versao: "0.2.0", extra: { opcoes: [{ chave: "modo", rotulo: "Modo", tipo: "texto", padrao: "a" }] } }];
  const listando = { ligar: (m) => m.ligarModulo(HOST, "fila"), "salvar as opções": (m) => m.salvarOpcoes(HOST, "fila", { modo: "x" }) };
  for (const [nome, agir] of Object.entries(listando)) {
    const a = montar(t, { fila: { ligado: false }, tema: { ligado: true, commit: COMMIT(2) } }, comOpcao), { st, m } = a;
    await a.listar();
    st.gitDe[COMMIT(2)] = adiado(); st.pedidos.length = 0;
    const antiga = m.listarModulos(HOST);
    await ate(() => st.pedidos.includes(COMMIT(2)), "a listagem antiga leu a máquina e espera o git do Tema");
    // Outro computador importa o fork da Fila (a cópia chega aqui) e atualiza o Tema: a listagem da ação não espera
    // o git do commit antigo do Tema, e termina antes da antiga.
    a.importarDeFora("fila", COMMIT(1)); st.copias.add(COMMIT(1));
    a.importarDeFora("tema", COMMIT(3));
    // A primeira leitura da licença depois de a listagem da ação ir à máquina fica a caminho.
    const licenca = adiado(), base = st.ssh.length; let depois = 0;
    st.licenca = async () => { if (st.ssh.slice(base).includes("listagem") && ++depois === 1) await licenca.p; return null; };
    const acao = tentar(agir(m));
    await ate(() => depois === 1, `${nome}: a ação listou a máquina e espera a licença`);
    st.gitDe[COMMIT(2)].soltar(SEM_REDE);
    await antiga;
    licenca.soltar();
    const r = await acao;
    // O fork não tem a opção do produto: salvar as opções recusa, em vez de gravar pelo manifesto do produto.
    if (nome === "salvar as opções") assert.match(String(r.erro), /^Error: opção desconhecida: modo$/);
    else assert.deepEqual([r.erro, r.ok?.ok, st.enviados], [undefined, true, [{ id: "fila", pasta: a.pastaDaCopia(COMMIT(1)) }]], `${nome}: o instalador é o do fork`);
    assert.deepEqual(st.gravados, [], nome);
  }
});

test("a leitura que foi à máquina antes e voltou depois não fica guardada no lugar da mais nova", async (t) => {
  // Uma listagem lê a máquina (a Fila é a do produto) e a resposta demora a chegar. Nesse meio-tempo outro computador
  // importa o fork, e outra listagem, pedida depois, lê e termina.
  const a = montar(t, { fila: { ligado: true } }, PRODUTO_FILA);
  const resposta = adiado(); let segurar = true;
  a.st.aoResponder = async (tipo) => { if (tipo === "listagem" && segurar) { segurar = false; await resposta.p; } };
  const antiga = a.m.listarModulos(HOST);
  await ate(() => !segurar, "a listagem antiga já leu a máquina");
  a.importarDeFora("fila", COMMIT(1)); a.st.copias.add(COMMIT(1));
  assert.deepEqual((await a.meus()).modulos.map((x) => x.id), ["fila"], "a listagem nova mostra o fork");
  resposta.soltar();
  assert.deepEqual((await antiga).find((l) => l.produto === PRODUTO).modulos.map((x) => x.id), ["fila"], "a antiga devolve o que leu: a Fila do produto");
  assert.equal((await a.m.origemImportada(HOST, "fila"))?.commit, COMMIT(1), "o que fica guardado é a leitura mais nova");
  // A leitura que a ação faz antes de agir também: a do desligar demora a voltar, e uma listagem pedida depois, que
  // já vê o fork, termina antes. A ação segue pela mais nova, e é ela que fica guardada.
  const b = montar(t, { fila: { ligado: true } }, PRODUTO_FILA);
  await b.listar();
  const volta = adiado(); let primeira = true;
  b.st.aoResponder = async (tipo) => { if (tipo === "origens" && primeira) { primeira = false; await volta.p; } };
  const acao = b.m.desligarModulo(HOST, "fila");
  await ate(() => !primeira, "a ação já leu os importados da máquina");
  b.importarDeFora("fila", COMMIT(1)); b.st.copias.add(COMMIT(1));
  await b.listar();
  volta.soltar();
  await acao;
  assert.deepEqual(b.st.enviados, [{ id: "fila", pasta: b.pastaDaCopia(COMMIT(1)) }], "o desinstalar é o do fork");
  assert.equal((await b.m.origemImportada(HOST, "fila"))?.commit, COMMIT(1));
});

test("esquecer a leitura no meio do caminho: a ação segue pela que fez, e a listagem antiga não traz de volta o que foi removido", async (t) => {
  // O importar e o remover mandam esquecer a leitura da máquina ao terminar. Aqui, enquanto o desligar da Fila espera
  // a cópia do fork dela: sem a leitura guardada, ele não pode cair no módulo do produto.
  const a = montar(t, { fila: { ligado: true } }, PRODUTO_FILA);
  await a.listar();
  a.importarDeFora("fila", COMMIT(1));
  a.st.gitDe[COMMIT(1)] = adiado();
  const acao = a.m.desligarModulo(HOST, "fila");
  await ate(() => a.st.pedidos.includes(COMMIT(1)), "a ação leu o fork e espera a cópia dele");
  a.m.esquecerImportados(HOST);
  a.st.gitDe[COMMIT(1)].soltar({ ok: true, dir: "", commit: COMMIT(1), data: null });
  await acao;
  assert.deepEqual(a.st.enviados, [{ id: "fila", pasta: a.pastaDaCopia(COMMIT(1)) }]);
  // E enquanto a leitura da própria ação ainda está a caminho: ela não fica guardada, mas é por ela que a ação segue,
  // também para baixar a cópia que falta (outro computador atualizou o fork depois da última listagem daqui).
  const b = montar(t, { fila: { ligado: true, commit: COMMIT(1) } }, PRODUTO_FILA);
  b.st.copias.add(COMMIT(1));
  await b.listar();
  b.importarDeFora("fila", COMMIT(3));
  b.st.git = { ok: true, dir: "", commit: COMMIT(3), data: null };
  const volta = adiado(); let primeira = true;
  b.st.aoResponder = async (tipo) => { if (tipo === "origens" && primeira) { primeira = false; await volta.p; } };
  const outra = b.m.desligarModulo(HOST, "fila");
  await ate(() => !primeira, "a ação já leu os importados da máquina");
  b.m.esquecerImportados(HOST);
  volta.soltar();
  await outra;
  assert.deepEqual(b.st.enviados, [{ id: "fila", pasta: b.pastaDaCopia(COMMIT(3)) }], "pela leitura que a ação acabou de fazer, e não pelo módulo do produto");
  // O remover de verdade. Outra listagem, pedida enquanto ele ainda lia a máquina e que volta depois dele, leu o
  // Painel importado: essa leitura não fica guardada no lugar da que ele mandou esquecer.
  const c = montar(t, { painel: { ligado: false, commit: COMMIT(1) } });
  c.st.copias.add(COMMIT(1));
  const voltas = [adiado(), adiado()]; let lidas = 0;
  c.st.aoResponder = async (tipo) => { if (tipo === "listagem" && lidas < 2) await voltas[lidas++].p; };
  const remover = c.importar().moduloRemover(HOST, "painel");
  await ate(() => lidas === 1, "o remover leu a máquina");
  const outraListagem = c.m.listarModulos(HOST);
  await ate(() => lidas === 2, "a outra listagem também leu, com o Painel ainda importado");
  voltas[0].soltar();
  assert.equal((await remover).ok, true);
  voltas[1].soltar();
  await outraListagem;
  assert.equal(await c.m.origemImportada(HOST, "painel"), null, "o que o app guarda não volta a ter o Painel");
  // A listagem que estava a caminho quando mandaram esquecer devolve o que ela leu: o módulo segue com a ficha dele
  // (pela leitura guardada, que não existe mais, ele iria para os que este computador não mostra).
  const d = montar(t, { painel: { ligado: true, commit: COMMIT(1) } });
  d.st.copias.add(COMMIT(1));
  const chegada = adiado(); let segurar = true;
  d.st.aoResponder = async (tipo) => { if (tipo === "listagem" && segurar) { segurar = false; await chegada.p; } };
  const aCaminho = d.m.listarModulos(HOST);
  await ate(() => !segurar, "a listagem já leu a máquina");
  d.m.esquecerImportados(HOST);
  chegada.soltar();
  const vista = (await aCaminho).find((l) => l.produto === "importados");
  assert.deepEqual([vista.modulos.map((x) => x.id), vista.naoMostrados], [["painel"], []]);
  // Essa leitura não ficou guardada: quem pergunta a origem lê a máquina, e responde pelo que leu mesmo que mandem
  // esquecer de novo com a leitura dela a caminho (não vira "esse módulo não foi importado").
  const ida = adiado(); let aSegurar = true; const idas = d.st.ssh.length;
  d.st.aoResponder = async (tipo) => { if (tipo === "origens" && aSegurar) { aSegurar = false; await ida.p; } };
  const origem = d.m.origemImportada(HOST, "painel");
  await ate(() => !aSegurar, "a pergunta pela origem foi à máquina");
  d.m.esquecerImportados(HOST);
  ida.soltar();
  assert.deepEqual([(await origem)?.commit, d.st.ssh.slice(idas)], [COMMIT(1), ["origens"]]);
});

/* ---------- a janela: o que a página Módulos diz de um módulo, pela listagem que ela tem em mãos ---------- */
const vistaDe = (id, ligado = true) => ({ id, rotulo: `Módulo ${id}`, estado: { ligado }, desatualizado: false, testar: null, teste: null, versao: "0.1.0" });
const acoes = (v) => v.acoes.map((a) => a.acao);
const LIGADO = { texto: "Ligado", classe: "pill-on" }, DESLIGADO = { texto: "Desligado", classe: "" };
const FRASES = { genero: "a", falta: "Instale nesta máquina.", ligado: "Está valendo nesta máquina.", desligado: "Ligue o módulo.", venda: "Sem o adicional, nada muda." };
const COM_DIREITO = { liberado: true, incluido: false, pelaMaquina: false, logado: true, aVenda: null };

test("a leitura da janela: a ficha, falta instalar, ainda lendo, sem resposta, e o que está na máquina sem ficha aqui", () => {
  const fila = vistaDe("fila"), tema = vistaDe("tema", false);
  const lista = (modulos, naoMostrados, erroMaquina = null) => ({ erroMaquina, modulos, ...(naoMostrados === undefined ? {} : { naoMostrados }) });
  assert.equal(moduloNaJanela(null, false, "fila"), "lendo", "a lista ainda não chegou");
  assert.equal(moduloNaJanela(null, true, "fila"), "sem-resposta", "a leitura falhou");
  assert.equal(moduloNaJanela([lista([fila])], false, "fila"), fila, "a entrada da lista, a mesma");
  assert.equal(moduloNaJanela([lista([]), lista([tema, fila])], false, "fila"), fila, "em qualquer das listas");
  assert.equal(moduloNaJanela([lista([fila])], true, "fila"), fila, "com a lista em mãos, o erro de outra coisa não a esconde");
  assert.equal(moduloNaJanela([lista([tema])], false, "fila"), "fora", "a máquina respondeu e não o tem");
  assert.equal(moduloNaJanela([], false, "fila"), "fora");
  assert.equal(moduloNaJanela([lista([fila], undefined, "a máquina não respondeu")], false, "fila"), "sem-resposta", "sem resposta, nem a entrada vale");
  // A máquina respondeu e tem o módulo, só não há ficha aqui: não falta instalar ("fora"), e ela não ficou muda.
  assert.equal(moduloNaJanela([lista([tema], [{ id: "fila", ligado: true }])], false, "fila"), "ligado-sem-ficha");
  assert.equal(moduloNaJanela([lista([tema], [{ id: "fila", ligado: false }])], false, "fila"), "desligado-sem-ficha");
  assert.equal(moduloNaJanela([lista([], [{ id: "fila", ligado: false }]), lista([], [{ id: "fila", ligado: true }])], false, "fila"), "ligado-sem-ficha", "ligado em qualquer das listas");
  assert.equal(moduloNaJanela([lista([tema], [{ id: "anexos", ligado: true }])], false, "fila"), "fora", "o de outro módulo não conta");
  assert.equal(moduloNaJanela([lista([fila]), lista([], [{ id: "fila", ligado: true }])], false, "fila"), fila, "a ficha que a página mostra vem antes");
  assert.equal(moduloNaJanela([lista([], [{ id: "fila", ligado: true }]), lista([], undefined, "a máquina não respondeu")], false, "fila"), "sem-resposta", "uma lista sem resposta, e nada se afirma");
  assert.deepEqual(["ligado-sem-ficha", "desligado-sem-ficha", "fora", "lendo", "sem-resposta", fila, null].map(ehSemFicha), [true, true, false, false, false, false, false]);
  assert.equal(DESLIGADO_SEM_FICHA, "O módulo está nesta máquina, desligado. Este computador não conseguiu mostrá-lo: o motivo está em Meus módulos.", "a frase que os cartões mostram");
});

test("os cartões num computador sem o git: dizem o que a máquina disse, sem \"Instalar\" e sem \"Abrir o módulo\"", async (t) => {
  const { listar } = montar(t, { fila: { ligado: true, commit: COMMIT(1) }, tema: { ligado: true, commit: COMMIT(2) }, "acesso-web": { ligado: true, commit: COMMIT(3) }, cobrinha: { ligado: true, commit: COMMIT(4) }, sugestoes: { ligado: false, commit: COMMIT(5) }, conexoes: { ligado: true, commit: COMMIT(6) }, claude: { ligado: true, commit: COMMIT(7) }, codex: { ligado: false, commit: COMMIT(8) } });
  const listas = await listar();
  const na = (id) => moduloNaJanela(listas, false, id);
  for (const id of ["fila", "tema", "acesso-web", "cobrinha", "conexoes", "claude"]) assert.equal(na(id), "ligado-sem-ficha", id);
  for (const id of ["sugestoes", "codex"]) assert.equal(na(id), "desligado-sem-ficha", id);
  assert.equal(na("inspector"), "fora", "o que a máquina não tem continua faltando instalar");

  // O adicional da tabela (a Fila). O cartão não espera o app saber (`ligado: false`): vale o que a máquina disse.
  const fila = vistaDoAdicional({ ...COM_DIREITO, ligado: false }, na("fila"), FRASES, "fila");
  assert.deepEqual([fila.selo, acoes(fila), fila.linha], [LIGADO, [], "Assinada na sua conta. Está valendo nesta máquina."]);
  assert.deepEqual(acoes(vistaDoAdicional({ ...COM_DIREITO, ligado: true }, "fora", FRASES, "fila")), ["instalar"], "era o que o cartão oferecia antes");
  assert.deepEqual(acoes(vistaDoAdicional({ ...COM_DIREITO, ligado: true }, vistaDe("fila"), FRASES, "fila")), ["desligar-modulo", "abrir"], "com a ficha, o Desligar e o Abrir o módulo");
  // Desligado na máquina: o que o app sabia (`ligado: true`) não vale mais, e daqui não dá para ligar.
  const filaDesligada = vistaDoAdicional({ ...COM_DIREITO, ligado: true }, "desligado-sem-ficha", FRASES, "fila");
  assert.deepEqual([filaDesligada.selo, acoes(filaDesligada), filaDesligada.linha], [DESLIGADO, [], `Assinada na sua conta. ${DESLIGADO_SEM_FICHA}`]);

  // O Tema: segue com o Personalizar, sem a ficha.
  const estadoDoTema = (ligado) => ({ ...COM_DIREITO, ligado, tema: null, escolhido: false, suspenso: false, desfazer: null, escuro: false });
  const tema = cartaoTema(estadoDoTema(false), na("tema"));
  assert.deepEqual([tema.selo, acoes(tema)], [LIGADO, ["configurar"]]);
  const temaDesligado = cartaoTema(estadoDoTema(true), "desligado-sem-ficha");
  assert.deepEqual([temaDesligado.selo, acoes(temaDesligado)], [DESLIGADO, []]); assert.ok(temaDesligado.linha.endsWith(DESLIGADO_SEM_FICHA));

  // A cobrinha.
  const cobrinha = cartaoCobrinha(na("cobrinha"), false);
  assert.deepEqual([cobrinha.selo, cobrinha.acoes, cobrinha.linha], [LIGADO, [], "Ao fechar todas as abas: a cobrinha."]);
  const cobrinhaDesligada = cartaoCobrinha("desligado-sem-ficha", true);
  assert.deepEqual([cobrinhaDesligada.selo, cobrinhaDesligada.acoes], [DESLIGADO, []]); assert.ok(cobrinhaDesligada.linha.endsWith(DESLIGADO_SEM_FICHA));
  // Com outro módulo na tela sem abas, trocá-lo pela cobrinha é escolha deste computador: o botão não pede a ficha.
  const USAR = { acao: "usar", rotulo: "Usar a cobrinha", principal: true };
  const cobrinhaNoLugar = cartaoCobrinha(na("cobrinha"), false, "Estúdio");
  assert.deepEqual([cobrinhaNoLugar.selo, cobrinhaNoLugar.acoes, cobrinhaNoLugar.linha], [LIGADO, [USAR], "Ao fechar todas as abas: Estúdio. Foi escolhido na ficha dele."]);
  assert.deepEqual(cartaoCobrinha(vistaDe("cobrinha"), false, "Estúdio").acoes, [USAR, { acao: "desligar-modulo", rotulo: "Desligar", principal: false }, { acao: "abrir", rotulo: "Abrir o módulo", principal: false }], "com a ficha, o mesmo Usar, o Desligar e o Abrir o módulo");
  assert.deepEqual(cartaoCobrinha("desligado-sem-ficha", true, "Estúdio").acoes, [], "desligada na máquina, não há cobrinha para pôr no lugar");

  // O Acesso pela web: com o módulo ligado na máquina só falta permitir, e o cartão oferece isso sem a ficha. É o
  // cartão de quem tem a ficha (o selo e a frase), sem o Abrir o módulo.
  const web = (ligado, naMaquina) => cartaoAcessoWeb({ ...COM_DIREITO, incluido: true, ligado, conectado: true, endereco: "https://console.exemplo/remoto", acordado: false, naTomada: true, aoEncerrar: "perguntar", navegadores: [] }, naMaquina);
  const webSemFicha = web(false, na("acesso-web")), webComFicha = web(false, vistaDe("acesso-web"));
  // O selo é o do módulo (ligado na máquina), e a linha diz do acesso, que está bloqueado.
  assert.deepEqual([webSemFicha.selo, webSemFicha.linha, webSemFicha.acoes], [LIGADO, "Incluído na sua conta de super admin. O acesso está bloqueado: permita para abrir este meu-bot no celular.", [{ acao: "ligar", rotulo: "Permitir acesso pela web", principal: true }]]);
  assert.deepEqual([webComFicha.selo, webComFicha.linha, acoes(webComFicha)], [webSemFicha.selo, webSemFicha.linha, ["ligar", "desligar-modulo", "abrir"]], "com a ficha, o mesmo Permitir, o Desligar do módulo e o Abrir o módulo");
  const webPermitido = web(true, na("acesso-web"));
  assert.deepEqual([webPermitido.selo, acoes(webPermitido)], [LIGADO, ["desligar"]]); assert.match(webPermitido.linha, /^No celular, abra o endereço abaixo/);
  assert.deepEqual(acoes(web(true, vistaDe("acesso-web"))), ["desligar", "desligar-modulo", "abrir"]);
  const webDesligado = web(false, "desligado-sem-ficha");
  assert.deepEqual([webDesligado.selo, acoes(webDesligado)], [DESLIGADO, []]); assert.ok(webDesligado.linha.endsWith(DESLIGADO_SEM_FICHA));
  assert.deepEqual(acoes(web(false, vistaDe("acesso-web", false))), ["ligar-modulo", "abrir"], "desligado e com a ficha, dá para ligar daqui");

  // As Sugestões, desligadas na máquina; ligadas, o cartão diz que o agente já pergunta com opções.
  const sugestoes = cartaoSugestoes({ ...COM_DIREITO, ligado: false }, na("sugestoes"));
  assert.deepEqual([sugestoes.selo, acoes(sugestoes), sugestoes.linha], [DESLIGADO, [], `Assinado na sua conta. ${DESLIGADO_SEM_FICHA}`]);
  const sugestoesLigadas = cartaoSugestoes({ ...COM_DIREITO, ligado: false }, "ligado-sem-ficha");
  assert.deepEqual([sugestoesLigadas.selo, acoes(sugestoesLigadas)], [LIGADO, []]); assert.match(sugestoesLigadas.linha, /o agente já pergunta com opções/);

  // A sugestão do Conexões, na lista dos MCPs: diz onde ele está, sem botão (não há lista para abrir daqui).
  assert.deepEqual(sugestaoDoConexoes(na("conexoes"), true), { titulo: "Quer mais MCPs?", texto: "O módulo Conexões está nesta máquina, mas este computador não conseguiu mostrá-lo. O motivo está na página Módulos, em Meus módulos.", botao: null });
  assert.deepEqual(sugestaoDoConexoes("desligado-sem-ficha", true), { titulo: "Quer mais MCPs?", texto: "O módulo Conexões está nesta máquina, desligado, mas este computador não conseguiu mostrá-lo. O motivo está na página Módulos, em Meus módulos.", botao: null });
  assert.equal(sugestaoDoConexoes("fora", true).botao.acao, "instalar", "era o que a lista dos MCPs oferecia antes");
  assert.equal(sugestaoDoConexoes("sem-resposta", true), null);

  // Os Módulos gratuitos (os agentes de IA): o cartão não oferece instalar o que a máquina já tem.
  const claude = MODULOS_GRATIS.find((g) => g.id === "claude");
  assert.deepEqual(cartaoGratis(claude, na("claude")), { selo: LIGADO, acao: null });
  assert.deepEqual(cartaoGratis(claude, na("codex")), { selo: DESLIGADO, acao: null });
  assert.deepEqual(cartaoGratis(claude, undefined).acao, { tipo: "instalar", rotulo: "Instalar" }, "era o que o cartão oferecia antes");
  assert.deepEqual(cartaoGratis(claude, vistaDe("claude")).acao, { tipo: "abrir", rotulo: "Abrir" });
});

test("sem a lista da máquina os cartões seguem com o que o app já sabia; o que ele não sabe, diz que não sabe", () => {
  for (const sem of ["lendo", "sem-resposta"]) {
    const frase = sem === "lendo" ? /Vendo se o módulo já está nesta máquina…$/ : /Não consegui ver se o módulo está nesta máquina\.$/;
    const sabia = vistaDoAdicional({ ...COM_DIREITO, ligado: true }, sem, FRASES, "fila"), naoSabia = vistaDoAdicional({ ...COM_DIREITO, ligado: false }, sem, FRASES, "fila");
    assert.deepEqual([sabia.selo, acoes(sabia)], [LIGADO, []], sem);
    assert.deepEqual([naoSabia.selo, acoes(naoSabia)], [{ texto: "Adicional", classe: "" }, []], sem); assert.match(naoSabia.linha, frase);
    assert.deepEqual(cartaoCobrinha(sem, true).selo, LIGADO, sem);
    assert.match(cartaoCobrinha(sem, false).linha, frase);
    assert.match(cartaoSugestoes({ ...COM_DIREITO, ligado: false }, sem).linha, frase);
  }
});

test("os agentes do menu de modos: o que a máquina tem ligado e este computador não mostra fica, também quando ela não responde", async (t) => {
  const claude = { id: "claude", rotulo: "Claude Code" }, codex = { id: "codex", rotulo: "Codex" }, muse = { id: "muse", rotulo: "Muse Code" };
  const agente = (id, ligado = true, outros = {}) => ({ id, rotulo: `Módulo ${id}`, categoria: CATEGORIA_DE_AGENTE, estado: { ligado }, pagina: { porta: 8890 }, ...outros });
  const lista = (modulos, naoMostrados, erroMaquina = null) => ({ erroMaquina, modulos, ...(naoMostrados === undefined ? {} : { naoMostrados }) });
  const depois = (antes, ...listas) => agentesDepoisDaListagem(antes, listas);
  const naFicha = (id) => ({ id, rotulo: `Módulo ${id}` });
  assert.deepEqual(depois([], lista([agente("claude")])), [naFicha("claude")], "o que a máquina mostrou ligado agora, com o nome da ficha");
  assert.deepEqual(depois([claude], lista([agente("claude")])), [naFicha("claude")], "sem repetir o que já se guardava");
  assert.deepEqual(depois([codex], lista([agente("codex", false)])), [], "desligado na ficha: sai");
  assert.deepEqual(depois([], lista([agente("fila", true, { categoria: "Conversa" }), agente("muse", true, { pagina: null })])), [], "só o agente de IA com página própria");
  assert.deepEqual(depois([codex, muse], lista([agente("claude")], [{ id: "codex", ligado: true }])), [naFicha("claude"), codex], "o Codex, ligado e sem ficha, fica; o Muse, que a máquina respondeu não ter, sai");
  assert.deepEqual(depois([codex], lista([], [{ id: "codex", ligado: false }])), [], "sem ficha e desligado na máquina: sai");
  assert.deepEqual(depois([], lista([], [{ id: "codex", ligado: true }])), [], "o que o app nunca viu ligado não entra: sem a ficha não se sabe se é agente");
  assert.deepEqual(depois([codex, muse], lista([agente("claude"), agente("codex")], [], "a máquina não respondeu")), [codex, muse], "sem resposta, fica o que se sabia e nada entra");
  assert.deepEqual(depois([claude, codex], lista([agente("claude", false)]), lista([agente("codex")], [], "a máquina não respondeu")), [codex], "a lista que respondeu vale; a que não respondeu não desmente nada");

  // Com a listagem de verdade. O Codex está ligado na máquina, importado por outro computador, e o app o guardava de
  // quando a cópia estava aqui. Numa leitura sem resposta ele saía do menu de modos e não voltava: nenhuma leitura
  // seguinte o mostra, e só o que se guardava pode ficar.
  const { st, home, listar } = montar(t, { codex: { ligado: true, commit: COMMIT(1) }, claude: { ligado: true, commit: COMMIT(2), extra: { categoria: CATEGORIA_DE_AGENTE, pagina: { rotulo: "Claude Code", porta: 8891, caminho: "/" } } } });
  st.copias.add(COMMIT(2));
  let guardados = [codex];
  const reler = async () => { guardados = agentesDepoisDaListagem(guardados, await listar()); return guardados; };
  assert.deepEqual(await reler(), [naFicha("claude"), codex], "o Claude tem ficha aqui; o Codex fica pelo que a máquina disse");
  st.fora = true;
  assert.deepEqual(await reler(), [naFicha("claude"), codex], "a máquina não respondeu: ficam os dois");
  st.fora = false;
  assert.deepEqual(await reler(), [naFicha("claude"), codex], "e na leitura boa seguinte o Codex continua no menu");
  // Quando a máquina responde que ele está desligado, aí sim ele sai.
  fs.rmSync(path.join(home, ".local", "share", "meu-bot", "modulos", "codex", "ligado"));
  assert.deepEqual(await reler(), [naFicha("claude")]);
});

test("Meus módulos sem nada para mostrar: a frase não diz que a máquina está vazia quando ela tem módulos, nem quando não respondeu", async (t) => {
  assert.equal(fraseSemImportados(0), "Nenhum módulo importado nesta máquina ainda.");
  assert.equal(fraseSemImportados(1), "Esta máquina tem 1 módulo importado que este computador não conseguiu mostrar. O motivo está logo acima.");
  assert.equal(fraseSemImportados(4), "Esta máquina tem 4 módulos importados que este computador não conseguiu mostrar. O motivo de cada um está logo acima.");
  assert.equal(fraseSemImportados(0, false), "Nenhum módulo importado nesta máquina ainda.");
  const semResposta = "A máquina não respondeu: não deu para ver os módulos importados dela.";
  assert.equal(fraseSemImportados(0, true), semResposta);
  assert.equal(fraseSemImportados(2, true), semResposta, "sem resposta, nem a conta vale");
  // É o caso da listagem de verdade: sem resposta ela vem sem os não mostrados, e a frase dizia "nenhum módulo".
  const { st, meus } = montar(t, { fila: { ligado: true, commit: COMMIT(1) } });
  const frase = (l) => fraseSemImportados(l.naoMostrados?.length ?? 0, l.erroMaquina !== null);
  assert.equal(frase(await meus()), "Esta máquina tem 1 módulo importado que este computador não conseguiu mostrar. O motivo está logo acima.");
  st.fora = true;
  assert.equal(frase(await meus()), semResposta);
});

test("a página usa a leitura da janela: nos cartões, na cobrinha que chega, nos agentes, nos gratuitos e na frase de Meus módulos", () => {
  assert.match(PAGINA, /const moduloNaMaquina = \(id: string\): ModuloDoTema => moduloNaJanela\(listas, erro !== null, id\);/);
  assert.match(PAGINA, /const cobrinhaNasListas = \(ls: ModulosLista\[\]\): boolean => moduloLigadoNaListagem\(ls, MODULO_COBRINHA\) === true;/);
  assert.match(PAGINA, /for \(const a of l\.avisos\) box\.append\(el\("p", "hint bad-hint", a\)\);\n(?:\s*\/\/[^\n]*\n)*\s*if \(l\.modulos\.length === 0\) \{ box\.append\(estadoVazio\(fraseSemImportados\(l\.naoMostrados\?\.length \?\? 0, l\.erroMaquina !== null\)\)\); return box; \}/, "os avisos vêm logo acima da frase, que sabe da máquina sem resposta");
  // A lista dos MCPs pergunta por um módulo a cada abertura: só relê a máquina quando ela ainda não disse nada dele.
  assert.match(PAGINA, /const agora = moduloNaMaquina\(id\);\n\s*if \(agora !== "lendo" && agora !== "sem-resposta"\) return agora;/);
  // Os agentes do menu de modos saem da regra testada acima, com o que se guardava e as listas inteiras: a página não
  // filtra nada antes (era onde o agente sem ficha se perdia numa leitura sem resposta).
  assert.match(PAGINA, /localStorage\.setItem\(chaveDosAgentes\(deps\.host\(\)\), JSON\.stringify\(agentesDepoisDaListagem\(agentes\(\), listas\)\)\);/);
  assert.doesNotMatch(PAGINA, /agentesParaGuardar|CATEGORIA_DE_AGENTE/);
  assert.match(PAGINA, /const naMaquina = moduloNaMaquina\(g\.id\);\n\s*const v = cartaoGratis\(g, listaDo\(g\.id\)\?\.modulos\.find\(\(x\) => x\.id === g\.id\) \?\? \(ehSemFicha\(naMaquina\) \? naMaquina : undefined\)\);/);
  // O cartão da cobrinha recebe o módulo que está na tela sem abas: é o que dá o "Usar a cobrinha" também sem a ficha.
  assert.match(PAGINA, /const v = cartaoCobrinha\(moduloNaMaquina\(MODULO_COBRINHA\), cb\.ligada\(\), daTelaVazia\(\)\?\.rotulo \?\? null\);/);
  assert.match(PAGINA, /else if \(x\.acao === "usar"\) \{ escolherTelaVazia\(null\); render\(\); \}/);
  // Sem produto de módulos a página também diz o erro da máquina que não respondeu, logo acima de Meus módulos: é o
  // que a frase "A máquina não respondeu" supõe à vista (e o que explica os botões parados nos cartões).
  assert.match(PAGINA, /const semResposta = listas\?\.find\(\(x\) => x\.erroMaquina !== null\)\?\.erroMaquina \?\? null;\n\s*if \(semResposta !== null\) panel\.append\(el\("p", "hint bad-hint", semResposta\)\);\n\s*meus\(listas\?\.find\(\(x\) => x\.produto === IMPORTADOS\)\);/);
});
