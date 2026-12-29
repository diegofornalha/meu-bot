/** As sessões do Claude Code (os .jsonl) que uma conversa já teve. Puro, testado. */
export const SESSOES_MAX = 100;
const valida = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{8,80}$/.test(v);

export const sessoesGuardadas = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter(valida))].slice(-SESSOES_MAX) : []);
/** A conversa passou para a sessão `nova`: a de antes vai para as antigas (as mais recentes no fim). */
export function comSessaoNova(antigas: readonly string[] | undefined, anterior: string | undefined, nova: string): string[] {
  return sessoesGuardadas([...(antigas ?? []), anterior].filter((x) => x !== nova));
}
/** Todas as sessões da conversa, a atual por último. */
export const todasAsSessoes = (c: { claude?: { sessionId: string }; claudeAntigas?: readonly string[] }): string[] => sessoesGuardadas([...(c.claudeAntigas ?? []), c.claude?.sessionId]);
