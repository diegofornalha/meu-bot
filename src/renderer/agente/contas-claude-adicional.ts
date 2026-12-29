/**
 * Mais contas do Claude como adicional (add-on meu-bot-contas-claude), o estado na janela: a lista de contas, o tutorial
 * e o cartão da página Módulos desenham a partir dele; o main confere a conta (agente/contas-claude-adicional.ts). No
 * molde de conversa/statusline.ts.
 */
import type { MaisContasEstado, ModuloAssinarResultado } from "../../shared/ipc";

let estado: MaisContasEstado | null = null;
const ouvintes: ((direitoMudou: boolean) => void)[] = [];

/** O estado lido por último (null = ainda não chegou). */
export const estadoDasMaisContas = (): MaisContasEstado | null => estado;
/** `direitoMudou`: liberou ou acabou desde a última leitura; a lista de contas precisa ser relida (pausar ou soltar). */
export function aoMudarMaisContas(fn: (direitoMudou: boolean) => void): void { ouvintes.push(fn); }

function mudou(e: MaisContasEstado): void {
  const direito = estado !== null && estado.liberado !== e.liberado;
  estado = e;
  for (const fn of ouvintes) fn(direito);
}
async function relerMaisContas(): Promise<void> {
  try { mudou(await window.meuBot.maisContasEstado()); } catch { /* sem resposta: fica o último */ }
}
export async function conferirMaisContas(): Promise<MaisContasEstado> {
  const e = await window.meuBot.maisContasConferir();
  mudou(e);
  return e;
}
export const assinarMaisContas = (): Promise<ModuloAssinarResultado> => window.meuBot.maisContasAssinar();
/** Não há ligar e desligar: o cartão não oferece, e a página Módulos pede a função. */
export const mudarMaisContas = async (): Promise<void> => undefined;

/** Liga as releituras do estado; o renderer.ts chama uma vez. */
export function ligarMaisContas(): void {
  window.meuBot.on("conta:changed", () => { void relerMaisContas(); });
  window.meuBot.on("license:changed", () => { void relerMaisContas(); });
  void relerMaisContas();
}
