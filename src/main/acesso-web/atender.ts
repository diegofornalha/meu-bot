/** O que o "Acesso pela web" faz nas conversas: ler, responder, criar, parar e apagar. Nada além disto. */
import { LOCAL_HOST } from "../maquina/localBackend";
import { caps } from "../app/variant";
import { sendToHost } from "../app/windows";
import { createConversation, getConversation, getStoredConversation, maquinasComConversa } from "../conversa/conversation";
import { excluirConversa } from "../conversa/excluir";
import { mandarNaConversa } from "../conversa/envio";
import { conversasDaMaquina } from "../controle-remoto/estado";
import { log } from "../maquina/tunnel";
import { mensagensParaOCelular, type Pedido } from "./acesso-web-core";

const maquinas = (): string[] => [...new Set([LOCAL_HOST, ...maquinasComConversa()])];
function conversa(id: string): NonNullable<ReturnType<typeof getConversation>> {
  const c = getConversation(id);
  if (c === undefined || c.closed) throw new Error("esta conversa não existe mais neste computador");
  return c;
}

/** A janela da máquina, se houver, mostra o que veio do celular: a conversa nova ou a mensagem. */
function avisarJanelas(c: { id: string; host: string }, texto: string | null): void {
  const vista = getStoredConversation(c.id);
  if (vista !== undefined) sendToHost(c.host, "chat:da-web", { conversationId: c.id, texto, conversa: vista });
}

export function atenderPedido(p: Pedido): unknown {
  if (!caps().chat) throw new Error("este app não tem conversas com o agente");
  switch (p.c) {
    // `apaga`: a página é nova e o app pode ser antigo; sem isto ela não mostra a lixeira.
    case "listar": return { apaga: true, maquinas: maquinas(), conversas: maquinasComConversa().flatMap((h) => conversasDaMaquina(h)).filter((c) => c["arquivada"] !== true) };
    case "ler": {
      const c = conversa(p.conversa);
      return { ...conversasDaMaquina(c.host).find((x) => x["id"] === c.id), ultimas: mensagensParaOCelular(c.backendMessages, p.ultimas) };
    }
    case "criar": {
      if (!maquinas().includes(p.maquina)) throw new Error("esta máquina não está neste app");
      const nova = createConversation(p.maquina);
      avisarJanelas(nova, null);
      return { conversa: nova.id };
    }
    case "parar": { conversa(p.conversa).abort?.abort(); return { ok: true }; }
    case "apagar": {
      const c = conversa(p.conversa);
      excluirConversa(c.host, c.id);
      sendToHost(c.host, "chat:da-web-apagou", { conversationId: c.id });
      log(`[acesso-web] conversa ${c.id} apagada pelo celular`);
      return { ok: true };
    }
    case "enviar": {
      const c = conversa(p.conversa);
      if (c.busy) throw new Error("o agente ainda está respondendo nesta conversa");
      // Não espera o turno: a resposta (ou a recusa) chega pelos sinais ao vivo, os mesmos das janelas da máquina.
      c.openAsTab = true;
      avisarJanelas(c, p.texto);
      void mandarNaConversa(c, p.texto, [], (canal, dados) => { sendToHost(c.host, canal, dados); }, true).catch((e: unknown) => {
        log(`[acesso-web] envio: ${e instanceof Error ? e.message : String(e)}`);
        sendToHost(c.host, "chat:error", { conversationId: c.id, kind: "unknown", message: "Não deu para mandar a mensagem." });
      }).finally(() => { sendToHost(c.host, "chat:da-web-fim", { conversationId: c.id }); });
      return { ok: true };
    }
  }
}
