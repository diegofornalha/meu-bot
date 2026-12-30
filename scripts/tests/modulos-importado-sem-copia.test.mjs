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
const { importadosNaoMostrados, moduloDoRepo } = require(path.join(M, "modulos/modulos-importar-core.js"));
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
const { agentesParaGuardar } = await import("../../dist/renderer/modulos/modulos-lateral-core.js");
const PAGINA = fs.readFileSync(path.join(import.meta.dirname, "../../src/renderer/modulos/modulos-page.ts"), "utf8");

const HOST = "maquina-de-teste";
const REPO = (id) => `https://github.com/meu-bot-modulos/meu-bot-${id}`;
const COMMIT = (n) => String(n).repeat(40);
const PRODUTO = "meu-bot-produto";
const umModulo = (id, pasta, versao, requer) => ({ id, rotulo: `Módulo ${id}`, descricao: "Um módulo de teste.", versao, pasta, instalar: "instalar.sh", desinstalar: "desinstalar.sh", ...(requer === undefined ? {} : { requer }) });
const manifesto = (id, requer) => ({ produto: `meu-bot-${id}`, modulos: [umModulo(id, "modulo", "0.1.0", requer)] });

/**
 * A listagem de verdade com a máquina numa pasta temporária. `naMaquina`: os módulos que estão nela, por id, com
 * `ligado`, o `commit` de cada um (importado pelo link; sem `commit`, está só instalado, como o de um produto) e o
 * que ele `requer`. `produto`: os módulos (id e versão) do produto de módulos deste app, já baixado neste computador.
 * `st.copias` são os commits cuja cópia está neste computador; `st.git` é o que o git deste computador responde ao
 * baixar uma que falta; `st.outroId` e `st.ilegiveis` estragam a cópia de um commit; `st.fora` deixa a máquina sem
 * responder; `st.enviados` guarda cada roteiro que o app mandou rodar na máquina.
 */
function montar(t, naMaquina, produto = null) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "importado-sem-copia-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const st = { copias: new Set(), git: { ok: false, resultado: "sem-git", detalhe: "" }, pedidos: [], fora: false, outroId: {}, ilegiveis: new Set(), enviados: [] };
  const pastaRepo = (commit) => path.join(home, "copias", commit);
  for (const [id, m] of Object.entries(naMaquina)) {
    const pasta = path.join(home, ".local", "share", "meu-bot", "modulos", id);
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(path.join(pasta, "VERSION"), "0.1.0\n");
    if (m.ligado) fs.writeFileSync(path.join(pasta, "ligado"), "");
    if (m.commit === undefined) continue;
    fs.writeFileSync(path.join(pasta, "origem.json"), JSON.stringify({ url: REPO(id), commit: m.commit, em: "2026-12-29T12:00:00Z" }));
    fs.mkdirSync(path.join(pastaRepo(m.commit), "modulo"), { recursive: true });
    fs.writeFileSync(path.join(pastaRepo(m.commit), "modulo", "instalar.sh"), "#!/bin/bash\n");
  }
  if (produto !== null) {
    const fonte = path.join(home, "modulos-fonte");
    for (const m of produto) { fs.mkdirSync(path.join(fonte, PRODUTO, m.id), { recursive: true }); fs.writeFileSync(path.join(fonte, PRODUTO, m.id, "instalar.sh"), "#!/bin/bash\n"); }
    fs.writeFileSync(path.join(fonte, PRODUTO, "modulos.json"), JSON.stringify({ produto: PRODUTO, modulos: produto.map((m) => umModulo(m.id, m.id, m.versao)) }));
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
    // O roteiro que a listagem monta roda de verdade, com a pasta temporária no lugar do HOME da máquina.
    "../whatsapp/whatsapp": {
      runSsh: async (_host, script) => {
        if (st.fora) return { code: 255, stdout: "", stderr: "ssh: connect to host maquina-de-teste: Operation timed out" };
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
        const id = idDoCommit(commit), r = moduloDoRepo(manifesto(st.outroId[commit] ?? id, naMaquina[id].requer));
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
  return { m, st, home, meus: () => lista("importados"), doProduto: () => lista(PRODUTO), listar: () => m.listarModulos(HOST) };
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
  // A máquina respondeu e tem o módulo, só não há ficha aqui: não é "fora" (falta instalar) nem "sem-resposta" (reler não traz a ficha).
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

  // O Acesso pela web: com o módulo ligado na máquina só falta permitir, e o cartão oferece isso sem a ficha.
  const web = (ligado, naMaquina) => cartaoAcessoWeb({ ...COM_DIREITO, incluido: true, ligado, conectado: true, endereco: "https://console.exemplo/remoto", acordado: false, naTomada: true, aoEncerrar: "perguntar", navegadores: [] }, naMaquina);
  assert.deepEqual(web(false, na("acesso-web")).acoes, [{ acao: "ligar", rotulo: "Permitir acesso pela web", principal: true }]);
  assert.deepEqual(acoes(web(false, vistaDe("acesso-web"))), ["ligar", "abrir"], "com a ficha, o mesmo Permitir e o Abrir o módulo");
  assert.deepEqual(acoes(web(true, na("acesso-web"))), ["desligar"]); assert.deepEqual(acoes(web(true, vistaDe("acesso-web"))), ["desligar", "abrir"]);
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

test("os agentes do menu de modos: o que a máquina tem ligado e este computador não mostra fica como se sabia", () => {
  const claude = { id: "claude", rotulo: "Claude Code" }, codex = { id: "codex", rotulo: "Codex" }, muse = { id: "muse", rotulo: "Muse Code" };
  assert.deepEqual(agentesParaGuardar([codex, muse], [claude], new Set(["codex"])), [claude, codex], "o Codex fica; o Muse, que a máquina respondeu não ter ligado, sai");
  assert.deepEqual(agentesParaGuardar([codex], [claude], new Set()), [claude], "sem motivo para ficar, vale o que a máquina mostrou");
  assert.deepEqual(agentesParaGuardar([claude, codex], [claude], new Set(["claude", "codex"])), [claude, codex], "sem repetir o que ela mostrou agora");
  assert.deepEqual(agentesParaGuardar([], [], new Set(["codex"])), [], "o que o app nunca viu ligado não entra");
});

test("Meus módulos sem nada para mostrar: a frase não diz que a máquina está vazia quando ela tem módulos", () => {
  assert.equal(fraseSemImportados(0), "Nenhum módulo importado nesta máquina ainda.");
  assert.equal(fraseSemImportados(1), "Esta máquina tem 1 módulo importado que este computador não conseguiu mostrar. O motivo está logo acima.");
  assert.equal(fraseSemImportados(4), "Esta máquina tem 4 módulos importados que este computador não conseguiu mostrar. O motivo de cada um está logo acima.");
});

test("a página usa a leitura da janela: nos cartões, na cobrinha que chega, nos agentes, nos gratuitos e na frase de Meus módulos", () => {
  assert.match(PAGINA, /const moduloNaMaquina = \(id: string\): ModuloDoTema => moduloNaJanela\(listas, erro !== null, id\);/);
  assert.match(PAGINA, /const cobrinhaNasListas = \(ls: ModulosLista\[\]\): boolean => moduloLigadoNaListagem\(ls, MODULO_COBRINHA\) === true;/);
  assert.match(PAGINA, /for \(const a of l\.avisos\) box\.append\(el\("p", "hint bad-hint", a\)\);\n(?:\s*\/\/[^\n]*\n)*\s*if \(l\.modulos\.length === 0\) \{ box\.append\(estadoVazio\(fraseSemImportados\(l\.naoMostrados\?\.length \?\? 0\)\)\); return box; \}/, "os avisos vêm logo acima da frase");
  // A lista dos MCPs pergunta por um módulo a cada abertura: só relê a máquina quando ela ainda não disse nada dele.
  assert.match(PAGINA, /const agora = moduloNaMaquina\(id\);\n\s*if \(agora !== "lendo" && agora !== "sem-resposta"\) return agora;/);
  assert.match(PAGINA, /const semFicha = listas\.flatMap\(\(l\) => l\.naoMostrados \?\? \[\]\)\.filter\(\(m\) => m\.ligado\)\.map\(\(m\) => m\.id\);/);
  assert.match(PAGINA, /JSON\.stringify\(agentesParaGuardar\(agentes\(\), ligados, new Set\(\[\.\.\.mudos, \.\.\.semFicha\]\)\)\)/);
  assert.match(PAGINA, /const naMaquina = moduloNaMaquina\(g\.id\);\n\s*const v = cartaoGratis\(g, listaDo\(g\.id\)\?\.modulos\.find\(\(x\) => x\.id === g\.id\) \?\? \(ehSemFicha\(naMaquina\) \? naMaquina : undefined\)\);/);
});
