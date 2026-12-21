/**
 * Variante: admin. Janela Contas: toda conta que a API da conta conhece (GET /admin/visao), com ou sem máquina do
 * agente. A lista do seletor é de máquinas alcançáveis por SSH; quem só tem o app num computador (um Windows sem VPS,
 * por exemplo) não aparecia em lugar nenhum do admin. Abre pelo "◉ Contas" do seletor; uma janela só, no molde da
 * Produtos (produtos-janela.ts). Só lê: liberar plano, cortesia ou device é no console, na ficha da conta.
 */
import { BrowserWindow, screen } from "electron";
import path from "node:path";
import { handleAdmin } from "../ipc/registry";
import { caps } from "../app/variant";
import { backgroundColor, LARGURA_PADRAO_JANELA, openMainWindow } from "../app/windows";
import { pessoasParaContas } from "./support-admin";
import { pickerBounds } from "../maquina/picker";
import { posicaoNoCanto } from "../app/janela-core";
import { abrirConsole, lerDiagnosticoDoAdmin, lerUsoCompartilhadoDoAdmin, lerVisaoDoAdmin } from "../conta/conta";
import { abrirFichaNoStaging, aoMudarStaging, entrarNoStaging, lerDiagnosticoDoStaging, lerUsoCompartilhadoDoStaging, lerVisaoDoStaging, sairDoStaging, stagingDoAdmin } from "../conta/conta-staging";
import { caminhoDaFicha } from "../conta/conta-core";
import { chamarRecadosDoAdmin } from "../conta/conta";
import { parseEnvioDoRecado, parsePreviaDoSegmento, parseRecadosDoAdmin } from "../conta/recados-core";

let contasWin: BrowserWindow | null = null;
const soDaJanela = (event: Electron.IpcMainInvokeEvent): void => {
  if (contasWin === null || contasWin.isDestroyed() || event.sender !== contasWin.webContents) throw new Error("origem inválida");
};

/** Canais da janela (só ela chama). Uma vez, junto dos canais do seletor do admin. */
export function registerContasIpc(): void {
  const ehStaging = (payload: unknown): boolean => (payload as { ambiente?: unknown } | null)?.ambiente === "staging";
  // As pessoas da lista de suporte vão junto, com o vínculo em cache (sem SSH): a tela casa cada conta com a pessoa.
  // No staging não: a lista de suporte é das máquinas de produção.
  handleAdmin("contas:listar", async (event, payload: unknown) => {
    soDaJanela(event);
    if (ehStaging(payload)) return lerVisaoDoStaging();
    const v = await lerVisaoDoAdmin(); return v.estado === "ok" ? { ...v, pessoas: pessoasParaContas() } : v;
  });
  handleAdmin("contas:maquina", (event, payload: unknown) => {
    soDaJanela(event);
    const alias = (payload as { alias?: unknown } | null)?.alias;
    // Só quem está na lista com o suporte ligado: o mesmo que o seletor deixa abrir.
    const pessoa = pessoasParaContas().find((p) => p.alias === alias);
    if (pessoa === undefined) throw new Error("esta pessoa não está mais na lista de suporte");
    if (!pessoa.on) throw new Error(`${pessoa.nome} desligou o suporte`);
    openMainWindow(pessoa.alias, "picker");
  });
  handleAdmin("contas:console", async (event, payload: unknown) => {
    soDaJanela(event);
    const contaId = (payload as { contaId?: unknown } | null)?.contaId;
    if (ehStaging(payload)) { await abrirFichaNoStaging(contaId); return; }
    const caminho = caminhoDaFicha(contaId);
    if (caminho === null) throw new Error("conta fora do formato");
    await abrirConsole(caminho);
  });
  handleAdmin("contas:diagnostico", async (event, payload: unknown) => {
    soDaJanela(event);
    const p = payload as { contaId?: unknown; deviceId?: unknown } | null;
    return ehStaging(payload) ? lerDiagnosticoDoStaging(p?.contaId, p?.deviceId) : lerDiagnosticoDoAdmin(p?.contaId, p?.deviceId);
  });
  handleAdmin("contas:uso-compartilhado", async (event, payload: unknown) => {
    soDaJanela(event);
    const dias = (payload as { dias?: unknown } | null)?.dias;
    return ehStaging(payload) ? lerUsoCompartilhadoDoStaging(dias) : lerUsoCompartilhadoDoAdmin(dias);
  });
  // Recados do meu-bot: só na produção (a sessão de staging da janela é de leitura). A API confere quem pode o quê.
  const soProducao = (payload: unknown): void => { if (ehStaging(payload)) throw new Error("recados só pela produção"); };
  handleAdmin("contas:recados", async (event, payload: unknown) => {
    soDaJanela(event); soProducao(payload);
    const conta = (payload as { conta?: unknown } | null)?.conta;
    const q = typeof conta === "string" && /^[0-9a-f-]{36}$/.test(conta) ? `?conta=${conta}` : "";
    const r = await chamarRecadosDoAdmin("GET", `/admin/recados${q}`);
    return parseRecadosDoAdmin(r.status, r.corpo);
  });
  handleAdmin("contas:recado-previa", async (event, payload: unknown) => {
    soDaJanela(event); soProducao(payload);
    const p = payload as { segmento?: unknown; versao?: unknown } | null;
    const q = new URLSearchParams({ segmento: typeof p?.segmento === "string" ? p.segmento : "" });
    if (typeof p?.versao === "string" && p.versao !== "") q.set("versao", p.versao);
    const r = await chamarRecadosDoAdmin("GET", `/admin/recados/previa?${q.toString()}`);
    return parsePreviaDoSegmento(r.status, r.corpo);
  });
  handleAdmin("contas:recado-enviar", async (event, payload: unknown) => {
    soDaJanela(event); soProducao(payload);
    const r = await chamarRecadosDoAdmin("POST", "/admin/recados", (payload as { pedido?: unknown } | null)?.pedido ?? null);
    return parseEnvioDoRecado(r.status, r.corpo);
  });
  handleAdmin("contas:recado-cancelar", async (event, payload: unknown) => {
    soDaJanela(event); soProducao(payload);
    const id = (payload as { id?: unknown } | null)?.id;
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return { ok: false, erro: "recado fora do formato" };
    const r = await chamarRecadosDoAdmin("POST", `/admin/recados/${id}/cancelar`);
    return parseEnvioDoRecado(r.status, r.corpo);
  });
  handleAdmin("contas:staging", (event) => { soDaJanela(event); return stagingDoAdmin(); });
  handleAdmin("contas:staging-entrar", async (event) => { soDaJanela(event); return entrarNoStaging(); });
  handleAdmin("contas:staging-sair", (event) => { soDaJanela(event); return sairDoStaging(); });
  // O login de staging termina fora da janela (no navegador): quando a sessão muda, a janela relê.
  aoMudarStaging((voltouDoNavegador) => {
    if (contasWin === null || contasWin.isDestroyed()) return;
    if (voltouDoNavegador) { contasWin.show(); contasWin.focus(); }
    contasWin.webContents.send("contas:staging-mudou");
  });
}

/** Abre a janela Contas, ou traz para a frente a que já está aberta. */
export function showContas(): void {
  if (contasWin !== null && !contasWin.isDestroyed()) { contasWin.show(); contasWin.focus(); return; }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const seletor = pickerBounds();
  const win = new BrowserWindow({
    ...posicaoNoCanto(area, LARGURA_PADRAO_JANELA, seletor === null ? [] : [seletor]), minWidth: 560, minHeight: 420, resizable: true,
    title: `${caps().nome} · Contas`,
    titleBarStyle: "hiddenInset",
    backgroundColor: backgroundColor(),
    webPreferences: {
      preload: path.join(__dirname, "..", "..", "preload", "contas-preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false,
    },
  });
  // Zoom isolado em 100%, como a Produtos: o zoom da janela de uma pessoa (Cmd+=) não vaza para cá.
  win.webContents.setZoomMode("isolated"); win.webContents.setZoomLevel(0);
  contasWin = win;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("page-title-updated", (e) => e.preventDefault());
  win.on("closed", () => { if (contasWin === win) contasWin = null; });
  void win.loadFile(path.join(__dirname, "..", "..", "renderer", "contas.html"));
}
