/**
 * Fatiar uma lista em páginas (regra pura, testada em scripts/tests/paginas.test.mjs). A página pedida que não
 * existe mais (o filtro encolheu a lista) vira a última; lista vazia tem uma página só, vazia.
 */
export interface Fatia { /** Página de fato mostrada (base 0). */ pagina: number; paginas: number; /** Índices [ini, fim) na lista. */ ini: number; fim: number; /** "26–50 de 327 · página 2 de 14". */ texto: string }

export function fatiar(total: number, porPagina: number, pedida: number): Fatia {
  const n = Math.max(0, Math.trunc(total)), por = Math.max(1, Math.trunc(porPagina));
  const paginas = Math.max(1, Math.ceil(n / por));
  const pagina = Math.min(Math.max(0, Number.isFinite(pedida) ? Math.trunc(pedida) : 0), paginas - 1);
  const ini = pagina * por, fim = Math.min(ini + por, n);
  return { pagina, paginas, ini, fim, texto: n === 0 ? "0 de 0" : `${ini + 1}–${fim} de ${n} · página ${pagina + 1} de ${paginas}` };
}
