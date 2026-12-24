/**
 * Os avisos do fim da cortesia paga (decisão do dono, 23 dez 2026): quem comprou os dias do add-on recebe dois recados
 * no app (notificação e cartão, recados-core.ts), sem ninguém mandar à mão. Um na véspera ("acaba em DD/MM, às HH:MM")
 * e outro quando a cortesia acaba, os dois com o botão de assinar o add-on pelo preço do catálogo. Sem aviso, a pessoa
 * só descobria o fim ao abrir o app e dar com a oferta. Puro: quem lê o banco e grava o recado é cortesia-paga-db.ts,
 * chamado por `GET /conta/recados` (o site não tem tarefa agendada: o aviso nasce quando o app da pessoa pergunta).
 */
import { FICHAS } from "./marketplace-core.js";

/** A véspera: o aviso "acaba em…" nasce a partir de quanto tempo antes do fim. */
export const AVISO_VESPERA_MS = 24 * 60 * 60 * 1000;
/** Por quantos dias depois do fim o aviso "acabou" ainda nasce, e por quanto tempo fica no app. */
export const AVISO_FIM_DIAS = 7;
/** Quem "mandou" o recado (coluna `criado_por`): é por ele que os avisos pendentes são achados e cancelados. */
export const AVISO_POR = "sistema: cortesia paga";
const DIA_MS = 24 * 60 * 60 * 1000;

export type MomentoDoAviso = "vespera" | "fim";

/**
 * Que aviso cabe agora; null = nenhum. `fim` é até quando a pessoa tem o add-on por cortesia (a mais longa das
 * cortesias dela, ou a hora em que o admin encerrou). `avisadaVespera` / `avisadaFim` são o `fim` já avisado em cada
 * momento: fim igual não avisa de novo. Antes da véspera e depois de `AVISO_FIM_DIAS`, nada.
 */
export function momentoDoAviso(p: { fim: string; agoraMs: number; avisadaVespera: string | null; avisadaFim: string | null }): MomentoDoAviso | null {
  const fimMs = Date.parse(p.fim);
  if (Number.isNaN(fimMs)) return null;
  if (p.agoraMs < fimMs) return fimMs - p.agoraMs <= AVISO_VESPERA_MS && p.avisadaVespera !== p.fim ? "vespera" : null;
  return p.agoraMs - fimMs <= AVISO_FIM_DIAS * DIA_MS && p.avisadaFim !== p.fim ? "fim" : null;
}

/** "26/12, às 20:52": o fim no horário de Brasília (o site não sabe o fuso de quem lê, e o produto é vendido no Brasil). */
export function quandoEmBrasilia(iso: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p["day"]}/${p["month"]}, às ${p["hour"]}:${p["minute"]}`;
}
/** "R$ 249" (sem centavos quando redondo), para caber no botão. */
export const precoNoBotao = (centavos: number): string => `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: centavos % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Onde se assina o add-on: a página do item no Marketplace do console. null = add-on sem ficha. É também o que diz de qual add-on é um aviso já enviado. */
export const enderecoDeAssinar = (addon: string, consoleOrigin: string): string | null => { const f = FICHAS[addon]; return f === undefined ? null : `${consoleOrigin}/account/marketplace/${f.slug}`; };
/** O que a pessoa ganha ao assinar, na véspera e depois do fim. O Compartilhado tem a máquina e os arquivos dela; os outros, o que fazem. */
const CONTINUAR: Readonly<Record<string, { vespera: string; fim: string }>> = {
  "meu-bot-video": { vespera: "Assine para continuar criando os seus vídeos.", fim: "Assine para voltar a criar os seus vídeos." },
};
const CONTINUAR_NA_MAQUINA = { vespera: "Assine para continuar com a sua máquina e os seus arquivos.", fim: "Assine para voltar à sua máquina, de onde parou." };

export interface RecadoDoAviso { texto: string; botaoRotulo: string; botaoUrl: string; expiraEm: string }
/**
 * O recado de um momento; null se o add-on não tem página no Marketplace (não há onde assinar). O botão leva à página
 * do item no console, onde fica o painel de contratar. A véspera some do app quando a cortesia acaba (dá lugar ao
 * "acabou"); o "acabou" fica `AVISO_FIM_DIAS` dias.
 */
export function recadoDoAviso(momento: MomentoDoAviso, p: { addon: string; fim: string; centavos: number; consoleOrigin: string }): RecadoDoAviso | null {
  const ficha = FICHAS[p.addon], botaoUrl = enderecoDeAssinar(p.addon, p.consoleOrigin);
  if (ficha === undefined || botaoUrl === null) return null;
  const continuar = CONTINUAR[p.addon] ?? CONTINUAR_NA_MAQUINA;
  const botaoRotulo = `Assinar por ${precoNoBotao(p.centavos)}/mês`;
  if (momento === "vespera") return { texto: `Sua cortesia do ${ficha.nome} acaba em ${quandoEmBrasilia(p.fim)} (horário de Brasília). ${continuar.vespera}`, botaoRotulo, botaoUrl, expiraEm: p.fim };
  return { texto: `Sua cortesia do ${ficha.nome} acabou. ${continuar.fim}`, botaoRotulo, botaoUrl, expiraEm: new Date(Date.parse(p.fim) + AVISO_FIM_DIAS * DIA_MS).toISOString() };
}
