/**
 * Fila de mensagens (add-on meu-bot-fila), o estado do adicional na janela: liberado e ligado, a caixa segue livre
 * durante a resposta e o que se manda entra na fila (envio.ts, paintFila no renderer.ts); fora disso, a caixa espera a
 * resposta acabar, como antes da fila. O cartão da página Módulos (bloco Adicionais) desenha a partir deste estado; o
 * main confere a conta (conversa/fila.ts).
 */
import type { FilaEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { filaAtiva } from "../lib/fila-core.js";

let estado: FilaEstado | null = null;
const ouvintes: (() => void)[] = [];

/** O estado lido por último (null = ainda não chegou: sem a fila até ele chegar). */
export const estadoDaFila = (): FilaEstado | null => estado;
/** A caixa aceita a próxima mensagem durante a resposta? */
export const comFila = (): boolean => filaAtiva(estado);
/** A caixa e o cartão da página Módulos repintam quando o estado muda (compra conferida, ligar, troca de conta). */
export function aoMudarFila(fn: () => void): void { ouvintes.push(fn); }

function mudou(e: FilaEstado): void {
  estado = e;
  for (const fn of ouvintes) fn();
}

/** Lê o estado de novo (sem reler a conta na API). */
export async function relerFila(): Promise<FilaEstado | null> {
  try { mudou(await window.meuBot.filaEstado()); } catch { /* sem resposta: fica o último */ }
  return estado;
}
/** "Já assinei: conferir" e a espera do pagamento: relê a conta na API. */
export async function conferirFila(): Promise<FilaEstado> {
  const e = await window.meuBot.filaConferir();
  mudou(e);
  return e;
}
export const assinarFila = (): Promise<ModuloAssinarResultado> => window.meuBot.filaAssinar();
/** Ligar ou desligar neste app (setting `fila`); as outras janelas ficam sabendo por settings:changed. */
export async function mudarFila(ligar: boolean): Promise<void> {
  await window.meuBot.setSettings({ fila: ligar });
  await relerFila();
}

/** Liga as releituras do estado; o renderer.ts chama uma vez. */
export function ligarFila(): void {
  window.meuBot.on("conta:changed", () => { void relerFila(); });
  window.meuBot.on("license:changed", () => { void relerFila(); });
  void relerFila();
}
