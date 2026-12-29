/**
 * A faixa do modo Planejar, acima da caixa: com o plano na tela, "Executar o plano" passa a conversa para o Agente
 * (a mesma sessão na máquina, então ele continua do estudo) e manda o pedido; "Ajustar" leva à caixa.
 */
import { MODELO_PADRAO } from "../../shared/modelos.js";
import { ctx } from "../app/ctx.js";
import { EXECUTAR_O_PLANO, planoPronto } from "../lib/planejar-core.js";
import { ipcErrorText } from "../lib/ipc-error.js";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export function paintPlano(): void {
  const tab = ctx.active();
  $("plano-faixa").hidden = tab === null || !planoPronto({ modelo: tab.model, ocupada: tab.busy, mensagens: ctx.index.get(tab.id)?.messages ?? [] });
}

async function executar(): Promise<void> {
  const tab = ctx.active();
  if (tab === null || $("plano-faixa").hidden) return;
  $("plano-faixa").hidden = true;
  try { await window.meuBot.setConversationModel(tab.id, MODELO_PADRAO); }
  catch (err) { ctx.addNotice(tab, `Não consegui passar para o modo Agente: ${ipcErrorText(err)}`, "warn"); paintPlano(); return; }
  ctx.setTabModel(tab, MODELO_PADRAO);
  await ctx.sendText(tab, EXECUTAR_O_PLANO);
}

export function ligarPlano(): void {
  $("plano-executar").addEventListener("click", () => void executar());
  $("plano-ajustar").addEventListener("click", () => ctx.inputEl.focus());
}
