/**
 * Mensagens do Suporte Claude chegando no app da pessoa. O admin as deixa na caixa da máquina
 * (suporte-mensagens-core.ts); aqui o app busca as que ainda não chegaram (ao abrir a janela da máquina, ao focar e a
 * cada minuto com ela aberta), põe cada uma na conversa certa (fora do histórico do agente), avisa a janela e a
 * pessoa, e confirma a entrega ao backend. Backend antigo (sem a rota) ou fora do ar: nada acontece, tenta de novo depois.
 */
import { app, Notification, type BrowserWindow } from "electron";
import { backendJson, log } from "../maquina/backend";
import { allMainWindows, hostOfWindow, openMainWindow, sendToHost, sendWhenLoaded } from "../app/windows";
import { getNotificacaoSom, settingsView } from "../app/settings";
import { caps } from "../app/variant";
import { getStoredConversation, receberDoSuporte } from "../conversa/conversation";
import { notificacaoClicada } from "../maquina/picker";
import { SUPORTE_CONV_RECENTE, SUPORTE_ROTULO, mensagensDaResposta, notaDoSuporte } from "../suporte/suporte-mensagens-core";

const INTERVALO_MS = 60_000;
/** Foco seguido de foco não busca de novo antes disto. */
const FOCO_MIN_MS = 15_000;
const buscando = new Map<string, Promise<void>>();
const ultimaBusca = new Map<string, number>();
const avisos = new Set<Notification>();

function avisar(host: string, conversationId: string, texto: string): void {
  if (!settingsView().notifications || !Notification.isSupported()) return;
  const n = new Notification({ title: SUPORTE_ROTULO, body: texto.slice(0, 200), silent: !getNotificacaoSom() });
  avisos.add(n);
  const fim = (): void => { avisos.delete(n); };
  n.on("click", () => {
    fim(); notificacaoClicada();
    const win = openMainWindow(host, "notify");
    app.focus({ steal: true });
    sendWhenLoaded(win, "ui:focus-conversation", { conversationId });
  });
  n.on("close", fim);
  n.show();
}

async function buscarAgora(host: string): Promise<void> {
  ultimaBusca.set(host, Date.now());
  const msgs = mensagensDaResposta(await backendJson<unknown>(host, "GET", "/v1/meu-bot/suporte-mensagens"));
  if (msgs.length === 0) return;
  const entregues: string[] = [];
  for (const m of msgs) {
    const r = receberDoSuporte(host, m, SUPORTE_CONV_RECENTE, notaDoSuporte(m.texto));
    if (r === null) continue; // nenhuma conversa onde pôr: fica na caixa até haver
    entregues.push(m.id);
    if (r.jaTinha) continue;
    const conversa = getStoredConversation(r.conv.id);
    if (conversa !== undefined) sendToHost(host, "suporte:mensagem", { conversationId: r.conv.id, mensagem: r.mensagem, conversa });
    avisar(host, r.conv.id, m.texto);
    log(`[suporte] ${host}: mensagem do suporte na conversa ${r.conv.id}`);
  }
  if (entregues.length > 0) await backendJson(host, "POST", "/v1/meu-bot/suporte-mensagens/entregue", { ids: entregues });
}

/** Busca as mensagens do suporte desta máquina (uma busca por vez por máquina; falha é silenciosa). */
export function buscarSuporte(host: string): Promise<void> {
  const em = buscando.get(host);
  if (em !== undefined) return em;
  const p = buscarAgora(host).catch((e: unknown) => { log(`[suporte] ${host}: não busquei as mensagens do suporte: ${e instanceof Error ? e.message : String(e)}`); })
    .finally(() => { buscando.delete(host); });
  buscando.set(host, p);
  return p;
}

const hostsAbertos = (): string[] => [...new Set(allMainWindows().map((w) => hostOfWindow(w)).filter((h): h is string => h !== undefined))];

/** Liga a busca: só no app da pessoa com conversas (o admin manda, não recebe). */
export function iniciarSuporteMensagens(): void {
  if (caps().supportAdmin || !caps().chat) return;
  setInterval(() => { for (const h of hostsAbertos()) void buscarSuporte(h); }, INTERVALO_MS).unref();
  app.on("browser-window-focus", (_e, win: BrowserWindow) => {
    const h = hostOfWindow(win);
    if (h === undefined || Date.now() - (ultimaBusca.get(h) ?? 0) <= FOCO_MIN_MS) return;
    ultimaBusca.set(h, Date.now());
    // Um respiro: a janela que acabou de abrir termina de carregar as conversas antes de a mensagem chegar.
    setTimeout(() => { void buscarSuporte(h); }, 3_000).unref();
  });
}
