/** Modo Planejar: quando a conversa tem um plano esperando a decisão da pessoa. Puro, com teste. */
import { MODELO_PLANEJAR } from "../../shared/modelos.js";

export const EXECUTAR_O_PLANO = "Pode executar o plano.";
/** A última mensagem é a resposta que o Planejar terminou de dar, e a conversa ainda está nele. */
export function planoPronto(c: { modelo: string; ocupada: boolean; mensagens: readonly { role: string; provider?: string; content: string }[] }): boolean {
  const ultima = c.mensagens.at(-1);
  return c.modelo === MODELO_PLANEJAR && !c.ocupada && ultima?.role === "assistant" && ultima.provider === MODELO_PLANEJAR && !/\[(?:resposta )?interrompid[ao]\]\s*$/.test(ultima.content);
}
