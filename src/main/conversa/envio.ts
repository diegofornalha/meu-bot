/**
 * Mandar uma mensagem ao agente numa conversa: as travas (ocupada, modelo do app, assinatura, anexos) e o turno. É o
 * mesmo caminho para a janela (`chat:send`, src/main/ipc/client.ts) e para o "Acesso pela web" (src/main/acesso-web/),
 * que manda mesmo com a janela fechada.
 */
import { ehPerfilClaude } from "../../shared/modelos";
import type { ClaudeSessionRef, MainEventChannel, MainEvents } from "../../shared/ipc";
import { caps } from "../app/variant";
import { ADDON_REQUIRED_MSG, assertAddonDoApp } from "../licenca/acesso";
import { fetchBackendSession, runBackendTurn } from "../maquina/backend";
import { LOCAL_HOST } from "../maquina/localBackend";
import { getTunnelState } from "../maquina/tunnel";
import { assertAnexos, levarAnexos } from "./anexos";
import { ANEXOS_SEM_CLAUDE_MSG, type AnexoGuardado } from "./anexos-core";
import { persistConversations, type Conversation } from "./conversation";
import { comSessaoNova } from "./sessoes-core";
import { modeloDoApp, SEM_MODO_GRATIS_MSG } from "../../shared/sem-paginas";

/** Depois de um turno, guarda a sessão do Claude Code desta conversa (o .jsonl): a referência vale mesmo depois do TTL do backend. */
export async function rememberClaudeSession(conv: { id: string; host: string; claude?: ClaudeSessionRef; claudeAntigas?: string[] }): Promise<ClaudeSessionRef | null> {
  const ref = await fetchBackendSession(conv.host, conv.id);
  if (ref !== null && (conv.claude === undefined || conv.claude.sessionId !== ref.sessionId)) {
    const antigas = comSessaoNova(conv.claudeAntigas, conv.claude?.sessionId, ref.sessionId);
    if (antigas.length > 0) conv.claudeAntigas = antigas;
    conv.claude = ref; persistConversations();
  }
  return ref ?? conv.claude ?? null;
}

/** `avisar`: por onde quem mandou recebe as recusas e o estado da máquina (a janela dela, ou todas as da máquina). */
export async function mandarNaConversa(conv: Conversation, text: string, caminhos: readonly string[], avisar: <K extends MainEventChannel>(canal: K, dados: MainEvents[K]) => void, pelaWeb = false): Promise<void> {
  if (conv.busy) {
    avisar("chat:error", { conversationId: conv.id, kind: "unknown", message: "Espere a resposta atual terminar." });
    return;
  }
  // App sem o modo grátis (ficha, `semPaginas`): a conversa que ficou nesse modelo não roda; a pessoa troca o modo.
  if (!modeloDoApp(caps().semPaginas, conv.model)) { avisar("chat:error", { conversationId: conv.id, kind: "unknown", message: SEM_MODO_GRATIS_MSG }); return; }
  conv.busy = true;
  try {
    // Portão do add-on (app de produto pago com máquina fixa): sem a assinatura liberada na máquina, não há conversa.
    try { await assertAddonDoApp(conv.host); } catch { avisar("chat:error", { conversationId: conv.id, kind: "unknown", message: ADDON_REQUIRED_MSG }); return; }
    let anexos: AnexoGuardado[] = [];
    if (caminhos.length > 0) {
      assertAnexos(conv.host);
      if (!ehPerfilClaude(conv.model)) throw new Error(ANEXOS_SEM_CLAUDE_MSG);
      if (conv.host !== LOCAL_HOST) avisar("backend:status", { host: conv.host, state: "connecting", detail: `mandando ${caminhos.length === 1 ? "o anexo" : `${caminhos.length} anexos`} para a máquina…` });
      // Se o scp/ssh falhar, o erro volta ao invoke; a faixa não pode ficar em "mandando o anexo…": volta ao túnel.
      try { anexos = await levarAnexos(conv.host, conv.id, caminhos); } catch (e) {
        if (conv.host !== LOCAL_HOST) { const state = getTunnelState(conv.host); avisar("backend:status", { host: conv.host, state, detail: state === "ready" ? "túnel ativo" : "não deu para mandar o anexo" }); }
        throw e;
      }
    }
    await runBackendTurn(conv, text, anexos, pelaWeb);
  } finally {
    conv.busy = false;
  }
  if (!conv.closed) void rememberClaudeSession(conv);
}
