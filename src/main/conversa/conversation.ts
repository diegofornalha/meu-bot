import type { FalaLateral } from "../../shared/lateral";
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { ClaudeSessionRef, BackendModel, OrigemClaudeCode, SuporteNaConversa, WhatsappOrigin, WhatsappThreadMessage } from "../../shared/ipc";
import { getBackendModel, getLastHost, isBackendModel, isValidHost } from "../app/settings";
import { trocaPendente } from "../../shared/modelos";
import { retomarEmGuardado } from "../../shared/retomada";
import { usoGuardado, type UsoDaConversa } from "../../shared/uso-conversa";
import { fixadaGuardada } from "../../shared/conversa-marcas";
import { LOCAL_HOST } from "../maquina/localBackend";
import { nextOrderAmong, reorderWithin } from "./order";
import type { SummaryState } from "./context";
import { lerMexeu, type Mexeu } from "../../shared/desfazer";
import { anexosGuardados, type AnexoGuardado } from "./anexos-core";
import { sessoesGuardadas } from "./sessoes-core";

export interface BackendMessage {
  role: "user" | "assistant";
  content: string;
  /** Linha de contexto injetada pelo app (ex.: troca de modelo). Vai ao backend junto do conteúdo; nunca aparece na tela. */
  note?: string;
  /** Quem respondeu de fato (X-Provider). Só nas de assistant; não vai ao backend. */
  provider?: string;
  /** Aviso de fallback do backend neste turno, guardado para a tela. Não vai ao backend. */
  fallback?: string;
  /** Arquivos que esta resposta mudou na pasta de trabalho, para Ver e Desfazer. Não vai ao backend. */
  mexeu?: Mexeu;
  /** Arquivos anexados (add-on meu-bot-anexos): o caminho é o da máquina do bot; vai ao backend no fim do texto. */
  anexos?: AnexoGuardado[];
  /** Mandada pelo celular (Acesso pela web). Não vai ao backend. */
  pelaWeb?: true;
}

export interface Conversation {
  id: string;
  title?: string;
  /** Modelo do backend usado nesta conversa. */
  model: BackendModel;
  /** Host SSH (máquina) desta conversa; fixo desde a criação. */
  host: string;
  /** Histórico no formato OpenAI-compatível do backend. */
  backendMessages: BackendMessage[];
  /** Troca de modelo ainda não comunicada ao backend; vira nota na próxima mensagem. Transitório. */
  pendingSwitch?: { from: BackendModel; to: BackendModel };
  createdAt: string;
  updatedAt: string;
  /** Posição da aba; menor fica mais à esquerda. */
  order: number;
  archived: boolean;
  /** Aberta como aba; fechar a aba não apaga a conversa. */
  openAsTab: boolean;
  branchedFrom?: { id: string; index: number };
  /** Trazida de uma conversa do WhatsApp ("Ramificar daqui" no espelho). */
  fromWhatsapp?: WhatsappOrigin;
  /** Trazida de uma sessão do terminal (Importar do Claude Code). */
  fromClaudeCode?: OrigemClaudeCode;
  /** Contexto trazido que ainda não foi ao backend; vira nota da próxima mensagem da pessoa. */
  pendingNote?: string;
  /** Sessão do Claude Code na máquina (o .jsonl), lida do backend depois de um turno; para "Copiar ID". */
  claude?: ClaudeSessionRef;
  /** Ids das sessões anteriores: o backend só lembra a sessão por horas e depois abre outra. Para apagar todas e abrir links antigos. */
  claudeAntigas?: string[];
  /** A resposta parou no limite de uso: quando a janela retoma sozinha (epoch ms, src/shared/retomada.ts). */
  retomarEm?: number;
  /** A soma do que os turnos desta conversa gastaram (shared/uso-conversa.ts); ausente = nenhum turno informou uso. */
  uso?: UsoDaConversa;
  /** Fixada no topo da lista desde esta data (shared/conversa-marcas.ts); ausente = não fixada. */
  pinnedAt?: string;
  /** Não lida: chegou resposta com a conversa fora da frente, ou a pessoa marcou à mão. Abrir a conversa apaga. */
  unread?: boolean;
  /** Quantas respostas seguidas pararam no limite (transitório: decide quando parar de insistir). */
  limitesSeguidos?: number;
  /** Mensagens do Suporte Claude (fora de backendMessages: o histórico do agente e os índices dele não mudam). */
  suporte?: SuporteNaConversa[];
  /** Resumo do meio da conversa, gerado em background. */
  summary?: SummaryState;
  /** Turnos do usuário desde a última extração de memória. */
  userTurnsSinceMemory: number;
  /** Quantas mensagens do histórico a sessão do backend já conhece (retomada de sessão). */
  serverSeen: number;
  /** O último turno foi retomado no servidor (então não precisa resumir no cliente). */
  lastResumed: boolean;
  /** Há um resumo sendo gerado agora. */
  summarizing: boolean;
  /** Cancela o turno em andamento (botão Parar). */
  abort?: AbortController;
  busy: boolean;
  /** Conversa excluída: um turno em andamento descarta a resposta. */
  closed: boolean;
}

/** Forma gravada em disco e enviada ao renderer na abertura. */
export interface StoredConversation {
  id: string;
  title?: string;
  model: BackendModel;
  host: string;
  messages: BackendMessage[];
  createdAt: string;
  updatedAt: string;
  order: number;
  archived: boolean;
  openAsTab: boolean;
  branchedFrom?: { id: string; index: number };
  fromWhatsapp?: WhatsappOrigin;
  fromClaudeCode?: OrigemClaudeCode;
  pendingNote?: string;
  claude?: ClaudeSessionRef;
  claudeAntigas?: string[];
  retomarEm?: number;
  uso?: UsoDaConversa;
  pinnedAt?: string;
  unread?: boolean;
  suporte?: SuporteNaConversa[];
  summary?: SummaryState;
  userTurnsSinceMemory?: number;
  serverSeen?: number;
}

/** Uma conversa por aba, identificada pelo id que o renderer recebe. */
const conversations = new Map<string, Conversation>();
let counter = 0;

const storePath = (): string => path.join(app.getPath("userData"), "conversations.json");
const newId = (): string => `${new Date().toISOString().replace(/[:.]/g, "-")}-${++counter}`;

const toStored = (c: Conversation): StoredConversation => ({
  id: c.id, ...(c.title === undefined ? {} : { title: c.title }), model: c.model, host: c.host,
  messages: c.backendMessages, createdAt: c.createdAt, updatedAt: c.updatedAt, order: c.order,
  archived: c.archived, openAsTab: c.openAsTab,
  ...(c.branchedFrom === undefined ? {} : { branchedFrom: c.branchedFrom }),
  ...(c.fromWhatsapp === undefined ? {} : { fromWhatsapp: c.fromWhatsapp }),
  ...(c.fromClaudeCode === undefined ? {} : { fromClaudeCode: c.fromClaudeCode }),
  ...(c.pendingNote === undefined ? {} : { pendingNote: c.pendingNote }),
  ...(c.claude === undefined ? {} : { claude: c.claude }),
  ...(c.claudeAntigas === undefined ? {} : { claudeAntigas: c.claudeAntigas }),
  ...(c.retomarEm === undefined ? {} : { retomarEm: c.retomarEm }),
  ...(c.uso === undefined ? {} : { uso: c.uso }),
  ...(c.pinnedAt === undefined ? {} : { pinnedAt: c.pinnedAt }),
  ...(c.unread === true ? { unread: true } : {}),
  ...(c.suporte === undefined || c.suporte.length === 0 ? {} : { suporte: c.suporte.map((m) => ({ ...m })) }),
  ...(c.summary === undefined ? {} : { summary: c.summary }),
  userTurnsSinceMemory: c.userTurnsSinceMemory,
  serverSeen: c.serverSeen,
});

const validSummary = (v: unknown, length: number): SummaryState | undefined => {
  const s = v as Partial<SummaryState> | undefined;
  if (s === undefined || s === null || typeof s.text !== "string" || typeof s.coveredUntil !== "number" || s.coveredUntil > length) return undefined;
  return { text: s.text, coveredUntil: s.coveredUntil, updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : "" };
};

/** Ordem é por máquina: cada janela reordena só as suas abas. */
const nextOrder = (host: string): number => nextOrderAmong([...conversations.values()].filter((c) => c.host === host).map((c) => c.order));

/** Reordena pelas ids recebidas, só entre conversas da máquina; desconhecidas ignoradas, ausentes vão para o fim. */
export function reorderConversations(ids: string[], host: string): void {
  const orders = reorderWithin([...conversations.values()].map((c) => ({ id: c.id, host: c.host, order: c.order })), ids, host);
  for (const [id, order] of orders) { const c = conversations.get(id); if (c !== undefined) c.order = order; }
  persistConversations();
}

const MAX_TITLE = 60;

export function renameConversation(id: string, title: string): void {
  const conv = conversations.get(id);
  if (conv === undefined) return;
  const clean = title.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);
  if (clean === "") delete conv.title;
  else conv.title = clean;
  persistConversations();
}

/** Grava todas as conversas de uma vez, atomicamente. Pequeno o bastante para isso. */
export function persistConversations(): void {
  try {
    const target = storePath();
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const list = [...conversations.values()].map(toStored);
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, conversations: list }, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, target);
  } catch {
    /* persistência é cortesia; nunca derruba o chat */
  }
}

/** Mensagens do WhatsApp gravadas na conversa; formato inválido fica de fora (a aba só não mostra o trecho). */
function waMessages(v: unknown): { messages?: WhatsappThreadMessage[] } {
  if (!Array.isArray(v)) return {};
  const messages = v.filter((m): m is WhatsappThreadMessage => m !== null && typeof m === "object"
    && (m.role === "contact" || m.role === "agent") && typeof m.text === "string" && typeof m.at === "string")
    .map((m) => ({ role: m.role, text: m.text, at: m.at }));
  return { messages };
}

/** A origem gravada de uma conversa trazida do Claude Code; fora do formato, a conversa fica sem a linha de origem. */
function origemGuardada(v: unknown): { fromClaudeCode?: OrigemClaudeCode } {
  const o = v as Partial<OrigemClaudeCode> | null | undefined;
  if (o === null || typeof o !== "object" || typeof o.sessao !== "string" || typeof o.projeto !== "string" || typeof o.ate !== "string") return {};
  return { fromClaudeCode: {
    sessao: o.sessao, projeto: o.projeto, ate: o.ate, fora: typeof o.fora === "number" ? o.fora : 0,
    ...(typeof o.branch === "string" ? { branch: o.branch } : {}), ...(typeof o.repo === "string" ? { repo: o.repo } : {}),
  } };
}

/** Mensagens do suporte gravadas na conversa; as inválidas ficam de fora. */
function suporteGuardado(v: unknown, length: number): SuporteNaConversa[] {
  if (!Array.isArray(v)) return [];
  return v.filter((m): m is SuporteNaConversa => m !== null && typeof m === "object" && typeof m.id === "string" && typeof m.texto === "string" && typeof m.em === "string" && typeof m.depoisDe === "number")
    .map((m) => ({ id: m.id, texto: m.texto, em: m.em, depoisDe: Math.max(0, Math.min(Math.floor(m.depoisDe), length)) }));
}

/** Carrega o que foi salvo na última execução. Chamar uma vez, após app.whenReady(). */
export function loadConversations(): void {
  try {
    const raw = JSON.parse(fs.readFileSync(storePath(), "utf8")) as { conversations?: unknown };
    if (!Array.isArray(raw.conversations)) return;
    let fallbackOrder = 0;
    for (const item of raw.conversations as Partial<StoredConversation>[]) {
      if (typeof item.id !== "string" || !Array.isArray(item.messages)) continue;
      const order = typeof item.order === "number" && Number.isFinite(item.order) ? item.order : fallbackOrder;
      fallbackOrder = Math.max(fallbackOrder, order) + 1;
      const messages = item.messages.filter(
        (m): m is BackendMessage => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string",
      ).map((m): BackendMessage => ({
        role: m.role, content: m.content,
        ...(typeof m.note === "string" ? { note: m.note } : {}),
        ...(typeof m.provider === "string" && m.provider !== "" ? { provider: m.provider } : {}),
        ...(typeof m.fallback === "string" && m.fallback !== "" ? { fallback: m.fallback } : {}),
        ...((): { mexeu?: Mexeu } => { const x = lerMexeu(m.mexeu); return x === null ? {} : { mexeu: x }; })(),
        ...((): { anexos?: AnexoGuardado[] } => { const a = anexosGuardados(m.anexos); return a.length === 0 ? {} : { anexos: a }; })(),
        ...(m.pelaWeb === true ? { pelaWeb: true as const } : {}),
      }));
      const now = new Date().toISOString();
      const host = typeof item.host === "string" && isValidHost(item.host) ? item.host : (getLastHost() ?? LOCAL_HOST);
      conversations.set(item.id, {
        id: item.id, backendMessages: messages,
        model: isBackendModel(item.model) ? item.model : getBackendModel(host),
        host,
        ...(typeof item.title === "string" && item.title.trim() !== "" ? { title: item.title.slice(0, MAX_TITLE) } : {}),
        createdAt: typeof item.createdAt === "string" ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : now,
        order,
        archived: item.archived === true,
        openAsTab: item.openAsTab !== false,
        ...(item.branchedFrom !== undefined && typeof item.branchedFrom === "object" && item.branchedFrom !== null
          && typeof item.branchedFrom.id === "string" && typeof item.branchedFrom.index === "number"
          ? { branchedFrom: { id: item.branchedFrom.id, index: item.branchedFrom.index } } : {}),
        ...((): { fromWhatsapp?: WhatsappOrigin } => {
          const w = item.fromWhatsapp as Partial<WhatsappOrigin> | undefined;
          return w !== undefined && w !== null && typeof w.number === "string" && typeof w.name === "string" && typeof w.count === "number" && typeof w.until === "string"
            ? { fromWhatsapp: { number: w.number, name: w.name, count: w.count, until: w.until, ...waMessages(w.messages) } } : {};
        })(),
        ...origemGuardada(item.fromClaudeCode),
        ...(typeof item.pendingNote === "string" && item.pendingNote !== "" ? { pendingNote: item.pendingNote } : {}),
        ...((): { claude?: ClaudeSessionRef } => {
          const c = item.claude as Partial<ClaudeSessionRef> | undefined;
          return c !== undefined && c !== null && typeof c.sessionId === "string" && typeof c.file === "string" && typeof c.profile === "string" ? { claude: { sessionId: c.sessionId, file: c.file, profile: c.profile } } : {};
        })(),
        ...((): { claudeAntigas?: string[] } => { const ids = sessoesGuardadas(item.claudeAntigas); return ids.length === 0 ? {} : { claudeAntigas: ids }; })(),
        ...((): { retomarEm?: number } => { const em = retomarEmGuardado(item.retomarEm); return em === undefined ? {} : { retomarEm: em }; })(),
        ...((): { uso?: UsoDaConversa } => { const uso = usoGuardado(item.uso); return uso === undefined ? {} : { uso }; })(),
        // Arquivada não fica fixada (ela sai da lista); a marca de não lida só vale como `true`.
        ...((): { pinnedAt?: string } => { const em = fixadaGuardada(item.pinnedAt); return em === undefined || item.archived === true ? {} : { pinnedAt: em }; })(),
        ...(item.unread === true ? { unread: true } : {}),
        ...((): { suporte?: SuporteNaConversa[] } => { const sp = suporteGuardado(item.suporte, messages.length); return sp.length === 0 ? {} : { suporte: sp }; })(),
        ...((): { summary?: SummaryState } => { const sm = validSummary(item.summary, messages.length); return sm === undefined ? {} : { summary: sm }; })(),
        userTurnsSinceMemory: typeof item.userTurnsSinceMemory === "number" ? item.userTurnsSinceMemory : 0,
        serverSeen: typeof item.serverSeen === "number" && item.serverSeen <= messages.length ? item.serverSeen : 0,
        lastResumed: false,
        summarizing: false,
        busy: false, closed: false,
      });
    }
  } catch {
    /* sem arquivo ou inválido: começa vazio */
  }
}

export function createConversation(host: string, model: BackendModel = getBackendModel(host)): Conversation {
  const now = new Date().toISOString();
  const conv: Conversation = {
    id: newId(), model, host, backendMessages: [], createdAt: now, updatedAt: now, order: nextOrder(host),
    archived: false, openAsTab: true, userTurnsSinceMemory: 0, serverSeen: 0, lastResumed: false, summarizing: false, busy: false, closed: false,
  };
  conversations.set(conv.id, conv);
  persistConversations();
  return conv;
}

export const getConversation = (id: string): Conversation | undefined => conversations.get(id);

/** Troca o modelo da conversa; um turno em andamento continua no modelo com que começou. */
export function setConversationModel(id: string, model: BackendModel): void {
  const conv = conversations.get(id);
  if (conv === undefined || !isBackendModel(model)) return;
  if (conv.model === model) return;
  // Com histórico, o próximo turno avisa o novo modelo de quem respondeu antes (senão ele assume que foi ele).
  const troca = trocaPendente(conv.model, model, conv.pendingSwitch, conv.backendMessages.length > 0);
  if (troca === undefined) delete conv.pendingSwitch; else conv.pendingSwitch = troca;
  conv.model = model;
  persistConversations();
}

/** Alguma conversa aguardando resposta do backend. */
export const anyConversationBusy = (): boolean => [...conversations.values()].some((c) => c.busy);

/** Alguma conversa da máquina em turno ou resumo (o túnel não deve cair). */
export const hostBusy = (host: string): boolean => [...conversations.values()].some((c) => c.host === host && (c.busy || c.summarizing));

export const getStoredConversation = (id: string): StoredConversation | undefined => {
  const conv = conversations.get(id);
  return conv === undefined ? undefined : toStored(conv);
};

/** Fechar a aba: a conversa continua na lista lateral. */
export function closeTab(id: string): void {
  const conv = conversations.get(id);
  if (conv === undefined) return;
  conv.openAsTab = false;
  persistConversations();
}

/** Abrir como aba (desarquiva se preciso) e devolver a conversa. */
export function openConversation(id: string): StoredConversation | undefined {
  const conv = conversations.get(id);
  if (conv === undefined) return undefined;
  conv.openAsTab = true;
  conv.archived = false;
  persistConversations();
  return toStored(conv);
}

export function archiveConversation(id: string, archived: boolean): void {
  const conv = conversations.get(id);
  if (conv === undefined) return;
  conv.archived = archived;
  if (archived) { conv.openAsTab = false; delete conv.pinnedAt; }
  persistConversations();
}

/** Fixa a conversa no topo da lista, ou solta. Fixar de novo não muda a data (a ordem das fixadas é a de quando entraram). */
export function pinConversation(id: string, pinned: boolean): void {
  const conv = conversations.get(id);
  if (conv === undefined || (pinned && conv.archived)) return;
  if (pinned) conv.pinnedAt ??= new Date().toISOString(); else delete conv.pinnedAt;
  persistConversations();
}

/** Marca a conversa como não lida, ou como lida. Não mexe na data dela: marcar não é atividade. */
export function markConversationUnread(id: string, unread: boolean): void {
  const conv = conversations.get(id);
  if (conv === undefined || (conv.unread === true) === unread) return;
  if (unread) conv.unread = true; else delete conv.unread;
  persistConversations();
}

const copyTitleBase = (conv: Conversation): string => {
  const base = conv.title ?? conv.backendMessages.find((m) => m.role === "user")?.content ?? "Conversa";
  return base.replace(/\s+/g, " ").trim().slice(0, 40);
};

function cloneFrom(conv: Conversation, messages: BackendMessage[], title: string, branchedFrom?: { id: string; index: number }): Conversation {
  const now = new Date().toISOString();
  const copy: Conversation = {
    id: newId(), model: conv.model, host: conv.host, title: title.slice(0, MAX_TITLE),
    backendMessages: messages.map((m) => ({ ...m })), createdAt: now, updatedAt: now, order: nextOrder(conv.host),
    archived: false, openAsTab: true, userTurnsSinceMemory: 0, serverSeen: 0, lastResumed: false, summarizing: false, busy: false, closed: false,
    ...(branchedFrom === undefined ? {} : { branchedFrom }),
  };
  conversations.set(copy.id, copy);
  persistConversations();
  return copy;
}

export function duplicateConversation(id: string): StoredConversation | undefined {
  const conv = conversations.get(id);
  if (conv === undefined || conv.busy) return undefined;
  return toStored(cloneFrom(conv, conv.backendMessages, `${copyTitleBase(conv)} (cópia)`));
}

/** Ramifica a partir da mensagem `index` (inclusive). */
export function branchConversation(id: string, index: number): StoredConversation | undefined {
  const conv = conversations.get(id);
  if (conv === undefined || conv.busy) return undefined;
  if (!Number.isInteger(index) || index < 0 || index >= conv.backendMessages.length) return undefined;
  return toStored(cloneFrom(conv, conv.backendMessages.slice(0, index + 1), `Ramo de ${copyTitleBase(conv)}`, { id, index }));
}

/** "Continuar como conversa": a de origem e, em seguida, o que se falou ao lado. Vale com a de origem trabalhando. */
export function continuarLateral(id: string, falas: readonly FalaLateral[]): StoredConversation | undefined {
  const conv = conversations.get(id);
  if (conv === undefined || falas.length === 0) return undefined;
  // Um pedido ainda sem resposta fica resolvido no texto: o agente daqui não deve refazer o que o outro já está fazendo.
  const aberta = conv.backendMessages.at(-1)?.role === "user" ? [{ role: "assistant" as const, content: "[a resposta a este pedido segue na conversa de origem]" }] : [];
  return toStored(cloneFrom(conv, [...conv.backendMessages, ...aberta, ...falas], `Ao lado de ${copyTitleBase(conv)}`));
}

/** Conversa nova com um trecho do WhatsApp como contexto (vai como nota na primeira mensagem da pessoa). */
export function createFromWhatsapp(host: string, origin: WhatsappOrigin, note: string): StoredConversation {
  const conv = createConversation(host);
  conv.title = `WhatsApp: ${origin.name}`.slice(0, MAX_TITLE);
  conv.fromWhatsapp = origin;
  conv.pendingNote = note;
  persistConversations();
  return toStored(conv);
}

/** Conversa nova com o texto de uma sessão do terminal. O histórico é do app: a máquina abre a sessão dela no primeiro envio. */
export function createFromClaudeCode(host: string, title: string, origem: OrigemClaudeCode, messages: BackendMessage[], note: string): StoredConversation {
  const conv = createConversation(host);
  conv.title = title.slice(0, MAX_TITLE);
  conv.fromClaudeCode = origem;
  conv.backendMessages = messages.map((m) => ({ ...m }));
  conv.pendingNote = note;
  persistConversations();
  return toStored(conv);
}

/**
 * Uma mensagem do Suporte Claude chegou para a conversa `conv` desta máquina (ou "_recente": a mais recente dela).
 * Guarda na conversa (sem repetir pelo id), abre como aba e deixa a nota para o agente saber no próximo turno da pessoa.
 * null = não há conversa onde pôr (fica na caixa da máquina para a próxima vez). `jaTinha` = já estava aqui (só confirmar).
 */
export function receberDoSuporte(host: string, m: { id: string; conv: string; texto: string; em: string }, recente: string, nota: string): { conv: Conversation; mensagem: SuporteNaConversa; jaTinha: boolean } | null {
  const daMaquina = [...conversations.values()].filter((c) => c.host === host);
  for (const c of daMaquina) {
    const ja = c.suporte?.find((x) => x.id === m.id);
    if (ja !== undefined) return { conv: c, mensagem: ja, jaTinha: true };
  }
  const conv = m.conv === recente
    ? [...daMaquina].filter((c) => c.backendMessages.length > 0).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
    : daMaquina.find((c) => c.id === m.conv);
  if (conv === undefined) return null;
  const mensagem: SuporteNaConversa = { id: m.id, texto: m.texto, em: m.em, depoisDe: conv.backendMessages.length };
  conv.suporte = [...(conv.suporte ?? []), mensagem];
  conv.pendingNote = conv.pendingNote === undefined ? nota : `${conv.pendingNote}\n\n${nota}`;
  conv.openAsTab = true; conv.archived = false;
  touchConversation(conv);
  return { conv, mensagem, jaTinha: false };
}

/** As máquinas que têm conversa neste app. */
export const maquinasComConversa = (): string[] => [...new Set([...conversations.values()].map((c) => c.host))];

/** Conversas de uma máquina, em ordem de aba e criação. */
export function listConversationsForHost(host: string): StoredConversation[] {
  return [...conversations.values()].filter((c) => c.host === host)
    .sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)).map(toStored);
}

/** A pessoa cancelou a retomada marcada (ou ela venceu): a conversa volta a esperar por ela. */
export function cancelarRetomada(id: string): void {
  const conv = conversations.get(id);
  if (conv === undefined || conv.retomarEm === undefined) return;
  delete conv.retomarEm;
  persistConversations();
}

export function touchConversation(conv: Conversation): void {
  conv.updatedAt = new Date().toISOString();
  persistConversations();
}

export function dropConversation(id: string): void {
  const conv = conversations.get(id);
  if (conv === undefined) return;
  conv.closed = true;
  conv.abort?.abort();
  conversations.delete(id);
  persistConversations();
}

/** Transcript em disco, só para consulta do usuário. Falhas são ignoradas. */
export function saveTranscript(conv: Conversation): void {
  touchConversation(conv);
  try {
    const dir = path.join(app.getPath("userData"), "transcripts");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${conv.id}.json`), JSON.stringify(conv.backendMessages, null, 2), { mode: 0o600 });
  } catch {
    /* transcript é cortesia; nunca derruba o chat */
  }
}
