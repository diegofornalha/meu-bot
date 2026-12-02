/**
 * Texto do aviso que aparece embaixo do contato depois de "Limpar histórico" com o CRM próprio: onde a conversa ficou
 * no CRM, se o resumo saiu e se a cópia foi para o Google Drive. Puro, testado; o renderer monta a caixa e os botões.
 */
import type { WhatsappArchive } from "../../shared/ipc";

/** O backend já começa o aviso com "resumo não atualizado:"; sem tirar, a frase saía repetida. Vazio = null. */
export function avisoSemPrefixo(aviso: string | null): string | null {
  const limpo = aviso?.replace(/^resumo não atualizado:\s*/i, "") ?? null;
  return limpo ? limpo : null;
}

/** `semDrive`: a cópia ficou só no CRM (o aviso fica na tela e ganha o botão "Conectar Google Drive"). */
export function archiveNoteText(a: Pick<WhatsappArchive, "box" | "drive" | "aviso" | "resumo" | "mensagens">): { text: string; bad: boolean; semDrive: boolean } {
  const onde = a.box !== null ? `na caixa "${a.box.nome}"` : "no contato";
  const semDrive = a.drive === null;
  const drive = semDrive ? " Google Drive não conectado: a cópia ficou só no CRM." : ` Cópia no Google Drive: ${a.drive}.`;
  const aviso = avisoSemPrefixo(a.aviso);
  return a.resumo
    ? { text: `Conversa guardada no CRM ${onde} (${a.mensagens} mensagens, com resumo).${drive}`, bad: false, semDrive }
    : { text: `Transcrição guardada no CRM ${onde}; resumo não atualizado${aviso !== null ? ` (${aviso})` : ""}.${drive}`, bad: true, semDrive };
}
