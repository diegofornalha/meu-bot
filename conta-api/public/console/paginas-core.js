// Páginas das tabelas do console (parte pura, testada em tests/console-paginas.test.mjs). A tela Auditoria usa nas
// três tabelas: as duas listas que vêm inteiras da API são fatiadas aqui; o registro de ações já vem em páginas.

/** Linhas por página nas listas que a tela fatia (o registro de ações usa o `porPagina` que a API devolve). */
export const POR_PAGINA = 25;
/** Quantas páginas `total` linhas dão; lista vazia ainda tem a página 1. */
export const totalDePaginas = (total, por = POR_PAGINA) => Math.max(1, Math.ceil(Math.max(0, Number(total) || 0) / por));
/** A página pedida, presa às que existem: a lista encolheu (filtro, linha que saiu) e a página 9 vira a última. */
export const prenderPagina = (pagina, total, por = POR_PAGINA) => Math.min(Math.max(1, Math.trunc(Number(pagina)) || 1), totalDePaginas(total, por));
/** As linhas da página, de uma lista que já está inteira na tela. */
export function fatiaDaPagina(itens, pagina, por = POR_PAGINA) {
  const p = prenderPagina(pagina, itens.length, por);
  return itens.slice((p - 1) * por, p * por);
}
/**
 * O que o paginador mostra: o texto ("26–50 de 312 · página 2 de 13") e se dá para voltar e avançar.
 * `visivel` false quando tudo cabe numa página: aí o paginador nem aparece.
 */
export function estadoDoPaginador(pagina, total, por = POR_PAGINA) {
  const paginas = totalDePaginas(total, por), p = prenderPagina(pagina, total, por);
  const de = total === 0 ? 0 : (p - 1) * por + 1, ate = Math.min(total, p * por);
  return { pagina: p, paginas, visivel: paginas > 1, temAnterior: p > 1, temProxima: p < paginas, texto: `${de}–${ate} de ${total} · página ${p} de ${paginas}` };
}
