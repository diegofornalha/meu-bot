/**
 * O medidor de esforço do Claude como adicional (add-on meu-bot-esforco), o estado na janela: o botão da conversa
 * (conversa/esforco-claude.ts) e o cartão da página Módulos desenham a partir dele; o main confere a conta e a licença
 * da máquina (main/conversa/esforco-adicional.ts). No molde de agente/contas-claude-adicional.ts.
 */
import type { EsforcoEstado, ModuloAssinarResultado } from "../../shared/ipc";

let estado: EsforcoEstado | null = null;
const ouvintes: (() => void)[] = [];

/** O estado lido por último (null = ainda não chegou: até lá o medidor não aparece, e o nível do turno é o main que decide). */
export const estadoDoEsforco = (): EsforcoEstado | null => estado;
export function aoMudarEsforco(fn: () => void): void { ouvintes.push(fn); }

function mudou(e: EsforcoEstado): void {
  estado = e;
  for (const fn of ouvintes) fn();
}
async function relerEsforco(): Promise<void> {
  try { mudou(await window.meuBot.esforcoEstado()); } catch { /* sem resposta: fica o último */ }
}
export async function conferirEsforco(): Promise<EsforcoEstado> {
  const e = await window.meuBot.esforcoConferir();
  mudou(e);
  return e;
}
export const assinarEsforco = (): Promise<ModuloAssinarResultado> => window.meuBot.esforcoAssinar();
/** Não há ligar e desligar: o cartão não oferece, e a página Módulos pede a função. */
export const mudarEsforco = async (): Promise<void> => undefined;

/** Liga as releituras do estado; o renderer.ts chama uma vez. */
export function ligarEsforcoAdicional(): void {
  window.meuBot.on("conta:changed", () => { void relerEsforco(); });
  window.meuBot.on("license:changed", () => { void relerEsforco(); });
  void relerEsforco();
}
