// O medidor de esforço do Claude como adicional (add-on meu-bot-esforco): ver e escolher o nível é um produto à parte.
// Onde ele está à venda, quem não o tem não vê o botão (sem cadeado) e todo turno vai em Baixo.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const regra = require("../../dist/shared/esforco-claude.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const be = require("../../backend-colima/licenca.js");
const janela = await import("../../dist/renderer/lib/esforco-adicional-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const OFERTA = { rotulo: "Esforço do Claude", centavos: 9700, slug: "esforco-do-claude" };
const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, logado: true, aVenda: OFERTA, ...o });

test("o add-on existe no app e na cópia do backend, e o Pro não o inclui", () => {
  assert.equal(regra.ADDON_ESFORCO, "meu-bot-esforco");
  const a = ADDONS.find((x) => x.nome === regra.ADDON_ESFORCO);
  assert.ok(a !== undefined && a.rotulo === "Esforço do Claude" && !a.modulos && !a.semLicenca);
  assert.match(a.descricao, /O Pro NÃO o inclui/);
  assert.deepEqual(be.parseProdutos([regra.ADDON_ESFORCO]), [regra.ADDON_ESFORCO]);
});

test("a trava só existe onde o adicional está à venda e a pessoa não o tem", () => {
  assert.equal(regra.soComOEsforco(estado()), true);
  assert.equal(regra.soComOEsforco(estado({ liberado: true })), false, "assinou, ou é super admin");
  assert.equal(regra.soComOEsforco(estado({ aVenda: null })), false, "fora de venda, ou catálogo sem resposta: como antes");
  assert.equal(regra.soComOEsforco(null), false, "sem o estado ainda, não se tira nada de ninguém");
});

test("o turno: sem o adicional vai em Baixo, qualquer que seja a escolha guardada; com ele, vai a escolha", () => {
  assert.equal(regra.ESFORCO_SEM_ADICIONAL, "low");
  for (const escolha of [null, "low", "medium", "high", "xhigh", "max"]) assert.equal(regra.esforcoDoTurno(estado(), escolha), "low", `sem o adicional, escolha ${escolha}`);
  assert.equal(regra.esforcoDoTurno(estado({ liberado: true }), "max"), "max");
  assert.equal(regra.esforcoDoTurno(estado({ liberado: true }), null), null, "com o adicional, Padrão segue sem o cabeçalho");
  assert.equal(regra.esforcoDoTurno(estado({ aVenda: null }), "xhigh"), "xhigh", "fora de venda: a escolha de sempre");
  assert.equal(regra.esforcoDoTurno(estado({ aVenda: null }), null), null);
  assert.equal(regra.esforcoDoTurno(null, "high"), "high");
});

test("o main aplica o nível na conversa e na pergunta ao lado, pelo mesmo caminho", () => {
  assert.match(ler("src/main/maquina/backend.ts"), /const esforcoClaude = await esforcoParaOTurno\(host\);/);
  assert.match(ler("src/main/conversa/lateral.ts"), /const esforco = await esforcoParaOTurno\(conv\.host\);/);
  for (const arq of ["src/main/maquina/backend.ts", "src/main/conversa/lateral.ts"]) assert.doesNotMatch(ler(arq), /getClaudeEffort/, `${arq}: a escolha crua não vai mais direto para o cabeçalho`);
  const m = ler("src/main/conversa/esforco-adicional.ts");
  assert.match(m, /return esforcoDoTurno\(estado, getClaudeEffort\(host\)\);/);
  assert.match(m, /if \(contaView\(\)\.conta\?\.licenca\.semPrazo === true\) return "super";/, "o super admin sempre tem");
  assert.doesNotMatch(m, /proOk|testeOk|assertAcesso/, "o Pro e o teste grátis não liberam");
  assert.match(m, /setTimeout\(\(\) => ok\(null\), ESPERA_DO_TURNO_MS\)/, "o turno não fica esperando a rede");
});

test("a janela: sem o adicional o botão some (sem cadeado), e volta quando o estado muda", () => {
  const b = ler("src/renderer/conversa/esforco-claude.ts");
  assert.match(b, /!ehPerfilClaude\(tab\.model\) \|\| soComOEsforco\(estadoDoEsforco\(\)\) \? \[\] :/);
  assert.match(b, /aoMudarEsforco\(paintEsforcoClaude\);/);
  assert.match(b, /wrap\(\)\.hidden = niveis\.length === 0;/, "sem níveis, o botão inteiro some: não há versão travada dele");
});

test("cartão de Módulos: liberado, ainda sem venda, sem conta e a oferta", () => {
  const sup = janela.cartaoEsforco(estado({ liberado: true, ligado: true, incluido: true }));
  assert.equal(sup.selo.texto, "Ligado"); assert.match(sup.linha, /^Incluído na sua conta de super admin\./); assert.deepEqual(sup.acoes, []);
  assert.match(janela.cartaoEsforco(estado({ liberado: true, ligado: true })).linha, /^Assinado na sua conta\./);
  const fora = janela.cartaoEsforco(estado({ aVenda: null }));
  assert.equal(fora.selo.texto, "Liberado"); assert.match(fora.linha, /^Por enquanto, liberado para todos\./); assert.equal(fora.caminho.endsWith("esforco-do-claude"), true);
  const semConta = janela.cartaoEsforco(estado({ logado: false }));
  assert.deepEqual(semConta.acoes.map((a) => a.acao), ["marketplace"]);
  const oferta = janela.cartaoEsforco(estado());
  assert.equal(oferta.selo.texto, "R$ 97/mês");
  assert.match(oferta.linha, /responde no esforço Baixo/); assert.match(oferta.linha, /o Pro não inclui/);
  assert.deepEqual(oferta.acoes.map((a) => [a.acao, a.rotulo]), [["assinar", "Assinar · R$ 97/mês"], ["conferir", "Já assinei: conferir"]]);
});

test("a página Módulos e os canais do IPC conhecem o adicional", () => {
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /novoAdicional\("Esforço do Claude", "sparkles", "modulo-cartao-esforco", DESCRICAO_ESFORCO, cartaoEsforco, deps\.esforco\)/);
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /const lista = \[ax, fx, ex, mx,/);
  const politica = ler("src/main/ipc/ipc-policy.ts"), preload = ler("src/preload/preload.ts"), cliente = ler("src/main/ipc/client.ts");
  for (const canal of ["esforco:estado", "esforco:conferir", "esforco:assinar"]) { assert.ok(politica.includes(`"${canal}"`), canal); assert.ok(preload.includes(`"${canal}"`), canal); assert.ok(cliente.includes(`handleClient("${canal}"`), canal); }
});
