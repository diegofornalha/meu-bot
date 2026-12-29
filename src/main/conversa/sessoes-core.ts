/** As sessões do Claude Code (os .jsonl) que uma conversa já teve. Puro, testado. */
export const SESSOES_MAX = 100;
const valida = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9-]{8,80}$/.test(v);

export const sessoesGuardadas = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter(valida))].slice(-SESSOES_MAX) : []);
/** A conversa passou para a sessão `nova`: a de antes vai para as antigas (as mais recentes no fim). */
export function comSessaoNova(antigas: readonly string[] | undefined, anterior: string | undefined, nova: string): string[] {
  return sessoesGuardadas([...(antigas ?? []), anterior].filter((x) => x !== nova));
}
/** Uma exclusão que a máquina ainda não confirmou (fora do ar, ou com o backend antigo): o app tenta de novo quando ela voltar. */
export interface ExclusaoPendente { host: string; id: string; sessoes: string[]; em: string }
export const PENDENTES_MAX = 500;
const VALE_MS = 90 * 86_400_000;
export function lerPendentes(raw: unknown, agora = Date.now()): ExclusaoPendente[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x: Partial<ExclusaoPendente> | null) => (typeof x?.host === "string" && typeof x.id === "string" && typeof x.em === "string" && agora - Date.parse(x.em) < VALE_MS
    ? [{ host: x.host, id: x.id, sessoes: sessoesGuardadas(x.sessoes), em: x.em }] : [])).slice(-PENDENTES_MAX);
}

/** Todas as sessões da conversa, a atual por último. */
export const todasAsSessoes = (c: { claude?: { sessionId: string }; claudeAntigas?: readonly string[] }): string[] => sessoesGuardadas([...(c.claudeAntigas ?? []), c.claude?.sessionId]);
