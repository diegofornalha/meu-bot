/**
 * Status line como adicional (add-on meu-bot-statusline), o estado na janela: a linha de uso embaixo da conversa
 * (renderer.ts › paintContext), o passo do tutorial e o cartão da página Módulos desenham a partir dele; o main confere
 * a conta (agente/statusline-adicional.ts). No molde de conversa/anexos.ts.
 */
import type { ModuloAssinarResultado, StatuslineEstado } from "../../shared/ipc";

let estado: StatuslineEstado | null = null;
const ouvintes: (() => void)[] = [];

/** O estado lido por último (null = ainda não chegou: sem a linha pela conta até ele chegar). */
export const estadoDaStatusline = (): StatuslineEstado | null => estado;
/** A linha, o tutorial e o cartão repintam quando o estado muda (compra conferida, troca de conta, licença). */
export function aoMudarStatusline(fn: () => void): void { ouvintes.push(fn); }

function mudou(e: StatuslineEstado): void {
  estado = e;
  for (const fn of ouvintes) fn();
}

/** Lê o estado de novo (sem reler a conta na API). */
export async function relerStatusline(): Promise<StatuslineEstado | null> {
  try { mudou(await window.meuBot.statuslineEstado()); } catch { /* sem resposta: fica o último */ }
  return estado;
}
/** "Já assinei: conferir" e a espera do pagamento: relê a conta na API. */
export async function conferirStatusline(): Promise<StatuslineEstado> {
  const e = await window.meuBot.statuslineConferir();
  mudou(e);
  return e;
}
export const assinarStatusline = (): Promise<ModuloAssinarResultado> => window.meuBot.statuslineAssinar();
/** Não há ligar e desligar (o que aparece se escolhe no tutorial): o cartão não oferece, e a página Módulos pede a função. */
export const mudarStatusline = async (): Promise<void> => undefined;

/** Liga as releituras do estado; o renderer.ts chama uma vez. */
export function ligarStatusline(): void {
  window.meuBot.on("conta:changed", () => { void relerStatusline(); });
  window.meuBot.on("license:changed", () => { void relerStatusline(); });
  void relerStatusline();
}
