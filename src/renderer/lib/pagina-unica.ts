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
 * Página Módulos de um app que é de um produto só, com produto de módulos fixo (ficha com `modulos` e mais
 * `paginaUnica`, em que a página é o app, ou `maquinaFixa`, em que o app abre direto na máquina do produto, como o
 * Claude Code Compartilhado): ela mostra só os módulos desse produto, sem o bloco "Já incluído" (o CRM do meu-bot) nem
 * os add-ons de outros produtos que a licença da máquina traga. null = a página de sempre (todo app da tabela, e
 * derivado com produto fixo que segue com a lista de máquinas, como o meu-bot-diego-staging).
 */
export const produtoSoDoApp = (c: { paginaUnica: string | null; maquinaFixa: string | null; modulos: string | null }): string | null =>
  c.paginaUnica !== null || c.maquinaFixa !== null ? c.modulos : null;
/**
 * No app que abre direto na máquina do produto (`maquinaFixa`, como o Claude Code Compartilhado) a conta do Claude é
 * da máquina, não de quem usa: sair dela para o agente de todo mundo. Lá o app não oferece "sair" (linha da lateral,
 * tutorial 1 e o "Refazer do zero" dele); entrar continua valendo quando a máquina está deslogada.
 */
export const contaDoClaudeTravada = (c: { maquinaFixa: string | null }): boolean => c.maquinaFixa !== null;
/** As listas (uma por produto de módulos) que a página mostra: todas, ou só a do produto do app. */
export function listasDoApp<T extends { produto: string }>(listas: readonly T[], so: string | null): T[] {
  return so === null ? [...listas] : listas.filter((l) => l.produto === so);
}
