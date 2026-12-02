/**
 * App de uma página só (caps.paginaUnica, ficha de um derivado): quais páginas podem abrir na janela. Puro, testável
 * com node --test; quem aplica é o paginas.ts (openPage, closePage, splitOn) e o renderer.ts (atalhos, conversas).
 *
 * Só a própria página e as que ela mesma abre: na Módulos, a página de cada módulo (`modulo-<id>`, uma aba com o
 * serviço dele), senão o botão "Abrir" de um módulo não levaria a lugar nenhum. Conversa, terminal, Navegador,
 * tutoriais e as outras páginas ficam de fora.
 */
export function paginaPermitida(unica: string | null, id: string): boolean {
  if (unica === null) return true;
  if (id === unica) return true;
  return unica === "modulos" && /^modulo-[^\s]+$/.test(id);
}

/** A página única não fecha (não há para onde voltar); as que ela abriu fecham e devolvem a frente a ela. */
export const paginaFecha = (unica: string | null, id: string): boolean => unica === null || id !== unica;

/**
 * Página Módulos de um app de página única com produto de módulos fixo (ficha com `paginaUnica` e `modulos`): ela é
 * o app, e mostra só os módulos desse produto, sem o bloco "Já incluído" (o CRM do meu-bot) nem os add-ons de outros
 * produtos que a licença da máquina traga. null = a página de sempre (todo app da tabela, e derivado sem um dos dois).
 */
export const produtoSoDoApp = (c: { paginaUnica: string | null; modulos: string | null }): string | null => (c.paginaUnica !== null ? c.modulos : null);
/** As listas (uma por produto de módulos) que a página mostra: todas, ou só a do produto do app. */
export function listasDoApp<T extends { produto: string }>(listas: readonly T[], so: string | null): T[] {
  return so === null ? [...listas] : listas.filter((l) => l.produto === so);
}
