/**
 * Importar do Claude Code, lado do disco: lista as sessões deste computador (~/.claude/projects), prepara a prévia e
 * cria a conversa. Importar só lê; o arquivo do terminal só sai daqui pela lixeira da lista, e vai para a Lixeira do
 * sistema. A janela manda só o id: o caminho sai da listagem daqui, e
 * só a prévia que ela acabou de ver é importada (o molde de agente/skills-importar.ts).
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { OrigemClaudeCode, PreviaClaudeCode, SessaoClaudeCode } from "../../shared/ipc";
import { shell } from "electron";
import { contaView } from "../conta/conta";
import { getContextBudget } from "../app/settings";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { createFromClaudeCode, listConversationsForHost, type StoredConversation } from "./conversation";
import { Coletor, lerPontas, notaDaImportacao, podeImportarClaude, recortar, repoDoGithub, SESSAO_RE, tituloLimpo, type CabecalhoSessao, type MensagemLida } from "./importar-claude-core";

const raiz = (): string => path.join(os.homedir(), ".claude", "projects");
const MAX_SESSOES = 300, COMECO = 64 * 1024, FIM = 256 * 1024;
/** As pastas em que o backend do próprio meu-bot roda o Claude neste computador ("Este Mac"): não são do terminal. */
const PASTAS_DO_APP = ["agent-workspace", "chat-workspace"];
const doApp = (cwd: string | null): boolean => cwd !== null && PASTAS_DO_APP.some((p) => cwd === path.join(os.homedir(), p) || cwd.startsWith(path.join(os.homedir(), p) + path.sep));

function exigirAcesso(): void {
  if (!podeImportarClaude(contaView().conta)) throw new Error("importar do Claude Code ainda não está liberado para esta conta");
}

interface Arquivo { id: string; caminho: string; em: number; tamanho: number }
/** Os arquivos de sessão, do mais novo ao mais antigo. Link simbólico não entra (nem pasta, nem arquivo). */
async function arquivos(): Promise<Arquivo[]> {
  const pastas = await fs.promises.readdir(raiz(), { withFileTypes: true }).catch(() => []);
  const out: Arquivo[] = [];
  await Promise.all(pastas.filter((p) => p.isDirectory()).map(async (p) => {
    const dir = path.join(raiz(), p.name);
    for (const f of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const id = f.name.replace(/\.jsonl$/, "");
      if (!f.isFile() || id === f.name || !SESSAO_RE.test(id)) continue;
      const st = await fs.promises.stat(path.join(dir, f.name)).catch(() => null);
      if (st !== null && st.size > 0) out.push({ id, caminho: path.join(dir, f.name), em: st.mtimeMs, tamanho: st.size });
    }
  }));
  return out.sort((a, b) => b.em - a.em);
}

async function pontas(a: Arquivo): Promise<CabecalhoSessao> {
  const fh = await fs.promises.open(a.caminho, "r");
  try {
    const ler = async (ini: number, n: number): Promise<string> => { const b = Buffer.alloc(n); const r = await fh.read(b, 0, n, ini); return b.toString("utf8", 0, r.bytesRead); };
    if (a.tamanho <= COMECO + FIM) return lerPontas(await ler(0, a.tamanho), "");
    return lerPontas(await ler(0, COMECO), await ler(a.tamanho - FIM, FIM));
  } finally { await fh.close(); }
}
const nomeDoProjeto = (cwd: string | null): string => (cwd === null ? "" : path.basename(cwd)) || "sem pasta";

export async function claudeSessoes(host: string): Promise<SessaoClaudeCode[]> {
  exigirAcesso();
  // A mais recente vence quando a mesma sessão foi importada mais de uma vez.
  const jaVieram = new Map<string, string>();
  for (const c of listConversationsForHost(host)) if (c.fromClaudeCode !== undefined) jaVieram.set(c.fromClaudeCode.sessao, c.id);
  const lidas = await Promise.all((await arquivos()).slice(0, MAX_SESSOES).map(async (a): Promise<SessaoClaudeCode | null> => {
    const c = await pontas(a).catch(() => null);
    if (c === null || c.titulo === null || doApp(c.cwd)) return null;
    return { id: a.id, titulo: c.titulo, projeto: nomeDoProjeto(c.cwd), branch: c.branch, em: new Date(a.em).toISOString(), importada: jaVieram.get(a.id) ?? null };
  }));
  return lidas.filter((s): s is SessaoClaudeCode => s !== null);
}

const TIPO_USER = Buffer.from('"type":"user"'), TIPO_ASSISTANT = Buffer.from('"type":"assistant"'), FILA = Buffer.from('"queued_command"');
const RESULTADO = Buffer.from('"type":"tool_result"'), TEXTO = Buffer.from('"type":"text"');
/** Vale a pena decodificar esta linha? Decidido nos bytes: quase tudo num arquivo de centenas de MB é ferramenta. */
const interessa = (l: Buffer): boolean => l.includes(FILA) || ((l.includes(TIPO_USER) || l.includes(TIPO_ASSISTANT)) && (!l.includes(RESULTADO) || l.includes(TEXTO)));

async function lerSessao(caminho: string, signal: AbortSignal): Promise<Coletor> {
  const coletor = new Coletor();
  let resto: Buffer[] = [];
  const linha = (b: Buffer): void => { if (b.length > 0 && interessa(b)) coletor.linha(b.toString("utf8")); };
  for await (const pedaco of fs.createReadStream(caminho, { highWaterMark: 1024 * 1024, signal }) as AsyncIterable<Buffer>) {
    let ini = 0;
    for (let nl = pedaco.indexOf(10); nl !== -1; nl = pedaco.indexOf(10, ini)) {
      const parte = pedaco.subarray(ini, nl);
      linha(resto.length === 0 ? parte : Buffer.concat([...resto, parte]));
      resto = []; ini = nl + 1;
    }
    if (ini < pedaco.length) resto.push(pedaco.subarray(ini));
  }
  linha(Buffer.concat(resto));
  return coletor;
}

const git = (cwd: string, args: string[]): Promise<string | null> => new Promise((ok) => {
  execFile("git", ["-c", "core.fsmonitor=false", "-C", cwd, ...args], { timeout: 4000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" } }, (err, out) => ok(err === null ? out.trim() : null));
});
async function doGit(cwd: string | null): Promise<{ repo: string | null; pendente: boolean | null }> {
  if (cwd === null || !path.isAbsolute(cwd) || !fs.existsSync(cwd)) return { repo: null, pendente: null };
  const [remote, mudou, soAqui] = await Promise.all([git(cwd, ["remote", "get-url", "origin"]), git(cwd, ["status", "--porcelain"]), git(cwd, ["rev-list", "--count", "HEAD", "--not", "--remotes"])]);
  return { repo: repoDoGithub(remote), pendente: mudou === null || soAqui === null ? null : mudou !== "" || soAqui !== "0" };
}

interface Pronta { previa: PreviaClaudeCode; mensagens: MensagemLida[]; nota: string; origem: OrigemClaudeCode; em: number }
const PREVIA_VALE_MS = 30 * 60_000;
/** Por máquina: a prévia pronta e a leitura em andamento (escolher outra sessão ou fechar a janela a cancela). */
const prontas = new Map<string, Pronta>();
const lendo = new Map<string, AbortController>();

export function claudeCancelar(host: string): void { lendo.get(host)?.abort(); lendo.delete(host); prontas.delete(host); }

/** null = cancelada (a pessoa já escolheu outra ou fechou). */
export async function claudePrevia(host: string, id: unknown): Promise<PreviaClaudeCode | null> {
  exigirAcesso();
  if (typeof id !== "string" || !SESSAO_RE.test(id)) throw new Error("sessão inválida");
  claudeCancelar(host);
  const abort = new AbortController(); lendo.set(host, abort);
  try {
    const a = (await arquivos()).find((x) => x.id === id);
    if (a === undefined) throw new Error("não achei mais essa conversa neste computador");
    const cab = await pontas(a);
    if (doApp(cab.cwd)) throw new Error("essa conversa já é do meu-bot");
    const [lida, g] = await Promise.all([lerSessao(a.caminho, abort.signal), doGit(cab.cwd)]);
    if (abort.signal.aborted) return null;
    if (lida.mensagens.length === 0) throw new Error("essa conversa não tem mensagens de texto para trazer");
    // 80% do orçamento: sobra lugar para a memória e a primeira pergunta, e o primeiro envio vai inteiro.
    const r = recortar(lida.mensagens, lida.resumo, Math.floor(getContextBudget() * 0.8));
    const projeto = nomeDoProjeto(cab.cwd), repo = g.repo ?? cab.repoPr, titulo = cab.titulo ?? tituloLimpo(r.mensagens[0]!.content);
    const previa: PreviaClaudeCode = { previa: crypto.randomUUID(), id, titulo, projeto, branch: cab.branch, repo, mensagens: r.mensagens.length, fora: r.fora, resumo: r.resumo !== null, ocultos: r.ocultos, pendente: g.pendente };
    const origem: OrigemClaudeCode = { sessao: id, projeto, ...(cab.branch === null ? {} : { branch: cab.branch }), ...(repo === null ? {} : { repo }), ate: lida.ate ?? new Date(a.em).toISOString(), fora: r.fora };
    prontas.set(host, { previa, mensagens: r.mensagens, nota: notaDaImportacao({ projeto, branch: cab.branch, repo, cwd: cab.cwd, nesteMac: host === LOCAL_HOST, fora: r.fora, resumo: r.resumo }), origem, em: Date.now() });
    return previa;
  } catch (e) {
    if (abort.signal.aborted) return null;
    throw e;
  } finally { if (lendo.get(host) === abort) lendo.delete(host); }
}

/** A sessão está aberta em algum Claude Code deste computador? Ele anota cada processo em ~/.claude/sessions/<pid>.json. */
async function emUso(id: string): Promise<boolean> {
  const dir = path.join(os.homedir(), ".claude", "sessions");
  for (const f of await fs.promises.readdir(dir).catch(() => [])) {
    if (!/^\d+\.json$/.test(f)) continue;
    try {
      const o = JSON.parse(await fs.promises.readFile(path.join(dir, f), "utf8")) as { pid?: unknown; sessionId?: unknown };
      if (o.sessionId !== id || typeof o.pid !== "number") continue;
      try { process.kill(o.pid, 0); return true; } catch (e) { if ((e as NodeJS.ErrnoException).code === "EPERM") return true; }
    } catch { /* arquivo de um processo que está saindo */ }
  }
  return false;
}
/**
 * A lixeira da lista: manda a sessão (o .jsonl e a pasta de mesmo nome, com os ajudantes e as saídas dela) para a
 * Lixeira do sistema, de onde dá para recuperar. Nunca apaga de vez. A conversa já importada continua no app.
 */
export async function claudeApagar(id: unknown): Promise<void> {
  exigirAcesso();
  if (typeof id !== "string" || !SESSAO_RE.test(id)) throw new Error("sessão inválida");
  const a = (await arquivos()).find((x) => x.id === id);
  if (a === undefined) throw new Error("não achei mais essa conversa neste computador");
  if (doApp((await pontas(a)).cwd)) throw new Error("essa conversa já é do meu-bot");
  if (await emUso(id)) throw new Error("ela está aberta no Claude Code; feche-a lá antes de apagar");
  await shell.trashItem(a.caminho);
  const pasta = a.caminho.replace(/\.jsonl$/, "");
  const st = await fs.promises.lstat(pasta).catch(() => null);
  if (st?.isDirectory() === true) await shell.trashItem(pasta).catch((e: unknown) => log(`importar do Claude Code: a pasta da sessão ficou: ${String(e)}`));
  log("importar do Claude Code: uma sessão foi para a Lixeira");
}

export function claudeImportar(host: string, senha: unknown): StoredConversation {
  exigirAcesso();
  const p = prontas.get(host);
  if (p === undefined || p.previa.previa !== senha || Date.now() - p.em > PREVIA_VALE_MS) throw new Error("a prévia venceu; escolha a conversa de novo");
  prontas.delete(host);
  log(`importar do Claude Code: ${p.mensagens.length} mensagens (${p.origem.fora} de fora, ${p.previa.ocultos} segredos ocultados) para ${host}`);
  return createFromClaudeCode(host, p.previa.titulo, p.origem, p.mensagens, p.nota);
}
