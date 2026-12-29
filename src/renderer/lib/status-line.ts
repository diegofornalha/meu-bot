/**
 * Linha de uso do chat, em grupos de duas linhas (rótulo pequeno em cima, valor embaixo), nesta ordem:
 * Modelo | Contexto | Uso | MCPs | Limites | Conta | Espaço. Puro: testável (scripts/tests/status-line.test.mjs);
 * quem desenha é o renderer (`noDoGrupo`), sem cor própria: a cor só entra como aviso (`nivel`, `tone`).
 */
import type { AccountStatus, StatusLineSegments } from "../../shared/ipc";
import type { McpDoTurno } from "../../shared/mcps.js";
import { tam } from "./espaco.js";
import { ehPerfilClaude } from "../../shared/modelos.js";
import { fmtCustoUsd, fmtTokens, totalDeTokens, type UsoDaConversa } from "../../shared/uso-conversa.js";

/** Os grupos da linha, na ordem em que aparecem; o rótulo é a linha de cima de cada um. */
export type GrupoDaLinha = "modelo" | "contexto" | "uso" | "mcps" | "limites" | "conta" | "espaco";
export const ROTULO_DO_GRUPO: Record<GrupoDaLinha, string> = { modelo: "Modelo", contexto: "Contexto", uso: "Uso", mcps: "MCPs", limites: "Limites", conta: "Conta", espaco: "Espaço" };

export interface Segment {
  kind: "model" | "ctx" | "uso" | "turn" | "mcps" | "account" | "session" | "weekly" | "limites" | "age" | "espaco";
  /** O grupo em que o segmento entra. `turn` e `age` são o acessório do rótulo ("Uso · 6,3 s", "Limites · há 12 min"). */
  grupo: GrupoDaLinha;
  /** O segmento inteiro numa frase ("Sessão: 79% · 1h35m"): os testes e quem lê a linha sem a janela. */
  text: string;
  title?: string;
  /** Cor de aviso (amarelo) ou de perigo (vermelho): o Espaço a partir de 80% e 95%. */
  tone?: "warn" | "bad";
  /** As partes de um segmento com percentual, que a janela desenha em separado: medidor, número e o resto. */
  pct?: number;
  resto?: string;
  /** O nome do segmento dentro do grupo, quando o grupo tem mais de um ("Sessão" e "Semanal" em Limites). */
  rotulo?: string;
  /** O medidor pontilhado, com este número de colunas. */
  medidor?: number;
  /** O limite muda de cor perto do fim (`nivelDoPct`), e os MCPs quando um falha. Não é o `tone`: a vista simples só
   *  mostra a linha com `tone`. */
  nivel?: "warn" | "bad";
  /** O que a janela escreve quando não é o `text` inteiro (o rótulo já está em cima), e um segundo valor ao lado. */
  valor?: string;
  extra?: string;
  /** Ainda sem dado: a janela mostra "—" apagado e a dica diz o motivo. */
  vazio?: true;
}

/** A cor de um limite: âmbar a partir de 80%, vermelha a partir de 95%. */
export const nivelDoPct = (pct: number): "warn" | "bad" | undefined => (pct >= 95 ? "bad" : pct >= 80 ? "warn" : undefined);

/** Colunas do medidor pontilhado (quatro pontos cada): o do contexto é o maior da linha. */
export const COLUNAS_DO_MEDIDOR = { contexto: 20, limite: 10 } as const;
export const LINHAS_DO_MEDIDOR = 4;
/**
 * O medidor enche ponto a ponto, de cima para baixo e da esquerda para a direita: quantas colunas ficam cheias e
 * quantos pontos tem a coluna seguinte. Qualquer uso acima de zero acende pelo menos um ponto.
 */
export function pontosDoMedidor(pct: number, colunas: number, linhas: number = LINHAS_DO_MEDIDOR): { cheias: number; resto: number } {
  const total = colunas * linhas;
  const n = pct > 0 ? Math.min(total, Math.max(1, Math.round((Math.min(100, pct) / 100) * total))) : 0;
  return { cheias: Math.floor(n / linhas), resto: n % linhas };
}

/**
 * A linha de uso é uma linha só e tem a largura da conversa, que muda com a janela e com a lista aberta: em vez de
 * adivinhar pela largura da janela, a tela mede. Cada degrau de aperto tira peças menos importantes (o CSS diz quais,
 * `.ctx-line.aperto-N`); devolve o primeiro degrau em que a linha deixa de transbordar, ou o último.
 */
export const APERTO_MAX = 9;
export function apertoQueCabe(transborda: (aperto: number) => boolean, max: number = APERTO_MAX): number {
  let n = 0;
  while (n < max && transborda(n)) n += 1;
  return n;
}

/** Tempo até um epoch (s): "agora", "35min", "1h35m", "4d23h". */
export const AGORA = "agora";
export function timeUntil(resetEpochSec: number, nowMs = Date.now()): string {
  const mins = Math.floor((resetEpochSec * 1000 - nowMs) / 60_000);
  if (mins <= 0) return AGORA;
  if (mins >= 1440) return `${Math.floor(mins / 1440)}d${Math.floor((mins % 1440) / 60)}h`;
  if (mins >= 60) return `${Math.floor(mins / 60)}h${mins % 60}m`;
  return `${mins}min`;
}

/** "há 12 min" para o updated (epoch s) do cache; "" se não há. */
export function ageText(updatedEpochSec: number | null, nowMs = Date.now()): string {
  if (updatedEpochSec === null) return "";
  const mins = Math.floor((nowMs - updatedEpochSec * 1000) / 60_000);
  if (mins < 1) return "agora";
  if (mins < 60) return `há ${mins} min`;
  if (mins < 1440) return `há ${Math.floor(mins / 60)} h`;
  return `há ${Math.floor(mins / 1440)} d`;
}

/** Limiares de aviso (os mesmos do alerta do Hermes no WhatsApp). */
export const SESSION_THRESHOLDS = [80, 90, 95] as const;
/** Limiares do espaço da conta na máquina (os mesmos do aviso do backend no WhatsApp). */
export const ESPACO_THRESHOLDS = [80, 95] as const;

/** Maior limiar cruzado por `pct` que ainda não foi avisado (`warned` = último avisado). */
export function thresholdToWarn(pct: number | null, warned: number, thresholds: readonly number[] = SESSION_THRESHOLDS): number | null {
  if (pct === null) return null;
  let hit: number | null = null;
  for (const t of thresholds) if (pct >= t && t > warned) hit = t;
  return hit;
}

/** Conta e limites do Claude só valem para os perfis do Claude; qualquer outro provedor (de módulo, o modo grátis) fica sem. */
export const isClaudeModel = ehPerfilClaude;

export interface StatusInput {
  model: string;
  ctx: { tokens: number; budget: number } | null;
  /** Como o contexto foi montado ("resumo + 8 de 30 mensagens"), para a dica do grupo. */
  ctxDica?: string;
  turn: { ms: number; completion: number } | null;
  /** A soma do que a conversa já gastou; null/ausente = nenhuma resposta contou ainda. */
  uso?: UsoDaConversa | null;
  /** O app mostra o custo estimado (ficha `custoNaConversa`); sem isso, só os tokens. */
  custo?: boolean;
  /** Os MCPs da última resposta, com o estado de cada um; null/ausente = ninguém informou ainda. */
  mcps?: readonly McpDoTurno[] | null;
  account: AccountStatus | null;
  nowMs?: number;
  /** Segmentos ligados (Tutoriais › Status line); ausente/null = todos. Os grupos Uso e MCPs não entram na escolha. */
  segments?: StatusLineSegments | null;
}

/** O que a linha mostra para quem nunca escolheu: tudo, menos a Sessão no app cuja ficha pede (`semSessaoNaLinha`). */
export const segmentosPadrao = (semSessao: boolean): StatusLineSegments => ({ model: true, ctx: true, account: true, session: !semSessao, weekly: true, espaco: true });

/** Prévia do que a barra mostra com uma escolha de segmentos (texto de exemplo, como o do teste do script). */
export function previewLine(segments: StatusLineSegments | null): string {
  const on = (k: keyof StatusLineSegments): boolean => segments === null || segments[k] !== false;
  const parts: string[] = [];
  if (on("model")) parts.push("Opus 4.8");
  if (on("ctx")) parts.push("Ctx: 12% · 24.0k/200.0k");
  if (on("account")) parts.push("Premium");
  if (on("session")) parts.push("Sessão: 57% · 1h4m");
  if (on("weekly")) parts.push("Semanal: 12% · 3d");
  if (on("espaco")) parts.push("Espaço: 72%");
  return parts.join(" | ");
}

const virgula = (n: number): string => n.toFixed(1).replace(".", ",");
const lista = (partes: string[]): string => (partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes.at(-1) ?? ""}`);

/** O nome do MCP como a pessoa o conhece: sem o prefixo que a CLI põe nos que vêm de plugin e nos conectores da conta. */
const nomeDoMcp = (nome: string): string => nome.replace(/^plugin:[^:]+:/, "").replace(/^claude\.ai /, "");
/**
 * Os MCPs da última resposta: na linha, quantos estavam ligados e, se for o caso, quantos falharam (a única coisa que
 * acende o aviso); na dica, os nomes, do que pede atenção para o que está bem, e por último os que a pessoa desligou.
 * Qualquer outro estado da CLI (pending…) conta como não ligado.
 */
function segmentoDosMcps(mcps: readonly McpDoTurno[] | null, respondeu: boolean): Segment {
  const base = { kind: "mcps", grupo: "mcps" } as const;
  if (mcps === null) return { ...base, text: "—", vazio: true, title: respondeu ? "Quem respondeu não informou os MCPs" : "Aparece depois da próxima resposta" };
  const nomes = (quais: (estado: string) => boolean): string[] => mcps.filter((m) => quais(m.estado)).map((m) => nomeDoMcp(m.nome));
  const ligados = nomes((e) => e === "connected"), falhas = nomes((e) => e === "failed"), semLogin = nomes((e) => e === "needs-auth"), desligados = nomes((e) => e === "disabled");
  const outros = nomes((e) => !["connected", "failed", "needs-auth", "disabled"].includes(e));
  const partes = ([[falhas, "Falhou", "Falharam"], [semLogin, "Pede login", "Pedem login"], [outros, "Não ligou", "Não ligaram"], [ligados, "Ligado", "Ligados"], [desligados, "Desligado", "Desligados"]] as const)
    .flatMap(([quem, um, varios]) => (quem.length === 0 ? [] : [`${quem.length === 1 ? um : varios}: ${lista(quem)}`]));
  const valor = String(ligados.length);
  const falhou = falhas.length === 0 ? null : falhas.length === 1 ? "1 falhou" : `${falhas.length} falharam`;
  return { ...base, text: `MCPs: ${valor}${falhou !== null ? ` · ${falhou}` : ""}`, title: partes.length === 0 ? "Nenhum MCP ligado na última resposta" : `MCPs da última resposta. ${partes.join(". ")}`, valor, ...(falhou !== null ? { extra: falhou, nivel: "warn" as const } : {}) };
}

export function buildSegments(input: StatusInput): Segment[] {
  const now = input.nowMs ?? Date.now();
  const segs = input.segments ?? null;
  const on = (k: keyof StatusLineSegments): boolean => segs === null || segs[k] !== false;
  // O modelo que está respondendo de fato (o backend informa; "Opus 5.5" durante o limite do Fable); sem isso, o modo.
  const real = isClaudeModel(input.model) ? input.account?.modelName ?? null : null;
  const out: Segment[] = on("model") ? [{ kind: "model", grupo: "modelo", text: real ?? input.model, title: "Quem responde nesta conversa" }] : [];
  // Contexto: o medidor fica sempre na cor do texto. O app resume a conversa sozinho quando o orçamento enche, então
  // contexto perto de 100% é o normal de uma conversa longa, e não um aviso.
  if (on("ctx")) {
    if (input.ctx !== null && input.ctx.budget > 0) {
      const pct = Math.min(999, Math.round((input.ctx.tokens / input.ctx.budget) * 100));
      const resto = `${fmtTokens(input.ctx.tokens)} / ${fmtTokens(input.ctx.budget)}`;
      const title = `Contexto enviado: ${fmtTokens(input.ctx.tokens)} de ${fmtTokens(input.ctx.budget)} tokens (${pct}% do orçamento, estimado)${input.ctxDica !== undefined ? ` · ${input.ctxDica}` : ""}`;
      out.push({ kind: "ctx", grupo: "contexto", text: `Contexto: ${pct}% · ${resto}`, title, pct, resto, medidor: COLUNAS_DO_MEDIDOR.contexto });
    } else out.push({ kind: "ctx", grupo: "contexto", text: "—", vazio: true, title: input.ctxDica ?? "Aparece depois da primeira mensagem" });
  }
  // Uso: a soma da conversa (a mesma do cartão dela) e, no rótulo, o tempo da última resposta.
  const turno = input.turn !== null && input.turn.ms > 0 ? input.turn : null;
  const u = input.uso ?? null;
  if (u !== null) {
    const total = fmtTokens(totalDeTokens(u));
    const custo = input.custo === true ? fmtCustoUsd(u.custoUsd) : "";
    const partes = [`${fmtTokens(u.entrada)} de entrada`, `${fmtTokens(u.saida)} de saída`, ...(u.cache > 0 ? [`${fmtTokens(u.cache)} de cache`] : [])];
    const title = `Tokens desta conversa: ${lista(partes)}, em ${u.turnos === 1 ? "1 resposta" : `${u.turnos} respostas`}${custo !== "" ? `. Custo estimado: ${custo}` : ""}`;
    out.push({ kind: "uso", grupo: "uso", text: `Uso: ${total}${custo !== "" ? ` · ${custo}` : ""}`, title, valor: total, ...(custo !== "" ? { extra: custo } : {}) });
  } else out.push({ kind: "uso", grupo: "uso", text: "—", vazio: true, title: turno !== null ? "Quem respondeu não informou quantos tokens gastou" : "Aparece depois da próxima resposta" });
  if (turno !== null) {
    const seg = virgula(turno.ms / 1000);
    const tps = turno.completion > 0 ? Math.round(turno.completion / (turno.ms / 1000)) : 0;
    const saida = turno.completion > 0 ? `, ${fmtTokens(turno.completion)} tokens de saída${tps > 0 ? ` (${tps} por segundo)` : ""}` : "";
    out.push({ kind: "turn", grupo: "uso", text: `${seg} s${tps > 0 ? ` · ${tps} t/s` : ""}`, title: `Última resposta: ${seg} s${saida}` });
  }
  // MCPs: só quem fala pela CLI do Claude os usa e os informa; nos outros provedores o grupo não existe.
  if (isClaudeModel(input.model)) out.push(segmentoDosMcps(input.mcps ?? null, turno !== null));
  const a = input.account;
  if (a !== null && isClaudeModel(input.model)) {
    const limite = (kind: "session" | "weekly", rotulo: string, valor: number, resets: number | null, janela: string): Segment => {
      const pct = Math.round(valor);
      const resto = resets !== null ? timeUntil(resets, now) : undefined;
      const nivel = nivelDoPct(pct);
      const renova = resto === undefined ? "" : resto === AGORA ? ", renova agora" : `, renova em ${resto}`;
      return { kind, grupo: "limites", text: `${rotulo}: ${pct}%${resto !== undefined ? ` · ${resto}` : ""}`, title: `Limite de ${janela} do Claude: ${pct}% usado${renova}`, rotulo, pct, medidor: COLUNAS_DO_MEDIDOR.limite, ...(resto !== undefined ? { resto } : {}), ...(nivel !== undefined ? { nivel } : {}) };
    };
    const sessao = on("session") && a.sessionPct !== null ? limite("session", "Sessão", a.sessionPct, a.sessionResets, "5 horas") : null;
    const semanal = on("weekly") && a.weeklyPct !== null ? limite("weekly", "Semanal", a.weeklyPct, a.weeklyResets, "7 dias") : null;
    if (sessao !== null) out.push(sessao);
    if (semanal !== null) out.push(semanal);
    if (sessao !== null || semanal !== null) {
      const age = ageText(a.updated, now);
      if (age !== "") out.push({ kind: "age", grupo: "limites", text: age, title: "Quando a máquina leu os limites da conta" });
      // Chave de API não tem limite de assinatura: aí o grupo não existe, em vez de ficar num "—" que nunca muda.
    } else if ((on("session") || on("weekly")) && a.assento !== "chave") out.push({ kind: "limites", grupo: "limites", text: "—", vazio: true, title: "Os limites aparecem depois que o Claude responder nesta máquina" });
    // A conta diz o plano, nunca o e-mail (que fica na dica): a linha aparece em captura de tela e em vídeo.
    // Global do admin: a conta não é da pessoa; só qual conta do rodízio respondeu, se a máquina contou.
    if (on("account") && a.assento === "global") out.push({ kind: "account", grupo: "conta", text: a.contaDoGlobal != null ? `Claude Code Global · ${a.contaDoGlobal}` : "Claude Code Global", title: "As contas do Claude Code Global são do admin desta máquina e respondem em rodízio" });
    // Chave de API da pessoa (módulo Claude Code): não há e-mail nem limite de assinatura para mostrar.
    else if (on("account") && a.assento === "chave") out.push({ kind: "account", grupo: "conta", text: "Chave de API", title: "O Claude desta máquina usa a sua chave de API; a Anthropic cobra por uso." });
    else if (on("account") && a.email !== null) out.push({ kind: "account", grupo: "conta", text: a.assento ?? "Claude", title: a.assento !== null ? `${a.email} (${a.assento})` : a.email });
  }
  // Espaço da conta na máquina (cota de disco), de qualquer modelo: é da máquina, não do Claude.
  const c = input.account?.cota ?? null;
  if (on("espaco") && c !== null) out.push({ kind: "espaco", grupo: "espaco", text: `Espaço: ${c.pct}%`, pct: c.pct, title: `Espaço da sua conta na máquina: ${tam(c.usadoKb)} de ${tam(c.limiteKb)} (Configurações › Espaço)`, ...(c.pct >= 95 ? { tone: "bad" as const } : c.pct >= 80 ? { tone: "warn" as const } : {}) });
  return out;
}

/** Um grupo da linha como a janela desenha: o rótulo de cima, o acessório dele e os segmentos da linha de baixo. */
export interface GrupoDeSegmentos { chave: GrupoDaLinha; rotulo: string; acessorio?: Segment; itens: Segment[] }
/** Junta os segmentos por grupo, na ordem em que o primeiro de cada grupo aparece. Grupo só com acessório não existe. */
export function gruposDaLinha(segs: readonly Segment[]): GrupoDeSegmentos[] {
  const out: GrupoDeSegmentos[] = [];
  for (const s of segs) {
    let g = out.find((x) => x.chave === s.grupo);
    if (g === undefined) { g = { chave: s.grupo, rotulo: ROTULO_DO_GRUPO[s.grupo], itens: [] }; out.push(g); }
    if (s.kind === "turn" || s.kind === "age") g.acessorio = s; else g.itens.push(s);
  }
  return out.filter((g) => g.itens.length > 0);
}

/** O teste do statusline.sh (JSON simulado do Claude Code), digitado no terminal pelo tutorial. */
export const SL_TEST_COMMAND = `MEU_BOT_STATUSLINE_TEST=1; export MEU_BOT_STATUSLINE_TEST; echo '{"model":{"display_name":"Opus 4.8"},"context_window":{"used_percentage":12,"context_window_size":200000,"current_usage":{"input_tokens":24000}},"rate_limits":{"five_hour":{"used_percentage":57},"seven_day":{"used_percentage":12}}}' | bash ~/.claude/statusline.sh`;
