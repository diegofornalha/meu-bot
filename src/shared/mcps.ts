/**
 * Os MCPs de um turno: a CLI do Claude lista os servidores antes de responder, com o estado de cada um, e o backend
 * repassa (`x_meu_bot.mcps`, a partir do 1.18.54). O main lê o chunk com `lerMcps` e a linha de uso conta
 * (`buildSegments`, lib/status-line.ts). Puro: testável com node --test.
 */

/** Um MCP do turno, com o estado como a CLI diz (`connected`, `failed`, `needs-auth`…): quem mostra decide o que é aviso. */
export interface McpDoTurno { nome: string; estado: string }

/** Lê o `x_meu_bot.mcps` do chunk. undefined = não veio, ou veio fora do combinado; [] = o turno não tem nenhum MCP. */
export function lerMcps(v: unknown): McpDoTurno[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.flatMap((m: unknown) => {
    const { nome, estado } = (m ?? {}) as { nome?: unknown; estado?: unknown };
    return typeof nome === "string" && nome !== "" && typeof estado === "string" ? [{ nome, estado }] : [];
  });
}
