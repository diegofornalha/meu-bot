/**
 * Retomada sozinha depois do limite de uso: quando a conta do Claude bate o limite com a resposta pela metade e não há
 * outra conta para seguir, o backend termina o turno dizendo que foi limite e a hora em que ele volta
 * (`x_meu_bot.erro { code: "conta_limite", resets }`). O main guarda essa hora na conversa e a janela manda
 * "Continue de onde parou." quando ela chega, sem ninguém precisar escrever. Puro: testável com node --test.
 */

/** Como o backend diz que o turno parou no meio: `conta_limite` traz `resets` (epoch s) quando sabe a hora em que o limite volta. */
export interface ErroDoTurno { code: string; resets?: number }

/** Lê o `x_meu_bot.erro` do chunk final; qualquer coisa fora do combinado é como se não viesse. */
export function lerErroDoTurno(v: unknown): ErroDoTurno | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const e = v as { code?: unknown; resets?: unknown };
  if (typeof e.code !== "string" || e.code === "") return undefined;
  return { code: e.code, ...(typeof e.resets === "number" && Number.isFinite(e.resets) && e.resets > 0 ? { resets: e.resets } : {}) };
}

/** O que a retomada manda no lugar da pessoa. */
export const TEXTO_RETOMADA = "Continue de onde parou.";
/** Folga depois do reset: a conta ainda aparece no limite por alguns segundos. */
export const MARGEM_MS = 60_000;
/** O backend não disse a hora da volta: tenta de novo daqui a meia hora. */
export const SEM_HORA_MS = 30 * 60_000;
/** Reset mais longe que isso (o limite semanal dura até 7 dias) não é hora de limite: não marca nada. */
export const HORIZONTE_MS = 8 * 24 * 3_600_000;
/** A hora passou há mais que isso (o computador ficou desligado): a retomada não sai mais sozinha. */
export const VALIDADE_MS = 12 * 3_600_000;
/** Tantas respostas seguidas paradas no limite: para de insistir e deixa com a pessoa. */
export const MAX_SEGUIDAS = 6;

/**
 * Quando retomar (epoch ms) depois de um turno que parou no limite. `resets` é o do backend, em epoch s; `seguidas`,
 * quantos turnos seguidos pararam assim, contando este. null = não retoma sozinho.
 */
export function planoDeRetomada(p: { agora: number; resets: number | null; seguidas: number }): number | null {
  if (p.seguidas > MAX_SEGUIDAS) return null;
  if (p.resets === null || !Number.isFinite(p.resets)) return p.agora + SEM_HORA_MS;
  const volta = p.resets * 1000;
  if (volta - p.agora > HORIZONTE_MS) return null;
  // Reset que já passou (relógios diferentes, resposta atrasada): tenta logo, com a mesma folga.
  return Math.max(volta, p.agora) + MARGEM_MS;
}

export type PassoDaRetomada = "esperar" | "enviar" | "vencida";

/** O que fazer agora com uma conversa que tem retomada marcada para `em`. Com o agente respondendo, espera. */
export function passoDaRetomada(p: { agora: number; em: number; ocupada: boolean }): PassoDaRetomada {
  if (p.agora < p.em) return "esperar";
  if (p.agora - p.em > VALIDADE_MS) return "vencida";
  return p.ocupada ? "esperar" : "enviar";
}

/** Esperas (ms) entre as novas tentativas quando o "continue" da retomada não chega a ser respondido (túnel caído, limite que ainda não voltou). */
export const NOVAS_TENTATIVAS_MS: readonly number[] = [5 * 60_000, 15 * 60_000, 30 * 60_000];

/** A retomada foi enviada e deu erro antes de qualquer resposta: quando tentar de novo. `feitas`: novas tentativas já gastas. null = desiste. */
export function novaTentativa(p: { agora: number; feitas: number }): number | null {
  const espera = NOVAS_TENTATIVAS_MS[p.feitas];
  return espera === undefined ? null : p.agora + espera;
}

const dois = (n: number): string => String(n).padStart(2, "0");

/** "às 08:21" no mesmo dia; "em 25/12 às 18:01" em outro (hora local de quem vê). */
export function horaDaRetomada(em: number, agora: number): string {
  const d = new Date(em); const hoje = new Date(agora);
  const hora = `${dois(d.getHours())}:${dois(d.getMinutes())}`;
  const mesmoDia = d.getFullYear() === hoje.getFullYear() && d.getMonth() === hoje.getMonth() && d.getDate() === hoje.getDate();
  return mesmoDia ? `às ${hora}` : `em ${dois(d.getDate())}/${dois(d.getMonth() + 1)} às ${hora}`;
}

/** O aviso na conversa enquanto a retomada espera a hora. */
export function avisoDaRetomada(em: number, agora: number): string {
  return `As contas do Claude desta máquina chegaram no limite de uso. Retomo sozinho ${horaDaRetomada(em, agora)}, de onde parei.`;
}

/** O aviso quando a retomada foi enviada e não teve resposta: diz a próxima tentativa, ou que desistiu. */
export function avisoDaNovaTentativa(em: number | null, agora: number): string {
  return em === null
    ? "Não consegui retomar sozinho depois do limite de uso. Para seguir, mande \"continue\"."
    : `Ainda não deu para retomar. Tento de novo ${horaDaRetomada(em, agora)}.`;
}

/** O campo `retomarEm` lido do disco: só um instante válido (epoch ms) passa. */
export function retomarEmGuardado(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined;
}
