/**
 * O retrato da máquina e a leitura das conversas para o controle externo (25 nov), nas partes que não dependem do
 * Electron. Puro, testado; quem chama as funções do app é o estado.ts.
 */
/** Uma parte do retrato que demora ou falha não derruba as outras: vira `{ erro }`. */
export async function parte<T>(f: () => T | Promise<T>, ms = 8000): Promise<T | { erro: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(f),
      new Promise<never>((_r, rej) => { timer = setTimeout(() => rej(new Error(`não respondeu em ${Math.round(ms / 1000)} s`)), ms); }),
    ]);
  } catch (e) { return { erro: e instanceof Error ? e.message : String(e) }; }
  finally { if (timer !== undefined) clearTimeout(timer); }
}

// Largo de propósito: o retrato junta settingsView, claudeAuthInfo, contaStatus… e um campo novo com segredo não pode
// depender de alguém lembrar deste filtro. Campo legítimo que cair aqui (um "keybinding") se libera caso a caso.
const SEGREDO = /token|secret|senha|password|passwd|chave|key|cookie|authorization|credential|session|refresh/i;
/** Tira do retrato qualquer campo com cara de segredo, em qualquer profundidade: o estado é para ler, não para autenticar. */
export function semSegredos(v: unknown, fundo = 0): unknown {
  if (v === null || typeof v !== "object" || fundo > 8) return v;
  if (Array.isArray(v)) return v.map((x) => semSegredos(x, fundo + 1));
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !SEGREDO.test(k)).map(([k, x]) => [k, semSegredos(x, fundo + 1)]));
}

interface Mensagem { role: string; content: string }
interface Guardada { id: string; title?: string; host: string; model: string; messages: readonly Mensagem[]; updatedAt: string; archived: boolean; openAsTab: boolean; retomarEm?: number; claude?: { sessionId: string }; claudeAntigas?: readonly string[] }

/** Uma linha por conversa: o bastante para escolher qual ler. `sessao`: o nome do .jsonl do Claude Code na máquina, quando já existe. `retomaEm`: a resposta parou no limite de uso e o app manda o "continue" sozinho nessa hora. */
export function resumoDaConversa(c: Guardada, ocupada: boolean): Record<string, unknown> {
  const primeira = c.messages.find((m) => m.role === "user")?.content ?? "";
  return { id: c.id, titulo: c.title ?? (primeira.replace(/\s+/g, " ").trim().slice(0, 60) || "(sem mensagens)"), maquina: c.host, modelo: c.model, mensagens: c.messages.length, atualizadaEm: c.updatedAt, arquivada: c.archived, aberta: c.openAsTab, ocupada, ...(c.claude === undefined ? {} : { sessao: c.claude.sessionId }), ...(c.claudeAntigas === undefined ? {} : { sessoesAntigas: c.claudeAntigas.slice(-5) }), ...(c.retomarEm === undefined ? {} : { retomaEm: new Date(c.retomarEm).toISOString() }) };
}

/** App sem conversa com o agente (um dedicado só de módulos, por exemplo) recusa as três leituras de conversa. */
export function exigirConversas(temChat: boolean): void { if (!temChat) throw new Error("este app não tem conversas com o agente"); }
/** A conversa pedida, entre as da máquina da janela: id de outra máquina ou inventado não acha nada. */
export function conversaPedida<T extends { id: string }>(daMaquina: readonly T[], id: unknown): T {
  const c = typeof id === "string" ? daMaquina.find((x) => x.id === id) : undefined;
  if (c === undefined) throw new Error("conversa não encontrada nesta máquina: veja os ids em conversas_listar");
  return c;
}

/** As últimas mensagens (padrão 20, teto 100), cada uma cortada em 4000 caracteres, com a posição dela na conversa. */
export function ultimasMensagens(messages: readonly Mensagem[], ultimas: unknown): { indice: number; de: string; texto: string; cortada: boolean }[] {
  const n = typeof ultimas === "number" && Number.isInteger(ultimas) && ultimas > 0 ? Math.min(ultimas, 100) : 20;
  const ini = Math.max(0, messages.length - n);
  return messages.slice(ini).map((m, i) => ({ indice: ini + i, de: m.role === "user" ? "pessoa" : "agente", texto: m.content.slice(0, 4000), cortada: m.content.length > 4000 }));
}
