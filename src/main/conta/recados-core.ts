/**
 * Recados do meu-bot no app (parte pura, testada em scripts/tests/recados-core.test.mjs): lê a resposta de
 * `GET /conta/recados` da conta-api, decide quais ainda não viraram notificação neste computador e o que guardar.
 * O botão só passa com link https (a conta-api já filtra; aqui é a segunda trava, antes do shell.openExternal).
 */
import type { PreviaDoSegmento, RecadoApp, RecadoEnviado, RecadoEnvioResultado, RecadosDoAdmin } from "../../shared/ipc";

export type { RecadoApp };

/** Título da notificação e do cartão: o recado é do meu-bot, não de uma pessoa. */
export const RECADO_TITULO = "meu-bot";
export const RECADO_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TEXTO_MAX = 600, ROTULO_MAX = 30;
/** Quantos ids já notificados o app guarda (os mais novos). */
export const NOTIFICADOS_MAX = 200;

export function linkSeguro(u: unknown): u is string {
  if (typeof u !== "string" || u.length > 500) return false;
  try { const x = new URL(u); return x.protocol === "https:" && x.username === "" && x.password === ""; } catch { return false; }
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** A lista de recados da resposta; o que vier fora do formato fica de fora (lixo vira lista vazia). */
export function recadosDaResposta(corpo: unknown): RecadoApp[] {
  const lista = isObj(corpo) && Array.isArray(corpo["recados"]) ? corpo["recados"] : [];
  const out: RecadoApp[] = [];
  for (const r of lista) {
    if (!isObj(r) || typeof r["id"] !== "string" || !RECADO_ID_RE.test(r["id"])) continue;
    const texto = typeof r["texto"] === "string" ? r["texto"].trim().slice(0, TEXTO_MAX) : "";
    if (texto === "") continue;
    const b = r["botao"];
    const botao = isObj(b) && typeof b["rotulo"] === "string" && b["rotulo"].trim() !== "" && linkSeguro(b["url"]) ? { rotulo: b["rotulo"].trim().slice(0, ROTULO_MAX), url: b["url"] } : null;
    if (out.some((x) => x.id === r["id"])) continue;
    out.push({ id: r["id"], texto, botao });
  }
  return out;
}

/** Os recados que ainda não viraram notificação, e a lista de notificados para gravar (os de agora primeiro, com teto). */
export function novosRecados(lista: RecadoApp[], notificados: readonly string[]): { novos: RecadoApp[]; notificados: string[] } {
  const ja = new Set(notificados);
  const novos = lista.filter((r) => !ja.has(r.id));
  return { novos, notificados: [...new Set([...novos.map((r) => r.id), ...notificados])].slice(0, NOTIFICADOS_MAX) };
}

/** recados-notificados.json: a lista de ids; lixo vira lista vazia. */
export function lerNotificados(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && RECADO_ID_RE.test(x)).slice(0, NOTIFICADOS_MAX) : [];
}

/** O corpo da notificação: a primeira linha do texto, curta. */
export const corpoDaNotificacao = (texto: string): string => { const l = texto.split("\n").find((x) => x.trim() !== "") ?? texto; return l.length > 180 ? `${l.slice(0, 179)}…` : l; };

// ---- Admin (meu-bot-admin-gestao, janela Contas) ----

const erroDe = (status: number, corpo: unknown): string => {
  const e = isObj(corpo) && typeof corpo["erro"] === "string" ? corpo["erro"] : "";
  if (status === 0) return e !== "" ? e : "sem resposta da API da conta";
  return e !== "" ? e : `HTTP ${status}`;
};
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOuNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** `GET /admin/recados`: os enviados e os segmentos que a API conhece. */
export function parseRecadosDoAdmin(status: number, corpo: unknown): RecadosDoAdmin {
  if (status !== 200 || !isObj(corpo)) return { estado: "sem-resposta", motivo: erroDe(status, corpo) };
  const segmentos = (Array.isArray(corpo["segmentos"]) ? corpo["segmentos"] : []).filter(isObj).map((s) => ({ nome: str(s["nome"]), rotulo: str(s["rotulo"]) })).filter((s) => s.nome !== "");
  const recados: RecadoEnviado[] = [];
  for (const r of Array.isArray(corpo["recados"]) ? corpo["recados"] : []) {
    if (!isObj(r) || typeof r["id"] !== "string") continue;
    const a = isObj(r["alvo"]) ? r["alvo"] : {};
    const b = r["botao"];
    recados.push({
      id: r["id"], texto: str(r["texto"]),
      botao: isObj(b) && typeof b["rotulo"] === "string" && linkSeguro(b["url"]) ? { rotulo: b["rotulo"], url: b["url"] } : null,
      alvo: a["tipo"] === "conta" ? { tipo: "conta", conta: str(a["conta"]), email: strOuNull(a["email"]) } : { tipo: "segmento", segmento: str(a["segmento"]) },
      criadoPor: str(r["criadoPor"]), criadoEm: str(r["criadoEm"]), expiraEm: str(r["expiraEm"]), canceladoEm: strOuNull(r["canceladoEm"]),
      contas: num(r["contas"]), entregues: num(r["entregues"]), dispensados: num(r["dispensados"]), clicados: num(r["clicados"]),
    });
  }
  return { estado: "ok", segmentos, recados };
}

/** `GET /admin/recados/previa`: quantas contas um segmento pegaria agora. */
export function parsePreviaDoSegmento(status: number, corpo: unknown): PreviaDoSegmento {
  if (status !== 200 || !isObj(corpo)) return { estado: "sem-resposta", motivo: erroDe(status, corpo) };
  return { estado: "ok", rotulo: str(corpo["rotulo"]), recebem: num(corpo["recebem"]), noSegmento: num(corpo["noSegmento"]), recusaram: num(corpo["recusaram"]), travadas: num(corpo["travadas"]) };
}

/** `POST /admin/recados` e `POST /admin/recados/:id/cancelar`. */
export function parseEnvioDoRecado(status: number, corpo: unknown): RecadoEnvioResultado {
  if (status !== 200 || !isObj(corpo)) return { ok: false, erro: erroDe(status, corpo) };
  return { ok: true, contas: num(corpo["contas"]) };
}

