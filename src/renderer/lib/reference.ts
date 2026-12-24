/**
 * "Copiar ID": uma linha por conversa, legível por gente e por IA, apontando onde ela mora na máquina.
 * Puro (sem DOM): o renderer copia e avisa. Três formas:
 *   meu-bot · colima · ~/.claude/projects/-home-box-chat-workspace/<uuid>.jsonl
 *   whatsapp · colima · +5516992294486 · agent:main:whatsapp:direct:+5516992294486 · sessão <uuid>
 *   meu-bot · colima · conversa <id do app> (ainda sem transcrição na máquina: mande uma mensagem e copie de novo)
 * E a página de um módulo (o clique na aba dela copia): de qual módulo é, de onde ele veio e em que tela está.
 *   módulo · colima · video-flovatar · Estúdio Flovatar · v0.29.1 · dono/repo@c2cfb78 · porta 8884 · /
 */
import type { BotChat, ClaudeSessionRef, WhatsappChat, WhatsappGroup } from "../../shared/ipc";

/** Conversa dela com o meu-bot vista no espelho do admin: o .jsonl do Claude Code, ou o diário do backend (provedores fora do Claude Code). */
export const botReferenceText = (chat: Pick<BotChat, "project" | "sessionId"> & { source?: BotChat["source"] }, machine: string): string =>
  chat.source === "app"
    ? `meu-bot · ${machine} · ~/.local/share/meu-bot/conversas/${chat.sessionId}.jsonl`
    : `meu-bot · ${machine} · ~/.claude/projects/${chat.project}/${chat.sessionId}.jsonl`;

/** Caminho absoluto da máquina (vem do backend) encurtado para ~ quando está na home. */
const tildify = (file: string): string => file.replace(/^\/root(?=\/)/, "~").replace(/^\/(?:home|Users)\/[^/]+(?=\/)/, "~");

/** Modelos que rodam pelo Claude Code na máquina (e por isso têm um .jsonl lá); os outros (os de módulo, o modo grátis) só existem no app. */
const CLAUDE_MODELS = new Set(["claudecode", "agente"]);
/**
 * Conversa deste app: a sessão do Claude Code quando o backend já a conhece; senão, o id do app, dizendo por quê:
 * modelo que não passa pelo Claude Code (o histórico fica só no app) ou conversa que ainda não teve turno.
 */
export function conversationReferenceText(conversationId: string, machine: string, claude: ClaudeSessionRef | null, model = ""): string {
  if (claude !== null) return `meu-bot · ${machine} · ${tildify(claude.file)}`;
  if (model !== "" && !CLAUDE_MODELS.has(model)) return `meu-bot · ${machine} · conversa ${conversationId} · ${model} (o histórico fica só neste app, não há transcrição na máquina)`;
  return `meu-bot · ${machine} · conversa ${conversationId} (ainda sem transcrição na máquina: mande uma mensagem e copie de novo)`;
}

/** Conversa do WhatsApp: número, chave da sessão do OpenClaw e o UUID atual; uma linha por sessão (principal inclusive). */
export function waReferenceText(chat: Pick<WhatsappChat, "number" | "sessionKeys" | "sessionIds">, machine: string): string {
  const head = `whatsapp · ${machine} · +${chat.number}`;
  if (chat.sessionKeys.length === 0) return `${head} · (sem sessão do agente ainda)`;
  return chat.sessionKeys.map((k) => { const id = chat.sessionIds[k]; return `${head} · ${k}${id === undefined ? "" : ` · sessão ${id}`}`; }).join("\n");
}

/**
 * Grupo do WhatsApp: nome, jid, chave e UUID da sessão do OpenClaw e, quando achada, a transcrição do Claude Code
 * (o .jsonl que o agente grava na máquina), numa segunda linha.
 */
export function grupoReferenceText(g: Pick<WhatsappGroup, "jid" | "nome" | "sessionKey" | "sessionId" | "transcript"> & { apelido?: string | null }, machine: string): string {
  const head = `whatsapp · ${machine} · grupo "${g.apelido ?? g.nome ?? "sem nome"}" · ${g.jid}`;
  if (g.sessionKey === null) return `${head} · (sem sessão do agente ainda: ele não recebeu nada deste grupo; no Hermes, confira se o grupo não está sendo recusado em ~/.hermes/whatsapp/bridge.log)`;
  const linha = `${head} · ${g.sessionKey}${g.sessionId === null ? "" : ` · sessão ${g.sessionId}`}`;
  return g.transcript === null ? linha : `${linha}\nwhatsapp · ${machine} · ${g.transcript}`;
}

/** O que a referência usa de um módulo (um recorte de ModuloVista, shared/ipc/modulos.ts). */
export interface ModuloParaReferencia {
  id: string;
  versao: string;
  estado: { versao: string | null };
  pagina: { rotulo: string; porta: number; caminho: string } | null;
  repo: { url: string; commit: string } | null;
  origem: { repositorio: string; commit: string } | null;
}
/** "dono/nome" de uma URL do GitHub; outra URL fica inteira, sem usuário nem senha. */
const repoCurto = (url: string): string => url.replace(/^(https?:\/\/)[^/@]*@/, "$1").replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "");
const commitCurto = (c: string): string => c.slice(0, 7);
/**
 * Onde a página está: caminho e fragmento do endereço do <webview>. A query fica de fora (pode levar dado da pessoa),
 * e o host também (é a porta do túnel neste computador, que muda a cada abertura). Sem endereço, o caminho de entrada.
 */
export function caminhoDaPagina(endereco: string | null, entrada: string): string {
  if (endereco === null || endereco === "") return entrada;
  try { const u = new URL(endereco); return `${u.pathname}${u.hash}`; } catch { return entrada; }
}
/**
 * Página de um módulo: id (a pasta e o manifesto dele), nome da aba, versão instalada, repositório e commit de onde
 * veio (o importado pelo link, o `repo` de um agregador ou o repositório do produto, `fonte`), porta do serviço na
 * máquina e a tela aberta. Uma linha, para colar numa IA e ela achar o código certo.
 */
export function moduloReferenceText(m: ModuloParaReferencia, machine: string, fonte: { repositorio: string; commit: string | null } | null, endereco: string | null): string {
  const de = m.origem !== null ? `${m.origem.repositorio}@${commitCurto(m.origem.commit)}`
    : m.repo !== null ? `${repoCurto(m.repo.url)}@${commitCurto(m.repo.commit)}`
    : fonte !== null && fonte.repositorio !== "" ? `${fonte.repositorio}${fonte.commit !== null ? `@${commitCurto(fonte.commit)}` : ""}`
    : null;
  const partes = [`módulo`, machine, m.id];
  if (m.pagina !== null) partes.push(m.pagina.rotulo);
  partes.push(`v${m.estado.versao ?? m.versao}`);
  if (de !== null) partes.push(de);
  if (m.pagina !== null) partes.push(`porta ${m.pagina.porta}`, caminhoDaPagina(endereco, m.pagina.caminho));
  return partes.join(" · ");
}
