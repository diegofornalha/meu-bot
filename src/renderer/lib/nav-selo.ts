/**
 * O selo de uma conversa do meu-bot na aba do Navegador (parte pura, testada). O id da conversa é a data em que ela
 * nasceu ("2026-12-22T14-36-38-022Z-1"): o selo mostrava os 8 primeiros caracteres, que eram "2026-12-" em todas as
 * abas do mês, e a pessoa via só "essa data" (22 dez 2026). Vale o título da conversa; sem título próprio, a hora em
 * que ela começou, que é o que a distingue das outras.
 */
const SEM_TITULO = new Set(["", "meu-bot", "conversa do meu-bot", "nova conversa"]);
/** Tamanho do texto do selo: a faixa de abas é estreita (iPhone Duo fechado) e o nome inteiro fica na dica. */
export const SELO_MAX = 18;
const horaLocal = (d: Date): string => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** A hora em que a conversa começou, lida do id; null se o id não tem esse formato. */
export function horaDaConversa(convId: string, formatar: (d: Date) => string = horaLocal): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-\d{3}Z(?:-\d+)?$/.exec(convId);
  if (m === null) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
  return Number.isNaN(d.getTime()) ? null : formatar(d);
}

export const cortarSelo = (nome: string): string => (nome.length <= SELO_MAX ? nome : `${nome.slice(0, SELO_MAX - 1).trimEnd()}…`);

/** O nome da conversa para o selo e a dica: o título dela, ou "conversa das 11:36" quando ela não tem título próprio. */
export function nomeDaConversa(rotulo: string, convId: string, formatar?: (d: Date) => string): string {
  const titulo = rotulo.replace(/\s+/g, " ").trim();
  if (!SEM_TITULO.has(titulo.toLowerCase())) return titulo;
  const hora = horaDaConversa(convId, formatar);
  return hora === null ? "conversa do meu-bot" : `conversa das ${hora}`;
}
