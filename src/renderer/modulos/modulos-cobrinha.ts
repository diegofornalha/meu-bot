/**
 * O módulo "Jogo da cobrinha" (bloco "Já incluído" da página Módulos), a parte pura (testada): o que a tela sem aba
 * nenhuma mostra e o que o cartão do módulo diz. Decisão do dono em 19 dez 2026: a cobrinha deixou de ser a tela
 * vazia de todo mundo e virou um módulo que a pessoa liga se quiser; desligado (o padrão), fechar todas as abas traz a
 * página Módulos. A escolha é do app (settings `cobrinha`), não da máquina: a cobrinha roda neste computador. Sem DOM.
 *
 * Desde 26 dez 2026 a pessoa também pode pôr ali a página de um módulo (um jogo importado pelo link, por exemplo): "Abrir
 * ao fechar todas as abas", na ficha dele. Essa escolha é por máquina, neste computador, e vem antes da cobrinha.
 */
import { lerDaLateral, type ModuloNaLateral } from "./modulos-lateral-core.js";

/** O que ocupa a tela quando todas as abas fecham; "nada" = a janela ainda está abrindo (não se sabe o que vale). */
export type TelaVazia = "modulos" | "cobrinha" | "modulo" | "nada";

export const chaveDaTelaVazia = (host: string): string => `modulos:tela-vazia:${host}`;
/** O módulo escolhido para a tela sem abas, como está guardado (lista de um, no formato da lateral); null = nenhum. */
export const lerTelaVazia = (raw: string | null): ModuloNaLateral | null => lerDaLateral(raw)[0] ?? null;
/** A escolha ainda vale? Módulo que a máquina disse estar desligado sai dela; o que não veio na lista fica (a máquina pode só não ter respondido). */
export const telaVaziaVale = (escolhido: ModuloNaLateral, vistos: readonly { id: string; ligado: boolean }[]): boolean => vistos.find((m) => m.id === escolhido.id)?.ligado !== false;

/**
 * `cobrinha`: o módulo está ligado? (null = as configurações ainda não chegaram.) `temModulos`: esta janela tem a página
 * Módulos? (null = a janela ainda está montando as páginas.) App sem a página Módulos não tem onde ligar nem desligar
 * o módulo: lá a cobrinha continua sendo a tela vazia, como sempre foi. `modulo`: há a página de um módulo escolhida?
 */
export function telaVazia(e: { cobrinha: boolean | null; temModulos: boolean | null; modulo: boolean }): TelaVazia {
  if (e.temModulos === true && e.modulo) return "modulo";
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

/** `modulo`: o nome do módulo que está na tela sem abas no lugar dela (null = nenhum). Ligar a cobrinha o tira de lá. */
export function cartaoCobrinha(ligada: boolean, modulo: string | null = null): CobrinhaCartaoVista {
  if (modulo !== null) return { selo: { texto: "Desligado", classe: "" }, linha: `Ao fechar todas as abas: ${modulo}.`, acao: { rotulo: "Ligar", ligar: true } };
  return ligada
    ? { selo: { texto: "Ligado", classe: "pill-on" }, linha: "Ao fechar todas as abas: a cobrinha.", acao: { rotulo: "Desligar", ligar: false } }
    : { selo: { texto: "Desligado", classe: "" }, linha: "Ao fechar todas as abas: esta página (o padrão).", acao: { rotulo: "Ligar", ligar: true } };
}
