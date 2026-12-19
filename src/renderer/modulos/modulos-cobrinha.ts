/**
 * O módulo "Jogo da cobrinha" (bloco "Já incluído" da página Módulos), a parte pura (testada): o que a tela sem aba
 * nenhuma mostra e o que o cartão do módulo diz. Decisão do dono em 19 dez 2026: a cobrinha deixou de ser a tela
 * vazia de todo mundo e virou um módulo que a pessoa liga se quiser; desligado (o padrão), fechar todas as abas traz a
 * página Módulos. A escolha é do app (settings `cobrinha`), não da máquina: a cobrinha roda neste computador. Sem DOM.
 */

/** O que ocupa a tela quando todas as abas fecham; "nada" = a janela ainda está abrindo (não se sabe o que vale). */
export type TelaVazia = "modulos" | "cobrinha" | "nada";

/**
 * `cobrinha`: o módulo está ligado? (null = as configurações ainda não chegaram.) `temModulos`: esta janela tem a página
 * Módulos? (null = a janela ainda está montando as páginas.) App sem a página Módulos não tem onde ligar nem desligar
 * o módulo: lá a cobrinha continua sendo a tela vazia, como sempre foi.
 */
export function telaVazia(e: { cobrinha: boolean | null; temModulos: boolean | null }): TelaVazia {
  if (e.temModulos === false || e.cobrinha === true) return "cobrinha";
  if (e.cobrinha === null || e.temModulos === null) return "nada";
  return "modulos";
}

export const COBRINHA = {
  rotulo: "Jogo da cobrinha",
  categoria: "Passatempo",
  descricao: "Com todas as abas fechadas, a cobrinha ocupa a tela no lugar de Módulos. Setas ou WASD viram; segurar a tecla acelera.",
  /** O tutorial que mostra como pôr e como tirar o módulo (lib/tutoriais.ts). */
  tutorial: "cobrinha",
} as const;

export interface CobrinhaCartaoVista {
  selo: { texto: string; classe: "" | "pill-on" };
  /** O que acontece hoje ao fechar todas as abas. */
  linha: string;
  /** O botão do cartão: liga (principal) ou desliga (discreto). */
  acao: { rotulo: string; ligar: boolean };
}

export function cartaoCobrinha(ligada: boolean): CobrinhaCartaoVista {
  return ligada
    ? { selo: { texto: "Ligado", classe: "pill-on" }, linha: "Ao fechar todas as abas: a cobrinha.", acao: { rotulo: "Desligar", ligar: false } }
    : { selo: { texto: "Desligado", classe: "" }, linha: "Ao fechar todas as abas: esta página (o padrão).", acao: { rotulo: "Ligar", ligar: true } };
}
