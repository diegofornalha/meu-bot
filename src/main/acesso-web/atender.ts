/** O que o "Acesso pela web" faz nas conversas: ler, responder, criar e parar. Nada além disto. */
import { LOCAL_HOST } from "../maquina/localBackend";
import { caps } from "../app/variant";
import { sendToHost } from "../app/windows";
import { createConversation, getConversation, maquinasComConversa } from "../conversa/conversation";
import { mandarNaConversa } from "../conversa/envio";
import { conversasDaMaquina, lerConversa } from "../controle-remoto/estado";
import { log } from "../maquina/tunnel";
import type { Pedido } from "./acesso-web-core";

const maquinas = (): string[] => [...new Set([LOCAL_HOST, ...maquinasComConversa()])];
function conversa(id: string): NonNullable<ReturnType<typeof getConversation>> {
  const c = getConversation(id);
  if (c === undefined || c.closed) throw new Error("esta conversa não existe mais neste computador");
  return c;
}

export function atenderPedido(p: Pedido): unknown {
  if (!caps().chat) throw new Error("este app não tem conversas com o agente");
  switch (p.c) {
    case "listar": return { maquinas: maquinas(), conversas: maquinasComConversa().flatMap((h) => conversasDaMaquina(h)).filter((c) => c["arquivada"] !== true) };
    case "ler": return lerConversa(conversa(p.conversa).host, p.conversa, p.ultimas);
    case "criar": {
      if (!maquinas().includes(p.maquina)) throw new Error("esta máquina não está neste app");
      return { conversa: createConversation(p.maquina).id };
    }
    case "parar": { conversa(p.conversa).abort?.abort(); return { ok: true }; }
    case "enviar": {
      const c = conversa(p.conversa);
      if (c.busy) throw new Error("o agente ainda está respondendo nesta conversa");
      // Não espera o turno: a resposta (ou a recusa) chega pelos sinais ao vivo, os mesmos das janelas da máquina.
      void mandarNaConversa(c, p.texto, [], (canal, dados) => { sendToHost(c.host, canal, dados); }).catch((e: unknown) => {
        log(`[acesso-web] envio: ${e instanceof Error ? e.message : String(e)}`);
        sendToHost(c.host, "chat:error", { conversationId: c.id, kind: "unknown", message: "Não deu para mandar a mensagem." });
      });
      return { ok: true };
    }
  }
}
