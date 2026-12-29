/**
 * "Acesso pela web" (add-on meu-bot-acesso-web), a parte pura do servidor: o passe que abre a conexão, quem pode usar e
 * o formato do que passa pela sala. O servidor só repassa: o conteúdo (`d`) chega cifrado entre o navegador e o app
 * (src/shared/acesso-web-cripto.ts) e nunca é lido, gravado nem posto no log.
 */
import type { License } from "../tipos.js";
import { APP_RE, DEVICE_ID_RE } from "../sessao-core.js";

export const ADDON_ACESSO_WEB = "meu-bot-acesso-web";
/** O subprotocolo do WebSocket. O passe vai ao lado dele (`passe.<jwt>`), nunca na URL, que fica em log. */
export const PROTOCOLO = "meu-bot-remoto.v1";
export const PASSE_TTL_S = 60;
/** Um pacote inteiro, em caracteres: o app quebra o que for maior. */
export const PACOTE_MAX = 65_536;
export const NAVEGADORES_MAX = 5;
/** Pacotes por minuto de cada ponta. O computador manda a resposta ao vivo em blocos, para até NAVEGADORES_MAX. */
export const PACOTES_POR_MIN = { computador: 1500, navegador: 120 } as const;
/** De quanto em quanto tempo a sala confere de novo a conta, o computador e a assinatura. */
export const CONFERIR_MS = 10 * 60_000;
/** Um navegador conectado há mais do que isto pede outro passe (e o login de novo, se ele venceu). */
export const NAVEGADOR_MAX_MS = 12 * 3_600_000;

/** Códigos de fechamento, para a ponta saber se tenta de novo (4000 e 4008) ou se para (4003). */
export const FECHOU = { trocado: 4000, semAcesso: 4003, demais: 4008, formato: 4009 } as const;

export type Papel = "computador" | "navegador";
export interface PedidoPasse { device: string; app: string; papel: Papel }
export function validaPedidoPasse(raw: unknown): PedidoPasse | { erro: string } {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return { erro: "corpo inválido" };
  const r = raw as Record<string, unknown>;
  if (typeof r["device"] !== "string" || !DEVICE_ID_RE.test(r["device"])) return { erro: "computador fora do formato" };
  if (typeof r["app"] !== "string" || !APP_RE.test(r["app"])) return { erro: "app fora do formato" };
  if (r["papel"] !== "computador" && r["papel"] !== "navegador") return { erro: "papel fora do formato" };
  return { device: r["device"], app: r["app"], papel: r["papel"] };
}

/** O que o computador conta à auditoria da conta: só o que aconteceu e o nome do navegador, nunca conversa. */
export const ACOES = ["ligado", "desligado", "navegador-aprovado", "navegador-removido"] as const;
export interface Acontecido { device: string; app: string; acao: (typeof ACOES)[number]; navegador: string | null }
export function validaAcontecido(raw: unknown): Acontecido | { erro: string } {
  const p = validaPedidoPasse(raw !== null && typeof raw === "object" ? { ...raw, papel: "computador" } : raw);
  if ("erro" in p) return p;
  const r = raw as Record<string, unknown>, acao = ACOES.find((a) => a === r["acao"]), n = r["navegador"] ?? null;
  if (acao === undefined) return { erro: "ação fora da lista" };
  if (n !== null && (typeof n !== "string" || !/^[\p{L}\p{N} ._()-]{1,40}$/u.test(n))) return { erro: "navegador fora do formato" };
  return { device: p.device, app: p.app, acao, navegador: n };
}

/** O estado de cada app de um computador, como a sala conta à página. */
export interface AppNaSala { app: string; noAr: boolean; vistoEm: number | null }

/** O que o passe carrega. Sem `sub` nem `sid` de propósito: assim ele não serve de token de acesso em `autenticar`. */
export interface Passe { conta: string; device: string; app: string; papel: Papel; jti: string; exp: number }
const TIPO = "remoto-v1";
export const claimsDoPasse = (p: Omit<Passe, "exp">, agoraS: number): Record<string, unknown> =>
  ({ typ: TIPO, conta: p.conta, device: p.device, app: p.app, papel: p.papel, jti: p.jti, iat: agoraS, exp: agoraS + PASSE_TTL_S });
/** Lê claims já verificadas (`verificarJwt`); um token de acesso comum não passa por passe. */
export function lerPasse(c: Record<string, unknown> | null): Passe | null {
  if (c === null || c["typ"] !== TIPO || typeof c["conta"] !== "string" || typeof c["jti"] !== "string" || typeof c["exp"] !== "number") return null;
  const p = validaPedidoPasse(c);
  return "erro" in p ? null : { ...p, conta: c["conta"], jti: c["jti"], exp: c["exp"] };
}
/** O passe que veio no `Sec-WebSocket-Protocol`; null se o protocolo não é o nosso. */
export function passeDoCabecalho(h: string | null): string | null {
  const partes = (h ?? "").split(",").map((x) => x.trim());
  if (!partes.includes(PROTOCOLO)) return null;
  const m = partes.map((x) => /^passe\.([A-Za-z0-9_.-]{20,2048})$/.exec(x)).find((x) => x !== null);
  return m?.[1] ?? null;
}

/** Super admin sempre; os outros, só com o adicional em dia. O Pro não inclui (decisão do dono, 29 dez 2026). */
export function podeUsar(l: Pick<License, "status" | "expiresAt" | "produtos">, superAdmin: boolean, agoraMs: number): boolean {
  if (superAdmin) return true;
  if (l.status === "expired" || (l.expiresAt !== null && !(Date.parse(l.expiresAt) > agoraMs))) return false;
  return l.produtos.includes(ADDON_ACESSO_WEB);
}

const ID_RE = /^[a-f0-9-]{36}$/;
const obj = (texto: string): Record<string, unknown> | null => {
  try { const j: unknown = JSON.parse(texto); return j !== null && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null; } catch { return null; }
};
const DADO_RE = /^[A-Za-z0-9_.-]+$/;
/** O navegador só manda `{d}`: quem é o destinatário, a sala decide. */
export function doNavegador(texto: string): { d: string } | null {
  const j = obj(texto);
  return j !== null && typeof j["d"] === "string" && DADO_RE.test(j["d"]) ? { d: j["d"] } : null;
}
/** O computador manda `{para, d}` a um navegador, ou `{fechar}` para derrubar um. */
export function doComputador(texto: string): { para: string; d: string } | { fechar: string } | null {
  const j = obj(texto);
  if (j === null) return null;
  if (typeof j["fechar"] === "string") return ID_RE.test(j["fechar"]) ? { fechar: j["fechar"] } : null;
  return typeof j["para"] === "string" && ID_RE.test(j["para"]) && typeof j["d"] === "string" && DADO_RE.test(j["d"]) ? { para: j["para"], d: j["d"] } : null;
}

/** Conta os pacotes de uma conexão por minuto; true = ainda cabe. */
export class Contador {
  #desde = 0; #n = 0;
  constructor(private readonly teto: number) {}
  cabe(agoraMs: number): boolean {
    if (agoraMs - this.#desde >= 60_000) { this.#desde = agoraMs; this.#n = 0; }
    this.#n += 1;
    return this.#n <= this.teto;
  }
}
