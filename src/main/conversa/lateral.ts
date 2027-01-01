/**
 * Pergunta ao lado de uma conversa, enquanto ela trabalha ou não. Não entra na conversa, na lista nem na memória: as falas
 * vivem no painel da janela, e só viram conversa se a pessoa pedir (continuarLateral, conversation.ts).
 */
import { CABECALHO_DESENHOS } from "../../shared/desenhos";
import { CABECALHO_ESFORCO_CLAUDE } from "../../shared/esforco-claude";
import { CABECALHO_LATERAL, MODELO_LATERAL, mensagensDaLateral, type FalaLateral } from "../../shared/lateral";
import { CABECALHO_MODELO_CLAUDE } from "../../shared/modelo-claude";
import { getClaudeModel } from "../app/settings";
import { esforcoParaOTurno } from "./esforco-adicional";
import { chatCompletion } from "../maquina/backend";
import type { Conversation } from "./conversation";

const andando = new Map<string, AbortController>();
export const pararLateral = (id: string): void => andando.get(id)?.abort();

/** Devolve a resposta inteira; `onDelta` recebe os pedaços. Parada pela pessoa: o que já tinha vindo. */
export async function perguntarAoLado(conv: Conversation, falas: readonly FalaLateral[], pergunta: string, onDelta: (texto: string) => void): Promise<string> {
  if (andando.has(conv.id)) throw new Error("Espere a resposta desta pergunta.");
  const abort = new AbortController(), modelo = getClaudeModel(conv.host);
  let parcial = "";
  andando.set(conv.id, abort);
  try {
    // O mesmo esforço da conversa: Baixo onde o adicional não vale; onde vale, a escolha da pessoa ou o nível em que a conta começa (esforco-adicional.ts).
    const esforco = await esforcoParaOTurno(conv.host);
    const r = await chatCompletion(conv.host, MODELO_LATERAL, mensagensDaLateral(conv.backendMessages, falas, pergunta), null, abort.signal, (t) => { parcial += t; onDelta(t); }, {
      [CABECALHO_LATERAL]: conv.id, [CABECALHO_DESENHOS]: "1", ...(modelo === null ? {} : { [CABECALHO_MODELO_CLAUDE]: modelo }), ...(esforco === null ? {} : { [CABECALHO_ESFORCO_CLAUDE]: esforco }),
    });
    if (r.text.trim() === "") throw new Error("A resposta veio vazia. Tente de novo.");
    return r.text;
  } catch (err) {
    if (abort.signal.aborted) return parcial;
    throw err;
  } finally { andando.delete(conv.id); }
}
