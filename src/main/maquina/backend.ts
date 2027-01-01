import { LOCAL_HOST } from "./localBackend";
import { contaView } from "../conta/conta";
import os from "node:os";
import { createHash, randomUUID } from "node:crypto";
import { appTitle } from "../app/variant";
import { app } from "electron";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { lerCotaJson } from "../agente/espaco-core";
import type { AlertPrefs, AccountStatus, ClaudeSessionRef, BackendModel, ContaClaude, ConferenciaDoRodizio, ContasClaudeView, EntregaDeConta, LicenseView, LimiaresClaude, RetiradaDoRodizio, ToolEvent } from "../../shared/ipc";
import { conferenciaDaResposta, entregaDaResposta, retiradaDaResposta } from "./contas-entrega-core";
import type { MainEventChannel, MainEvents } from "../../shared/ipc";
import { oQueMexeu } from "../conversa/arquivos";
import { persistConversations, saveTranscript, setConversationModel, type BackendMessage, type Conversation } from "../conversa/conversation";
import { lerProvedores, recuoDoTurno, tempoLimiteMs } from "../../shared/modelos";
import { CABECALHO_MODELO_CLAUDE, lerModelosClaude } from "../../shared/modelo-claude";
import { CABECALHO_DESFAZER } from "../../shared/desfazer";
import { CABECALHO_DESENHOS } from "../../shared/desenhos";
import { CABECALHO_PERGUNTAS, lerPerguntaDoStream, type PerguntaDoStream } from "../../shared/perguntas";
import { CABECALHO_ESFORCO_CLAUDE, lerEsforcos } from "../../shared/esforco-claude";
import { alreadySeenPrefix, buildSummaryRequest, caminhosDosAnexos, estimateTokens, planContext, toWire, validateSummary, type OutgoingMessage } from "../conversa/context";
import type { AnexoGuardado } from "../conversa/anexos-core";
import { applyOps, buildMemoryRequest, getMemory, memorySystemMessage, NOTAS_MAX, parseOps, PERFIL_MAX, setMemory } from "../conversa/memory";
import { getBackendModel, getBackendPort, getClaudeModel, getContextBudget, getMemoryEveryTurns } from "../app/settings";
import { esforcoParaOTurno } from "../conversa/esforco-adicional";
import { notaDoTemaPara, ouvirTema } from "../tema/tema-adicional";
import { perguntasParaOTurno, perguntasPendentes } from "../conversa/perguntas";
import { ensureTunnel, execNaMaquina, markDegraded, TunnelFatalError } from "./tunnel";
import { COMANDO_LOG_BACKEND, SEM_CONEXAO_PARA_O_LOG, classificarPreflight, conexaoConferida, detalheTentativa, deveDiagnosticar, dicaDoLog, erroFinal, logFoiLido, textoPreflight, type FalhaPreflight } from "./preflight-core";
import { evento } from "../app/depuracao";
import { netState, noteNetworkError } from "../app/net";
import { browserAgentPort } from "../navegador/browser";
import { lerErroDoTurno, planoDeRetomada, type ErroDoTurno } from "../../shared/retomada";
import { lerMcps, lerMcpsAgora, type McpDoTurno, type McpsAgora } from "../../shared/mcps";
import { somarUso, usoDoChunk, type UsoDoTurno } from "../../shared/uso-conversa";
import { gmailAgentePort } from "../google/gmail-api";
import { looksLikeOffline, offlineMessage } from "../app/net-core";
import { broadcast, sendToHost } from "../app/windows";

/** Entrega eventos à janela da máquina, resolvida a cada envio: a janela pode fechar no meio do turno. */
class Sender {
  constructor(private readonly host: string) {}
  send<K extends MainEventChannel>(channel: K, payload: MainEvents[K]): void {
    sendToHost(this.host, channel, payload);
  }
}

/** Como a nota de troca descreve cada perfil do Claude; um provedor de fora vai pelo nome (quem ele é, o backend diz a ele). */
const PERFIL_LABEL: Readonly<Record<string, string>> = {
  claudecode: "claudecode (Claude Code, chat)", agente: "agente (Claude Code com ferramentas, bypass)",
  "rene-dm": "rene-dm (agente René, Claude Code)", rene: "rene (agente René, Claude Code)",
};
const modelLabel = (model: BackendModel): string => PERFIL_LABEL[model] ?? model;
/** Nota invisível na tela, enviada junto da próxima mensagem depois de trocar o modelo. */
const switchNote = (from: BackendModel, to: BackendModel): string =>
  `[Nota do app meu-bot, não é fala do usuário: o usuário acabou de trocar o modelo desta conversa de ${modelLabel(from)} para ${modelLabel(to)}. As respostas anteriores foram do modelo anterior, não suas. Daqui em diante quem responde é ${to}; não atribua a si o que foi dito antes, e se perguntarem qual modelo é você, responda ${to}.]`;

const timeoutFor = tempoLimiteMs;

interface ChatCompletion {
  choices?: { message?: { content?: string }; finish_reason?: string }[];
  error?: { message?: string; type?: string; code?: string };
}

const CONNECT_PHASE_MS = 3000;

/** Log simples em userData/meu-bot.log para diagnosticar falhas de rede. */
export function log(line: string): void {
  try {
    fs.appendFileSync(path.join(app.getPath("userData"), "meu-bot.log"), `${new Date().toISOString()} ${line}\n`);
  } catch {
    /* log é cortesia */
  }
}

const errCode = (err: unknown): string =>
  (err as { code?: string })?.code ?? (err as { cause?: { code?: string } })?.cause?.code ?? "";

/** Explica o erro de rede com a causa por trás e o código, para diagnóstico. */
function describeFetchError(err: unknown, model: BackendModel): string {
  const code = errCode(err);
  if (looksLikeOffline({ code, text: err instanceof Error ? err.message : null })) return offlineMessage("chat");
  if (code === "ETIMEDOUT_LOCAL" || (err instanceof Error && err.name === "AbortError")) return `O backend não respondeu em ${timeoutFor(model) / 1000}s.`;
  if (code === "ECONNREFUSED") return "A conexão na porta local foi recusada (ECONNREFUSED): o túnel SSH caiu. Vou reabrir na próxima mensagem.";
  if (code === "ECONNRESET" || code === "UND_ERR_SOCKET" || code === "EPIPE") {
    return `A conexão com o backend foi cortada no meio da resposta (${code}). Causa provável: o backend da máquina caiu ou reiniciou, a VM pausou, ou o túnel SSH fechou o canal. Tente de novo.`;
  }
  if (code === "ETIMEDOUT" || code === "EHOSTUNREACH") return "A VM não respondeu pela rede (Tailscale oscilando).";
  const msg = err instanceof Error ? err.message : String(err);
  return code ? `${msg} (${code})` : msg;
}

const isConnectionError = (err: unknown): boolean =>
  ["ECONNREFUSED", "ECONNRESET", "UND_ERR_SOCKET", "EPIPE", "ETIMEDOUT", "EHOSTUNREACH"].includes(errCode(err));

interface HttpReply {
  status: number;
  /** Corpo JSON completo (resposta não-stream ou erro). Vazio quando veio SSE. */
  body: string;
  /** O que o turno gastou, do chunk de usage (SSE ao vivo): tokens e, quando o Claude Code informa, cache e custo. */
  usage?: UsoDoTurno | undefined;
  /** Texto acumulado dos deltas quando veio SSE. */
  streamed: string;
  finishReason: string | null;
  headers: http.IncomingHttpHeaders;
  /** O turno acabou em erro com texto já entregue (chunk final `x_meu_bot.erro`): o código e, no limite, a hora da volta (epoch s). */
  erro?: ErroDoTurno | undefined;
}

interface PostOptions {
  overallMs: number;
  idleMs: number;
  signal?: AbortSignal | undefined;
  onDelta?: ((text: string) => void) | undefined;
  /** Aviso do backend no meio do stream (fallback de provedor). */
  /** `tipo` "conta" = outra conta do Claude assumiu a mesma conversa (não é degradação). */
  onNotice?: ((text: string, tipo?: string) => void) | undefined;
  /** Atividade do agente (ferramenta usada / resultado), chunk x_meu_bot.tool. */
  onTool?: ((tool: ToolEvent) => void) | undefined;
  /** Os MCPs de quem respondeu e o estado de cada um, chunk x_meu_bot.mcps (backend antigo não manda). Outra conta que
   *  continua a resposta manda a lista dela: vale a última. */
  onMcps?: ((mcps: McpDoTurno[]) => void) | undefined;
  /** O agente perguntou com opções para clicar, ou uma pergunta deixou de esperar (chunk x_meu_bot.pergunta). */
  onPergunta?: ((pergunta: NonNullable<PerguntaDoStream>) => void) | undefined;
  extraHeaders?: Record<string, string> | undefined;
}

/**
 * POST pelo túnel usando node:http. Pede SSE ao vivo; se o backend responder JSON (backend antigo,
 * 401, 503) cai no caminho normal. Sem o limite oculto de 300 s do fetch, e o erro traz o código.
 */
function httpPostStream(port: number, pathName: string, apiKey: string, body: string, opts: PostOptions): Promise<HttpReply> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: pathName, method: "POST",
        headers: {
          "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body), Authorization: `Bearer ${apiKey}`,
          Accept: "text/event-stream, application/json", "X-Stream-Mode": "live", ...(opts.extraHeaders ?? {}),
        } },
      (res) => {
        const isSse = (res.headers["content-type"] ?? "").includes("text/event-stream");
        const chunks: Buffer[] = [];
        let buffer = "";
        let streamed = "";
        let finishReason: string | null = null;
        let usage: UsoDoTurno | undefined;
        let streamError: Error | null = null;
        let erro: ErroDoTurno | undefined;
        let idle: NodeJS.Timeout | null = null;
        const bumpIdle = (): void => {
          if (idle !== null) clearTimeout(idle);
          idle = setTimeout(() => req.destroy(Object.assign(new Error("sem dados"), { code: "ETIMEDOUT_LOCAL" })), opts.idleMs);
        };
        const handleEvent = (block: string): void => {
          for (const line of block.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (data === "[DONE]") return;
            let chunk: { choices?: { delta?: { content?: string }; finish_reason?: string | null }[]; error?: { message?: string }; x_meu_bot?: { fallback?: { from: string; to: string; reason: string; tipo?: string }; tool?: ToolEvent; mcps?: unknown; pergunta?: unknown; erro?: unknown; uso?: unknown }; usage?: { prompt_tokens?: number; completion_tokens?: number } };
            try { chunk = JSON.parse(data) as typeof chunk; } catch { continue; }
            const fb = chunk.x_meu_bot?.fallback;
            if (fb !== undefined) {
              // Freio de conversas do backend: a box está sem folga de memória e este turno espera a vez (o motivo já é a frase inteira).
              if (fb.tipo === "espera") opts.onNotice?.(`${fb.from} está no ${fb.reason}`, "espera");
              else if (fb.tipo === "conta") opts.onNotice?.(`conta "${fb.from}" no limite de uso; a conversa continua na conta "${fb.to}"`, "conta");
              else opts.onNotice?.(`${fb.from} falhou (${fb.reason}); respondendo com ${fb.to}`);
            }
            const tool = chunk.x_meu_bot?.tool;
            if (tool !== undefined && (tool.kind === "use" || tool.kind === "result")) opts.onTool?.(tool);
            const mcps = lerMcps(chunk.x_meu_bot?.mcps);
            if (mcps !== undefined) opts.onMcps?.(mcps);
            const pergunta = lerPerguntaDoStream(chunk.x_meu_bot?.pergunta);
            if (pergunta !== null) opts.onPergunta?.(pergunta);
            erro = lerErroDoTurno(chunk.x_meu_bot?.erro) ?? erro;
            const choice = chunk.choices?.[0];
            if (typeof choice?.delta?.content === "string" && choice.delta.content !== "") {
              streamed += choice.delta.content;
              opts.onDelta?.(choice.delta.content);
            }
            if (choice?.finish_reason) finishReason = choice.finish_reason;
            if (chunk.usage !== undefined) usage = usoDoChunk(chunk.usage, chunk.x_meu_bot?.uso);
            if (chunk.error?.message) streamError = new Error(chunk.error.message);
          }
        };
        res.on("data", (c: Buffer) => {
          bumpIdle();
          if (!isSse) { chunks.push(c); return; }
          buffer += c.toString("utf8");
          let sep = buffer.indexOf("\n\n");
          while (sep !== -1) {
            handleEvent(buffer.slice(0, sep));
            buffer = buffer.slice(sep + 2);
            sep = buffer.indexOf("\n\n");
          }
        });
        res.on("end", () => {
          if (idle !== null) clearTimeout(idle);
          if (isSse && buffer.trim() !== "") handleEvent(buffer);
          if (streamError !== null && streamed === "") { reject(streamError); return; }
          resolve({ status: res.statusCode ?? 0, body: isSse ? "" : Buffer.concat(chunks).toString("utf8"), streamed, finishReason, headers: res.headers, usage, erro });
        });
        res.on("error", reject);
        bumpIdle();
      },
    );
    req.setTimeout(opts.overallMs, () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT_LOCAL" })));
    req.on("error", reject);
    if (opts.signal !== undefined) {
      if (opts.signal.aborted) { req.destroy(Object.assign(new Error("cancelado"), { code: "ABORTED" })); return; }
      opts.signal.addEventListener("abort", () => req.destroy(Object.assign(new Error("cancelado"), { code: "ABORTED" })), { once: true });
    }
    req.end(body);
  });
}

const IDLE_MS = 60_000;

async function postWithReconnect(host: string, localPort: number, apiKey: string, model: BackendModel, messages: OutgoingMessage[], out: Sender | null, signal?: AbortSignal, onDelta?: (text: string) => void, extraHeaders?: Record<string, string>, onNotice?: (text: string, tipo?: string) => void, onTool?: (tool: ToolEvent) => void, onMcps?: (mcps: McpDoTurno[]) => void, onPergunta?: (pergunta: NonNullable<PerguntaDoStream>) => void): Promise<HttpReply> {
  // Anexos: os caminhos também vão à parte, para o backend liberar a leitura das pastas deles (backend antigo ignora).
  const anexos = caminhosDosAnexos(messages);
  const body = JSON.stringify({ model, messages: toWire(messages), stream: true, ...(anexos.length === 0 ? {} : { x_meu_bot_anexos: anexos }) });
  const opts: PostOptions = { overallMs: timeoutFor(model), idleMs: IDLE_MS, signal, onDelta, onNotice, onTool, onMcps, onPergunta, extraHeaders };
  const started = Date.now();
  try {
    return await httpPostStream(localPort, "/v1/chat/completions", apiKey, body, opts);
  } catch (err) {
    log(`POST falhou após ${Date.now() - started} ms: ${errCode(err)} ${err instanceof Error ? err.message : String(err)}`);
    const early = Date.now() - started < CONNECT_PHASE_MS;
    if (!isConnectionError(err) || !early) throw err;
    out?.send("backend:status", { host, state: "connecting", detail: "túnel caiu; reabrindo…" });
    markDegraded(host, errCode(err));
    // A mensagem ainda não chegou ao backend (fase de conexão): reabrir e mandar de novo é seguro.
    const fresh = await readyTunnel(host, out, signal);
    out?.send("backend:status", { host, state: "ready", detail: `túnel reaberto · ${model}` });
    return httpPostStream(fresh.localPort, "/v1/chat/completions", fresh.apiKey, body, opts);
  }
}

const PREFLIGHT_MS = 8000;

/**
 * GET /v1/models pelo túnel: barato e detecta um túnel meio morto depois de uma pausa da VM. null = respondeu; senão a
 * falha classificada (preflight-core.ts), para o log e a pessoa saberem se foi o backend, o túnel ou um timeout.
 */
function preflight(localPort: number, apiKey: string): Promise<FalhaPreflight | null> {
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: localPort, path: "/v1/models", method: "GET", headers: { Authorization: `Bearer ${apiKey}` } }, (res) => {
      res.resume();
      const status = res.statusCode ?? 0;
      resolve(status < 500 ? null : classificarPreflight(null, status));
    });
    req.setTimeout(PREFLIGHT_MS, () => { req.destroy(); resolve(classificarPreflight({ code: "ETIMEDOUT_LOCAL" }, null)); });
    req.on("error", (e) => resolve(classificarPreflight(e as { code?: string; message?: string; name?: string }, null)));
    req.end();
  });
}

/** Quando foi o último diagnóstico por máquina (um por episódio; preflight ok zera). */
const diagnosticoEm = new Map<string, number>();

/**
 * O backend não respondeu na porta com o túnel de pé: lê na máquina o estado do serviço e as últimas linhas do log
 * (journalctl ou backend.log; no Mac, backend-local.log), grava tudo no meu-bot.log, manda o resumo à faixa de depuração
 * e devolve a dica ("MODULE_NOT_FOUND ./gmail") para a mensagem de erro. Nunca lança. Se o comando não chegou à
 * máquina (o exec falhou ou voltou vazio), o resumo diz isso e ninguém acusa o backend: o que caiu foi a conexão.
 */
async function diagnosticarBackend(host: string, porta: number): Promise<string | null> {
  const t0 = Date.now();
  let linhas: string[];
  let semConexao: string | null = null;
  try {
    if (host === LOCAL_HOST) {
      const p = path.join(app.getPath("userData"), "backend-local.log");
      linhas = fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").slice(-40) : ["(sem backend-local.log)"];
    } else {
      const r = await execNaMaquina(host, COMANDO_LOG_BACKEND, 10_000);
      linhas = `${r.stdout}\n${r.stderr}`.split("\n");
      if (!logFoiLido(r.code, r.stdout.split("\n").filter((l) => l.trim() !== ""))) semConexao = `exec ${String(r.code ?? "timeout")}`;
    }
  } catch (e) {
    linhas = []; semConexao = e instanceof Error ? e.message : String(e);
  }
  if (semConexao !== null) {
    // Nada foi lido: a marca do episódio sai, para a leitura seguinte (com a conexão refeita) não esperar os 2 min.
    diagnosticoEm.delete(host);
    log(`[${host}] ${SEM_CONEXAO_PARA_O_LOG} (porta ${porta}; ${semConexao.slice(0, 160)})`);
    evento({ origem: "main", dono: null, rota: `backend/log ${host}`, ok: false, ms: Date.now() - t0, resumo: SEM_CONEXAO_PARA_O_LOG, detalhe: { porta, motivo: semConexao.slice(0, 300) } });
    return null;
  }
  linhas = linhas.map((l) => l.trimEnd()).filter((l) => l !== "");
  const dica = dicaDoLog(linhas);
  log(`[${host}] log do backend (porta ${porta}, ${linhas.length} linhas): ${dica ?? "sem erro reconhecido"}`);
  for (const l of linhas.slice(-40)) log(`[${host}]   ${l}`);
  evento({ origem: "main", dono: null, rota: `backend/log ${host}`, ok: false, ms: Date.now() - t0, resumo: dica ?? "backend parado: sem erro reconhecido nas últimas linhas do log", detalhe: { porta, linhas: linhas.slice(-15) } });
  return dica;
}

/** Num turno interativo, por quanto tempo insistir em reabrir o túnel antes de devolver erro. */
const RECONNECT_WINDOW_MS = 75_000;
/** Espera entre tentativas (o último valor repete). Um blip do Tailscale costuma durar 10–40 s. */
const RECONNECT_DELAYS_MS = [3_000, 5_000, 8_000, 12_000, 15_000];

const sleepAbortable = (ms: number, signal?: AbortSignal): Promise<void> => new Promise((resolve, reject) => {
  if (signal?.aborted) { reject(Object.assign(new Error("cancelado"), { code: "ABORTED" })); return; }
  const t = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
  function onAbort(): void { clearTimeout(t); reject(Object.assign(new Error("cancelado"), { code: "ABORTED" })); }
  signal?.addEventListener("abort", onAbort, { once: true });
});

/**
 * Garante um túnel que responde. Num turno interativo (há janela ouvindo) insiste por até
 * RECONNECT_WINDOW_MS com recuo progressivo — um blip do Tailscale derrubava a pergunta e pedia para a
 * pessoa tentar "em um minuto", quando a conexão seguinte entrava sozinha em segundos. Tarefas de fundo
 * (resumo, memória) ficam com uma reabertura só, como antes. Parar cancela a espera.
 */
async function readyTunnel(host: string, out: Sender | null, signal?: AbortSignal): Promise<{ localPort: number; apiKey: string }> {
  const status = (detail: string): void => out?.send("backend:status", { host, state: "connecting", detail });
  const interactive = out !== null;
  const deadline = Date.now() + RECONNECT_WINDOW_MS;
  const porta = getBackendPort(host); const local = host === LOCAL_HOST;
  let attempt = 0; let lastErr: unknown = null;
  // Duas causas com cara diferente: o SSH não entrou (sshErr) ou entrou e o backend não respondeu na porta (falha).
  let sshErr: string | null = null; let falha: FalhaPreflight | null = null; let dica: Promise<string | null> | null = null;
  for (;;) {
    if (signal?.aborted) throw Object.assign(new Error("cancelado"), { code: "ABORTED" });
    sshErr = null; falha = null; lastErr = null;
    try {
      const tunnel = await ensureTunnel(host, porta, status);
      falha = await preflight(tunnel.localPort, tunnel.apiKey);
      if (falha === null) { diagnosticoEm.delete(host); if (!announced.has(host)) setTimeout(() => announceMachine(host), 0); return tunnel; }
    } catch (err) {
      if (err instanceof TunnelFatalError) throw err;
      lastErr = err; sshErr = err instanceof Error ? err.message : String(err);
    }
    attempt += 1;
    const texto = falha !== null ? textoPreflight(falha, porta, local, conexaoConferida(attempt, local)) : sshErr ?? "preflight";
    markDegraded(host, texto);
    // Sem internet não adianta insistir 75 s culpando a VM: a faixa OFFLINE explica, e a volta da rede reabre.
    if (lastErr !== null && (await noteNetworkError(lastErr))) throw Object.assign(new Error(offlineMessage("tunnel")), { code: "OFFLINE" });
    if (netState().online === false) throw Object.assign(new Error(offlineMessage("tunnel")), { code: "OFFLINE" });
    // Backend parado com o túnel de pé: busca o erro real do serviço uma vez por episódio, sem segurar o laço. Só
    // depois de a conexão ter sido conferida (preflight-core › deveDiagnosticar): um túnel morto também fica mudo.
    if (dica === null && deveDiagnosticar({ falha, tentativa: attempt, local, ultimoEm: diagnosticoEm.get(host) ?? null, agora: Date.now() })) { diagnosticoEm.set(host, Date.now()); dica = diagnosticarBackend(host, porta); }
    const left = deadline - Date.now();
    if (!interactive ? attempt >= 2 : left <= 0) break;
    const wait = Math.min(RECONNECT_DELAYS_MS[Math.min(attempt - 1, RECONNECT_DELAYS_MS.length - 1)]!, Math.max(left, 1_000));
    status(detalheTentativa(falha, sshErr, porta, Math.round(wait / 1000), attempt, local));
    log(`[${host}] ${falha !== null ? "preflight falhou" : "túnel sem resposta"} (${attempt}ª vez): ${texto}; nova tentativa em ${wait} ms`);
    await sleepAbortable(wait, signal);
  }
  const d = dica !== null ? await Promise.race([dica, new Promise<null>((r) => setTimeout(() => r(null), 3_000))]) : null;
  throw Object.assign(new Error(erroFinal({ falha, sshErr, porta, segundos: Math.round(RECONNECT_WINDOW_MS / 1000), interativo: interactive, dica: d, local })), { code: falha !== null ? "BACKEND_PARADO" : "TUNEL" });
}

/** Uma chamada completa ao backend (túnel pronto + POST + parse). Reutilizada pelo chat e pelas tarefas de fundo. */
export async function chatCompletion(host: string, model: BackendModel, messages: OutgoingMessage[], out: Sender | null, signal?: AbortSignal, onDelta?: (text: string) => void, extraHeaders?: Record<string, string>, onNotice?: (text: string, tipo?: string) => void, onTool?: (tool: ToolEvent) => void, onMcps?: (mcps: McpDoTurno[]) => void, onPergunta?: (pergunta: NonNullable<PerguntaDoStream>) => void): Promise<{ text: string; finishReason: string; streamed: boolean; resumed: boolean; provider: string; usage?: UsoDoTurno | undefined; erro?: ErroDoTurno | undefined }> {
  const tunnel = await readyTunnel(host, out, signal);
  out?.send("backend:status", { host, state: "ready", detail: `túnel ativo · ${model}` });
  const t0 = Date.now();
  const res = await postWithReconnect(host, tunnel.localPort, tunnel.apiKey, model, messages, out, signal, onDelta, extraHeaders, onNotice, onTool, onMcps, onPergunta);
  const streamed = res.body === "";
  const resumed = String(res.headers["x-session-resumed"] ?? "") === "true";
  // Quem respondeu de fato (X-Provider do backend): a prova é o cabeçalho, não o que o modelo diz de si.
  const providerHdr = res.headers["x-provider"];
  const provider = typeof providerHdr === "string" && providerHdr !== "" ? providerHdr : model;
  log(`POST ${model} ${res.status} em ${Date.now() - t0} ms (${messages.length} msgs, ${streamed ? `sse ${res.streamed.length} chars` : `${res.body.length} bytes`}${resumed ? ", sessão retomada" : ""})`);
  if (streamed) return { text: res.streamed, finishReason: res.finishReason ?? "stop", streamed: true, resumed, provider, usage: res.usage, erro: res.erro };
  let data: ChatCompletion = {};
  try { data = JSON.parse(res.body) as ChatCompletion; } catch { data = {}; }
  if (res.status < 200 || res.status >= 300) {
    const msg = data.error?.message ?? `HTTP ${res.status}`;
    // O `code` do backend (model_limit, conta_limite, auth…) segue junto: a tela explica o motivo em vez do texto cru.
    const comCodigo = (e: Error): Error => Object.assign(e, { backendCode: typeof data.error?.code === "string" ? data.error.code : undefined });
    if (res.status === 401) throw comCodigo(new Error(`Backend recusou a chave: ${msg}`));
    if (res.status === 503) throw comCodigo(new Error(`Backend indisponível: ${msg}`));
    throw comCodigo(new Error(`Backend respondeu ${res.status}: ${msg}`));
  }
  return { text: data.choices?.[0]?.message?.content ?? "", finishReason: data.choices?.[0]?.finish_reason ?? "stop", streamed: false, resumed, provider };
}

/** GET /v1/meu-bot/status pelo túnel: conta e limites do Claude na máquina. null se o backend não tem o endpoint. */
/**
 * A pessoa excluiu a conversa: pede ao backend da máquina para apagar a transcrição do Claude Code dela (os
 * dois perfis) e esquecer a sessão. `sessoes`: os ids que o app guardou, porque o backend só lembra os das últimas horas; um
 * backend que não os conhece (sem `pedidas` na resposta) também é null. Backend antigo (sem a rota) ou sem túnel: null, e nada mais acontece.
 */
export async function deleteBackendSession(host: string, conversationId: string, sessoes: readonly string[] = []): Promise<number | null> {
  let tunnel: { localPort: number; apiKey: string };
  try { tunnel = await readyTunnel(host, null); } catch { return null; }
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: tunnel.localPort, path: `/v1/meu-bot/session?conv=${encodeURIComponent(conversationId)}${sessoes.length === 0 ? "" : `&sessoes=${sessoes.join(",")}`}`, method: "DELETE", headers: { Authorization: `Bearer ${tunnel.apiKey}` }, timeout: 8000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        if (res.statusCode !== 200) { resolve(null); return; }
        try { const j = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { removed?: unknown; pedidas?: unknown }; if (sessoes.length > 0 && typeof j.pedidas !== "number") { resolve(null); return; } resolve(typeof j.removed === "number" ? j.removed : 0); } catch { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.end();
  });
}

/** Pedido JSON ao backend desta máquina pelo túnel; null se não há túnel, a rota não existe ou falhou. */
export async function backendJson<T>(host: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", pathname: string, body?: unknown, prazo = 8000, cabecalhos: Readonly<Record<string, string>> = {}): Promise<T | null> {
  let tunnel: { localPort: number; apiKey: string };
  try { tunnel = await readyTunnel(host, null); } catch { return null; }
  const payload = body === undefined ? null : Buffer.from(JSON.stringify(body), "utf8");
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: tunnel.localPort, path: pathname, method, headers: { ...cabecalhos, Authorization: `Bearer ${tunnel.apiKey}`, ...(payload === null ? {} : { "Content-Type": "application/json", "Content-Length": String(payload.length) }) }, timeout: prazo }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        if (res.statusCode !== 200) { resolve(null); return; }
        try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")) as T); } catch { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
    if (payload !== null) req.write(payload);
    req.end();
  });
}

/** Identidade deste Mac para o backend (12 hex de sha256(nome\nusuário)); igual ao id enviado no hello. */
export function deviceId(): string {
  const name = os.hostname().replace(/\.local$/, "");
  const user = os.userInfo().username;
  return createHash("sha256").update(`${name}\n${user}`).digest("hex").slice(0, 12);
}

/**
 * As pontes que o app entrega ao agente desta máquina (o Navegador e o e-mail), pela porta de cada uma no túnel. O turno
 * e a lista dos MCPs mandam os mesmos cabeçalhos: o que um tem, a outra mostra.
 */
function cabecalhosDasPontes(host: string): Record<string, string> {
  const navegador = browserAgentPort(host), gmail = gmailAgentePort(host);
  return { ...(navegador === null ? {} : { "X-Meu-Bot-Browser-Port": String(navegador) }), ...(gmail === null ? {} : { "X-Meu-Bot-Gmail-Port": String(gmail) }) };
}
/** Os MCPs do agente agora: o backend pergunta à CLI, sem mensagem ao modelo. O prazo é maior que o dele (15 s) mais a vez na fila. */
export const fetchMcps = async (host: string, perfil: BackendModel): Promise<McpsAgora> =>
  lerMcpsAgora(await backendJson<unknown>(host, "GET", `/v1/meu-bot/mcps?perfil=${encodeURIComponent(perfil)}`, undefined, 25_000, cabecalhosDasPontes(host)));

/** Licença e devices desta conta (plano, status, membro desde, máquinas); null = backend antigo/fora do ar. */
export const fetchLicense = (host: string): Promise<LicenseView | null> => backendJson<LicenseView>(host, "GET", "/v1/meu-bot/license");

// Contas do Claude na máquina (rotas /v1/meu-bot/contas-claude do backend). null = backend antigo ou fora do ar.
const CONTA_ID_RE = /^(padrao|c-[a-f0-9]{8})$/;
const contaPath = (id: string, acao = ""): string => { if (!CONTA_ID_RE.test(id)) throw new Error("conta inválida"); return `/v1/meu-bot/contas-claude/${id}${acao}`; };
export const fetchContasClaude = (host: string): Promise<ContasClaudeView | null> => backendJson<ContasClaudeView>(host, "GET", "/v1/meu-bot/contas-claude");
export const criarContaClaude = (host: string, rotulo: string, doPlano: boolean): Promise<(ContasClaudeView & { conta: ContaClaude }) | null> => backendJson(host, "POST", "/v1/meu-bot/contas-claude", { rotulo, ...(doPlano ? { doPlano } : {}) });
/** As contas a mais do plano que ficam pausadas; as outras do plano voltam ao rodízio. */
export const pausarContasClaude = (host: string, ids: readonly string[]): Promise<ContasClaudeView | null> => backendJson(host, "PUT", "/v1/meu-bot/contas-claude/pausadas", { ids });
export const atualizarContaClaude = (host: string, id: string, patch: { rotulo?: string; ativa?: boolean }): Promise<ContasClaudeView | null> => backendJson(host, "PATCH", contaPath(id), patch);
export const removerContaClaude = (host: string, id: string): Promise<ContasClaudeView | null> => backendJson(host, "DELETE", contaPath(id));
export const usarAgoraContaClaude = (host: string, id: string): Promise<ContasClaudeView | null> => backendJson(host, "POST", contaPath(id, "/usar-agora"), {});
export const conferirContaClaude = (host: string, id: string): Promise<ContasClaudeView | null> => backendJson(host, "POST", contaPath(id, "/conferir"), {});
export const limiaresContasClaude = (host: string, limiares: Partial<LimiaresClaude>): Promise<ContasClaudeView | null> => backendJson(host, "PUT", "/v1/meu-bot/contas-claude/limiares", limiares);
/**
 * Claude Code Compartilhado: entrega ao rodízio de todos a conta isolada `id` (POST …/compartilhar). A recusa da máquina
 * chega com o código e o motivo (o `backendJson` de sempre só diria "não respondeu"); sem túnel ou sem a rota, o
 * código é `sem-resposta`. A lista de contas é relida no fim, aceita ou não.
 */
export async function compartilharContaClaude(host: string, id: string, descartar: boolean): Promise<EntregaDeConta> {
  // A máquina fala com a Anthropic antes de responder (o perfil e a renovação do login): o prazo é maior que o de uma leitura.
  const r = await backendComStatus(host, "POST", contaPath(id, "/compartilhar"), { descartar }, 60_000);
  return entregaDaResposta(r, r !== null && r.status === 200 ? null : await fetchContasClaude(host));
}
/**
 * Super admin: tira do rodízio do Claude Code Global a conta de número `n` (DELETE …/rodizio/<n>). Quem decide se ele
 * pode é a máquina; a recusa dela chega com o código e o motivo. A lista de contas é relida depois de uma recusa.
 */
export async function tirarDoRodizioClaude(host: string, n: number): Promise<RetiradaDoRodizio> {
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new Error("conta inválida");
  const r = await backendComStatus(host, "DELETE", `/v1/meu-bot/contas-claude/rodizio/${n}`, undefined, 30_000);
  return retiradaDaResposta(n, r, r !== null && r.status === 200 ? null : await fetchContasClaude(host));
}
/**
 * Super admin: manda reler agora o uso de todas as contas (POST …/rodizio/conferir): as do rodízio do Claude Code
 * Global, que a máquina pergunta à Anthropic uma a uma, e as desta máquina com login. Quem decide se ele pode é a
 * máquina; a recusa dela chega com o código e o motivo. A lista de contas é relida depois de uma recusa.
 */
export async function conferirRodizioClaude(host: string): Promise<ConferenciaDoRodizio> {
  // A máquina fala com a Anthropic uma vez por conta antes de responder: o prazo é bem maior que o de uma leitura.
  const r = await backendComStatus(host, "POST", "/v1/meu-bot/contas-claude/rodizio/conferir", {}, 90_000);
  return conferenciaDaResposta(r, r !== null && r.status === 200 ? null : await fetchContasClaude(host));
}
/** Um pedido ao backend que devolve o status e o corpo como vieram (o `backendJson` só diria "não respondeu"); null sem túnel ou sem resposta. */
function backendComStatus(host: string, method: "POST" | "DELETE", pathname: string, body: unknown, timeoutMs: number): Promise<{ status: number; corpo: unknown } | null> {
  return readyTunnel(host, null).then((tunnel) => new Promise<{ status: number; corpo: unknown } | null>((resolve) => {
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body), "utf8");
    const req = http.request({ host: "127.0.0.1", port: tunnel.localPort, path: pathname, method, headers: { Authorization: `Bearer ${tunnel.apiKey}`, ...(payload === null ? {} : { "Content-Type": "application/json", "Content-Length": String(payload.length) }) }, timeout: timeoutMs }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => { let corpo: unknown = null; try { corpo = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { corpo = null; } resolve({ status: res.statusCode ?? 0, corpo }); });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
    if (payload !== null) req.write(payload);
    req.end();
  }), () => null);
}

/** Avisos de segurança gravados na máquina (alertas.json): null = backend antigo/fora do ar. */
export const fetchAlertPrefs = (host: string): Promise<AlertPrefs | null> => backendJson<AlertPrefs>(host, "GET", "/v1/meu-bot/alerts");
export async function saveAlertPrefs(host: string, prefs: AlertPrefs): Promise<void> {
  const r = await backendJson<{ ok?: boolean }>(host, "PUT", "/v1/meu-bot/alerts", prefs);
  if (r === null) throw new Error("não consegui gravar na máquina (backend fora do ar ou sem a rota; reinstale o backend)");
}

/**
 * "Este Mac usou o meu-bot desta máquina": o app se apresenta ao backend uma vez por abertura e por máquina
 * (POST /v1/meu-bot/hello). Um Mac que o backend nunca viu vira aviso para a pessoa (WhatsApp dela, e e-mail se
 * ela quiser) e uma linha no registro que ela e o admin veem. Como o aviso de "login numa máquina nova" do Rambox.
 * Host "local" também se apresenta (desde 10 nov 2026): o backend local grava no mesmo ~/.local/share/meu-bot, e o
 * admin vê no "este Mac" qual app (produção ou staging) e qual versão abriram. Falha de túnel sobe no catch de
 * readyTunnel, antes desta função.
 */
const announced = new Set<string>();
/** A conta meu-bot com que este app está logado (vai no hello e entra no histórico de aberturas da máquina). */
const contaEmail = (): string | null => contaView().conta?.email ?? null;
/** Quem quer saber a versão mínima do app que o backend de uma máquina exige (vem na resposta do hello): o updater. */
let versaoMinimaListener: ((host: string, minima: unknown) => void) | null = null;
export const onVersaoMinima = (cb: (host: string, minima: unknown) => void): void => { versaoMinimaListener = cb; };
export function announceMachine(host: string): void {
  if (announced.has(host)) return;
  announced.add(host);
  void apresentar(host);
}
/**
 * Apresenta este Mac ao backend de novo e devolve o status que ele deu ("active" ou "pending"); null sem resposta.
 * É o "conferir agora" do aviso de device: depois de a conta ganhar vaga, o backend reavalia o Mac que esperava.
 */
export async function reapresentarMachine(host: string): Promise<"active" | "pending" | null> {
  announced.add(host);
  const r = await apresentar(host);
  return r?.status === "active" || r?.status === "pending" ? r.status : null;
}
function apresentar(host: string): Promise<{ fresh?: boolean; status?: string; appMinima?: unknown } | null> {
  const name = os.hostname().replace(/\.local$/, "");
  const user = os.userInfo().username;
  const id = deviceId();
  // `produto` diz qual app se apresentou (meu-bot, meu-bot-crm…): um Mac pode ter os dois; backend antigo ignora o campo.
  return backendJson<{ fresh?: boolean; status?: string; appMinima?: unknown }>(host, "POST", "/v1/meu-bot/hello", { id, name, user, platform: `macOS ${os.release()}`, app: app.getVersion(), produto: appTitle(), ...(contaEmail() !== null ? { conta: contaEmail() } : {}) })
    .then((r) => {
      if (r?.fresh === true) log(`[${host}] este Mac (${name}) é novo para o backend (status=${r.status ?? "?"}): a pessoa foi avisada`);
      // Backend novo diz a versão mínima do app que ele atende; backend antigo não traz o campo (undefined = sem exigência).
      if (r !== null) versaoMinimaListener?.(host, r.appMinima);
      return r;
    });
}

/**
 * Sessão do Claude Code por trás de uma conversa (GET /v1/meu-bot/session?conv=): o .jsonl na máquina, para
 * "Copiar ID". null = sem túnel, backend antigo (sem a rota) ou conversa ainda sem turno.
 */
export async function fetchBackendSession(host: string, conversationId: string): Promise<ClaudeSessionRef | null> {
  let tunnel: { localPort: number; apiKey: string };
  try { tunnel = await readyTunnel(host, null); } catch { return null; }
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: tunnel.localPort, path: `/v1/meu-bot/session?conv=${encodeURIComponent(conversationId)}`, method: "GET", headers: { Authorization: `Bearer ${tunnel.apiKey}` }, timeout: 8000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        if (res.statusCode !== 200) { resolve(null); return; }
        try {
          const j = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { sessions?: unknown };
          const list = Array.isArray(j.sessions) ? j.sessions as Array<{ profile?: unknown; sessionId?: unknown; file?: unknown }> : [];
          const s = list.find((x) => typeof x.sessionId === "string" && typeof x.file === "string" && typeof x.profile === "string");
          resolve(s === undefined ? null : { sessionId: s.sessionId as string, file: s.file as string, profile: s.profile as string });
        } catch { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.end();
  });
}

export async function fetchAccountStatus(host: string): Promise<AccountStatus | null> {
  let tunnel: { localPort: number; apiKey: string };
  try { tunnel = await readyTunnel(host, null); } catch { return null; }
  return new Promise((resolve) => {
    // A escolha do botão de modelo vai junto: o nome e o "em uso" que voltam são os do turno que esta janela faria agora.
    const escolha = getClaudeModel(host);
    const req = http.request({ host: "127.0.0.1", port: tunnel.localPort, path: "/v1/meu-bot/status", method: "GET", headers: { Authorization: `Bearer ${tunnel.apiKey}`, ...(escolha === null ? {} : { [CABECALHO_MODELO_CLAUDE]: escolha }) }, timeout: 8000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        if (res.statusCode !== 200) { resolve(null); return; }
        try {
          const j = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { claude?: Partial<AccountStatus>; providers?: unknown; model?: unknown; modelos?: unknown; esforcos?: unknown; lateral?: unknown; contas?: { atual?: unknown; rotulo?: unknown; total?: unknown; esgotadas?: unknown; proximaEm?: unknown } | null; cota?: unknown };
          const c = j.claude ?? {};
          const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
          const str = (v: unknown): string | null => (typeof v === "string" && v.length <= 80 ? v : null);
          const ct = j.contas;
          resolve({
            // No global a conta é do admin: o e-mail não chega à tela, nem o que um backend de antes ainda manda.
            email: typeof c.email === "string" && c.assento !== "global" ? c.email : null, assento: typeof c.assento === "string" ? c.assento : null,
            contaDoGlobal: c.assento === "global" && typeof (c as { conta?: unknown }).conta === "string" && /^Conta \d{1,3}$/.test((c as { conta: string }).conta) ? (c as { conta: string }).conta : null,
            sessionPct: num(c.sessionPct), weeklyPct: num(c.weeklyPct), sessionResets: num(c.sessionResets), weeklyResets: num(c.weeklyResets), updated: num(c.updated),
            modelName: typeof j.model === "string" && j.model.length <= 40 ? j.model : null,
            modelos: lerModelosClaude(j.modelos),
            esforcos: lerEsforcos(j.esforcos),
            lateral: j.lateral === true,
            contas: ct && typeof ct === "object" ? { atual: str(ct.atual), rotulo: str(ct.rotulo), total: num(ct.total) ?? 1, esgotadas: num(ct.esgotadas) ?? 0, proximaEm: num(ct.proximaEm) } : null,
            providers: lerProvedores(j.providers),
            // Backend 1.9+: a cota de disco dela (null = sem cota); antes disso o campo não vem (a tela diz "backend antigo").
            ...("cota" in j ? { cota: lerCotaJson(j.cota) } : {}),
          });
        } catch { resolve(null); }
      });
      res.on("error", () => resolve(null));
    });
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.on("error", () => resolve(null));
    req.end();
  });
}

/** Fila serial de tarefas de fundo (resumo, memória): nunca duas ao mesmo tempo no túnel. */
let background: Promise<void> = Promise.resolve();
function enqueue(task: () => Promise<void>): void {
  background = background.then(task).catch((err) => log(`background: ${err instanceof Error ? err.message : String(err)}`));
}

function sendContext(out: Sender, conv: Conversation, sent: number, mode: "full" | "summary" | "truncated", tokens?: number): void {
  out.send("chat:context", {
    conversationId: conv.id, sent, total: conv.backendMessages.length, mode, summarizing: conv.summarizing,
    ...(tokens === undefined ? {} : { tokens, budget: getContextBudget() }),
    ...(conv.summary === undefined ? {} : { summaryUpdatedAt: conv.summary.updatedAt }),
  });
}

const today = (): string => new Date().toLocaleDateString("pt-BR");

/** Resume em background a faixa do meio; falha mantém o resumo anterior. */
function scheduleSummary(out: Sender, conv: Conversation, range: [number, number], lastMode: "full" | "summary" | "truncated"): void {
  if (conv.summarizing || range[1] <= range[0]) return;
  conv.summarizing = true;
  sendContext(out, conv, 0, lastMode);
  enqueue(async () => {
    try {
      const turns = conv.backendMessages.slice(range[0], range[1]);
      const req = buildSummaryRequest(conv.summary?.text, turns, today());
      const { text } = await chatCompletion(conv.host, "claudecode", req, null);
      const valid = validateSummary(text);
      if (valid === null) { log(`resumo inválido para ${conv.id}; mantendo o anterior`); return; }
      if (conv.closed) return;
      conv.summary = { text: valid, coveredUntil: range[1], updatedAt: new Date().toISOString() };
      persistConversations();
      log(`resumo atualizado para ${conv.id}: cobre até ${range[1]} (${valid.length} chars)`);
    } finally {
      conv.summarizing = false;
      if (!conv.closed) sendContext(out, conv, 0, conv.summary === undefined ? lastMode : "summary");
    }
  });
}

/** A cada N turnos do usuário, extrai fatos duráveis para a memória local. */
function maybeExtractMemory(out: Sender, conv: Conversation): void {
  const every = getMemoryEveryTurns();
  if (every <= 0) return;
  conv.userTurnsSinceMemory += 1;
  if (conv.userTurnsSinceMemory < every) return;
  conv.userTurnsSinceMemory = 0;
  persistConversations();
  const turns = conv.backendMessages.slice(-every * 2);
  enqueue(async () => {
    const before = getMemory();
    const { text } = await chatCompletion(conv.host, "claudecode", buildMemoryRequest(before, turns), null);
    const ops = parseOps(text);
    if (ops.length === 0) { log(`memória: nada a guardar para ${conv.id}`); return; }
    const next = applyOps(before, ops, { notas: NOTAS_MAX, perfil: PERFIL_MAX });
    if (next.applied === 0) return;
    const saved = setMemory({ notas: next.notas, perfil: next.perfil });
    log(`memória: ${next.applied} operação(ões) aplicada(s)`);
    broadcast("memory:changed", { ...saved, limits: { notas: NOTAS_MAX, perfil: PERFIL_MAX } });
  });
}

/**
 * Um turno da conversa. Se a máquina não tem mais o modelo dela (módulo desligado, provedor removido: o backend
 * responde `model_not_found`), a conversa volta para o modelo padrão, avisa uma vez e a mesma pergunta é refeita
 * nele: a pessoa não fica presa num modelo que não responde.
 */
export async function runBackendTurn(conv: Conversation, userText: string, anexos: readonly AnexoGuardado[] = [], pelaWeb = false): Promise<void> {
  const recuo = await turno(conv, userText, true, anexos, pelaWeb);
  if (recuo === null) return;
  const sumiu = conv.model;
  setConversationModel(conv.id, recuo);
  log(`modelo ${conv.id}: ${sumiu} não existe mais em ${conv.host}; a conversa passa para ${recuo}`);
  const out = new Sender(conv.host);
  out.send("chat:model", { conversationId: conv.id, model: recuo });
  out.send("chat:notice", { conversationId: conv.id, text: `⚠ O modelo ${sumiu} não existe mais nesta máquina. A conversa passou para o ${recuo}, que responde esta mensagem; para usar outro, troque no menu de modos.` });
  await turno(conv, userText, false, anexos, pelaWeb);
}

/** Devolve o modelo de recuo quando o turno parou porque a máquina não tem o modelo da conversa (só com `podeRecuar`); senão null. */
async function turno(conv: Conversation, userText: string, podeRecuar: boolean, anexos: readonly AnexoGuardado[], pelaWeb: boolean): Promise<BackendModel | null> {
  const out = new Sender(conv.host);
  const host = conv.host;
  const model = conv.model;
  const conversationId = conv.id;
  const cancelled = (): boolean => conv.closed;
  const abort = new AbortController();
  conv.abort = abort;
  let partial = "";
  const turnoId = randomUUID();

  // Trocou de modelo no meio da conversa: o novo modelo recebe uma nota dizendo quem respondeu antes.
  // Trecho trazido do WhatsApp entra na primeira mensagem; só sai de pendente se a mensagem ficar no histórico.
  // O tema do app (módulo Tema pelo chat) vai quando mudou desde a última nota que o modelo ainda vê.
  const notes = [conv.pendingNote, conv.pendingSwitch === undefined ? undefined : switchNote(conv.pendingSwitch.from, conv.pendingSwitch.to), notaDoTemaPara(host, userText, conv.backendMessages.slice(conv.summary?.coveredUntil ?? 0))]
    .filter((n): n is string => n !== undefined && n !== "");
  const note = notes.length === 0 ? undefined : notes.join("\n\n");
  const troca = conv.pendingSwitch;
  delete conv.pendingSwitch;
  const userMsg: BackendMessage = { role: "user", content: userText, ...(note === undefined ? {} : { note }), ...(anexos.length === 0 ? {} : { anexos: [...anexos] }), ...(pelaWeb ? { pelaWeb: true } : {}) };
  conv.backendMessages.push(userMsg);
  // Qualquer mensagem nova (da pessoa ou da própria retomada) consome a retomada que estava marcada.
  if (conv.retomarEm !== undefined) { delete conv.retomarEm; persistConversations(); }
  // Na segunda passada (recuo) a bolha da resposta já está aberta na tela.
  if (podeRecuar) out.send("chat:assistant-start", { conversationId });
  try {
    out.send("backend:status", { host, state: "connecting", detail: "verificando a VM…" });
    const plan = planContext(conv.backendMessages, conv.summary, getContextBudget());
    const memory = memorySystemMessage();
    const outgoing = memory === undefined ? plan.outgoing : [memory, ...plan.outgoing];
    sendContext(out, conv, plan.sentCount, plan.mode, outgoing.reduce((n, m) => n + estimateTokens(m.content), 0));
    const t0 = Date.now();
    // Retomada de sessão no backend: diz quantas mensagens do começo ele já conhece.
    const seen = alreadySeenPrefix(plan.outgoing, conv.serverSeen);
    const pontes = cabecalhosDasPontes(host);
    // O rótulo da conversa (selo das abas do Navegador, auditoria do Gmail) vai com qualquer ponte ligada.
    const rotulo: Record<string, string> = Object.keys(pontes).length === 0 ? {} : { "X-Meu-Bot-Browser-Rotulo": Buffer.from((conv.title ?? "conversa do meu-bot").slice(0, 80), "utf8").toString("base64") };
    // Modelo do Claude escolhido para esta máquina (botão embaixo do balão): o backend só o usa nos turnos do Claude,
    // inclusive quando outro provedor falha e a conversa cai no agente.
    const modeloClaude = getClaudeModel(host);
    // O esforço: Baixo onde o adicional do medidor não vale (sem o direito, ou sem o módulo dele ligado nesta máquina); onde vale, a escolha da pessoa ou o nível em que a conta começa (esforco-adicional.ts).
    // Perguntas com opções (módulo Sugestões): só com o direito da conta e fora do celular (conversa/perguntas.ts). Lido
    // junto do esforço, para um não segurar o outro.
    const dasPerguntas = perguntasParaOTurno(host, pelaWeb);
    const esforcoClaude = await esforcoParaOTurno(host);
    const comPerguntas = await dasPerguntas;
    const headers = { "X-Conversation-Id": conversationId, "X-Conversation-Seen": String(seen), "X-Device-Id": deviceId(), [CABECALHO_DESENHOS]: "1", [CABECALHO_DESFAZER]: turnoId, ...(modeloClaude === null ? {} : { [CABECALHO_MODELO_CLAUDE]: modeloClaude }), ...(esforcoClaude === null ? {} : { [CABECALHO_ESFORCO_CLAUDE]: esforcoClaude }), ...(comPerguntas ? { [CABECALHO_PERGUNTAS]: "1" } : {}), ...rotulo, ...pontes };
    log(`contexto ${conversationId}: modo=${plan.mode} enviadas=${plan.sentCount}/${conv.backendMessages.length}${memory === undefined ? "" : " +memória"} seen=${seen}`);
    let fallbackNote: string | undefined;
    // "Deixe o app rosa": o bloco ```tema vale assim que fecha, com a resposta ainda chegando.
    const temaDaResposta = ouvirTema(host);
    const { text, finishReason, streamed, resumed, provider, usage, erro } = await chatCompletion(host, model, outgoing, out, abort.signal, (delta) => {
      partial += delta;
      if (cancelled()) return;
      out.send("chat:delta", { conversationId, text: delta });
      if (delta.includes("`")) temaDaResposta(partial);
    }, headers, (notice, tipo) => {
      // Fallback de provedor no backend: aviso na conversa e no pill, sem interromper a resposta; fica gravado na mensagem.
      // Troca de conta do Claude (tipo "conta"): só o aviso na conversa; o serviço não está degradado.
      // Espera pelo freio de conversas (tipo "espera"): a box está sem folga de memória e o turno aguarda a vez. Também só
      // o aviso: ninguém respondeu no lugar de ninguém, então não fica gravado na mensagem como fallback.
      log(`${tipo === "espera" ? "espera" : "fallback"} ${conversationId}: ${notice}`);
      if (tipo !== "espera") fallbackNote = notice;
      if (cancelled()) return;
      out.send("chat:notice", { conversationId, text: `⚠ ${notice}` });
      if (tipo !== "conta" && tipo !== "espera") out.send("backend:status", { host, state: "degraded", detail: notice });
    }, (tool) => { if (!cancelled()) out.send("chat:tool", { conversationId, tool }); }, (mcps) => { if (!cancelled()) out.send("chat:mcps", { conversationId, mcps }); }, (p) => {
      // Pergunta com opções: a janela mostra o cartão da vez; quando ele deixa de esperar, sai (ou entra o seguinte).
      const daVez = p.tipo === "nova" ? perguntasPendentes.chegou(conversationId, p.pergunta) : perguntasPendentes.acabou(conversationId, p.id);
      if (!cancelled()) out.send("chat:pergunta", { conversationId, pergunta: daVez });
    });
    if (cancelled()) return null;
    // Quem respondeu fica na mensagem (a bolha mostra, o export leva, e sobrevive ao fechar/abrir).
    conv.backendMessages.push({ role: "assistant", content: text, provider, ...(fallbackNote === undefined ? {} : { fallback: fallbackNote }) });
    conv.serverSeen = conv.backendMessages.length;
    conv.lastResumed = resumed;
    if (!streamed) out.send("chat:delta", { conversationId, text });
    temaDaResposta(text);
    // A conta bateu o limite no meio da resposta e não havia outra para seguir: a conversa guarda a hora de retomar
    // sozinha (a janela manda o "continue" quando ela chega). Uma resposta que termina bem zera a contagem.
    let limite: { retomarEm: number | null } | undefined;
    if (erro?.code === "conta_limite") {
      conv.limitesSeguidos = (conv.limitesSeguidos ?? 0) + 1;
      const em = planoDeRetomada({ agora: Date.now(), resets: erro.resets ?? null, seguidas: conv.limitesSeguidos });
      if (em !== null) conv.retomarEm = em;
      limite = { retomarEm: em };
      log(`limite ${conversationId}: a resposta parou no limite de uso (${conv.limitesSeguidos}ª seguida); ${em === null ? "sem retomada automática" : `retomada marcada para ${new Date(em).toISOString()}`}`);
      persistConversations();
    } else {
      conv.limitesSeguidos = 0;
    }
    // O uso do turno entra na soma da conversa (o cartão dela mostra os tokens e, onde a ficha liga, o custo).
    if (usage !== undefined) { const soma = somarUso(conv.uso, usage); if (soma !== undefined) conv.uso = soma; }
    out.send("chat:done", { conversationId, stopReason: finishReason, resumed, ms: Date.now() - t0, provider, ...(fallbackNote === undefined ? {} : { fallback: fallbackNote }), ...(usage === undefined ? {} : { usage }), ...(conv.uso === undefined ? {} : { uso: conv.uso }), ...(limite === undefined ? {} : { limite }) });
    // Status line: conta e limites do Claude, atualizados depois de cada turno.
    void fetchAccountStatus(host).then((status) => { if (!cancelled()) out.send("chat:account", { host, status }); });
    if (provider !== model) log(`provedor ${conversationId}: pedido ${model}, respondeu ${provider}`);
    out.send("backend:status", { host, state: provider === model ? "ready" : "degraded", detail: `túnel ativo · ${model}${provider !== model ? ` · respondeu ${provider}` : ""}${resumed ? " · sessão retomada ↻" : " · sessão nova"}` });
    // Com a sessão retomada o servidor já tem todo o contexto; resumir no cliente seria desperdício.
    if (plan.needsSummary && !resumed) scheduleSummary(out, conv, plan.summarizeRange, plan.mode);
    maybeExtractMemory(out, conv);
  } catch (err) {
    if (errCode(err) === "ABORTED") {
      // Cancelado pelo usuário: guarda o que já veio, ou desfaz a pergunta.
      if (partial.trim() !== "") conv.backendMessages.push({ role: "assistant", content: `${partial}\n\n[interrompido]` });
      else if (conv.backendMessages.at(-1)?.role === "user") conv.backendMessages.pop();
      if (!cancelled()) out.send("chat:done", { conversationId, stopReason: "cancelled" });
      return null;
    }
    if (partial.trim() !== "") {
      // Resposta parcial vale mais que nada; marca o corte.
      conv.backendMessages.push({ role: "assistant", content: `${partial}\n\n[resposta interrompida]` });
    } else if (conv.backendMessages.at(-1)?.role === "user") {
      conv.backendMessages.pop();
    }
    const backendCode = (err as { backendCode?: unknown } | null)?.backendCode;
    // A máquina não tem o modelo da conversa: a pergunta saiu do histórico acima e quem chamou a refaz no recuo.
    const recuo = recuoDoTurno({ codigo: backendCode, modelo: model, padraoDaMaquina: getBackendModel(host), parcial: partial, cancelado: cancelled(), jaRecuou: !podeRecuar });
    if (recuo !== null) {
      // A nota de troca pendente volta: setConversationModel a refaz com o destino certo.
      if (troca !== undefined) conv.pendingSwitch = troca;
      return recuo;
    }
    const offline = errCode(err) === "OFFLINE" || (isConnectionError(err) && (await noteNetworkError(err)));
    const message = offline ? offlineMessage("chat") : describeFetchError(err, model);
    if (isConnectionError(err)) markDegraded(host, errCode(err));
    out.send("backend:status", { host, state: "error", detail: offline ? "sem internet" : message });
    if (!cancelled()) out.send("chat:error", { conversationId, kind: "backend", message, ...(typeof backendCode === "string" ? { code: backendCode } : {}) });
  } finally {
    delete conv.abort;
    // O turno acabou (bem, mal ou parado): nenhum cartão de pergunta fica na tela esperando.
    if (perguntasPendentes.limpar(conversationId) && !cancelled()) out.send("chat:pergunta", { conversationId, pergunta: null });
    if (conv.pendingNote !== undefined && conv.backendMessages.includes(userMsg)) { delete conv.pendingNote; persistConversations(); }
    saveTranscript(conv);
    void avisarArquivos(out, conv, turnoId, userMsg);
  }
  return null;
}

/** Depois do turno, sem segurar a resposta: a máquina diz se arquivos mudaram, e a faixa "Ver · Desfazer" aparece. */
async function avisarArquivos(out: Sender, conv: Conversation, turnoId: string, pergunta: BackendMessage): Promise<void> {
  const seguinte = conv.backendMessages[conv.backendMessages.indexOf(pergunta) + 1], mensagem = conv.backendMessages.includes(pergunta) && seguinte?.role === "assistant" ? seguinte : null;
  const mexeu = await oQueMexeu(conv, turnoId, mensagem);
  if (mexeu === null || conv.closed) return;
  if (mensagem !== null) persistConversations();
  out.send("chat:arquivos", { conversationId: conv.id, indice: mensagem === null ? null : conv.backendMessages.indexOf(mensagem), mexeu });
}
