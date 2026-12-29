/**
 * Encerrar o app com o "Acesso pela web" ligado: perguntar, continuar em segundo plano ou encerrar tudo. Em segundo plano
 * as janelas somem (sem fechar: terminais e respostas seguem) e fica um ícone na barra de menus, ou perto do relógio no
 * Windows. Sem o acesso ligado nada muda. A troca de versão sai por `app.exit`, que não passa por aqui.
 */
import { app, BrowserWindow, dialog, Menu, nativeImage, Notification, powerMonitor, Tray } from "electron";
import { produto } from "../app/variant";
import { hostOfWindow, lastFocusedWindow } from "../app/windows";
import { aoSair } from "../conta/conta";
import { anyConversationBusy } from "../conversa/conversation";
import { log as logGeral } from "../maquina/tunnel";
import { preferirNoAcessoWeb, situacaoDoAcessoWeb } from "./acesso-web";
import { decidirSaida } from "./acesso-web-core";
import { BANDEJA_1X, BANDEJA_2X } from "./bandeja-icone";

const log = (t: string): void => { logGeral(`[segundo plano] ${t}`); };
const MAC = process.platform === "darwin";

let bandeja: Tray | null = null;
let escondidas: BrowserWindow[] = [];
let abrir: () => void = () => { /* o main.ts registra */ };
/** A pessoa já decidiu encerrar: o próximo `before-quit` passa direto. */
let decidido = false;
let perguntando = false;
let sistemaSaindo = false;

async function icone(): Promise<Electron.NativeImage> {
  // No Windows, o ícone do próprio executável: já é o de cada variante.
  if (!MAC) { const i = await app.getFileIcon(process.execPath, { size: "small" }).catch(() => null); if (i !== null && !i.isEmpty()) return i; }
  const i = nativeImage.createFromBuffer(Buffer.from(BANDEJA_1X, "base64"), { scaleFactor: 1 });
  i.addRepresentation({ scaleFactor: 2, buffer: Buffer.from(BANDEJA_2X, "base64") });
  i.setTemplateImage(MAC);
  return i;
}
function menu(): Menu {
  return Menu.buildFromTemplate([
    { label: `Abrir o ${produto().nome}`, click: voltar },
    { label: situacaoDoAcessoWeb().conectado ? "Acesso pela web: conectado" : "Acesso pela web: sem conexão", enabled: false },
    { type: "separator" },
    { label: "Encerrar tudo", click: encerrarTudo },
  ]);
}

function encerrarTudo(): void { decidido = true; app.quit(); }

/** A pessoa mandou encerrar e o app ficou: uma vez por abertura, diz onde ele está e como encerrar de vez. */
let avisado = false;
function avisarUmaVez(): void {
  if (avisado || !Notification.isSupported()) return;
  avisado = true;
  new Notification({ title: `O ${produto().nome} continua em segundo plano`, body: `Ele segue atendendo o seu celular. Para encerrar tudo, use o ícone ${MAC ? "na barra de menus" : "perto do relógio"}.` }).show();
}

async function irParaOFundo(): Promise<void> {
  if (bandeja !== null) return;
  // O ícone vem antes de as janelas sumirem: sem ele não haveria por onde voltar.
  const t = new Tray(await icone());
  bandeja = t;
  t.setToolTip(`${produto().nome}: em segundo plano`);
  // O menu é montado a cada clique, para dizer a conexão de agora.
  t.on("click", () => { if (MAC) t.popUpContextMenu(menu()); else voltar(); });
  t.on("right-click", () => { t.popUpContextMenu(menu()); });
  escondidas = BrowserWindow.getAllWindows().filter((w) => w.isVisible());
  for (const w of escondidas) w.hide();
  if (MAC) app.dock?.hide();
  log("as janelas saíram; o acesso pela web continua");
  avisarUmaVez();
}

function sairDoFundo(): void {
  if (bandeja === null) return;
  bandeja.destroy(); bandeja = null;
  if (MAC) void app.dock?.show();
  for (const w of escondidas) if (!w.isDestroyed() && !w.isVisible()) w.showInactive();
  escondidas = [];
  log("de volta");
}

function voltar(): void {
  sairDoFundo();
  const w = lastFocusedWindow();
  if (w !== null && w.isVisible()) w.focus(); else abrir();
  app.focus({ steal: true });
}
/** Clicaram no app (Dock, Finder, atalho) com ele em segundo plano. false = não estava. */
export function voltarDoFundo(): boolean { if (bandeja === null) return false; voltar(); return true; }

async function perguntar(): Promise<void> {
  const win = BrowserWindow.getFocusedWindow() ?? lastFocusedWindow();
  const opcoes: Electron.MessageBoxOptions = {
    type: "question", buttons: ["Continuar em segundo plano", "Encerrar tudo", "Cancelar"], defaultId: 0, cancelId: 2, noLink: true,
    message: "O acesso pela web está ligado",
    detail: `Em segundo plano, as janelas somem e o ${produto().nome} fica na ${MAC ? "barra de menus" : "área perto do relógio"}, atendendo o seu celular. Encerrando tudo, o celular perde a conexão.${anyConversationBusy() ? "\n\nO agente está respondendo agora: encerrar tudo interrompe a resposta." : ""}`,
    checkboxLabel: "Lembrar a minha escolha",
  };
  const r = win !== null && win.isVisible() ? await dialog.showMessageBox(win, opcoes) : await dialog.showMessageBox(opcoes);
  // No Windows a última janela já fechou: desistir de encerrar precisa trazer o app de volta.
  if (r.response === 2) { if (!BrowserWindow.getAllWindows().some((w) => w.isVisible())) abrir(); return; }
  const fundo = r.response === 0;
  if (r.checkboxChecked) await preferirNoAcessoWeb({ aoEncerrar: fundo ? "fundo" : "tudo" });
  if (fundo) await irParaOFundo(); else encerrarTudo();
}

function aoPedirParaSair(e: Electron.Event): void {
  if (decidido) { decidido = false; return; }
  // Encerrar pelo sistema com o app já em segundo plano (Monitor de Atividade, `osascript`): é para encerrar mesmo.
  if (bandeja !== null) return;
  const s = situacaoDoAcessoWeb(), d = decidirSaida({ noAr: s.noAr, aoEncerrar: s.aoEncerrar, sistemaSaindo });
  if (d === "sair") return;
  e.preventDefault();
  if (perguntando) return;
  perguntando = true;
  void (d === "fundo" ? irParaOFundo() : perguntar())
    .catch((x: unknown) => { log(`não deu para continuar em segundo plano: ${x instanceof Error ? x.message : String(x)}`); encerrarTudo(); })
    .finally(() => { perguntando = false; });
}

export function iniciarSegundoPlano(abrirApp: () => void): void {
  abrir = abrirApp;
  app.on("before-quit", aoPedirParaSair);
  // O computador desligando, reiniciando ou saindo da conta avisa antes de o app sair: no macOS e no Linux pelo sistema, no
  // Windows por cada janela. Se desistirem, volta ao normal.
  const sistema = (): void => { sistemaSaindo = true; setTimeout(() => { sistemaSaindo = false; }, 120_000).unref(); };
  powerMonitor.on("shutdown", sistema);
  const ouvir = (w: BrowserWindow): void => { w.on("query-session-end", sistema); w.on("session-end", sistema); };
  BrowserWindow.getAllWindows().forEach(ouvir);
  app.on("browser-window-created", (_e, w) => { ouvir(w); });
  // Uma janela do app veio para a frente por outro caminho (notificação, "Permitir este navegador?"): o ícone do Dock volta junto.
  app.on("browser-window-focus", (_e, w) => { if (bandeja !== null && w.isVisible() && (hostOfWindow(w) !== undefined || escondidas.includes(w))) sairDoFundo(); });
  // Saiu da conta: o acesso desliga e o seletor aparece.
  aoSair(sairDoFundo);
}
