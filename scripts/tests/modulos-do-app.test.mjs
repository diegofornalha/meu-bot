// Os módulos do app que se instalam (decisão do dono em 29 dez 2026: "ao invés de ligar deveria ser instalar", "eles
// devem aparecer em Meus módulos para atualizar ou remover"): o jogo da cobrinha, o Inspector, o Acesso pela web e,
// desde jan 2027, o Controle externo (MCP).
// O código de cada um continua no app; o que a pessoa instala é um módulo de repositório, e o app anota em que máquina
// ele está ligado. Aqui: a tabela e o mapa por máquina (puros), quem anota no processo principal (com o resto do app
// de mentira) e onde a página Módulos e a janela leem.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url), M = path.join(import.meta.dirname, "../../dist/main");
const T = require("../../dist/shared/modulos-do-app.js");
const ler = (rel) => fs.readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

/** A listagem de uma máquina, como o main a recebe: só o que a regra lê. */
const lista = (modulos, erroMaquina = null) => ({ erroMaquina, modulos: Object.entries(modulos).map(([id, ligado]) => ({ id, estado: { ligado } })) });

test("a tabela: cinco módulos, cada um com o id do modulos.json e o repositório em meu-bot-modulos", () => {
  assert.deepEqual(T.MODULOS_DO_APP, [
    { modulo: "cobrinha", repo: "https://github.com/meu-bot-modulos/meu-bot-cobrinha" },
    { modulo: "inspector", repo: "https://github.com/meu-bot-modulos/meu-bot-inspector" },
    { modulo: "acesso-web", repo: "https://github.com/meu-bot-modulos/meu-bot-acesso-web" },
    { modulo: "controle-externo", repo: "https://github.com/meu-bot-modulos/meu-bot-controle-externo" },
    { modulo: "contas-claude", repo: "https://github.com/meu-bot-modulos/meu-bot-contas-claude" },
  ]);
  assert.deepEqual([T.MODULO_COBRINHA, T.MODULO_INSPECTOR, T.MODULO_ACESSO_WEB, T.MODULO_CONTROLE_EXTERNO, T.MODULO_CONTAS_CLAUDE], ["cobrinha", "inspector", "acesso-web", "controle-externo", "contas-claude"]);
  assert.deepEqual([T.REPO_COBRINHA, T.REPO_INSPECTOR, T.REPO_ACESSO_WEB, T.REPO_CONTROLE_EXTERNO, T.REPO_CONTAS_CLAUDE], T.MODULOS_DO_APP.map((m) => m.repo));
  // O id é o que os canais dos módulos aceitam (ipc/client.ts › modId) e o repositório é um link que a prévia de Meus módulos baixa.
  for (const m of T.MODULOS_DO_APP) { assert.match(m.modulo, /^[a-z][a-z0-9-]{1,40}$/); assert.match(m.repo, /^https:\/\/github\.com\/meu-bot-modulos\/meu-bot-[a-z-]+$/); assert.equal(T.ehModuloDoApp(m.modulo), true); }
  for (const outro of ["tema", "sugestoes", "claude", "", null, 7, "Cobrinha"]) assert.equal(T.ehModuloDoApp(outro), false, String(outro));
});

test("o que a máquina respondeu: ligado, desligado ou ausente de cada módulo; sem resposta, fica o que se sabia", () => {
  assert.deepEqual(T.modulosDoAppNasListas([lista({ cobrinha: true, claude: true }), lista({ inspector: false })]), { cobrinha: true, inspector: false, "acesso-web": false, "controle-externo": false, "contas-claude": false });
  assert.deepEqual(T.modulosDoAppNasListas([]), { cobrinha: false, inspector: false, "acesso-web": false, "controle-externo": false, "contas-claude": false }, "máquina sem módulo nenhum");
  assert.deepEqual(T.modulosDoAppNasListas([lista({ "acesso-web": true }), lista({ "acesso-web": false })])["acesso-web"], true, "ligado em qualquer das listas");
  assert.equal(T.modulosDoAppNasListas([lista({ cobrinha: true }), lista({}, "a máquina não respondeu")]), null, "uma lista sem resposta não desliga nada");
});

test("o mapa por máquina: a janela lê a máquina dela, o processo principal lê alguma; anotar devolve o mesmo objeto quando nada muda", () => {
  const vazio = {};
  const um = T.comMaquina(vazio, "cobrinha", "local", true);
  assert.deepEqual(um, { cobrinha: ["local"] }); assert.deepEqual(vazio, {}, "não mexe no que recebeu");
  assert.equal(T.comMaquina(um, "cobrinha", "local", true), um, "já estava: o mesmo objeto");
  assert.equal(T.comMaquina(um, "cobrinha", "vm-1", false), um, "já não estava: o mesmo objeto");
  assert.equal(T.comMaquina(um, "tema", "local", true), um, "módulo fora da tabela não entra");
  const dois = T.comMaquina(um, "cobrinha", "vm-1", true);
  assert.deepEqual(dois, { cobrinha: ["local", "vm-1"] });
  assert.deepEqual([T.moduloDoAppNaMaquina(dois, "cobrinha", "local"), T.moduloDoAppNaMaquina(dois, "cobrinha", "vm-2"), T.moduloDoAppNaMaquina(dois, "inspector", "local")], [true, false, false]);
  assert.deepEqual([T.moduloDoAppEmAlguma(dois, "cobrinha"), T.moduloDoAppEmAlguma(dois, "inspector")], [true, false]);
  const so = T.comMaquina(dois, "cobrinha", "local", false);
  assert.deepEqual(so, { cobrinha: ["vm-1"] });
  assert.deepEqual(T.comMaquina(so, "cobrinha", "vm-1", false), {}, "sem máquina nenhuma, a chave some");
  const comOutro = T.comMaquina(dois, "acesso-web", "local", true);
  assert.deepEqual(comOutro, { cobrinha: ["local", "vm-1"], "acesso-web": ["local"] }, "cada módulo tem as máquinas dele");
  // As configurações que ainda não chegaram (janela abrindo) não ligam nada.
  for (const nada of [null, undefined, {}]) { assert.equal(T.moduloDoAppNaMaquina(nada, "cobrinha", "local"), false); assert.equal(T.moduloDoAppEmAlguma(nada, "cobrinha"), false); }
});

test("o que fica guardado: só os módulos da tabela, com máquinas válidas e sem repetir", () => {
  const valido = (h) => /^[a-z0-9-]+$/.test(h);
  assert.deepEqual(T.normalizarMaquinasDosModulos({ cobrinha: ["local", "local", "vm-1", "tem espaço", 3], inspector: [], "acesso-web": ["x"], tema: ["local"] }, valido), { cobrinha: ["local", "vm-1"], "acesso-web": ["x"] });
  for (const lixo of [null, undefined, "x", 1, [], ["cobrinha"], { cobrinha: "local" }, { cobrinha: { local: true } }]) assert.deepEqual(T.normalizarMaquinasDosModulos(lixo, valido), {}, JSON.stringify(lixo));
});

/** O processo principal de verdade (main/modulos/modulos-do-app.js) com as configurações, as janelas e os três recursos de mentira. */
function montar(t, inicio = {}) {
  const e = { mapa: inicio, avisos: [], parou: 0, semModulo: 0, semControle: 0, logs: [] };
  const falsos = {
    "../acesso-web/acesso-web": { acessoWebSemModulo: async () => { e.semModulo++; } },
    "../app/settings": {
      getModulosDoAppHosts: () => e.mapa, settingsView: () => ({ modulosDoApp: e.mapa }),
      setModuloDoAppHost: (modulo, host, ligado) => { const depois = T.comMaquina(e.mapa, modulo, host, ligado); if (depois === e.mapa) return false; e.mapa = depois; return true; },
    },
    "../app/windows": { broadcast: (canal, dados) => { e.avisos.push([canal, dados.modulosDoApp]); } },
    "../controle-remoto/controle-remoto": { desligarSemModulo: () => { e.semControle++; } },
    "../inspector/inspector": { pararInspector: () => { e.parou++; } },
    "../maquina/backend": { log: (l) => { e.logs.push(l); } },
  };
  const alvo = path.join(M, "modulos/modulos-do-app.js"), carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo]; const m = require(alvo);
  t.after(() => { Module._load = carregar; delete require.cache[alvo]; });
  return { e, m };
}

test("o main anota a cada listagem e avisa as janelas só quando muda; máquina sem resposta não desliga nada", (t) => {
  const { e, m } = montar(t);
  m.anotarModulosDoApp("local", [lista({ cobrinha: true, claude: true })]);
  assert.deepEqual(e.mapa, { cobrinha: ["local"] }); assert.deepEqual(e.avisos, [["settings:changed", { cobrinha: ["local"] }]]);
  m.anotarModulosDoApp("local", [lista({ cobrinha: true })]);
  assert.equal(e.avisos.length, 1, "nada mudou: nenhuma janela repinta");
  m.anotarModulosDoApp("local", [lista({ cobrinha: true }), lista({}, "sem resposta")]);
  m.anotarModulosDoApp("local", [lista({}, "sem resposta")]);
  assert.deepEqual(e.mapa, { cobrinha: ["local"] }, "a máquina fora do ar não tira a cobrinha de quem a instalou"); assert.equal(e.avisos.length, 1);
  m.anotarModulosDoApp("vm-1", [lista({ cobrinha: true, inspector: true })]);
  assert.deepEqual(e.mapa, { cobrinha: ["local", "vm-1"], inspector: ["vm-1"] }); assert.equal(e.avisos.length, 2, "duas mudanças na mesma listagem, um aviso só");
  // Desligado (ou removido) por fora, a listagem seguinte tira.
  m.anotarModulosDoApp("local", [lista({ cobrinha: false })]);
  assert.deepEqual(e.mapa, { cobrinha: ["vm-1"], inspector: ["vm-1"] }); assert.equal(e.avisos.length, 3);
  assert.ok(e.logs.some((l) => /local: módulo cobrinha desligado/.test(l)));
});

test("ligar, desligar e remover pela página chegam na hora; módulo que não é do app não passa por aqui", (t) => {
  const { e, m } = montar(t);
  m.moduloDoAppMudou("local", "tema", true); m.moduloDoAppMudou("local", "claude", false);
  assert.deepEqual(e.mapa, {}); assert.equal(e.avisos.length, 0);
  m.moduloDoAppMudou("local", "cobrinha", true);
  assert.deepEqual(e.avisos, [["settings:changed", { cobrinha: ["local"] }]]);
  m.moduloDoAppMudou("local", "cobrinha", false);
  assert.deepEqual(e.mapa, {}); assert.equal(e.avisos.length, 2);
  assert.equal(e.parou + e.semModulo, 0, "a cobrinha não tem o que parar no processo principal");
});

test("o Inspector e o Acesso pela web param quando o módulo sai da última máquina, e só então", async (t) => {
  const { e, m } = montar(t);
  m.moduloDoAppMudou("local", "inspector", true); m.moduloDoAppMudou("vm-1", "inspector", true);
  m.moduloDoAppMudou("local", "inspector", false);
  assert.equal(e.parou, 0, "ainda está ligado na outra máquina");
  m.moduloDoAppMudou("vm-1", "inspector", false);
  assert.equal(e.parou, 1, "saiu da última: a interface (o processo do npx) não fica de pé");
  m.moduloDoAppMudou("local", "acesso-web", true); m.anotarModulosDoApp("vm-1", [lista({ "acesso-web": true })]);
  m.anotarModulosDoApp("local", [lista({})]);
  assert.equal(e.semModulo, 0, "removido de uma máquina, segue na outra");
  m.moduloDoAppMudou("vm-1", "acesso-web", false);
  await new Promise((r) => setImmediate(r));
  assert.equal(e.semModulo, 1, "sem o módulo em máquina nenhuma, o acesso desliga"); assert.equal(e.parou, 1);
});

test("quem ligou o Acesso pela web antes de o módulo existir não é desligado pela primeira listagem", async (t) => {
  // O app atualizado nunca viu o módulo: a listagem diz "ausente", que é o que ele já sabia. Não é uma saída.
  const { e, m } = montar(t);
  m.anotarModulosDoApp("local", [lista({ claude: true })]);
  await new Promise((r) => setImmediate(r));
  assert.equal(e.semModulo, 0); assert.equal(e.parou, 0); assert.equal(e.avisos.length, 0);
});

test("a leitura de quando a janela abre avisa módulo por módulo: quem nunca teve não perde nada, e o que saiu por fora sai", async (t) => {
  // licenca/adicional.ts › lerModulosNaAbertura entrega o que a máquina disse de cada módulo pedido (ligado ou não) pelo
  // mesmo aviso do ligar e do desligar (ipc/client.ts › mudouModulo). Para o módulo ausente isso é um "desligado".
  const { e, m } = montar(t);
  for (const { modulo } of T.MODULOS_DO_APP) m.moduloDoAppMudou("local", modulo, false);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(e.mapa, {}); assert.equal(e.avisos.length, 0);
  assert.equal(e.semModulo + e.parou, 0, "o Acesso pela web ligado de antes de o módulo existir continua ligado");
  // Instalado por outro computador (ou por outro app deste Mac): a abertura da janela traz, sem passar pela página Módulos.
  m.moduloDoAppMudou("local", "cobrinha", true); m.moduloDoAppMudou("local", "acesso-web", true);
  assert.deepEqual(e.mapa, { cobrinha: ["local"], "acesso-web": ["local"] }); assert.equal(e.avisos.length, 2);
  // Removido por fora: a leitura seguinte tira, e o acesso desliga porque era a última máquina.
  m.moduloDoAppMudou("local", "acesso-web", false);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(e.mapa, { cobrinha: ["local"] }); assert.equal(e.semModulo, 1);
});

test("o Controle externo desliga quando o módulo dele sai da última máquina, e só então; quem o ligou antes de o módulo existir não perde nada", (t) => {
  const { e, m } = montar(t);
  // A primeira listagem de quem nunca instalou: nada muda, e o controle que já estava ligado continua.
  m.anotarModulosDoApp("local", [lista({ cobrinha: true })]);
  assert.equal(e.semControle, 0);
  m.moduloDoAppMudou("local", "controle-externo", true); m.moduloDoAppMudou("vps", "controle-externo", true);
  assert.deepEqual(e.mapa["controle-externo"], ["local", "vps"]);
  // Desligado nesta máquina e ligado na outra: o controle é do app inteiro, e segue.
  m.moduloDoAppMudou("local", "controle-externo", false);
  assert.equal(e.semControle, 0);
  // Saiu da última: o controle desliga (controle-remoto.ts › desligarSemModulo), uma vez só.
  m.anotarModulosDoApp("vps", [lista({ "controle-externo": false, "contas-claude": false })]);
  assert.equal(e.semControle, 1); assert.equal(e.mapa["controle-externo"], undefined);
  m.anotarModulosDoApp("vps", [lista({})]);
  assert.equal(e.semControle, 1, "a listagem seguinte, sem mudança, não desliga de novo");
  assert.equal(e.semModulo + e.parou, 0, "e não mexe no Acesso pela web nem no Inspector");
});

test("a leitura de verdade com o main de mentira: a máquina muda não desliga nada, e a que diz desligado na última para os dois", async (t) => {
  const { criarLeituraDosModulos, criarImportacoes } = require("../../dist/main/licenca/adicional-core.js");
  const { e, m } = montar(t, { "acesso-web": ["vps"], inspector: ["vps"], cobrinha: ["vps", "local"] });
  let resposta = null; const erros = [];
  const ler = criarLeituraDosModulos({ ler: async () => resposta, agora: () => 1_000_000, erro: (maquina, x) => { erros.push(x); }, importacoes: criarImportacoes() });
  const IDS = T.MODULOS_DO_APP.map((x) => x.modulo);
  const naJanela = (host) => { ler(host, IDS, (id, ligado) => { m.moduloDoAppMudou(host, id, ligado); }); };
  const assentar = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };
  // A máquina não respondeu (o túnel caiu, a senha venceu): fica o que o app sabia, e nada para.
  naJanela("vps"); await assentar();
  assert.deepEqual(e.mapa, { "acesso-web": ["vps"], inspector: ["vps"], cobrinha: ["vps", "local"] });
  assert.equal(e.semModulo + e.parou + e.avisos.length, 0);
  // Ela respondeu, e os módulos saíram de lá por outro computador: a cobrinha segue na outra máquina; o Inspector e o
  // Acesso pela web estavam só nesta, e param.
  resposta = { cobrinha: false, inspector: false, "acesso-web": false, "controle-externo": false, "contas-claude": false };
  naJanela("vps"); await assentar();
  assert.deepEqual(e.mapa, { cobrinha: ["local"] });
  assert.equal(e.parou, 1, "a interface do Inspector não fica de pé sem o módulo");
  assert.equal(e.semModulo, 1, "o acesso pela web desliga: o módulo saiu da última máquina");
  assert.deepEqual(erros, []);
});

test("o encanamento: toda listagem e todo ligar, desligar e remover passam por aqui, e as configurações guardam o mapa", () => {
  const cliente = ler("src/main/ipc/client.ts");
  assert.match(cliente, /const comTema = \(host: string, listas: ModulosLista\[\]\): ModulosLista\[\] => \{ anotarModulosDoTema\(host, listas\); anotarModulosDoApp\(host, listas\); if \(anotarModulosDosAdicionais\(host, listas\)\) reaplicarRecursos\(\); return listas; \};/);
  assert.match(cliente, /const mudouModulo = \(host: string, id: string, ligado: boolean\): void => \{ moduloMudou\(host, id, ligado\); moduloDoAppMudou\(host, id, ligado\); if \(moduloDoAdicionalMudou\(host, id, ligado\)\) reaplicarRecursos\(\); \};/);
  for (const [canal, ligado] of [["ligar", "true"], ["desligar", "false"], ["remover", "false"]]) assert.match(cliente, new RegExp(`handleClient\\("modulos:${canal}"[^\\n]*if \\(r\\.ok\\)[^\\n]*mudouModulo\\(h\\.host, id, ${ligado}\\)`), canal);
  const guardado = ler("src/main/app/settings.ts");
  assert.match(guardado, /export const getModulosDoAppHosts = \(\): MaquinasDosModulos => file\.modulosDoAppHosts;/);
  assert.match(guardado, /modulosDoApp: file\.modulosDoAppHosts,/, "a visão das janelas leva o mapa");
  // Só o main escreve o mapa: o canal das configurações não o aceita (nem as escolhas antigas da cobrinha e do Inspector).
  assert.doesNotMatch(ler("src/main/ipc/shared.ts"), /modulosDoApp|u\.cobrinha|u\.inspector/);
  assert.doesNotMatch(ler("src/shared/ipc/app.ts").split("export interface SettingsUpdate")[1].split("\n}")[0], /modulosDoApp|cobrinha|inspector/);
  const { normalizeSettings } = require("../../dist/main/app/settings-normalize.js");
  assert.deepEqual(normalizeSettings({ modulosDoAppHosts: { cobrinha: ["local"], inspector: ["local"], "acesso-web": ["local"] } }).modulosDoAppHosts, { cobrinha: ["local"], inspector: ["local"], "acesso-web": ["local"] });
});

test("a página Módulos: a cobrinha e o Acesso pela web começam em Instalar, pela prévia de Meus módulos; ligar o módulo é na ficha", () => {
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(pagina, /if \(x\.acao === "instalar"\) instalarDe\(REPO_COBRINHA\);/);
  assert.match(pagina, /else abrirFicha\(MODULO_COBRINHA, x\.acao === "ligar"\);/);
  assert.match(pagina, /if \(ad === wx && acao === "instalar"\) \{ instalarDe\(REPO_ACESSO_WEB\); return; \}/);
  assert.match(pagina, /if \(ad === wx && \(acao === "abrir" \|\| acao === "ligar-modulo"\)\) \{ abrirFicha\(MODULO_ACESSO_WEB, acao === "ligar-modulo"\); return; \}/);
  assert.match(pagina, /cartaoAcessoWeb\(e as AcessoWebEstado, acessoWebNaMaquina\(\)\)/);
  // O cartão lê o módulo na lista da máquina (o mesmo caminho do Tema pelo chat), e a cobrinha recém-instalada toma a tela sem abas.
  assert.match(pagina, /const v = cartaoCobrinha\(moduloNaMaquina\(MODULO_COBRINHA\), cb\.ligada\(\), daTelaVazia\(\)\?\.rotulo \?\? null\);/);
  assert.match(pagina, /if \(cobrinhaAntes === false && agora\) escolherTelaVazia\(null\);/);
  // Nenhum dos três ganha linha na lateral sozinho: não têm página, e o Inspector já tem a dele em Páginas. A regra é
  // uma só, com o módulo dos adicionais da tabela (modulos-lateral-core.ts › ganhaLinhaSozinho; o teste dela está em
  // modulos-lateral.test.mjs).
  assert.match(pagina, /incluirLigados\(renomearNaLateral\(antes, todos\), decididos\(\), todos\.filter\(\(m\) => ganhaLinhaSozinho\(m\.id\)\)\.map\(/);
  assert.match(ler("src/renderer/modulos/modulos-lateral-core.ts"), /export const ganhaLinhaSozinho = \(id: string\): boolean => !ehModuloDoApp\(id\) && regraDoModulo\(id\) === null;/);
  // O jogo é grátis e tem repositório: fica sempre em "Módulos gratuitos", também no app que não oferece os agentes.
  const gratis = pagina.slice(pagina.indexOf("function blocoGratuitos()"), pagina.indexOf("function cartaoDoCrm("));
  assert.match(gratis, /if \(!deps\.gratuitos && deps\.cobrinha === null\) return null;/);
  assert.match(gratis, /if \(deps\.cobrinha !== null\) grade\.append\(cartaoDaCobrinha\(deps\.cobrinha\)\);/);
  const aPartirDoIncluido = pagina.slice(pagina.indexOf("function blocoIncluido()")), incluido = aPartirDoIncluido.slice(0, aPartirDoIncluido.indexOf("\n  }\n"));
  assert.match(incluido, /"Já incluído"/);
  assert.doesNotMatch(incluido, /cobrinha|jogo\b/i, "o que tem repositório para baixar não fica em \"Já incluído\"");
});

test("a janela: a cobrinha vale na máquina em que o módulo está ligado, e não há mais quem a ligue pelas configurações", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /const cobrinhaLigada = \(\): boolean \| null => \(settings === null \? null : moduloDoAppNaMaquina\(settings\.modulosDoApp, MODULO_COBRINHA, windowHost\)\);/);
  assert.match(r, /const telaVaziaAgora = \(\): TelaVazia => telaVazia\(\{ cobrinha: cobrinhaLigada\(\), temModulos: cobrinhaPossivel\(\), modulo: moduloDaTelaVazia\(\) !== null \}\);/);
  assert.match(r, /const cobrinhaMudou = settings !== null && moduloDoAppNaMaquina\(settings\.modulosDoApp, MODULO_COBRINHA, windowHost\) !== moduloDoAppNaMaquina\(view\.modulosDoApp, MODULO_COBRINHA, windowHost\);/);
  assert.doesNotMatch(r, /setSettings\(\{ (cobrinha|inspector):/);
  assert.doesNotMatch(r, /mudarCobrinha/);
  // O guia (tutorial 22) só leva à página Módulos: instalar pede o clique da pessoa na prévia.
  const guia = ler("src/renderer/modulos/cobrinha-guia.ts");
  assert.doesNotMatch(guia, /mudarCobrinha|setSettings/); assert.match(guia, /ctx\.abrirModulos\(\)/); assert.match(guia, /ctx\.cobrinhaLigada\(\) === true/);
});
