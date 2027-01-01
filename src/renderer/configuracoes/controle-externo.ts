/**
 * Controle externo (MCP) como adicional (add-on meu-bot-controle-externo), o estado na janela: a seção de Configurações
 * (controle-remoto.ts) e o cartão da página Módulos desenham a partir dele; o main confere a conta
 * (controle-remoto/controle-externo-adicional.ts).
 */
import type { ControleExternoEstado, ModuloAssinarResultado } from "../../shared/ipc";

let estado: ControleExternoEstado | null = null;
const ouvintes: (() => void)[] = [];

/** O estado lido por último (null = ainda não chegou). */
export const estadoDoControleExterno = (): ControleExternoEstado | null => estado;
/** A seção e o cartão repintam quando o estado muda (compra conferida, troca de conta, licença). */
export function aoMudarControleExterno(fn: () => void): void { ouvintes.push(fn); }

function mudou(e: ControleExternoEstado): void {
  estado = e;
  for (const fn of ouvintes) fn();
}

/** Lê o estado de novo (sem reler a conta na API). */
export async function relerControleExterno(): Promise<ControleExternoEstado | null> {
  try { mudou(await window.meuBot.controleExternoEstado()); } catch { /* sem resposta: fica o último */ }
  return estado;
}
/** "Já assinei: conferir" e a espera do pagamento: relê a conta na API. */
export async function conferirControleExterno(): Promise<ControleExternoEstado> {
  const e = await window.meuBot.controleExternoConferir();
  mudou(e);
  return e;
}
export const assinarControleExterno = (): Promise<ModuloAssinarResultado> => window.meuBot.controleExternoAssinar();
/** Não há ligar e desligar no cartão (fica na seção de Configurações): a página Módulos pede a função. */
export const mudarControleExterno = async (): Promise<void> => undefined;

/** Liga as releituras do estado; o renderer.ts chama uma vez, só onde o app tem o controle externo. */
export function ligarControleExterno(): void {
  window.meuBot.on("conta:changed", () => { void relerControleExterno(); });
  window.meuBot.on("license:changed", () => { void relerControleExterno(); });
  // O cartão diz se o controle já está ligado: ligar e desligar (em Configurações, ou o módulo saindo da última máquina) repintam.
  window.meuBot.on("controle-remoto:changed", () => { void relerControleExterno(); });
  void relerControleExterno();
}
