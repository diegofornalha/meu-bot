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
// resposta, a porta que a prévia de importar deixava de contar e a pasta de outro computador.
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

/**
 * A listagem de verdade com a máquina numa pasta temporária. `naMaquina`: os módulos que estão nela, por id, com
 * `ligado`, o `commit` de cada um (importado pelo link; sem `commit`, está só instalado, como o de um produto), a
 * `url` de onde veio (sem ela, o repositório de teste do id), o que ele `requer` e o que mais o manifesto dele traz
 * (`extra`: a página, a categoria). `produto`: os módulos (id, versão e `extra`) do produto de módulos deste app, já
 * baixado neste computador.
 * `st.copias` são os commits cuja cópia está neste computador; `st.git` é o que o git deste computador responde ao
 * baixar uma que falta; `st.outroId` e `st.ilegiveis` estragam a cópia de um commit; `st.fora` deixa a máquina sem
 * responder; `st.semOrigens` faz falhar esse tanto de leituras só dos importados (a que a ação faz antes de agir);
 * `st.enviados` guarda cada roteiro que o app mandou rodar na máquina. `importarDeFora` faz o que outro computador
 * faria: grava o origem.json na máquina, sem este app ficar sabendo.
 */
function montar(t, naMaquina, produto = null) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "importado-sem-copia-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const st = { copias: new Set(), git: { ok: false, resultado: "sem-git", detalhe: "" }, pedidos: [], fora: false, semOrigens: 0, outroId: {}, ilegiveis: new Set(), enviados: [], gravados: [] };
  const SEM_SSH = { code: 255, stdout: "", stderr: "ssh: connect to host maquina-de-teste: Operation timed out" };
  const pastaRepo = (commit) => path.join(home, "copias", commit);
  const pastaNaMaquina = (id) => path.join(home, ".local", "share", "meu-bot", "modulos", id);
  const importarDeFora = (id, commit, url = REPO(id)) => {
    naMaquina[id] = { ...naMaquina[id], commit };
    fs.mkdirSync(pastaNaMaquina(id), { recursive: true });
    fs.writeFileSync(path.join(pastaNaMaquina(id), "origem.json"), JSON.stringify({ url, commit, em: "2026-12-29T12:00:00Z" }));
    fs.mkdirSync(path.join(pastaRepo(commit), "modulo"), { recursive: true });
    fs.writeFileSync(path.join(pastaRepo(commit), "modulo", "instalar.sh"), "#!/bin/bash\n");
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
    fs.writeFileSync(path.join(fonte, PRODUTO, "modulos.json"), JSON.stringify({ produto: PRODUTO, modulos: produto.map((m) => umModulo(m.id, m.id, m.versao, undefined, m.extra)) }));
    fs.writeFileSync(path.join(fonte, `${PRODUTO}.json`), JSON.stringify({ url: repoPadrao(PRODUTO), commit: "abc1234", em: "2026-12-29T12:00:00Z" }));
  }
  const idDoCommit = (commit) => Object.entries(naMaquina).find(([, m]) => m.commit === commit)?.[0];
  const nada = () => undefined;
  const falsos = {
    electron: { app: { getPath: () => home } },
    "../app/variant": { caps: () => ({ modulos: produto === null ? null : PRODUTO, addons: produto === null ? [] : [{ nome: PRODUTO, rotulo: "Produto de teste", modulos: true, semLicenca: true }], ponteLocal: false, ponteLocalPedida: false }) },
    "../app/settings": { getModulosRepo: () => "" },
    "../licenca/licenca-maquina": { lerLicenca: async () => null },
    "../licenca/licenca": { acessoAddon: () => "sem", acessoModulos: () => "sem" },
    "../maquina/backend": { log: nada },
    "../maquina/hostProbe": { enviarModulo: async (_host, id, pasta) => { st.enviados.push({ id, pasta }); return { ok: true, log: [`✓ ${id}`] }; } },
    "../maquina/tunnel": { ensureForwardExtra: async () => null },
    "../maquina/localBackend": { LOCAL_HOST: "local" },
    "../google/planilha": { lerValoresPlanilha: async () => null },
    // O roteiro que a listagem monta roda de verdade, com a pasta temporária no lugar do HOME da máquina. O que grava
    // chaves ou opções não roda: fica anotado em `st.gravados`, com a resposta de quem gravou.
    "../whatsapp/whatsapp": {
      runSsh: async (_host, script) => {
        if (st.fora) return SEM_SSH;
        // Só a leitura dos importados, a que a ação faz antes de agir, termina assim (a listagem lê tudo de uma vez).
        if (script.endsWith("echo FIM=1\n") && st.semOrigens > 0) { st.semOrigens--; return SEM_SSH; }
        const gravou = /cred=ok/.test(script) ? "cred" : /opcoes=ok/.test(script) ? "opcoes" : null;
        if (gravou !== null) { st.gravados.push(gravou); return { code: 0, stdout: `${gravou}=ok\n`, stderr: "" }; }
        const r = spawnSync("bash", ["-c", script], { env: { ...process.env, HOME: home }, encoding: "utf8" });
        return { code: r.status, stdout: r.stdout, stderr: r.stderr };
      },
    },
    "../whatsapp/whatsapp-capacidades": { WA_MOTOR_SH: "MOTOR=" },
    "./modulos-repos": {
      copiaExiste: (_url, commit) => st.copias.has(commit),
      garantirRepo: async (_url, commit) => { st.pedidos.push(commit); if (st.git.ok) st.copias.add(commit); return st.git; },
      fraseRepo: (r) => `o git respondeu ${r.resultado}`,
      moduloDaCopia: (url, commit) => {
        if (st.ilegiveis.has(commit)) throw new Error("não li o modulos.json da cópia");
        const id = idDoCommit(commit), r = moduloDoRepo(manifesto(st.outroId[commit] ?? id, naMaquina[id].requer, naMaquina[id].extra));
        return { produto: r.produto, modulo: { ...r.modulo, repo: { url, commit } } };
      },
      pastaRepo: (_url, commit) => pastaRepo(commit),
      // O git deste computador não alcança o repositório do produto: a cópia que já está aqui continua valendo.
      git: async () => ({ code: 1, stdout: "", stderr: "" }),
      ultimaLinha: (s) => s,
    },
  };
  const alvo = path.join(M, "modulos/modulos.js"), carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo];
  let m;
  try { m = require(alvo); } finally { Module._load = carregar; }
  t.after(() => { delete require.cache[alvo]; });
  const lista = async (chave) => (await m.listarModulos(HOST)).find((l) => l.produto === chave);
  return { m, st, home, importarDeFora, meus: () => lista("importados"), doProduto: () => lista(PRODUTO), listar: () => m.listarModulos(HOST) };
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
  assert.deepEqual(modulosDoAppNasListas(semCopia), { cobrinha: false, inspector: false, "acesso-web": true });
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
  assert.deepEqual(modulosDoAppNasListas(listas), { cobrinha: false, inspector: false, "acesso-web": true }, "o Acesso pela web não é dado por removido; a cobrinha está desligada na máquina, e o Inspector nem está nela");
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
  // A pasta que existe aqui e o git não leu: aí a frase é a dele.
  fs.mkdirSync(pasta);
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
  assert.deepEqual(acoes(vistaDoAdicional({ ...COM_DIREITO, ligado: true }, vistaDe("fila"), FRASES, "fila")), ["abrir"], "com a ficha, o Abrir o módulo");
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
  assert.deepEqual(cartaoCobrinha(vistaDe("cobrinha"), false, "Estúdio").acoes, [USAR, { acao: "abrir", rotulo: "Abrir o módulo", principal: false }], "com a ficha, o mesmo Usar e o Abrir o módulo");
  assert.deepEqual(cartaoCobrinha("desligado-sem-ficha", true, "Estúdio").acoes, [], "desligada na máquina, não há cobrinha para pôr no lugar");

  // O Acesso pela web: com o módulo ligado na máquina só falta permitir, e o cartão oferece isso sem a ficha. É o
  // cartão de quem tem a ficha (o selo e a frase), sem o Abrir o módulo.
  const web = (ligado, naMaquina) => cartaoAcessoWeb({ ...COM_DIREITO, incluido: true, ligado, conectado: true, endereco: "https://console.exemplo/remoto", acordado: false, naTomada: true, aoEncerrar: "perguntar", navegadores: [] }, naMaquina);
  const webSemFicha = web(false, na("acesso-web")), webComFicha = web(false, vistaDe("acesso-web"));
  assert.deepEqual([webSemFicha.selo, webSemFicha.linha, webSemFicha.acoes], [DESLIGADO, "Incluído na sua conta de super admin. Permita para abrir este meu-bot no celular.", [{ acao: "ligar", rotulo: "Permitir acesso pela web", principal: true }]]);
  assert.deepEqual([webComFicha.selo, webComFicha.linha, acoes(webComFicha)], [webSemFicha.selo, webSemFicha.linha, ["ligar", "abrir"]], "com a ficha, o mesmo Permitir e o Abrir o módulo");
  const webPermitido = web(true, na("acesso-web"));
  assert.deepEqual([webPermitido.selo, acoes(webPermitido)], [LIGADO, ["desligar"]]); assert.match(webPermitido.linha, /^No celular, abra o endereço abaixo/);
  assert.deepEqual(acoes(web(true, vistaDe("acesso-web"))), ["desligar", "abrir"]);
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
});
