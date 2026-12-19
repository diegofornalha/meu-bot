// Navegação do console (parte pura, testada em conta-api/tests/console-nav.test.mjs): os grupos do menu lateral, as
// abas de baixo e a folha "Mais" do celular (até 760 px), e os ícones de traço de cada seção. O menu do index.html
// (#menu) continua sendo a fonte do que a conta vê: o console.js esconde os itens por papel e passa os que sobram aqui.

/** As abas fixas embaixo, no celular. O resto do menu mora na folha "Mais". */
export const ABAS = ["overview", "marketplace", "plan", "support"];

/**
 * Os grupos do menu, na ordem da lateral (o index.html segue esta tabela; o teste confere). `rotulo` é o da lateral,
 * `noMais` o da folha "Mais"; o primeiro grupo não tem rótulo. Na folha, as seções de ABAS ficam de fora.
 */
export const GRUPOS = [
  { chave: "inicio", rotulo: null, noMais: null, secoes: ["overview", "marketplace", "plan"] },
  { chave: "conta", rotulo: "Conta", noMais: "Sua conta", secoes: ["profile", "devices", "sales"] },
  { chave: "suporte", rotulo: "Suporte e uso", noMais: "Suporte e uso", secoes: ["support", "janelas", "usage"] },
  { chave: "admin", rotulo: "Administração", noMais: "Administração", secoes: ["access", "audit"] },
  { chave: "orgs", rotulo: "Organizações", noMais: "Organizações", secoes: ["org", "org-nova", "orgs"] },
];
/** Onde cai um item que nenhum grupo conhece: no fim, para nenhuma seção nova do menu sumir no celular. */
const OUTROS = { chave: "outros", rotulo: "Outros", noMais: "Outros" };

const grupoDa = (secao) => GRUPOS.find((g) => g.secoes.includes(secao)) ?? OUTROS;
const ordem = (secao) => { const g = grupoDa(secao); return g === OUTROS ? Infinity : g.secoes.indexOf(secao); };
/** O item é o da página aberta? Numa organização, só o link daquela organização. */
const ehAtual = (item, secao, slug) => item.secao === secao && (secao !== "org" || item.slug === slug);

/**
 * Os grupos com o que a conta vê, na ordem da tabela; grupo sem item visível some.
 * `itens`: [{ secao, slug?, href, rotulo, visivel }], na ordem do menu. `noMais`: o recorte da folha (sem as abas).
 */
export function gruposVisiveis(itens, { noMais = false, secao = null, slug = null } = {}) {
  const vistos = itens.filter((i) => i.visivel !== false && !(noMais && ABAS.includes(i.secao)));
  const grupos = [...GRUPOS, OUTROS].map((g) => ({
    chave: g.chave, rotulo: noMais ? g.noMais : g.rotulo,
    // sort estável: as organizações da conta (várias com a mesma seção) ficam na ordem em que vieram.
    itens: vistos.filter((i) => grupoDa(i.secao) === g).sort((a, b) => ordem(a.secao) - ordem(b.secao)).map((i) => ({ ...i, atual: ehAtual(i, secao, slug) })),
  }));
  return grupos.filter((g) => g.itens.length > 0);
}

/** A aba acesa embaixo: a da seção, ou "mais" quando a seção mora na folha (Perfil, uma organização…). */
export const abaDa = (secao) => (secao === null ? "overview" : ABAS.includes(secao) ? secao : "mais");

/** O que o celular desenha: as quatro abas (na ordem de ABAS), os grupos da folha "Mais" e a aba acesa. */
export function navegacaoMovel(itens, secaoAtual, slugAtual = null) {
  const abas = ABAS.map((s) => itens.find((i) => i.secao === s && i.visivel !== false)).filter((i) => i !== undefined);
  return { abas, grupos: gruposVisiveis(itens, { noMais: true, secao: secaoAtual, slug: slugAtual }), ativa: abaDa(secaoAtual) };
}

/**
 * Os ícones (o `d` de um SVG 24×24 de traço, como os da vitrine em vitrine-core.js): um por seção, mais os da barra e
 * do menu da conta. Seção sem ícone usa o `ponto`.
 */
export const ICONES_DO_MENU = {
  overview: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  marketplace: "M12 3l8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4",
  plan: "M3 6h18v12H3zM3 10h18M7 15h4",
  profile: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c.8-4 4-6.5 8-6.5s7.2 2.5 8 6.5",
  devices: "M3 4h18v12H3zM8 20h8M12 16v4",
  sales: "M20 12a8 8 0 01-14 5.3M4 12a8 8 0 0114-5.3M18 3v4h-4M6 21v-4h4",
  support: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01",
  janelas: "M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01",
  usage: "M12 3a9 9 0 109 9h-9zM15 3.5A9 9 0 0120.5 9H15z",
  access: "M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z",
  audit: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  org: "M4 21V5l8-2v18M12 7l8 2v12M3 21h18M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01",
  "org-nova": "M4 4h16v16H4zM12 8v8M8 12h8",
  orgs: "M4 21V5l8-2v18M12 7l8 2v12M3 21h18M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01",
  mais: "M5 13.2a1.2 1.2 0 110-2.4 1.2 1.2 0 010 2.4zM12 13.2a1.2 1.2 0 110-2.4 1.2 1.2 0 010 2.4zM19 13.2a1.2 1.2 0 110-2.4 1.2 1.2 0 010 2.4z",
  tema: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  sair: "M9 4H5v16h4M14 8l4 4-4 4M18 12H9",
  seta: "M9 6l6 6-6 6",
  setas: "M8 9l4-4 4 4M8 15l4 4 4-4",
  ponto: "M12 15a3 3 0 100-6 3 3 0 000 6z",
};
/** O `d` do ícone de uma seção (ou de um dos nomes da barra). */
export const iconeDaSecao = (nome) => ICONES_DO_MENU[nome] ?? ICONES_DO_MENU.ponto;
