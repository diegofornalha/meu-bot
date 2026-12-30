/**
 * As Sugestões como adicional (add-on meu-bot-sugestoes), o estado na janela: o cartão da página Módulos desenha a
 * partir dele (modulos/modulos-sugestoes-core.ts › cartaoSugestoes); o main confere a conta e a licença da máquina
 * (main/conversa/perguntas.ts). O cartão que o agente abre na conversa é outro arquivo (conversa/perguntas.ts). No
 * molde de agente/contas-claude-adicional.ts.
 */
import type { ModuloAssinarResultado, PerguntasEstado } from "../../shared/ipc";

let estado: PerguntasEstado | null = null;
const ouvintes: (() => void)[] = [];

/** O estado lido por último (null = ainda não chegou: até lá, o cartão não aparece). */
export const estadoDasSugestoes = (): PerguntasEstado | null => estado;
export function aoMudarSugestoes(fn: () => void): void { ouvintes.push(fn); }

function mudou(e: PerguntasEstado): void {
  estado = e;
  for (const fn of ouvintes) fn();
}
async function reler(): Promise<void> {
  try { mudou(await window.meuBot.perguntasEstado()); } catch { /* sem resposta: fica o último */ }
}
export async function conferirSugestoes(): Promise<PerguntasEstado> {
  const e = await window.meuBot.perguntasConferir();
  mudou(e);
  return e;
}
export const assinarSugestoes = (): Promise<ModuloAssinarResultado> => window.meuBot.perguntasAssinar();
/** O adicional não tem chave própria: quem liga o recurso em cada máquina é o módulo (o "Ligar" do cartão vai à ficha dele). */
export const mudarSugestoes = async (): Promise<void> => undefined;

/** Liga as releituras do estado; o renderer.ts chama uma vez. */
export function ligarSugestoes(): void {
  window.meuBot.on("conta:changed", () => { void reler(); });
  window.meuBot.on("license:changed", () => { void reler(); });
  void reler();
}
