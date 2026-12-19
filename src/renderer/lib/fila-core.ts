/**
 * Fila de mensagens da conversa, a parte pura: enquanto o agente responde, o que a pessoa manda entra na fila e
 * sai sozinho quando a resposta termina. Sem DOM: testável com node --test.
 */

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

/** Cabeçalho do bloco da fila. */
export function tituloDaFila(n: number, pausada: boolean): string {
  // Curto, numa linha só até em 360 px: "pausada" vem primeiro para a reticência nunca cortar o que importa.
  return pausada ? `Pausada · ${n} na fila` : `${n} na fila · ${n === 1 ? "sai" : "saem"} quando a resposta terminar`;
}
