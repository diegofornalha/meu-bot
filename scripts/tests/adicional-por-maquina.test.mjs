// Adicional que vale por máquina (a regra `maquina`, src/shared/adicionais.ts), por comportamento e de ponta a ponta:
// o processo principal (src/main/licenca/adicional.ts, carregado com dependências de mentira, a técnica de
// modulos-do-app.test.mjs) e a janela (src/renderer/recursos/adicionais.ts, com um window.meuBot de mentira). As
// regras puras têm os testes delas em statusline-adicional.test.mjs; aqui é o caminho que elas não cobrem: a licença
// da máquina lida vira direito só na janela dela, o carregador fica sabendo, o portão faz a mesma conta, a janela
// segue o que a lista dos recursos diz, e a licença que vence pelo relógio com o app aberto deixa de valer sem ninguém
// ler a máquina de novo. E a pergunta de cada turno (o Esforço do Claude): da licença da máquina ao nível que vai na
// mensagem, com o src/main/conversa/esforco-adicional.ts em cima do mesmo adicional.js de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module, { createRequire } from "node:module";

const require = createRequire(import.meta.url), raiz = path.join(import.meta.dirname, "../.."), M = path.join(raiz, "dist/main");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");
const { regraDoAdicional } = require("../../dist/shared/adicionais.js");
const { criarDireitosPelaMaquina } = require("../../dist/main/licenca/adicional-core.js");
const ADDON = "meu-bot-statusline", SL = regraDoAdicional(ADDON);

const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], pagamento: null, updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
const PRO = { plan: "pro", status: "active" };
const contaCom = (over) => ({ id: "u1", licenca: { ...lic(over).license } });
const T0 = Date.parse("2026-12-30T12:00:00Z");

/**
 * O adicional.js com o relógio e as dependências de mentira: a conta, a licença que cada máquina diz (`licencas`: a
 * vista; null ou ausente = não respondeu), os módulos anotados (`hosts`), as máquinas lidas (`leituras`), quantas
 * vezes o carregador foi avisado (`avisos`) e se o pacote do app leva o recurso (`noPacote`; `carregador: false` =
 * o carregador ainda não disse nada). `st.agora` é o relógio: o teste o adianta.
 */
function montar(t, { conta = null, licencas = {}, carregador = true } = {}) {
  const st = { conta, licencas, hosts: {}, leituras: [], avisos: 0, agora: T0, noPacote: true };
  const falsos = {
    "../app/settings": {
      hostsDoAdicional: (m) => st.hosts[m] ?? [],
      isValidHost: (h) => /^[A-Za-z0-9@._-]+$/.test(h),
      setAdicionalHost: (m, h, ligado) => { const a = st.hosts[m] ?? []; if (a.includes(h) === ligado) return false; st.hosts[m] = ligado ? [...a, h] : a.filter((x) => x !== h); return true; },
    },
    "../app/variant": { caps: () => ({ planoExigido: "free", produto: "meu-bot" }) },
    "../conta/conta": { atualizarConta: async () => ({}), contaView: () => ({ conta: st.conta }) },
    "../maquina/localBackend": { LOCAL_HOST: "local" },
    "../maquina/tunnel": { log: () => undefined },
    "../modulos/modulos": { modulosLigados: async () => null },
    "../modulos/modulos-assinar": { assinarProduto: async () => ({ ok: true }), ofertaDoProduto: async () => ({ aVenda: null }) },
    "./licenca-maquina": {
      // Uma função no lugar da vista é a máquina que demora: o teste solta a resposta quando quer.
      lerLicenca: async (h) => { st.leituras.push(h); const v = st.licencas[h]; if (v === undefined || v === null) throw new Error("a máquina não respondeu"); return typeof v === "function" ? v() : v; },
      licencaDaConta: () => (st.conta === null ? null : { license: st.conta.licenca, devices: [] }),
    },
  };
  const alvo = path.join(M, "licenca/adicional.js"), carregar = Module._load, relogio = Date.now;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo];
  let a;
  try { a = require(alvo); } finally { Module._load = carregar; }
  Date.now = () => st.agora;
  t.after(() => { Date.now = relogio; delete require.cache[alvo]; });
  a.aoMudarDireitoDaMaquina(() => { st.avisos++; });
  if (carregador) a.aoPerguntarPeloRecurso(() => st.noPacote);
  return { a, st };
}

test("criarDireitosPelaMaquina: guarda a licença e avalia na hora; a que venceu sai e é dita uma vez", () => {
  let agora = 100;
  // A "licença" deste teste é a hora em que ela vence; "não sei" é a máquina que não diz do produto.
  const d = criarDireitosPelaMaquina((_chave, vence, t) => (vence === "não sei" ? null : t < vence), () => agora);
  assert.equal(d.vazio(), true);
  assert.deepEqual(d.mudancas(), []);
  d.anotar("a", 200); d.anotar("b", 50); d.anotar("c", "não sei");
  assert.equal(d.tem("a"), true); assert.equal(d.tem("b"), false); assert.equal(d.tem("c"), false);
  assert.deepEqual(d.chaves(), ["a"]);
  assert.deepEqual(d.mudancas(), [{ chave: "a", tem: true }]);
  assert.deepEqual(d.mudancas(), [], "cada virada é dita uma vez");
  d.anotar("a", "não sei");
  assert.equal(d.tem("a"), true, "não deu para saber: fica o que se sabia");
  agora = 250;
  assert.equal(d.tem("a"), false, "venceu pelo relógio, sem ninguém anotar nada");
  assert.deepEqual(d.chaves(), []);
  assert.deepEqual(d.mudancas(), [{ chave: "a", tem: false }]);
  assert.equal(d.vazio(), true, "a que venceu sai da lista");
  agora = 100;
  assert.equal(d.tem("a"), false, "e só volta a valer lida de novo");
  d.anotar("a", 200); d.anotar("a", 50);
  assert.deepEqual(d.mudancas(), [], "deu e deixou de dar entre duas perguntas: nada a dizer");
});

test("a licença da máquina dá o direito só na janela dela, e o carregador fica sabendo uma vez", async (t) => {
  const { a, st } = montar(t, { conta: contaCom({}), licencas: { M1: lic(PRO), M2: lic({}) } });
  const e1 = await a.estadoDoAdicional(ADDON, "M1"), e2 = await a.estadoDoAdicional(ADDON, "M2");
  assert.equal(e1.liberado, true); assert.equal(e1.pelaMaquina, true); assert.equal(e1.incluido, false);
  assert.equal(e2.liberado, false);
  assert.deepEqual(st.leituras, ["M1", "M2"]);
  assert.equal(st.avisos, 1, "só a leitura que mudou o direito de alguém avisa o carregador");
  assert.deepEqual(a.maquinasComLicenca(SL), ["M1"]);
  assert.deepEqual(a.direitoNaMaquina(SL, "M1"), { liberado: true, incluido: false, pelaMaquina: true });
  assert.equal(a.direitoNaMaquina(SL, "M2").liberado, false);
  // A leitura de há pouco vale: perguntar de novo não lê a máquina de novo nem avisa ninguém.
  await a.estadoDoAdicional(ADDON, "M1");
  assert.deepEqual(st.leituras, ["M1", "M2"]);
  assert.equal(st.avisos, 1);
});

test("o adicional vale na máquina que tem o direito e o módulo ligado, e só nela", async (t) => {
  const { a } = montar(t, { conta: contaCom({}), licencas: { M1: lic(PRO), M2: lic({}) } });
  await a.estadoDoAdicional(ADDON, "M1"); await a.estadoDoAdicional(ADDON, "M2");
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), false, "o direito sem o módulo não liga nada");
  a.moduloDoAdicionalMudou("M2", "statusline", true);
  assert.equal(a.adicionalValeNaMaquina(SL, "M2"), false, "o módulo sem o direito não liga nada");
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), false, "o módulo ligado em outra máquina não vale nesta");
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).ligado, false, "o cartão diz o módulo da máquina dele");
  assert.equal((await a.estadoDoAdicional(ADDON, "M2")).ligado, true);
  a.moduloDoAdicionalMudou("M1", "statusline", true);
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), true);
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).ligado, true);
  a.moduloDoAdicionalMudou("M1", "statusline", false);
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), false);
});

test("com o direito pela conta, vale onde o módulo está ligado, e a licença da máquina nem é lida", async (t) => {
  const { a, st } = montar(t, { conta: contaCom(PRO), licencas: { M1: lic({}) } });
  a.moduloDoAdicionalMudou("M1", "statusline", true);
  const e = await a.estadoDoAdicional(ADDON, "M1");
  assert.equal(e.liberado, true); assert.equal(e.peloPro, true); assert.equal(e.pelaMaquina, undefined);
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), true);
  assert.equal(a.adicionalValeNaMaquina(SL, "M2"), false);
  assert.deepEqual(st.leituras, []);
});

test("em Este Mac a licença é a da conta: a máquina nem é lida", async (t) => {
  const { a, st } = montar(t, { conta: contaCom({}), licencas: { local: lic(PRO) } });
  assert.equal((await a.estadoDoAdicional(ADDON, "local")).liberado, false);
  assert.deepEqual(st.leituras, []);
});

test("o portão: primeiro o direito, depois o módulo, com as frases de quem chama", async (t) => {
  const { a } = montar(t, { conta: contaCom({}), licencas: { M1: lic(PRO), M2: lic({}) } });
  const portao = (h, addon = ADDON) => a.assertAdicional(addon, h, "SEM DIREITO", "SEM MÓDULO");
  await assert.rejects(portao("M1"), /^Error: SEM MÓDULO$/, "o direito vem da licença dela, lida na hora; falta o módulo");
  a.moduloDoAdicionalMudou("M1", "statusline", true);
  await portao("M1");
  a.moduloDoAdicionalMudou("M2", "statusline", true);
  await assert.rejects(portao("M2"), /^Error: SEM DIREITO$/);
  await assert.rejects(portao("local"), /^Error: SEM DIREITO$/, "em Este Mac vale a conta");
  await assert.rejects(portao("M1", "meu-bot-que-nao-existe"), /^Error: SEM DIREITO$/);
});

test("o app que não leva o recurso do adicional não faz nada por ele, mesmo com o direito e o módulo", async (t) => {
  const { a, st } = montar(t, { conta: contaCom(PRO) });
  const portao = () => a.assertAdicional(ADDON, "M1", "SEM DIREITO", "SEM MÓDULO");
  a.moduloDoAdicionalMudou("M1", "statusline", true);
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), true);
  await portao();
  // O pacote deste app não traz o recurso: a janela não tem o cartão nem a linha, e o portão responde igual.
  st.noPacote = false;
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), false);
  await assert.rejects(portao(), /^Error: este app não tem esse adicional$/);
  // Antes de o carregador dizer o que o pacote leva, o app não leva nenhum.
  const cedo = montar(t, { conta: contaCom(PRO), carregador: false });
  cedo.a.moduloDoAdicionalMudou("M1", "statusline", true);
  assert.equal(cedo.a.adicionalValeNaMaquina(SL, "M1"), false);
  await assert.rejects(cedo.a.assertAdicional(ADDON, "M1", "SEM DIREITO", "SEM MÓDULO"), /^Error: este app não tem esse adicional$/);
});

test("a licença da máquina que vence pelo relógio deixa de valer na hora, sem ninguém ler a máquina de novo", async (t) => {
  const { a, st } = montar(t, { licencas: { M1: lic({ ...PRO, expiresAt: new Date(T0 + 60_000).toISOString() }) } });
  a.moduloDoAdicionalMudou("M1", "statusline", true);
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).liberado, true);
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), true);
  assert.equal(st.avisos, 1);
  // Venceu há um minuto. A leitura de há pouco ainda vale (5 min): nada relê a máquina, e a licença lida diz o mesmo.
  st.agora = T0 + 2 * 60_000;
  assert.equal(a.direitoNaMaquina(SL, "M1").liberado, false);
  assert.equal(a.adicionalValeNaMaquina(SL, "M1"), false);
  assert.deepEqual(a.maquinasComLicenca(SL), []);
  await assert.rejects(a.assertAdicional(ADDON, "M1", "SEM DIREITO", "SEM MÓDULO"), /^Error: SEM DIREITO$/);
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).liberado, false);
  assert.deepEqual(st.leituras, ["M1"], "ninguém leu a máquina de novo");
  // O carregador, que avisa as janelas, fica sabendo pela conferência de tempos em tempos, uma vez.
  assert.equal(st.avisos, 1);
  a.conferirDireitosDasMaquinas();
  assert.equal(st.avisos, 2);
  a.conferirDireitosDasMaquinas();
  assert.equal(st.avisos, 2, "sem nada novo, não avisa de novo");
  // Renovada, ela volta a valer quando a máquina é lida de novo.
  st.licencas.M1 = lic(PRO); st.agora = T0 + 10 * 60_000;
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).liberado, true);
  assert.equal(st.avisos, 3);
  assert.deepEqual(st.leituras, ["M1", "M1"]);
});

test("a conferência do vencimento roda sozinha, de minuto em minuto, e para quando não há licença para vigiar", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  // Quantas vezes o relógio da conferência foi parado (o clearInterval de mentira, contado).
  const parar = globalThis.clearInterval;
  let paradas = 0;
  globalThis.clearInterval = (x) => { paradas++; return parar(x); };
  t.after(() => { globalThis.clearInterval = parar; });
  const { a, st } = montar(t, { licencas: { M1: lic({ ...PRO, expiresAt: new Date(T0 + 90_000).toISOString() }) } });
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).liberado, true);
  assert.equal(st.avisos, 1);
  st.agora = T0 + 60_000; t.mock.timers.tick(60_000);
  assert.equal(st.avisos, 1, "ainda vale: nada a dizer");
  assert.equal(paradas, 0);
  st.agora = T0 + 120_000; t.mock.timers.tick(60_000);
  assert.equal(st.avisos, 2, "venceu: o carregador fica sabendo sem ninguém perguntar");
  assert.equal(paradas, 1, "sem licença nenhuma dando o direito, a conferência para");
  st.agora = T0 + 600_000; t.mock.timers.tick(480_000);
  assert.equal(st.avisos, 2);
  // Lida de novo e valendo, a conferência volta.
  st.licencas.M1 = lic({ ...PRO, expiresAt: new Date(T0 + 630_000).toISOString() });
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).liberado, true);
  assert.equal(st.avisos, 3);
  st.agora = T0 + 660_000; t.mock.timers.tick(60_000);
  assert.equal(st.avisos, 4);
});

test("a máquina que para de responder não tira o direito, e a que nunca respondeu não o dá", async (t) => {
  const { a, st } = montar(t, { licencas: { M1: lic(PRO) } });
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).liberado, true);
  st.licencas.M1 = null; st.agora = T0 + 6 * 60_000; // a leitura envelheceu, e a máquina não responde
  assert.equal((await a.estadoDoAdicional(ADDON, "M1")).liberado, true, "fica o que se sabia dela");
  assert.equal((await a.estadoDoAdicional(ADDON, "M3")).liberado, false, "sem nada sabido, o direito não está provado");
  assert.equal(st.avisos, 1);
  // A falha não conta como lida: a pergunta seguinte tenta de novo.
  const antes = st.leituras.length;
  await a.estadoDoAdicional(ADDON, "M1");
  assert.equal(st.leituras.length, antes + 1);
});

test("o encaixe: o carregador pergunta por máquina, e a conferência do vencimento roda sozinha", () => {
  const r = ler("src/main/recursos/recursos.ts");
  assert.match(r, /function valeNaMaquina\(p: Presente, maquina: string\): boolean \{[^}]*return regra !== null && adicionalValeNaMaquina\(regra, maquina\);\n\}/);
  assert.match(r, /ligado: p\.estado !== undefined && valeNaMaquina\(p, maquina\)/, "a lista de cada janela olha a máquina dela");
  assert.match(r, /aoMudarDireitoDaMaquina\(reaplicarRecursos\)/);
  assert.match(r, /achar\(\);\n(?:  \/\/.*\n)*  aoPerguntarPeloRecurso\(\(addon\) => \[\.\.\.presentes\.values\(\)\]\.some\(\(p\) => p\.manifesto\.adicional\?\.addon === addon\)\);/, "o portão do processo principal responde pelo pacote");
  const a = ler("src/main/licenca/adicional.ts");
  assert.match(a, /pelaMaquina\.anotar\(chaveDaMaquina\(regra, host\), view\);\n    conferirDireitosDasMaquinas\(\);/, "cada leitura confere o que virou");
  assert.match(a, /vigia = setInterval\(conferirDireitosDasMaquinas, CONFERE_VENCIMENTO_MS\); vigia\.unref\(\);/, "e o relógio, de tempos em tempos");
});

/*
 * ---------- a pergunta de cada turno (o Esforço do Claude) ----------
 * O nível que vai em cada mensagem sai de src/main/conversa/esforco-adicional.ts, que pergunta ao adicional.ts se o
 * adicional roda na máquina da conversa. Aqui os dois rodam juntos: a escolha guardada por máquina é `st.escolhas`.
 */
const ESFORCO = "meu-bot-esforco", COM_ESFORCO = { produtos: [ESFORCO] };
const quieto = () => new Promise((ok) => setImmediate(ok));
/**
 * Espera o que tem de terminar sem depender de mais ninguém (a licença já chegou, ou o teto já estourou). Se não
 * termina em poucas voltas do laço, o teste falha aqui, com o motivo, em vez de ficar pendurado até o limite da suíte.
 */
async function logo(promessa, oQue) {
  let fim = false;
  const p = promessa.then((v) => { fim = true; return v; }, (e) => { fim = true; throw e; });
  p.catch(() => undefined);
  for (let i = 0; i < 5 && !fim; i++) await quieto();
  assert.equal(fim, true, `ficou esperando: ${oQue}`);
  return p;
}
function turnoDoEsforco(t, opcoes) {
  const { a, st } = montar(t, opcoes);
  st.escolhas = {};
  const alvo = path.join(M, "conversa/esforco-adicional.js"), carregar = Module._load;
  const falsos = { "../app/settings": { getClaudeEffort: (h) => st.escolhas[h] ?? null }, "../licenca/adicional": a };
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  delete require.cache[alvo];
  let e;
  try { e = require(alvo); } finally { Module._load = carregar; }
  t.after(() => { delete require.cache[alvo]; });
  return { a, st, nivel: (h) => e.esforcoParaOTurno(h), ligar: (h, ligado = true) => a.moduloDoAdicionalMudou(h, "esforco", ligado) };
}

test("o turno: só o add-on na licença da máquina, com o módulo ligado nela, leva a escolha guardada", async (t) => {
  const { a, st, nivel, ligar } = turnoDoEsforco(t, { conta: contaCom({}), licencas: { M1: lic(COM_ESFORCO), M2: lic(PRO), M3: lic(COM_ESFORCO) } });
  st.escolhas = { M1: "high", M2: "high", M3: "high" };
  // Sem o módulo ligado na máquina o turno vai em Baixo, e nem espera a licença dela: a resposta já é essa.
  assert.equal(await nivel("M1"), "low");
  assert.deepEqual(st.leituras, [], "a máquina nem é lida");
  ligar("M1"); ligar("M2");
  assert.equal(await nivel("M1"), "high", "a licença dela, lida agora, dá o direito: vale a escolha guardada");
  assert.equal(await nivel("M2"), "low", "o Pro aplicado na máquina não inclui o Esforço");
  assert.equal(await nivel("M3"), "low", "o módulo ligado em outras máquinas não vale nesta");
  assert.deepEqual(st.leituras, ["M1", "M2"]);
  // A resposta que o turno recebe do adicional: roda só onde há o direito e o módulo ligado.
  assert.deepEqual(await a.adicionalNoTurno(ESFORCO, "M1", 3000), { liberado: true, incluido: false, pelaMaquina: true, roda: true });
  assert.equal((await a.adicionalNoTurno(ESFORCO, "M2", 3000)).roda, false, "o módulo ligado sem o direito não roda");
  assert.equal((await a.adicionalNoTurno(ESFORCO, "M3", 3000)).roda, false, "sem o módulo nesta máquina não roda");
  assert.deepEqual(await a.adicionalNoTurno("meu-bot-outra-coisa", "M1", 3000), { liberado: false, incluido: false, roda: false }, "o que não é adicional da tabela");
  // A leitura de há pouco vale: o turno seguinte não lê a máquina de novo.
  st.escolhas.M1 = "padrao";
  assert.equal(await nivel("M1"), null, "o Padrão vai sem o cabeçalho");
  delete st.escolhas.M1;
  assert.equal(await nivel("M1"), "low", "quem ainda não escolheu começa no Baixo");
  assert.deepEqual(st.leituras, ["M1", "M2"]);
  ligar("M1", false);
  st.escolhas.M1 = "max";
  assert.equal(await nivel("M1"), "low", "desligou o módulo: Baixo, e a escolha fica guardada");
});

test("o turno: pela conta não se lê máquina nenhuma; o super admin começa no Máximo, e sem o módulo vai em Baixo", async (t) => {
  const assinante = turnoDoEsforco(t, { conta: contaCom(COM_ESFORCO), licencas: { M1: lic({}) } });
  assinante.st.escolhas = { M1: "xhigh", local: "medium" };
  assinante.ligar("M1"); assinante.ligar("local");
  assert.equal(await assinante.nivel("M1"), "xhigh");
  assert.equal(await assinante.nivel("local"), "medium", "em Este Mac vale a conta");
  assert.equal(await assinante.nivel("M2"), "low", "sem o módulo nesta máquina");
  assert.deepEqual(assinante.st.leituras, []);
  const dono = turnoDoEsforco(t, { conta: contaCom({ semPrazo: true }) });
  assert.equal(await dono.nivel("M1"), "low", "nem o super admin: sem o módulo ligado, Baixo");
  dono.ligar("M1");
  assert.equal(await dono.nivel("M1"), "max");
  dono.st.escolhas.M1 = "medium";
  assert.equal(await dono.nivel("M1"), "medium");
  // O app que não leva o recurso não tem o botão: o turno responde igual, com o módulo anotado e tudo.
  dono.st.noPacote = false;
  assert.equal(await dono.nivel("M1"), "low");
  // Sem conta e em Este Mac, nada dá o direito, e nada é lido.
  const semConta = turnoDoEsforco(t, { licencas: { local: lic(COM_ESFORCO) } });
  semConta.ligar("local"); semConta.st.escolhas.local = "high";
  assert.equal(await semConta.nivel("local"), "low");
  assert.deepEqual(semConta.st.leituras, []);
});

test("o turno: dois seguidos esperam a mesma leitura da licença, e os dois levam a escolha", async (t) => {
  let soltar = () => undefined;
  const { st, nivel, ligar } = turnoDoEsforco(t, { conta: contaCom({}), licencas: { M1: () => new Promise((ok) => { soltar = () => { ok(lic(COM_ESFORCO)); }; }) } });
  ligar("M1"); st.escolhas.M1 = "high";
  const A = nivel("M1"); await quieto();
  const B = nivel("M1"); await quieto();
  assert.deepEqual(st.leituras, ["M1"], "uma leitura só, para os dois");
  soltar();
  assert.deepEqual(await logo(Promise.all([A, B]), "a licença chegou para os dois turnos"), ["high", "high"], "o segundo não segue em Baixo enquanto o primeiro ainda lê");
});

test("o turno: a máquina que não responde vai em Baixo sem ser lida de novo a cada mensagem", async (t) => {
  const { st, nivel, ligar } = turnoDoEsforco(t, { conta: contaCom({}) });
  ligar("M1"); st.escolhas.M1 = "high";
  assert.equal(await nivel("M1"), "low", "sem nada sabido, o direito não está provado");
  assert.equal(await nivel("M1"), "low");
  assert.deepEqual(st.leituras, ["M1"], "a mensagem seguinte não tenta de novo");
  st.agora += 30_000;
  st.licencas.M1 = lic(COM_ESFORCO);
  assert.equal(await nivel("M1"), "high", "passados 30 s, pergunta de novo, e ela respondeu");
  assert.deepEqual(st.leituras, ["M1", "M1"]);
});

test("o turno: a licença que demora não segura a mensagem além do teto, e vale na seguinte", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let soltar = () => undefined;
  const { st, nivel, ligar } = turnoDoEsforco(t, { conta: contaCom({}), licencas: { M1: () => new Promise((ok) => { soltar = () => { ok(lic(COM_ESFORCO)); }; }) } });
  ligar("M1"); st.escolhas.M1 = "high";
  let saiu = null;
  const A = nivel("M1").then((n) => { saiu = n; }); await quieto();
  t.mock.timers.tick(2999); await quieto();
  assert.equal(saiu, null, "ainda dentro da espera");
  t.mock.timers.tick(1); await logo(A, "o teto de 3 s estourou");
  assert.equal(saiu, "low", "3 s sem resposta: a mensagem vai com o que se sabia");
  // A leitura termina por trás, e a mensagem seguinte (que não espera de novo) já leva a escolha.
  soltar(); await quieto();
  assert.equal(await logo(nivel("M1"), "a licença já foi lida: a mensagem seguinte não espera"), "high");
  assert.deepEqual(st.leituras, ["M1"]);
});

/*
 * ---------- a janela ----------
 * O estado de src/renderer/recursos/adicionais.ts é do módulo: cada caso o carrega de novo, com um window.meuBot de
 * mentira que guarda os ouvintes, os pedidos de estado e a resposta da primeira lista (que o teste solta quando quer).
 */
let caso = 0;
const info = (ligado) => ({ id: "statusline", rotulo: "Status line", descricao: "", versao: "0.1.0", ligado, falhou: false, estilo: false, adicional: { addon: ADDON } });
const COMUM = { id: "baixar-midia", rotulo: "Baixar mídia", descricao: "", versao: "1.0.0", ligado: true, falhou: false, estilo: false, adicional: null };
async function janela(t, estados = {}) {
  const ouvintes = new Map(), pedidos = [];
  let soltarLista = () => undefined;
  const meuBot = {
    on: (evento, fn) => { ouvintes.set(evento, fn); },
    recursosLista: () => new Promise((ok) => { soltarLista = ok; }),
    adicionalEstado: async (addon, fresco) => { pedidos.push([addon, fresco]); return estados[addon] ?? { liberado: false, incluido: false, ligado: false, logado: true, aVenda: null }; },
  };
  const antes = globalThis.window;
  globalThis.window = { meuBot };
  t.after(() => { globalThis.window = antes; });
  const m = await import(`../../dist/renderer/recursos/adicionais.js?caso=${++caso}`);
  return { m, pedidos, temOuvinte: (evento) => ouvintes.has(evento), emitir: (evento, ...args) => { ouvintes.get(evento)(...args); return quieto(); }, responderLista: (infos) => { soltarLista(infos); return quieto(); } };
}

test("a janela: o adicional vale pelo que a lista dos recursos diz, e acompanha o recursos:mudou", async (t) => {
  const j = await janela(t);
  let pintou = 0;
  j.m.aoMudarAdicionais(() => { pintou++; });
  assert.equal(j.m.adicionalLigado(ADDON), false, "antes de a lista chegar, não vale");
  j.m.ligarAdicionais();
  for (const evento of ["recursos:mudou", "conta:changed", "license:changed"]) assert.ok(j.temOuvinte(evento), evento);
  await j.responderLista([info(true), COMUM]);
  assert.equal(j.m.adicionalLigado(ADDON), true);
  assert.deepEqual(j.m.adicionaisDeRecurso().map((r) => r.id), ["statusline"], "o recurso comum não é adicional");
  assert.ok(pintou > 0, "quem desenha repinta");
  assert.deepEqual(j.pedidos, [[ADDON, false]], "o estado é lido com a lista, sem pedir a leitura fresca da licença");
  pintou = 0;
  await j.emitir("recursos:mudou", [info(false)]);
  assert.equal(j.m.adicionalLigado(ADDON), false, "o módulo desligou nesta máquina, ou a licença dela venceu");
  assert.ok(pintou > 0);
  assert.equal(j.m.adicionalLigado("meu-bot-fila"), false, "o que a lista não traz não vale");
});

test("a janela: a conta mudou, relê o estado; a licença da máquina mudou, pede a leitura fresca", async (t) => {
  const j = await janela(t);
  j.m.ligarAdicionais();
  await j.responderLista([info(true)]);
  const pedidosDe = async (acao) => { j.pedidos.length = 0; await acao(); await quieto(); return [...j.pedidos]; };
  assert.deepEqual(await pedidosDe(() => j.emitir("conta:changed")), [[ADDON, false]]);
  assert.deepEqual(await pedidosDe(() => j.emitir("license:changed")), [[ADDON, true]]);
  assert.deepEqual(await pedidosDe(() => j.m.licencaDaMaquinaMudou()), [[ADDON, true]], "a janela releu a licença e ela veio diferente");
  assert.deepEqual(await pedidosDe(() => j.m.licencaDaMaquinaMudou(false)), [[ADDON, false]], "a primeira leitura da janela não é mudança");
});

test("a janela: a primeira lista, se responde depois de um recursos:mudou, é mais velha e não vale", async (t) => {
  const j = await janela(t);
  j.m.ligarAdicionais();
  await j.emitir("recursos:mudou", [info(true)]);
  await j.responderLista([info(false)]);
  assert.equal(j.m.adicionalLigado(ADDON), true);
});

test("a janela: reler a licença só pede a leitura fresca quando ela veio diferente, e nunca na primeira vez", async (t) => {
  // src/renderer/licenca/licenca.ts pinta a lateral ao reler a licença: aqui os elementos e o renderer.ts são de mentira.
  // Ele importa o adicionais.js sem o `?caso`: é essa cópia do módulo que este teste liga.
  const pedidos = [];
  let licenca = lic({}), foraDoAr = false;
  const antes = { window: globalThis.window, document: globalThis.document };
  globalThis.document = { getElementById: () => ({ hidden: false }) };
  globalThis.window = { meuBot: {
    on: () => undefined,
    recursosLista: async () => [info(true)],
    adicionalEstado: async (addon, fresco) => { pedidos.push([addon, fresco]); return { liberado: false, incluido: false, ligado: true, logado: true, aVenda: null }; },
    getLicense: async () => { if (foraDoAr) throw new Error("fora do ar"); return licenca; },
  } };
  t.after(() => { globalThis.window = antes.window; globalThis.document = antes.document; });
  const { ctx } = await import("../../dist/renderer/app/ctx.js");
  const nada = () => undefined;
  Object.assign(ctx, { caps: { chat: true, variant: "client", supportAdmin: false, paginaUnica: null, planoExigido: "free", produto: "meu-bot", telaComputador: false }, windowHost: "M1", paginasDaLicenca: nada, paintModulosLine: nada, paintEtiquetasPro: nada, paintContext: nada, active: () => null });
  const adicionais = await import("../../dist/renderer/recursos/adicionais.js");
  const { refreshLicense } = await import("../../dist/renderer/licenca/licenca.js");
  adicionais.ligarAdicionais();
  await quieto();
  assert.equal(adicionais.adicionalLigado(ADDON), true, "a lista chegou");
  const pedidosDe = async (acao) => { pedidos.length = 0; await acao(); await quieto(); return [...pedidos]; };
  assert.deepEqual(await pedidosDe(refreshLicense), [[ADDON, false]], "a primeira leitura da janela não é mudança: vale o que o processo principal leu há pouco");
  assert.deepEqual(await pedidosDe(refreshLicense), [], "veio igual: nada a ler de novo");
  licenca = lic(PRO);
  assert.deepEqual(await pedidosDe(refreshLicense), [[ADDON, true]], "o admin aplicou o plano com o app aberto: a máquina é lida de novo");
  licenca = lic({});
  assert.deepEqual(await pedidosDe(refreshLicense), [[ADDON, true]], "e tirou");
  foraDoAr = true;
  assert.deepEqual(await pedidosDe(refreshLicense), [], "sem resposta, fica a licença que havia");
});

test("a janela: o estado lido é o que o cartão e o passo do tutorial mostram", async (t) => {
  const estado = { liberado: true, incluido: false, pelaMaquina: true, ligado: true, logado: true, aVenda: null };
  const j = await janela(t, { [ADDON]: estado });
  assert.equal(j.m.estadoDoAdicional(ADDON), null, "ainda não chegou");
  j.m.ligarAdicionais();
  await j.responderLista([info(true)]);
  assert.deepEqual(j.m.estadoDoAdicional(ADDON), estado);
});
