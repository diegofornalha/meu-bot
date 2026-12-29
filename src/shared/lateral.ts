/** Pergunta ao lado de uma conversa (backend 1.18.43, backend-colima/lateral.js): o que vai no pedido e o que se aceita. Puro, com teste. */
export const MODELO_LATERAL = "lateral";
export const CABECALHO_LATERAL = "X-Meu-Bot-Lateral-De";
/** Começo da mensagem de sistema com a conversa em texto: o backend só a usa quando a sessão não existe mais nele. */
export const MARCA_LATERAL = "[conversa em texto]";
export const MAX_PERGUNTA = 8000;
const MAX_TEXTO = 40_000, MAX_TROCAS = 40, MAX_RESPOSTA = 200_000;

export interface FalaLateral { role: "user" | "assistant"; content: string }

/** O fim da conversa em texto, até o limite: o mais recente é o que mais importa para a pergunta. */
export function conversaEmTexto(mensagens: readonly { role: string; content: string }[], max: number = MAX_TEXTO): string {
  const partes: string[] = [];
  let sobra = max;
  for (const m of [...mensagens].reverse()) {
    const t = `${m.role === "user" ? "Pessoa" : "Assistente"}: ${m.content}`;
    if (t.length > sobra) { if (partes.length === 0) partes.unshift(`…${t.slice(-sobra)}`); else partes.unshift("(o começo ficou de fora)"); break; }
    partes.unshift(t); sobra -= t.length;
  }
  return partes.join("\n\n");
}

/** As falas do painel, conferidas: alternam pessoa e assistente e terminam em resposta. null = não serve. */
export function lerFalas(v: unknown): FalaLateral[] | null {
  if (!Array.isArray(v) || v.length > MAX_TROCAS * 2 || v.length % 2 !== 0) return null;
  const falas: FalaLateral[] = [];
  for (const [i, f] of v.entries()) {
    const { role, content } = (f ?? {}) as Partial<FalaLateral>;
    if (role !== (i % 2 === 0 ? "user" : "assistant") || typeof content !== "string" || content === "" || content.length > MAX_RESPOSTA) return null;
    falas.push({ role, content });
  }
  return falas;
}

/** As mensagens do pedido: a conversa em texto (marcada), o que já se falou ao lado e a pergunta. */
export function mensagensDaLateral(conversa: readonly { role: string; content: string }[], falas: readonly FalaLateral[], pergunta: string): { role: "system" | "user" | "assistant"; content: string }[] {
  return [{ role: "system", content: `${MARCA_LATERAL}\n${conversaEmTexto(conversa)}` }, ...falas.slice(-MAX_TROCAS), { role: "user", content: pergunta }];
}
