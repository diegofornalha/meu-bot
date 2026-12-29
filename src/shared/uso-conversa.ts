/**
 * Uso de uma conversa: quanto cada turno gastou, somado na conversa (o cartão dela mostra Tokens e, onde a ficha do
 * app liga, o custo estimado). Puro, usado pelo main (lê o que o backend manda e grava a soma) e pelo renderer.
 * Testado em scripts/tests/uso-conversa.test.mjs.
 *
 * O backend manda `usage` (entrada e saída) em todo turno; a partir do 1.18.50, quando quem respondeu foi o Claude
 * Code, manda também `x_meu_bot.uso`: os tokens de cache (que a CLI conta fora da entrada) e o custo que ela calcula.
 * Máquina com backend antigo, ou provedor fora do Claude Code: só entrada e saída, sem custo.
 */

/** O que um turno gastou, como o main leu do backend. */
export interface UsoDoTurno { prompt: number; completion: number; cacheLeitura?: number; cacheEscrita?: number; custoUsd?: number }
/** A soma dos turnos da conversa. `custoUsd` 0 = nenhum turno informou custo. */
export interface UsoDaConversa { entrada: number; saida: number; cache: number; turnos: number; custoUsd: number }

const natural = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const positivo = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** O uso de um turno a partir do chunk final do backend; undefined = o chunk não traz uso. */
export function usoDoChunk(usage: { prompt_tokens?: unknown; completion_tokens?: unknown } | undefined, extra: unknown): UsoDoTurno | undefined {
  if (usage === undefined || usage === null) return undefined;
  const x = (typeof extra === "object" && extra !== null ? extra : {}) as { cache_leitura?: unknown; cache_escrita?: unknown; custo_usd?: unknown };
  const leitura = natural(x.cache_leitura), escrita = natural(x.cache_escrita), custo = positivo(x.custo_usd);
  return {
    prompt: natural(usage.prompt_tokens), completion: natural(usage.completion_tokens),
    ...(leitura > 0 ? { cacheLeitura: leitura } : {}), ...(escrita > 0 ? { cacheEscrita: escrita } : {}), ...(custo > 0 ? { custoUsd: custo } : {}),
  };
}

/** Soma um turno ao que a conversa já tinha. Turno sem nenhum token não conta (resposta que não chegou a rodar). */
export function somarUso(atual: UsoDaConversa | undefined, turno: UsoDoTurno): UsoDaConversa | undefined {
  const cache = (turno.cacheLeitura ?? 0) + (turno.cacheEscrita ?? 0);
  if (turno.prompt + turno.completion + cache === 0) return atual;
  const a = atual ?? { entrada: 0, saida: 0, cache: 0, turnos: 0, custoUsd: 0 };
  return { entrada: a.entrada + turno.prompt, saida: a.saida + turno.completion, cache: a.cache + cache, turnos: a.turnos + 1, custoUsd: a.custoUsd + (turno.custoUsd ?? 0) };
}

/** O que veio do disco (conversations.json): só entra o que tem a forma certa; o resto é como se não houvesse. */
export function usoGuardado(v: unknown): UsoDaConversa | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const u = v as Partial<Record<keyof UsoDaConversa, unknown>>;
  const uso = { entrada: natural(u.entrada), saida: natural(u.saida), cache: natural(u.cache), turnos: natural(u.turnos), custoUsd: positivo(u.custoUsd) };
  return uso.turnos === 0 || uso.entrada + uso.saida + uso.cache === 0 ? undefined : uso;
}

export const totalDeTokens = (u: UsoDaConversa): number => u.entrada + u.saida + u.cache;

const umaCasa = (n: number): string => n.toFixed(1).replace(".", ",").replace(/,0$/, "");
/** "950", "178,9 mil", "1,2 mi": o tamanho que cabe na linha do cartão. */
export function fmtTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < 1000) return String(Math.round(n));
  if (n < 999_950) return `${umaCasa(n / 1000)} mil`;
  return `${umaCasa(n / 1_000_000)} mi`;
}
/** "US$ 0,28"; abaixo de um centavo, "menos de US$ 0,01" (zero enganaria: houve gasto). */
export function fmtCustoUsd(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return "";
  return v < 0.01 ? "menos de US$ 0,01" : `US$ ${v.toFixed(2).replace(".", ",")}`;
}
