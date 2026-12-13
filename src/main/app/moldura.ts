/**
 * Moldura das janelas, a parte que fala com o Electron (a decisão é do moldura-core.ts). No Windows os botões da janela
 * ficam por cima da barra do app: nascem com a cor do tema, trocam com ele (claro, escuro, o do sistema) e acompanham a
 * altura da faixa que está no topo (a barra, ou a recolhida, com o zoom), que o renderer mede e manda.
 */
import { nativeTheme, type BrowserWindow } from "electron";
import { ALTURA_DA_BARRA, alturaDosBotoes, botoesDaJanela, molduraDaJanela, type Moldura } from "./moldura-core";
import { caps } from "./variant";

const comBotoes = new Set<BrowserWindow>();

/** As opções de moldura de uma janela deste app, para o `new BrowserWindow`. */
export const molduraDoApp = (): Moldura => molduraDaJanela(caps().semaforoNaBarra, caps().botoesNaBarra ? botoesDaJanela(nativeTheme.shouldUseDarkColors) : null);

/** Depois de criar a janela com `molduraDoApp()`: ela passa a acompanhar o tema (só onde há botões na barra). */
export function registrarMoldura(win: BrowserWindow): void {
  if (!caps().botoesNaBarra) return;
  comBotoes.add(win);
  win.once("closed", () => { comBotoes.delete(win); });
}

function repintar(): void {
  const { color, symbolColor } = botoesDaJanela(nativeTheme.shouldUseDarkColors);
  for (const win of comBotoes) { try { if (!win.isDestroyed()) win.setTitleBarOverlay({ color, symbolColor }); } catch { /* janela saindo */ } }
}

/** Uma vez, na subida do app: o tema mudou (a pessoa trocou, ou o sistema) e os botões trocam de cor junto. */
export function ligarMoldura(): void {
  if (caps().botoesNaBarra) nativeTheme.on("updated", repintar);
}

/** A faixa do topo desta janela mudou de altura (barra recolhida, zoom): `px` em pixels da tela, medido pelo renderer. */
export function alturaDaBarra(win: BrowserWindow | null, px: unknown): void {
  if (win === null || win.isDestroyed() || !comBotoes.has(win)) return;
  try { win.setTitleBarOverlay({ height: alturaDosBotoes(typeof px === "number" ? px : ALTURA_DA_BARRA) }); } catch { /* janela saindo */ }
}
