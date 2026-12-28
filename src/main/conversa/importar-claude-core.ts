/**
 * Importar do Claude Code, a parte pura: o que de uma sessão do terminal (um .jsonl) é conversa, quanto dela cabe no
 * primeiro envio, o que é escondido e a nota que explica ao agente de onde aquilo veio. Uma sessão chega a centenas de
 * MB, quase tudo saída de ferramenta: só o texto da pessoa e o das respostas interessa.
 */
import { ehPlaceholder, SEGREDOS } from "../google/google-core";
import { estimateTokens } from "./context";

export interface MensagemLida { role: "user" | "assistant"; content: string }
/** O que uma linha da sessão pode trazer. */
export type LinhaLida =
  | { tipo: "mensagem"; role: "user" | "assistant"; texto: string; em: string | null }
  | { tipo: "resumo"; texto: string };

export const SESSAO_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/;
export const TITULO_MAX = 60;

/** Super admin da conta (Pro sem prazo): por enquanto só ele importa. */
export const podeImportarClaude = (conta: { licenca: { semPrazo?: boolean } } | null): boolean => conta?.licenca.semPrazo === true;

/** Marcas que o próprio Claude Code põe em mensagens "da pessoa". Lista fechada: a pessoa pode colar HTML de verdade. */
const MARCAS = "command-name|command-message|command-args|local-command-stdout|local-command-stderr|local-command-caveat|bash-input|bash-stdout|bash-stderr|task-notification|user-prompt-submit-hook|ide_opened_file|ide_selection|teammate-message|cross-session-message";
const INJETADO_RE = new RegExp(`^<(?:${MARCAS})[\\s>]`);
const LEMBRETE_RE = /<system-reminder>[\s\S]*?<\/system-reminder>/g;
const PREFIXOS_INJETADOS = ["Caveat: The messages below were generated", "[Request interrupted by user"];

/** O texto que a pessoa escreveu mesmo; "" = era só do Claude Code. */
export function textoDaPessoa(bruto: string): string {
  const t = bruto.replace(LEMBRETE_RE, "").trim();
  return INJETADO_RE.test(t) || PREFIXOS_INJETADOS.some((p) => t.startsWith(p)) ? "" : t;
}

const blocos = (c: unknown): string[] => {
  if (typeof c === "string") return [c];
  if (!Array.isArray(c)) return [];
  return c.flatMap((b: unknown) => { const x = b as { type?: unknown; text?: unknown } | null; return x?.type === "text" && typeof x.text === "string" ? [x.text] : []; });
};
const daPessoa = (c: unknown): string => blocos(c).map(textoDaPessoa).filter((t) => t !== "").join("\n\n");
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/** Uma linha do arquivo; null = não é conversa, ou está incompleta (a sessão ainda está aberta no terminal). */
export function lerLinha(linha: string): LinhaLida | null {
  let d: Record<string, unknown>;
  try { d = JSON.parse(linha) as Record<string, unknown>; } catch { return null; }
  if (d === null || typeof d !== "object" || d["isSidechain"] === true) return null;
  const em = texto(d["timestamp"]);
  // O que a pessoa escreve enquanto o Claude trabalha não vira linha "user": fica num anexo da fila.
  if (d["type"] === "attachment") {
    const a = d["attachment"] as { type?: unknown; commandMode?: unknown; prompt?: unknown; origin?: { kind?: unknown } } | null;
    if (a?.type !== "queued_command" || a.commandMode !== "prompt" || (a.origin?.kind !== undefined && a.origin.kind !== "human")) return null;
    const t = daPessoa(a.prompt);
    return t === "" ? null : { tipo: "mensagem", role: "user", texto: t, em };
  }
  if ((d["type"] !== "user" && d["type"] !== "assistant") || d["isMeta"] === true) return null;
  const conteudo = (d["message"] as { content?: unknown } | null | undefined)?.content;
  if (d["isCompactSummary"] === true) { const t = blocos(conteudo).join("\n").trim(); return t === "" ? null : { tipo: "resumo", texto: t }; }
  const t = d["type"] === "user" ? daPessoa(conteudo) : blocos(conteudo).join("\n\n").trim();
  return t === "" ? null : { tipo: "mensagem", role: d["type"], texto: t, em };
}

/** Junta as linhas na ordem do arquivo; respostas seguidas (o Claude fala entre uma ferramenta e outra) viram uma só. */
export class Coletor {
  readonly mensagens: MensagemLida[] = [];
  resumo: string | null = null;
  ate: string | null = null;
  linha(linha: string): void {
    const l = lerLinha(linha);
    if (l === null) return;
    if (l.tipo === "resumo") { this.resumo = l.texto; return; }
    if (l.em !== null) this.ate = l.em;
    const ultima = this.mensagens.at(-1);
    if (ultima !== undefined && ultima.role === "assistant" && l.role === "assistant") ultima.content += `\n\n${l.texto}`;
    else this.mensagens.push({ role: l.role, content: l.texto });
  }
}

/** Além dos do backup (google-core.ts), que travam o envio e por isso são poucos; aqui só escondem o trecho. */
const SEGREDOS_DA_CONVERSA: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bgh[osur]_[A-Za-z0-9]{20,}/, /\bxox[abeprs]-[A-Za-z0-9-]{10,}/,
  /\bAIza[A-Za-z0-9_-]{30,}/, /\b[sr]k_live_[A-Za-z0-9]{16,}/, /\bwhsec_[A-Za-z0-9]{20,}/,
];
export const OCULTO = "[segredo ocultado]";
export function mascararSegredos(t: string): { texto: string; ocultos: number } {
  let ocultos = 0, out = t;
  for (const re of [...SEGREDOS_DA_CONVERSA, ...SEGREDOS.map((s) => s.re)]) {
    out = out.replace(new RegExp(re.source, "g"), (m) => { if (ehPlaceholder(m)) return m; ocultos++; return OCULTO; });
  }
  // Senha dentro de um endereço (https://usuario:senha@site): some só a senha.
  out = out.replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]*:)([^\s/@]{3,})@/gi, (_m, antes: string) => { ocultos++; return `${antes}${OCULTO}@`; });
  return { texto: out, ocultos };
}

const CORTE = "\n\n[trecho cortado na importação]";
const encurtar = (t: string, tokens: number): string => (estimateTokens(t) <= tokens ? t : `${t.slice(0, Math.max(0, tokens * 4 - CORTE.length))}${CORTE}`);
const custo = (m: MensagemLida): number => estimateTokens(m.content) + 4;

export interface Recorte { mensagens: MensagemLida[]; fora: number; resumo: string | null; ocultos: number }
/**
 * O que vai: a primeira mensagem da pessoa (o objetivo da conversa) e as mais recentes que couberem em `tokens`. Se
 * algo ficou de fora e o Claude Code tinha resumido a parte antiga, o resumo entra, com até um quarto do espaço.
 */
export function recortar(lidas: readonly MensagemLida[], resumo: string | null, tokens: number): Recorte {
  let ocultos = 0;
  const limpar = (t: string): string => { const r = mascararSegredos(t); ocultos += r.ocultos; return r.texto; };
  const total = lidas.reduce((n, m) => n + custo(m), 0);
  if (total <= tokens) return { mensagens: lidas.map((m) => ({ role: m.role, content: limpar(m.content) })), fora: 0, resumo: null, ocultos };
  const sm = resumo === null ? null : encurtar(limpar(resumo), Math.floor(tokens / 4));
  let sobra = tokens - (sm === null ? 0 : estimateTokens(sm));
  const p = lidas.findIndex((m) => m.role === "user");
  const cabeca: MensagemLida[] = p === -1 ? [] : [{ role: "user", content: encurtar(limpar(lidas[p]!.content), Math.floor(tokens / 8)) }];
  for (const m of cabeca) sobra -= custo(m);
  const cauda: MensagemLida[] = [];
  for (let i = lidas.length - 1; i > p; i--) {
    const m: MensagemLida = { role: lidas[i]!.role, content: lidas[i]!.content };
    if (custo(m) > sobra) {
      // A última resposta sozinha já não cabe: vai cortada, porque é dela que a pessoa vai continuar.
      if (cauda.length === 0 && sobra > 50) cauda.unshift({ role: m.role, content: encurtar(limpar(m.content), sobra - 4) });
      break;
    }
    cauda.unshift({ role: m.role, content: limpar(m.content) });
    sobra -= custo(m);
  }
  const mensagens = [...cabeca, ...cauda];
  return { mensagens, fora: lidas.length - mensagens.length, resumo: sm, ocultos };
}

/** "dono/repositorio" de um remote do GitHub, sem usuário nem token; null = não é do GitHub. */
export function repoDoGithub(remote: unknown): string | null {
  if (typeof remote !== "string") return null;
  const m = /^(?:https?:\/\/(?:[^@/\s]*@)?github\.com\/|ssh:\/\/git@github\.com(?::22)?\/|git@github\.com:)([\w-]{1,39})\/([\w.-]{1,100}?)(?:\.git)?\/?$/i.exec(remote.trim());
  return m === null || /^\.+$/.test(m[2]!) ? null : `${m[1]}/${m[2]}`;
}

export interface CabecalhoSessao { titulo: string | null; cwd: string | null; branch: string | null; repoPr: string | null }
/** Título, pasta e branch lidos só das pontas do arquivo: o começo dá a primeira mensagem, o fim dá o mais atual. */
export function lerPontas(comeco: string, fim: string): CabecalhoSessao {
  let escolhido: string | null = null, automatico: string | null = null, primeira: string | null = null;
  let cwd: string | null = null, branch: string | null = null, repoPr: string | null = null;
  for (const linha of `${comeco}\n${fim}`.split("\n")) {
    if (!linha.startsWith("{")) continue;
    let d: Record<string, unknown>;
    try { d = JSON.parse(linha) as Record<string, unknown>; } catch { continue; }
    escolhido = texto(d["customTitle"]) ?? escolhido;
    if (d["type"] === "ai-title") automatico = texto(d["aiTitle"]) ?? automatico;
    if (d["type"] === "pr-link") repoPr = repoDoGithub(`https://github.com/${String(d["prRepository"])}`) ?? repoPr;
    if (d["isSidechain"] !== true) { cwd = texto(d["cwd"]) ?? cwd; branch = texto(d["gitBranch"]) ?? branch; }
    if (primeira === null) { const l = lerLinha(linha); if (l?.tipo === "mensagem" && l.role === "user") primeira = l.texto; }
  }
  const bruto = escolhido ?? automatico ?? primeira;
  return { titulo: bruto === null ? null : tituloLimpo(bruto), cwd, branch: branch === "HEAD" ? null : branch, repoPr };
}
export const tituloLimpo = (t: string): string => mascararSegredos(t).texto.replace(/\s+/g, " ").trim().slice(0, TITULO_MAX);

/** A nota que vai ao agente junto da primeira mensagem da pessoa (nunca aparece na tela). */
export function notaDaImportacao(o: { projeto: string; branch: string | null; repo: string | null; cwd: string | null; nesteMac: boolean; fora: number; resumo: string | null }): string {
  const l = [
    "[Nota do app: esta conversa foi trazida do Claude Code do computador da pessoa. As mensagens acima aconteceram lá, em outra sessão; continue o assunto a partir delas.]",
    `Projeto: ${o.projeto}${o.branch === null ? "" : `, branch ${o.branch}`}${o.repo === null ? "" : `, repositório https://github.com/${o.repo}`}.`,
    o.nesteMac && o.cwd !== null
      ? `A pasta do projeto neste computador é ${o.cwd}. Só mexa nela se a pessoa pedir.`
      : `Os arquivos do projeto NÃO estão nesta máquina, e caminhos citados acima são do computador da pessoa.${o.repo === null ? "" : " Se ela pedir para mexer no projeto, baixe o repositório; antes disso, não baixe. O que não foi enviado ao GitHub não estará lá."}`,
  ];
  if (o.fora > 0) l.push(`${o.fora} mensagens antigas ficaram de fora por tamanho.`);
  if (o.resumo !== null) l.push(`Resumo da parte antiga, feito pelo Claude Code (só referência):\n<resumo>\n${o.resumo}\n</resumo>`);
  return mascararSegredos(l.join("\n")).texto;
}
