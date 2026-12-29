/**
 * O cartão de perguntas do agente (módulo Sugestões), a parte pura (testada em scripts/tests/perguntas-app.test.mjs):
 * o que a pessoa marcou em cada pergunta, o que falta para enviar, as respostas no formato que a máquina espera
 * (backend-colima/perguntas.js › montar). Quem desenha é conversa/perguntas.ts; o cartão do adicional, na página
 * Módulos, é o modulos/modulos-sugestoes-core.ts. Sem DOM.
 */
import type { PerguntaDoAgente, PerguntaItem, RespostaDaPergunta } from "../../shared/ipc";

/** O que a pessoa marcou numa pergunta: as opções (pelo índice), o "Outro…" e o que ela escreveu nele. */
export interface Marca { opcoes: number[]; outro: boolean; texto: string }
/** O cartão na tela: de qual pedido ele é (id), em que pergunta a pessoa está e o que já marcou em cada uma. */
export interface EstadoDoCartao { id: string; atual: number; marcas: Marca[] }

/** O teto de uma resposta escrita (o mesmo do backend: MAX_RESPOSTA). */
export const MAX_TEXTO_DO_OUTRO = 2000;

export const novoCartao = (p: PerguntaDoAgente): EstadoDoCartao => ({ id: p.id, atual: 0, marcas: p.perguntas.map(() => ({ opcoes: [], outro: false, texto: "" })) });
/** O cartão da vez chegou (de novo): o que a pessoa já tinha marcado nele continua; cartão diferente começa limpo. */
export const estadoPara = (antes: EstadoDoCartao | undefined, p: PerguntaDoAgente): EstadoDoCartao =>
  (antes !== undefined && antes.id === p.id && antes.marcas.length === p.perguntas.length ? antes : novoCartao(p));

const trocar = (e: EstadoDoCartao, m: Marca): EstadoDoCartao => ({ ...e, marcas: e.marcas.map((x, k) => (k === e.atual ? m : x)) });

/** Clique (ou tecla) numa opção da pergunta atual: na escolha única ela fica sozinha; na múltipla, entra ou sai. */
export function marcarOpcao(e: EstadoDoCartao, item: PerguntaItem, opcao: number): EstadoDoCartao {
  const m = e.marcas[e.atual];
  if (m === undefined || !Number.isInteger(opcao) || opcao < 0 || opcao >= item.opcoes.length) return e;
  if (!item.multipla) return trocar(e, { ...m, opcoes: [opcao], outro: false });
  return trocar(e, { ...m, opcoes: m.opcoes.includes(opcao) ? m.opcoes.filter((x) => x !== opcao) : [...m.opcoes, opcao].sort((a, b) => a - b) });
}
/** "Outro…": na escolha única toma o lugar da opção marcada; na múltipla, entra ou sai. O texto escrito fica guardado. */
export function marcarOutro(e: EstadoDoCartao, item: PerguntaItem): EstadoDoCartao {
  const m = e.marcas[e.atual];
  if (m === undefined) return e;
  return trocar(e, item.multipla ? { ...m, outro: !m.outro } : { ...m, outro: true, opcoes: [] });
}
/** O que a pessoa escreve em "Outro…": escrever já marca (e, na escolha única, desmarca a opção). */
export function escreverOutro(e: EstadoDoCartao, item: PerguntaItem, texto: string): EstadoDoCartao {
  const m = e.marcas[e.atual];
  if (m === undefined) return e;
  const t = texto.slice(0, MAX_TEXTO_DO_OUTRO);
  return trocar(e, item.multipla ? { ...m, texto: t, outro: true } : { ...m, texto: t, outro: true, opcoes: [] });
}

/**
 * A resposta de uma pergunta como a máquina espera: o rótulo da opção ou o texto do "Outro…"; na múltipla escolha, a
 * lista (as opções na ordem em que aparecem, o texto por último, sem repetir). null = ainda falta responder.
 */
export function respostaDe(item: PerguntaItem, m: Marca | undefined): RespostaDaPergunta | null {
  if (m === undefined) return null;
  const escrito = m.outro ? m.texto.trim() : "";
  if (!item.multipla) {
    if (m.outro) return escrito === "" ? null : escrito;
    return item.opcoes[m.opcoes[0] ?? -1]?.rotulo ?? null;
  }
  const lista: string[] = [];
  for (const i of m.opcoes) { const r = item.opcoes[i]?.rotulo; if (r !== undefined && !lista.includes(r)) lista.push(r); }
  if (escrito !== "" && !lista.includes(escrito)) lista.push(escrito);
  return lista.length === 0 ? null : lista;
}
/** Todas as respostas, na ordem das perguntas; null = alguma ainda falta. */
export function respostasDoCartao(p: PerguntaDoAgente, e: EstadoDoCartao): RespostaDaPergunta[] | null {
  const out: RespostaDaPergunta[] = [];
  for (const [i, item] of p.perguntas.entries()) { const r = respostaDe(item, e.marcas[i]); if (r === null) return null; out.push(r); }
  return out;
}

/** O rodapé do cartão: onde a pessoa está, se dá para voltar, e o que o botão principal faz e se já pode. */
export interface PassoDoCartao { atual: number; total: number; /** "2 de 3"; vazio com uma pergunta só. */ posicao: string; anterior: boolean; principal: "proxima" | "enviar"; pode: boolean }
export function passoDoCartao(p: PerguntaDoAgente, e: EstadoDoCartao): PassoDoCartao {
  const total = p.perguntas.length, atual = Math.min(Math.max(e.atual, 0), total - 1), ultima = atual === total - 1;
  const item = p.perguntas[atual];
  const pode = ultima ? respostasDoCartao(p, e) !== null : item !== undefined && respostaDe(item, e.marcas[atual]) !== null;
  return { atual, total, posicao: total > 1 ? `${atual + 1} de ${total}` : "", anterior: atual > 0, principal: ultima ? "enviar" : "proxima", pode };
}
/** Anterior (-1) ou próxima (+1). A próxima só com a pergunta atual respondida: assim, na última, nada ficou para trás. */
export function andar(p: PerguntaDoAgente, e: EstadoDoCartao, passo: -1 | 1): EstadoDoCartao {
  const item = p.perguntas[e.atual];
  if (passo === 1 && (item === undefined || respostaDe(item, e.marcas[e.atual]) === null)) return e;
  const atual = Math.min(Math.max(e.atual + passo, 0), p.perguntas.length - 1);
  return atual === e.atual ? e : { ...e, atual };
}

/** A tecla de atalho de uma opção: "1" a "9" pela ordem em que aparecem; "0" é o "Outro…". null = a tecla não é do cartão. */
export function opcaoDaTecla(tecla: string, opcoes: number): number | "outro" | null {
  if (tecla === "0") return "outro";
  if (!/^[1-9]$/.test(tecla)) return null;
  const i = Number(tecla) - 1;
  return i < opcoes ? i : null;
}

/** O texto da notificação quando a pergunta chega com a conversa fora da frente. */
export const avisoDaPergunta = (p: PerguntaDoAgente): string => `Pergunta para você: ${p.perguntas[0]?.pergunta ?? ""}`;
