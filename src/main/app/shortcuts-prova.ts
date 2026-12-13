/**
 * A prova dos atalhos da Área de Trabalho num Windows de verdade (o workflow "Windows", `-f atalhos=true`): com
 * `MEU_BOT_FUMACA_ATALHOS=<pasta>` a fumaça cria o atalho de uma máquina e o de alívio com o código do botão, confere
 * o .lnk (alvo, argumento, descrição) e o .ico, abre o atalho como um duplo clique e espera o pedido chegar a este
 * app (`second-instance` com `--host=`), recusa remover um atalho que não é nosso, remove os dois e confere que o
 * ícone saiu junto. O desenho do ícone (`atalho-icone.png`) e uma foto da tela com o atalho na mesa ficam na pasta,
 * para quem revisa olhar.
 */
import { app, BrowserWindow, desktopCapturer, screen, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { WslNaFumaca } from "./fumaca-core";
import { createReliefShortcut, createShortcut, hasReliefShortcut, hasShortcut, reliefShortcutName, removeReliefShortcut, removeShortcut, shortcutEmoji, shortcutPath } from "./shortcuts";
import { descricaoDoAtalho, imagensDoIco, maiorPngDoIco, TAMANHOS_DO_ICO } from "./shortcuts-core";
import { caps } from "./variant";

const HOST = "prova-do-atalho";
const ALHEIO = "prova-alheia";
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function fotografar(arquivo: string): Promise<void> {
  const d = screen.getPrimaryDisplay();
  const fontes = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: d.size.width, height: d.size.height } });
  const f = fontes.find((x) => x.display_id === String(d.id)) ?? fontes[0];
  if (f === undefined || f.thumbnail.isEmpty()) throw new Error("não consegui capturar a tela");
  fs.writeFileSync(arquivo, f.thumbnail.toPNG());
}

export async function provaDosAtalhos(pasta: string): Promise<WslNaFumaca> {
  const t0 = Date.now();
  const log: string[] = [];
  const fim = (ok: boolean, erro: string | null): WslNaFumaca => ({ ok, estado: ok ? "pronto" : "falhou", alias: "atalhos", erro, log, ms: Date.now() - t0 });
  if (!caps().atalhosMesa) return fim(false, "este app não tem os atalhos na mesa (caps.atalhosMesa)");
  if (process.platform !== "win32") return fim(false, "a prova dos atalhos é a do Windows (.lnk); no macOS o atalho é um applet");
  const problemas: string[] = [];
  const lnk = shortcutPath(HOST);
  const alheio = shortcutPath(ALHEIO);
  try {
    fs.mkdirSync(pasta, { recursive: true });
    const visual = await createShortcut(HOST);
    const lido = shell.readShortcutLink(lnk);
    log.push(`criado: ${lnk} → ${path.basename(lido.target)} ${lido.args ?? ""} (ícone ${path.basename(lido.icon ?? "?")}, emoji ${visual.emoji})`);
    if (path.resolve(lido.target).toLowerCase() !== path.resolve(process.execPath).toLowerCase()) problemas.push(`o atalho aponta para ${lido.target}, não para este app (${process.execPath})`);
    if (!(lido.args ?? "").includes(`--host=${HOST}`)) problemas.push(`o atalho não leva --host=${HOST}: ${lido.args ?? "(sem argumento)"}`);
    if (lido.description !== descricaoDoAtalho(HOST)) problemas.push(`a descrição do atalho não é a marca do app: ${lido.description ?? "(vazia)"}`);
    const ico = lido.icon !== undefined && fs.existsSync(lido.icon) ? fs.readFileSync(lido.icon) : null;
    const imagens = ico === null ? null : imagensDoIco(ico);
    log.push(`ícone: ${ico === null ? "não existe" : `${ico.length} bytes, ${imagens ?? "?"} imagens`}`);
    if (imagens !== TAMANHOS_DO_ICO.length) problemas.push(`o .ico do atalho não tem as ${TAMANHOS_DO_ICO.length} imagens`);
    if (!hasShortcut(HOST) || shortcutEmoji(HOST) !== visual.emoji) problemas.push(`o app não reconhece o atalho que criou (tem=${String(hasShortcut(HOST))}, emoji=${shortcutEmoji(HOST) ?? "?"})`);

    // Para quem revisa olhar: o desenho do ícone (a maior imagem do .ico) e a mesa com o atalho (as janelas do app
    // saem da frente; o Explorador desenha o ícone novo em instantes).
    const desenho = ico === null ? null : maiorPngDoIco(ico);
    if (desenho !== null) fs.writeFileSync(path.join(pasta, "atalho-icone.png"), desenho);
    const janelas = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible());
    for (const w of janelas) w.minimize();
    await espera(4000);
    await fotografar(path.join(pasta, "atalho-na-mesa.png"));
    for (const w of janelas) if (!w.isDestroyed()) w.restore();

    // O duplo clique: o Windows abre o .lnk, a segunda instância entrega os argumentos a esta e sai. Ela não pode
    // herdar o modo de fumaça (gravaria um relatório de falha por cima deste), então a variável sai do ambiente antes.
    const chegou = new Promise<string[] | null>((resolve) => {
      const prazo = setTimeout(() => resolve(null), 45_000);
      app.once("second-instance", (_e, argv) => { clearTimeout(prazo); resolve(argv); });
    });
    for (const k of Object.keys(process.env)) if (k.startsWith("MEU_BOT_FUMACA")) delete process.env[k];
    const erroAoAbrir = await shell.openPath(lnk);
    if (erroAoAbrir !== "") problemas.push(`o Windows não abriu o atalho: ${erroAoAbrir}`);
    const argv = await chegou;
    log.push(`duplo clique: ${argv === null ? "o pedido NÃO chegou ao app em 45 s" : `chegou com ${argv.filter((a) => a.startsWith("--host=") || a.startsWith("--alivio=")).join(" ") || "(sem --host)"}`}`);
    if (argv === null || !argv.includes(`--host=${HOST}`)) problemas.push("abrir o atalho não entregou --host ao app aberto");

    // O de alívio: mesmo caminho, outro argumento e o ícone fixo.
    await createReliefShortcut(HOST);
    const alivio = shell.readShortcutLink(shortcutPath(reliefShortcutName(HOST)));
    log.push(`alívio: ${path.basename(shortcutPath(reliefShortcutName(HOST)))} → ${alivio.args ?? ""}`);
    if (!(alivio.args ?? "").includes(`--alivio=${HOST}`) || !hasReliefShortcut(HOST)) problemas.push("o atalho de alívio não leva --alivio ou não é reconhecido");

    // Um atalho com o mesmo nome que não é nosso fica onde está.
    shell.writeShortcutLink(alheio, "create", { target: process.execPath, description: "atalho de outra pessoa" });
    let recusou = false;
    try { removeShortcut(ALHEIO); } catch { recusou = true; }
    log.push(`atalho alheio: ${recusou && fs.existsSync(alheio) ? "recusado e mantido" : "NÃO foi recusado"}`);
    if (!recusou || !fs.existsSync(alheio) || hasShortcut(ALHEIO)) problemas.push("um atalho que não é do app foi tratado como dele");

    removeShortcut(HOST); removeReliefShortcut(HOST);
    const sobrou = [lnk, shortcutPath(reliefShortcutName(HOST)), lido.icon ?? ""].filter((f) => f !== "" && fs.existsSync(f));
    log.push(`remover: ${sobrou.length === 0 ? "os dois atalhos e o ícone saíram" : `sobrou ${sobrou.join(", ")}`}`);
    if (sobrou.length > 0 || hasShortcut(HOST) || hasReliefShortcut(HOST)) problemas.push("remover deixou arquivo para trás");
    return fim(problemas.length === 0, problemas.length === 0 ? null : problemas.join("; "));
  } catch (e) {
    return fim(false, e instanceof Error ? e.message : String(e));
  } finally {
    for (const f of [alheio]) fs.rmSync(f, { force: true });
    try { removeShortcut(HOST); removeReliefShortcut(HOST); } catch { /* já saiu */ }
  }
}
