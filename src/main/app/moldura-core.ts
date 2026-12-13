/**
 * Moldura das janelas do app, por plataforma. No macOS (caps().semaforoNaBarra) a barra de título some e os semáforos
 * ficam por cima da barra do app (`hiddenInset`, que só existe lá). No Windows (caps().botoesNaBarra) é o mesmo
 * desenho: a barra de título some, a barra do app vai até o topo e os botões da janela (minimizar, maximizar, fechar),
 * nativos, ficam por cima dela, à direita (`titleBarOverlay`); o menu não tem onde aparecer e os atalhos dele seguem
 * valendo. Nos outros sistemas a janela usa a moldura do sistema, com o menu recolhido (Alt mostra).
 * Puro, com teste (scripts/tests/teclas-core.test.mjs); quem fala com o Electron é o moldura.ts.
 */
export interface BotoesDaJanela { color: string; symbolColor: string; height: number }
export type Moldura = { titleBarStyle: "hiddenInset" } | { titleBarStyle: "hidden"; titleBarOverlay: BotoesDaJanela; autoHideMenuBar: true } | { autoHideMenuBar: true };

export function molduraDaJanela(semaforoNaBarra: boolean, botoes: BotoesDaJanela | null = null): Moldura {
  if (semaforoNaBarra) return { titleBarStyle: "hiddenInset" };
  return botoes === null ? { autoHideMenuBar: true } : { titleBarStyle: "hidden", titleBarOverlay: botoes, autoHideMenuBar: true };
}

/** Altura da barra do app (style.css › .topbar), em pixels da tela com o zoom em 100%: a dos botões ao nascer a janela. */
export const ALTURA_DA_BARRA = 40;
const ALTURA_MIN = 24, ALTURA_MAX = 96;
/** A altura dos botões da janela, em pixels da tela, para uma faixa que o renderer mediu (já com o zoom): inteira e dentro do razoável. */
export const alturaDosBotoes = (px: number): number => (Number.isFinite(px) ? Math.min(ALTURA_MAX, Math.max(ALTURA_MIN, Math.round(px))) : ALTURA_DA_BARRA);

/**
 * Os botões da janela no Windows: fundo transparente (quem aparece atrás é a barra do app, ou o que estiver por cima
 * dela), e os sinais na cor do texto do tema (`--fg`, tokens.css).
 */
export function botoesDaJanela(escuro: boolean, altura: number = ALTURA_DA_BARRA): BotoesDaJanela {
  return { color: "#00000000", symbolColor: escuro ? "#e8eaed" : "#1c1f23", height: alturaDosBotoes(altura) };
}
