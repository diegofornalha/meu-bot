/**
 * Cartão da conversa (o clique no título da aba que está na frente): as linhas que ele mostra, tiradas do que a
 * conversa já guarda. Puro (sem DOM), testado em scripts/tests/cartao-conversa-core.test.mjs. O molde é o cartão do
 * workspace do Conductor: rótulo à esquerda, valor à direita, e linha sem valor não aparece.
 */
import type { StoredConversationView } from "../../shared/ipc";
import type { NomeIcone } from "./icones.js";
import { fmtCustoUsd, fmtTokens, totalDeTokens } from "../../shared/uso-conversa.js";

export interface LinhaDoCartao {
  chave: "maquina" | "modo" | "criada" | "atividade" | "mensagens" | "tokens" | "custo" | "origem";
  icone: NomeIcone;
  rotulo: string;
  valor: string;
  /** O detalhe que não cabe na linha (data inteira, caminho, contagem por autor); vazio = sem dica. */
  dica: string;
  /** Explicação que a linha precisa ter à mão (o ⓘ ao lado do valor abre o balão); sem isso, só a dica. */
  info?: { titulo: string; texto: string };
}

/** O aviso que acompanha o custo, como o do Conductor: o número é uma estimativa a preço de API, não a fatura. */
export const AVISO_DO_CUSTO = "É quanto o Claude Code calcula que esta conversa gastou, a preço de API. Serve para comparar conversas e ver qual pesa mais; não é a fatura, principalmente em conta por assinatura.";

const MIN = 60_000, HORA = 60 * MIN, DIA = 24 * HORA;
const inicioDoDia = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;

/** "agora", "há 26 min", "há 3 h", "ontem", "há 5 dias" e, de um mês em diante, a data. Data inválida = vazio. */
export function tempoRelativo(iso: string, agora: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const passou = agora.getTime() - d.getTime();
  if (passou < MIN) return "agora";
  if (passou < HORA) return `há ${Math.floor(passou / MIN)} min`;
  const dias = Math.round((inicioDoDia(agora) - inicioDoDia(d)) / DIA);
  if (dias === 0 || passou < 6 * HORA) return `há ${Math.floor(passou / HORA)} h`;
  if (dias === 1) return "ontem";
  if (dias < 30) return `há ${dias} dias`;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** A data inteira, para a dica da linha ("29 de dezembro de 2026 às 01:05"). */
export function dataCompleta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

export interface OpcoesDoCartao {
  /** O nome da máquina como a janela mostra (o apelido do seletor quando há). */
  rotuloDaMaquina: string;
  agora?: Date;
  /** O título de outra conversa pelo id (a de onde esta foi ramificada); undefined = não está mais na lista. */
  tituloDe?: (id: string) => string | undefined;
  /** O app mostra o custo estimado (ficha `custoNaConversa`); sem isso, só os tokens. */
  custo?: boolean;
}

/** As linhas do cartão, na ordem em que aparecem. */
export function linhasDoCartao(view: StoredConversationView, opcoes: OpcoesDoCartao): LinhaDoCartao[] {
  const agora = opcoes.agora ?? new Date();
  const linhas: LinhaDoCartao[] = [];
  if (opcoes.rotuloDaMaquina !== "") linhas.push({ chave: "maquina", icone: "server", rotulo: "Máquina", valor: opcoes.rotuloDaMaquina, dica: view.host === opcoes.rotuloDaMaquina ? "" : view.host });
  linhas.push({ chave: "modo", icone: "bot", rotulo: "Modo", valor: view.model, dica: "Como o seu bot trabalha nesta conversa" });
  const criada = tempoRelativo(view.createdAt, agora);
  if (criada !== "") linhas.push({ chave: "criada", icone: "history", rotulo: "Criada", valor: criada, dica: dataCompleta(view.createdAt) });
  // Conversa que nunca andou depois de criada repetiria a linha de cima.
  const parada = Math.abs(new Date(view.updatedAt).getTime() - new Date(view.createdAt).getTime()) < MIN;
  const atividade = parada ? "" : tempoRelativo(view.updatedAt, agora);
  if (atividade !== "") linhas.push({ chave: "atividade", icone: "circle-dot", rotulo: "Última atividade", valor: atividade, dica: dataCompleta(view.updatedAt) });
  if (view.messages.length > 0) {
    const suas = view.messages.filter((m) => m.role === "user").length;
    linhas.push({ chave: "mensagens", icone: "message-square", rotulo: "Mensagens", valor: String(view.messages.length), dica: `${plural(suas, "sua", "suas")} e ${plural(view.messages.length - suas, "do bot", "do bot")}` });
  }
  if (view.uso !== undefined) {
    const u = view.uso;
    const partes = [`${fmtTokens(u.entrada)} de entrada`, `${fmtTokens(u.saida)} de saída`, ...(u.cache > 0 ? [`${fmtTokens(u.cache)} de cache`] : [])];
    linhas.push({ chave: "tokens", icone: "cpu", rotulo: "Tokens", valor: fmtTokens(totalDeTokens(u)), dica: `${partes.slice(0, -1).join(", ")} e ${partes.at(-1) ?? ""}, em ${plural(u.turnos, "resposta", "respostas")}` });
    if (opcoes.custo === true && u.custoUsd > 0) linhas.push({ chave: "custo", icone: "diamond", rotulo: "Custo estimado", valor: fmtCustoUsd(u.custoUsd), dica: "", info: { titulo: "Custo estimado da conversa", texto: AVISO_DO_CUSTO } });
  }
  if (view.fromWhatsapp !== undefined) {
    const w = view.fromWhatsapp;
    linhas.push({ chave: "origem", icone: "message-circle", rotulo: "Origem", valor: `WhatsApp · ${w.name}`, dica: `Trazida do WhatsApp: ${plural(w.count, "mensagem", "mensagens")} até ${dataCompleta(w.until)}` });
  } else if (view.branchedFrom !== undefined) {
    const de = opcoes.tituloDe?.(view.branchedFrom.id);
    linhas.push({ chave: "origem", icone: "arrow-right-left", rotulo: "Origem", valor: de === undefined ? "Ramificada de outra conversa" : `Ramificada de ${de}`, dica: `A partir da mensagem ${view.branchedFrom.index + 1}` });
  }
  return linhas;
}

/** O começo do id da sessão do Claude Code, para a linha do rodapé (o inteiro vai na dica e no "Copiar ID"). */
export const sessaoCurta = (sessionId: string): string => (sessionId.length > 8 ? `${sessionId.slice(0, 8)}…` : sessionId);

/** Depois de abrir, o cartão ignora o resto de um duplo clique por este tempo (o segundo clique cairia fora dele e o fecharia). */
export const FOLGA_DO_DUPLO_CLIQUE_MS = 400;
/** O clique fora fecha o cartão? Não, se ele acabou de abrir: é a cauda do duplo clique de quem renomeava assim. */
export const cliqueForaFecha = (abertoHaMs: number): boolean => abertoHaMs >= FOLGA_DO_DUPLO_CLIQUE_MS;

/** Um retângulo na página (o que getBoundingClientRect devolve). */
export interface Retangulo { left: number; top: number; right: number; bottom: number }
/**
 * Onde o menu do ⋯ abre, com o cartão aberto por trás: ao lado do cartão, na altura do botão, para não cobrir as
 * linhas dele. Na folha do Duo fechado o cartão ocupa a largura toda e não há lado: o menu desce do próprio botão.
 */
export function pontoDoMenuDoCartao(cartao: Retangulo, botao: Retangulo, folha: boolean): { x: number; y: number } {
  return folha ? { x: Math.round(botao.left), y: Math.round(botao.bottom + 4) } : { x: Math.round(cartao.right + 6), y: Math.round(botao.top) };
}
