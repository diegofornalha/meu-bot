/**
 * O botão Enviar da conversa, a parte pura: a fase dele (enviando, respondendo, pronto) e o que fica guardado quando a
 * resposta termina. Sem DOM: testável com node --test. Até 29 dez 2026 morava ao lado da regra da fila de mensagens,
 * que hoje é um recurso com repositório próprio (docs/guia/recursos.md).
 */

/** Ausente = parado. "sending" até a resposta começar, "streaming" enquanto chega, "done" por 900 ms. */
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
