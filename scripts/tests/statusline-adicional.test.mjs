// Status line (add-on meu-bot-statusline), adicional com repositório (src/shared/adicionais.ts): o repositório dela traz
// o módulo e o cartão; o desenho da linha e a coleta na máquina ficam no app. Vendidos: a linha de uso embaixo da
// conversa e o tutorial Status line. Quem tem: a conta (super admin, o Pro, o teste grátis ou o add-on) ou a licença da
// máquina da janela (o add-on ou o Pro aplicado nela). E a linha só aparece com o módulo dela ligado na máquina.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const { ADICIONAIS_DO_APP, regraDoAdicional, regraDoModulo } = require("../../dist/shared/adicionais.js");
const { ADDON_STATUSLINE, STATUSLINE_REQUIRED_MSG, STATUSLINE_SEM_MODULO_MSG } = require("../../dist/shared/statusline.js");
const { direitoAoAdicional, direitoPelaMaquina, adicionalRodaNoApp, adicionalRodaNaMaquina, criarLeituraDaLicenca, LEITURA_VALE_MS } = require("../../dist/main/licenca/adicional-core.js");
const { acessoAddonNaLicenca, proOk, testeOk } = require("../../dist/main/licenca/licenca.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const { CLIENT_CHANNELS } = require("../../dist/main/ipc/ipc-policy.js");
const be = require("../../backend-colima/licenca.js");
const { vistaDoAdicional, comConfigurar, temCartao } = await import("../../dist/renderer/recursos/adicional-core.js");
const pro = await import("../../dist/renderer/lib/pro.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const HOJE = Date.parse("2026-12-19T12:00:00Z");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
const SL = regraDoAdicional("meu-bot-statusline");
const FILA = regraDoAdicional("meu-bot-fila");
const h = "meu-box";

test("o add-on e a regra: adicional da tabela, que o Pro inclui e que a licença da máquina também libera", () => {
  assert.equal(ADDON_STATUSLINE, "meu-bot-statusline");
  assert.deepEqual(SL, { addon: "meu-bot-statusline", recurso: "statusline", modulo: "statusline", repo: "https://github.com/meu-bot-modulos/meu-bot-statusline", slug: "statusline", teste: true, pro: true, maquina: true });
  assert.equal(regraDoModulo("statusline"), SL);
  // Só ela: os outros adicionais da tabela não vêm com o Pro nem valem pela licença da máquina.
  assert.deepEqual(ADICIONAIS_DO_APP.filter((r) => r.pro === true).map((r) => r.addon), ["meu-bot-statusline"]);
  assert.deepEqual(ADICIONAIS_DO_APP.filter((r) => r.maquina === true).map((r) => r.addon), ["meu-bot-statusline", "meu-bot-esforco"]);
  assert.ok(ADDONS.some((a) => a.nome === "meu-bot-statusline" && a.rotulo === "Status line" && a.modulos === false && a.semLicenca === false));
  assert.ok(be.ADDONS.includes("meu-bot-statusline"));
  assert.deepEqual(be.parseProdutos(["meu-bot-statusline"]), ["meu-bot-statusline"]);
});

test("pela conta: super admin, o Pro em vigor (o teste grátis é Pro) ou o adicional em dia; sem nada, nada", () => {
  const d = (view, superAdmin = false) => direitoAoAdicional(SL, acessoAddonNaLicenca(view, SL.addon, HOJE), superAdmin, view !== null && testeOk(view.license, HOJE), view !== null && proOk(view.license, HOJE));
  assert.deepEqual(d(lic({ produtos: ["meu-bot-statusline"], status: "active", expiresAt: "2027-01-19T00:00:00Z" })), { liberado: true, incluido: false }, "o adicional assinado, sem o Pro");
  assert.deepEqual(d(lic({ produtos: ["meu-bot-statusline"], status: "expired" })), { liberado: false, incluido: false }, "vencido não libera");
  assert.deepEqual(d(lic({ produtos: ["meu-bot-fila"] })), { liberado: false, incluido: false }, "outro adicional não libera");
  assert.deepEqual(d(null), { liberado: false, incluido: false }, "sem licença lida também não");
  assert.deepEqual(d(lic({ plan: "pro", status: "active" })), { liberado: true, incluido: false, peloPro: true });
  assert.deepEqual(d(lic({ plan: "pro", status: "active", produtos: ["meu-bot-statusline"] })), { liberado: true, incluido: false, peloPro: true }, "com os dois, lê que o plano já a traz");
  assert.deepEqual(d(lic({ plan: "pro", status: "trialing", trialEnd: "2027-01-01T00:00:00Z" })), { liberado: true, incluido: false, peloPro: true }, "o teste grátis do Pro é Pro em vigor");
  assert.deepEqual(d(lic({ plan: "pro", status: "expired" })), { liberado: false, incluido: false }, "Pro vencido não libera");
  assert.deepEqual(d(lic({ plan: "pro", status: "active", expiresAt: "2026-12-01T00:00:00Z" })), { liberado: false, incluido: false }, "nem o Pro com a validade passada");
  assert.deepEqual(d(null, true), { liberado: true, incluido: true }, "o super admin tem, mesmo sem o produto no catálogo");
  assert.deepEqual(d(lic({ plan: "pro", status: "active" }), true), { liberado: true, incluido: true });
  // O Pro só inclui o adicional cuja regra diz `pro`: a Fila continua à parte do plano.
  assert.deepEqual(direitoAoAdicional(FILA, "ausente", false, false, true), { liberado: false, incluido: false });
});

test("pela licença da máquina da janela: o adicional ou o Pro aplicado nela; sem leitura, fica o que se sabia", () => {
  const dm = (view, exige = "free", produto = "meu-bot", maquina = h) => direitoPelaMaquina(SL, view, maquina, exige, produto, HOJE);
  assert.equal(dm(lic({ produtos: ["meu-bot-statusline"] })), true);
  assert.equal(dm(lic({ plan: "pro", status: "active" })), true, "quem recebeu o Pro do admin, máquina por máquina, não perde a linha");
  assert.equal(dm(lic({})), false);
  assert.equal(dm(lic({ produtos: ["meu-bot-crm-avulso"] })), false, "outro adicional não libera");
  assert.equal(dm(lic({ plan: "pro", status: "expired" })), false);
  assert.equal(dm(lic({ produtos: ["meu-bot-statusline"], status: "expired" })), false);
  assert.equal(dm(null), null, "a máquina não respondeu: nem dá nem tira");
  // É a regra que a janela aplicava sozinha antes (o adicional na licença, ou o acesso ao que é do Pro).
  const antes = (view) => pro.acessoModulos(view, h, ADDON_STATUSLINE, HOJE) === "ok" || pro.browserAccess(view, h, "free", "meu-bot", HOJE) === "ok";
  for (const view of [lic({}), lic({ plan: "pro", status: "active" }), lic({ plan: "pro", status: "expired" }), lic({ plan: "pro", status: "trialing", trialEnd: "2027-01-01T00:00:00Z" }), lic({ produtos: ["meu-bot-statusline"] }), lic({ produtos: ["meu-bot-statusline"], status: "expired" }), lic({ produtos: ["meu-bot-fila"] })]) {
    assert.equal(dm(view), antes(view), JSON.stringify(view.license));
  }
  // No app de um produto (exige acima do free), o que vale no lugar do Pro é o produto em dia na máquina.
  assert.equal(dm(lic({ produtos: ["meu-bot-finance"] }), "pro", "meu-bot-finance"), true);
  assert.equal(dm(lic({ plan: "pro", status: "active" }), "pro", "meu-bot-finance"), false);
  assert.equal(dm(lic({}), "pro", "meu-bot-finance", "local"), null, "Este Mac não diz do produto");
  // A regra que não aceita a licença da máquina (a Fila) nunca ganha por ela; a que aceita sem o Pro, só pelo add-on.
  assert.equal(direitoPelaMaquina(FILA, lic({ plan: "pro", status: "active", produtos: ["meu-bot-fila"] }), h, "free", "meu-bot", HOJE), false);
  const soAddon = { addon: "meu-bot-esforco", maquina: true };
  assert.equal(direitoPelaMaquina(soAddon, lic({ plan: "pro", status: "active" }), h, "free", "meu-bot", HOJE), false);
  assert.equal(direitoPelaMaquina(soAddon, lic({ produtos: ["meu-bot-esforco"] }), h, "free", "meu-bot", HOJE), true);
  // Quem lê é o processo principal, só na máquina por SSH e só quando a conta não dá o direito a algum deles.
  const a = ler("src/main/licenca/adicional.ts");
  const leitura = a.slice(a.indexOf("async function lerLicencaDaJanela("), a.indexOf("export async function assertAdicional("));
  assert.match(leitura, /if \(host === LOCAL_HOST \|\| !isValidHost\(host\)\) return true;/);
  assert.match(leitura, /if \(!ADICIONAIS_DO_APP\.some\(\(r\) => r\.maquina === true && !direitoDoAdicional\(r\)\.liberado\)\) return true;\n  return lerLicencaDe\(host, fresco\);/);
  // O que a leitura anota: a licença que a máquina disse, só para as regras `maquina`; a que não respondeu não muda
  // nada nem conta como lida. Aqui é o encaixe: o comportamento está em adicional-por-maquina.test.mjs.
  const anota = a.slice(a.indexOf("const lerLicencaDe = criarLeituraDaLicenca({"), a.indexOf("async function lerLicencaDaJanela("));
  assert.match(anota, /const view = await lerLicenca\(host\)\.catch\(\(\) => null\);\n    if \(view === null\) return false;/, "sem leitura, fica o que se sabia");
  assert.match(anota, /for \(const regra of ADICIONAIS_DO_APP\) if \(regra\.maquina === true\) pelaMaquina\.anotar\(chaveDaMaquina\(regra, host\), view\);\n    conferirDireitosDasMaquinas\(\);\n    return true;/);
  // O direito sai da licença guardada na hora de cada pergunta, com o relógio de agora: ela também vence pela data.
  assert.match(a, /return regra === null \? false : direitoPelaMaquina\(regra, view, host, c\.planoExigido, c\.produto, now\);\n\}, \(\) => Date\.now\(\)\);/);
  assert.match(a, /return !d\.liberado && pelaMaquina\.tem\(chaveDaMaquina\(regra, host\)\) \? \{ liberado: true, incluido: false, pelaMaquina: true \} : d;/, "o direito da conta vem antes");
});

test("quando ler a licença da máquina: uma leitura de cada vez, a de há pouco vale, e o pedido fresco não se serve da que já corria", async () => {
  const vez = () => new Promise((ok) => { setImmediate(ok); });
  let agora = 1_000_000;
  /** Cada leitura pedida à máquina, com o que a faz responder. */
  const lidas = [];
  const leitura = criarLeituraDaLicenca({ ler: (maquina) => new Promise((ok) => { lidas.push({ maquina, responder: ok }); }), agora: () => agora });
  // Os cartões de uma janela perguntam juntos: uma leitura só.
  const a = leitura("pod-a", false), b = leitura("pod-a", false);
  await vez();
  assert.equal(lidas.length, 1);
  lidas[0].responder(true); await Promise.all([a, b]);
  // A de há pouco vale; passado o prazo, lê de novo.
  await leitura("pod-a", false);
  assert.equal(lidas.length, 1);
  agora += LEITURA_VALE_MS;
  const c = leitura("pod-a", false); await vez();
  assert.equal(lidas.length, 2);
  lidas[1].responder(true); await c;
  // Fresco (a licença acabou de mudar): lê mesmo com a de há pouco valendo.
  const d = leitura("pod-a", true); await vez();
  assert.equal(lidas.length, 3);
  // O fresco que chega com uma leitura em curso espera por ela e lê de novo: ela pode ter lido a licença de antes.
  // Dois frescos juntos dividem a leitura nova; o pedido comum se serve da que corria.
  const e = leitura("pod-a", true), f = leitura("pod-a", true), g = leitura("pod-a", false);
  await vez();
  assert.equal(lidas.length, 3, "espera a que corre");
  lidas[2].responder(true); await d; await g; await vez();
  assert.equal(lidas.length, 4, "uma leitura nova para os dois frescos");
  lidas[3].responder(true); await Promise.all([e, f]);
  assert.equal(lidas.length, 4);
  // A máquina que não respondeu não conta como lida: a próxima pergunta lê de novo, sem esperar o prazo.
  const h1 = leitura("pod-b", false); await vez();
  assert.equal(lidas[4].maquina, "pod-b", "cada máquina tem a leitura dela");
  lidas[4].responder(false); await h1;
  const h2 = leitura("pod-b", false); await vez();
  assert.equal(lidas.length, 6);
  lidas[5].responder(true); await h2;
  await leitura("pod-b", false);
  assert.equal(lidas.length, 6);
  // A leitura que lança, na hora ou depois, não derruba quem perguntou nem prende a máquina.
  let tentativas = 0;
  const lanca = criarLeituraDaLicenca({ ler: () => { tentativas++; if (tentativas === 1) throw new Error("ssh"); return Promise.reject(new Error("ssh")); }, agora: () => agora });
  await lanca("pod-c", false); await lanca("pod-c", false); await lanca("pod-c", true);
  assert.equal(tentativas, 3);
});

test("onde vale: o direito pela licença de uma máquina é só dela, e a linha só com o módulo ligado nela", () => {
  const direitoEm = (m) => ({ liberado: m === "pod-a" });
  assert.equal(adicionalRodaNoApp(direitoEm, ["pod-a", "pod-b"]), true);
  assert.equal(adicionalRodaNoApp(direitoEm, ["pod-b"]), false, "o módulo ligado numa máquina sem o direito não põe o recurso no ar");
  assert.equal(adicionalRodaNoApp(direitoEm, []), false, "com o direito e sem módulo em máquina nenhuma, também não");
  assert.equal(adicionalRodaNaMaquina(direitoEm("pod-a"), ["pod-a", "pod-b"], "pod-a"), true);
  assert.equal(adicionalRodaNaMaquina(direitoEm("pod-b"), ["pod-a", "pod-b"], "pod-b"), false);
  assert.equal(adicionalRodaNaMaquina({ liberado: true }, ["pod-a"], "pod-b"), false, "pela conta, mas sem o módulo nesta máquina");
  const r = ler("src/main/recursos/recursos.ts");
  assert.match(r, /return regra !== null && adicionalRodaNoApp\(\(maquina\) => direitoNaMaquina\(regra, maquina\), maquinasDoAdicional\(regra\)\);/);
  assert.match(r, /return regra !== null && adicionalValeNaMaquina\(regra, maquina\);/);
  assert.match(ler("src/main/licenca/adicional.ts"), /export const adicionalValeNaMaquina = \(regra: RegraDoAdicional, host: string\): boolean => levaORecurso\(regra\.addon\) && adicionalRodaNaMaquina\(direitoNaMaquina\(regra, host\), maquinasDoAdicional\(regra\), host\);/);
  // O que a licença de uma máquina dá, e o que a conta dá, entram no retrato: mudou, as janelas ficam sabendo.
  assert.match(r, /@\$\{\[\.\.\.maquinasDoAdicional\(regra\)\]\.sort\(\)\.join\("\|"\)\}#\$\{\[\.\.\.maquinasComLicenca\(regra\)\]\.sort\(\)\.join\("\|"\)\}\$\$\{direitoDoAdicional\(regra\)\.liberado \? "conta" : ""\}/);
  assert.match(r, /\{ aoMudarConta\(reaplicarRecursos\); aoMudarDireitoDaMaquina\(reaplicarRecursos\); \}/);
});

const A = { genero: "a", falta: "Instale nesta máquina: o módulo já sai ligado, e a linha de uso aparece embaixo de cada conversa.", ligado: "A linha de uso aparece embaixo de cada conversa desta máquina.", desligado: "Ligue o módulo para a linha de uso voltar.", venda: "A linha de uso embaixo da conversa, sempre à vista." };
const E = (o = {}) => ({ liberado: false, incluido: false, ligado: false, logado: true, aVenda: { rotulo: "Status line", centavos: 9700, slug: "statusline" }, ...o });
const modulo = (ligado) => ({ id: "statusline", estado: { ligado }, desatualizado: false, teste: null, testar: null, versao: "0.1.0" });

test("o cartão da página Módulos: a oferta diz que o Pro a inclui, e cada origem do direito tem a frase dela", () => {
  const oferta = vistaDoAdicional(E(), "fora", A, SL);
  assert.equal(oferta.selo.texto, "R$ 97/mês");
  assert.deepEqual(oferta.acoes.map((a) => a.acao), ["assinar", "conferir"]);
  assert.match(oferta.linha, /à parte do plano \(o Pro também a inclui\)/);
  assert.match(oferta.caminho, /statusline/);
  assert.match(vistaDoAdicional(E(), "fora", { ...A, genero: "o" }, FILA).linha, /à parte do plano \(o Pro não inclui\)/, "a frase do Pro segue a regra de cada adicional");
  assert.deepEqual(vistaDoAdicional(E({ logado: false }), "fora", A, SL).acoes.map((a) => a.acao), ["marketplace"]);
  assert.equal(vistaDoAdicional(E({ aVenda: null }), "fora", A, SL), null, "sem o direito e fora de venda neste canal, não há cartão");
  assert.equal(vistaDoAdicional(E({ aVenda: null }), modulo(true), A, SL), null, "o módulo ligado na máquina não dá o direito");
  for (const [o, texto] of [[{ incluido: true }, /^Incluída na sua conta de super admin\./], [{ peloPro: true }, /^Incluída no seu plano Pro\./], [{ peloTeste: true }, /^Incluída no seu teste grátis\./], [{ pelaMaquina: true }, /^Liberada pela licença desta máquina\./], [{}, /^Assinada na sua conta\./]]) {
    const v = vistaDoAdicional(E({ liberado: true, aVenda: null, ...o }), modulo(true), A, SL);
    assert.equal(v.selo.texto, "Ligado"); assert.match(v.linha, texto); assert.match(v.linha, /A linha de uso aparece embaixo de cada conversa desta máquina\.$/);
  }
  const falta = vistaDoAdicional(E({ liberado: true, peloPro: true, aVenda: null }), "fora", A, SL);
  assert.equal(falta.selo.texto, "Falta instalar");
  assert.deepEqual(falta.acoes.map((a) => a.acao), ["instalar"], "quem tem o Pro instala o módulo uma vez em cada máquina");
  assert.match(falta.linha, /^Incluída no seu plano Pro\. Instale nesta máquina/);
});

test("\"Escolher o que aparece\": só com o direito e o módulo ligado nesta máquina, e onde o app instala na máquina", () => {
  const ROTULO = "Escolher o que aparece";
  const com = (e, naMaquina, rotulo = ROTULO) => comConfigurar(vistaDoAdicional(e, naMaquina, A, SL), e, naMaquina, rotulo).acoes.map((a) => a.acao);
  const tem = E({ liberado: true, aVenda: null });
  assert.deepEqual(com(tem, modulo(true)), ["configurar", "desligar-modulo", "abrir"]);
  assert.deepEqual(comConfigurar(vistaDoAdicional(tem, modulo(true), A, SL), tem, modulo(true), ROTULO).acoes[0], { acao: "configurar", rotulo: ROTULO, principal: false });
  assert.deepEqual(com(tem, modulo(true), null), ["desligar-modulo", "abrir"], "o core não tem o que oferecer (app sem caps.install)");
  assert.deepEqual(com(tem, modulo(false)), ["ligar", "abrir"], "módulo desligado: não há o que escolher");
  assert.deepEqual(com(tem, "fora"), ["instalar"]);
  assert.deepEqual(com(E({ liberado: true, ligado: true, aVenda: null }), "lendo"), [], "sem a lista da máquina, só o que o app já sabia");
  assert.deepEqual(com(E(), modulo(true)), ["assinar", "conferir"], "sem a Status line, só a oferta");
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /configurar: \(addon\) => \(addon !== ADDON_STATUSLINE \|\| !caps\.install \? null : \{ rotulo: "Escolher o que aparece", abrir: \(\) => \{ const t = TUTORIAIS\.find\(\(x\) => x\.id === "statusline"\); if \(t !== undefined\) openGuide\(t\); \} \}\),/);
  const p = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(p, /return comConfigurar\(vistaDoAdicional\(e, naMaquina, a, regra\)!, e, naMaquina, extra\?\.rotulo \?\? null\);/);
  assert.match(p, /extra === null \? null : \(\) => \{ extra\.abrir\(\); \}, a\.area\);/);
  assert.match(p, /if \(acao === "configurar"\) \{ ad\.configurar\?\.\(\); return; \}/);
  assert.match(ler("src/renderer/lib/tutoriais.ts"), /id: "statusline",[^}]*?oculto: true/, "o guia continua fora da lista");
});

test("a janela: a linha só com o adicional valendo nela; os avisos de limite e de espaço não passam por ela", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /const comStatusline = \(\): boolean => adicionalLigado\(ADDON_STATUSLINE\);/);
  const pinta = r.slice(r.indexOf("function paintContext("), r.indexOf("function checkSessionThreshold("));
  assert.match(pinta, /if \(!comStatusline\(\)\) tab = null;/);
  assert.doesNotMatch(pinta, /checkSessionThreshold\(\)|checkEspacoThreshold\(\)/, "os avisos são chamados fora da linha");
  assert.match(r, /paintContext\(active\(\)\); checkSessionThreshold\(\); checkEspacoThreshold\(\);/);
  assert.match(r, /aoMudarAdicionais\(\(\) => paintContext\(active\(\)\)\);/, "a linha acompanha a compra, a conta e o módulo ligado ou desligado");
  // Quem diz se vale é o processo principal, na lista dos recursos: o direito e o módulo ligado nesta máquina.
  const j = ler("src/renderer/recursos/adicionais.ts");
  assert.match(j, /export const adicionalLigado = \(addon: string\): boolean => recursos\.some\(\(r\) => r\.adicional\?\.addon === addon && r\.ligado\);/);
  // A licença desta máquina mudou (o admin aplicou ou tirou o plano com o app aberto): lida de novo na máquina.
  assert.match(j, /window\.meuBot\.on\("license:changed", \(\) => \{ relerTodos\(true\); \}\);/);
  assert.match(j, /export function licencaDaMaquinaMudou\(fresco = true\): void \{ relerTodos\(fresco\); \}/);
  // A primeira leitura da licença numa janela não é mudança: não pede à máquina uma leitura a mais.
  assert.match(ler("src/renderer/licenca/licenca.ts"), /if \(JSON\.stringify\(license\) !== antes\) licencaDaMaquinaMudou\(antes !== "null"\);/);
  // O cartão é o de todos os adicionais com repositório, no lugar que a Status line tinha na lista.
  const p = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(p, /sx = lugarDe\("meu-bot-statusline"\);/);
  assert.match(p, /const lista = \[ax, fx, ex, mx, sx, cx,/);
  // O encanamento próprio saiu: os arquivos, os três canais e a regra que a janela aplicava sozinha.
  for (const arquivo of ["src/main/agente/statusline-adicional.ts", "src/main/agente/statusline-adicional-core.ts", "src/renderer/conversa/statusline.ts", "src/renderer/lib/statusline-adicional-core.ts"]) assert.equal(fs.existsSync(path.join(raiz, arquivo)), false, arquivo);
  for (const canal of ["statusline:estado", "statusline:conferir", "statusline:assinar"]) assert.equal(CLIENT_CHANNELS.includes(canal), false, canal);
  assert.equal(pro.statuslineAccess, undefined);
  for (const f of ["src/preload/preload.ts", "src/shared/ipc/api.ts", "src/renderer/renderer.ts"]) assert.doesNotMatch(ler(f), /statuslineEstado|statuslineConferir|statuslineAssinar|StatuslineEstado/, f);
});

test("temCartao: há cartão para quem tem o direito ou com o adicional à venda, igual ao que a vista devolve", () => {
  const oferta = { rotulo: "Status line", centavos: 9700, slug: "statusline" };
  for (const liberado of [true, false]) for (const aVenda of [oferta, null]) for (const logado of [true, false]) {
    const e = { liberado, incluido: false, ligado: false, logado, aVenda };
    for (const naMaquina of ["fora", "lendo", "sem-resposta"]) assert.equal(temCartao(e), vistaDoAdicional(e, naMaquina, A, SL) !== null, JSON.stringify({ liberado, logado, aVenda: aVenda !== null, naMaquina }));
  }
  assert.equal(temCartao({ liberado: false, aVenda: null }), false, "sem o direito e fora de venda neste app: quem manda \"pelo cartão\" deixaria a pessoa numa lista sem ele");
});

test("o tutorial: o passo \"Ter a Status line\" diz o que falta e leva ao cartão; quem vende e instala é o cartão", () => {
  const g = ler("src/renderer/tutoriais/guia-secoes.ts");
  assert.match(g, /const statuslineLiberada = \(\): boolean \| null => \(adicionalLigado\(ADDON_STATUSLINE\) \? true : estadoDoAdicional\(ADDON_STATUSLINE\) === null \? null : false\);/);
  const passo = g.slice(g.indexOf("export function renderStatusLineAdicional("), g.indexOf("export function renderStatusLineInstall("));
  assert.match(passo, /"✓ Status line ligada nesta máquina"/);
  assert.match(passo, /Você já tem a Status line: falta instalar \(ou ligar\) o módulo dela nesta máquina/);
  assert.match(passo, /Assine a Status line \(ou o plano Pro, que a inclui\) e instale o módulo dela nesta máquina/);
  assert.match(passo, /ctx\.abrirModulosNaLista\(\);/, "abre na lista, onde está o cartão");
  // Sem o direito e com o adicional fora de venda neste app não há cartão: o passo diz isso e sai antes do botão.
  assert.match(passo, /if \(!temCartao\(e\)\) \{\n    box\.append\(el\("p", "hint", "Você ainda não tem a Status line\. Ela vem com o plano Pro ou com o adicional dela, e o cartão do adicional só aparece em Módulos › Adicionais quando ele está à venda neste app\."\)\);\n    container\.append\(box\);\n    return;\n  \}/);
  assert.ok(passo.indexOf("if (!temCartao(e))") < passo.indexOf("Você já tem a Status line") && passo.indexOf("if (!temCartao(e))") < passo.indexOf("ctx.abrirModulosNaLista();"), "o botão não leva a uma lista sem o cartão");
  assert.doesNotMatch(passo, /assinar|conferir/i, "o passo não vende: o caminho é o do cartão");
  assert.match(g, /aoMudarAdicionais\(\(\) => ctx\.paintGuide\(\)\);/);
  assert.match(ler("src/renderer/renderer.ts"), /function abrirModulosNaLista\(\): boolean \{\n  if \(modulosPage === null \|\| !paginaAbre\("modulos"\)\) return false;\n  modulosPage\.abrirNaLista\(\);/);
});

test("o main: o tutorial instala e grava a escolha só com o adicional valendo na máquina; a coleta de todos não muda", () => {
  const c = ler("src/main/ipc/client.ts");
  for (const canal of ["statusline:install", "statusline:set-segments"]) {
    const i = c.indexOf(`handleClient("${canal}"`);
    assert.match(c.slice(i, c.indexOf("});", i)), /await assertStatusline\(h\.host\);/, canal);
  }
  assert.match(ler("src/main/agente/statusLine.ts"), /export const assertStatusline = \(host: string\): Promise<void> => assertAdicional\(ADDON_STATUSLINE, host, STATUSLINE_REQUIRED_MSG, STATUSLINE_SEM_MODULO_MSG\);/);
  // O portão de todos: o direito (a conta, ou a licença da máquina lida agora) e, depois, o módulo ligado nela.
  const a = ler("src/main/licenca/adicional.ts");
  const portao = a.slice(a.indexOf("export async function assertAdicional("), a.indexOf("export const maquinasDoAdicional"));
  assert.match(portao, /if \(regra === null\) throw new Error\(semDireito\);\n  if \(!levaORecurso\(regra\.addon\)\) throw new Error\(SEM_ADICIONAL\);\n  if \(regra\.maquina === true && !direitoDoAdicional\(regra\)\.liberado\) await lerLicencaDaJanela\(host, false\);\n  if \(!direitoNaMaquina\(regra, host\)\.liberado\) throw new Error\(semDireito\);\n  if \(!maquinasDoAdicional\(regra\)\.includes\(host\)\) throw new Error\(semModulo\);/);
  assert.match(STATUSLINE_REQUIRED_MSG, /é um adicional: assine em Módulos › Adicionais \(o plano Pro também a inclui\)/);
  assert.match(STATUSLINE_SEM_MODULO_MSG, /não está ligada nesta máquina: instale ou ligue o módulo em Módulos › Adicionais › Status line/);
  // O estado do cartão espera a licença da máquina só na regra que a aceita, e só quando a conta não dá o direito.
  assert.match(a, /if \(regra\.maquina === true && !direitoDoAdicional\(regra\)\.liberado\) await lerLicencaDaJanela\(host, fresco\);\n  const d = direitoNaMaquina\(regra, host\);/);
  assert.match(a, /return estadoDoAdicional\(regra\.addon, host, true\);/, "\"Já assinei: conferir\" lê a licença da máquina de novo");
  assert.match(c, /return estadoDoAdicional\(addonDe\(payload\), h, \(payload as \{ fresco\?: unknown \} \| null\)\?\.fresco === true\);/);
  // O seletor e o admin instalam pelo hostProbe direto, sem a trava do adicional.
  assert.doesNotMatch(ler("src/main/maquina/hostProbe.ts"), /assertStatusline/);
  assert.doesNotMatch(ler("backend-colima/statusline.sh"), /meu-bot-statusline/);
});
