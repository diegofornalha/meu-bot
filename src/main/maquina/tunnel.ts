/**
 * Túneis SSH para os backends, um por host, no padrão do Hermes Desktop: um ControlMaster
 * autenticado uma vez por host, clientes leves (chave, forward, checagens) pendurados nele,
 * máquina de estados por host e revalidação após o Mac acordar. Nada aqui é logado com segredo.
 * No Windows não há master (ssh-opcoes-core.ts): cada cliente é uma conexão própria e o resto fica igual.
 *
 * Cada conversa pertence a um host; conversas em hosts diferentes convivem com túneis
 * independentes. Trocar o host padrão nas Configurações não mexe em túnel nenhum.
 */
import { controlDir } from "../app/control-dir";
import { app } from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { isValidHost } from "../app/settings";
import { marcar } from "../app/depuracao";
import { ensureLocalOllama, stopLocalOllama } from "../agente/ollamaLocal";
import { checkLocalBackend, ensureLocalBackend, LOCAL_HOST, localBackendAlive, onLocalBackendExit, PrerequisitoLocalError, stopLocalBackend } from "./localBackend";

export type TunnelState = "idle" | "connecting" | "ready" | "degraded" | "error";

export interface TunnelInfo {
  localPort: number;
  apiKey: string;
}

/** Onde o backend guarda a chave do endpoint OpenAI-compatível, na VM. */
import { BACKEND_DIR_CANONICAL, backendEnvSh, lerChaveEPorta } from "./backend-dir-core";
import { pendenteUnico } from "./pendente-core";
import { compartilhaConexao, opcoesDoTunel } from "./ssh-opcoes-core";
import { comVagaSsh } from "./ssh-vagas";
import { backendResponde } from "./backend-responde";
// conta/device.ts importa o `log` daqui: o ciclo é inofensivo, os dois lados só se chamam dentro de funções.
import { deviceIdentidade } from "../conta/device";
import { especReversa, pedidoReverso, portaReservaReversa, sondaReversa, vagasDeReverso, type AlvoReverso, type ReversoPedido, type SondaReversa, reversoPossivel } from "./tunel-reverso-core";
const BACKEND_KEY_NAME = "OPENAI_COMPAT_KEY";
const CONTROL_PERSIST_S = 600;
const FORWARD_RESTART_BUDGET = 5;
const RETRIES = 3;
const BACKOFF_MS = 3000;

/** Erro que não adianta repetir (host sem backend, por exemplo). */
export class TunnelFatalError extends Error {}
/** Começo do erro de máquina sem o backend: a janela reconhece por ele e oferece instalar ali mesmo. */
export const SEM_BACKEND_MSG = "Esta máquina ainda não tem o backend do meu-bot";
export const ehSemBackend = (detail: string): boolean => detail.startsWith(SEM_BACKEND_MSG);

/**
 * Túnel reverso (-R): a máquina alcança um socket Unix (ou uma porta TCP local) deste Mac em 127.0.0.1:<remotePort>.
 * Um por chave e por host (31 out): "nav" leva as ações do agente no Navegador, "gmail" as do Gmail, cada um com a
 * própria rota de sonda; "ponte" leva o sshd da ponte local (porta TCP, sonda pela saudação do SSH).
 */
interface Reverse { chave: string; child: ChildProcess; remotePort: number; localSocket: string; sonda: SondaReversa; restarts: number; since: number }
/** O que alguém pediu por -R: o destino local (`destino`) e a sonda que prova que o caminho inteiro está de pé. */
type ReverseWanted = ReversoPedido;
interface Live {
  /** A porta pedida por quem chamou (a configurada no app): é por ela que o ensureTunnel reconhece o mesmo alvo. */
  remotePort: number;
  /** A porta para onde o forward vai de fato: a do .env do backend de lá, ou a pedida quando o .env não diz. */
  destino: number;
  localPort: number;
  apiKey: string;
  forward: ChildProcess;
  forwardRestarts: number;
  reverses: Map<string, Reverse>;
}

interface HostTunnel {
  host: string;
  state: TunnelState;
  live: Live | undefined;
  pending: Promise<TunnelInfo> | undefined;
  stopping: boolean;
  suspect: boolean;
  /** Sockets locais que a máquina deve alcançar por -R, por chave (vazio = nenhum). O reconcile abre/fecha conforme. */
  reverseWanted: Map<string, ReverseWanted>;
  reverseBusy: boolean;
  /** Porta do backend do último túnel aberto: o vigia do -R reconstrói o túnel sem esperar a janela pedir. */
  lastRemotePort?: number;
}

const hosts = new Map<string, HostTunnel>();
const listeners = new Set<(host: string, s: TunnelState, detail: string) => void>();

export function log(line: string): void {
  try {
    fs.appendFileSync(path.join(app.getPath("userData"), "meu-bot.log"), `${new Date().toISOString()} [tunnel] ${line}\n`);
  } catch {
    /* log é cortesia */
  }
}

function entry(host: string): HostTunnel {
  let h = hosts.get(host);
  if (h === undefined) { h = { host, state: "idle", live: undefined, pending: undefined, stopping: false, suspect: false, reverseWanted: new Map(), reverseBusy: false }; hosts.set(host, h); }
  return h;
}

function setState(h: HostTunnel, next: TunnelState, detail: string): void {
  if (h.state !== next) log(`[${h.host}] state ${h.state}→${next} (${detail})`);
  h.state = next;
  for (const cb of listeners) cb(h.host, next, detail);
  // Túnel de volta (aberto, reconstruído ou revalidado depois de acordar): o -R do Navegador volta junto.
  if (next === "ready" && h.reverseWanted.size > 0) queueMicrotask(() => { void reconcileReverse(h); });
}

export const getTunnelState = (host: string): TunnelState => hosts.get(host)?.state ?? "idle";
export function onTunnelState(cb: (host: string, s: TunnelState, detail: string) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}


/** Com master (macOS, Linux) ou cada `ssh` com a sua conexão (Windows). */
const COMPARTILHA = compartilhaConexao(process.platform);
const muxOpts = (host: string): string[] => opcoesDoTunel(host, COMPARTILHA ? path.join(controlDir(), "cm-%C") : null);

interface RunResult { code: number | null; stdout: string; stderr: string }

function runSsh(args: string[], timeoutMs: number): Promise<RunResult> {
  return new Promise((resolve) => {
    marcar(`ssh: ${args.filter((a) => !a.startsWith("-")).slice(-2).join(" ").slice(0, 80)}`);
    const child = spawn("ssh", args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let done = false;
    child.stdout.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
    const timer = setTimeout(() => { if (!done) { child.kill("SIGKILL"); } }, timeoutMs);
    child.on("error", (e) => { if (!done) { done = true; clearTimeout(timer); resolve({ code: null, stdout, stderr: `${stderr}\n${e.message}` }); } });
    child.on("close", (code) => { if (!done) { done = true; clearTimeout(timer); resolve({ code, stdout, stderr }); } });
  });
}

const lastLine = (s: string): string => s.trim().split("\n").filter((l) => !l.startsWith("debug")).pop() ?? "";

/** `-O check`: o master responde? */
async function masterAlive(host: string): Promise<boolean> {
  const r = await runSsh(["-O", "check", ...muxOpts(host)], 5000);
  return r.code === 0;
}

/** Inicia o master em background (-f devolve depois de autenticar). */
async function startMaster(host: string): Promise<void> {
  const t0 = Date.now();
  // O master é a conexão nova do túnel (o resto pega carona nele): espera a vaga do endereço, como o `ssh` avulso.
  const r = await comVagaSsh(host, () => runSsh(["-M", "-N", "-f", "-o", "ControlMaster=yes", "-o", `ControlPersist=${CONTROL_PERSIST_S}`, ...muxOpts(host)], 40_000));
  if (r.code !== 0) throw new Error(`SSH não conectou (${r.code ?? "timeout"}): ${lastLine(r.stderr) || "sem detalhes"}`);
  log(`[${host}] master up em ${Date.now() - t0} ms`);
}

async function exitMaster(host: string): Promise<void> {
  if (!COMPARTILHA) return;
  const r = await runSsh(["-O", "exit", ...muxOpts(host)], 5000);
  log(`[${host}] master exit rc=${r.code}`);
}

/** Garante um master vivo; reusa o existente quando `-O check` passa. */
async function ensureMaster(host: string): Promise<void> {
  if (!COMPARTILHA) return;
  if (await masterAlive(host)) { log(`[${host}] master reused (-O check ok)`); return; }
  await startMaster(host);
  if (!(await masterAlive(host))) throw new Error("Master SSH subiu mas não responde ao -O check.");
}

/** Para o terminal: garante o master e devolve os argumentos de um `ssh` que pega carona nele (termina em `-- host`). */
export async function sshMuxArgs(host: string): Promise<string[]> {
  await ensureMaster(host);
  return ["-o", "ControlMaster=no", ...muxOpts(host)];
}

/** Executa um comando remoto pelo master. */
async function execViaMux(host: string, command: string, timeoutMs: number): Promise<RunResult> {
  const rodar = (): Promise<RunResult> => runSsh(["-o", "ControlMaster=no", ...muxOpts(host), command], timeoutMs);
  // Sem master (Windows), cada comando é uma conexão nova.
  return COMPARTILHA ? rodar() : comVagaSsh(host, rodar);
}

/** Lê do .env do backend, direto da VM, a chave e a porta em que ele escuta. A chave nunca é logada nem persistida. */
async function fetchBackendKey(host: string): Promise<{ chave: string; porta: number | null }> {
  const t0 = Date.now();
  const r = await execViaMux(host, backendEnvSh(BACKEND_KEY_NAME), 15_000);
  if (r.code !== 0 && r.code !== 1) throw new Error(`Falha ao ler a chave do backend (${r.code ?? "timeout"}): ${lastLine(r.stderr)}`);
  const lido = lerChaveEPorta(r.stdout, BACKEND_KEY_NAME);
  if (lido.chave === "") {
    throw new TunnelFatalError(`${SEM_BACKEND_MSG} (sem .env em ${BACKEND_DIR_CANONICAL}). Use "Instalar backend" aqui na janela ou no seletor de máquinas.`);
  }
  log(`[${host}] key fetched via mux em ${Date.now() - t0} ms`);
  return lido;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => (typeof addr === "object" && addr !== null ? resolve(addr.port) : reject(new Error("porta livre não encontrada"))));
    });
    srv.on("error", reject);
  });
}

function portOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.connect({ port, host: "127.0.0.1" });
    sock.once("connect", () => { sock.destroy(); resolve(true); });
    sock.once("error", () => resolve(false));
    sock.setTimeout(1000, () => { sock.destroy(); resolve(false); });
  });
}

/**
 * Forward -L como cliente do master; pronto quando a porta local aceita conexão.
 * Pelo mux, o `ssh -N` é uma sessão do master e termina quando o stdin fecha: o stdin fica
 * num pipe aberto enquanto o filho viver.
 */
function startForward(h: HostTunnel, localPort: number, remotePort: number): Promise<ChildProcess> {
  return spawnForward(h.host, localPort, remotePort, (child) => onForwardExit(h, child));
}
/** Abre o `ssh -N -L` pelo master; `afterExit` roda se ele morrer depois de pronto (cada dono decide o que refazer). */
function spawnForward(host: string, localPort: number, remotePort: number, afterExit: (child: ChildProcess) => void): Promise<ChildProcess> {
  return new Promise((resolve, reject) => {
    marcar(`ssh -L ${host}: ${localPort} → ${remotePort}`);
    const child = spawn(
      "ssh",
      ["-N", "-v", "-o", "ControlMaster=no", "-o", "ExitOnForwardFailure=yes", "-L", `127.0.0.1:${localPort}:127.0.0.1:${remotePort}`, ...muxOpts(host)],
      { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] },
    );
    child.stdin?.on("error", () => { /* fechou antes; o exit cuida */ });
    let err = "";
    let done = false;
    const startedAt = Date.now();
    log(`[${host}] forward pid ${child.pid ?? "?"} 127.0.0.1:${localPort}→${remotePort} iniciando`);
    const finish = (ok: boolean, reason: string): void => {
      if (done) return;
      done = true;
      if (ok) { log(`[${host}] forward pid ${child.pid ?? "?"} pronto em ${Date.now() - startedAt} ms`); resolve(child); }
      else { child.kill(); reject(new Error(reason)); }
    };
    child.stderr?.on("data", (d: Buffer) => { err += d.toString("utf8"); });
    const poll = async (): Promise<void> => {
      while (!done) {
        if (await portOpen(localPort)) { finish(true, ""); return; }
        await new Promise((r) => setTimeout(r, 200));
      }
    };
    void poll();
    child.on("error", (e) => finish(false, `Falha ao iniciar ssh: ${e.message}`));
    child.on("exit", (code, signal) => {
      log(`[${host}] forward pid ${child.pid ?? "?"} saiu após ${Date.now() - startedAt} ms: code=${code} signal=${signal} stderr=${JSON.stringify(lastLine(err).slice(-300))}`);
      if (!done) finish(false, `Túnel SSH encerrou (${code}): ${lastLine(err) || "sem detalhes"}`);
      else afterExit(child);
    });
    setTimeout(() => finish(false, "Túnel SSH não abriu em 20s."), 20_000);
  });
}

/** O forward morreu com o app vivo: reconstrói, com orçamento de reinícios. */
function onForwardExit(h: HostTunnel, child: ChildProcess): void {
  if (h.stopping || h.live === undefined || h.live.forward !== child) return;
  h.live.forwardRestarts += 1;
  setState(h, "degraded", "forward exited");
  const restarts = h.live.forwardRestarts;
  const { destino } = h.live;
  setTimeout(() => {
    if (h.stopping || h.live === undefined || h.live.forward !== child) return;
    if (restarts > FORWARD_RESTART_BUDGET) { log(`[${h.host}] orçamento de reinícios esgotado; refazendo o master`); h.live = undefined; return; }
    void rebuildForward(h, destino).catch((e) => log(`[${h.host}] rebuild do forward falhou: ${e instanceof Error ? e.message : String(e)}`));
  }, 1000);
}

/**
 * Enquanto o forward novo abre (até 20 s), o túnel pode ter sido desmontado ou refeito por outro caminho (`teardown`,
 * o orçamento de reinícios, o fim do app). Gravar no `h.live` de antes lançava "Cannot set properties of undefined
 * (setting 'forward')" e deixava o ssh recém-aberto sem dono; agora ele é encerrado e quem refez o túnel fica valendo.
 */
async function rebuildForward(h: HostTunnel, remotePort: number): Promise<void> {
  const live = h.live;
  if (live === undefined) return;
  const forward = await startForward(h, live.localPort, remotePort);
  if (h.live !== live || h.stopping) {
    log(`[${h.host}] forward reaberto tarde demais (o túnel mudou enquanto abria): encerrado`);
    forward.stdin?.end(); forward.kill();
    return;
  }
  live.forward = forward;
  setState(h, "ready", "forward reaberto");
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Forwards além do backend (hoje: a tela noVNC do painel Computador), um por host e porta remota, no mesmo master.
 * Não se refazem sozinhos: quem usa pede de novo (o painel faz isso no "Reconectar"). Caem junto com o túnel do host.
 */
const extras = new Map<string, { child: ChildProcess; localPort: number }>();
const extraKey = (host: string, remotePort: number): string => `${host}\u0000${remotePort}`;
export async function ensureForwardExtra(host: string, remotePort: number): Promise<number> {
  const k = extraKey(host, remotePort);
  const cur = extras.get(k);
  if (cur !== undefined && cur.child.exitCode === null && await portOpen(cur.localPort)) return cur.localPort;
  if (cur !== undefined) { cur.child.stdin?.end(); cur.child.kill(); extras.delete(k); }
  await ensureMaster(host);
  const localPort = await freePort();
  const child = await spawnForward(host, localPort, remotePort, (c) => { if (extras.get(k)?.child === c) extras.delete(k); });
  extras.set(k, { child, localPort });
  return localPort;
}
function closeForwardExtras(host: string): void {
  for (const [k, e] of extras) {
    if (!k.startsWith(`${host}\u0000`)) continue;
    e.child.stdin?.end(); e.child.kill(); extras.delete(k);
  }
}
/** Comando remoto pelo master (abre o master se preciso). Para quem não é o túnel do backend (ex.: a tela). */
export async function execNaMaquina(host: string, command: string, timeoutMs: number): Promise<RunResult> {
  await ensureMaster(host);
  return execViaMux(host, command, timeoutMs);
}

async function withRetry<T>(label: string, fn: () => Promise<T>, onStatus?: (detail: string) => void): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof TunnelFatalError) throw err;
      last = err;
      if (attempt < RETRIES) {
        onStatus?.(`${label} falhou (${attempt}/${RETRIES}); tentando de novo…`);
        await sleep(BACKOFF_MS * attempt);
      }
    }
  }
  const msg = last instanceof Error ? last.message : String(last);
  throw new Error(`VM inacessível pelo SSH após ${RETRIES} tentativas. ${msg}`);
}

/** Checagem real: master responde e um exec pelo mux retorna (o -O check sozinho engana após sleep). */
export async function checkTunnel(host: string): Promise<boolean> {
  if (host === LOCAL_HOST) return checkLocalBackend();
  const h = hosts.get(host);
  if (h === undefined || h.live === undefined || h.live.forward.exitCode !== null) return false;
  if (!COMPARTILHA) {
    const ok = await backendResponde(h.live.localPort, 8000);
    if (!ok) log(`[${host}] check: o backend não respondeu pelo forward`);
    return ok;
  }
  if (!(await masterAlive(host))) { log(`[${host}] check: master não responde`); return false; }
  const r = await execViaMux(host, "true", 10_000);
  if (r.code !== 0) { log(`[${host}] check: exec pelo mux falhou (${r.code ?? "timeout"})`); return false; }
  return portOpen(h.live.localPort);
}

export function markDegraded(host: string, reason: string): void {
  const h = hosts.get(host);
  if (h === undefined) return;
  if (host !== LOCAL_HOST && h.live === undefined) return;
  setState(h, "degraded", reason);
}

onLocalBackendExit((reason) => markDegraded(LOCAL_HOST, reason));

/** "local": sem SSH; o backend é um processo filho deste Mac. */
function ensureLocal(h: HostTunnel, onStatus?: (detail: string) => void): Promise<TunnelInfo> {
  return pendenteUnico(h, async () => {
    try {
      if (h.state !== "ready" || !localBackendAlive()) setState(h, "connecting", "subindo backend local");
      const info = await ensureLocalBackend(onStatus);
      ensureLocalOllama();
      setState(h, "ready", "backend local pronto");
      return info;
    } catch (err) {
      setState(h, "error", err instanceof Error ? err.message : String(err));
      throw err instanceof PrerequisitoLocalError ? new TunnelFatalError(err.message) : err;
    }
  });
}

/** Garante túnel vivo para host:remotePort e devolve porta local + chave. Reconstrói o que estiver ruim. */
export function ensureTunnel(host: string, remotePort: number, onStatus?: (detail: string) => void): Promise<TunnelInfo> {
  if (!isValidHost(host)) return Promise.reject(new Error(`Host SSH inválido: ${JSON.stringify(host)}`));
  const h = entry(host);
  if (host === LOCAL_HOST) return ensureLocal(h, onStatus);
  if (h.pending !== undefined) return h.pending;
  h.lastRemotePort = remotePort;
  return pendenteUnico(h, async () => {
    try {
      const live = h.live;
      const sameTarget = live !== undefined && live.remotePort === remotePort;
      if (live !== undefined && sameTarget && live.forward.exitCode === null && h.state === "ready" && !h.suspect) {
        return { localPort: live.localPort, apiKey: live.apiKey };
      }
      if (live !== undefined && sameTarget && (h.state === "degraded" || h.suspect)) {
        log(`[${host}] ensureTunnel: revalidando (state=${h.state} suspect=${h.suspect})`);
        h.suspect = false;
        onStatus?.("verificando o túnel…");
        if (await checkTunnel(host)) { setState(h, "ready", "revalidado"); return { localPort: live.localPort, apiKey: live.apiKey }; }
        log(`[${host}] túnel não passou na checagem; reconstruindo`);
      }
      h.stopping = true;
      await teardown(h, false);
      h.stopping = false;
      setState(h, "connecting", "abrindo");
      onStatus?.(`conectando a ${host}…`);
      await withRetry("conexão SSH", () => ensureMaster(host), onStatus);
      onStatus?.("lendo a chave do backend…");
      const { chave: apiKey, porta } = await withRetry("leitura da chave", () => fetchBackendKey(host), onStatus);
      // A porta do .env de lá manda sobre a configurada no app: é nela que o backend dono desta chave escuta.
      const destino = porta ?? remotePort;
      if (destino !== remotePort) log(`[${host}] o backend desta conta escuta na porta ${destino} (configurada no app: ${remotePort}); usando ${destino}`);
      onStatus?.("abrindo túnel…");
      const localPort = await freePort();
      const forward = await withRetry("túnel SSH", () => startForward(h, localPort, destino), onStatus);
      h.live = { remotePort, destino, localPort, apiKey, forward, forwardRestarts: 0, reverses: new Map() };
      setState(h, "ready", "túnel pronto");
      return { localPort, apiKey };
    } catch (err) {
      setState(h, "error", err instanceof Error ? err.message : String(err));
      throw err;
    }
  });
}

// ---- Túnel reverso: `ssh -R 127.0.0.1:P:<socket>` como cliente do master, um por chave ("nav" = Navegador,
// "gmail" = Gmail). Estado desejado por host e chave (setReverseWanted); o reconcile abre quando o túnel principal
// está pronto e fecha quando ninguém quer mais.
const REVERSE_RESTART_BUDGET = 5;
export type ReverseState = "up" | "down" | "connecting";
const reverseListeners = new Set<(host: string, chave: string, state: ReverseState, port: number | null) => void>();
export function onReverseState(cb: (host: string, chave: string, state: ReverseState, port: number | null) => void): () => void { reverseListeners.add(cb); return () => reverseListeners.delete(cb); }
const tellReverse = (host: string, chave: string, state: ReverseState, port: number | null): void => { for (const cb of reverseListeners) cb(host, chave, state, port); };
export const reversePort = (host: string, chave = "nav"): number | null => hosts.get(host)?.live?.reverses.get(chave)?.remotePort ?? null;

/**
 * Quer (ou não) o -R para este socket; abre já se o túnel estiver pronto, senão na próxima vez que ficar.
 * `chave` separa os pedidos (o Navegador é "nav", com sonda em /abas); `sonda` é a rota que responde 200/404/400
 * quando o caminho inteiro está de pé. Com `{ porta }` no lugar do socket, o -R aponta para 127.0.0.1:<porta> deste
 * Mac e a sonda é a saudação do serviço (padrão "SSH-": a ponte local, tunel-reverso-core.ts).
 */
export function setReverseWanted(host: string, localSocket: AlvoReverso | null, opts: { chave?: string; sonda?: string | SondaReversa } = {}): void {
  const h = entry(host);
  const chave = opts.chave ?? "nav";
  // Sem master (Windows) não há `-R` para socket Unix (nem socket Unix): esse pedido fica sem efeito, e quem pediu vê
  // "down". Porta TCP (a ponte local) abre igual: o `ssh -N -R` é um processo próprio.
  if (localSocket !== null && !reversoPossivel(COMPARTILHA, localSocket)) { log(`[${host}] reverso ${chave}: não existe nesta plataforma`); tellReverse(host, chave, "down", null); return; }
  if (localSocket === null) h.reverseWanted.delete(chave);
  else { h.reverseWanted.set(chave, pedidoReverso(localSocket, opts.sonda)); startReverseKeeper(); }
  void reconcileReverse(h);
}
/**
 * Vigia do -R (a cada 30 s): o agente do WhatsApp usa o Navegador a qualquer hora, não só quando alguém olha a janela.
 * Com algum -R pedido e fora (queda longa de rede, Mac que acordou, orçamento de reinícios esgotado), reconstrói o
 * túnel principal (que reabre os -R ao ficar pronto) ou só os -R.
 */
let reverseKeeper: ReturnType<typeof setInterval> | null = null;
const reversoVivo = (live: Live | undefined, chave: string): boolean => { const r = live?.reverses.get(chave); return r !== undefined && r.child.exitCode === null; };
function startReverseKeeper(): void {
  if (reverseKeeper !== null) return;
  reverseKeeper = setInterval(() => {
    for (const h of hosts.values()) {
      if (h.reverseWanted.size === 0 || h.host === LOCAL_HOST || h.pending !== undefined || h.reverseBusy || h.stopping) continue;
      if ([...h.reverseWanted.keys()].every((c) => reversoVivo(h.live, c))) continue;
      if (h.state === "ready" && h.live !== undefined) { void reconcileReverse(h); continue; }
      if (h.lastRemotePort === undefined) continue;
      log(`[${h.host}] vigia do reverso: túnel fora (${h.state}); reconstruindo`);
      void ensureTunnel(h.host, h.lastRemotePort).catch((e: unknown) => log(`[${h.host}] vigia do reverso: ${e instanceof Error ? e.message : String(e)}`));
    }
  }, 30_000);
  reverseKeeper.unref?.();
}
const vagasReverso = vagasDeReverso();
/**
 * Registra o `-R` que acabou de abrir. Se o túnel foi desmontado ou refeito enquanto ele abria, o registro de antes
 * não vale mais: o filho é encerrado em vez de ficar rodando sem dono, e ninguém é avisado de "up".
 */
function adotarReverso(h: HostTunnel, live: Live, chave: string, rev: Reverse): boolean {
  if (h.live === live && !h.stopping) { live.reverses.set(chave, rev); return true; }
  log(`[${h.host}] reverso ${chave} abriu tarde demais (o túnel mudou enquanto abria): encerrado`);
  rev.child.stdin?.end(); rev.child.kill();
  return false;
}
async function reconcileReverse(h: HostTunnel): Promise<void> {
  if (h.reverseBusy) return;
  h.reverseBusy = true;
  try {
    const live = h.live;
    // O que ninguém quer mais cai, mesmo com o túnel principal fora.
    if (live !== undefined) for (const [chave, r] of [...live.reverses]) {
      const q = h.reverseWanted.get(chave);
      if (q === undefined || (r.child.exitCode === null && r.localSocket !== q.destino)) { await stopReverse(h.host, live, chave); if (q === undefined) tellReverse(h.host, chave, "down", null); }
    }
    if (live === undefined || h.state !== "ready") return;
    for (const [chave, q] of [...h.reverseWanted]) {
      // Vivo, ou já sendo reaberto pelo caminho da queda (onReverseExit): não abre um segundo para a mesma chave.
      if (reversoVivo(live, chave) || !vagasReverso.pegar(h.host, chave)) continue;
      try {
        tellReverse(h.host, chave, "connecting", null);
        const rev = await startReverse(h, chave, q, 0);
        if (!adotarReverso(h, live, chave, rev)) continue;
        tellReverse(h.host, chave, "up", rev.remotePort);
      } catch (e) {
        log(`[${h.host}] reverso ${chave}: ${e instanceof Error ? e.message : String(e)}`);
        tellReverse(h.host, chave, "down", null);
      } finally { vagasReverso.soltar(h.host, chave); }
    }
  } finally { h.reverseBusy = false; }
}
/**
 * Porta livre na máquina (python3 já é exigido pelo terminal); sem python, a de reserva (`portaReservaReversa`), que
 * leva a identidade deste computador e o nome deste app para não coincidir com a de outro cliente da mesma máquina.
 */
async function remoteFreePort(host: string, chave: string): Promise<number> {
  const r = await execViaMux(host, `python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])' 2>/dev/null`, 10_000);
  const n = Number.parseInt(r.stdout.trim(), 10);
  if (Number.isInteger(n) && n > 1024) return n;
  return portaReservaReversa(host, chave, sementeDoCliente());
}
/**
 * O que distingue este cliente dos outros da mesma máquina: o uuid do device.json (um por computador e conta do
 * sistema, criado na primeira leitura) e o nome do app (meu-bot e meu-bot-staging dividem o device.json).
 */
function sementeDoCliente(): string {
  let id = "";
  try { id = deviceIdentidade().id; } catch (e) { log(`[túnel] sem a identidade deste computador para a porta de reserva: ${e instanceof Error ? e.message : String(e)}`); }
  return `${id}/${app.getName()}`;
}
function startReverse(h: HostTunnel, chave: string, q: ReverseWanted, restarts: number): Promise<Reverse> {
  const { host } = h;
  const { destino: localSocket, sonda } = q;
  return new Promise((resolve, reject) => {
    void (async () => {
      const remotePort = await remoteFreePort(host, chave);
      marcar(`ssh -R ${host} (${chave}): ${remotePort}`);
      const child = spawn("ssh", ["-N", "-o", "ControlMaster=no", "-o", "ExitOnForwardFailure=yes", "-R", especReversa(remotePort, localSocket), ...muxOpts(host)], { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
      child.stdin?.on("error", () => { /* fechou antes */ });
      let err = ""; let done = false; const t0 = Date.now();
      child.stderr?.on("data", (d: Buffer) => { err += d.toString("utf8"); });
      const rev: Reverse = { chave, child, remotePort, localSocket, sonda, restarts, since: Date.now() };
      const finish = (ok: boolean, why: string): void => { if (done) return; done = true; if (ok) resolve(rev); else { child.kill(); reject(new Error(why)); } };
      // Pronto quando a máquina alcança o destino pelo -R (prova o caminho inteiro).
      const { comando: probe, pronto } = sondaReversa(remotePort, sonda);
      const poll = async (): Promise<void> => {
        while (!done && Date.now() - t0 < 20_000) {
          if (child.exitCode !== null) break;
          const r = await execViaMux(host, probe, 6_000);
          if (pronto(r.stdout)) { log(`[${host}] reverso ${chave} pronto: 127.0.0.1:${remotePort} → ${localSocket} em ${Date.now() - t0} ms`); finish(true, ""); return; }
          await new Promise((r2) => setTimeout(r2, 500));
        }
        finish(false, child.exitCode !== null ? `o ssh -R saiu (${child.exitCode}): ${lastLine(err) || "sem detalhes"}` : "o túnel reverso não respondeu em 20 s");
      };
      void poll();
      child.on("error", (e) => finish(false, `Falha ao iniciar ssh -R: ${e.message}`));
      child.on("exit", (code) => {
        if (!done) { finish(false, `ssh -R encerrou (${code}): ${lastLine(err) || "sem detalhes"}`); return; }
        onReverseExit(h, rev, code);
      });
    })().catch((e: unknown) => reject(e instanceof Error ? e : new Error(String(e))));
  });
}
/**
 * Um `-R` avulso, para a prova do runner (nav-prova.ts): o mesmo `startReverse` do app (porta livre na máquina, o
 * `ssh -R` e a sonda pelo caminho inteiro), sem depender do túnel do backend, que a máquina da prova não tem.
 */
export async function abrirReversoDeProva(host: string, alvo: AlvoReverso, sonda: SondaReversa): Promise<{ porta: number; fechar: () => void }> {
  const rev = await startReverse(entry(host), "prova", pedidoReverso(alvo, sonda), 0);
  return { porta: rev.remotePort, fechar: () => { rev.child.kill(); } };
}
function onReverseExit(h: HostTunnel, rev: Reverse, code: number | null): void {
  const live = h.live;
  const { chave } = rev;
  if (h.stopping || live === undefined || live.reverses.get(chave) !== rev) return;
  log(`[${h.host}] reverso ${chave} caiu (code=${code}) após ${Math.round((Date.now() - rev.since) / 1000)} s`);
  const restarts = Date.now() - rev.since > 60_000 ? 0 : rev.restarts + 1;
  live.reverses.delete(chave);
  tellReverse(h.host, chave, "connecting", null);
  const q = h.reverseWanted.get(chave);
  if (q === undefined) { tellReverse(h.host, chave, "down", null); return; }
  if (restarts > REVERSE_RESTART_BUDGET) { log(`[${h.host}] reverso ${chave}: orçamento de reinícios esgotado`); tellReverse(h.host, chave, "down", null); return; }
  setTimeout(() => {
    const q2 = h.reverseWanted.get(chave);
    if (h.stopping || h.live !== live || q2 === undefined) return;
    // O reconcile já reabriu, ou está reabrindo, este mesmo túnel de volta: ele avisa o fim.
    if (reversoVivo(live, chave) || !vagasReverso.pegar(h.host, chave)) return;
    startReverse(h, chave, q2, restarts)
      .then((r) => { if (adotarReverso(h, live, chave, r)) tellReverse(h.host, chave, "up", r.remotePort); })
      .catch((e: unknown) => { log(`[${h.host}] reverso ${chave} não voltou: ${e instanceof Error ? e.message : String(e)}`); tellReverse(h.host, chave, "down", null); })
      .finally(() => { vagasReverso.soltar(h.host, chave); });
  }, Math.min(1000 * 2 ** restarts, 8000));
}
async function stopReverse(host: string, l: Live, chave: string): Promise<void> {
  const r = l.reverses.get(chave); if (r === undefined) return;
  l.reverses.delete(chave);
  r.child.stdin?.end(); r.child.kill();
  if (COMPARTILHA) await runSsh(["-O", "cancel", "-R", especReversa(r.remotePort, r.localSocket), ...muxOpts(host)], 5000);
  log(`[${host}] reverso ${chave} cancelado (127.0.0.1:${r.remotePort})`);
}

/** Encerra o filho do forward e cancela o forward no master (ele persiste lá mesmo sem o filho). */
async function stopForward(host: string, l: Live): Promise<void> {
  l.forward.stdin?.end();
  l.forward.kill();
  if (COMPARTILHA) await runSsh(["-O", "cancel", "-L", `127.0.0.1:${l.localPort}:127.0.0.1:${l.destino}`, ...muxOpts(host)], 5000);
}

async function teardown(h: HostTunnel, exitMasterToo: boolean): Promise<void> {
  const prev = h.live;
  h.live = undefined;
  if (prev !== undefined) for (const chave of [...prev.reverses.keys()]) { await stopReverse(h.host, prev, chave).catch(() => { /* master já caiu */ }); tellReverse(h.host, chave, "down", null); }
  if (prev !== undefined) {
    await stopForward(h.host, prev);
    if (exitMasterToo) await exitMaster(h.host);
  }
}

/** Fecha forward e master de um host, ou de todos (troca de porta ou saída do app). */
export function closeTunnel(host?: string): void {
  const targets = host === undefined ? [...hosts.values()] : [entry(host)];
  for (const h of targets) {
    if (h.host === LOCAL_HOST) { stopLocalBackend(); stopLocalOllama(); setState(h, "idle", "teardown"); continue; }
    closeForwardExtras(h.host);
    h.stopping = true;
    const prev = h.live;
    h.live = undefined;
    if (prev !== undefined) {
      prev.forward.stdin?.end();
      prev.forward.kill();
      void exitMaster(h.host).finally(() => { h.stopping = false; });
    } else {
      h.stopping = false;
    }
    setState(h, "idle", "teardown");
  }
}

/** O Mac dormiu: a próxima chamada revalida antes de confiar nos túneis. */
export function markSuspect(): void {
  for (const h of hosts.values()) h.suspect = true;
  log("suspend: túneis marcados como suspeitos");
}

/** O Mac acordou: valida já; o que falhar fica degradado e a próxima chamada reconstrói. */
export async function revalidate(): Promise<void> {
  await Promise.all([...hosts.values()].map(async (h) => {
    if (h.host === LOCAL_HOST) { h.suspect = false; if (h.state === "ready" && !(await checkLocalBackend())) setState(h, "degraded", "backend local sumiu"); return; }
    if (h.live === undefined) { h.suspect = false; return; }
    log(`[${h.host}] resume → revalidate`);
    if (await checkTunnel(h.host)) { h.suspect = false; setState(h, "ready", "revalidado após acordar"); }
    else setState(h, "degraded", "falhou após acordar");
  }));
}

export const tunnelAlive = (host: string): boolean => {
  if (host === LOCAL_HOST) return localBackendAlive();
  const h = hosts.get(host);
  return h !== undefined && h.live !== undefined && h.live.forward.exitCode === null && h.state === "ready";
};
