// O medidor de esforço do Claude como adicional (add-on meu-bot-esforco): ver e escolher o nível é um produto à parte.
// Quem não o tem não vê o botão (sem cadeado) e todo turno vai em Baixo, esteja ele à venda ou não. Quem o tem começa
// no nível da conta dela: Máximo no super admin, Baixo nas outras, até escolher outro nível (ou o Padrão).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const regra = require("../../dist/shared/esforco-claude.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const be = require("../../backend-colima/licenca.js");
const noBackend = require("../../backend-colima/esforco-claude.js");
const { normalizeSettings } = require("../../dist/main/app/settings-normalize.js");
const janela = await import("../../dist/renderer/lib/esforco-adicional-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const OFERTA = { rotulo: "Esforço do Claude", centavos: 9700, slug: "esforco-do-claude" };
const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, logado: true, aVenda: OFERTA, ...o });
const SUPER = estado({ liberado: true, ligado: true, incluido: true, aVenda: null }), ASSINANTE = estado({ liberado: true, ligado: true });
const GUARDADAS = [null, "padrao", "low", "medium", "high", "xhigh", "max"];

test("o add-on existe no app e na cópia do backend, e o Pro não o inclui", () => {
  assert.equal(regra.ADDON_ESFORCO, "meu-bot-esforco");
  const a = ADDONS.find((x) => x.nome === regra.ADDON_ESFORCO);
  assert.ok(a !== undefined && a.rotulo === "Esforço do Claude" && !a.modulos && !a.semLicenca);
  assert.match(a.descricao, /O Pro NÃO o inclui/);
  assert.deepEqual(be.parseProdutos([regra.ADDON_ESFORCO]), [regra.ADDON_ESFORCO]);
});

test("a trava não depende da venda: só quem tem o adicional, ou é super admin, fica sem ela", () => {
  assert.equal(regra.soComOEsforco(estado()), true);
  assert.equal(regra.soComOEsforco(estado({ aVenda: null })), true, "fora de venda também: antes da venda só o super admin e a cortesia têm o medidor");
  assert.equal(regra.soComOEsforco(ASSINANTE), false, "assinou, ou ganhou a cortesia");
  assert.equal(regra.soComOEsforco(SUPER), false, "super admin");
  assert.equal(regra.soComOEsforco(null), true, "sem o estado lido o direito não está provado: o medidor não aparece");
  assert.deepEqual(regra.direitoPelaOrigem("super"), { liberado: true, incluido: true });
  assert.deepEqual(regra.direitoPelaOrigem("adicional"), { liberado: true, incluido: false });
  assert.deepEqual(regra.direitoPelaOrigem(null), { liberado: false, incluido: false });
});

test("o turno: sem o adicional vai em Baixo, à venda ou não, qualquer que seja a escolha guardada", () => {
  assert.equal(regra.ESFORCO_SEM_ADICIONAL, "low");
  for (const [nome, e] of [["à venda", estado()], ["fora de venda", estado({ aVenda: null })], ["sem conta", estado({ logado: false, aVenda: null })], ["sem o estado", null]])
    for (const guardada of GUARDADAS) assert.equal(regra.esforcoDoTurno(e, guardada), "low", `${nome}, guardada ${guardada}`);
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

test("o main aplica o nível na conversa e na pergunta ao lado, pelo mesmo caminho", () => {
  assert.match(ler("src/main/maquina/backend.ts"), /const esforcoClaude = await esforcoParaOTurno\(host\);/);
  assert.match(ler("src/main/conversa/lateral.ts"), /const esforco = await esforcoParaOTurno\(conv\.host\);/);
  for (const arq of ["src/main/maquina/backend.ts", "src/main/conversa/lateral.ts"]) assert.doesNotMatch(ler(arq), /getClaudeEffort/, `${arq}: a escolha crua não vai mais direto para o cabeçalho`);
  const m = ler("src/main/conversa/esforco-adicional.ts");
  assert.match(m, /contaView\(\)\.conta\?\.licenca\.semPrazo === true \? "super" :/, "o super admin sempre tem");
  assert.match(m, /if \(pelaConta !== null\) return esforcoDoTurno\(direitoPelaOrigem\(pelaConta\), guardada\);/, "quem tem o direito pela conta não espera a rede");
  assert.match(m, /return esforcoDoTurno\(direitoPelaOrigem\(tem \? "adicional" : null\), guardada\);/);
  assert.doesNotMatch(m, /proOk|testeOk|assertAcesso/, "o Pro e o teste grátis não liberam");
  assert.match(m, /setTimeout\(\(\) => ok\(null\), ESPERA_DO_TURNO_MS\)/, "o turno não fica esperando a rede");
  assert.match(m, /tem = novo \?\? sabido\?\.tem \?\? false;/, "máquina sem resposta e nada sabido dela: o direito não está provado, e o turno vai em Baixo");
  assert.doesNotMatch(m, /aVenda [!=]== null/, "a trava não olha se o adicional está à venda");
  assert.match(m, /pelaConta !== null \? \[pelaConta, null\]/, "o medidor de quem tem o direito pela conta não espera o catálogo");
});

test("a janela: sem o adicional o botão some (sem cadeado), e volta quando o estado muda", () => {
  const b = ler("src/renderer/conversa/esforco-claude.ts");
  assert.match(b, /!ehPerfilClaude\(tab\.model\) \|\| soComOEsforco\(estadoDoEsforco\(\)\) \? \[\] :/);
  assert.match(b, /aoMudarEsforco\(paintEsforcoClaude\);/);
  assert.match(b, /wrap\(\)\.hidden = niveis\.length === 0;/, "sem níveis, o botão inteiro some: não há versão travada dele");
  assert.match(b, /return e === null \? null : escolhaQueVale\(e, ctx\.settings\?\.claudeEffortForHost \?\? null\);/, "o medidor mostra o nível que vale, não só o guardado");
  assert.match(b, /setSettings\(\{ claudeEffortForHost: nivel \?\? ESFORCO_PADRAO \}\)/, "escolher Padrão guarda a escolha: ela não volta ao nível inicial");
});

test("cartão de Módulos: ligado para quem tem, a oferta onde está à venda, e nada para quem não tem antes da venda", () => {
  const sup = janela.cartaoEsforco(SUPER);
  assert.equal(sup.selo.texto, "Ligado"); assert.match(sup.linha, /^Incluído na sua conta de super admin\./); assert.deepEqual(sup.acoes, []);
  assert.equal(sup.caminho.endsWith("esforco-do-claude"), true, "sem a oferta do catálogo, o caminho do Marketplace é o do produto");
  assert.match(janela.cartaoEsforco(ASSINANTE).linha, /^Assinado na sua conta\./);
  assert.equal(janela.cartaoEsforco(estado({ aVenda: null })), null, "sem o adicional e fora de venda, o cartão não aparece");
  assert.equal(janela.cartaoEsforco(estado({ aVenda: null, logado: false })), null);
  assert.doesNotMatch(ler("src/renderer/lib/esforco-adicional-core.ts"), /liberado para todos/, "não há mais a fase de todo mundo com o medidor");
  const semConta = janela.cartaoEsforco(estado({ logado: false }));
  assert.deepEqual(semConta.acoes.map((a) => a.acao), ["marketplace"]);
  const oferta = janela.cartaoEsforco(estado());
  assert.equal(oferta.selo.texto, "R$ 97/mês");
  assert.match(oferta.linha, /responde no esforço Baixo/); assert.match(oferta.linha, /o Pro não inclui/);
  assert.deepEqual(oferta.acoes.map((a) => [a.acao, a.rotulo]), [["assinar", "Assinar · R$ 97/mês"], ["conferir", "Já assinei: conferir"]]);
});

test("a página Módulos e os canais do IPC conhecem o adicional", () => {
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(pagina, /novoAdicional\("Esforço do Claude", "sparkles", "modulo-cartao-esforco", DESCRICAO_ESFORCO, \(e\) => cartaoEsforco\(e\)!, deps\.esforco\)/);
  assert.match(pagina, /const esforcoAparece = \(\): boolean => \{ const e = deps\.esforco\?\.estado\(\) \?\? null; return e !== null && cartaoEsforco\(e\) !== null; \};/);
  assert.match(pagina, /const lista = \[ax, fx, esforcoAparece\(\) \? ex : null, mx,/, "o cartão só entra na lista quando tem o que mostrar");
  const politica = ler("src/main/ipc/ipc-policy.ts"), preload = ler("src/preload/preload.ts"), cliente = ler("src/main/ipc/client.ts");
  for (const canal of ["esforco:estado", "esforco:conferir", "esforco:assinar"]) { assert.ok(politica.includes(`"${canal}"`), canal); assert.ok(preload.includes(`"${canal}"`), canal); assert.ok(cliente.includes(`handleClient("${canal}"`), canal); }
});
