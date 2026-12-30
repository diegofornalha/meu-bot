// O módulo importado pelo link que a máquina tem e este computador não consegue mostrar: a cópia do repositório não
// está aqui (outro computador importou) e não deu para baixar (sem o git, ou sem rede até o GitHub). A listagem da
// página Módulos o deixava de fora, e quem anota onde cada módulo está ligado (o Tema pelo chat, os módulos do app que
// se instalam e os adicionais com repositório) concluía que ele tinha saído da máquina: a Fila e o Tema paravam de
// valer nela, o Inspector parava e o Acesso pela web era desligado, até o app ler a máquina de novo.
//
// Na janela era o mesmo engano: os cartões da página Módulos diziam "Falta instalar" e ofereciam instalar de novo o
// que estava instalado.
//
// Aqui a listagem é a de verdade (dist/main/modulos/modulos.js). A "máquina" é uma pasta temporária, onde o roteiro de
// verdade roda em bash; o git deste computador (modulos-repos) e o resto do app são de mentira. Os cartões da janela
// também são os de verdade (dist/renderer), com a leitura que a página faz da listagem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url), M = path.join(import.meta.dirname, "../../dist/main");
const { fraseSemImportados, moduloLigadoNaListagem, moduloNaJanela } = require("../../dist/shared/modulos-listagem.js");
const { modulosDoAppNasListas } = require("../../dist/shared/modulos-do-app.js");
const { importadosNaoMostrados, moduloDoRepo } = require(path.join(M, "modulos/modulos-importar-core.js"));
const doAdicional = require(path.join(M, "licenca/adicional-core.js"));
const doTema = require(path.join(M, "tema/tema-core.js"));
const { vistaDoAdicional } = await import("../../dist/renderer/recursos/adicional-core.js");
const { cartaoTema } = await import("../../dist/renderer/modulos/modulos-tema-core.js");
const { cartaoSugestoes } = await import("../../dist/renderer/modulos/modulos-sugestoes-core.js");
const { cartaoCobrinha } = await import("../../dist/renderer/modulos/modulos-cobrinha.js");
const { cartaoAcessoWeb } = await import("../../dist/renderer/lib/acesso-web-core.js");
const { sugestaoDoConexoes } = await import("../../dist/renderer/lib/mcps-core.js");
const PAGINA = fs.readFileSync(path.join(import.meta.dirname, "../../src/renderer/modulos/modulos-page.ts"), "utf8");

const HOST = "maquina-de-teste";
const REPO = (id) => `https://github.com/meu-bot-modulos/meu-bot-${id}`;
const COMMIT = (n) => String(n).repeat(40);
const manifesto = (id) => ({ produto: `meu-bot-${id}`, modulos: [{ id, rotulo: `Módulo ${id}`, descricao: "Um módulo de teste.", versao: "0.1.0", pasta: "modulo", instalar: "instalar.sh", desinstalar: "desinstalar.sh" }] });

/**
 * A listagem de verdade com a máquina numa pasta temporária. `naMaquina`: os módulos importados nela, por id, com
 * `ligado` e o `commit` de cada um. `st.copias` são os commits cuja cópia está neste computador; `st.git` é o que o
 * git deste computador responde ao baixar uma que falta; `st.fora` deixa a máquina sem responder.
 */
function montar(t, naMaquina) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "importado-sem-copia-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const st = { copias: new Set(), git: { ok: false, resultado: "sem-git", detalhe: "" }, pedidos: [], fora: false };
  for (const [id, m] of Object.entries(naMaquina)) {
    const pasta = path.join(home, ".local", "share", "meu-bot", "modulos", id);
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(path.join(pasta, "origem.json"), JSON.stringify({ url: REPO(id), commit: m.commit, em: "2026-12-29T12:00:00Z" }));
    fs.writeFileSync(path.join(pasta, "VERSION"), "0.1.0\n");
    if (m.ligado) fs.writeFileSync(path.join(pasta, "ligado"), "");
  }
  const idDoCommit = (commit) => Object.entries(naMaquina).find(([, m]) => m.commit === commit)?.[0];
  const nada = () => undefined;
  const falsos = {
    electron: { app: { getPath: () => home } },
    "../app/variant": { caps: () => ({ modulos: null, addons: [], ponteLocal: false, ponteLocalPedida: false }) },
    "../app/settings": { getModulosRepo: () => "" },
    "../licenca/licenca-maquina": { lerLicenca: async () => null },
    "../licenca/licenca": { acessoAddon: () => "sem", acessoModulos: () => "sem" },
    "../maquina/backend": { log: nada },
    "../maquina/hostProbe": { enviarModulo: async () => ({ ok: true, log: [] }) },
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
      moduloDaCopia: (url, commit) => { const r = moduloDoRepo(manifesto(idDoCommit(commit))); return { produto: r.produto, modulo: { ...r.modulo, repo: { url, commit } } }; },
      pastaRepo: (_url, commit) => path.join(home, "copias", commit),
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
  const meus = async () => (await m.listarModulos(HOST)).find((l) => l.produto === "importados");
  return { m, st, meus, listar: () => m.listarModulos(HOST) };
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

/* ---------- a janela: o que a página Módulos diz de um módulo, pela listagem que ela tem em mãos ---------- */
const vistaDe = (id, ligado = true) => ({ id, rotulo: `Módulo ${id}`, estado: { ligado }, desatualizado: false, testar: null, teste: null, versao: "0.1.0" });
const acoes = (v) => v.acoes.map((a) => a.acao);
const FRASES = { genero: "a", falta: "Instale nesta máquina.", ligado: "Está valendo nesta máquina.", desligado: "Ligue o módulo.", venda: "Sem o adicional, nada muda." };
const COM_DIREITO = { liberado: true, incluido: false, pelaMaquina: false, logado: true, aVenda: null };

test("a leitura da janela: a ficha, falta instalar, ainda lendo, e o que não dá para afirmar", () => {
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
  assert.equal(moduloNaJanela([lista([tema], [{ id: "fila", ligado: true }])], false, "fila"), "sem-resposta", "está na máquina, sem ficha aqui: não falta instalar");
  assert.equal(moduloNaJanela([lista([tema], [{ id: "fila", ligado: false }])], false, "fila"), "sem-resposta", "desligado na máquina também está instalado");
  assert.equal(moduloNaJanela([lista([tema], [{ id: "anexos", ligado: true }])], false, "fila"), "fora", "o de outro módulo não conta");
  assert.equal(moduloNaJanela([lista([fila]), lista([], [{ id: "fila", ligado: true }])], false, "fila"), fila, "o que a página mostra vem antes (o módulo de produto com o mesmo id)");
});

test("os cartões num computador sem o git: nem \"Falta instalar\", nem \"Abrir o módulo\" para a ficha que não há", async (t) => {
  const { listar } = montar(t, { fila: { ligado: true, commit: COMMIT(1) }, tema: { ligado: true, commit: COMMIT(2) }, "acesso-web": { ligado: true, commit: COMMIT(3) }, cobrinha: { ligado: true, commit: COMMIT(4) }, sugestoes: { ligado: false, commit: COMMIT(5) }, conexoes: { ligado: true, commit: COMMIT(6) } });
  const listas = await listar();
  const na = (id) => moduloNaJanela(listas, false, id);
  for (const id of ["fila", "tema", "acesso-web", "cobrinha", "sugestoes", "conexoes"]) assert.equal(na(id), "sem-resposta", id);
  assert.equal(na("inspector"), "fora", "o que a máquina não tem continua faltando instalar");
  // O adicional da tabela (a Fila): o main seguiu anotando a máquina como ligada, e o cartão diz isso.
  const fila = vistaDoAdicional({ ...COM_DIREITO, ligado: moduloLigadoNaListagem(listas, "fila") }, na("fila"), FRASES, "fila");
  assert.deepEqual(fila.selo, { texto: "Ligado", classe: "pill-on" }); assert.deepEqual(acoes(fila), []);
  assert.deepEqual(acoes(vistaDoAdicional({ ...COM_DIREITO, ligado: true }, "fora", FRASES, "fila")), ["instalar"], "era o que o cartão oferecia antes");
  // O Tema: segue com o Personalizar, sem a ficha.
  const tema = cartaoTema({ ...COM_DIREITO, ligado: doTema.moduloLigadoNasListas(listas), tema: null, escolhido: false, suspenso: false, desfazer: null, escuro: false }, na("tema"));
  assert.deepEqual(tema.selo, { texto: "Ligado", classe: "pill-on" }); assert.deepEqual(acoes(tema), ["configurar"]);
  // A cobrinha: o app já sabia dela ligada nesta máquina.
  const cobrinha = cartaoCobrinha(na("cobrinha"), modulosDoAppNasListas(listas).cobrinha);
  assert.deepEqual(cobrinha.selo, { texto: "Ligado", classe: "pill-on" }); assert.deepEqual(acoes(cobrinha), []);
  // O Acesso pela web: o acesso ligado segue com o Desligar; desligado, o cartão não oferece instalar.
  const web = (ligado) => cartaoAcessoWeb({ ...COM_DIREITO, incluido: true, ligado, conectado: true, endereco: "https://console.exemplo/remoto", acordado: false, naTomada: true, aoEncerrar: "perguntar", navegadores: [] }, na("acesso-web"));
  assert.deepEqual(acoes(web(true)), ["desligar"]); assert.deepEqual(acoes(web(false)), []);
  // As Sugestões (desligadas na máquina) e a sugestão do Conexões: nenhuma oferece instalar o que está instalado.
  const sugestoes = cartaoSugestoes({ ...COM_DIREITO, ligado: false }, na("sugestoes"));
  assert.deepEqual(acoes(sugestoes), []); assert.match(sugestoes.linha, /Não consegui ver se o módulo está nesta máquina\.$/);
  assert.equal(sugestaoDoConexoes(na("conexoes"), true), null);
  assert.equal(sugestaoDoConexoes("fora", true).botao.acao, "instalar", "era o que a lista dos MCPs oferecia antes");
});

test("Meus módulos sem nada para mostrar: a frase não diz que a máquina está vazia quando ela tem módulos", () => {
  assert.equal(fraseSemImportados(0), "Nenhum módulo importado nesta máquina ainda.");
  assert.equal(fraseSemImportados(1), "Esta máquina tem 1 módulo importado que este computador não conseguiu mostrar. O motivo está logo acima.");
  assert.equal(fraseSemImportados(4), "Esta máquina tem 4 módulos importados que este computador não conseguiu mostrar. O motivo de cada um está logo acima.");
});

test("a página usa a leitura da janela: nos cartões, na cobrinha que chega e na frase de Meus módulos", () => {
  assert.match(PAGINA, /const moduloNaMaquina = \(id: string\): ModuloDoTema => moduloNaJanela\(listas, erro !== null, id\);/);
  assert.match(PAGINA, /const cobrinhaNasListas = \(ls: ModulosLista\[\]\): boolean => moduloLigadoNaListagem\(ls, MODULO_COBRINHA\) === true;/);
  assert.match(PAGINA, /for \(const a of l\.avisos\) box\.append\(el\("p", "hint bad-hint", a\)\);\n(?:\s*\/\/[^\n]*\n)*\s*if \(l\.modulos\.length === 0\) \{ box\.append\(estadoVazio\(fraseSemImportados\(l\.naoMostrados\?\.length \?\? 0\)\)\); return box; \}/, "os avisos vêm logo acima da frase");
});
