/**
 * Marcas de uma conversa que a pessoa põe à mão (molde do Conductor): fixar no topo da lista e marcar como não lida.
 * As duas ficam gravadas na conversa (conversations.json), então sobrevivem a fechar e abrir o app. Puro, usado pelo
 * main (confere o que vem do disco) e pelo renderer (monta a lista e o menu). Testado em
 * scripts/tests/conversa-marcas.test.mjs.
 */

/** A data em que a conversa foi fixada, como veio do disco; qualquer coisa que não seja uma data é como se não houvesse. */
export const fixadaGuardada = (v: unknown): string | undefined => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : undefined);

/**
 * Separa as fixadas do resto. As fixadas ficam na ordem em que a pessoa fixou (a primeira em cima): é uma lista
 * que ela arruma, e não pode pular de lugar a cada resposta. O resto segue como veio (a lista agrupa por data).
 */
export function separarFixadas<T extends { pinnedAt?: string | undefined; id: string }>(rows: readonly T[]): { fixadas: T[]; resto: T[] } {
  const fixadas: T[] = [], resto: T[] = [];
  for (const r of rows) (r.pinnedAt === undefined ? resto : fixadas).push(r);
  fixadas.sort((a, b) => (a.pinnedAt ?? "").localeCompare(b.pinnedAt ?? "") || a.id.localeCompare(b.id));
  return { fixadas, resto };
}

/** O que o menu da conversa sabe dela para escolher os rótulos. */
export interface EstadoDasMarcas { pinned: boolean; unread: boolean; archived: boolean }
export type AcaoDeMarca = "pin" | "unpin" | "mark-unread" | "mark-read";
/** Os dois itens de marca do menu, no estado certo. Arquivada não se fixa (ela nem está na lista). */
export function itensDeMarca(e: EstadoDasMarcas): { rotulo: string; acao: AcaoDeMarca; ligado: boolean }[] {
  return [
    e.unread ? { rotulo: "Marcar como lida", acao: "mark-read", ligado: true } : { rotulo: "Marcar como não lida", acao: "mark-unread", ligado: true },
    e.pinned ? { rotulo: "Desafixar", acao: "unpin", ligado: true } : { rotulo: "Fixar", acao: "pin", ligado: !e.archived },
  ];
}
