/**
 * Perguntas com opções para clicar (módulo Sugestões, add-on `meu-bot-sugestoes`): o que o app e o backend da máquina
 * combinam. O backend só deixa o agente perguntar pelo cartão quando o turno traz o cabeçalho
 * (backend-colima/perguntas.js), e o app só o manda para quem tem o direito (main/conversa/perguntas.ts). A pergunta
 * chega no stream do turno (`x_meu_bot.pergunta`) e a resposta volta por POST /v1/meu-bot/pergunta.
 *
 * No código o mecanismo se chama "perguntas": "sugestões" já é o modo do WhatsApp em que o agente sugere a resposta.
 * Só o produto e o módulo levam o nome Sugestões. Sem DOM nem Node: vale no main e na janela, com teste.
 */
import type { PerguntaDoAgente, PerguntaItem, RespostaDaPergunta } from "./ipc/conversa";

/** O adicional (ADDONS, main/app/variant-core.ts): o direito é da conta, e o Pro não o inclui. */
export const ADDON_SUGESTOES = "meu-bot-sugestoes";
/** O endereço dele no Marketplace. */
export const SLUG_SUGESTOES = "sugestoes";
/** O módulo de repositório que a pessoa instala e liga em cada máquina (o `id` do modulos.json dele). */
export const MODULO_SUGESTOES = "sugestoes";
/** O repositório do módulo: é ele que liga o recurso em cada máquina (o add-on é só o direito). */
export const REPO_SUGESTOES = "https://github.com/meu-bot-modulos/meu-bot-sugestoes";
/** O app sabe desenhar o cartão e a conta tem o direito: o backend lê "1". */
export const CABECALHO_PERGUNTAS = "X-Meu-Bot-Perguntas";

/** Os mesmos tetos do backend (perguntas.js): o que passa deles não é desenhado. */
const MAX_PERGUNTAS = 6;
const MAX_OPCOES = 8;
const MAX_PERGUNTA = 2000;
const MAX_ROTULO = 300;
const MAX_DESCRICAO = 1000;
const MAX_CABECALHO = 60;
const MAX_RESPOSTA = 2000;
const MAX_ESCOLHAS = 12;
const ID_RE = /^[0-9a-f]{8,64}$/;

const texto = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() !== "" && v.length <= max ? v : null);
const curto = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

function lerItem(q: unknown): PerguntaItem | null {
  if (q === null || typeof q !== "object") return null;
  const o = q as { pergunta?: unknown; cabecalho?: unknown; opcoes?: unknown; multipla?: unknown };
  const pergunta = texto(o.pergunta, MAX_PERGUNTA);
  if (pergunta === null || !Array.isArray(o.opcoes) || o.opcoes.length < 1 || o.opcoes.length > MAX_OPCOES) return null;
  const opcoes: PerguntaItem["opcoes"] = [];
  for (const x of o.opcoes as unknown[]) {
    if (x === null || typeof x !== "object") return null;
    const rotulo = texto((x as { rotulo?: unknown }).rotulo, MAX_ROTULO);
    if (rotulo === null || opcoes.some((y) => y.rotulo === rotulo)) return null;
    opcoes.push({ rotulo, descricao: curto((x as { descricao?: unknown }).descricao, MAX_DESCRICAO) });
  }
  return { pergunta, cabecalho: curto(o.cabecalho, MAX_CABECALHO), opcoes, multipla: o.multipla === true };
}

/** O que o backend mandou em `x_meu_bot.pergunta`: um cartão novo, o fim de um (já não espera resposta), ou nada que se entenda. */
export type PerguntaDoStream = { tipo: "nova"; pergunta: PerguntaDoAgente } | { tipo: "fim"; id: string } | null;

export function lerPerguntaDoStream(x: unknown): PerguntaDoStream {
  if (x === null || typeof x !== "object") return null;
  const o = x as { id?: unknown; fim?: unknown; perguntas?: unknown };
  if (typeof o.id !== "string" || !ID_RE.test(o.id)) return null;
  if (o.fim === true) return { tipo: "fim", id: o.id };
  if (!Array.isArray(o.perguntas) || o.perguntas.length < 1 || o.perguntas.length > MAX_PERGUNTAS) return null;
  const perguntas: PerguntaItem[] = [];
  for (const q of o.perguntas as unknown[]) {
    const item = lerItem(q);
    if (item === null || perguntas.some((p) => p.pergunta === item.pergunta)) return null;
    perguntas.push(item);
  }
  return { tipo: "nova", pergunta: { id: o.id, perguntas } };
}

/**
 * As respostas que vieram da janela, conferidas no main antes de irem à máquina: uma por pergunta do cartão, na ordem,
 * cada uma um texto ou (na múltipla escolha) uma lista de textos. null = não é uma resposta para este cartão.
 */
export function lerRespostas(x: unknown, cartao: PerguntaDoAgente | null): RespostaDaPergunta[] | null {
  if (!Array.isArray(x) || cartao === null || x.length !== cartao.perguntas.length) return null;
  const txt = (v: unknown): v is string => texto(v, MAX_RESPOSTA) !== null;
  const out: RespostaDaPergunta[] = [];
  for (const r of x as unknown[]) {
    if (txt(r)) out.push(r);
    else if (Array.isArray(r) && r.length >= 1 && r.length <= MAX_ESCOLHAS && r.every(txt)) out.push([...(r as string[])]);
    else return null;
  }
  return out;
}

/**
 * Os cartões que esperam a pessoa, por conversa. O agente quase sempre pergunta um por vez; se vierem dois, o segundo
 * espera a vez. `chegou` e `acabou` devolvem o cartão da vez depois da mudança (null = nenhum): é o que a tela mostra.
 */
export interface FilaDePerguntas {
  chegou(conversa: string, pergunta: PerguntaDoAgente): PerguntaDoAgente;
  acabou(conversa: string, id: string): PerguntaDoAgente | null;
  /** O turno acabou: nada mais espera. Devolve se havia cartão na tela. */
  limpar(conversa: string): boolean;
  daVez(conversa: string): PerguntaDoAgente | null;
  /** O id é de um cartão que espera nesta conversa? (a resposta de outra conversa, ou atrasada, não passa) */
  espera(conversa: string, id: string): boolean;
}

export function criarFilaDePerguntas(): FilaDePerguntas {
  const filas = new Map<string, PerguntaDoAgente[]>();
  const daVez = (conversa: string): PerguntaDoAgente | null => filas.get(conversa)?.[0] ?? null;
  return {
    chegou(conversa, pergunta) {
      const fila = filas.get(conversa) ?? [];
      if (!fila.some((p) => p.id === pergunta.id)) fila.push(pergunta);
      filas.set(conversa, fila);
      return fila[0] ?? pergunta;
    },
    acabou(conversa, id) {
      const fila = (filas.get(conversa) ?? []).filter((p) => p.id !== id);
      if (fila.length === 0) filas.delete(conversa); else filas.set(conversa, fila);
      return daVez(conversa);
    },
    limpar: (conversa) => filas.delete(conversa),
    daVez,
    espera: (conversa, id) => (filas.get(conversa) ?? []).some((p) => p.id === id),
  };
}
