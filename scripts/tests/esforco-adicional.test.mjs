// O medidor de esforço do Claude como adicional (add-on meu-bot-esforco): ver e escolher o nível é um produto à parte,
// e um adicional com repositório (src/shared/adicionais.ts): o repositório dele traz o módulo e o cartão; o medidor e
// o nível de cada turno ficam no app. Onde ele não vale (sem o direito, ou sem o módulo dele ligado na máquina da
// conversa) não há botão (sem cadeado) e todo turno vai em Baixo, esteja ele à venda ou não. Quem o tem começa no nível
// da conta dela: Máximo no super admin, Baixo nas outras, até escolher outro nível (ou o Padrão).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const regra = require("../../dist/shared/esforco-claude.js");
const { ADICIONAIS_DO_APP, regraDoAdicional, regraDoModulo } = require("../../dist/shared/adicionais.js");
const { direitoAoAdicional, direitoPelaMaquina, adicionalRodaNaMaquina, criarVezDoTurno, SEM_RESPOSTA_VALE_MS } = require("../../dist/main/licenca/adicional-core.js");
const { acessoAddonNaLicenca, proOk, testeOk } = require("../../dist/main/licenca/licenca.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const { CLIENT_CHANNELS } = require("../../dist/main/ipc/ipc-policy.js");
const be = require("../../backend-colima/licenca.js");
const noBackend = require("../../backend-colima/esforco-claude.js");
const { normalizeSettings } = require("../../dist/main/app/settings-normalize.js");
const { vistaDoAdicional } = await import("../../dist/renderer/recursos/adicional-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const HOJE = Date.parse("2026-12-30T12:00:00Z");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
const ESF = regraDoAdicional("meu-bot-esforco");
const h = "meu-box";
const SUPER = { liberado: true, incluido: true }, ASSINANTE = { liberado: true, incluido: false }, SEM = { liberado: false, incluido: false };
const GUARDADAS = [null, "padrao", "low", "medium", "high", "xhigh", "max"];

test("o add-on e a regra: adicional da tabela, que o Pro e o teste grátis não incluem e que a licença da máquina libera", () => {
  assert.equal(regra.ADDON_ESFORCO, "meu-bot-esforco");
  assert.deepEqual(ESF, { addon: "meu-bot-esforco", recurso: "esforco", modulo: "esforco", repo: "https://github.com/meu-bot-modulos/meu-bot-esforco", slug: "esforco-do-claude", teste: false, maquina: true });
  assert.equal(regraDoModulo("esforco"), ESF);
  assert.equal(ESF.pro, undefined, "o Pro não o inclui");
  assert.deepEqual(ADICIONAIS_DO_APP.filter((r) => !r.teste).map((r) => r.addon), ["meu-bot-esforco"], "é o único que o teste grátis não libera");
  const a = ADDONS.find((x) => x.nome === regra.ADDON_ESFORCO);
  assert.ok(a !== undefined && a.rotulo === "Esforço do Claude" && !a.modulos && !a.semLicenca);
  assert.match(a.descricao, /O Pro NÃO o inclui/);
  assert.match(a.descricao, /Sem ele, ou sem o módulo dele ligado na máquina, o botão não aparece e todo turno vai no esforço Baixo/);
  assert.deepEqual(be.parseProdutos([regra.ADDON_ESFORCO]), [regra.ADDON_ESFORCO]);
  // O recurso dele vem do repositório da regra, pelo commit inteiro.
  const entrada = JSON.parse(ler("recursos.json")).find((r) => r.id === "esforco");
  assert.equal(entrada.repo, ESF.repo); assert.match(entrada.commit, /^[0-9a-f]{40}$/);
});

test("pela conta: o super admin ou o adicional em dia; o Pro e o teste grátis não liberam", () => {
  const d = (view, superAdmin = false) => direitoAoAdicional(ESF, acessoAddonNaLicenca(view, ESF.addon, HOJE), superAdmin, view !== null && testeOk(view.license, HOJE), view !== null && proOk(view.license, HOJE));
  assert.deepEqual(d(lic({ produtos: ["meu-bot-esforco"], status: "active", expiresAt: "2027-01-30T00:00:00Z" })), ASSINANTE, "assinou, ou ganhou a cortesia");
  assert.deepEqual(d(lic({ produtos: ["meu-bot-esforco"], status: "expired" })), SEM, "vencido não libera");
  assert.deepEqual(d(lic({ produtos: ["meu-bot-fila"] })), SEM, "outro adicional não libera");
  assert.deepEqual(d(null), SEM, "sem licença lida, o direito não está provado");
  assert.deepEqual(d(lic({ plan: "pro", status: "active" })), SEM, "o Pro não inclui");
  assert.deepEqual(d(lic({ plan: "pro", status: "trialing", trialEnd: "2027-01-10T00:00:00Z" })), SEM, "o teste grátis do Pro também não");
  assert.deepEqual(d(null, true), SUPER, "o super admin sempre tem, mesmo sem o produto no catálogo");
  assert.deepEqual(d(lic({ plan: "pro", status: "active" }), true), SUPER);
});

test("pela licença da máquina da janela: só o add-on aplicado nela; sem leitura, fica o que se sabia", () => {
  const dm = (view, exige = "free", produto = "meu-bot", maquina = h) => direitoPelaMaquina(ESF, view, maquina, exige, produto, HOJE);
  assert.equal(dm(lic({ produtos: ["meu-bot-esforco"] })), true, "a cortesia aplicada na máquina");
  assert.equal(dm(lic({ produtos: ["meu-bot-esforco"], status: "expired" })), false);
  assert.equal(dm(lic({})), false);
  assert.equal(dm(lic({ plan: "pro", status: "active" })), false, "o Pro da máquina não o inclui");
  assert.equal(dm(lic({ plan: "pro", status: "active" }), "pro", "meu-bot-compartilhado"), false, "nem o produto em dia, no app de um produto");
  assert.equal(dm(null), null, "a máquina não respondeu: não dá para saber");
});

test("onde o adicional vale: com o direito e o módulo ligado na máquina; onde não vale, o turno vai em Baixo", () => {
  assert.equal(regra.ESFORCO_SEM_ADICIONAL, "low");
  // `vale` é o que o app diz da máquina da conversa: o direito e o módulo do adicional ligado nela.
  assert.equal(adicionalRodaNaMaquina(ASSINANTE, [h], h), true);
  assert.equal(adicionalRodaNaMaquina(ASSINANTE, ["outra"], h), false, "o módulo ligado em outra máquina não vale nesta");
  assert.equal(adicionalRodaNaMaquina(SEM, [h], h), false, "o módulo ligado não dá o direito");
  assert.deepEqual(regra.direitoOndeVale(SUPER, true), SUPER);
  assert.deepEqual(regra.direitoOndeVale(ASSINANTE, true), ASSINANTE);
  assert.equal(regra.direitoOndeVale(SUPER, false), null, "nem o super admin: sem o módulo ligado na máquina, o adicional não vale nela");
  assert.equal(regra.direitoOndeVale(ASSINANTE, false), null);
  assert.equal(regra.direitoOndeVale(SEM, true), null, "sem o direito não vale, diga o app o que disser");
  assert.equal(regra.direitoOndeVale(null, true), null, "sem o direito lido ele não está provado");
  // O turno: Baixo onde não vale, qualquer que seja a escolha guardada (ela fica, e volta quando o módulo liga).
  for (const [nome, d, vale] of [["sem o direito", SEM, true], ["sem o direito e sem o módulo", SEM, false], ["super admin sem o módulo", SUPER, false], ["assinante sem o módulo", ASSINANTE, false], ["sem o direito lido", null, true]])
    for (const guardada of GUARDADAS) assert.equal(regra.esforcoDoTurno(regra.direitoOndeVale(d, vale), guardada), "low", `${nome}, guardada ${guardada}`);
  assert.equal(regra.esforcoDoTurno(regra.direitoOndeVale(SUPER, true), "high"), "high", "o módulo ligou: a escolha guardada volta");
  assert.equal(regra.soComOEsforco(null), true); assert.equal(regra.soComOEsforco(SEM), true); assert.equal(regra.soComOEsforco(ASSINANTE), false);
});

test("o nível inicial: o super admin começa no Máximo e as outras contas no Baixo, até escolherem", () => {
  assert.equal(regra.ESFORCO_DO_SUPER, "max");
  assert.equal(regra.esforcoInicial(SUPER), "max"); assert.equal(regra.esforcoInicial(ASSINANTE), "low");
  assert.equal(regra.esforcoDoTurno(SUPER, null), "max", "super admin que ainda não escolheu nesta máquina");
  assert.equal(regra.esforcoDoTurno(ASSINANTE, null), "low", "quem assinou continua onde estava, até mexer no medidor");
  for (const e of [SUPER, ASSINANTE]) {
    for (const n of regra.ESFORCOS) { assert.equal(regra.escolhaQueVale(e, n), n); assert.equal(regra.esforcoDoTurno(e, n), n, "a escolha guardada vale mais que o nível inicial"); }
    assert.equal(regra.escolhaQueVale(e, regra.ESFORCO_PADRAO), null);
    assert.equal(regra.esforcoDoTurno(e, regra.ESFORCO_PADRAO), null, "Padrão escolhido: o turno vai sem o cabeçalho, e não volta ao nível inicial");
  }
});

test("o medidor mostra o nível que vale: Máximo aceso no super admin que ainda não escolheu", () => {
  const marcado = (e, guardada) => regra.menuDeEsforco(regra.ESFORCOS, regra.escolhaQueVale(e, guardada)).filter((i) => i.atual).map((i) => i.rotulo);
  const botao = (e, guardada) => regra.botaoDoEsforco(regra.ESFORCOS, regra.escolhaQueVale(e, guardada));
  assert.deepEqual(marcado(SUPER, null), ["Máximo"]); assert.deepEqual(botao(SUPER, null), { barras: 5, titulo: "Esforço do Claude nesta máquina: Máximo" });
  assert.deepEqual(marcado(ASSINANTE, null), ["Baixo"]); assert.deepEqual(botao(ASSINANTE, null), { barras: 1, titulo: "Esforço do Claude nesta máquina: Baixo" });
  assert.deepEqual(marcado(SUPER, "padrao"), ["Padrão"]); assert.deepEqual(botao(SUPER, "padrao"), { barras: 0, titulo: "Esforço do Claude nesta máquina: Padrão" });
  assert.deepEqual(marcado(SUPER, "medium"), ["Médio"]); assert.equal(botao(ASSINANTE, "xhigh").barras, 4);
  assert.equal(regra.menuDeEsforco(regra.ESFORCOS, null)[0].rotulo, "Padrão", "o Padrão continua no menu");
});

test("o Padrão é uma escolha guardada nas preferências, e não um nível que vá à máquina", () => {
  assert.equal(regra.ESFORCO_PADRAO, "padrao");
  assert.equal(regra.ehEscolhaDeEsforco("padrao"), true); assert.equal(regra.ehEsforcoClaude("padrao"), false);
  for (const n of regra.ESFORCOS) assert.equal(regra.ehEscolhaDeEsforco(n), true);
  for (const v of [null, undefined, "", "turbo", "Padrão", 3, ["low"]]) assert.equal(regra.ehEscolhaDeEsforco(v), false, String(v));
  assert.equal(noBackend.lerPedido("padrao"), null, "se chegasse ao backend, o turno iria sem o --effort");
  const lido = normalizeSettings({ claudeEffortByHost: { "maquina-a": "padrao", "maquina-b": "max", "maquina-c": "turbo", "maquina-d": null } });
  assert.deepEqual(lido.claudeEffortByHost, { "maquina-a": "padrao", "maquina-b": "max" }, "o arquivo guarda o Padrão escolhido; valor desconhecido cai fora e a máquina volta ao nível inicial");
  assert.deepEqual(normalizeSettings({}).claudeEffortByHost, {});
  const prefs = ler("src/main/app/settings.ts"), ipc = ler("src/main/ipc/shared.ts");
  assert.match(prefs, /else if \(!ehEscolhaDeEsforco\(update\.claudeEffortForHost\)\) throw new Error\("Esforço do Claude inválido\."\);/);
  assert.match(ipc, /u\.claudeEffortForHost === null \|\| ehEscolhaDeEsforco\(u\.claudeEffortForHost\)/, "a janela consegue gravar o Padrão");
});

test("o main aplica o nível na conversa e na pergunta ao lado, pelo mesmo caminho, sem segurar o turno", () => {
  assert.match(ler("src/main/maquina/backend.ts"), /const esforcoClaude = await esforcoParaOTurno\(host\);/);
  assert.match(ler("src/main/conversa/lateral.ts"), /const esforco = await esforcoParaOTurno\(conv\.host\);/);
  for (const arq of ["src/main/maquina/backend.ts", "src/main/conversa/lateral.ts"]) assert.doesNotMatch(ler(arq), /getClaudeEffort/, `${arq}: a escolha crua não vai mais direto para o cabeçalho`);
  const m = ler("src/main/conversa/esforco-adicional.ts");
  assert.match(m, /const d = await adicionalNoTurno\(ADDON_ESFORCO, host, ESPERA_DO_TURNO_MS\);\n\s*return esforcoDoTurno\(direitoOndeVale\(d, d\.roda\), getClaudeEffort\(host\)\);/, "o turno leva a escolha só onde o adicional roda: o direito e o módulo ligado na máquina");
  assert.match(m, /const ESPERA_DO_TURNO_MS = 3000;/);
  assert.doesNotMatch(m, /proOk|testeOk|assertAcesso|aVenda|lerLicenca|contaView/, "quem tem o direito é a regra da tabela; este arquivo só pergunta e aplica");
  // A pergunta do turno, no maquinário dos adicionais: a conta e o módulo anotado respondem sem rede, e a licença da
  // máquina (só para quem não tem o direito pela conta) não segura o turno além da espera.
  const a = ler("src/main/licenca/adicional.ts");
  const noTurno = a.slice(a.indexOf("export async function adicionalNoTurno("), a.indexOf("export async function estadoDoAdicional("));
  assert.match(noTurno, /if \(regra === null\) return \{ liberado: false, incluido: false, roda: false \};/);
  assert.match(noTurno, /if \(regra\.maquina === true && !direitoDoAdicional\(regra\)\.liberado && vezDoTurno\(host\)\) \{/, "quem tem o direito pela conta não espera a rede");
  assert.match(noTurno, /await Promise\.race\(\[lerLicencaDaJanela\(host, false\)\.catch\(\(\) => undefined\), new Promise<void>\(\(ok\) => \{ espera = setTimeout\(ok, esperaMs\); \}\)\]\);\n\s*clearTimeout\(espera\);/, "o turno não fica esperando a rede");
  assert.match(noTurno, /const d = direitoNaMaquina\(regra, host\);\n\s*return \{ \.\.\.d, roda: adicionalRodaNaMaquina\(d, maquinasDoAdicional\(regra\), host\) \};/);
});

test("a máquina que não responde não é perguntada de novo a cada mensagem", () => {
  assert.equal(SEM_RESPOSTA_VALE_MS, 30_000);
  let t = 1_000_000;
  const vez = criarVezDoTurno(() => t);
  assert.equal(vez("a"), true, "a primeira pergunta de cada máquina vale");
  assert.equal(vez("a"), false, "o turno seguinte não espera a licença outra vez");
  assert.equal(vez("b"), true, "cada máquina tem a vez dela");
  t += SEM_RESPOSTA_VALE_MS - 1; assert.equal(vez("a"), false);
  t += 1; assert.equal(vez("a"), true, "passado o intervalo, pergunta de novo");
  assert.equal(vez("a"), false);
  const curto = criarVezDoTurno(() => t, 10);
  assert.equal(curto("a"), true); t += 10; assert.equal(curto("a"), true, "o intervalo é de quem cria");
});

test("a janela: onde o adicional não vale o botão some (sem cadeado), e volta quando o estado muda", () => {
  const b = ler("src/renderer/conversa/esforco-claude.ts");
  assert.match(b, /const direitoAgora = \(\): DireitoAoEsforco \| null => direitoOndeVale\(estadoDoAdicional\(ADDON_ESFORCO\), adicionalLigado\(ADDON_ESFORCO\)\);/, "a mesma pergunta do turno: o direito e o módulo ligado nesta máquina");
  assert.match(b, /!ehPerfilClaude\(tab\.model\) \|\| direitoAgora\(\) === null \? \[\] :/);
  assert.match(b, /aoMudarAdicionais\(paintEsforcoClaude\);/, "comprou, trocou de conta, ou o módulo ligou ou desligou: o botão acompanha");
  assert.match(b, /wrap\(\)\.hidden = niveis\.length === 0;/, "sem níveis, o botão inteiro some: não há versão travada dele");
  assert.match(b, /const e = direitoAgora\(\); return e === null \? null : escolhaQueVale\(e, ctx\.settings\?\.claudeEffortForHost \?\? null\);/, "o medidor mostra o nível que vale, não só o guardado");
  assert.match(b, /setSettings\(\{ claudeEffortForHost: nivel \?\? ESFORCO_PADRAO \}\)/, "escolher Padrão guarda a escolha: ela não volta ao nível inicial");
  assert.doesNotMatch(b, /esforco-adicional|estadoDoEsforco|aoMudarEsforco/);
});

const A = { genero: "o", falta: "Instale nesta máquina: o módulo já sai ligado, e o medidor aparece ao lado do modelo. Sem ele, o Claude responde aqui no esforço Baixo.", ligado: "Nesta máquina, o medidor fica ao lado do modelo.", desligado: "Ligue o módulo para ver e escolher o esforço nesta máquina.", venda: "Sem o adicional, o Claude responde no esforço Baixo. Com ele, você vê e escolhe o nível." };
const E = (o = {}) => ({ liberado: false, incluido: false, ligado: false, logado: true, aVenda: { rotulo: "Esforço do Claude", centavos: 9700, slug: "esforco-do-claude" }, ...o });
const modulo = (ligado) => ({ id: "esforco", estado: { ligado }, desatualizado: false, teste: null, testar: null, versao: "0.1.0" });

test("o cartão da página Módulos: instala o módulo para quem tem o direito, oferta onde está à venda, e nada antes da venda", () => {
  const sup = vistaDoAdicional(E({ liberado: true, incluido: true, aVenda: null }), modulo(true), A, ESF);
  assert.equal(sup.selo.texto, "Ligado"); assert.match(sup.linha, /^Incluído na sua conta de super admin\. Nesta máquina, o medidor fica ao lado do modelo\.$/);
  assert.deepEqual(sup.acoes.map((a) => a.acao), ["abrir"]);
  assert.equal(sup.caminho.endsWith("esforco-do-claude"), true, "sem a oferta do catálogo, o caminho do Marketplace é o da regra");
  const falta = vistaDoAdicional(E({ liberado: true, incluido: true, aVenda: null }), "fora", A, ESF);
  assert.equal(falta.selo.texto, "Falta instalar");
  assert.deepEqual(falta.acoes.map((a) => a.acao), ["instalar"], "o super admin também instala o módulo, uma vez em cada máquina");
  assert.match(falta.linha, /^Incluído na sua conta de super admin\. Instale nesta máquina/); assert.match(falta.linha, /o Claude responde aqui no esforço Baixo\.$/);
  assert.deepEqual(vistaDoAdicional(E({ liberado: true, aVenda: null }), modulo(false), A, ESF).acoes.map((a) => a.acao), ["ligar", "abrir"]);
  assert.match(vistaDoAdicional(E({ liberado: true, aVenda: null }), modulo(true), A, ESF).linha, /^Assinado na sua conta\./);
  assert.match(vistaDoAdicional(E({ liberado: true, pelaMaquina: true, aVenda: null }), modulo(true), A, ESF).linha, /^Liberado pela licença desta máquina\./);
  assert.equal(vistaDoAdicional(E({ aVenda: null }), "fora", A, ESF), null, "sem o adicional e fora de venda, o cartão não aparece");
  assert.equal(vistaDoAdicional(E({ aVenda: null, logado: false }), "fora", A, ESF), null);
  assert.equal(vistaDoAdicional(E({ aVenda: null }), modulo(true), A, ESF), null, "o módulo ligado na máquina não dá o direito");
  assert.deepEqual(vistaDoAdicional(E({ logado: false }), "fora", A, ESF).acoes.map((a) => a.acao), ["marketplace"]);
  const oferta = vistaDoAdicional(E(), "fora", A, ESF);
  assert.equal(oferta.selo.texto, "R$ 97/mês");
  assert.match(oferta.linha, /responde no esforço Baixo/); assert.match(oferta.linha, /à parte do plano \(o Pro não inclui\)/);
  assert.deepEqual(oferta.acoes.map((a) => [a.acao, a.rotulo]), [["assinar", "Assinar · R$ 97/mês"], ["conferir", "Já assinei: conferir"]]);
});

test("a página Módulos e o IPC: o cartão sai da tabela, e os arquivos e canais próprios saíram", () => {
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(pagina, /const ax = lugarDe\("meu-bot-anexos"\), fx = lugarDe\("meu-bot-fila"\), ex = lugarDe\("meu-bot-esforco"\), sx = lugarDe\("meu-bot-statusline"\);\n\s*const lista = \[ax, fx, ex, mx, sx, cx,/, "o cartão continua no lugar dele: depois do da Fila e antes do Mais contas");
  assert.doesNotMatch(pagina, /cartaoEsforco|esforcoAparece|deps\.esforco|EsforcoEstado/);
  const r = ler("src/renderer/renderer.ts");
  assert.doesNotMatch(r, /esforco-adicional|ligarEsforcoAdicional|estadoDoEsforco|aoMudarEsforco/);
  assert.match(r, /ligarEsforcoClaude\(\);/, "o botão do medidor continua no app");
  for (const arquivo of ["src/renderer/conversa/esforco-adicional.ts", "src/renderer/lib/esforco-adicional-core.ts"]) assert.equal(fs.existsSync(path.join(raiz, arquivo)), false, arquivo);
  const preload = ler("src/preload/preload.ts"), cliente = ler("src/main/ipc/client.ts");
  for (const canal of ["esforco:estado", "esforco:conferir", "esforco:assinar"]) { assert.equal(CLIENT_CHANNELS.includes(canal), false, canal); assert.equal(preload.includes(`"${canal}"`), false, canal); assert.equal(cliente.includes(`"${canal}"`), false, canal); }
  for (const canal of ["adicional:estado", "adicional:conferir", "adicional:assinar"]) assert.ok(CLIENT_CHANNELS.includes(canal), `${canal}: o caminho de todo adicional da tabela`);
  assert.doesNotMatch(ler("src/shared/ipc/conversa.ts"), /EsforcoEstado/);
  assert.doesNotMatch(ler("src/shared/esforco-claude.ts"), /SLUG_ESFORCO|direitoPelaOrigem/, "o slug e a origem do direito são da tabela dos adicionais");
});
