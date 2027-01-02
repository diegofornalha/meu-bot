/**
 * Avisos de módulo (I/O; a regra está em modulos-avisos-core.ts). Com a janela da máquina aberta e conectada, o app
 * pergunta a cada 15 min aos módulos marcados com "Avisar neste computador" (a ficha; desligado no começo). Aviso novo
 * vira um ponto na linha do módulo e uma notificação sem som; o clique abre a página dele. Nada disso religa um serviço
 * parado, abre página nem traz a janela para a frente. A falha fica no log, uma linha por mudança, sem o que o módulo disse.
 */
import { app, Notification } from "electron";
import fs from "node:fs";
import path from "node:path";
import { allMainWindows, hostOfWindow, sendToHost, sendWhenLoaded, windowForHost } from "../app/windows";
import { settingsView } from "../app/settings";
import { gravar } from "../google/comum";
import { LOCAL_HOST } from "../maquina/localBackend";
import { notificacaoClicada } from "../maquina/picker";
import { getTunnelState, log } from "../maquina/tunnel";
import { avisosDoModulo } from "./modulos";
import { type GuardadoAvisos, INTERVALO_MS, corpoDosAvisos, depoisDaConsulta, lerGuardado, resumoDaMaquina } from "./modulos-avisos-core";

const ESPERA_MS = 90_000;
const ARQ = (): string => path.join(app.getPath("userData"), "modulos-avisos.json");

let guardado: GuardadoAvisos | null = null;
const abertas = new Set<Notification>();
const ultimaFalha = new Map<string, string>();
let rodada: Promise<void> | null = null;

function ler(): GuardadoAvisos {
  if (guardado === null) { try { guardado = lerGuardado(JSON.parse(fs.readFileSync(ARQ(), "utf8"))); } catch { guardado = lerGuardado(null); } }
  return guardado;
}
function salvar(host: string): void {
  try { gravar(ARQ(), JSON.stringify(ler())); } catch (e) { log(`[modulos] não gravei os avisos: ${e instanceof Error ? e.message : String(e)}`); }
  sendToHost(host, "modulos:avisos", avisosAgora(host));
}

export const avisosAgora = (host: string): { ligados: string[]; pontos: string[] } => resumoDaMaquina(ler(), host);

/** "Avisar neste computador", na ficha. Ligar já pergunta uma vez; desligar esquece o que foi visto. */
export function avisarDoModulo(host: string, id: string, ligar: boolean): { ligados: string[]; pontos: string[] } {
  const g = ler();
  if (ligar) { (g[host] ??= Object.create(null) as GuardadoAvisos[string])[id] ??= { vistos: [], ponto: false }; void consultar(host, id); } else if (g[host] !== undefined) { delete g[host][id]; if (Object.keys(g[host]).length === 0) delete g[host]; }
  salvar(host);
  return avisosAgora(host);
}

/** A pessoa abriu a página do módulo: o ponto apaga. */
export function paginaVista(host: string, id: string): { ligados: string[]; pontos: string[] } {
  const e = ler()[host]?.[id];
  if (e !== undefined && e.ponto) { e.ponto = false; salvar(host); }
  return avisosAgora(host);
}
/** Módulo removido da máquina: a escolha sai junto. */
export function esquecerAvisos(host: string, id: string): void { if (ler()[host]?.[id] !== undefined) avisarDoModulo(host, id, false); }

function notificar(host: string, id: string, rotulo: string, corpo: string): void {
  if (!settingsView().notifications || !Notification.isSupported()) return;
  const n = new Notification({ title: rotulo, body: corpo, silent: true });
  abertas.add(n);
  const fim = (): void => { abertas.delete(n); };
  n.on("click", () => {
    fim(); notificacaoClicada();
    const win = windowForHost(host);
    if (win === undefined) return;
    if (win.isMinimized()) win.restore();
    win.show(); win.focus(); app.focus({ steal: true });
    sendWhenLoaded(win, "modulos:abrir", { id });
  });
  n.on("close", fim);
  n.show();
}

async function consultar(host: string, id: string): Promise<void> {
  const k = `${host}\n${id}`;
  try {
    const r = await avisosDoModulo(host, id);
    ultimaFalha.delete(k);
    // A pessoa pode ter desligado (ou removido) enquanto a máquina respondia.
    const antes = ler()[host]?.[id];
    if (r === null || antes === undefined) return;
    const { novos, estado } = depoisDaConsulta(antes, r.avisos);
    if (novos.length === 0 && estado.ponto === antes.ponto) return;
    ler()[host]![id] = estado;
    salvar(host);
    if (novos.length > 0) { notificar(host, id, r.rotulo, corpoDosAvisos(novos)); log(`[modulos] ${host}: ${id} tem ${novos.length} aviso(s) novo(s)`); }
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (ultimaFalha.get(k) !== m) log(`[modulos] ${host}: não li os avisos de ${id}: ${m}`);
    ultimaFalha.set(k, m);
  }
}

/** Uma volta por todas as máquinas com janela e conectadas; uma de cada vez. */
function consultarTodas(): void {
  rodada ??= (async () => {
    const hosts = new Set(allMainWindows().map((w) => hostOfWindow(w)).filter((h): h is string => h !== undefined && h !== ""));
    for (const host of hosts) {
      for (const id of avisosAgora(host).ligados) if (host === LOCAL_HOST || getTunnelState(host) === "ready") await consultar(host, id);
    }
  })().finally(() => { rodada = null; });
}

/** Chamado uma vez na subida do app. */
export function iniciarAvisosDeModulos(): void {
  setTimeout(consultarTodas, ESPERA_MS).unref();
  setInterval(consultarTodas, INTERVALO_MS).unref();
}
