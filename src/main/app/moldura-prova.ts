/**
 * A prova da moldura do Windows num Windows de verdade (o workflow "Windows", `-f moldura=true`): com
 * `MEU_BOT_FUMACA_MOLDURA=<pasta>` a fumaça abre a janela de uma máquina (que não existe: só a moldura importa), mede
 * a folga que a barra guarda para os botões da janela, aperta Ctrl+vírgula (o atalho que só existe no menu, que lá não
 * tem onde aparecer) e fotografa a tela inteira em cada estado: tema claro, com a lateral à mostra, escuro, barra recolhida
 * e janela estreita (360 px, com a conversa e com a lista), e mede a barra em cada degrau de largura até lá. As fotos ficam na pasta, para quem revisa olhar; o que dá para conferir sem olhar reprova a fumaça.
 */
import { desktopCapturer, nativeTheme, screen, type BrowserWindow } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { WslNaFumaca } from "./fumaca-core";
import { caps } from "./variant";
import { LARGURA_MIN_JANELA, openMainWindow } from "./windows";

/** A largura das fotos (a tela do runner tem 1024 px) e os degraus conferidos até a mínima da janela. */
const LARGURA_DA_PROVA = 1000;
const LARGURAS_DA_PROVA = [840, 760, 700, 560, 460, LARGURA_MIN_JANELA] as const;

const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function fotografar(arquivo: string): Promise<void> {
  const d = screen.getPrimaryDisplay();
  const fontes = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: d.size.width, height: d.size.height } });
  const f = fontes.find((x) => x.display_id === String(d.id)) ?? fontes[0];
  if (f === undefined || f.thumbnail.isEmpty()) throw new Error("não consegui capturar a tela");
  fs.writeFileSync(arquivo, f.thumbnail.toPNG());
}

/** O que a página sabe dos botões da janela e da faixa do topo (a barra, ou a recolhida). */
const MEDIR = `(() => {
  const faixa = [document.querySelector(".topbar"), document.getElementById("topbar-mini")].find((f) => f && f.offsetHeight > 0);
  const filhos = faixa ? [...faixa.children].filter((c) => !c.classList.contains("drag-region") && !c.classList.contains("spacer") && c.offsetWidth > 0) : [];
  const fim = filhos.reduce((m, c) => Math.max(m, c.getBoundingClientRect().right), 0);
  const wco = navigator.windowControlsOverlay;
  const area = wco && wco.visible ? wco.getTitlebarAreaRect() : null;
  // A página maior que a janela: no Windows aparece como barra de rolagem na janela inteira (no macOS ela é escondida).
  const de = document.documentElement;
  const sobra = { x: de.scrollWidth - de.clientWidth, y: de.scrollHeight - de.clientHeight };
  const cortado = (e) => { for (let p = e.parentElement; p && p !== document.body && p !== de; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== "visible" || o.overflowY !== "visible") return true; } return false; };
  const passam = [];
  if (sobra.x > 0 || sobra.y > 0) for (const e of document.body.querySelectorAll("*")) {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || (r.right <= de.clientWidth + 1 && r.bottom <= de.clientHeight + 1) || cortado(e)) continue;
    passam.push(e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(" ").filter(Boolean).join(".") : "") + " em " + Math.round(r.left) + "," + Math.round(r.top) + " com " + Math.round(r.width) + "x" + Math.round(r.height) + " (" + getComputedStyle(e).position + ")");
    if (passam.length >= 8) break;
  }
  return { sobra, passam, viewport: de.clientWidth + "x" + de.clientHeight, classe: document.body.classList.contains("botoes-na-barra"), largura: window.innerWidth, faixa: faixa ? faixa.id || faixa.className : null, alturaFaixa: faixa ? Math.round(faixa.getBoundingClientRect().height) : 0, fimDoConteudo: Math.round(fim), botoes: area ? Math.round(window.innerWidth - area.x - area.width) : null, alturaBotoes: area ? Math.round(area.height) : null, configuracoes: document.getElementById("settings-dialog")?.open === true };
})()`;
interface Medida { sobra: { x: number; y: number }; passam: string[]; viewport: string; classe: boolean; largura: number; faixa: string | null; alturaFaixa: number; fimDoConteudo: number; botoes: number | null; alturaBotoes: number | null; configuracoes: boolean }
const medir = (win: BrowserWindow): Promise<Medida> => win.webContents.executeJavaScript(MEDIR, true) as Promise<Medida>;

export async function provaDaMoldura(pasta: string): Promise<WslNaFumaca> {
  const t0 = Date.now();
  const log: string[] = [];
  const fim = (ok: boolean, erro: string | null): WslNaFumaca => ({ ok, estado: ok ? "pronto" : "falhou", alias: "moldura", erro, log, ms: Date.now() - t0 });
  if (!caps().botoesNaBarra) return fim(false, "este app não tem os botões da janela na barra (caps.botoesNaBarra): a prova é do Windows");
  const problemas: string[] = [];
  /** Em cada estado: a faixa do topo guarda a folga dos botões, e os botões têm a altura dela. */
  const conferir = (nome: string, m: Medida): void => {
    log.push(`${nome}: janela ${m.largura} px, faixa ${m.faixa} de ${m.alturaFaixa} px, conteúdo até ${m.fimDoConteudo} px, botões ${m.botoes ?? "?"} x ${m.alturaBotoes ?? "?"} px`);
    if (!m.classe) problemas.push(`${nome}: a página não recebeu a classe botoes-na-barra`);
    if (m.botoes === null) problemas.push(`${nome}: a página não enxerga os botões da janela (windowControlsOverlay)`);
    else if (m.fimDoConteudo > m.largura - m.botoes) problemas.push(`${nome}: o conteúdo da faixa vai até ${m.fimDoConteudo} px e os botões começam em ${m.largura - m.botoes} px`);
    if (m.sobra.x > 0 || m.sobra.y > 0) { problemas.push(`${nome}: a página passa da janela (${m.sobra.x} px na largura, ${m.sobra.y} px na altura; área útil ${m.viewport})`); log.push(`${nome}: passam da janela: ${m.passam.join(" | ") || "nenhum elemento à vista"}`); }
    if (m.alturaBotoes !== null && Math.abs(m.alturaBotoes - m.alturaFaixa) > 1) problemas.push(`${nome}: botões com ${m.alturaBotoes} px de altura numa faixa de ${m.alturaFaixa} px`);
  };
  const temaAntes = nativeTheme.themeSource;
  try {
    fs.mkdirSync(pasta, { recursive: true });
    const win = openMainWindow("prova-da-moldura", "menu");
    if (win.webContents.isLoading()) await new Promise<void>((r) => { win.webContents.once("did-finish-load", () => r()); });
    /** A barra do app à mostra, ou a faixa recolhida: a janela pode nascer de um jeito ou de outro. */
    const barra = async (aMostra: boolean): Promise<void> => {
      await win.webContents.executeJavaScript(`(() => { const recolhida = document.body.classList.contains("topbar-hidden"); if (recolhida === ${String(aMostra)}) document.getElementById(recolhida ? "btn-topbar-show" : "btn-topbar-hide")?.click(); })()`, true);
      await espera(700);
    };
    /** A lista à mostra ou não, pelo botão da lista que estiver na tela (na barra do topo, na recolhida ou na linha das abas).
     *  Na lateral nova, "não" é o trilho de ícones no Duo aberto e a gaveta fechada no Duo fechado. */
    const lateral = async (aMostra: boolean): Promise<void> => {
      await win.webContents.executeJavaScript(`(() => { const l = document.getElementById("sidebar"); const aberta = l !== null && !l.hidden && !l.classList.contains("trilho"); if (l !== null && aberta !== ${String(aMostra)}) [...document.querySelectorAll(".bt-lista, #btn-sidebar")].find((b) => b.offsetWidth > 0)?.click(); })()`, true);
      await espera(900);
    };
    /** A janela com esta largura, no canto da tela (a do runner tem 1024 px). */
    const largura = async (px: number): Promise<void> => { win.setBounds({ x: 8, y: 8, width: px, height: 640 }); await espera(700); };
    nativeTheme.themeSource = "light";
    await espera(3000);
    win.focus();
    await largura(LARGURA_DA_PROVA);
    await barra(true);
    conferir("claro", await medir(win));
    await fotografar(path.join(pasta, "moldura-clara.png"));
    // A lateral é uma coluna da janela (lateral nova): à mostra, nada pode passar da janela nem invadir os botões dela.
    await lateral(true);
    conferir("claro com a lateral", await medir(win));
    await fotografar(path.join(pasta, "moldura-lateral.png"));
    await lateral(false);
    // Recolhida, a lista vira o trilho de ícones (lateral nova): ele também cabe na janela.
    conferir("claro com o trilho", await medir(win));
    await fotografar(path.join(pasta, "moldura-trilho.png"));
    // O atalho que só existe no menu (Configurações): sem a barra de título o menu não aparece, e o atalho tem de valer.
    win.webContents.sendInputEvent({ type: "keyDown", keyCode: ",", modifiers: ["control"] });
    win.webContents.sendInputEvent({ type: "keyUp", keyCode: ",", modifiers: ["control"] });
    await espera(1200);
    const comAtalho = await medir(win);
    log.push(`Ctrl+vírgula: Configurações ${comAtalho.configuracoes ? "abriu" : "NÃO abriu"}`);
    if (!comAtalho.configuracoes) problemas.push("Ctrl+vírgula não abriu as Configurações (o atalho do menu não vale sem a barra de título)");
    await fotografar(path.join(pasta, "moldura-configuracoes.png"));
    await win.webContents.executeJavaScript(`document.getElementById("settings-dialog")?.close()`, true);
    nativeTheme.themeSource = "dark";
    await espera(1200);
    conferir("escuro", await medir(win));
    await fotografar(path.join(pasta, "moldura-escura.png"));
    await barra(false);
    conferir("recolhida", await medir(win));
    await fotografar(path.join(pasta, "moldura-recolhida.png"));
    // Da largura cheia à mínima: em cada degrau a barra e a faixa recolhida cabem à esquerda dos botões da janela.
    for (const px of LARGURAS_DA_PROVA) {
      await largura(px);
      await barra(true);
      conferir(`${px} px`, await medir(win));
      if (px === LARGURA_MIN_JANELA) {
        await fotografar(path.join(pasta, "moldura-360.png"));
        // Duo fechado: a lista é uma gaveta por cima da conversa e da caixa (no admin, a tela inteira no lugar delas).
        await lateral(true);
        conferir(`${px} px com a lista`, await medir(win));
        await fotografar(path.join(pasta, "moldura-360-lista.png"));
        await lateral(false);
      }
      await barra(false);
      conferir(`${px} px recolhida`, await medir(win));
      if (px === LARGURA_MIN_JANELA) await fotografar(path.join(pasta, "moldura-360-recolhida.png"));
    }
    return fim(problemas.length === 0, problemas.length === 0 ? null : problemas.join("; "));
  } catch (e) {
    return fim(false, e instanceof Error ? e.message : String(e));
  } finally {
    nativeTheme.themeSource = temaAntes;
  }
}
