// Adicionais que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts; o primeiro é a Fila de mensagens): a
// tabela de quem libera, com o módulo e o repositório de cada um; a regra pura do direito e de onde o recurso roda
// (src/main/licenca/adicional-core.ts); e o cartão da página Módulos (src/renderer/recursos/adicional-core.ts). O
// código de cada adicional mora no repositório dele; o que fica aqui, e é conferido aqui, é o portão.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const { ADICIONAIS_DO_APP, regraDoAdicional, regraDoModulo } = require("../../dist/shared/adicionais.js");
const { direitoAoAdicional, moduloLigadoNasListas, adicionalRodaNoApp, adicionalRodaNaMaquina } = require("../../dist/main/licenca/adicional-core.js");
const { acessoAddonNaLicenca } = require("../../dist/main/licenca/licenca.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const { ID_DE_RECURSO_RE } = require("../../dist/main/recursos/recursos-core.js");
const { linkDoRepo } = require("../../dist/main/modulos/modulos-fonte-core.js");
const { parseManifesto: parseModulos } = require("../../dist/main/modulos/modulos-core.js");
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
  assert.deepEqual(ADICIONAIS_DO_APP, [{ addon: "meu-bot-fila", recurso: "fila", modulo: "fila", repo: "https://github.com/meu-bot-modulos/meu-bot-fila", slug: "fila", teste: true }]);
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
});

test("regraDoAdicional e regraDoModulo: só o que está na tabela; o que vem da janela pode ser qualquer coisa", () => {
  assert.equal(FILA.modulo, "fila");
  assert.equal(regraDoModulo("fila"), FILA);
  for (const torto of [undefined, null, 7, "", "fila", "meu-bot-anexos", "meu-bot", "__proto__", "constructor", ["meu-bot-fila"], { addon: "meu-bot-fila" }]) assert.equal(regraDoAdicional(torto), null, JSON.stringify(torto));
  for (const torto of [undefined, null, 7, "", "meu-bot-fila", "tema", "sugestoes", "__proto__", ["fila"]]) assert.equal(regraDoModulo(torto), null, JSON.stringify(torto));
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

test("onde o recurso roda: no processo, com o direito e alguma máquina; na janela, só na máquina com o módulo", () => {
  const com = { liberado: true }, sem = { liberado: false };
  assert.equal(adicionalRodaNoApp(com, ["local"]), true);
  assert.equal(adicionalRodaNoApp(com, []), false, "com o direito e sem módulo em máquina nenhuma, nada roda");
  assert.equal(adicionalRodaNoApp(sem, ["local", "colima"]), false, "o módulo na máquina não dá o direito");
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
const vista = (e, naMaquina = "fora", a = DA_FILA) => vistaDoAdicional(e, naMaquina, a, "fila");
const caminho = vista(estado()).caminho;

test("o cartão, com o direito: Falta instalar, Ligado, Desligado e o que a máquina ainda não disse", () => {
  assert.match(caminho, /fila/);
  // Cada vista inteira, palavra por palavra.
  assert.deepEqual(vista(comDireito(), "fora"), {
    selo: { texto: "Falta instalar", classe: "" },
    linha: "Assinada na sua conta. Instale nesta máquina: o módulo já sai ligado, e o que você mandar durante a resposta entra na fila acima da caixa.",
    acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }],
    caminho,
  });
  assert.deepEqual(vista(comDireito(), modulo()), {
    selo: { texto: "Ligado", classe: "pill-on" },
    linha: "Assinada na sua conta. Nesta máquina, o que você manda enquanto o agente responde entra na fila acima da caixa.",
    acoes: [{ acao: "abrir", rotulo: "Abrir o módulo", principal: false }],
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
  assert.match(r, /adicionaisDeRecurso: !caps\.chat \? null : \{ lista: adicionaisDeRecurso, estado: estadoDoAdicional, assinar: assinarAdicional, conferir: conferirAdicional \}/);
  // Com anexos nada sai da caixa: a fila só leva texto.
  assert.match(ler("src/renderer/conversa/envio.ts"), /const fica = anexos\.length > 0 \? null : ganchos\.quemFica\(\);\n\s*if \(fica === null \|\| !fica\.ficar\(tab\.id, text\)\) return;/);
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(pagina, /const fx = lugarDe\("meu-bot-fila"\);\n\s*const lista = \[ax, fx, /, "o cartão da Fila continua logo depois do dos Anexos");
  // O cartão soma o direito e o módulo na máquina, e os botões dele vão pelo módulo: a prévia de Meus módulos e a ficha.
  assert.match(pagina, /vistaDoAdicional\(e, moduloNaMaquina\(regra\.modulo\), a, regra\.slug\)/);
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
  assert.match(c, /handleClient\("adicional:estado", async \(event, payload: unknown\) => estadoDoAdicional\(addonDe\(payload\), ctxOf\(event\)\.host\)\);/);
  assert.match(c, /handleClient\("adicional:conferir", async \(event, payload: unknown\) => conferirAdicional\(addonDe\(payload\), ctxOf\(event\)\.host\)\);/);
  // A listagem (a página Módulos, a atualização das fontes) e o ligar, desligar e remover de um módulo.
  assert.match(c, /if \(anotarModulosDosAdicionais\(host, listas\)\) reaplicarRecursos\(\);/);
  assert.match(c, /if \(moduloDoAdicionalMudou\(host, id, ligado\)\) reaplicarRecursos\(\);/);
  assert.equal(c.split("mudouModulo(h.host, id, ").length - 1, 3, "ligar, desligar e remover avisam");
  assert.doesNotMatch(c.replace(/const mudouModulo = [^\n]*\n/, ""), /\bmoduloMudou\(h\.host/, "ninguém avisa só o tema");
  // No carregador: cada janela recebe a lista da máquina dela, e o canal de um adicional não atende a máquina sem o módulo.
  const rec = ler("src/main/recursos/recursos.ts");
  assert.match(rec, /win\.webContents\.send\("recursos:mudou", recursosInfo\(maquina\)\);/);
  assert.match(rec, /if \(p\.estado === undefined \|\| !valeNaMaquina\(p, maquina\)\) return \{ kind: "desligado" \};/);
  assert.doesNotMatch(rec, /broadcast\(/, "a mesma lista para todas as janelas não serve mais");
});
