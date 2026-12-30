/**
 * O botão Enviar da conversa, a parte pura: a fase dele (enviando, respondendo, pronto) e o que fica guardado quando a
 * resposta termina. Sem DOM: testável com node --test. Até 29 dez 2026 morava ao lado da regra da fila de mensagens,
 * que hoje é um recurso com repositório próprio (docs/guia/recursos.md). Daqui também sai a volta do turno: quando a
 * conversa é solta para a próxima mensagem.
 */
import type { FimDoTurno } from "../recursos/api.js";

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

/**
 * Quanto a janela espera pelo aviso do fim do turno (chat:done ou chat:error) depois de o main responder ao envio.
 * Os dois saem do main um atrás do outro e chegam com milissegundos de diferença; o prazo só serve ao turno que acaba
 * sem aviso nenhum (o main recusou o pedido antes de começar), para a conversa não ficar presa em "respondendo".
 */
export const ESPERA_DO_FIM_MS = 1500;

/**
 * O main respondeu ao envio: ele já aceita outra mensagem nesta conversa. Soltar a conversa agora, ou esperar o aviso
 * do fim? Com a aba fechada não há o que esperar; com o fim já anotado, também não.
 */
export function voltaDoTurno(abaAberta: boolean, fim: FimDoTurno | null): "agora" | "esperar" {
  return !abaAberta || fim !== null ? "agora" : "esperar";
}

/**
 * A volta do turno. O main dá duas notícias do fim de um turno: o aviso (chat:done ou chat:error, que diz como ele
 * terminou) e a resposta do envio (que diz que o main já aceita outra mensagem). O aviso sai primeiro, mas os dois vêm
 * por caminhos diferentes e podem chegar trocados (medido em 29 dez 2026: a resposta do envio 2 ms antes do chat:done,
 * em respostas curtas). Soltar a conversa só com a resposta do envio, sem saber como o turno terminou, pausava a fila
 * de mensagens depois de uma resposta que tinha terminado bem.
 *
 * Aqui a conversa é solta uma vez por turno, e com o fim conhecido: na resposta do envio, se o aviso já chegou; ao fim
 * do tratamento do aviso, se a resposta do envio chegou antes; ou quando o prazo vence, se o aviso não vem.
 * `K` é a conversa (na janela, a aba). Sem DOM: quem agenda e quem solta vêm de fora.
 */
export function criarVoltaDoTurno<K>(dep: { soltar(conversa: K): void; agendar(f: () => void, ms: number): unknown; cancelar(prazo: unknown): void }): {
  /** A resposta do envio chegou. `fim` = o que o aviso já anotou neste turno (null = ainda não veio). */
  envioRespondeu(conversa: K, abaAberta: boolean, fim: FimDoTurno | null): void;
  /** O aviso do fim acabou de ser tratado (a resposta já está na conversa): quem esperava por ele é solto agora. */
  fimTratado(conversa: K): void;
  /** Outro turno começou nesta conversa sem passar pelo envio da janela (mensagem do celular): a espera do anterior sai. */
  esquecer(conversa: K): void;
} {
  const esperando = new Map<K, unknown>();
  const tirar = (conversa: K): boolean => {
    if (!esperando.has(conversa)) return false;
    dep.cancelar(esperando.get(conversa));
    esperando.delete(conversa);
    return true;
  };
  return {
    envioRespondeu(conversa, abaAberta, fim) {
      tirar(conversa);
      if (voltaDoTurno(abaAberta, fim) === "agora") { dep.soltar(conversa); return; }
      esperando.set(conversa, dep.agendar(() => { esperando.delete(conversa); dep.soltar(conversa); }, ESPERA_DO_FIM_MS));
    },
    fimTratado(conversa) { if (tirar(conversa)) dep.soltar(conversa); },
    esquecer(conversa) { tirar(conversa); },
  };
}
