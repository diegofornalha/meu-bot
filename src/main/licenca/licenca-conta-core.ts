/** A licença da conta numa máquina, a parte pura: quando o app deve pedir outra emissão. */
import { UUID_RE, type VerificacaoLicenca } from "../conta/licenca-assinada-core";

/** A licença da conta da pessoa para a máquina, assinada pela API (ao lado do licenca.json do admin). */
export const LICENCA_CONTA_PATH = "$HOME/.local/share/meu-bot/licenca-conta.json";
/** O id da máquina ({id: uuid}), a que a licença assinada é presa. */
export const MAQUINA_PATH = "$HOME/.local/share/meu-bot/maquina.json";
/** Um JSON lido da máquina por SSH; vazio ou quebrado vira null. */
export const jsonCru = (t: string | undefined): unknown => { try { return JSON.parse((t ?? "").trim() || "null"); } catch { return null; } };
/** O id do maquina.json; null se falta ou não é um uuid. */
export function idDaMaquinaDe(raw: unknown): string | null {
  const id = raw !== null && typeof raw === "object" ? (raw as { id?: unknown }).id : null;
  return typeof id === "string" && UUID_RE.test(id) ? id : null;
}

/**
 * Por que a conta recusou levar a licença à máquina (`POST /conta/maquinas` com 409, conta-api/src/rotas/maquinas.ts):
 * a máquina ainda usa a licença de outra conta, ou a conta já usa a licença em tantas máquinas quanto o plano cobre.
 * Outro status não é recusa de vaga: null.
 */
export function motivoDaRecusa(status: number, erro: string): "sem-vaga" | "outra-conta" | null {
  if (status !== 409) return null;
  return /licença de outra conta/i.test(erro) ? "outra-conta" : "sem-vaga";
}

/** A emissão vale 30 dias; com mais de 7 o app já pede outra, para a máquina nunca chegar perto do prazo. */
export const RENOVAR_APOS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Renova quando a licença gravada na máquina é DESTA conta e está velha (mais de 7 dias) ou já venceu. Arquivo de
 * outra conta (a máquina é usada por outra pessoa), mexido ou de outra máquina: não é o app desta conta que resolve.
 * Vencida não traz o payload conferido, então vale tentar: a API responde 404 se a máquina não é desta conta.
 */
export function deveRenovarLicenca(v: VerificacaoLicenca, contaId: string, now: number = Date.now(), agora = false): boolean {
  if (!v.ok) return v.motivo === "expirada";
  if (v.payload.conta.id !== contaId) return false;
  // `agora`: a pessoa mudou o plano (comprou um device) e pediu para conferir: reemite mesmo recém-emitida.
  return agora || now - Date.parse(v.payload.emitidaEm) > RENOVAR_APOS_MS;
}
/** O app confere a licença de uma máquina no máximo uma vez a cada tanto; `agora` (pedido da pessoa) não espera. */
export const ENTRE_CONFERENCIAS_MS = 6 * 60 * 60 * 1000;
export const conferidaHaPouco = (ultima: number | undefined, now: number, agora = false): boolean => !agora && ultima !== undefined && now - ultima < ENTRE_CONFERENCIAS_MS;

/** De quanto em quanto tempo o app repete à conta que a pessoa usa esta máquina (o console some com ela em 30 dias sem aviso). */
export const AVISAR_VISTA_APOS_MS = 6 * 60 * 60 * 1000;
/**
 * Avisa a conta que a máquina está em uso na primeira leitura da sessão, quando a origem do plano em vigor mudou
 * (a pessoa aplicou ou tirou a licença da conta: o console troca o selo na hora) e, fora isso, a cada 6 h.
 */
export function deveAvisarVista(ultimo: { em: number; origem: string } | undefined, origem: string, now: number = Date.now()): boolean {
  return ultimo === undefined || ultimo.origem !== origem || now - ultimo.em >= AVISAR_VISTA_APOS_MS;
}
/** Depois de um aviso que falhou (sem rede, máquina fora do ar), a próxima tentativa só daqui a 5 min, não a cada releitura da licença. */
export const AVISAR_VISTA_RECUO_MS = 5 * 60 * 1000;
/** O registro que `deveAvisarVista` lê depois de uma falha: como se o último aviso tivesse sido há (6 h - 5 min). */
export const vistaDepoisDaFalha = (origem: string, now: number = Date.now()): { em: number; origem: string } => ({ em: now - AVISAR_VISTA_APOS_MS + AVISAR_VISTA_RECUO_MS, origem });

/**
 * O id da máquina com uma tentativa a mais: o SSH às vezes não responde no segundo em que a janela abre. `ler` lança
 * quando não consegue; `esperar` é a pausa antes da segunda (5 s no app). Devolve o id, ou o erro da segunda tentativa.
 */
export async function idComUmaTentativaAMais(ler: () => Promise<string>, esperar: () => Promise<void>): Promise<string | Error> {
  try { return await ler(); } catch { /* tenta mais uma vez */ }
  await esperar();
  try { return await ler(); } catch (e) { return e instanceof Error ? e : new Error(String(e)); }
}
/** A linha do log quando o aviso fica para depois: "adiado", que não entra nos erros do diagnóstico (tenta de novo sozinho). */
export const linhaAvisoAdiado = (host: string, motivo: string): string => `${host}: aviso de máquina em uso adiado para daqui a 5 min (${motivo})`;
