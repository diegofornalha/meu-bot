// Adicionais que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts: a Fila de mensagens, os Anexos na conversa e a Status line): a
// tabela de quem libera, com o módulo e o repositório de cada um; a regra pura do direito e de onde o recurso roda
// (src/main/licenca/adicional-core.ts); e o cartão da página Módulos (src/renderer/recursos/adicional-core.ts). O
// código de cada adicional mora no repositório dele; o que fica aqui, e é conferido aqui, é o portão.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const { ADICIONAIS_DO_APP, regraDoAdicional, regraDoModulo } = require("../../dist/shared/adicionais.js");
const { direitoAoAdicional, moduloLigadoNasListas, adicionalRodaNoApp, adicionalRodaNaMaquina, criarLeituraDosModulos, criarImportacoes, LEITURA_VALE_MS } = require("../../dist/main/licenca/adicional-core.js");
const { acessoAddonNaLicenca } = require("../../dist/main/licenca/licenca.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const { ID_DE_RECURSO_RE } = require("../../dist/main/recursos/recursos-core.js");
const { linkDoRepo } = require("../../dist/main/modulos/modulos-fonte-core.js");
const { parseManifesto: parseModulos, estadoSh, parseEstado, ligadosNoEstado } = require("../../dist/main/modulos/modulos-core.js");
const { defaultSettings, normalizeSettings } = require("../../dist/main/app/settings-normalize.js");
const { CLIENT_CHANNELS } = require("../../dist/main/ipc/ipc-policy.js");
const { vistaDoAdicional } = await import("../../dist/renderer/recursos/adicional-core.js");
const { cartaoSugestoes } = await import("../../dist/renderer/modulos/modulos-sugestoes-core.js");
const { cartaoTema } = await import("../../dist/renderer/modulos/modulos-tema-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const HOJE = Date.parse("2026-12-19T12:00:00Z");
const licenca = (produtos, expiresAt = null, status = "active") => ({ license: { plan: "pro", status, interval: "month", expiresAt, trialEnd: null, produtos, deviceLimit: 2 }, devices: [] });
const FILA = regraDoAdicional("meu-bot-fila");
const addon = (view) => acessoAddonNaLicenca(view, FILA.addon, HOJE);

test("a tabela: cada adicional é um add-on do app e da cópia do backend, vale pela conta e traz o módulo e o repositório dele", () => {
  assert.deepEqual(ADICIONAIS_DO_APP, [
    { addon: "meu-bot-fila", recurso: "fila", modulo: "fila", repo: "https://github.com/meu-bot-modulos/meu-bot-fila", slug: "fila", teste: true },
    { addon: "meu-bot-anexos", recurso: "anexos", modulo: "anexos", repo: "https://github.com/meu-bot-modulos/meu-bot-anexos", slug: "anexos", teste: true },
    // A Status line: o Pro a inclui, e a licença da máquina também libera (scripts/tests/statusline-adicional.test.mjs).
    { addon: "meu-bot-statusline", recurso: "statusline", modulo: "statusline", repo: "https://github.com/meu-bot-modulos/meu-bot-statusline", slug: "statusline", teste: true, pro: true, maquina: true },
    // O Esforço do Claude: nem o Pro nem o teste grátis o incluem, e a licença da máquina libera (scripts/tests/esforco-adicional.test.mjs).
    { addon: "meu-bot-esforco", recurso: "esforco", modulo: "esforco", repo: "https://github.com/meu-bot-modulos/meu-bot-esforco", slug: "esforco-do-claude", teste: false, maquina: true },
  ]);
  const daConta = /export const ADDONS_DA_CONTA: readonly string\[\] = \[([^\]]*)\]/.exec(ler("conta-api/src/pagamento-core.ts"));
  assert.ok(daConta, "a lista ADDONS_DA_CONTA do Worker");
  for (const r of ADICIONAIS_DO_APP) {
    const a = ADDONS.find((x) => x.nome === r.addon);
    assert.ok(a, `${r.addon} está em ADDONS`);
    assert.equal(a.modulos, false, "o módulo dele entra pelo link (Meus módulos), não por um produto de módulos");
    assert.equal(a.semLicenca, false);
    assert.match(ler("backend-colima/licenca.js"), new RegExp(`'${r.addon}'`));
    // Vale pela licença da conta, sem o pedido "Liberar na máquina": o Worker tem de saber disso também.
    assert.ok(daConta[1].includes(`"${r.addon}"`), `${r.addon} está em ADDONS_DA_CONTA (conta-api)`);
    assert.match(r.recurso, ID_DE_RECURSO_RE);
    // O módulo: um id que o modulos.json aceita, num repositório que o "Instalar" consegue importar, com o nome do add-on.
    assert.doesNotThrow(() => parseModulos({ produto: r.addon, modulos: [{ id: r.modulo, versao: "0.1.0" }] }), `${r.modulo} é um id de módulo`);
    assert.equal(linkDoRepo(r.repo), `${r.repo}.git`, "o repositório é um link que a importação aceita (a página dele no GitHub)");
    assert.equal(r.repo, `https://github.com/meu-bot-modulos/${r.addon}`, "o repositório leva o nome do add-on, na organização dos módulos");
  }
  for (const campo of ["addon", "recurso", "modulo", "repo"]) assert.equal(new Set(ADICIONAIS_DO_APP.map((r) => r[campo])).size, ADICIONAIS_DO_APP.length, `${campo} não se repete`);
  assert.equal(ADDONS.find((x) => x.nome === "meu-bot-fila").rotulo, "Fila de mensagens");
  assert.equal(ADDONS.find((x) => x.nome === "meu-bot-anexos").rotulo, "Anexos na conversa");
  assert.equal(ADDONS.find((x) => x.nome === "meu-bot-statusline").rotulo, "Status line");
  assert.equal(ADDONS.find((x) => x.nome === "meu-bot-esforco").rotulo, "Esforço do Claude");
});

test("regraDoAdicional e regraDoModulo: só o que está na tabela; o que vem da janela pode ser qualquer coisa", () => {
  assert.equal(FILA.modulo, "fila");
  assert.equal(regraDoModulo("fila"), FILA);
  const ANEXOS = regraDoAdicional("meu-bot-anexos");
  assert.equal(ANEXOS.modulo, "anexos");
  assert.equal(regraDoModulo("anexos"), ANEXOS);
  // Add-on de verdade que não segue este padrão (traz os próprios módulos, ou ainda tem o código no app) não é da tabela.
  for (const torto of [undefined, null, 7, "", "fila", "anexos", "statusline", "esforco", "meu-bot-finance", "meu-bot-contas-claude", "meu-bot", "__proto__", "constructor", ["meu-bot-fila"], { addon: "meu-bot-fila" }]) assert.equal(regraDoAdicional(torto), null, JSON.stringify(torto));
  for (const torto of [undefined, null, 7, "", "meu-bot-fila", "meu-bot-anexos", "meu-bot-statusline", "meu-bot-esforco", "tema", "sugestoes", "__proto__", ["fila"]]) assert.equal(regraDoModulo(torto), null, JSON.stringify(torto));
});

test("o direito: o add-on em dia na conta, o super admin e o teste grátis; a escolha antiga do settings não existe mais", () => {
  const ok = addon(licenca(["meu-bot-fila"], "2027-01-19T00:00:00Z"));
  assert.equal(ok, "ok");
  assert.deepEqual(direitoAoAdicional(FILA, ok, false), { liberado: true, incluido: false });
  const sem = addon(licenca(["meu-bot-anexos"], "2027-01-19T00:00:00Z"));
  assert.equal(sem, "ausente");
  assert.deepEqual(direitoAoAdicional(FILA, sem, false), { liberado: false, incluido: false });
  assert.deepEqual(direitoAoAdicional(FILA, addon(null), false), { liberado: false, incluido: false }, "sem licença lida também não");
  const venc = addon(licenca(["meu-bot-fila"], "2026-12-01T00:00:00Z"));
  assert.equal(venc, "expirada");
  assert.deepEqual(direitoAoAdicional(FILA, venc, false), { liberado: false, incluido: false }, "licença vencida: o adicional sai, mesmo com o add-on na lista");
  // Super admin: incluído sem o add-on na licença (catálogo vazio não tira).
  assert.deepEqual(direitoAoAdicional(FILA, addon(licenca([])), true), { liberado: true, incluido: true });
  assert.deepEqual(direitoAoAdicional(FILA, "unknown", true), { liberado: true, incluido: true });
  // A chave `fila` das configurações (ligar e desligar com um clique) saiu: quem liga é o módulo, em cada máquina.
  assert.equal("fila" in defaultSettings(), false);
  assert.equal("fila" in normalizeSettings({ fila: true }), false, "a escolha antiga gravada no arquivo é esquecida");
});

test("teste grátis do Pro: libera só o adicional cuja regra diz `teste`; quem comprou no teste segue pela compra", () => {
  assert.deepEqual(direitoAoAdicional(FILA, "ausente", false, true), { liberado: true, incluido: false, peloTeste: true });
  assert.deepEqual(direitoAoAdicional(FILA, "ausente", false, false), { liberado: false, incluido: false }, "teste acabou: sai");
  assert.deepEqual(direitoAoAdicional(FILA, "ok", false, true), { liberado: true, incluido: false }, "comprou no teste: vale o adicional");
  assert.deepEqual(direitoAoAdicional(FILA, "ausente", true, true), { liberado: true, incluido: true }, "super admin como antes");
  // Adicional que o teste não inclui (nenhum ainda): o teste em vigor não o libera.
  const foraDoTeste = { teste: false };
  assert.deepEqual(direitoAoAdicional(foraDoTeste, "ausente", false, true), { liberado: false, incluido: false });
  assert.deepEqual(direitoAoAdicional(foraDoTeste, "ok", false, true), { liberado: true, incluido: false });
});

const modulo = (o = {}) => ({ id: "fila", estado: { ligado: true }, desatualizado: false, teste: null, testar: null, versao: "0.1.0", ...o });
const listaDe = (modulos, erroMaquina = null) => ({ erroMaquina, modulos });

test("o módulo na máquina: ligado só com o módulo do adicional ligado na listagem; máquina sem resposta não diz nada", () => {
  assert.equal(moduloLigadoNasListas([listaDe([modulo()])], "fila"), true);
  assert.equal(moduloLigadoNasListas([listaDe([modulo({ estado: { ligado: false } })])], "fila"), false, "instalado e desligado");
  assert.equal(moduloLigadoNasListas([listaDe([])], "fila"), false, "não está na máquina");
  assert.equal(moduloLigadoNasListas([], "fila"), false, "máquina sem lista nenhuma");
  assert.equal(moduloLigadoNasListas([listaDe([modulo({ id: "tema" }), modulo({ id: "sugestoes" })])], "fila"), false, "o módulo de outro adicional não conta");
  assert.equal(moduloLigadoNasListas([listaDe([]), listaDe([modulo()])], "fila"), true, "em qualquer das listas da máquina (o produto e os importados)");
  assert.equal(moduloLigadoNasListas([listaDe([modulo()]), listaDe([], "a máquina não respondeu")], "fila"), null, "uma lista com erro: fica o que se sabia");
});

test("o pé dos módulos numa máquina: o roteiro de verdade numa pasta de mentira; o que ela não disse não vira desligado", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "adicional-home-"));
  try {
    const ler = (ids) => { const r = spawnSync("bash", ["-c", estadoSh(ids)], { env: { ...process.env, HOME: home }, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return ligadosNoEstado(parseEstado(r.stdout), ids); };
    assert.deepEqual(ler(["tema", "fila"]), { tema: false, fila: false }, "máquina sem a pasta dos módulos: nenhum está ligado");
    const pasta = (id) => path.join(home, ".local", "share", "meu-bot", "modulos", id);
    fs.mkdirSync(pasta("fila"), { recursive: true });
    fs.writeFileSync(path.join(pasta("fila"), "VERSION"), "0.1.0\n");
    assert.deepEqual(ler(["tema", "fila"]), { tema: false, fila: false }, "instalado e desligado");
    fs.writeFileSync(path.join(pasta("fila"), "ligado"), "");
    assert.deepEqual(ler(["tema", "fila"]), { tema: false, fila: true });
    assert.deepEqual(ler(["tema"]), { tema: false }, "só o que foi pedido");
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
  // A máquina que não disse nada de um módulo (saída cortada, linha estranha) não o dá por desligado.
  assert.deepEqual(ligadosNoEstado(parseEstado("mod=fila ligado=1 versao=0.1.0 preenchidas= opcoes=\nlixo\n"), ["tema", "fila"]), { fila: true });
  assert.deepEqual(ligadosNoEstado(parseEstado(""), ["tema", "fila"]), {});
  assert.deepEqual(ligadosNoEstado({}, ["constructor", "__proto__", "toString"]), {});
});

test("a leitura na abertura da janela: uma por máquina de cada vez, vale por um tempo, e quem não respondeu é lida de novo", async () => {
  let agora = 1_000_000;
  const pedidos = [], erros = [], entregues = [];
  let responder = [];
  const ler = criarLeituraDosModulos({
    ler: (maquina, ids) => { pedidos.push(`${maquina}:${ids.join("+")}`); return new Promise((resolve, reject) => { responder.push({ resolve, reject }); }); },
    agora: () => agora,
    erro: (maquina, e) => { erros.push(`${maquina}: ${e.message}`); },
    importacoes: criarImportacoes(),
  });
  const entregar = (maquina) => (id, ligado) => { entregues.push(`${maquina} ${id}=${ligado}`); };
  const assentar = () => new Promise((r) => { setImmediate(r); });
  const IDS = ["tema", "fila"];

  // A janela pergunta três vezes ao abrir (o tema e cada adicional): uma leitura só.
  ler("local", IDS, entregar("local")); ler("local", IDS, entregar("local")); ler("local", IDS, entregar("local"));
  assert.deepEqual(pedidos, ["local:tema+fila"]);
  // Outra máquina não espera a primeira.
  ler("vps", IDS, entregar("vps"));
  assert.deepEqual(pedidos, ["local:tema+fila", "vps:tema+fila"]);
  assert.deepEqual(entregues, [], "nada é entregue antes de a máquina responder");

  responder[0].resolve({ tema: false, fila: true });
  await assentar();
  assert.deepEqual(entregues, ["local tema=false", "local fila=true"]);

  // Leu há pouco: as perguntas seguintes (a conta mudou, o cartão repintou) não leem de novo.
  agora += LEITURA_VALE_MS - 1;
  ler("local", IDS, entregar("local"));
  assert.equal(pedidos.length, 2);
  // Passado o prazo, a próxima pergunta lê: o módulo pode ter sido instalado ou removido por outro computador.
  agora += 1;
  ler("local", IDS, entregar("local"));
  assert.deepEqual(pedidos.slice(2), ["local:tema+fila"]);
  responder[2].resolve({ tema: false, fila: false });
  await assentar();
  assert.deepEqual(entregues.slice(2), ["local tema=false", "local fila=false"]);

  // A máquina que não respondeu: nada é entregue (fica o que o app sabia) e a pergunta seguinte lê de novo, sem esperar.
  responder[1].resolve(null);
  await assentar();
  assert.equal(entregues.filter((e) => e.startsWith("vps")).length, 0);
  ler("vps", IDS, entregar("vps"));
  assert.deepEqual(pedidos.slice(3), ["vps:tema+fila"]);
  // A leitura que lança vale como sem resposta, e o erro vai para o registro.
  responder[3].reject(new Error("ssh caiu"));
  await assentar();
  assert.deepEqual(erros, ["vps: ssh caiu"]);
  ler("vps", IDS, entregar("vps"));
  assert.equal(pedidos.length, 5);
  // Quem recebe e lança num módulo não tira o seguinte nem deixa uma promessa rejeitada para trás.
  responder[4].resolve({ tema: true, fila: true });
  ler("vps", IDS, (id) => { throw new Error("não devia ser chamado: a leitura em curso é a da pergunta anterior"); });
  await assentar();
  assert.deepEqual(entregues.slice(4), ["vps tema=true", "vps fila=true"]);
  agora += LEITURA_VALE_MS;
  ler("vps", IDS, (id, ligado) => { if (id === "tema") throw new Error("não gravei"); entregues.push(`vps ${id}=${ligado}`); });
  responder[5].resolve({ tema: true, fila: false });
  await assentar();
  assert.deepEqual(erros.slice(1), ["vps: não gravei"]);
  assert.deepEqual(entregues.slice(6), ["vps fila=false"]);
});

test("a leitura que cruza com uma importação de módulo não vale: o meio da troca de repositório não desliga nada", async () => {
  // Importar no lugar de outro repositório desliga o módulo antigo antes de instalar o novo. Lida nesse intervalo, a
  // máquina diz "desligado" de um módulo que a pessoa não tirou, e o aviso desligaria o que depende dele.
  const importacoes = criarImportacoes();
  const pedidos = [], entregues = []; let responder = [];
  const ler = criarLeituraDosModulos({
    ler: (maquina) => { pedidos.push(maquina); return new Promise((resolve) => { responder.push(resolve); }); },
    agora: () => 1_000_000, erro: (maquina, e) => { throw e; }, importacoes,
  });
  const entregar = (id, ligado) => { entregues.push(`${id}=${ligado}`); };
  const assentar = () => new Promise((r) => { setImmediate(r); });
  const IDS = ["acesso-web"];

  // Com uma importação em curso na máquina, a leitura nem começa; em outra máquina, sim.
  const fim = importacoes.comecar("vps");
  assert.equal(importacoes.emCurso("vps"), true); assert.equal(importacoes.emCurso("local"), false);
  ler("vps", IDS, entregar); ler("local", IDS, entregar);
  assert.deepEqual(pedidos, ["local"]);
  responder[0]({ "acesso-web": true }); await assentar();
  assert.deepEqual(entregues, ["acesso-web=true"]);
  // Acabou (dizer o fim duas vezes não conta duas): a pergunta seguinte lê, sem esperar prazo nenhum.
  fim(); fim();
  assert.equal(importacoes.emCurso("vps"), false);
  ler("vps", IDS, entregar);
  assert.deepEqual(pedidos, ["local", "vps"]);

  // A importação que começa com a leitura no ar: o que a máquina disse pode ser o meio da troca, e é descartado, mesmo
  // que a importação já tenha acabado quando a resposta chega. A máquina é lida de novo na pergunta seguinte.
  const fim2 = importacoes.comecar("vps"); fim2();
  responder[1]({ "acesso-web": false }); await assentar();
  assert.deepEqual(entregues, ["acesso-web=true"], "o desligado do meio da troca não chega a ninguém");
  ler("vps", IDS, entregar);
  assert.deepEqual(pedidos, ["local", "vps", "vps"]);
  responder[2]({ "acesso-web": true }); await assentar();
  assert.deepEqual(entregues, ["acesso-web=true", "acesso-web=true"]);

  // Duas importações na mesma máquina (duas janelas): só o fim da última libera a leitura.
  const a = importacoes.comecar("mini"), b = importacoes.comecar("mini");
  a(); assert.equal(importacoes.emCurso("mini"), true);
  b(); assert.equal(importacoes.emCurso("mini"), false);
  assert.equal(importacoes.comecadas("mini"), 2); assert.equal(importacoes.comecadas("nunca"), 0);
});

test("onde o recurso roda: no processo, com o direito e alguma máquina; na janela, só na máquina com o módulo", () => {
  const com = { liberado: true }, sem = { liberado: false };
  // O direito é perguntado máquina por máquina: o da conta vale em todas; o da licença de uma máquina, só nela.
  assert.equal(adicionalRodaNoApp(() => com, ["local"]), true);
  assert.equal(adicionalRodaNoApp(() => com, []), false, "com o direito e sem módulo em máquina nenhuma, nada roda");
  assert.equal(adicionalRodaNoApp(() => sem, ["local", "colima"]), false, "o módulo na máquina não dá o direito");
  assert.equal(adicionalRodaNoApp((m) => (m === "colima" ? com : sem), ["local", "colima"]), true);
  assert.equal(adicionalRodaNoApp((m) => (m === "colima" ? com : sem), ["local"]), false, "o direito de uma máquina não vale na outra");
  assert.equal(adicionalRodaNaMaquina(com, ["local"], "local"), true);
  assert.equal(adicionalRodaNaMaquina(com, ["local"], "colima"), false, "a janela de outra máquina fica sem o recurso");
  assert.equal(adicionalRodaNaMaquina(sem, ["local"], "local"), false);
  assert.equal(adicionalRodaNaMaquina(com, [], "local"), false);
});

test("as máquinas de cada adicional nas configurações: só os módulos da tabela, máquinas válidas e sem repetir", () => {
  assert.deepEqual(defaultSettings().adicionaisHosts, {});
  assert.deepEqual(normalizeSettings({ adicionaisHosts: { fila: ["local", "x y", 7, "colima", "local"], tema: ["local"], "meu-bot-fila": ["local"] } }).adicionaisHosts, { fila: ["local", "colima"] });
  assert.deepEqual(normalizeSettings({ adicionaisHosts: { fila: [] } }).adicionaisHosts, {}, "adicional sem máquina nenhuma não guarda chave");
  for (const torto of [null, "local", ["local"], 7, { fila: "local" }, { fila: { local: true } }]) assert.deepEqual(normalizeSettings({ adicionaisHosts: torto }).adicionaisHosts, {}, JSON.stringify(torto));
});

const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, logado: true, aVenda: { rotulo: "Fila de mensagens", centavos: 9700, slug: "fila" }, ...o });
const comDireito = (o = {}) => estado({ liberado: true, aVenda: null, ...o });
// As frases que o `recurso.json` do repositório da Fila de mensagens traz (meu-bot-modulos/meu-bot-fila).
const DA_FILA = {
  genero: "a",
  falta: "Instale nesta máquina: o módulo já sai ligado, e o que você mandar durante a resposta entra na fila acima da caixa.",
  ligado: "Nesta máquina, o que você manda enquanto o agente responde entra na fila acima da caixa.",
  desligado: "Ligue o módulo para escrever a próxima mensagem sem esperar a resposta acabar.",
  venda: "Sem o adicional, a caixa de escrever espera o agente terminar. Com ele, você escreve as próximas mensagens durante a resposta e elas seguem sozinhas, uma de cada vez.",
};
const vista = (e, naMaquina = "fora", a = DA_FILA) => vistaDoAdicional(e, naMaquina, a, FILA);
const caminho = vista(estado()).caminho;

test("o cartão, com o direito: Ligado, Desligado (com Instalar ou Ligar) e o que a máquina ainda não disse", () => {
  assert.match(caminho, /fila/);
  // Cada vista inteira, palavra por palavra.
  assert.deepEqual(vista(comDireito(), "fora"), {
    selo: { texto: "Desligado", classe: "" },
    linha: "Assinada na sua conta. Instale nesta máquina: o módulo já sai ligado, e o que você mandar durante a resposta entra na fila acima da caixa.",
    acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }],
    caminho,
  });
  assert.deepEqual(vista(comDireito(), modulo()), {
    selo: { texto: "Ligado", classe: "pill-on" },
    linha: "Assinada na sua conta. Nesta máquina, o que você manda enquanto o agente responde entra na fila acima da caixa.",
    acoes: [{ acao: "desligar-modulo", rotulo: "Desligar", principal: false }, { acao: "abrir", rotulo: "Abrir o módulo", principal: false }],
    caminho,
  });
  assert.deepEqual(vista(comDireito(), modulo({ estado: { ligado: false } })), {
    selo: { texto: "Desligado", classe: "" },
    linha: "Assinada na sua conta. Ligue o módulo para escrever a próxima mensagem sem esperar a resposta acabar.",
    acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }, { acao: "abrir", rotulo: "Abrir o módulo", principal: false }],
    caminho,
  });
  // O selo do módulo ligado é o da ficha dele: versão nova no repositório aparece aqui também.
  assert.deepEqual(vista(comDireito(), modulo({ desatualizado: true, versao: "0.2.0" })).selo, { texto: "Atualização disponível (0.2.0)", classe: "pill-off" });
  // Sem a lista da máquina: o que o app sabia dela vale; o que ele não sabe, diz que não sabe, e não oferece instalar.
  assert.deepEqual(vista(comDireito(), "lendo"), { selo: { texto: "Adicional", classe: "" }, linha: "Assinada na sua conta. Vendo se o módulo já está nesta máquina…", acoes: [], caminho });
  assert.deepEqual(vista(comDireito(), "sem-resposta"), { selo: { texto: "Adicional", classe: "" }, linha: "Assinada na sua conta. Não consegui ver se o módulo está nesta máquina.", acoes: [], caminho });
  for (const semLista of ["lendo", "sem-resposta"]) {
    assert.deepEqual(vista(comDireito({ ligado: true }), semLista), { selo: { texto: "Ligado", classe: "pill-on" }, linha: "Assinada na sua conta. Nesta máquina, o que você manda enquanto o agente responde entra na fila acima da caixa.", acoes: [], caminho });
  }
  // A origem: super admin e teste grátis.
  assert.match(vista(comDireito({ incluido: true }), "fora").linha, /^Incluída na sua conta de super admin\. Instale nesta máquina: /);
  assert.match(vista(comDireito({ peloTeste: true }), modulo()).linha, /^Incluída no seu teste grátis\. Nesta máquina, /);
});

test("o cartão, sem o direito: a oferta, o login e, fora de venda, cartão nenhum (o módulo na máquina não dá o direito)", () => {
  assert.deepEqual(vista(estado()), {
    selo: { texto: "R$ 97/mês", classe: "" },
    linha: "Sem o adicional, a caixa de escrever espera o agente terminar. Com ele, você escreve as próximas mensagens durante a resposta e elas seguem sozinhas, uma de cada vez. São R$ 97 por mês, à parte do plano (o Pro não inclui). O pagamento abre no navegador; assinou, é só instalar aqui.",
    acoes: [{ acao: "assinar", rotulo: "Assinar · R$ 97/mês", principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }],
    caminho,
  });
  assert.deepEqual(vista(estado({ logado: false })), { selo: { texto: "R$ 97/mês", classe: "" }, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho });
  // Com o módulo ligado na máquina e sem o adicional, o cartão continua sendo a oferta.
  assert.equal(vista(estado({ ligado: true }), modulo()).acoes[0].acao, "assinar");
  for (const naMaquina of ["fora", "lendo", "sem-resposta", modulo(), modulo({ estado: { ligado: false } })]) assert.equal(vista(estado({ aVenda: null, ligado: true }), naMaquina), null);
});

test("o cartão concorda com o nome do adicional: Incluído e Assinado quando o `recurso.json` diz \"o\"", () => {
  const masculino = { genero: "o", falta: "Instale para usar.", ligado: "Está valendo.", desligado: "Ligue para usar.", venda: "Vale a pena." };
  assert.equal(vista(comDireito(), modulo(), masculino).linha, "Assinado na sua conta. Está valendo.");
  assert.equal(vista(comDireito({ incluido: true }), "fora", masculino).linha, "Incluído na sua conta de super admin. Instale para usar.");
  assert.equal(vista(comDireito({ peloTeste: true }), modulo({ estado: { ligado: false } }), masculino).linha, "Incluído no seu teste grátis. Ligue para usar.");
});

test("o padrão é o do Tema e das Sugestões: em cada estado, o mesmo selo e os mesmos botões que o cartão deles", () => {
  // O cartão das Sugestões (modulos-sugestoes-core.ts) é o mesmo desenho, escrito à mão para um adicional só.
  const daSugestao = (e, naMaquina) => cartaoSugestoes({ ...e, pelaMaquina: false }, naMaquina);
  const estados = [
    [comDireito(), "fora"], [comDireito(), "lendo"], [comDireito(), "sem-resposta"],
    [comDireito(), modulo()], [comDireito(), modulo({ estado: { ligado: false } })], [comDireito(), modulo({ desatualizado: true, versao: "0.2.0" })],
    [estado(), "fora"], [estado({ logado: false }), "fora"], [estado({ aVenda: null }), "fora"], [estado({ aVenda: null }), modulo()],
  ];
  for (const [e, naMaquina] of estados) {
    const meu = vista(e, naMaquina), dela = daSugestao(e, naMaquina);
    assert.equal(meu === null, dela === null, "os dois somem juntos");
    if (meu === null) continue;
    assert.deepEqual(meu.selo, dela.selo);
    assert.deepEqual(meu.acoes, dela.acoes);
  }
  // Sem a lista da máquina e com o módulo ligado na última leitura, vale o que o app sabia, como no cartão do Tema.
  const tema = cartaoTema({ ...comDireito({ ligado: true }), pelaMaquina: false, tema: null, escolhido: false, suspenso: false, desfazer: null, escuro: false }, "lendo");
  assert.deepEqual(vista(comDireito({ ligado: true }), "lendo").selo, tema.selo);
  // E as frases fixas do core são as deles: a de quem ainda não instalou e a do preço.
  assert.match(DA_FILA.falta, /^Instale nesta máquina: o módulo já sai ligado, e /);
  assert.match(daSugestao(comDireito(), "fora").linha, /Instale nesta máquina: o módulo já sai ligado, e /);
  const fimDaOferta = / São R\$ 97 por mês, à parte do plano \(o Pro não inclui\)\. O pagamento abre no navegador; assinou, é só instalar aqui\.$/;
  assert.match(vista(estado()).linha, fimDaOferta);
  assert.match(daSugestao(estado(), "fora").linha, fimDaOferta);
});

test("a janela: sem recurso que fique com a mensagem, a caixa trava durante a resposta; o cartão vem do recurso e segue o módulo", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /const fica = ganchos\.quemFica\(\);\n\s*inputEl\.disabled = tab === null \|\| \(busy && fica === null\);/);
  assert.match(r, /adicionaisDeRecurso: !caps\.chat \? null : \{\n\s*lista: adicionaisDeRecurso, estado: estadoDoAdicional, assinar: assinarAdicional, conferir: conferirAdicional,\n/);
  // Com anexos nada sai da caixa: a fila só leva texto.
  assert.match(ler("src/renderer/conversa/envio.ts"), /const fica = anexos\.length > 0 \? null : ganchos\.quemFica\(\);\n\s*if \(fica === null \|\| !fica\.ficar\(tab\.id, text\)\) return;/);
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(pagina, /const ax = lugarDe\("meu-bot-anexos"\), fx = lugarDe\("meu-bot-fila"\), ex = lugarDe\("meu-bot-esforco"\), sx = lugarDe\("meu-bot-statusline"\);\n\s*const lista = \[ax, fx, /, "o cartão da Fila continua logo depois do dos Anexos, os dois vindos da tabela");
  // O cartão soma o direito e o módulo na máquina, e os botões dele vão pelo módulo: a prévia de Meus módulos e a ficha.
  assert.match(pagina, /vistaDoAdicional\(e, moduloNaMaquina\(regra\.modulo\), a, regra\) !== null;/);
  assert.match(pagina, /ad\.modulo = \{ id: regra\.modulo, repo: regra\.repo \};/);
  assert.match(pagina, /if \(ad\.modulo !== null && acao === "instalar"\) \{ instalarDe\(ad\.modulo\.repo\); return; \}/);
  assert.match(pagina, /if \(ad\.modulo !== null && \(acao === "abrir" \|\| acao === "ligar"\)\) \{ abrirFicha\(ad\.modulo\.id, acao === "ligar"\); return; \}/);
  for (const canal of ["adicional:estado", "adicional:conferir", "adicional:assinar"]) assert.ok(CLIENT_CHANNELS.includes(canal), canal);
  for (const antigo of ["fila:estado", "fila:conferir", "fila:assinar"]) assert.equal(CLIENT_CHANNELS.includes(antigo), false, antigo);
  // O código da Fila não mora mais aqui: nem a regra, nem o desenho, nem o estilo.
  for (const arquivo of ["src/shared/fila.ts", "src/main/conversa/fila.ts", "src/main/conversa/fila-core.ts", "src/renderer/conversa/fila.ts", "src/renderer/lib/fila-core.ts"]) assert.equal(fs.existsSync(path.join(raiz, arquivo)), false, arquivo);
  assert.doesNotMatch(ler("src/renderer/style.css"), /\.fila[-\s{[]/);
  assert.match(ler("src/renderer/index.html"), /<div id="acima-da-caixa" class="acima-da-caixa"><\/div>/);
});

test("o main: a máquina é sempre a da janela, e toda leitura ou mudança de módulo reaplica os recursos", () => {
  const c = ler("src/main/ipc/client.ts");
  assert.match(c, /handleClient\("recursos:lista", \(event\) => recursosInfo\(ctxOf\(event\)\.host\)\);/);
  assert.match(c, /handleClient\("adicional:estado", async \(event, payload: unknown\) => \{ const h = ctxOf\(event\)\.host; lerModulosDaJanela\(h\); return estadoDoAdicional\(addonDe\(payload\), h, \(payload as \{ fresco\?: unknown \} \| null\)\?\.fresco === true\); \}\);/);
  assert.match(c, /handleClient\("adicional:conferir", async \(event, payload: unknown\) => conferirAdicional\(addonDe\(payload\), ctxOf\(event\)\.host\)\);/);
  // A listagem (a página Módulos, a atualização das fontes) e o ligar, desligar e remover de um módulo.
  assert.match(c, /if \(anotarModulosDosAdicionais\(host, listas\)\) reaplicarRecursos\(\);/);
  assert.match(c, /if \(moduloDoAdicionalMudou\(host, id, ligado\)\) reaplicarRecursos\(\);/);
  assert.equal(c.split("mudouModulo(h.host, id, ").length - 1, 3, "ligar, desligar e remover avisam");
  assert.doesNotMatch(c.replace(/const mudouModulo = [^\n]*\n/, ""), /\bmoduloMudou\(h\.host/, "ninguém avisa só o tema");
  // A janela que abre direto na conversa: a pergunta pelo tema ou por um adicional lê na máquina dela os módulos que se
  // instalam (o do Tema, os dos adicionais e os módulos do app: a cobrinha, o Inspector e o Acesso pela web), e o que
  // ela disser passa pelo mesmo aviso do ligar e do desligar, que conta aos três.
  assert.match(c, /const MODULOS_QUE_SE_INSTALAM: readonly string\[\] = \[MODULO_TEMA, \.\.\.ADICIONAIS_DO_APP\.map\(\(r\) => r\.modulo\), \.\.\.MODULOS_DO_APP\.map\(\(m\) => m\.modulo\)\];/);
  assert.match(c, /const lerModulosDaJanela = \(host: string\): void => \{ lerModulosNaAbertura\(host, MODULOS_QUE_SE_INSTALAM, \(id, ligado\) => \{ mudouModulo\(host, id, ligado\); \}\); \};/);
  assert.match(c, /const mudouModulo = \(host: string, id: string, ligado: boolean\): void => \{ moduloMudou\(host, id, ligado\); moduloDoAppMudou\(host, id, ligado\); if \(moduloDoAdicionalMudou\(host, id, ligado\)\) reaplicarRecursos\(\); \};/);
  assert.match(c, /handleClient\("tema:estado", \(event, p: unknown\) => \{ const h = ctxOf\(event\)\.host; lerModulosDaJanela\(h\); return estadoDoTema\(h, /);
  const a = ler("src/main/licenca/adicional.ts");
  assert.match(a, /export const lerModulosNaAbertura = criarLeituraDosModulos\(\{\n  importacoes: importacoesDeModulo,/);
  // Quem importa avisa o começo e o fim, também quando a importação falha.
  assert.match(c, /const fim = importacoesDeModulo\.comecar\(h\.host\);\n    try \{ return await moduloInstalar\(h\.host, o\.commit, o\.substituir, [^\n]*\); \} finally \{ fim\(\); \}/);
  assert.match(a, /const lido = await modulosLigados\(host, ids\);/);
  // A leitura é um comando só na máquina: o pé dos módulos pedidos, sem a lista inteira (licença e fontes dos produtos).
  const m = ler("src/main/modulos/modulos.ts");
  assert.match(m, /export async function modulosLigados\(host: string, ids: readonly string\[\]\): Promise<Record<string, boolean> \| null> \{\n  const r = await runSsh\(host, `\$\{estadoSh\(ids\)\}\\n`, 15_000\);\n  return r\.code === 0 \? ligadosNoEstado\(parseEstado\(r\.stdout\), ids\) : null;\n\}/);
  // No carregador: cada janela recebe a lista da máquina dela, e o canal de um adicional não atende a máquina sem o módulo.
  const rec = ler("src/main/recursos/recursos.ts");
  assert.match(rec, /win\.webContents\.send\("recursos:mudou", recursosInfo\(maquina\)\);/);
  assert.match(rec, /if \(p\.estado === undefined \|\| !valeNaMaquina\(p, maquina\)\) return \{ kind: "desligado" \};/);
  assert.doesNotMatch(rec, /broadcast\(/, "a mesma lista para todas as janelas não serve mais");
});
