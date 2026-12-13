/**
 * Variante: admin. Espelho das conversas da pessoa com o meu-bot (só leitura): a lista na lateral, no modo
 * "meu-bot", e uma página por conversa com as mensagens, que se atualiza enquanto está na frente. Lê pelas
 * transcrições do Claude Code na máquina dela (admin:bot-chats / admin:bot-thread), então não depende do app
 * dela estar aberto. Mesmo desenho das bolhas do WhatsApp (classes wa-*).
 */
import { ID_INFO_TEXT, ID_INFO_TITLE, infoBalloon } from "../lib/info-balloon.js";
import type { BotChat, BotMessage, MeuBotApi, SuporteMensagem } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { carregando } from "../lib/carregando.js";
import type { PageTab } from "../lib/pages-types.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { renderMarkdown } from "../lib/markdown.js";
import { groupByDate, normalize, shortDate } from "../lib/sidebar.js";
import { botReferenceText } from "../lib/reference.js";
import type { Cached } from "../lib/cache.js";

export interface BotMirrorDeps {
  panelsEl: HTMLElement;
  definePage(id: string, title: string, panel: HTMLElement, render: () => void): PageTab;
  openPage(page: PageTab): void;
  activePage(): PageTab | null;
  api: Pick<MeuBotApi, "adminBotChats" | "adminBotThread" | "adminBotDelete" | "showBotMenu" | "adminSuporteMensagens" | "adminSuporteEnviar">;
  /** Apelido da máquina da janela (entra na referência). */
  machine(): string;
  /** Copia o texto e avisa de leve na lateral. */
  copyReference(text: string): void;
  /** Cache desta janela (lib/cache.ts, por máquina): a lista e as conversas da última vez aparecem na hora. */
  cache: { read<T>(name: string): Cached<T> | null; write(name: string, value: unknown): void; drop(name: string): void };
  closePage(page: PageTab): void;
  /** A lista mudou (chegou do servidor ou falhou): o renderer redesenha a lateral. */
  onListChanged(): void;
}
export interface BotMirror {
  /** Desenha a lista na lateral (chama a primeira leitura se ainda não houve). */
  paintList(container: HTMLElement, query: string): void;
  refresh(): Promise<void>;
}
interface ChatPage {
  page: PageTab; chat: BotChat; msgs: BotMessage[]; err: string | null; loaded: boolean; timer: number | null; inflight: Promise<void> | null; /** Veio do cache; a leitura real ainda não chegou. */ stale?: boolean;
  /** Mensagens do Suporte Claude nesta conversa (caixa na máquina dela), com o estado de entrega. */
  sup: SuporteMensagem[];
  /** Cabeçalho e mensagens (redesenhados a cada leitura); o campo de resposta fica fora, para não perder o que se digita. */
  body: HTMLElement;
}
/** Rótulo que a pessoa vê, venha do admin ou do Claude. */
const SUPORTE_ROTULO = "Suporte Claude";

const hhmm = (iso: string): string => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); };

export function mountBotMirror(deps: BotMirrorDeps): BotMirror {
  let chats: BotChat[] = []; let err: string | null = null; let loaded = false; let inflight: Promise<void> | null = null; let listTimer: number | null = null;
  const pages = new Map<string, ChatPage>();
  /** Falha da última exclusão pelo "…", no topo da lista até a próxima dar certo. */
  let aviso: string | null = null;
  // A lista da última vez aparece na hora; a leitura real troca por baixo.
  { const c = deps.cache.read<BotChat[]>("botChats"); if (c !== null && c.value.length > 0) { chats = c.value; loaded = true; } }

  async function refresh(): Promise<void> {
    if (inflight !== null) return inflight;
    inflight = (async () => {
      try { chats = await deps.api.adminBotChats(); err = null; deps.cache.write("botChats", chats); } catch (e) { err = ipcErrorText(e); }
      finally { loaded = true; inflight = null; deps.onListChanged(); }
      if (listTimer !== null) clearTimeout(listTimer);
      listTimer = window.setTimeout(() => { listTimer = null; void refresh(); }, 30_000);
    })();
    return inflight;
  }

  /** Apaga na máquina (e no app dela, pelo conversas-apagadas.json); fecha a aba se estiver aberta e relê a lista. */
  async function apagar(sessionId: string): Promise<void> {
    await deps.api.adminBotDelete(sessionId);
    aviso = null;
    const g = pages.get(`bot-${sessionId}`);
    if (g !== undefined) { if (g.timer !== null) { clearTimeout(g.timer); g.timer = null; } pages.delete(`bot-${sessionId}`); deps.closePage(g.page); }
    deps.cache.drop(`botThread:${sessionId}`);
    chats = chats.filter((c) => c.sessionId !== sessionId); deps.onListChanged();
    void refresh();
  }

  function bubble(m: BotMessage): HTMLElement {
    if (m.role === "tool") { const t = el("div", "bot-tool hint", `🔧 ${m.text}`); t.title = "o agente usou uma ferramenta"; return t; }
    const b = el("div", `msg wa-msg ${m.role === "person" ? "wa-in" : "wa-out"}`);
    const body = el("div", "wa-body");
    if (m.role === "agent") body.append(renderMarkdown(m.text)); else body.textContent = m.text;
    b.append(body, el("span", "wa-time", `${m.role === "agent" ? `${m.provider ?? "meu-bot"} · ` : ""}${hhmm(m.at)}`));
    return b;
  }

  function suporteBubble(m: SuporteMensagem): HTMLElement {
    const b = el("div", "msg wa-msg wa-out wa-suporte");
    const body = el("div", "wa-body"); body.textContent = m.texto;
    const estado = m.entregueEm !== undefined ? `entregue ${hhmm(m.entregueEm)}` : "aguardando o app dela abrir";
    b.append(body, el("span", "wa-time", `${SUPORTE_ROTULO}${m.via === "mcp" ? " (pelo Claude)" : ""} · ${hhmm(m.em)} · ${estado}`));
    return b;
  }
  /** Conversa e mensagens do suporte numa linha do tempo: cada uma do suporte entra antes da primeira mais nova que ela. */
  function linhaDoTempo(msgs: readonly BotMessage[], sup: readonly SuporteMensagem[]): HTMLElement[] {
    const fila = [...sup].sort((a, b) => a.em.localeCompare(b.em));
    const out: HTMLElement[] = [];
    for (const m of msgs) {
      const t = Date.parse(m.at);
      while (fila.length > 0 && !Number.isNaN(t) && Date.parse(fila[0]!.em) < t) out.push(suporteBubble(fila.shift()!));
      out.push(bubble(m));
    }
    for (const m of fila) out.push(suporteBubble(m));
    return out;
  }

  /** Campo "Responder como Suporte Claude" no pé da conversa: vai para o chat dela, sem acionar o agente. */
  function composer(g: ChatPage): HTMLElement {
    const form = el("form", "bot-suporte-form");
    const input = el("textarea", "bot-suporte-input");
    input.rows = 2; input.maxLength = 4000;
    input.placeholder = `Responder como ${SUPORTE_ROTULO}: aparece no chat dela, sem acionar o agente`;
    input.setAttribute("aria-label", `Mensagem do ${SUPORTE_ROTULO}`);
    const send = el("button", "btn btn-primary btn-small", "Enviar"); send.type = "submit";
    const status = el("span", "bot-suporte-status hint");
    status.setAttribute("aria-live", "polite");
    const enviar = async (): Promise<void> => {
      const texto = input.value.trim();
      if (texto === "" || send.disabled) return;
      send.disabled = true; input.disabled = true; status.textContent = "Enviando…";
      try {
        const r = await deps.api.adminSuporteEnviar(g.chat.sessionId, texto);
        input.value = "";
        g.sup = [...g.sup, r.mensagem];
        status.textContent = r.ligada ? "Enviada. Aparece no chat dela quando o app estiver aberto." : "Enviada. Não achei esta conversa no app dela: vai para a conversa mais recente.";
        render(g);
      } catch (e) { status.textContent = `Não enviei: ${ipcErrorText(e)}`; }
      finally { send.disabled = false; input.disabled = false; input.focus(); }
    };
    form.addEventListener("submit", (ev) => { ev.preventDefault(); void enviar(); });
    // Enter envia; Shift+Enter quebra a linha (como no chat do app).
    input.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); void enviar(); } });
    const row = el("div", "bot-suporte-row"); row.append(input, send);
    form.append(row, status);
    return form;
  }

  function render(g: ChatPage): void {
    const panel = g.page.panel;
    const atEnd = panel.dataset["rendered"] !== "1" || panel.scrollHeight - panel.scrollTop - panel.clientHeight < 60;
    g.body.replaceChildren();
    const head = el("div", "wa-chat-head");
    head.append(el("strong", "", g.chat.title), el("span", "wa-chat-num", `${g.chat.replies} resposta${g.chat.replies === 1 ? "" : "s"} · ${shortDate(g.chat.updatedAt)}`), el("span", "wa-chat-hint", g.stale === true ? "atualizando…" : "conversa dela com o meu-bot · atualiza sozinho"));
    // Apagar (travou, ficou lixo): direto, sem confirmar; some da máquina e do app dela e fica no registro que ela vê.
    const del = el("button", "btn btn-ghost btn-small btn-bad", "Apagar esta conversa"); del.type = "button";
    del.addEventListener("click", () => {
      del.disabled = true;
      void apagar(g.chat.sessionId).catch((e: unknown) => { del.disabled = false; g.err = ipcErrorText(e); render(g); });
    });
    // "Copiar ID": o .jsonl desta conversa na máquina dela, uma linha para colar numa IA.
    const ref = el("button", "btn btn-ghost btn-small", "Copiar ID"); ref.type = "button";
    ref.title = "Copia o caminho do .jsonl desta conversa na máquina dela";
    ref.addEventListener("click", () => deps.copyReference(botReferenceText(g.chat, deps.machine())));
    // ⓘ ao lado: o que o ID é, num balão (a frase fica mais visível do que numa dica de mouse).
    const info = el("button", "mini-btn info-btn", "ⓘ"); info.type = "button"; info.title = "O que é o ID?";
    info.addEventListener("click", () => infoBalloon(ID_INFO_TITLE, ID_INFO_TEXT));
    head.append(ref, info, del);
    const list = el("div", "wa-chat-msgs");
    if (!g.loaded) list.append(carregando("Lendo a conversa na máquina…"));
    else if (g.err !== null && g.msgs.length === 0) list.append(el("p", "hint wa-fade", `Não consegui ler a conversa: ${g.err}`));
    else if (g.msgs.length === 0 && g.sup.length === 0) list.append(el("p", "hint wa-fade", "Sem mensagens."));
    else list.append(...linhaDoTempo(g.msgs, g.sup));
    g.body.append(head, list);
    panel.dataset["rendered"] = "1";
    if (atEnd) requestAnimationFrame(() => { panel.scrollTop = panel.scrollHeight; });
  }

  function refreshThread(g: ChatPage): Promise<void> {
    if (g.inflight !== null) return g.inflight;
    if (g.timer !== null) { clearTimeout(g.timer); g.timer = null; }
    g.inflight = (async () => {
      // As do suporte vêm junto; falha nelas (backend antigo, caixa ilegível) não esconde a conversa.
      const sup = deps.api.adminSuporteMensagens(g.chat.sessionId).catch(() => null);
      try {
        try { g.msgs = await deps.api.adminBotThread(g.chat.sessionId); g.err = null; g.stale = false; deps.cache.write(`botThread:${g.chat.sessionId}`, g.msgs.slice(-200)); } catch (e) { g.err = ipcErrorText(e); }
        const s = await sup; if (s !== null) g.sup = s;
      } finally { g.loaded = true; g.inflight = null; }
      if (deps.activePage() === g.page) { g.timer = window.setTimeout(() => { g.timer = null; void refreshThread(g); }, 8_000); render(g); }
    })();
    return g.inflight;
  }

  function open(chat: BotChat): void {
    const id = `bot-${chat.sessionId}`;
    let g = pages.get(id);
    if (g === undefined) {
      const panel = el("section", "wa-chat-panel"); panel.hidden = true;
      const body = el("div", "bot-chat-body");
      deps.panelsEl.append(panel);
      const created: ChatPage = { page: null as unknown as PageTab, chat, msgs: [], err: null, loaded: false, timer: null, inflight: null, sup: [], body };
      panel.append(body, composer(created));
      const cached = deps.cache.read<BotMessage[]>(`botThread:${chat.sessionId}`);
      if (cached !== null && cached.value.length > 0) { created.msgs = cached.value; created.loaded = true; created.stale = true; }
      created.page = deps.definePage(id, chat.title, panel, () => { render(created); void refreshThread(created); });
      pages.set(id, created); g = created;
    } else g.chat = chat;
    deps.openPage(g.page);
    deps.onListChanged();
  }

  return {
    refresh,
    paintList: (container, query) => {
      if (!loaded && inflight === null) void refresh();
      container.replaceChildren();
      if (aviso !== null) container.append(el("div", "sidebar-empty", aviso));
      const q = normalize(query.trim());
      const rows = chats.filter((c) => q === "" || normalize(c.title).includes(q));
      if (rows.length === 0) {
        const msg = err !== null ? `Não consegui ler as conversas: ${err}` : !loaded ? "Lendo as conversas dela com o meu-bot…" : q !== "" ? "Nada encontrado." : "Ela ainda não conversou com o meu-bot nesta máquina.";
        container.append(err === null && !loaded ? carregando(msg) : el("div", "sidebar-empty", msg));
        return;
      }
      const active = deps.activePage();
      for (const group of groupByDate(rows)) {
        container.append(el("div", "sidebar-group", group.label));
        for (const c of group.items) {
          const item = el("div", `sidebar-item${active?.id === `bot-${c.sessionId}` ? " active" : ""}`);
          // Menu "…" (como no WhatsApp): "Copiar ID" e "Excluir conversa" (direto).
          const menu = el("button", "si-menu", "…"); menu.type = "button"; menu.title = "Ações";
          menu.addEventListener("click", (ev) => {
            ev.stopPropagation();
            void deps.api.showBotMenu(c.sessionId).then((a) => {
              if (a === "copy-ref") deps.copyReference(botReferenceText(c, deps.machine()));
              else if (a === "delete") void apagar(c.sessionId).catch((e: unknown) => { aviso = `Não consegui excluir: ${ipcErrorText(e)}`; deps.onListChanged(); });
            });
          });
          item.append(el("span", "si-title", c.title));
          // Conversa fora do Claude Code (diário do backend): o provedor aparece como etiqueta, como "pausado" no WhatsApp.
          if (c.provider !== undefined) item.append(el("span", "si-tab", c.provider));
          item.append(el("span", "si-date", shortDate(c.updatedAt)), menu);
          item.title = `${c.replies} resposta${c.replies === 1 ? "" : "s"} do meu-bot · ${c.source === "app" ? `${c.provider ?? "provedor externo"} (sem Claude Code)` : c.project.includes("agent") ? "modo agente" : "chat"}`;
          item.addEventListener("click", () => open(c));
          container.append(item);
        }
      }
    },
  };
}
