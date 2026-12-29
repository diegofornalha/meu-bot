/**
 * "Preciso do controle externo (MCP) de pé": sobe o servidor se ainda não está e devolve como falar com ele (porta,
 * chave, endereço), ou o que falta, em pt-BR. É o que a página própria de um derivado recebe em
 * `api.controleRemoto.garantir` (src/main/extensao; o Vídeo de tela grava o app por ele). Usa a chave interna da
 * sessão (controle-remoto.ts › abrirParaUsoInterno), que nunca sai da memória: não grava "ligado" nas configurações da
 * pessoa, não entrega a chave dela e não depende do adicional nem dos grupos. (O Inspector tem a chave dele, que vai
 * num arquivo e por isso só vale com o módulo ligado: abrirParaOInspector.)
 */
import type { ControleRemotoGarantido } from "../../shared/ipc";
import { caps } from "../app/variant";
import { SEM_CAPACIDADE_MSG } from "../ipc/ipc-policy";
import { abrirParaUsoInterno } from "./controle-remoto";
import { urlMcp } from "./controle-remoto-core";

export async function garantirControleRemoto(): Promise<ControleRemotoGarantido> {
  // Onde o app não tem o controle externo, não é uma extensão que o liga.
  if (!caps().controleRemoto) return { ok: false, erro: SEM_CAPACIDADE_MSG };
  try {
    const { porta, token } = await abrirParaUsoInterno();
    return { ok: true, porta, token, url: urlMcp(porta) };
  } catch (e) {
    return { ok: false, erro: `O controle externo (MCP) deste app não subiu: ${e instanceof Error ? e.message : String(e)}. Veja em Configurações › Controle externo (MCP).` };
  }
}
