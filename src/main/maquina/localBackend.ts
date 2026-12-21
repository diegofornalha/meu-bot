/**
 * Backend rodando neste Mac, sem SSH: o app sobe `server.js` (o mesmo de backend-colima/) como
 * processo filho, em userData/backend-local, com a CLI do Claude Code do próprio Mac. É o host
 * especial "local" do seletor de máquinas.
 */
import { app } from "electron";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { backendBundleDir } from "./hostProbe";
import { BACKEND_RUNTIME_FILES } from "./backend-bundle-core";
import { semProviderDoPadraoAntigo, semProviderDoProxyAntigo, temChaveXai, temGrokDoPadraoAntigo } from "./providers-local-core";
import { ehNossoOrfao, pidsDoLsof } from "./backend-local-orfao-core";
import { produto } from "../app/variant";
import { temOllamaNoProviders } from "../agente/ollamaLocal-core";
import { contasProntasEm } from "../agente/claude-responde-core";

export const LOCAL_HOST = "local";
/**
 * Porta fixa por app (Produto.portaLocal), fora da 8080 que o Lima do Colima costuma encaminhar para o Mac: o
 * estável e o staging abertos juntos não podem dividir (meu-bot 8790, meu-bot-staging 8791, crm-staging 8792).
 */
const localPort = (): number => produto().portaLocal;

const HOME = os.homedir();

function log(line: string): void {
  try { fs.appendFileSync(path.join(app.getPath("userData"), "meu-bot.log"), `${new Date().toISOString()} [local] ${line}\n`); } catch { /* cortesia */ }
}

/**
 * Falta algo neste Mac que tentar de novo não resolve (Node, Claude Code, login): o túnel falha na hora com a mensagem,
 * em vez de insistir 75 s como numa queda de rede.
 */
export class PrerequisitoLocalError extends Error {}

/** Apps de GUI no macOS têm PATH mínimo: procura em lugares conhecidos e, por fim, num zsh de login. */
function findBinary(name: string, candidates: string[]): string | null {
  for (const c of candidates) { try { fs.accessSync(c, fs.constants.X_OK); return c; } catch { /* próximo */ } }
  try {
    const r = spawnSync("/bin/zsh", ["-lc", `command -v ${name}`], { encoding: "utf8", timeout: 8000 });
    const p = r.stdout.trim().split("\n").pop() ?? "";
    if (r.status === 0 && p.startsWith("/")) { fs.accessSync(p, fs.constants.X_OK); return p; }
  } catch { /* sem zsh ou sem PATH */ }
  return null;
}

function nvmNodes(): string[] {
  const base = path.join(HOME, ".nvm", "versions", "node");
  try { return fs.readdirSync(base).sort().reverse().map((v) => path.join(base, v, "bin", "node")); } catch { return []; }
}

const NODE_DO_APP = path.join(HOME, ".local", "node", "bin", "node");
/**
 * Só para provar na tela o "Instalar Node" num Mac que tem Node: com MEU_BOT_SIMULAR_SEM_NODE=1 o app só enxerga o
 * Node que ele mesmo instala (~/.local/node), como num Mac sem Node nenhum.
 */
const simularSemNode = (): boolean => process.env["MEU_BOT_SIMULAR_SEM_NODE"] === "1";
export const findNode = (): string | null => {
  if (simularSemNode()) { try { fs.accessSync(NODE_DO_APP, fs.constants.X_OK); return NODE_DO_APP; } catch { return null; } }
  return findBinary("node", ["/opt/homebrew/bin/node", "/usr/local/bin/node", path.join(HOME, ".local", "bin", "node"), NODE_DO_APP, ...nvmNodes()]);
};
export const findClaude = (): string | null => findBinary("claude", [
  path.join(HOME, ".local", "bin", "claude"), "/opt/homebrew/bin/claude", "/usr/local/bin/claude",
]);
/** O Claude responde neste Mac: o login padrão, ou alguma conta adicionada pronta (claude-responde-core.ts). */
export function claudeLoggedIn(): boolean {
  try { if (fs.readFileSync(path.join(HOME, ".claude.json"), "utf8").includes("\"oauthAccount\"")) return true; } catch { /* sem o login padrão: valem as contas */ }
  return contasProntasEm(HOME) > 0;
}

const dir = (): string => path.join(app.getPath("userData"), "backend-local");
const lerProvidersLocal = (d: string): string | null => { try { return fs.readFileSync(path.join(d, "providers.json"), "utf8"); } catch { return null; } };
/** Pasta do backend local (server.js, .env, providers.json). */
export const localBackendDir = dir;
export const localBackendPort = localPort;

interface LocalState { child: ChildProcess; apiKey: string; startedAt: number }
let state: LocalState | undefined;
let starting: Promise<{ localPort: number; apiKey: string }> | undefined;
let onExit: ((reason: string) => void) | undefined;

/** Avisado quando o processo morre sozinho (o túnel marca o host como degradado). */
export function onLocalBackendExit(cb: (reason: string) => void): void { onExit = cb; }

function readOrCreateEnv(d: string, claude: string): string {
  const envPath = path.join(d, ".env");
  let key = "";
  try {
    const m = /^OPENAI_COMPAT_KEY=(.+)$/m.exec(fs.readFileSync(envPath, "utf8"));
    if (m !== null) key = m[1]!.trim();
  } catch { /* cria abaixo */ }
  if (key === "") key = crypto.randomBytes(32).toString("hex");
  const ws = path.join(HOME, "meu-bot-workspace");
  fs.mkdirSync(path.join(ws, "chat"), { recursive: true });
  fs.mkdirSync(path.join(ws, "agente"), { recursive: true });
  const body = [
    `OPENAI_COMPAT_KEY=${key}`, `PORT=${localPort()}`, "HOST=127.0.0.1", `CLAUDE_BIN=${claude}`,
    `WORKSPACE=${path.join(ws, "chat")}`, `AGENT_WORKSPACE=${path.join(ws, "agente")}`, "",
  ].join("\n");
  fs.writeFileSync(envPath, body, { mode: 0o600 });
  fs.chmodSync(envPath, 0o600);
  return key;
}

/**
 * O Grok saiu do app (virou módulo): tira do providers.json local o que o app deixou e não responde mais. 1) o grok-4
 * do proxy que o app subia neste Mac; 2) o grok-4 do padrão antigo (API da xAI), se não há XAI_API_KEY: com a chave, a
 * pessoa o configurou de propósito e ele fica. Antes da primeira mudança, o arquivo é copiado ao lado. Roda antes do
 * readOrCreateEnv, que reescreve o .env.
 */
function limparGrokHerdado(d: string): void {
  const arquivo = path.join(d, "providers.json");
  const antes = lerProvidersLocal(d);
  let atual = antes;
  const feito: string[] = [];
  const semProxy = semProviderDoProxyAntigo(atual, localPort());
  if (semProxy !== null) { atual = semProxy; feito.push("o grok-4 do proxy que o app subia"); }
  let envTexto: string | null = null;
  try { envTexto = fs.readFileSync(path.join(d, ".env"), "utf8"); } catch { /* sem .env ainda */ }
  const chave = temChaveXai(envTexto, process.env);
  const semPadrao = semProviderDoPadraoAntigo(atual, chave);
  if (semPadrao !== null) { atual = semPadrao; feito.push("o grok-4 do padrão antigo (API da xAI, sem chave)"); }
  else if (chave && temGrokDoPadraoAntigo(atual)) log("providers.json local: o grok-4 pela API da xAI fica, porque há XAI_API_KEY configurada");
  if (antes === null || atual === null || feito.length === 0) return;
  try {
    const copia = `${arquivo}.antes-de-tirar-o-grok`;
    if (!fs.existsSync(copia)) fs.writeFileSync(copia, antes);
    fs.writeFileSync(arquivo, atual);
    log(`providers.json local: saiu ${feito.join(" e ")} (o Grok agora é um módulo); o arquivo de antes está em ${path.basename(copia)}`);
  } catch (err) { log(`providers.json local: não consegui tirar o Grok herdado (${err instanceof Error ? err.message : String(err)})`); }
}

function portOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.connect({ port, host: "127.0.0.1" });
    sock.once("connect", () => { sock.destroy(); resolve(true); });
    sock.once("error", () => resolve(false));
    sock.setTimeout(800, () => { sock.destroy(); resolve(false); });
  });
}

/**
 * A porta está com o NOSSO server.js de um processo anterior (a troca de versão o deixava órfão)? Encerra e espera a
 * porta soltar. Devolve true se liberou; false se não era nosso ou não saiu (aí vale o erro de porta em uso).
 */
async function liberarOrfao(port: number, serverJs: string): Promise<boolean> {
  const l = spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"], { encoding: "utf8", timeout: 5000 });
  const nossos = pidsDoLsof(l.stdout ?? "", process.pid).filter((pid) => {
    const ps = spawnSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8", timeout: 5000 });
    return ehNossoOrfao(ps.stdout ?? "", serverJs);
  });
  if (nossos.length === 0) return false;
  for (const pid of nossos) { try { process.kill(pid, "SIGTERM"); } catch { /* já saiu */ } }
  log(`backend local órfão de uma abertura anterior (pid ${nossos.join(", ")}) segurava a porta ${port}: encerrado`);
  for (let i = 0; i < 25; i++) { if (!(await portOpen(port))) return true; await new Promise((r) => setTimeout(r, 200)); }
  for (const pid of nossos) { try { process.kill(pid, "SIGKILL"); } catch { /* já saiu */ } }
  await new Promise((r) => setTimeout(r, 300));
  return !(await portOpen(port));
}

export const localBackendAlive = (): boolean => state !== undefined && state.child.exitCode === null;

/** Garante o backend local no ar e devolve porta + chave. Reinicia se o processo morreu. */
export function ensureLocalBackend(onStatus?: (detail: string) => void): Promise<{ localPort: number; apiKey: string }> {
  if (starting !== undefined) return starting;
  // A vaga só é solta depois que a promessa assenta (como em pendente-core.ts): com um `finally` aqui dentro, a falha
  // sem nenhum await antes (falta o Node) rodava o finally antes da atribuição, e o erro ficava preso em `starting`
  // até fechar o app, mesmo depois de a pessoa instalar o que faltava.
  const p = (async () => {
    if (localBackendAlive() && (await portOpen(localPort()))) return { localPort: localPort(), apiKey: state!.apiKey };
    const node = findNode();
    if (node === null) throw new PrerequisitoLocalError("Node.js não encontrado neste Mac (procurei em Homebrew, /usr/local, ~/.local e nvm). \"Instalar o que falta\", aqui ou no seletor de máquinas, baixa o Node para a sua pasta.");
    const d = dir();
    // Sem o Claude Code logado, o backend só sobe com o modo grátis (Ollama, tutorial 16) no providers.json: aí o chat
    // usa o ollama-local, e o agente (Claude) só falha se alguém pedir por ele.
    const achado = findClaude();
    const gratis = temOllamaNoProviders(lerProvidersLocal(d));
    if (achado === null && !gratis) throw new PrerequisitoLocalError("Claude Code não encontrado neste Mac (~/.local/bin/claude). \"Instalar o que falta\", aqui ou no seletor de máquinas, instala o Claude Code; depois é fazer o login. Sem assinatura de IA, faça o tutorial 16 (modo grátis).");
    if (achado !== null && !claudeLoggedIn() && !gratis) throw new PrerequisitoLocalError("O Claude Code deste Mac não está logado: rode `claude` no Terminal e use /login, ou faça o tutorial 16 (modo grátis).");
    const claude = achado ?? path.join(HOME, ".local", "bin", "claude");
    fs.mkdirSync(path.join(d, "data"), { recursive: true });
    const bundle = backendBundleDir();
    // Tudo que o server.js exige ao lado (a lista única de backend-bundle-core.ts): sem um deles o require falha na
    // subida. providers.json é configuração: só na primeira vez.
    for (const f of BACKEND_RUNTIME_FILES) if (f !== "providers.json") fs.copyFileSync(path.join(bundle, f), path.join(d, f));
    if (!fs.existsSync(path.join(d, "providers.json"))) fs.copyFileSync(path.join(bundle, "providers.json"), path.join(d, "providers.json"));
    limparGrokHerdado(d);
    const apiKey = readOrCreateEnv(d, claude);
    if (state !== undefined) { try { state.child.kill("SIGTERM"); } catch { /* já morto */ } state = undefined; }
    if (await portOpen(localPort()) && !(await liberarOrfao(localPort(), path.join(d, "server.js")))) throw new Error(`A porta ${localPort()} já está em uso neste Mac por outro programa.`);
    onStatus?.("subindo o backend neste Mac…");
    const logFd = fs.openSync(path.join(app.getPath("userData"), "backend-local.log"), "a");
    const extraPath = [path.dirname(node), path.dirname(claude), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"].join(":");
    const child = spawn(node, [path.join(d, "server.js")], {
      cwd: d, stdio: ["ignore", logFd, logFd],
      env: { ...process.env, HOME, PATH: `${extraPath}:${process.env["PATH"] ?? ""}`, OPENAI_COMPAT_SESSIONS_PATH: path.join(d, "data", "openai-compat-sessions.json") },
    });
    fs.closeSync(logFd);
    const mine: LocalState = { child, apiKey, startedAt: Date.now() };
    state = mine;
    child.on("exit", (code, signal) => {
      log(`backend local pid ${child.pid ?? "?"} saiu após ${Date.now() - mine.startedAt} ms: code=${code} signal=${signal}`);
      if (state === mine) { state = undefined; onExit?.(`backend local saiu (${code ?? signal ?? "?"})`); }
    });
    const deadline = Date.now() + 12_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`O backend local morreu ao iniciar (código ${child.exitCode}). Veja backend-local.log em ${app.getPath("userData")}.`);
      if (await portOpen(localPort())) { log(`backend local pid ${child.pid ?? "?"} pronto em ${Date.now() - mine.startedAt} ms (node=${node} claude=${claude})`); return { localPort: localPort(), apiKey }; }
      await new Promise((r) => setTimeout(r, 200));
    }
    try { child.kill("SIGKILL"); } catch { /* ok */ }
    throw new Error("O backend local não abriu a porta em 12 s.");
  })();
  starting = p;
  const soltar = (): void => { if (starting === p) starting = undefined; };
  p.then(soltar, soltar);
  return p;
}

export function stopLocalBackend(): void {
  const prev = state;
  state = undefined;
  if (prev === undefined) return;
  try { prev.child.kill("SIGTERM"); } catch { /* já morto */ }
  setTimeout(() => { try { prev.child.kill("SIGKILL"); } catch { /* ok */ } }, 3000).unref();
  log("backend local encerrado");
}

export async function checkLocalBackend(): Promise<boolean> {
  return localBackendAlive() && portOpen(localPort());
}
