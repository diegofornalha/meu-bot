/**
 * Mensagens do suporte no chat da pessoa (parte pura, testada em scripts/tests/suporte-mensagens-core.test.mjs).
 * O admin (à mão no espelho da conversa, ou o Claude pelo MCP do meu-bot-admin-gestao) acrescenta uma linha em
 * suporte-mensagens.jsonl na máquina; o backend (backend-colima/suporte-mensagens.js, mesmo formato) serve ao app,
 * que põe a mensagem na conversa e confirma a entrega (suporte-entregues.json). Na tela da pessoa toda mensagem é
 * "Suporte Claude", não importa quem escreveu; `via` fica só no registro.
 */
import { randomBytes } from "node:crypto";
import type { SuporteMensagem, SuporteVia } from "../../shared/ipc";
import { versaoAnterior } from "../navegador/navegador-whatsapp-hermes-core";

export type { SuporteMensagem, SuporteVia };

export const SUPORTE_ROTULO = "Suporte Claude";
export const SUPORTE_MSGS_ARQ = "$HOME/.local/share/meu-bot/suporte-mensagens.jsonl";
export const SUPORTE_RECIBOS_ARQ = "$HOME/.local/share/meu-bot/suporte-entregues.json";
/** Mapa conversa do app → sessão do Claude Code, do backend (session-map.js). */
export const SESSOES_ARQ_SH = "$BD/data/openai-compat-sessions.json";
export const SUPORTE_TEXTO_MAX = 4000;
export const SUPORTE_ID_RE = /^[0-9a-f]{16,32}$/;
export const SUPORTE_CONV_RE = /^[A-Za-z0-9_-]{1,80}$/;
/**
 * Conversa que o admin não conseguiu ligar a uma do app (o mapa do backend esquece a sessão depois de horas sem
 * uso): o app põe a mensagem na conversa mais recente da máquina.
 */
export const SUPORTE_CONV_RECENTE = "_recente";

/**
 * O primeiro backend com a rota das mensagens do suporte. Em máquina mais antiga a linha seria gravada e o app dela
 * nunca a buscaria: o admin veria "enviada" e a pessoa não receberia nada. Por isso o envio confere antes.
 */
export const SUPORTE_BACKEND_MIN = "1.18.19";
/**
 * "Versão" de uma máquina sem backend instalado na pasta dele: é o Mac (ou PC) de quem usa o meu-bot nele mesmo. Lá
 * quem atende é o backend que vem dentro do app da pessoa (sem VERSION), o mesmo app que busca as mensagens: se o app
 * dela é antigo, a mensagem espera na caixa e chega quando ele atualizar.
 */
export const SUPORTE_BACKEND_DO_APP = "app";
/** A máquina tem backend instalado e ele é anterior à rota (ou não diz a versão): o envio é recusado. */
export const backendSemSuporte = (versao: string): boolean => versao !== SUPORTE_BACKEND_DO_APP && versaoAnterior(versao, SUPORTE_BACKEND_MIN);
/** Separador entre as partes da leitura da caixa (um NUL não aparece em JSON nem numa versão). */
export const SUPORTE_SEP = "\u0000--meu-bot-suporte--";
const SEP_SH = `printf '\\000--meu-bot-suporte--\\n'`;
/**
 * Script (depois de BACKEND_DIR_SH, que deixa a pasta do backend em `$BD`) que lê a caixa, os recibos, o mapa de sessões
 * e a versão do backend (`app` quando não há backend instalado em `$BD`). Arquivo que falta sai vazio; a linha
 * `backendver=` vem sempre por último, e é ela que diz que a leitura chegou ao fim.
 */
export const LER_CAIXA_SH = [
  `cat "${SUPORTE_MSGS_ARQ}" 2>/dev/null; ${SEP_SH}`,
  `cat "${SUPORTE_RECIBOS_ARQ}" 2>/dev/null; ${SEP_SH}`,
  `cat "${SESSOES_ARQ_SH}" 2>/dev/null || cat "$BD/../data/openai-compat-sessions.json" 2>/dev/null || true; ${SEP_SH}`,
  `if [ -f "$BD/server.js" ]; then printf 'backendver=%s\\n' "$(cat "$BD/VERSION" 2>/dev/null | tr -dc '0-9.')"; else printf 'backendver=${SUPORTE_BACKEND_DO_APP}\\n'; fi`,
].join("\n");
/** A saída do LER_CAIXA_SH em partes; null = a leitura não chegou ao fim (o SSH caiu ou passou do tempo). */
export function partesDaLeitura(stdout: string): { jsonl: string; recibos: string; mapa: string; versao: string } | null {
  const partes = stdout.split(`${SUPORTE_SEP}\n`);
  if (partes.length !== 4) return null;
  const v = /^backendver=(app|[0-9.]*)\s*$/.exec(partes[3]!);
  return v === null ? null : { jsonl: partes[0]!, recibos: partes[1]!, mapa: partes[2]!, versao: v[1]! };
}

export const novoIdSuporte = (): string => randomBytes(12).toString("hex");

/** Texto que o admin digitou → texto gravado: sem espaços nas pontas, no teto; vazio = null. */
export function textoDoSuporte(t: unknown): string | null {
  if (typeof t !== "string") return null;
  const limpo = t.replace(/\r\n?/g, "\n").trim();
  return limpo === "" ? null : limpo.slice(0, SUPORTE_TEXTO_MAX);
}

/** Uma linha do .jsonl → mensagem (o mesmo filtro do backend), ou null. */
export function mensagemDoSuporte(linha: string): SuporteMensagem | null {
  let o: Record<string, unknown>;
  try { const v = JSON.parse(linha) as unknown; if (v === null || typeof v !== "object") return null; o = v as Record<string, unknown>; } catch { return null; }
  if (o["v"] !== 1) return null;
  const { id, conv, texto, em, sessao } = o;
  if (typeof id !== "string" || !SUPORTE_ID_RE.test(id)) return null;
  if (typeof conv !== "string" || !SUPORTE_CONV_RE.test(conv)) return null;
  if (typeof texto !== "string" || texto.trim() === "") return null;
  if (typeof em !== "string" || Number.isNaN(Date.parse(em))) return null;
  return {
    id, conv, via: o["via"] === "mcp" ? "mcp" : "admin", texto: texto.slice(0, SUPORTE_TEXTO_MAX), em,
    ...(typeof sessao === "string" && SUPORTE_CONV_RE.test(sessao) ? { sessao } : {}),
  };
}

/** O .jsonl e os recibos → mensagens com o estado de entrega, sem id repetido, na ordem do arquivo. */
export function lerCaixaDoSuporte(jsonl: string, recibosJson: string): SuporteMensagem[] {
  let recibos: Record<string, unknown> = {};
  try { const v = JSON.parse(recibosJson) as unknown; if (v !== null && typeof v === "object" && !Array.isArray(v)) recibos = v as Record<string, unknown>; } catch { /* sem recibos */ }
  const vistas = new Set<string>(); const out: SuporteMensagem[] = [];
  for (const linha of jsonl.split("\n")) {
    if (linha.trim() === "") continue;
    const m = mensagemDoSuporte(linha);
    if (m === null || vistas.has(m.id)) continue;
    vistas.add(m.id);
    const r = recibos[m.id];
    out.push(typeof r === "string" ? { ...m, entregueEm: r } : m);
  }
  return out;
}

/** A linha nova (JSON numa linha) que o admin acrescenta. */
export function linhaDoSuporte(m: Omit<SuporteMensagem, "entregueEm">): string {
  return JSON.stringify({ v: 1, id: m.id, conv: m.conv, ...(m.sessao === undefined ? {} : { sessao: m.sessao }), via: m.via, texto: m.texto, em: m.em });
}

/** Script que acrescenta a linha (base64 pela linha de comando: o texto nunca passa pelo shell como código). */
export function anexarSuporteSh(linha: string): string {
  const b64 = Buffer.from(`${linha}\n`, "utf8").toString("base64");
  return `set -e\numask 077\nmkdir -p "$HOME/.local/share/meu-bot"\nprintf '%s' '${b64}' | base64 -d >> "${SUPORTE_MSGS_ARQ}"\n`;
}

/**
 * Sessão do Claude Code → conversa do app, pelo mapa do backend ({entries: {"<perfil>:<conv>": {sessionId}}}).
 * null = o mapa já esqueceu a sessão (ou nunca a teve).
 */
export function convDaSessao(mapaJson: string, sessionId: string): string | null {
  let entries: unknown;
  try { entries = (JSON.parse(mapaJson) as { entries?: unknown }).entries; } catch { return null; }
  if (entries === null || typeof entries !== "object") return null;
  for (const [chave, e] of Object.entries(entries as Record<string, unknown>)) {
    if (e === null || typeof e !== "object" || (e as { sessionId?: unknown }).sessionId !== sessionId) continue;
    const conv = chave.slice(chave.indexOf(":") + 1);
    if (chave.includes(":") && SUPORTE_CONV_RE.test(conv)) return conv;
  }
  return null;
}

/** As do espelho de uma conversa: as que saíram desta sessão ou caíram na conversa dela. */
export const doSuporteNaConversa = (todas: readonly SuporteMensagem[], sessionId: string, conv: string | null): SuporteMensagem[] =>
  todas.filter((m) => m.sessao === sessionId || (conv !== null && m.conv === conv));

/** Nota que vai ao agente no próximo turno da pessoa, para ele saber o que o suporte disse. */
export const notaDoSuporte = (texto: string): string => `[O ${SUPORTE_ROTULO} (equipe do meu-bot) escreveu para a pessoa nesta conversa: "${texto}". Leve em conta ao responder.]`;

/** Resposta do backend (GET /v1/meu-bot/suporte-mensagens) → mensagens válidas. */
export function mensagensDaResposta(r: unknown): SuporteMensagem[] {
  const lista = (r as { mensagens?: unknown } | null)?.mensagens;
  if (!Array.isArray(lista)) return [];
  return lista.map((m) => mensagemDoSuporte(JSON.stringify({ v: 1, ...(m as object) }))).filter((m): m is SuporteMensagem => m !== null);
}
