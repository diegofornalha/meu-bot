/** Excluir uma conversa, pela janela ou pelo celular (Acesso pela web): sai deste app e a transcrição sai da máquina. Não tem volta. */
import { deleteBackendSession } from "../maquina/backend";
import { log } from "../maquina/tunnel";
import { dropConversation } from "./conversation";

export function excluirConversa(host: string, id: string): void {
  dropConversation(id);
  // A transcrição do Claude Code na máquina vai junto (o admin também deixa de vê-la). Backend antigo: ignora.
  void deleteBackendSession(host, id).then((n) => { if (n !== null && n > 0) log(`[${host}] conversa ${id}: ${n} transcrição(ões) apagada(s) na máquina`); });
}
