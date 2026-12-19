// App enxuto de um derivado: `soEsteMac` (abrir o app vai direto a Este Mac, ou só ao login) e `paginaUnica` (a
// janela é uma página só). Aqui, as duas decisões puras: para onde vai uma abertura e quais páginas podem abrir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { paginaPermitida, paginaFecha, produtoSoDoApp, listasDoApp, contaDoClaudeTravada, SO_SUPER_TIRA_CONTA } from "../../dist/renderer/lib/pagina-unica.js";
import { cartoesDeConta } from "../../dist/renderer/lib/contas-claude.js";
const { aberturaSoEsteMac, hostsDoSeletor } = createRequire(import.meta.url)("../../dist/main/maquina/so-este-mac-core.js");

const abertura = (o) => aberturaSoEsteMac({ soEsteMac: true, hostLocal: true, contaEntrada: true, host: null, hostLocalNome: "local", ...o });

test("abertura sem soEsteMac (todo app da tabela) ou sem Este Mac (Windows): a regra de sempre, o seletor decide", () => {
  for (const contaEntrada of [true, false]) for (const host of [null, "local", "vps-1"]) {
    assert.deepEqual(abertura({ soEsteMac: false, contaEntrada, host }), { destino: "seletor" });
    assert.deepEqual(abertura({ hostLocal: false, contaEntrada, host }), { destino: "seletor" });
  }
});

test("abertura soEsteMac sem a conta entrada: só o login (nunca a lista), venha de onde vier", () => {
  for (const host of [null, "local", "vps-1"]) assert.deepEqual(abertura({ contaEntrada: false, host }), { destino: "login" });
});

test("abertura soEsteMac com a conta entrada: direto Este Mac; atalho de outra máquina também, e ele fica dito para o log", () => {
  assert.deepEqual(abertura({}), { destino: "este-mac", ignorado: null });
  assert.deepEqual(abertura({ host: "local" }), { destino: "este-mac", ignorado: null });
  assert.deepEqual(abertura({ host: "vps-1" }), { destino: "este-mac", ignorado: "vps-1" });
});

test("página única: só ela e, na Módulos, a página de cada módulo; sem página única, tudo abre", () => {
  for (const id of ["modulos", "tutoriais", "acervo", "navegador", "term-1", "tut-crm", "modulo-sendfy", "vazia-1", "extensao"]) assert.equal(paginaPermitida(null, id), true, id);
  assert.equal(paginaPermitida("modulos", "modulos"), true);
  assert.equal(paginaPermitida("modulos", "modulo-sendfy"), true, "o botão Abrir de um módulo leva à página dele");
  for (const id of ["tutoriais", "acervo", "navegador", "term-1", "tut-crm", "vazia-1", "extensao", "inspector", "conta-google", "gmail", "computador", "modulo-", "modulo-a b"]) assert.equal(paginaPermitida("modulos", id), false, id);
  assert.equal(paginaPermitida("extensao", "extensao"), true);
  assert.equal(paginaPermitida("extensao", "modulo-sendfy"), false, "só a Módulos abre páginas de módulo");
  assert.equal(paginaPermitida("inspector", "inspector"), true);
  assert.equal(paginaPermitida("inspector", "modulos"), false);
});

test("página única: ela não fecha; a de um módulo fecha (e a frente volta a ela)", () => {
  assert.equal(paginaFecha("modulos", "modulos"), false);
  assert.equal(paginaFecha("modulos", "modulo-sendfy"), true);
  assert.equal(paginaFecha(null, "modulos"), true);
});

test("Módulos de um app de página única com produto fixo: só os módulos dele; nos outros apps, tudo como sempre", () => {
  // Quem filtra: o app de um produto só (página única ou máquina fixa) que tem produto de módulos fixo.
  assert.equal(produtoSoDoApp({ paginaUnica: "modulos", maquinaFixa: null, modulos: "meu-bot-video" }), "meu-bot-video");
  assert.equal(produtoSoDoApp({ paginaUnica: null, maquinaFixa: "meu-box-compartilhado", modulos: "meu-bot-compartilhado" }), "meu-bot-compartilhado", "máquina fixa com produto próprio (meu-bot-compartilhado-staging): sem o CRM nem outros add-ons");
  assert.equal(produtoSoDoApp({ paginaUnica: null, maquinaFixa: null, modulos: "meu-bot-video" }), null, "derivado sem página única nem máquina fixa (meu-bot-diego-staging): a página de sempre");
  assert.equal(produtoSoDoApp({ paginaUnica: "modulos", maquinaFixa: null, modulos: null }), null, "sem produto fixo não há o que filtrar");
  assert.equal(produtoSoDoApp({ paginaUnica: null, maquinaFixa: "meu-box-compartilhado", modulos: null }), null, "máquina fixa sem produto fixo: a página de sempre");
  assert.equal(produtoSoDoApp({ paginaUnica: null, maquinaFixa: null, modulos: null }), null, "app da tabela");
  const listas = [{ produto: "meu-bot-finance" }, { produto: "meu-bot-video" }, { produto: "meu-bot-grok" }];
  assert.deepEqual(listasDoApp(listas, "meu-bot-video"), [{ produto: "meu-bot-video" }]);
  assert.deepEqual(listasDoApp(listas, null), listas);
  assert.notEqual(listasDoApp(listas, null), listas, "devolve uma cópia: quem desenha não mexe na lista guardada");
  assert.deepEqual(listasDoApp(listas, "meu-bot-outro"), [], "o produto ainda não chegou à máquina: nenhum bloco de outro produto no lugar");
});

test("seletor de um app soEsteMac: só Este Mac, nenhuma máquina do ~/.ssh/config para sondar; nos outros apps, a lista toda", () => {
  const hosts = ["local", "vps-1", "rota-root"];
  assert.deepEqual(hostsDoSeletor(hosts, { soEsteMac: true, hostLocal: true, hostLocalNome: "local" }), ["local"]);
  assert.deepEqual(hostsDoSeletor(hosts, { soEsteMac: false, hostLocal: true, hostLocalNome: "local" }), hosts);
  assert.deepEqual(hostsDoSeletor(["vps-1"], { soEsteMac: true, hostLocal: false, hostLocalNome: "local" }), ["vps-1"], "sem Este Mac (Windows): o seletor de sempre");
});

test("app de máquina fixa: sem a conta só o login; com ela, direto a máquina, no Mac e no Windows; sem o alias, o seletor diz o que falta", () => {
  const fixa = (o) => aberturaSoEsteMac({ soEsteMac: false, hostLocal: true, contaEntrada: true, host: null, hostLocalNome: "local", maquinaFixa: "meu-box-compartilhado", maquinaFixaExiste: true, ...o });
  assert.deepEqual(fixa({}), { destino: "maquina-fixa", host: "meu-box-compartilhado", ignorado: null });
  // É remota: vale onde não há Este Mac (Windows), ao contrário do soEsteMac.
  assert.deepEqual(fixa({ hostLocal: false }), { destino: "maquina-fixa", host: "meu-box-compartilhado", ignorado: null });
  for (const host of [null, "local", "vps-1", "meu-box-compartilhado"]) assert.deepEqual(fixa({ contaEntrada: false, host }), { destino: "login" });
  // Atalho da mesa para outra máquina (ou para Este Mac): abre a fixa, e o log diz qual era.
  assert.deepEqual(fixa({ host: "vps-1" }), { destino: "maquina-fixa", host: "meu-box-compartilhado", ignorado: "vps-1" });
  assert.deepEqual(fixa({ host: "local" }), { destino: "maquina-fixa", host: "meu-box-compartilhado", ignorado: "local" });
  assert.deepEqual(fixa({ host: "meu-box-compartilhado" }), { destino: "maquina-fixa", host: "meu-box-compartilhado", ignorado: null });
  // O computador que ainda não tem o acesso: nunca cai na lista de máquinas nem em Este Mac.
  for (const maquinaFixaExiste of [false, undefined]) assert.deepEqual(fixa({ maquinaFixaExiste }), { destino: "sem-maquina-fixa", host: "meu-box-compartilhado" });
  // O seletor desse app só conhece a máquina dele (ou nenhuma): não sonda as outras do ~/.ssh/config nem Este Mac.
  const i = { soEsteMac: false, hostLocal: true, hostLocalNome: "local", maquinaFixa: "meu-box-compartilhado" };
  assert.deepEqual(hostsDoSeletor(["local", "vps-1", "meu-box-compartilhado"], i), ["meu-box-compartilhado"]);
  assert.deepEqual(hostsDoSeletor(["local", "vps-1"], i), []);
  assert.deepEqual(hostsDoSeletor(["local", "vps-1"], { ...i, maquinaFixa: null }), ["local", "vps-1"]);
});

test("menu do app de uma máquina só: o item do seletor vira o da janela dela", () => {
  const { rotuloDaMaquinaUnica } = createRequire(import.meta.url)("../../dist/main/maquina/so-este-mac-core.js");
  assert.equal(rotuloDaMaquinaUnica({ soEsteMac: true, hostLocal: true, maquinaFixa: null }), "Abrir a janela deste Mac");
  assert.equal(rotuloDaMaquinaUnica({ soEsteMac: true, hostLocal: false, maquinaFixa: null }), null, "no Windows o soEsteMac cai no seletor");
  assert.equal(rotuloDaMaquinaUnica({ soEsteMac: false, hostLocal: false, maquinaFixa: "meu-box-compartilhado" }), "Abrir a janela da máquina");
  assert.equal(rotuloDaMaquinaUnica({ soEsteMac: false, hostLocal: true }), null);
  // A mesma máquina vale para o controle externo: ele não abre outra.
  const { maquinaUnicaDoApp } = createRequire(import.meta.url)("../../dist/main/maquina/so-este-mac-core.js");
  assert.equal(maquinaUnicaDoApp({ soEsteMac: false, hostLocal: true, hostLocalNome: "local", maquinaFixa: "meu-box-compartilhado" }), "meu-box-compartilhado");
  assert.equal(maquinaUnicaDoApp({ soEsteMac: true, hostLocal: true, hostLocalNome: "local", maquinaFixa: null }), "local");
  assert.equal(maquinaUnicaDoApp({ soEsteMac: true, hostLocal: false, hostLocalNome: "local" }), null);
  assert.equal(maquinaUnicaDoApp({ soEsteMac: false, hostLocal: true, hostLocalNome: "local" }), null);
});

test("conta do Claude: no app que abre direto na máquina do produto só o super admin tira uma conta", () => {
  const fixa = { maquinaFixa: "meu-box-compartilhado" }, livre = { maquinaFixa: null };
  for (const papel of [null, undefined, "admin"]) assert.equal(contaDoClaudeTravada(fixa, papel), true, String(papel));
  assert.equal(contaDoClaudeTravada(fixa, "super"), false, "o super admin sai e remove");
  // Nos outros apps a máquina é da própria pessoa: nada trava, seja quem for.
  for (const papel of [null, undefined, "admin", "super"]) assert.equal(contaDoClaudeTravada(livre, papel), false, String(papel));
  // A tela e o main usam a mesma regra (src/shared/conta-claude-trava.ts): o main recusa o que a tela esconde.
  const doMain = createRequire(import.meta.url)("../../dist/shared/conta-claude-trava.js");
  for (const c of [fixa, livre]) for (const papel of [null, "admin", "super"]) assert.equal(doMain.contaDoClaudeTravada(c, papel), contaDoClaudeTravada(c, papel));
  assert.match(SO_SUPER_TIRA_CONTA, /super admin/);
  // O cartão do tutorial 2 não desenha "Sair" (login padrão) nem "Remover" (conta isolada) quando está travado, e a ação
  // de sair tem a própria guarda.
  const tela = readFileSync(new URL("../../src/renderer/agente/contas-agente.ts", import.meta.url), "utf8");
  assert.ok(tela.includes("const travada = contaDoClaudeTravada(ctx.caps, papelDaConta());"));
  assert.match(tela, /cartoesDeConta\(v, \{[^}]*\btravada\b[^}]*\}\)/, "a trava vai para quem decide os botões");
  // Quem decide os botões de cada conta é `cartoesDeConta` (lib/contas-claude.ts): travada, nem "sair" nem "remover".
  const base = { email: null, home: null, ordem: 0, ativa: true, logada: true, uso: { sessao: null, semanal: null, estado: "ok", motivo: null, ate: null, vistoEm: null } };
  const visao = { contas: [{ ...base, id: "padrao", rotulo: "Login padrão", padrao: true }, { ...base, id: "c-1", rotulo: "Conta 2", padrao: false }], limiares: { sessao: 90, semanal: 95 }, atual: "padrao", proximaEm: null };
  const botoes = (travada) => cartoesDeConta(visao, { superAdmin: false, tiraDoRodizio: false, travada }).proprias.map((k) => k.acoes);
  assert.deepEqual(botoes(true), [["conferir", "desligar"], ["conferir", "desligar"]], "travada: sem Sair e sem Remover");
  assert.deepEqual(botoes(false), [["conferir", "desligar", "sair"], ["conferir", "desligar", "remover"]]);
  assert.match(tela, /async function sairDoLoginPadrao\(\): Promise<void> \{\s+if \(contasOcupado \|\| clState\.running\) return;\s+if \(contaDoClaudeTravada\(ctx\.caps, papelDaConta\(\)\)\) return;/);
  const cliente = readFileSync(new URL("../../src/main/ipc/client.ts", import.meta.url), "utf8");
  for (const canal of ["claude-login:logout", "contas-claude:remover"]) {
    const i = cliente.indexOf(`handleClient("${canal}"`);
    assert.ok(i > 0, canal);
    assert.ok(cliente.slice(i, cliente.indexOf("handleClient(", i + 20)).includes("await exigeTirarContaClaude()"), `${canal}: o main confere o papel antes de tirar a conta`);
  }
});
