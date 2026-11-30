// App enxuto de um derivado: `soEsteMac` (abrir o app vai direto a Este Mac, ou só ao login) e `paginaUnica` (a
// janela é uma página só). Aqui, as duas decisões puras: para onde vai uma abertura e quais páginas podem abrir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { paginaPermitida, paginaFecha, produtoSoDoApp, listasDoApp } from "../../dist/renderer/lib/pagina-unica.js";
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
  // Quem filtra: só com as duas coisas na ficha (página única e produto de módulos fixo).
  assert.equal(produtoSoDoApp({ paginaUnica: "modulos", modulos: "meu-bot-video" }), "meu-bot-video");
  assert.equal(produtoSoDoApp({ paginaUnica: null, modulos: "meu-bot-video" }), null, "derivado sem página única (meu-bot-diego-staging): a página de sempre");
  assert.equal(produtoSoDoApp({ paginaUnica: "modulos", modulos: null }), null, "sem produto fixo não há o que filtrar");
  assert.equal(produtoSoDoApp({ paginaUnica: null, modulos: null }), null, "app da tabela");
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
