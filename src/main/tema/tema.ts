/**
 * O tema personalizado nas janelas (módulo "Tema pelo chat", add-on `meu-bot-tema`). É o ÚNICO lugar que decide o
 * `nativeTheme.themeSource`, a paleta injetada e a cor de fundo das janelas (scripts/tests/tema-nativo.test.mjs).
 *
 * Sem tema personalizado em uso vale o tema de Configurações (claro, escuro ou o do computador) e nada é injetado. Com
 * ele, o claro ou escuro sai do fundo do tema (é o que as páginas de módulo e o Navegador leem, pelo
 * prefers-color-scheme) e cada janela do app recebe a paleta por `webContents.insertCSS`: o seletor, o alívio e a
 * entrada rápida entram sem código próprio. As páginas de módulo e o Navegador são <webview> e ficam de fora. A folha
 * injetada morre com o documento, então volta a cada página que a janela carrega.
 *
 * As cores e o CSS são do src/shared/tema.ts; o que fica guardado e quando o tema vale, do tema-core.ts; o direito ao
 * adicional e as mudanças, do tema-adicional.ts.
 */
import { BrowserWindow, app, nativeTheme, type WebContents } from "electron";
import { cssDoTema, derivarTema, temTema, type Tema } from "../../shared/tema";
import { getTemaGuardado, getTheme } from "../app/settings";
import { caps } from "../app/variant";
import { log } from "../maquina/tunnel";
import { fundoDaPagina, temaEmUso, type FundoDaJanela } from "./tema-core";

/** O tema personalizado em uso agora; null = o tema do app. Só o meu-bot o leva (`temTema`). */
export const temaAtual = (): Tema | null => (temTema(caps()) ? temaEmUso(getTemaGuardado()) : null);

/** `--frame`, `--bg` e `--card` de tokens.css, no claro e no escuro (o teste confere que batem). */
const CLARO: Readonly<Record<FundoDaJanela, string>> = { moldura: "#e9ecf0", fundo: "#f5f6f8", cartao: "#ffffff" };
const ESCURO: Readonly<Record<FundoDaJanela, string>> = { moldura: "#0b0d10", fundo: "#111317", cartao: "#1a1d23" };
/** O fundo de uma janela antes de o CSS chegar, para não piscar outra cor: o do tema em uso, ou o do app. */
export function coresDaJanela(): Readonly<Record<FundoDaJanela, string>> {
  const t = temaAtual();
  if (t === null) return nativeTheme.shouldUseDarkColors ? ESCURO : CLARO;
  const { tokens } = derivarTema(t);
  return { moldura: tokens["--frame"], fundo: tokens["--bg"], cartao: tokens["--card"] };
}

/**
 * O que cada janela tem injetado. `css`: a paleta pedida por último (null = nenhuma); `chave`: a folha dela, quando a
 * janela confirmou; `velhas`: folhas que ainda falta tirar. `fila`: uma troca por vez, na ordem em que foram pedidas.
 */
interface Injetado { fila: Promise<void>; css: string | null; chave: string | null; velhas: string[] }
const injetados = new WeakMap<WebContents, Injetado>();
function estadoDe(wc: WebContents): Injetado {
  let e = injetados.get(wc);
  if (e === undefined) { e = { fila: Promise.resolve(), css: null, chave: null, velhas: [] }; injetados.set(wc, e); }
  return e;
}
/** A janela responde por IPC, e a resposta nunca chega se ela navega ou morre no meio: sem prazo, a fila dela pararia. */
const PRAZO_MS = 4000;
const comPrazo = <T>(p: Promise<T>): Promise<T | null> => new Promise((ok) => {
  const t = setTimeout(() => ok(null), PRAZO_MS);
  p.then((v) => { clearTimeout(t); ok(v); }, () => { clearTimeout(t); ok(null); });
});
/**
 * Tira da janela as folhas `saem`; a que ela não confirmar fica em `velhas`, para a próxima troca tentar de novo (tirar
 * uma folha que o documento não tem não faz nada). `velhas` pode ganhar uma folha atrasada no meio da espera: por isso
 * a lista é refeita no fim, e não trocada.
 */
async function tirar(wc: WebContents, e: Injetado, saem: readonly string[]): Promise<void> {
  const sobras: string[] = [];
  for (const k of saem) {
    if (wc.isDestroyed()) return;
    if ((await comPrazo(wc.removeInsertedCSS(k).then(() => true))) !== true) sobras.push(k);
  }
  e.velhas = [...e.velhas.filter((k) => !saem.includes(k)), ...sobras];
}

/** Deixa a janela com `css` (null = sem paleta injetada). `novoDocumento`: a página acabou de carregar. */
function trocar(wc: WebContents, css: string | null, novoDocumento: boolean): Promise<void> {
  const e = estadoDe(wc);
  e.fila = e.fila.then(async () => {
    if (wc.isDestroyed()) return;
    // As folhas de antes morreram com o documento velho. Tirá-las assim mesmo cobre a que chegou atrasada e caiu no novo.
    if (novoDocumento) {
      const antes = e.chave === null ? [...e.velhas] : [...e.velhas, e.chave];
      e.chave = null; e.css = null;
      await tirar(wc, e, antes);
    }
    if (e.css === css && (css === null || e.chave !== null) && e.velhas.length === 0) return;
    const saem = e.chave === null ? [...e.velhas] : [...e.velhas, e.chave];
    e.css = css; e.chave = null;
    if (css !== null) {
      const pedido = wc.insertCSS(css);
      const chave = await comPrazo(pedido);
      if (chave !== null) e.chave = chave;
      // Passou do prazo: se a folha ainda chegar, ou é a desta janela, ou entra na lista das que saem.
      else pedido.then((k) => { if (e.css === css && e.chave === null) e.chave = k; else e.velhas.push(k); }, () => undefined);
    }
    // A nova entra antes de a antiga sair: entre as duas a janela não volta, nem por um quadro, à paleta do app.
    await tirar(wc, e, saem);
  }).catch((err: unknown) => { log(`[tema] janela não trocou de paleta: ${err instanceof Error ? err.message : String(err)}`); });
  return e.fila;
}

/** A janela com a paleta e o fundo do tema em uso; janela que não mostra página do app fica como está. */
function acertar(win: BrowserWindow, novoDocumento = false): Promise<void> {
  if (win.isDestroyed()) return Promise.resolve();
  const papel = fundoDaPagina(win.webContents.getURL());
  const t = papel === null ? null : temaAtual();
  if (papel !== null && temTema(caps())) { try { win.setBackgroundColor(coresDaJanela()[papel]); } catch { /* janela saindo */ } }
  return trocar(win.webContents, t === null ? null : cssDoTema(t), novoDocumento);
}

/**
 * Põe o tema em vigor: o claro ou escuro do app e a paleta em cada janela. Chamado na partida e em toda mudança
 * (Configurações, o controle externo, o chat, a assinatura). Devolve quando as janelas abertas já trocaram: quem avisa
 * as telas espera por isso, para elas lerem as cores novas.
 */
export function aplicarTema(): Promise<void> {
  const t = temaAtual();
  nativeTheme.themeSource = t === null ? getTheme() : derivarTema(t).modo;
  return Promise.all(BrowserWindow.getAllWindows().map((w) => acertar(w))).then(() => undefined);
}

/** Uma vez, na subida, antes da primeira janela: cada janela nova recebe a paleta a cada página que carrega. */
export function ligarTema(): void {
  app.on("browser-window-created", (_e, win) => {
    win.webContents.on("did-navigate", () => { void acertar(win, true); });
  });
}
