/**
 * "Permitir suporte" (`POST /conta/devices/:id/suporte-remoto`): o app daquele computador conta por onde o suporte
 * chega ao controle dele — a máquina, a porta do túnel reverso lá (127.0.0.1) e um token só desta sessão — e até
 * quando. Puro: validação. O token é segredo de curta duração: só o admin lê, e vencido não sai mais.
 */
/** O suporte fica ligado no máximo 2 h (o app desliga sozinho; a conta não entrega depois disso). */
export const SUPORTE_MAX_MS = 2 * 3_600_000;
/** Folga para o relógio do computador adiantado. */
const FOLGA_MS = 5 * 60_000;
const APP_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MAQUINA_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;
export const TOKEN_SUPORTE_RE = /^[A-Za-z0-9_-]{32,128}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export interface PedidoSuporte { app: string; maquina: string; porta: number; token: string; expiraEm: string }

export function validaSuporte(raw: unknown, agoraMs = Date.now()): PedidoSuporte | { erro: string } {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return { erro: "corpo inválido" };
  const r = raw as Record<string, unknown>;
  if (typeof r["app"] !== "string" || !APP_RE.test(r["app"])) return { erro: "app fora do formato" };
  if (typeof r["maquina"] !== "string" || !MAQUINA_RE.test(r["maquina"])) return { erro: "máquina fora do formato" };
  const porta = r["porta"];
  if (typeof porta !== "number" || !Number.isInteger(porta) || porta < 1024 || porta > 65535) return { erro: "porta fora do formato" };
  if (typeof r["token"] !== "string" || !TOKEN_SUPORTE_RE.test(r["token"])) return { erro: "token fora do formato" };
  const expira = typeof r["expiraEm"] === "string" && ISO_RE.test(r["expiraEm"]) ? Date.parse(r["expiraEm"]) : NaN;
  if (!Number.isFinite(expira) || expira <= agoraMs) return { erro: "prazo fora do formato" };
  if (expira > agoraMs + SUPORTE_MAX_MS + FOLGA_MS) return { erro: "o suporte fica ligado no máximo 2 h" };
  return { app: r["app"], maquina: r["maquina"], porta, token: r["token"], expiraEm: new Date(expira).toISOString() };
}
