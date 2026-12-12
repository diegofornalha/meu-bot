/** Textos da seção "Contas do Claude" (tutorial 1): estado, uso e aviso de "todas no limite". Puro: testável. */
import type { ContaClaudeEstado, ContaClaudeEvento, ContaClaude, ContasClaudeView } from "../../shared/ipc";
import { timeUntil } from "./status-line.js";

/** "17:05" no fuso deste Mac para um epoch em segundos. */
export const horaLocal = (epochS: number): string => new Date(epochS * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Rótulo curto do estado da conta, como aparece na lista. */
export function estadoTexto(c: ContaClaude, atual: string | null, nowMs = Date.now()): { text: string; tone: "ok" | "warn" | "err" | "muted" } {
  if (!c.ativa) return { text: "desligada", tone: "muted" };
  if (!c.logada) return { text: "não logada", tone: "err" };
  const u = c.uso;
  if (u.estado === "bloqueada") return { text: u.motivo !== null ? `bloqueada: ${u.motivo}` : "bloqueada", tone: "err" };
  if (u.estado === "esgotada") return { text: u.ate !== null ? `no limite · volta ${timeUntil(u.ate, nowMs) === "now" ? "agora" : `em ${timeUntil(u.ate, nowMs)}`}` : "no limite", tone: "err" };
  if (u.estado === "aviso") return { text: "acima do limiar", tone: "warn" };
  if (c.id === atual) return { text: "em uso", tone: "ok" };
  return { text: "pronta", tone: "ok" };
}

/** "Sessão 42% · 1h20m · Semanal 10% · 3d2h"; "" sem dado. */
export function usoTexto(c: ContaClaude, nowMs = Date.now()): string {
  // Conta deslogada: o uso guardado é de um login que não existe mais; mostrá-lo sugeria uma conta ainda em uso.
  if (!c.logada) return "";
  const parts: string[] = [];
  const j = (nome: string, w: { pct: number; resets: number | null } | null): void => { if (w !== null) parts.push(`${nome} ${Math.round(w.pct)}%${w.resets !== null && w.resets * 1000 > nowMs ? ` · ${timeUntil(w.resets, nowMs)}` : ""}`); };
  j("Sessão", c.uso.sessao); j("Semanal", c.uso.semanal);
  return parts.join(" · ");
}

/** Uma conta do admin atrás do Claude Code Global, pronta para a tela: `curta` é a linha da lateral. */
export interface LinhaDoRodizio { nome: string; uso: string; estado: string; tone: "ok" | "warn" | "err" | "muted"; atual: boolean; curta: string }
const ESTADOS_DO_RODIZIO: readonly ContaClaudeEstado[] = ["ok", "aviso", "esgotada", "bloqueada", "desconhecida"];
/**
 * As contas do rodízio do Claude Code Global, uma linha por conta: "Conta 1", o uso da sessão e da semana e o estado.
 * O dado vem cru do backend da máquina: só número, estado conhecido e percentual entram, e o nome é refeito aqui pela
 * posição (nunca um texto que veio, que poderia trazer o e-mail da conta do admin). [] = a máquina não contou.
 */
export function linhasDoRodizio(rodizio: unknown, nowMs = Date.now()): LinhaDoRodizio[] {
  if (!Array.isArray(rodizio)) return [];
  const inteiro = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : null);
  const janela = (v: unknown): { pct: number; resets: number | null } | null => {
    const j = v as { pct?: unknown; resets?: unknown } | null;
    return j !== null && typeof j === "object" && typeof j.pct === "number" && Number.isFinite(j.pct) ? { pct: Math.max(0, Math.min(100, Math.round(j.pct))), resets: inteiro(j.resets) } : null;
  };
  const vistos = new Set<number>();
  const out: LinhaDoRodizio[] = [];
  for (const bruto of rodizio.slice(0, 12)) {
    const x = bruto as { n?: unknown; estado?: unknown; sessao?: unknown; semanal?: unknown; ate?: unknown; atual?: unknown } | null;
    if (x === null || typeof x !== "object") continue;
    const n = x.n;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 999 || vistos.has(n)) continue;
    vistos.add(n);
    const estado = ESTADOS_DO_RODIZIO.includes(x.estado as ContaClaudeEstado) ? (x.estado as ContaClaudeEstado) : "desconhecida";
    const sessao = janela(x.sessao), semanal = janela(x.semanal), ate = inteiro(x.ate), atual = x.atual === true;
    const volta = ate !== null ? (timeUntil(ate, nowMs) === "now" ? "volta agora" : `volta em ${timeUntil(ate, nowMs)}`) : null;
    const st: { text: string; tone: LinhaDoRodizio["tone"] } =
      estado === "bloqueada" ? { text: "fora do rodízio", tone: "err" }
      : estado === "esgotada" ? { text: volta !== null ? `no limite · ${volta}` : "no limite", tone: "err" }
      : estado === "aviso" ? { text: "quase no limite", tone: "warn" }
      : atual ? { text: "em uso", tone: "ok" } : { text: "pronta", tone: "ok" };
    const partes: string[] = [];
    const j = (nome: string, w: { pct: number; resets: number | null } | null, comPrazo: boolean): void => { if (w !== null) partes.push(`${nome} ${w.pct}%${comPrazo && w.resets !== null && w.resets * 1000 > nowMs ? ` · ${timeUntil(w.resets, nowMs)}` : ""}`); };
    j("Sessão", sessao, true); j("Semanal", semanal, true);
    const uso = estado === "bloqueada" ? "" : partes.join(" · ");
    // A lateral é estreita, uma linha por conta: os dois percentuais ou, quando a conta não responde, o porquê.
    const curtas: string[] = [];
    if (estado === "bloqueada" || estado === "esgotada") curtas.push(st.text);
    else { if (semanal !== null) curtas.push(`semana ${semanal.pct}%`); if (sessao !== null) curtas.push(`sessão ${sessao.pct}%`); }
    if (curtas.length === 0) curtas.push("sem leitura ainda");
    const nome = `Conta ${n}`;
    out.push({ nome, uso, estado: st.text, tone: st.tone, atual, curta: `${nome}: ${curtas.join(" · ")}` });
  }
  return out;
}

/** "27/10 14:02 · WhatsApp · Segunda → Login padrão (limite de uso)". */
export function eventoTexto(ev: ContaClaudeEvento): string {
  const d = new Date(ev.em * 1000);
  const quando = Number.isNaN(d.getTime()) ? "" : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  const origem = ev.origem === "whatsapp" ? "WhatsApp" : ev.origem === "terminal" ? "Terminal" : ev.origem === "cli" ? "linha de comando" : ev.origem;
  const para = ev.para ?? "nenhuma conta livre";
  return `${quando} · ${origem} · ${ev.de ?? "?"} → ${para}${ev.motivo ? ` (${ev.motivo})` : ""}`;
}
/**
 * Aviso quando nenhuma conta serve agora; null quando há conta disponível.
 * `reserva`: o modelo desta máquina que assume quando o Claude falha (null = nenhum, ou não se sabe): só com ele se promete resposta.
 */
export function avisoSemConta(view: ContasClaudeView, reserva: string | null = null): string | null {
  if (view.atual !== null) return null;
  if (view.contas.every((c) => !c.logada || !c.ativa)) return "Nenhuma conta logada e ligada: entre em uma conta para o agente responder pelo Claude.";
  const ateLa = reserva !== null ? `até lá quem responde é a reserva (${reserva})` : "até lá o agente não responde";
  return view.proximaEm !== null ? `Todas as contas estão no limite de uso. A próxima volta às ${horaLocal(view.proximaEm)}; ${ateLa}.` : "Todas as contas estão no limite ou bloqueadas.";
}

/** Nome exibido: o rótulo e, quando há, o e-mail. A global é do admin: nunca com e-mail, nem o que um backend de antes ainda manda. */
export const nomeConta = (c: ContaClaude): string => (c.global === true ? "Claude Code Global" : c.email !== null && !c.rotulo.includes(c.email) ? `${c.rotulo} · ${c.email}` : c.rotulo);

/**
 * Erro do chat por limite de uso (o backend já tentou todas as contas e o reserva): o motivo em português e o que
 * fazer, no lugar de "Backend indisponível: You've hit your limit". null = não é limite (fica o aviso de sempre).
 */
export function avisoLimiteNoChat(code: string | undefined): { title: string; text: string } | null {
  if (code !== "model_limit" && code !== "conta_limite") return null;
  return {
    title: "As contas do Claude desta máquina chegaram no limite de uso",
    text: "Não é falha do meu-bot nem da máquina: o Claude limita o uso por conta e o reserva também esgotou. Dá para esperar a volta do limite, entrar com outra conta do Claude (tutorial 1, «Contas do Claude nesta máquina») ou pedir ao admin uma conta a mais.",
  };
}

/**
 * "Sair" do Login padrão: faz o logout e só então relê as contas. Se a conta continua logada depois do logout, é erro
 * (quem chama mostra no cartão) e nada mais roda: nem a releitura, nem o que vem depois dela.
 */
export async function sairEConferir<T>(d: { sair: () => Promise<void>; aindaLogada: () => boolean; conferir: () => Promise<T> }): Promise<T> {
  await d.sair();
  if (d.aindaLogada()) throw new Error("o Claude Code não saiu da conta nesta máquina; tente de novo");
  return d.conferir();
}
