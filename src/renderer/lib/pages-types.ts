/** Uma "página" da janela principal (Acervo, Tutoriais, Suporte do admin): painel com aba própria, fora das conversas. */
export interface PageTab {
  id: string;
  title: string;
  panel: HTMLElement;
  render: () => void;
  tabEl: HTMLElement | null;
  /**
   * O ID da página (lib/reference.ts), que o clique na aba já à vista copia; null = nada a copiar agora. Sem isto, o
   * clique na aba só a traz para a frente. Hoje só a página de um módulo tem.
   */
  referencia?: () => string | null;
}
