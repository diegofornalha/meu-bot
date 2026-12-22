/**
 * Fila de mensagens da conversa, a parte pura: enquanto o agente responde, o que a pessoa manda entra na fila e
 * sai sozinho quando a resposta termina. É o adicional "Fila de mensagens" (add-on meu-bot-fila): sem ele, a caixa
 * espera a resposta acabar, como antes. Sem DOM: testável com node --test.
 */
import type { FilaEstado } from "../../shared/ipc";
import { SLUG_FILA } from "../../shared/fila.js";
import type { VistaCartaoAnexos } from "./anexos-core.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

/** Põe o texto no fim da fila (aparado); texto vazio não entra. */
export function enfileirar(fila: readonly string[], texto: string): string[] {
  const t = texto.trim();
  return t === "" ? [...fila] : [...fila, t];
}

/** A primeira da fila e o que sobra; null com a fila vazia. */
export function proximaDaFila(fila: readonly string[]): { texto: string; resto: string[] } | null {
  if (fila.length === 0) return null;
  const [texto, ...resto] = fila;
  return { texto: texto as string, resto };
}

/** Tira o item `i` (índice fora da fila não muda nada). */
export function removerDaFila(fila: readonly string[], i: number): string[] {
  return fila.filter((_, j) => j !== i);
}

/** Como a resposta anterior terminou: decide se a fila anda sozinha. */
export type FimDoTurno = "ok" | "cancelado" | "recusado" | "erro";

/**
 * A fila só anda sozinha depois de uma resposta que terminou bem. Parar, recusa ou erro pausam a fila: as mensagens
 * ficam, e a pessoa manda quando quiser ("Enviar agora" ou um envio à mão).
 */
export function deveDespachar(fim: FimDoTurno | null, pausada: boolean): boolean {
  return fim === "ok" && !pausada;
}

/** O fim do turno pausa a fila? (tudo que não é "ok"). */
export function pausaAFila(fim: FimDoTurno): boolean {
  return fim !== "ok";
}

/**
 * Na volta do envio (o invoke respondeu): a fila que houver fica pausada se o turno não terminou bem. Cobre a mensagem
 * que entrou na fila depois do chat:done/chat:error, quando o fimDoTurno já tinha rodado com a fila vazia; sem isso a
 * fila ficava parada sem o "Enviar agora". Fim desconhecido (null) também pausa: melhor esperar a pessoa que travar.
 */
export function pausaNaVolta(fim: FimDoTurno | null, tamanho: number): boolean {
  return fim !== "ok" && tamanho > 0;
}

export type FaseDoEnvio = "sending" | "streaming" | "done";

/**
 * A fase do botão Enviar que fica guardada quando a resposta termina. Com a aba aberta, quem decide é o fim do turno
 * (o "done" de 900 ms continua). Com a aba fechada no meio da resposta, não há o que pintar: a fase sai, senão a
 * conversa reabre com o botão em "Parar" para sempre e o controle externo recusa mandar mensagem nela.
 */
export function faseAoTerminar(abaAberta: boolean, fase: FaseDoEnvio | undefined): FaseDoEnvio | null {
  if (!abaAberta) return null;
  return fase === "done" ? "done" : null;
}

/** Cabeçalho do bloco da fila. */
export function tituloDaFila(n: number, pausada: boolean): string {
  // Curto, numa linha só até em 360 px: "pausada" vem primeiro para a reticência nunca cortar o que importa.
  return pausada ? `Pausada · ${n} na fila` : `${n} na fila · ${n === 1 ? "sai" : "saem"} quando a resposta terminar`;
}

/* ---------- o adicional "Fila de mensagens" (add-on meu-bot-fila) ---------- */

/**
 * A fila só existe com o adicional liberado (comprado, ou incluído para o super admin) e ligado neste app. Fora disso
 * (sem o adicional, desligado, ou o estado ainda não lido), a caixa volta ao de antes da fila: espera a resposta acabar.
 */
export const filaAtiva = (e: FilaEstado | null): boolean => e !== null && e.liberado && e.ligado;

export const DESCRICAO_FILA = "Escreva as próximas mensagens enquanto o agente ainda responde; elas entram na fila e seguem sozinhas, uma de cada vez.";

/** O cartão "Fila de mensagens" da página Módulos (bloco Adicionais), no mesmo molde do cartão dos anexos. */
export function cartaoFila(e: FilaEstado): VistaCartaoAnexos {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_FILA);
  if (e.liberado) {
    const selo = e.ligado ? { texto: "Ligado", classe: "pill-on" as const } : { texto: "Desligado", classe: "" as const };
    const origem = e.incluido ? "Incluída na sua conta de super admin." : e.peloTeste === true ? "Incluída no seu teste grátis." : "Assinada na sua conta.";
    return e.ligado
      ? { selo, linha: `${origem} Enquanto o agente responde, o que você manda entra na fila acima da caixa.`, acoes: [{ acao: "desligar", rotulo: "Desligar", principal: false }], caminho }
      : { selo, linha: `${origem} Ligue para escrever a próxima mensagem sem esperar a resposta acabar.`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }], caminho };
  }
  const p = e.aVenda === null ? null : reais(e.aVenda.centavos);
  const selo = { texto: p === null ? "Adicional" : `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: p === null ? "Adicional à parte do plano; veja no Marketplace." : `Adicional de ${p} por mês, à parte do plano. O pagamento abre no navegador; assinou, é só ligar aqui.`,
    acoes: [
      p === null ? { acao: "marketplace", rotulo: "Ver no Marketplace", principal: true } : { acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true },
      { acao: "conferir", rotulo: "Já assinei: conferir", principal: false },
    ],
    caminho,
  };
}
