/**
 * Aba Claude Code Global, tabela "Usuários no global" (parte pura): quem pesa mais no limite das contas do root nos
 * últimos 7 dias. Com o intermediário que mede, a ordem é a do peso e cada linha diz a fatia do usuário e os tokens;
 * com o de antes, segue a ordem de nome e a contagem acumulada de chamadas.
 */
import type { CgEstado, CgUsuario } from "../../shared/ipc";

const COMPACTO = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
/** Quantidade de tokens para ler de relance: 950, 12 mil, 1,2 mi. */
export const tokensCurto = (n: number): string => COMPACTO.format(Math.max(0, Math.round(n))).replace(/\u00a0/g, " ");

/** Fatia de um peso no total, em texto: "42%", "menos de 1%" (usou, mas não chega a 1%) ou "—" (não usou). */
export function fatiaTexto(peso: number, total: number): string {
  if (!(peso > 0) || !(total > 0)) return "—";
  const p = (peso / total) * 100;
  return p < 1 ? "menos de 1%" : `${Math.round(p)}%`;
}

export interface CgLinhaDeUso {
  usuario: CgUsuario;
  /** Fatia do peso dos 7 dias sobre o total da máquina. */
  fatia: string;
  /** "saída 12 mil · entrada 3 mil · cache 1,2 mi", ou "—" sem uso medido. */
  tokens: string;
  /** Explicação dos tokens por extenso, para a dica da célula. */
  detalhe: string;
  pedidos: number;
  /** Vezes que recebeu o limite nos 7 dias. */
  limites: number;
  ultima: number | null;
}

/** As linhas da tabela com medição, da maior fatia para a menor (empate: nome). */
export function linhasDeUso(e: Pick<CgEstado, "usuarios" | "pesoSemana">): CgLinhaDeUso[] {
  const total = Math.max(e.pesoSemana, e.usuarios.reduce((t, u) => t + (u.semana?.peso ?? 0), 0));
  return e.usuarios
    .map((u): CgLinhaDeUso => {
      const s = u.semana;
      const usou = s !== null && s.pedidos > 0;
      const cache = s === null ? 0 : s.cacheLeitura + s.cacheEscrita;
      return {
        usuario: u,
        fatia: fatiaTexto(s?.peso ?? 0, total),
        tokens: !usou ? "—" : `saída ${tokensCurto(s.saida)} · entrada ${tokensCurto(s.entrada)} · cache ${tokensCurto(cache)}`,
        detalhe: !usou ? "" : `${s.saida.toLocaleString("pt-BR")} de saída, ${s.entrada.toLocaleString("pt-BR")} de entrada, ${s.cacheLeitura.toLocaleString("pt-BR")} lidos do cache e ${s.cacheEscrita.toLocaleString("pt-BR")} gravados nele`
          + (s.semLeitura > 0 ? `; ${s.semLeitura} ${s.semLeitura === 1 ? "conversa passou" : "conversas passaram"} sem dar para ler os tokens` : ""),
        pedidos: s?.pedidos ?? 0,
        limites: s?.limites ?? 0,
        ultima: s?.ultima ?? u.ultima,
      };
    })
    .sort((a, b) => (b.usuario.semana?.peso ?? 0) - (a.usuario.semana?.peso ?? 0) || a.usuario.nome.localeCompare(b.usuario.nome));
}

/** A frase acima da tabela. */
export function legendaDoUso(e: Pick<CgEstado, "medindo" | "pesoSemana">): string {
  if (!e.medindo) return "Este intermediário é de antes da medição por tokens: a tabela mostra só as chamadas acumuladas. Atualize o intermediário para ver quem pesa mais no limite. A atualização reinicia o serviço e corta as conversas em andamento de todos: combine o horário.";
  if (!(e.pesoSemana > 0)) return "Últimos 7 dias. Ainda não há uso medido: a contagem começa na primeira conversa depois de o intermediário ser atualizado.";
  return "Últimos 7 dias, de quem pesa mais para quem pesa menos. A fatia é uma estimativa: os tokens de cada conversa na proporção dos preços públicos da API (saída pesa mais que entrada, e modelo maior pesa mais). A Anthropic não publica a conta exata do limite da assinatura.";
}

/**
 * Claude Code Compartilhado, coluna "Conta própria" da tabela de usuários: a regra que a conta mandou para ele (paga e
 * precisa de conta, ou está em cortesia até a data) contra as contas que ele pôs no rodízio. `exigirConta` é o
 * interruptor da máquina: desligado, ninguém é barrado, e a célula diz isso.
 */
export function contaPropriaTexto(u: Pick<CgUsuario, "regra" | "contasSuas" | "contasValidas">, exigirConta: boolean, nowMs = Date.now()): { text: string; tone: "ok" | "bad" | "muted" } {
  const suas = u.contasSuas ?? 0, validas = u.contasValidas ?? 0;
  const tem = validas > 0 ? `${validas} no rodízio` : suas > 0 ? `${suas} fora do rodízio (login caiu ou desligada)` : null;
  const regra = u.regra ?? null;
  if (regra === null) return { text: tem ?? "—", tone: "muted" };
  if (regra.exige) {
    if (validas > 0) return { text: `em dia · ${tem}`, tone: "ok" };
    const falta = suas > 0 ? `sem conta válida · ${tem}` : "sem conta";
    return exigirConta ? { text: `${falta}: não conversa`, tone: "bad" } : { text: `${falta} (exigência desligada)`, tone: "muted" };
  }
  const ate = regra.cortesiaAte !== null ? Date.parse(regra.cortesiaAte) : NaN;
  const base = Number.isFinite(ate) && ate > nowMs ? `cortesia até ${new Date(ate).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}` : "dispensado";
  return { text: tem !== null ? `${base} · ${tem}` : base, tone: "muted" };
}

/**
 * Quem tira contas do rodízio pelo app nesta máquina: os que a conta marcou (a box do super admin, pelo provisionador;
 * o admin não muda daqui), os que o admin marcou na máquina (podem ser desmarcados) e quem ainda dá para marcar
 * (usuário no global, sem nenhuma das duas marcas). Em ordem de nome.
 */
export function quemTiraContas(e: Pick<CgEstado, "usuarios">): { marcados: { nome: string; origem: "conta" | "admin" }[]; candidatos: string[] } {
  const us = [...e.usuarios].sort((a, b) => a.nome.localeCompare(b.nome));
  return {
    marcados: us.filter((u) => u.tiraPelaConta === true || u.tiraPeloAdmin === true).map((u) => ({ nome: u.nome, origem: u.tiraPeloAdmin === true ? "admin" as const : "conta" as const })),
    candidatos: us.filter((u) => u.ligado && u.tiraPelaConta !== true && u.tiraPeloAdmin !== true).map((u) => u.nome),
  };
}
