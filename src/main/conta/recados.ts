/**
 * Recados do meu-bot neste app: o admin escreve na conta-api (para esta conta ou para um segmento) e o app busca em
 * `GET /conta/recados` 1 min depois de abrir, a cada 30 min, ao entrar na conta e ao focar uma janela (no máximo a
 * cada 5 min). Recado novo vira notificação (título "meu-bot") e todo recado pendente vira um cartão no topo do
 * seletor e das janelas, até a pessoa dispensar. Não depende de máquina, backend nem suporte ligado. O admin manda e
 * não recebe. Tudo falha em silêncio, com uma linha no log; a parte pura fica em recados-core.ts.
 */
import { app, Notification, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { RecadoApp } from "../../shared/ipc";
import { allMainWindows, broadcast } from "../app/windows";
import { getNotificacaoSom, settingsView } from "../app/settings";
import { caps } from "../app/variant";
import { gravar } from "../google/comum";
import { log } from "../maquina/tunnel";
import { mostrarSeletorOuEsteMac, notificacaoClicada, sendToPicker } from "../maquina/picker";
import { aoEntrar, aoSair, marcarRecado, pedirRecados } from "./conta";
import { RECADO_TITULO, corpoDaNotificacao, lerNotificados, linkSeguro, novosRecados, recadosDaResposta } from "./recados-core";

const ESPERA_MS = 60_000;
const INTERVALO_MS = 30 * 60_000;
const FOCO_MIN_MS = 5 * 60_000;
const ARQ = (): string => path.join(app.getPath("userData"), "recados-notificados.json");

let lista: RecadoApp[] = [];
let ultimaBusca = 0;
let buscando: Promise<void> | null = null;
const avisos = new Set<Notification>();

const ligado = (): boolean => !caps().supportAdmin;

function lerArquivo(): string[] {
  try { return lerNotificados(JSON.parse(fs.readFileSync(ARQ(), "utf8"))); } catch { return []; }
}

function avisarJanelas(): void { broadcast("recados:mudou", lista); sendToPicker("recados:mudou", lista); }

function notificar(r: RecadoApp): void {
  if (!settingsView().notifications || !Notification.isSupported()) return;
  const n = new Notification({ title: RECADO_TITULO, body: corpoDaNotificacao(r.texto), silent: !getNotificacaoSom() });
  avisos.add(n);
  const fim = (): void => { avisos.delete(n); };
  n.on("click", () => {
    fim(); notificacaoClicada();
    // O cartão está no seletor e em toda janela: traz a que já existe, ou abre o seletor (ou o Este Mac).
    const win = allMainWindows()[0];
    if (win !== undefined) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } else mostrarSeletorOuEsteMac();
    app.focus({ steal: true });
  });
  n.on("close", fim);
  n.show();
}

async function buscarAgora(motivo: string): Promise<void> {
  ultimaBusca = Date.now();
  const r = await pedirRecados();
  if (r === null) return; // sem sessão: nada a buscar
  if (r.status !== 200) { log(`[recados] busca (${motivo}) não foi: HTTP ${r.status}`); return; }
  lista = recadosDaResposta(r.corpo);
  const { novos, notificados } = novosRecados(lista, lerArquivo());
  if (novos.length > 0) {
    try { gravar(ARQ(), JSON.stringify(notificados)); } catch (e) { log(`[recados] não gravei os notificados: ${e instanceof Error ? e.message : String(e)}`); }
    for (const n of novos) notificar(n);
    log(`[recados] ${novos.length} recado(s) novo(s) (${motivo})`);
  }
  avisarJanelas();
}

/** Busca agora (uma por vez). */
export function buscarRecados(motivo: string): Promise<void> {
  if (!ligado()) return Promise.resolve();
  if (buscando !== null) return buscando;
  buscando = buscarAgora(motivo).catch((e: unknown) => { log(`[recados] busca (${motivo}) falhou: ${e instanceof Error ? e.message : String(e)}`); }).finally(() => { buscando = null; });
  return buscando;
}

/** Os recados pendentes que o app conhece (a janela pede ao abrir). */
export const recadosAgora = (): RecadoApp[] => (ligado() ? lista : []);

/** "Dispensar": some do cartão em toda janela na hora e a conta-api guarda. */
export async function dispensarRecado(id: unknown): Promise<RecadoApp[]> {
  const r = lista.find((x) => x.id === id);
  if (r === undefined) return recadosAgora();
  lista = lista.filter((x) => x.id !== r.id);
  avisarJanelas();
  const st = await marcarRecado(r.id, "dispensado").catch(() => null);
  if (st !== null && st !== 200) log(`[recados] dispensar ${r.id} não foi: HTTP ${st}`);
  return recadosAgora();
}

/** O botão do cartão: abre o link (só https) no navegador e conta o clique. */
export async function abrirRecado(id: unknown): Promise<void> {
  const r = lista.find((x) => x.id === id);
  if (r === undefined || r.botao === null || !linkSeguro(r.botao.url)) return;
  await shell.openExternal(r.botao.url);
  const st = await marcarRecado(r.id, "clicado").catch(() => null);
  if (st !== null && st !== 200) log(`[recados] clique em ${r.id} não foi: HTTP ${st}`);
}

/** Chamado uma vez na subida do app. */
export function iniciarRecados(): void {
  if (!ligado()) return;
  setTimeout(() => { void buscarRecados("abertura"); }, ESPERA_MS).unref();
  setInterval(() => { void buscarRecados("ciclo"); }, INTERVALO_MS).unref();
  aoEntrar(() => { void buscarRecados("entrou na conta"); });
  aoSair(() => { lista = []; avisarJanelas(); });
  app.on("browser-window-focus", () => { if (Date.now() - ultimaBusca > FOCO_MIN_MS) void buscarRecados("foco"); });
}
