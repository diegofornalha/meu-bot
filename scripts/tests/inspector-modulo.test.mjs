// O Inspector como módulo do app (decisão do dono, 29 dez 2026): sai o meu-bot-inspector-staging, entra o cartão
// "Inspector" na página Módulos (bloco Adicionais, ao lado do Controle externo, de que ele depende).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { INSPECTOR, cartaoInspector, inspectorDaFicha, inspectorLigado, ofereceInspector } from "../../dist/shared/inspector-modulo.js";
const require = createRequire(import.meta.url);
const { capsFor, parseFichaExterna, fichaEmbutida, registrarDerivado } = require("../../dist/main/app/variant-core.js");
const { normalizeSettings, defaultSettings } = require("../../dist/main/app/settings-normalize.js");
const { paginasDoControle } = require("../../dist/main/controle-remoto/controle-remoto-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (f) => fs.readFileSync(path.join(raiz, f), "utf8");
const TUDO = { ligado: true, liberado: true };

test("quem oferece o módulo: o app da pessoa com lateral, no macOS; admin, Windows e app de uma página só, não", () => {
  for (const v of ["client", "client-staging"]) assert.equal(ofereceInspector(capsFor(v, "1.0.0", "darwin")), true, v);
  for (const v of ["admin", "admin-mac"]) assert.equal(ofereceInspector(capsFor(v, "1.0.0", "darwin")), false, v);
  assert.equal(ofereceInspector(capsFor("client", "1.0.0", "win32")), false, "a interface sobe pelo npx deste computador: só provado fora do Windows");
  const mac = capsFor("client", "1.0.0", "darwin");
  assert.equal(ofereceInspector({ ...mac, paginaUnica: "modulos" }), false, "sem lateral não há onde pôr a linha");
  assert.equal(ofereceInspector({ ...mac, controleRemoto: false }), false, "sem o controle externo neste app o Inspector não tem com quem falar");
  // Um derivado comum (o Compartilhado) é um app da pessoa: oferece como o meu-bot.
  const ficha = { nome: "meu-bot-vendas-staging", bundleId: "local.meu-bot-vendas.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840 };
  assert.equal(parseFichaExterna(ficha).ok, true, parseFichaExterna(ficha).erro);
  try { registrarDerivado(fichaEmbutida(ficha)); assert.equal(ofereceInspector(capsFor("derivado", "1.0.0", "darwin")), true); } finally { registrarDerivado(null); }
});

test("ligado: só com a escolha da pessoa E o adicional Controle externo; nasce desligado", () => {
  const c = capsFor("client", "1.0.0", "darwin");
  assert.equal(inspectorLigado(c, TUDO), true);
  assert.equal(inspectorLigado(c, { ligado: false, liberado: true }), false);
  assert.equal(inspectorLigado(c, { ligado: true, liberado: false }), false, "sem o adicional, a chave interna do Inspector seria um atalho para o controle externo");
  for (const e of [{ ligado: null, liberado: true }, { ligado: true, liberado: null }, { ligado: null, liberado: null }]) assert.equal(inspectorLigado(c, e), false, "o que ainda não chegou não liga nada");
  assert.equal(inspectorLigado(capsFor("admin", "1.0.0", "darwin"), TUDO), false);
  assert.equal(inspectorLigado(capsFor("client", "1.0.0", "win32"), TUDO), false);
  // A configuração: desligado até a pessoa ligar; só `true` liga.
  assert.equal(defaultSettings().inspector, false);
  assert.equal(normalizeSettings({}).inspector, false);
  assert.equal(normalizeSettings({ inspector: true }).inspector, true);
  assert.equal(normalizeSettings({ inspector: "sim" }).inspector, false);
});

test("a ficha de um derivado que pede o Inspector o tem sempre, sem cartão (como era no app antigo)", () => {
  const daFicha = { ...capsFor("client", "1.0.0", "darwin"), inspector: true, paginaUnica: "inspector" };
  assert.equal(inspectorDaFicha(daFicha), true);
  assert.equal(ofereceInspector(daFicha), false, "não há o que ligar");
  assert.equal(inspectorLigado(daFicha, { ligado: false, liberado: false }), true);
  assert.equal(inspectorLigado({ ...daFicha, controleRemoto: false }, TUDO), false);
});

test("o cartão: conferindo, sem o adicional (sem botão), desligado (Ligar) e ligado (Desligar e Abrir)", () => {
  assert.deepEqual(cartaoInspector({ ligado: false, liberado: null }).acao, null);
  const sem = cartaoInspector({ ligado: true, liberado: false });
  assert.equal(sem.acao, null, "sem o adicional não há Ligar, nem com a escolha gravada de antes"); assert.equal(sem.abrir, false);
  assert.match(sem.linha, /adicional Controle externo \(MCP\).*ou com o Pro/);
  const desligado = cartaoInspector({ ligado: false, liberado: true });
  assert.deepEqual([desligado.selo.texto, desligado.acao, desligado.abrir], ["Desligado", { rotulo: "Ligar", ligar: true }, false]);
  const ligado = cartaoInspector(TUDO);
  assert.deepEqual([ligado.selo.texto, ligado.selo.classe, ligado.acao, ligado.abrir], ["Ligado", "pill-on", { rotulo: "Desligar", ligar: false }, true]);
  assert.match(ligado.linha, /Páginas/);
  assert.equal(INSPECTOR.rotulo, "Inspector");
});

test("o main obedece o módulo: abrir, anexar o <webview>, o pagina_abrir e o encerramento ao desligar", () => {
  const ligado = ler("src/main/inspector/ligado.ts");
  assert.match(ligado, /inspectorLigado\(caps\(\), \{ ligado: getInspectorModulo\(\), liberado: controleExternoLiberado\(\) \}\)/);
  assert.match(ler("src/main/ipc/client.ts"), /handleClient\("inspector:abrir", exigeCap\("controleRemoto", async \(\) => \{ if \(!inspectorLigadoAgora\(\)\) throw/);
  const janelas = ler("src/main/app/windows.ts");
  assert.match(janelas, /if \(!inspectorLigadoAgora\(\) \|\| params\.src === undefined \|\| !urlInspectorPermitida\(params\.src\)\) \{ event\.preventDefault\(\); return; \}/);
  assert.match(janelas, /if \(inspectorLigadoAgora\(\) && guest\.session === session\.fromPartition\(PARTICAO_INSPECTOR\)\)/);
  assert.doesNotMatch(janelas, /caps\(\)\.inspector/);
  // O controle externo só lista e abre a página Inspector com o módulo ligado.
  assert.match(ler("src/main/controle-remoto/controle-remoto.ts"), /caps: \{ \.\.\.caps\(\), semPaginas: semPaginasDoControle\(\), inspector: inspectorLigadoAgora\(\) \}/);
  assert.match(ler("src/main/terminal/term-api.ts"), /paginasDoControle\(\{ \.\.\.caps\(\), inspector: inspectorLigadoAgora\(\) \}\)/);
  const c = capsFor("client", "1.0.0", "darwin");
  assert.equal(paginasDoControle({ ...c, inspector: false }).includes("inspector"), false);
  assert.equal(paginasDoControle({ ...c, inspector: true }).includes("inspector"), true);
  // Desligar o módulo encerra a interface (o processo do npx e o arquivo de sessão com a chave interna).
  assert.match(ler("src/main/ipc/shared.ts"), /if \(clean\.inspector === false\) pararInspector\(\);/);
});

test("a janela: a linha em Páginas segue o módulo, e o cartão fica em Adicionais, logo depois do Controle externo", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /const ligado = inspectorLigado\(caps, escolhaDoInspector\(\)\);/);
  assert.match(r, /linha\.hidden = !ligado;/);
  assert.match(r, /if \(inspectorMudou\) \{ sincronizarInspector\(\); modulosPage\?\.repintarLista\(\); \}/);
  assert.match(r, /aoMudarControleExterno\(sincronizarInspector\);/, "a conta ganhar ou perder o adicional muda a linha");
  assert.match(r, /inspector: !ofereceInspector\(caps\) \? null : \{/);
  assert.doesNotMatch(r, /caps\.inspector &&/, "a página não é mais montada pela capacidade do produto");
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(pagina, /if \(a === cx && deps\.inspector !== null\) grade\.append\(cartaoDoInspector\(deps\.inspector\)\);/);
});

test("o app à parte não é mais empacotado nem publicado: sem atalho, sem ícone e fora da lista da release", () => {
  const pkg = JSON.parse(ler("package.json"));
  assert.equal(Object.keys(pkg.scripts).some((s) => /inspector/.test(s)), false);
  for (const f of ["assets/icon-inspector-staging.icns", "assets/icon-inspector-staging.svg"]) assert.equal(fs.existsSync(path.join(raiz, f)), false, f);
  assert.match(ler("scripts/release-auto.mjs"), /const STAGING_APPS = \["meu-bot-staging"\];/);
  // O nome segue na auditoria, para as linhas antigas do registro continuarem legíveis.
  assert.match(ler("src/main/auditoria/auditoria-core.ts"), /"meu-bot-inspector-staging"/);
});
