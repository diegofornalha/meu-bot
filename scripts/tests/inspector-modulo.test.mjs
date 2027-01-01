// O Inspector como módulo do app (decisão do dono, 29 dez 2026): sai o meu-bot-inspector-staging, e a página passa a
// valer em todo app da pessoa com lateral. No mesmo dia o cartão dele saiu da página Módulos: o módulo entra só pelo
// link, em Módulos › Meus módulos (shared/modulos-do-app.ts), e continua valendo só para quem tem o Controle externo.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import * as regra from "../../dist/shared/inspector-modulo.js";
import { MODULOS_DO_APP, MODULO_INSPECTOR, REPO_INSPECTOR, moduloDoAppEmAlguma, moduloDoAppNaMaquina } from "../../dist/shared/modulos-do-app.js";
const { inspectorDaFicha, inspectorLigado, ofereceInspector } = regra;
const require = createRequire(import.meta.url);
const { capsFor, parseFichaExterna, fichaEmbutida, registrarDerivado } = require("../../dist/main/app/variant-core.js");
const { normalizeSettings, defaultSettings } = require("../../dist/main/app/settings-normalize.js");
const { ERRO_INSPECTOR_DESLIGADO, ERRO_SEM_ADICIONAL, entradaDoControle, ficaDepoisDoInspector, paginasDoControle } = require("../../dist/main/controle-remoto/controle-remoto-core.js");
const { ERRO_MODULO_DESLIGADO, ERRO_PAROU_SUBINDO } = require("../../dist/main/inspector/inspector-core.js");
const { ADICIONAIS_DO_APP, regraDoModulo } = require("../../dist/shared/adicionais.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (f) => fs.readFileSync(path.join(raiz, f), "utf8");
const TUDO = { ligado: true, liberado: true };

test("quem aceita o módulo: o app da pessoa com lateral, no macOS; admin, Windows e app de uma página só, não", () => {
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

test("ligado: só com o módulo ligado E o adicional Controle externo; sem o módulo importado, não existe", () => {
  const c = capsFor("client", "1.0.0", "darwin");
  assert.equal(inspectorLigado(c, TUDO), true);
  assert.equal(inspectorLigado(c, { ligado: false, liberado: true }), false);
  assert.equal(inspectorLigado(c, { ligado: true, liberado: false }), false, "sem o adicional, a chave interna do Inspector seria um atalho para o controle externo");
  for (const e of [{ ligado: null, liberado: true }, { ligado: true, liberado: null }, { ligado: null, liberado: null }]) assert.equal(inspectorLigado(c, e), false, "o que ainda não chegou não liga nada");
  assert.equal(inspectorLigado(capsFor("admin", "1.0.0", "darwin"), TUDO), false);
  assert.equal(inspectorLigado(capsFor("client", "1.0.0", "win32"), TUDO), false);
  // O que o app guarda: as máquinas em que o módulo está ligado (quem escreve é o main, ao ler os módulos de cada uma).
  assert.deepEqual(defaultSettings().modulosDoAppHosts, {});
  assert.equal(moduloDoAppEmAlguma(normalizeSettings({}).modulosDoAppHosts, MODULO_INSPECTOR), false, "nasce sem o módulo");
  const guardado = normalizeSettings({ modulosDoAppHosts: { inspector: ["local"] } }).modulosDoAppHosts;
  assert.equal(moduloDoAppNaMaquina(guardado, MODULO_INSPECTOR, "local"), true);
  assert.equal(moduloDoAppNaMaquina(guardado, MODULO_INSPECTOR, "vm-1"), false, "a linha em Páginas é da janela da máquina que tem o módulo");
  // A chave antiga (o Ligar do cartão que saiu) não liga mais nada: quem a tinha importa o módulo pelo link.
  const antigo = normalizeSettings({ inspector: true });
  assert.equal("inspector" in antigo, false); assert.equal(moduloDoAppEmAlguma(antigo.modulosDoAppHosts, MODULO_INSPECTOR), false);
});

test("a ficha de um derivado que pede o Inspector o tem sempre, sem cartão (como era no app antigo)", () => {
  const daFicha = { ...capsFor("client", "1.0.0", "darwin"), inspector: true, paginaUnica: "inspector" };
  assert.equal(inspectorDaFicha(daFicha), true);
  assert.equal(ofereceInspector(daFicha), false, "não há o que ligar");
  assert.equal(inspectorLigado(daFicha, { ligado: false, liberado: false }), true);
  assert.equal(inspectorLigado({ ...daFicha, controleRemoto: false }, TUDO), false);
});

test("não há cartão do Inspector na página Módulos: ele entra só pelo link, em Meus módulos", () => {
  // Pedido do dono (29 dez 2026): "pode remover ele da lista Adicionais", "ele não deve aparecer mais lá".
  for (const sumiu of ["INSPECTOR", "cartaoInspector"]) assert.equal(sumiu in regra, false, `${sumiu} era o cartão`);
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.doesNotMatch(pagina, /cartaoDoInspector|deps\.inspector|mudarInspector/);
  assert.doesNotMatch(pagina, /instalarDe\(REPO_INSPECTOR\)|import \{[^}]*REPO_INSPECTOR/, "nenhum cartão o instala: é o link que a pessoa cola");
  assert.doesNotMatch(ler("src/renderer/renderer.ts"), /inspector: !ofereceInspector\(caps\)|mudarInspector/);
  // O módulo que se importa: o id do modulos.json do repositório dele é o que o app reconhece.
  assert.equal(MODULO_INSPECTOR, "inspector"); assert.equal(REPO_INSPECTOR, "https://github.com/meu-bot-modulos/meu-bot-inspector");
  assert.ok(MODULOS_DO_APP.some((m) => m.modulo === MODULO_INSPECTOR && m.repo === REPO_INSPECTOR));
});

test("o Inspector não volta para Módulos › Adicionais pela tabela dos adicionais com repositório", () => {
  // O dono repetiu no mesmo dia, com a Fila já nesse padrão: "Inspector não deve estar mais em Adicionais". Cada linha
  // de ADICIONAIS_DO_APP (shared/adicionais.ts) vira um cartão em Adicionais sozinha: a página lista todo recurso que
  // se diz adicional (modulos-page.ts › blocoAdicionais), e um recurso só pode se dizer adicional de um add-on dessa
  // tabela (recursos-core.ts › parseAdicional). O código do Inspector pode ir para o repositório dele; o cartão não volta.
  for (const r of ADICIONAIS_DO_APP) {
    assert.notEqual(r.modulo, MODULO_INSPECTOR, `${r.addon}: o módulo do Inspector não é de um adicional`);
    assert.notEqual(r.repo, REPO_INSPECTOR, `${r.addon}: o repositório do Inspector não é de um adicional`);
    assert.doesNotMatch(`${r.addon} ${r.recurso} ${r.slug}`, /inspector/i, "o Inspector não é um adicional com cartão");
  }
  assert.equal(regraDoModulo(MODULO_INSPECTOR), null);
  assert.match(ler("src/main/recursos/recursos-core.ts"), /const regra = regraDoAdicional\(a\["addon"\]\);/, "o manifesto de um recurso só cita add-on da tabela");
  // O bloco Adicionais da página: a função inteira, do nome até a chave que a fecha.
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  const ini = pagina.indexOf("  function blocoAdicionais()"), fim = pagina.indexOf("\n  }\n", ini);
  assert.ok(ini > 0 && fim > ini, "o bloco Adicionais da página foi achado");
  const bloco = pagina.slice(ini, fim);
  assert.match(bloco, /el\("h3", "", "Adicionais"\)/);
  assert.doesNotMatch(bloco, /inspector/i, "o bloco Adicionais não cita o Inspector");
});

test("o main obedece o módulo: abrir, anexar o <webview>, o pagina_abrir e o encerramento quando ele sai da última máquina", () => {
  const ligado = ler("src/main/inspector/ligado.ts");
  assert.match(ligado, /inspectorLigado\(caps\(\), \{ ligado: getInspectorModulo\(\), liberado: controleExternoLiberado\(\) \}\)/);
  assert.match(ler("src/main/ipc/client.ts"), /handleClient\("inspector:abrir", exigeCap\("controleRemoto", async \(\) => \{ if \(!inspectorLigadoAgora\(\)\) \{ pararInspector\(\); throw new Error\(ERRO_MODULO_DESLIGADO\); \} return abrirInspector\(\); \}\)\);/);
  assert.match(ERRO_MODULO_DESLIGADO, /importe o módulo Inspector pelo link, em Módulos › Meus módulos/);
  // No processo principal não há janela: vale o módulo ligado em alguma máquina deste app.
  assert.match(ler("src/main/app/settings.ts"), /export const getInspectorModulo = \(\): boolean => moduloDoAppEmAlguma\(file\.modulosDoAppHosts, MODULO_INSPECTOR\);/);
  const janelas = ler("src/main/app/windows.ts");
  assert.match(janelas, /if \(!inspectorLigadoAgora\(\) \|\| params\.src === undefined \|\| !urlInspectorPermitida\(params\.src\)\) \{ event\.preventDefault\(\); return; \}/);
  assert.match(janelas, /if \(inspectorLigadoAgora\(\) && guest\.session === session\.fromPartition\(PARTICAO_INSPECTOR\)\)/);
  assert.doesNotMatch(janelas, /caps\(\)\.inspector/);
  // O controle externo só lista e abre a página Inspector com o módulo ligado.
  assert.match(ler("src/main/controle-remoto/controle-remoto.ts"), /const inspector = \{ token: tokenInspector, ligado: inspectorLigadoAgora\(\) \};/);
  assert.match(ler("src/main/controle-remoto/controle-remoto.ts"), /caps: \{ \.\.\.caps\(\), semPaginas: semPaginasDoControle\(\), inspector: inspector\.ligado \}/);
  assert.match(ler("src/main/terminal/term-api.ts"), /paginasDoControle\(\{ \.\.\.caps\(\), inspector: inspectorLigadoAgora\(\) \}\)/);
  const c = capsFor("client", "1.0.0", "darwin");
  assert.equal(paginasDoControle({ ...c, inspector: false }).includes("inspector"), false);
  assert.equal(paginasDoControle({ ...c, inspector: true }).includes("inspector"), true);
  // O módulo saiu da última máquina (desligado ou removido): a interface encerra (o processo do npx, o arquivo de sessão e a chave dela).
  assert.match(ler("src/main/modulos/modulos-do-app.ts"), /if \(mudaram\.includes\(MODULO_INSPECTOR\) && !moduloDoAppEmAlguma\(mapa, MODULO_INSPECTOR\)\) pararInspector\(\);/);
  // E as configurações não aceitam mais a escolha antiga: quem liga e desliga é o módulo, em Meus módulos.
  const ipc = ler("src/main/ipc/shared.ts");
  assert.doesNotMatch(ipc, /u\.inspector|clean\.inspector|u\.cobrinha/);
});

const PESSOA = "p".repeat(64), CHAVE = "n".repeat(64), INTERNA = "i".repeat(64);
const pedido = (token, h = {}) => ({ method: "POST", url: "/mcp", headers: { host: "127.0.0.1:7830", authorization: `Bearer ${token}`, "content-type": "application/json", ...h } });

test("a chave do Inspector só entra com o módulo valendo: a conta perdeu o adicional (ou desligaram) com a interface de pé, ela é recusada", () => {
  const semAdicional = { ligado: true, token: PESSOA, liberado: false };
  const comAdicional = { ligado: true, token: PESSOA, liberado: true };
  // Valendo: entra como chave interna, sem depender de a pessoa ter ligado o controle externo dela.
  assert.deepEqual(entradaDoControle(pedido(CHAVE), 7830, comAdicional, "", "", { token: CHAVE, ligado: true }), { tipo: "interno" });
  assert.deepEqual(entradaDoControle(pedido(CHAVE), 7830, { ...comAdicional, ligado: false }, "", "", { token: CHAVE, ligado: true }), { tipo: "interno" });
  // A licença venceu (ou a conta saiu) com a interface de pé: a chave que está no arquivo de sessão não é o controle
  // externo sem o adicional. Recusa própria, sem cair na entrada da pessoa (que diria "token inválido").
  assert.deepEqual(entradaDoControle(pedido(CHAVE), 7830, semAdicional, "", "", { token: CHAVE, ligado: false }), { tipo: "recusa", status: 403, erro: ERRO_INSPECTOR_DESLIGADO });
  assert.deepEqual(entradaDoControle(pedido(CHAVE), 7830, { ...semAdicional, ligado: false }, "", "", { token: CHAVE, ligado: false }), { tipo: "recusa", status: 403, erro: ERRO_INSPECTOR_DESLIGADO });
  assert.match(ERRO_INSPECTOR_DESLIGADO, /módulo Inspector/);
  // Interface parada: a chave deixou de existir, e quem a copiou do arquivo é um token errado como outro qualquer.
  assert.equal(entradaDoControle(pedido(CHAVE), 7830, comAdicional, "", "", { token: "", ligado: true }).status, 401);
  assert.equal(entradaDoControle(pedido(CHAVE), 7830, comAdicional, "", "").status, 401, "sem dizer, não há chave do Inspector");
  assert.equal(entradaDoControle(pedido(""), 7830, comAdicional, "", "", { token: "", ligado: true }).status, 401, "chave vazia nunca casa com a ausência de chave");
  // As mesmas defesas da chave da pessoa (Host no loopback, só POST /mcp).
  assert.equal(entradaDoControle(pedido(CHAVE, { host: "evil.com:7830" }), 7830, comAdicional, "", "", { token: CHAVE, ligado: true }).tipo, "recusa");
  assert.equal(entradaDoControle({ ...pedido(CHAVE), url: "/outra" }, 7830, comAdicional, "", "", { token: CHAVE, ligado: true }).status, 404);
  // A chave interna da página própria de um derivado é outra: não vai para o disco e não depende do módulo.
  assert.deepEqual(entradaDoControle(pedido(INTERNA), 7830, semAdicional, "", INTERNA, { token: CHAVE, ligado: false }), { tipo: "interno" });
  // A chave da pessoa segue com o portão dela, com a interface de pé ou não.
  assert.deepEqual(entradaDoControle(pedido(PESSOA), 7830, semAdicional, "", "", { token: CHAVE, ligado: true }), { tipo: "recusa", status: 403, erro: ERRO_SEM_ADICIONAL });
  assert.deepEqual(entradaDoControle(pedido(PESSOA), 7830, comAdicional, "", "", { token: CHAVE, ligado: false }), { tipo: "pessoa" });
});

test("o GET de SSE do Inspector leva 405, e não o 401 do controle externo desligado: a interface conecta no app de quem nunca o ligou", () => {
  // O transporte streamable-http tenta um GET /mcp depois do initialize e só segue com POST se receber 405. Com o
  // controle externo da pessoa desligado (como nasce), a resposta era o 401 da entrada dela, e o Inspector parava em
  // "Re-authentication required" (visto com o MCP Inspector 2.13.0 de verdade em 29 dez 2026).
  const desligado = { ligado: false, token: PESSOA, liberado: true };
  const get = (token) => ({ ...pedido(token), method: "GET" });
  assert.deepEqual(entradaDoControle(get(CHAVE), 7830, desligado, "", "", { token: CHAVE, ligado: true }), { tipo: "recusa", status: 405, erro: "só POST (servidor sem sessão; GET/SSE não existe)" });
  assert.equal(entradaDoControle(get(CHAVE), 7830, { ...desligado, ligado: true }, "", "", { token: CHAVE, ligado: true }).status, 405, "com o controle da pessoa ligado, o mesmo 405 de sempre");
  assert.equal(entradaDoControle(get(INTERNA), 7830, desligado, "", INTERNA).status, 405, "a página própria de um derivado também recebe a recusa do próprio pedido");
  assert.equal(entradaDoControle(pedido(CHAVE, { "content-type": "text/plain" }), 7830, desligado, "", "", { token: CHAVE, ligado: true }).status, 415);
  assert.equal(entradaDoControle(pedido(CHAVE, { host: "evil.com:7830" }), 7830, desligado, "", "", { token: CHAVE, ligado: true }).status, 421);
  // Quem não traz a chave segue recebendo o "desligado": não fica sabendo que há uma chave interna valendo.
  for (const outra of ["x".repeat(64), PESSOA, ""]) assert.deepEqual(entradaDoControle(get(outra), 7830, desligado, "", INTERNA, { token: CHAVE, ligado: true }), { tipo: "recusa", status: 401, erro: "o controle externo está desligado neste app" }, outra.slice(0, 1));
  // Com o módulo sem valer, a chave da interface é 403 em qualquer pedido, o GET inclusive.
  assert.deepEqual(entradaDoControle(get(CHAVE), 7830, desligado, "", "", { token: CHAVE, ligado: false }), { tipo: "recusa", status: 403, erro: ERRO_INSPECTOR_DESLIGADO });
});

test("o main encerra a interface quando o módulo deixa de valer: no pedido que bate no portão, na mudança da conta e em toda subida que não termina no ar", () => {
  const cr = ler("src/main/controle-remoto/controle-remoto.ts");
  // O portão, a cada pedido: lê o módulo agora, decide a entrada e, com a interface de pé sem o módulo valer, a encerra.
  assert.match(cr, /const inspector = \{ token: tokenInspector, ligado: inspectorLigadoAgora\(\) \};\n\s+const entrada = entradaDoControle\(req, portaAtiva, c, tokenSuporte, tokenInterno, inspector\);\n\s+if \(inspector\.token !== "" && !inspector\.ligado\) \{ try \{ aoPerderInspector\?\.\(\); \}/);
  // A chave é só do Inspector, nasce com a interface e some com ela; o servidor não fica de pé só por ela.
  assert.match(cr, /export async function abrirParaOInspector\(aoPerder: \(\) => void\)[^\n]+\n\s+if \(tokenInspector === ""\) tokenInspector = gerarToken\(\);\n\s+aoPerderInspector = aoPerder;/);
  assert.match(cr, /export function fecharParaOInspector\(\): void \{\n\s+if \(tokenInspector === ""\) return;\n\s+tokenInspector = ""; aoPerderInspector = null;\n\s+descerSemInspector\(\);\n\}/);
  assert.match(cr, /if \(!ficaDepoisDoInspector\(getControleRemoto\(\)\.ligado, caps\(\)\.controleRemoto, tokenSuporte !== "", tokenInterno !== ""\)\) stopControleRemoto\(\);/);
  assert.equal(ficaDepoisDoInspector(false, true, false, false), false, "só o Inspector o segurava: o servidor desce");
  assert.equal(ficaDepoisDoInspector(true, true, false, false), true, "a pessoa ligou o controle externo dela");
  assert.equal(ficaDepoisDoInspector(true, false, false, false), false, "chave gravada num app sem o controle externo não segura a porta");
  assert.equal(ficaDepoisDoInspector(false, true, true, false), true, "o suporte está aberto");
  assert.equal(ficaDepoisDoInspector(false, true, false, true), true, "a página própria de um derivado pediu a chave interna");

  const ins = ler("src/main/inspector/inspector.ts");
  assert.doesNotMatch(ins, /abrirParaUsoInterno/, "a chave do Inspector não é a interna dos derivados");
  assert.match(ins, /try \{ return await abrirParaOInspector\(pararInspector\); \}/);
  // Parar é sempre o conjunto: o processo (no ar ou subindo), o arquivo de sessão e a chave.
  assert.match(ins, /export function pararInspector\(\): void \{ paradas\+\+; derrubar\(\); fecharParaOInspector\(\); \}/);
  assert.match(ins, /function derrubar\(\): void \{\n\s+if \(nascendo !== null\) \{ matar\(nascendo\); nascendo = null; \}\n\s+if \(vivo !== null\) \{ matar\(vivo\.child\); vivo = null;[^\n]+\n\s+apagarSessao\(\);\n\}/);
  // A interface que cai sozinha não deixa a chave valendo.
  assert.match(ins, /if \(vivo\?\.child === child\) \{ vivo = null; apagarSessao\(\); fecharParaOInspector\(\);/);
  // Não sobe com o módulo sem valer, e a subida que não termina no ar (ou é parada no meio) não deixa nada para trás.
  assert.match(ins, /if \(!inspectorLigadoAgora\(\)\) return \{ ok: false, erro: ERRO_MODULO_DESLIGADO \};/);
  assert.match(ins, /\.then\(\(r\) => \{ if \(!r\.ok\) pararInspector\(\); return r; \}\)/);
  assert.equal(ins.match(/if \(vez !== paradas\) return \{ ok: false, erro: ERRO_PAROU_SUBINDO \};/g)?.length, 2, "confere depois de cada espera, antes de gravar o arquivo de sessão");
  assert.match(ins, /if \(decidido \|\| vez !== paradas\) return;/);
  assert.match(ERRO_PAROU_SUBINDO, /desligado enquanto subia/); assert.match(ERRO_PAROU_SUBINDO, /Meus módulos/);
  // A conta mudou (saiu, a licença foi relida): confere na hora, sem esperar um pedido.
  assert.match(ins, /export function pararInspectorSemAcesso\(\): void \{\n\s+if \(\(vivo !== null \|\| nascendo !== null \|\| subindo !== null\) && !inspectorLigadoAgora\(\)\) pararInspector\(\);\n\}/);
  const main = ler("src/main/main.ts");
  assert.match(main, /\n\s+limparSessaoAntiga\(\);\n\s+aoMudarConta\(pararInspectorSemAcesso\);/, "em todo app: o módulo existe sem a capacidade da ficha");
  const conta = ler("src/main/conta/conta.ts");
  assert.match(conta, /export function aoMudarConta\(cb: \(\) => void\): void \{ ouvintesMudanca\.add\(cb\); \}/);
  const avisar = conta.slice(conta.indexOf("const avisar = (): ContaView => {"), conta.indexOf("export const contaEntrada"));
  assert.match(avisar, /for \(const cb of ouvintesMudanca\) \{ try \{ cb\(\); \}/, "toda mudança da conta guardada avisa");
});

test("a janela: a linha em Páginas segue o módulo ligado na máquina dela, e a conta", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /const ligado = inspectorLigado\(caps, escolhaDoInspector\(\)\);/);
  assert.match(r, /linha\.hidden = !ligado;/);
  assert.match(r, /ligado: settings === null \? null : moduloDoAppNaMaquina\(settings\.modulosDoApp, MODULO_INSPECTOR, windowHost\)/);
  // Importar, ligar, desligar ou remover o módulo chega pelo settings:changed, que o main manda ao anotar a máquina.
  assert.match(r, /const inspectorMudou = settings !== null && moduloDoAppNaMaquina\(settings\.modulosDoApp, MODULO_INSPECTOR, windowHost\) !== moduloDoAppNaMaquina\(view\.modulosDoApp, MODULO_INSPECTOR, windowHost\);/);
  assert.match(r, /if \(inspectorMudou\) sincronizarInspector\(\);/);
  assert.match(r, /aoMudarControleExterno\(sincronizarInspector\);/, "a conta ganhar ou perder o adicional muda a linha");
  assert.doesNotMatch(r, /caps\.inspector &&/, "a página não é mais montada pela capacidade do produto");
});

test("o app à parte não é mais empacotado nem publicado: sem atalho, sem ícone e fora da lista da release", () => {
  const pkg = JSON.parse(ler("package.json"));
  assert.equal(Object.keys(pkg.scripts).some((s) => /inspector/.test(s)), false);
  for (const f of ["assets/icon-inspector-staging.icns", "assets/icon-inspector-staging.svg"]) assert.equal(fs.existsSync(path.join(raiz, f)), false, f);
  assert.match(ler("scripts/release-auto.mjs"), /const STAGING_APPS = \["meu-bot-staging"\];/);
  // O nome segue na auditoria, para as linhas antigas do registro continuarem legíveis.
  assert.match(ler("src/main/auditoria/auditoria-core.ts"), /"meu-bot-inspector-staging"/);
});
