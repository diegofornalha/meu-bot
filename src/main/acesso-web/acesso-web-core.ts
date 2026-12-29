/**
 * "Acesso pela web", a parte pura do app: o que o celular pode pedir (lista fechada), os navegadores aprovados e os
 * sinais ao vivo que saem. Não passa pelo controle externo (MCP) de propósito: ele alcança terminal, tela e arquivos.
 */
import { publicaValida } from "../../shared/acesso-web-cripto";
import type { AoEncerrar } from "../../shared/ipc";

export const TEXTO_MAX = 100_000;
export const NAVEGADORES_GUARDADOS_MAX = 20;
/** Quanto a pessoa tem para aprovar um navegador novo no computador. */
export const APROVAR_MS = 5 * 60_000;

/**
 * Quantos apertos de mão por hora podem ficar sem dar em um navegador já aprovado. Quem controla o servidor do meio vê o
 * código assim que o computador responde e pode desistir em silêncio; sem este teto, repetiria até sair o mesmo código
 * que está no celular. Passou do teto, navegador novo é recusado até a hora virar; os aprovados seguem entrando.
 */
export const APERTOS_NOVOS_POR_HORA = 10;
/** Acima disto numa hora, nem responde: só um servidor hostil chega aqui. */
export const APERTOS_POR_HORA_MAX = 500;
/** Do primeiro pacote à apresentação. Sem prazo, daria para guardar apertos e usar um depois de a hora virar. */
export const APERTO_MS = 60_000;
export interface Tentativa { quando: number }
export class TetoDeApertos {
  #gastas: Tentativa[] = [];
  #valendo(agoraMs: number): Tentativa[] { return (this.#gastas = this.#gastas.filter((t) => agoraMs - t.quando < 3_600_000)); }
  /** Conta antes de responder: desistir no meio também gasta. null = não responda. */
  gastar(agoraMs: number): Tentativa | null {
    if (this.#valendo(agoraMs).length >= APERTOS_POR_HORA_MAX) return null;
    const t = { quando: agoraMs };
    this.#gastas.push(t);
    return t;
  }
  /** Era um navegador aprovado: sai só a tentativa dele. As dos outros ficam, por mais que ele religue. */
  devolver(t: Tentativa | null): void { this.#gastas = this.#gastas.filter((x) => x !== t); }
  aceitaNovo(agoraMs: number): boolean { return this.#valendo(agoraMs).length <= APERTOS_NOVOS_POR_HORA; }
}

export type Pedido =
  | { id: number; c: "listar" }
  | { id: number; c: "ler"; conversa: string; ultimas: number }
  | { id: number; c: "enviar"; conversa: string; texto: string }
  | { id: number; c: "criar"; maquina: string }
  | { id: number; c: "parar"; conversa: string }
  | { id: number; c: "apagar"; conversa: string };

const objeto = (texto: string): Record<string, unknown> | null => {
  try { const j: unknown = JSON.parse(texto); return j !== null && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null; } catch { return null; }
};
const curto = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;

/** Um pedido do celular; null = fora da lista ou do formato (e nada roda). */
export function lerPedido(texto: string): Pedido | null {
  const j = objeto(texto);
  if (j === null) return null;
  const id = j["id"];
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 0) return null;
  switch (j["c"]) {
    case "listar": return { id, c: "listar" };
    case "ler": {
      if (!curto(j["conversa"])) return null;
      const n = j["ultimas"];
      return { id, c: "ler", conversa: j["conversa"], ultimas: typeof n === "number" && Number.isInteger(n) && n > 0 ? Math.min(n, 100) : 20 };
    }
    case "enviar": {
      const t = typeof j["texto"] === "string" ? j["texto"].trim() : "";
      return curto(j["conversa"]) && t !== "" && t.length <= TEXTO_MAX ? { id, c: "enviar", conversa: j["conversa"], texto: t } : null;
    }
    case "criar": return curto(j["maquina"]) ? { id, c: "criar", maquina: j["maquina"] } : null;
    case "parar": return curto(j["conversa"]) ? { id, c: "parar", conversa: j["conversa"] } : null;
    case "apagar": return curto(j["conversa"]) ? { id, c: "apagar", conversa: j["conversa"] } : null;
    default: return null;
  }
}

/** Quanto de conversa vai numa leitura, em caracteres: longe do teto da criptografia mesmo com acentos e escapes. */
export const LEITURA_MAX = 300_000;
export interface MensagemDoCelular { indice: number; de: "pessoa" | "agente"; texto: string }
/** As últimas mensagens, das mais novas para as mais antigas até caber. Uma sozinha maior que o teto vai cortada, e diz isso. */
export function mensagensParaOCelular(ms: readonly { role: string; content: string }[], ultimas: number): MensagemDoCelular[] {
  const r: MensagemDoCelular[] = [];
  let sobra = LEITURA_MAX;
  for (let i = ms.length - 1; i >= 0 && r.length < ultimas; i--) {
    const m = ms[i]!, cabe = m.content.length <= sobra;
    if (!cabe && r.length > 0) break;
    r.unshift({ indice: i, de: m.role === "user" ? "pessoa" : "agente", texto: cabe ? m.content : `${m.content.slice(0, sobra)}\n\n(cortada: leia inteira no computador)` });
    sobra -= m.content.length;
  }
  return r;
}

/**
 * O nome vai para a pergunta "Permitir este navegador?", ao lado do código, e vem de fora: só passam os que a página sabe
 * escrever (remoto-core.js). Texto livre deixaria quem está no meio escrever ali o código que a pessoa espera ver.
 */
const NOME_ACEITO = /^(?:Safari|Chrome|Firefox|Edge|Opera|Samsung Internet|Navegador)(?: no (?:iPhone|iPad|Android|Mac|Windows|Linux))?$/;
/**
 * A apresentação do navegador; null = fora do formato. `novo` = ele não guarda a chave deste computador, e por isso precisa
 * da pergunta mesmo se já foi aprovado. `pediu` = a pessoa tocou em "Pedir acesso": sem o toque, nada aparece no computador.
 */
export function lerOla(texto: string): { nome: string; novo: boolean; pediu: boolean } | null {
  const j = objeto(texto);
  if (j === null || j["c"] !== "ola" || typeof j["nome"] !== "string") return null;
  return { nome: NOME_ACEITO.test(j["nome"]) ? j["nome"] : "Navegador", novo: j["novo"] === true, pediu: j["pediu"] === true };
}

export interface NavegadorAprovado { chave: string; nome: string; aprovadoEm: string; vistoEm: string }
/** A lista gravada; entrada fora do formato some, nunca vira acesso. */
export function lerNavegadores(raw: unknown): NavegadorAprovado[] {
  if (!Array.isArray(raw)) return [];
  const data = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
  const ok = (v: unknown): v is NavegadorAprovado => {
    const n = v as Partial<NavegadorAprovado> | null;
    return n !== null && typeof n === "object" && publicaValida(n.chave) && typeof n.nome === "string" && n.nome.length <= 40 && data(n.aprovadoEm) && data(n.vistoEm);
  };
  return raw.filter(ok).slice(0, NAVEGADORES_GUARDADOS_MAX).map((n) => ({ chave: n.chave, nome: n.nome, aprovadoEm: n.aprovadoEm, vistoEm: n.vistoEm }));
}
/** Guarda (ou atualiza) um aprovado; cheia a lista, sai o que ninguém usa há mais tempo. */
export function comNavegador(lista: readonly NavegadorAprovado[], n: NavegadorAprovado): NavegadorAprovado[] {
  return [n, ...lista.filter((x) => x.chave !== n.chave)].sort((a, b) => Date.parse(b.vistoEm) - Date.parse(a.vistoEm)).slice(0, NAVEGADORES_GUARDADOS_MAX);
}

/** O que o app guarda: de qual conta é, a chave de ligar (vem desligada), os navegadores aprovados, "Manter acordado" e o que fazer ao encerrar. */
export interface Guardado { conta: string | null; ligado: boolean; navegadores: NavegadorAprovado[]; acordado: boolean; encerrar: AoEncerrar }
export const GUARDADO_VAZIO: Guardado = { conta: null, ligado: false, navegadores: [], acordado: true, encerrar: "fundo" };
/** De fábrica, encerrar o app deixa o acesso em segundo plano (decisão do dono, 29 dez 2026). */
export const lerAoEncerrar = (v: unknown): AoEncerrar => (v === "perguntar" || v === "tudo" ? v : "fundo");
export function lerGuardado(raw: unknown): Guardado {
  const j = raw as { conta?: unknown; ligado?: unknown; navegadores?: unknown; acordado?: unknown; encerrar?: unknown } | null;
  // Arquivo da staging.12 (sem `encerrar`): "perguntar" e dormir eram o padrão, e não uma escolha. Valem os de agora.
  // Sem o dono não há como saber de quem é: não vale.
  return j === null || typeof j !== "object" || typeof j.conta !== "string" ? GUARDADO_VAZIO
    : { conta: j.conta, ligado: j.ligado === true, navegadores: lerNavegadores(j.navegadores), acordado: j.encerrar === undefined || j.acordado !== false, encerrar: lerAoEncerrar(j.encerrar) };
}
/** Segurar o sono do computador: só com o acesso no ar e na tomada, para não gastar a bateria de ninguém. */
export const deveFicarAcordado = (e: { noAr: boolean; acordado: boolean; naTomada: boolean }): boolean => e.noAr && e.acordado && e.naTomada;
/** O que fazer quando a pessoa encerra o app. O sistema desligando ou saindo da conta do Mac nunca espera por uma pergunta. */
export function decidirSaida(e: { noAr: boolean; aoEncerrar: AoEncerrar; sistemaSaindo: boolean }): "sair" | "fundo" | "perguntar" {
  if (!e.noAr || e.sistemaSaindo || e.aoEncerrar === "tudo") return "sair";
  return e.aoEncerrar;
}
/** "123 456": mais fácil de comparar nas duas telas. */
export const codigoLegivel = (c: string): string => `${c.slice(0, 3)} ${c.slice(3)}`;

/** Um sinal da conversa, como o celular recebe. */
export type AoVivo = { conversa: string } & ({ s: "inicio" } | { s: "texto"; texto: string } | { s: "aviso"; texto: string } | { s: "erro"; texto: string } | { s: "fim"; motivo: string | null });
/** O turno espera uma resposta que só o app do computador consegue dar: o celular diz isso em vez de parecer travado. */
export const AVISO_DA_PERGUNTA = "O agente fez uma pergunta com opções e espera a resposta. Responda no meu-bot do computador para ele continuar.";
/** Dos sinais que as janelas recebem, só os da resposta saem; estado da máquina, conta e arquivos ficam. */
export function sinalAoVivo(canal: string, dados: unknown): AoVivo | null {
  const d = dados as Record<string, unknown> | null, conversa = d?.["conversationId"];
  if (d === null || typeof conversa !== "string") return null;
  const t = (v: unknown): string => (typeof v === "string" ? v : "");
  switch (canal) {
    case "chat:assistant-start": return { conversa, s: "inicio" };
    case "chat:delta": return { conversa, s: "texto", texto: t(d["text"]) };
    case "chat:notice": return { conversa, s: "aviso", texto: t(d["text"]) };
    case "chat:error": return { conversa, s: "erro", texto: t(d["message"]) };
    // Pergunta com opções (módulo Sugestões): o celular ainda não mostra o cartão; o aviso diz onde responder.
    case "chat:pergunta": return d["pergunta"] === null || d["pergunta"] === undefined ? null : { conversa, s: "aviso", texto: AVISO_DA_PERGUNTA };
    case "chat:done": return { conversa, s: "fim", motivo: typeof d["stopReason"] === "string" ? d["stopReason"] : null };
    default: return null;
  }
}

/** Quanto esperar para ligar de novo: dobra até 1 min, com um pouco de sorte para nem todos voltarem juntos. */
export const esperaMs = (tentativa: number, sorte: number): number => Math.round(Math.min(60_000, 2000 * 2 ** Math.min(tentativa, 5)) * (0.75 + sorte / 2));
/** Sem direito (assinatura, computador removido): tenta de novo só de vez em quando, para voltar sozinho se renovar. */
export const ESPERA_SEM_ACESSO_MS = 10 * 60_000;
