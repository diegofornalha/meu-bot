/**
 * Excluir uma conversa, pela janela ou pelo celular (Acesso pela web): sai deste app e a transcrição sai da máquina. Não tem volta.
 * A máquina que não confirmou (fora do ar, backend antigo) fica anotada, e o app tenta de novo quando ela voltar.
 */
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { gravar } from "../google/comum";
import { deleteBackendSession } from "../maquina/backend";
import { log } from "../maquina/tunnel";
import { dropConversation, getConversation } from "./conversation";
import { lerPendentes, todasAsSessoes, type ExclusaoPendente } from "./sessoes-core";

const ARQ = (): string => path.join(app.getPath("userData"), "exclusoes-pendentes.json");
const pendentes = (): ExclusaoPendente[] => { try { return lerPendentes(JSON.parse(fs.readFileSync(ARQ(), "utf8"))); } catch { return []; } };
function guardar(lista: ExclusaoPendente[]): void { try { gravar(ARQ(), JSON.stringify(lista)); } catch (e) { log(`não anotei a exclusão pendente: ${e instanceof Error ? e.message : String(e)}`); } }
const tentando = new Set<string>();

async function apagarNaMaquina(p: ExclusaoPendente): Promise<void> {
  if (tentando.has(p.id)) return;
  tentando.add(p.id);
  try {
    const n = await deleteBackendSession(p.host, p.id, p.sessoes);
    if (n === null) { log(`[${p.host}] conversa ${p.id}: a máquina não confirmou; a transcrição sai quando ela voltar`); return; }
    guardar(pendentes().filter((x) => x.id !== p.id));
    if (n > 0) log(`[${p.host}] conversa ${p.id}: ${n} transcrição(ões) apagada(s) na máquina`);
  } finally { tentando.delete(p.id); }
}

export function excluirConversa(host: string, id: string): void {
  const c = getConversation(id), p = { host, id, sessoes: c === undefined ? [] : todasAsSessoes(c), em: new Date().toISOString() };
  dropConversation(id);
  // Anota antes de pedir: se o app fechar no meio, a exclusão não se perde. O admin também deixa de ver a transcrição.
  guardar([...pendentes(), p]);
  void apagarNaMaquina(p);
}
/** A máquina ficou pronta: refaz as exclusões que ela ainda não confirmou. */
export async function retomarExclusoes(host: string): Promise<void> { for (const p of pendentes()) if (p.host === host) await apagarNaMaquina(p); }
