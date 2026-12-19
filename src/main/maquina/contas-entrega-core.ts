/**
 * Claude Code Compartilhado: o que o backend da máquina respondeu ao pedido de pôr uma conta no rodízio, pronto para a
 * tela. Puro, testado: a resposta vem de fora (status e corpo), e só o que passa pela régua segue adiante.
 */
import type { ConferenciaDoRodizio, ContasClaudeView, EntregaDeConta, RetiradaDoRodizio } from "../../shared/ipc";

const objeto = (v: unknown): Record<string, unknown> => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, 300) : null);

/**
 * `r` é a resposta de `POST /v1/meu-bot/contas-claude/<id>/compartilhar` (null = a máquina não respondeu); `relidas`, a
 * lista de contas lida depois de uma recusa. Aceita (200): o número da conta no rodízio, o aviso (se ela não saiu da
 * lista) e a lista que veio junto. Recusada: o código e o motivo da máquina. Um 404 sem o nosso código é backend de
 * antes desta rota.
 */
export function entregaDaResposta(r: { status: number; corpo: unknown } | null, relidas: ContasClaudeView | null): EntregaDeConta {
  if (r === null) return { ok: false, codigo: "sem-resposta", mensagem: "a máquina não respondeu; tente de novo", descartada: false, contas: relidas };
  const o = objeto(r.corpo);
  if (r.status === 200) {
    const e = objeto(o.entregue);
    const n = typeof e.n === "number" && Number.isInteger(e.n) && e.n >= 1 && e.n <= 999 ? e.n : null;
    return { ok: true, n, aviso: texto(e.aviso), contas: Array.isArray(o.contas) ? (o as unknown as ContasClaudeView) : relidas };
  }
  const err = objeto(o.error);
  const doBackend = typeof err.code === "string" && /^[a-z_-]{1,40}$/.test(err.code) ? err.code : null;
  const codigo = doBackend ?? (r.status === 404 ? "backend-antigo" : "erro");
  const mensagem = (doBackend !== null ? texto(err.message) : null) ?? (codigo === "backend-antigo" ? "o backend desta máquina ainda não sabe pôr contas no rodízio (atualize o backend no seletor)" : `a máquina respondeu ${r.status}`);
  return { ok: false, codigo, mensagem, descartada: doBackend !== null && err.descartada === true, contas: relidas };
}

/**
 * `r` é a resposta de `DELETE /v1/meu-bot/contas-claude/rodizio/<n>` (null = a máquina não respondeu); `relidas`, a
 * lista de contas lida depois de uma recusa. Aceita (200): a lista que veio junto, já sem a conta. Recusada: o código
 * e o motivo da máquina (`so_super`, `conta`, `fixa`, `antigo`…). Um 404 sem o nosso código é backend de antes desta rota.
 */
export function retiradaDaResposta(n: number, r: { status: number; corpo: unknown } | null, relidas: ContasClaudeView | null): RetiradaDoRodizio {
  if (r === null) return { ok: false, codigo: "sem-resposta", mensagem: "a máquina não respondeu; tente de novo", contas: relidas };
  const o = objeto(r.corpo);
  if (r.status === 200) return { ok: true, n, contas: Array.isArray(o.contas) ? (o as unknown as ContasClaudeView) : relidas };
  const err = objeto(o.error);
  const doBackend = typeof err.code === "string" && /^[a-z_-]{1,40}$/.test(err.code) ? err.code : null;
  const codigo = doBackend ?? (r.status === 404 ? "backend-antigo" : "erro");
  const mensagem = (doBackend !== null ? texto(err.message) : null) ?? (codigo === "backend-antigo" ? "o backend desta máquina ainda não sabe tirar contas do rodízio (atualize o backend no seletor)" : `a máquina respondeu ${r.status}`);
  return { ok: false, codigo, mensagem, contas: relidas };
}

/**
 * `r` é a resposta de `POST /v1/meu-bot/contas-claude/rodizio/conferir` (null = a máquina não respondeu); `relidas`, a
 * lista de contas lida depois de uma recusa. Aceita (200): quantas contas tiveram o uso relido, quantas não
 * responderam, e a lista que veio junto. Recusada: o código e o motivo da máquina (`so_super`, `cedo`, `ocupado`,
 * `antigo`…). Um 404 sem o nosso código é backend de antes desta rota.
 */
export function conferenciaDaResposta(r: { status: number; corpo: unknown } | null, relidas: ContasClaudeView | null): ConferenciaDoRodizio {
  if (r === null) return { ok: false, codigo: "sem-resposta", mensagem: "a máquina não respondeu; tente de novo", contas: relidas };
  const o = objeto(r.corpo);
  if (r.status === 200) {
    const c = objeto(o.conferido);
    const inteiro = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 999 ? v : 0);
    return { ok: true, conferidas: inteiro(c.conferidas), falhas: inteiro(c.falhas), contas: Array.isArray(o.contas) ? (o as unknown as ContasClaudeView) : relidas };
  }
  const err = objeto(o.error);
  const doBackend = typeof err.code === "string" && /^[a-z_-]{1,40}$/.test(err.code) ? err.code : null;
  const codigo = doBackend ?? (r.status === 404 ? "backend-antigo" : "erro");
  const mensagem = (doBackend !== null ? texto(err.message) : null) ?? (codigo === "backend-antigo" ? "o backend desta máquina ainda não confere todas as contas de uma vez (atualize o backend no seletor)" : `a máquina respondeu ${r.status}`);
  return { ok: false, codigo, mensagem, contas: relidas };
}
