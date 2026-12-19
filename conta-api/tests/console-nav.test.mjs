// Navegação do console (public/console/nav-core.js): os grupos da lateral, as abas de baixo e a folha "Mais" do
// celular, a aba acesa em cada página e os ícones; e o index.html com as abas, as duas folhas e o menu na ordem da tabela.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABAS, GRUPOS, ICONES_DO_MENU, abaDa, gruposVisiveis, iconeDaSecao, navegacaoMovel } from "../public/console/nav-core.js";

const html = readFileSync(new URL("../public/console/index.html", import.meta.url), "utf8");
/** Os itens do #menu do index.html, como o console.js os lê; `superAdmin` liga os que mostrarConsole mostra por papel. */
function itensDoMenu({ superAdmin = false, orgs = [] } = {}) {
  const menu = /<nav class="menu" id="menu">([\s\S]*?)<\/nav>/.exec(html)[1];
  const itens = [];
  for (const m of menu.matchAll(/<a href="([^"]+)" data-secao="([^"]+)"([^>]*)>(?:<span[^>]*><\/span>)?([^<]+)<\/a>|<div id="menu-orgs"><\/div>/g)) {
    if (m[2] === undefined) { itens.push(...orgs.map((o) => ({ secao: "org", slug: o, href: `/organizations/${o}/members`, rotulo: o, visivel: true }))); continue; }
    itens.push({ secao: m[2], slug: null, href: m[1], rotulo: m[4].trim(), visivel: superAdmin || !/\bhidden\b/.test(m[3]) });
  }
  return itens;
}
const secoesDe = (grupos) => grupos.map((g) => [g.rotulo, g.itens.map((i) => i.slug ?? i.secao)]);

test("nav: conta comum vê as quatro abas e, no Mais, só Perfil, Devices e Organizações", () => {
  const m = navegacaoMovel(itensDoMenu({ orgs: ["coflow"] }), "overview");
  assert.deepEqual(m.abas.map((a) => [a.secao, a.rotulo]), [["marketplace", "Marketplace"], ["overview", "Visão geral"], ["plan", "Plano"], ["support", "Suporte"]]);
  assert.deepEqual(secoesDe(m.grupos), [["Sua conta", ["profile", "devices"]], ["Organizações", ["coflow", "org-nova"]]]);
  assert.equal(m.ativa, "overview");
  // O Marketplace vem primeiro (pedido do dono, 19 dez 2026), mas entrar no console continua abrindo a Visão geral.
  assert.equal(abaDa(null), "overview");
});

test("nav: super admin vê todos os grupos do Mais, na ordem da referência, sem as seções que são abas", () => {
  const m = navegacaoMovel(itensDoMenu({ superAdmin: true, orgs: ["coflow", "outra"] }), "plan");
  assert.deepEqual(secoesDe(m.grupos), [
    ["Sua conta", ["profile", "devices", "sales"]],
    ["Suporte e uso", ["janelas", "usage"]],
    ["Administração", ["access", "audit"]],
    ["Organizações", ["coflow", "outra", "org-nova", "orgs"]],
  ]);
  assert.equal(m.ativa, "plan");
});

test("nav: na lateral o Suporte fica em \"Suporte e uso\" e grupo sem item visível some", () => {
  const comum = gruposVisiveis(itensDoMenu());
  assert.deepEqual(secoesDe(comum), [[null, ["marketplace", "overview", "plan"]], ["Conta", ["profile", "devices"]], ["Suporte e uso", ["support"]], ["Organizações", ["org-nova"]]]);
  assert.equal(comum.some((g) => g.chave === "admin"), false, "conta comum não vê Administração");
  assert.deepEqual(gruposVisiveis(itensDoMenu({ superAdmin: true })).map((g) => g.rotulo), [null, "Conta", "Suporte e uso", "Administração", "Organizações"]);
});

test("nav: item que nenhum grupo conhece cai no fim, em vez de sumir do celular", () => {
  const itens = [...itensDoMenu(), { secao: "novidade", slug: null, href: "/account/novidade", rotulo: "Novidade", visivel: true }];
  const m = navegacaoMovel(itens, "novidade");
  assert.deepEqual(m.grupos.at(-1).itens.map((i) => i.secao), ["novidade"]);
  assert.equal(m.grupos.at(-1).rotulo, "Outros");
  assert.equal(m.ativa, "mais");
  assert.equal(m.grupos.at(-1).itens[0].atual, true);
});

test("nav: a aba acesa em cada página, inclusive a ficha do Marketplace e uma organização", () => {
  // A ficha (/account/marketplace/<slug>) é a seção marketplace; /account/plan/<conta>, a seção plan (rota() no console.js).
  for (const s of ABAS) assert.equal(abaDa(s), s);
  for (const s of ["profile", "devices", "sales", "janelas", "usage", "access", "audit", "org", "org-nova", "orgs"]) assert.equal(abaDa(s), "mais", s);
  assert.equal(abaDa(null), "overview");
  const m = navegacaoMovel(itensDoMenu({ orgs: ["coflow", "outra"] }), "org", "outra");
  const orgs = m.grupos.find((g) => g.chave === "orgs").itens;
  assert.deepEqual(orgs.map((i) => [i.slug ?? i.secao, i.atual]), [["coflow", false], ["outra", true], ["org-nova", false]]);
  assert.equal(m.ativa, "mais");
});

test("nav: toda seção do menu e da tabela tem ícone, e os da barra existem", () => {
  for (const i of itensDoMenu({ superAdmin: true })) assert.ok(ICONES_DO_MENU[i.secao], i.secao);
  for (const g of GRUPOS) for (const s of g.secoes) assert.ok(ICONES_DO_MENU[s], s);
  for (const n of ["mais", "tema", "sair", "seta", "setas"]) assert.ok(ICONES_DO_MENU[n], n);
  for (const d of Object.values(ICONES_DO_MENU)) assert.match(d, /^M[\d.\s,a-zA-Z-]+$/);
  assert.equal(iconeDaSecao("desconhecida"), ICONES_DO_MENU.ponto);
});

test("index.html: o menu segue a ordem de GRUPOS, com um rótulo por grupo", () => {
  const menu = /<nav class="menu" id="menu">([\s\S]*?)<\/nav>/.exec(html)[1];
  const ordem = [...menu.matchAll(/data-grupo="([^"]+)"|data-secao="([^"]+)"|id="menu-orgs"/g)].map((m) => m[1] ? `#${m[1]}` : m[2] ?? "org");
  const esperado = GRUPOS.flatMap((g) => [...(g.rotulo ? [`#${g.chave}`] : []), ...g.secoes]);
  assert.deepEqual(ordem, esperado);
  for (const g of GRUPOS.filter((x) => x.rotulo)) assert.match(menu, new RegExp(`data-grupo="${g.chave}">${g.rotulo}<`));
  assert.doesNotMatch(menu, /[▦◉▭▤⊞◧◔≡▣]/, "os glifos antigos saíram");
});

test("index.html: abas, as duas folhas, o Tema e o Sair dentro do menu da conta e nenhum id repetido", () => {
  assert.match(html, /<nav class="abas-moveis" id="abas-moveis" aria-label="Seções">/);
  assert.match(html, /<dialog class="folha" id="folha-mais"/);
  assert.match(html, /<button type="button" class="quem" id="conta-abrir" aria-haspopup="dialog" aria-controls="menu-conta">/);
  const menuConta = /<dialog class="folha" id="menu-conta"[\s\S]*?<\/dialog>/.exec(html)[0];
  assert.match(menuConta, /<select id="tema">/);
  assert.match(menuConta, /id="btn-sair"/);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});
