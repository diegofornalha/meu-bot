/** Textos da seção "Contas do Claude" (tutorial 1): estado, uso e aviso de "todas no limite". Puro: testável. */
import type { ContaClaudeEstado, ContaClaudeEvento, ContaClaude, ContasClaudeView, EntregaDeConta, RegrasDoRodizio, RetiradaDoRodizio } from "../../shared/ipc";
import { AGORA, timeUntil } from "./status-line.js";

/** "17:05" no fuso deste Mac para um epoch em segundos. */
export const horaLocal = (epochS: number): string => new Date(epochS * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Rótulo curto do estado da conta, como aparece na lista. */
export function estadoTexto(c: ContaClaude, atual: string | null, nowMs = Date.now()): { text: string; tone: "ok" | "warn" | "err" | "muted" } {
  if (!c.ativa) return { text: "desligada", tone: "muted" };
  if (!c.logada) return { text: "não logada", tone: "err" };
  const u = c.uso;
  if (u.estado === "bloqueada") return { text: u.motivo !== null ? `bloqueada: ${u.motivo}` : "bloqueada", tone: "err" };
  if (u.estado === "esgotada") return { text: u.ate !== null ? `no limite · volta ${timeUntil(u.ate, nowMs) === AGORA ? "agora" : `em ${timeUntil(u.ate, nowMs)}`}` : "no limite", tone: "err" };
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
export interface LinhaDoRodizio { /** O número fixo da conta na máquina ("Conta 3"). */ n: number; nome: string; uso: string; estado: string; tone: "ok" | "warn" | "err" | "muted"; atual: boolean; /** Foi este usuário quem pôs a conta no rodízio. */ sua: boolean; /** A máquina deixa este usuário (o super admin) tirar esta conta do rodízio. */ tira: boolean; /** O e-mail da conta, quando a máquina o mandou: nas contas da própria pessoa e, para o super admin, em todas. */ email: string | null }
const EMAIL_DO_RODIZIO_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,120}$/;
const ESTADOS_DO_RODIZIO: readonly ContaClaudeEstado[] = ["ok", "aviso", "esgotada", "bloqueada", "desconhecida"];
/**
 * As contas do rodízio do Claude Code Global, uma linha por conta: "Conta 1", o uso da sessão e da semana e o estado.
 * O dado vem cru do backend da máquina: só número, estado conhecido e percentual entram, e o nome é refeito aqui pela
 * posição (nunca um texto que veio, que poderia trazer o e-mail da conta do admin). A conta que a própria pessoa pôs
 * no rodízio vem marcada: "Conta 3 · sua". [] = a máquina não contou. `tira` é o que a máquina disse (só `true` vale):
 * ela marca as contas que o super admin pode tirar do rodízio. `email` é o único texto que vem de fora e chega à tela:
 * a máquina só o manda nas contas da própria pessoa e, para o super admin, em todas; aqui só passa o que tem forma de
 * e-mail, numa linha.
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
  for (const bruto of rodizio.slice(0, 40)) {
    const x = bruto as { n?: unknown; estado?: unknown; sessao?: unknown; semanal?: unknown; ate?: unknown; atual?: unknown; sua?: unknown; tira?: unknown; email?: unknown } | null;
    if (x === null || typeof x !== "object") continue;
    const n = x.n;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 999 || vistos.has(n)) continue;
    vistos.add(n);
    const estado = ESTADOS_DO_RODIZIO.includes(x.estado as ContaClaudeEstado) ? (x.estado as ContaClaudeEstado) : "desconhecida";
    const sessao = janela(x.sessao), semanal = janela(x.semanal), ate = inteiro(x.ate), atual = x.atual === true;
    const volta = ate !== null ? (timeUntil(ate, nowMs) === AGORA ? "volta agora" : `volta em ${timeUntil(ate, nowMs)}`) : null;
    const st: { text: string; tone: LinhaDoRodizio["tone"] } =
      estado === "bloqueada" ? { text: "fora do rodízio", tone: "err" }
      : estado === "esgotada" ? { text: volta !== null ? `no limite · ${volta}` : "no limite", tone: "err" }
      : estado === "aviso" ? { text: "quase no limite", tone: "warn" }
      : atual ? { text: "em uso", tone: "ok" } : { text: "pronta", tone: "ok" };
    const partes: string[] = [];
    const j = (nome: string, w: { pct: number; resets: number | null } | null, comPrazo: boolean): void => { if (w !== null) partes.push(`${nome} ${w.pct}%${comPrazo && w.resets !== null && w.resets * 1000 > nowMs ? ` · ${timeUntil(w.resets, nowMs)}` : ""}`); };
    j("Sessão", sessao, true); j("Semanal", semanal, true);
    const uso = estado === "bloqueada" ? "" : partes.join(" · ");
    const sua = x.sua === true;
    const nome = sua ? `Conta ${n} · sua` : `Conta ${n}`;
    const email = typeof x.email === "string" && EMAIL_DO_RODIZIO_RE.test(x.email) ? x.email : null;
    out.push({ n, nome, uso, estado: st.text, tone: st.tone, atual, sua, tira: x.tira === true, email });
  }
  return out;
}

// ---- Claude Code Compartilhado: cada participante entra com uma conta do Claude, e todos usam todas.
/**
 * As regras do rodízio para este usuário, como vieram na conta global da lista. O dado é da máquina: só `true` liga, e
 * quem não é exigido está em dia. null = a máquina não manda regras (backend ou intermediário de antes): a tela segue
 * como era.
 */
export function regrasDoRodizio(view: ContasClaudeView | null): RegrasDoRodizio | null {
  const g = view?.contas.find((c) => c.global === true);
  const r = g?.regras as Partial<Record<keyof RegrasDoRodizio, unknown>> | undefined;
  if (r === undefined || r === null || typeof r !== "object") return null;
  const exige = r.exige === true;
  const suas = typeof r.suas === "number" && Number.isInteger(r.suas) && r.suas >= 0 && r.suas <= 99 ? r.suas : 0;
  const cortesiaAte = typeof r.cortesiaAte === "string" && !Number.isNaN(Date.parse(r.cortesiaAte)) ? r.cortesiaAte : null;
  return { aceitaContas: r.aceitaContas === true, exige, emDia: !exige || r.emDia === true, suas, cortesiaAte };
}
/** A pessoa precisa de uma conta própria no rodízio e não tem uma valendo: o Claude não responde até ela entrar. */
export const faltaAContaPropria = (r: RegrasDoRodizio | null): boolean => r !== null && r.exige && !r.emDia;

/** "18/12" para uma data ISO, no fuso deste computador. */
const diaMes = (iso: string): string => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
/**
 * A frase da situação da pessoa no rodízio, para o cartão das contas: falta a conta (aviso), em cortesia até a data,
 * quantas contas dela já estão lá, ou o convite para pôr uma. null quando a máquina não aceita contas de usuários e
 * não há o que dizer.
 */
export function situacaoNoRodizio(r: RegrasDoRodizio | null, nowMs = Date.now()): { text: string; tone: "ok" | "warn" | "muted" } | null {
  if (r === null) return null;
  const tem = r.suas === 1 ? "1 conta sua está no rodízio" : `${r.suas} contas suas estão no rodízio`;
  if (faltaAContaPropria(r)) {
    return r.suas > 0
      ? { tone: "warn", text: "A sua conta saiu do rodízio: o login dela deixou de valer, ou o administrador a desligou. Entre de novo com ela para voltar a usar o Claude Code Compartilhado." }
      : { tone: "warn", text: "Falta a sua conta do Claude no rodízio. Para usar o Claude Code Compartilhado, cada participante entra com uma conta dele (Pro, Max ou Team)." };
  }
  if (!r.exige && r.cortesiaAte !== null && Date.parse(r.cortesiaAte) > nowMs) {
    return { tone: "muted", text: `Você está em cortesia até ${diaMes(r.cortesiaAte)}: por enquanto usa o rodízio sem conta própria${r.suas > 0 ? ` (${tem})` : ""}. Depois dessa data, entre com a sua conta do Claude para continuar.` };
  }
  if (r.suas > 0) return { tone: "ok", text: `${tem.charAt(0).toUpperCase()}${tem.slice(1)} e atende você e os outros participantes.` };
  if (!r.aceitaContas) return null;
  return { tone: "muted", text: "Você pode pôr uma conta do Claude sua no rodízio: ela passa a atender você e os outros participantes." };
}

/** O que a pessoa lê antes de entrar com a conta que vai para o rodízio, uma frase por linha. */
export const AVISO_DO_RODIZIO: readonly string[] = [
  "Esta conta vai atender você e os outros participantes desta máquina.",
  "O uso de todos conta no limite dela.",
  "Depois de entrar, só o administrador tira a conta do rodízio.",
  "O administrador vê o e-mail da conta; os outros participantes veem só o número dela.",
  "Vale conta com plano pago do Claude (Pro, Max ou Team).",
];

/**
 * O botão de adicionar conta. Só o trabalho do próprio cartão o segura (`ocupado`: uma ação em andamento, ou o login
 * que este botão abriu). Um login que ficou esperando o código em outro lugar (o "Entrar" do tutorial 1, a janela
 * fechada no meio) não trava: o clique cancela aquele login e segue, e a dica diz isso antes. Em 16 dez 2026 um
 * "Entrar" esquecido deixou o botão apagado, sem motivo à vista, e parecia que só dava para pôr uma conta.
 */
export function botaoDeAdicionar(p: { ocupado: boolean; loginPendente: boolean }): { travado: boolean; cancelaLogin: boolean; dica: string | null } {
  if (p.ocupado) return { travado: true, cancelaLogin: false, dica: null };
  return p.loginPendente
    ? { travado: false, cancelaLogin: true, dica: "Há um login do Claude esperando o código nesta máquina. Adicionar uma conta cancela esse login e começa o da conta nova." }
    : { travado: false, cancelaLogin: false, dica: null };
}
/** O recado quando o login pendente não parou a tempo de começar o da conta nova. */
export const LOGIN_PENDENTE_NAO_PAROU = "✗ O login que estava em andamento não parou. Feche a janela dele (ou clique em Cancelar no tutorial 1) e tente de novo.";

/** O recado depois de pôr a conta no rodízio: o número que ela ganhou, ou o motivo da recusa. */
export function textoDaEntrega(r: EntregaDeConta): { text: string; ok: boolean } {
  if (r.ok) return { ok: true, text: `✓ A sua conta entrou no rodízio${r.n !== null ? ` como Conta ${r.n}` : ""}.${r.aviso !== null ? ` Atenção: ${r.aviso}.` : ""}` };
  return { ok: false, text: `✗ A conta não entrou no rodízio: ${r.mensagem}.${r.descartada ? " O login feito aqui foi descartado." : ""}` };
}

/** O recado depois de o super admin tirar uma conta do rodízio, ou o motivo de ela não ter saído. */
export function textoDaRetirada(r: RetiradaDoRodizio): { text: string; ok: boolean } {
  if (r.ok) return { ok: true, text: `✓ Conta ${r.n} removida do rodízio.` };
  return { ok: false, text: `✗ A conta não saiu do rodízio: ${r.mensagem}.` };
}
/**
 * O que cada pessoa vê do rodízio do Claude Code Global no tutorial "Contas" (decisão do dono, 16 dez 2026). No Claude
 * Code Compartilhado, a lista conta a conta (número, percentuais, estado) e os limiares de troca são coisa de quem
 * cuida da máquina: só o super admin os vê. O participante vê só as contas que ele mesmo pôs no rodízio (precisa saber
 * quando a dele caiu). Fora do Compartilhado nada muda: a máquina é de quem a usa. Na lateral a lista não aparece
 * mais, para ninguém: repetia o que o tutorial já mostra.
 */
export function rodizioParaQuem(linhas: LinhaDoRodizio[], p: { compartilhado: boolean; superAdmin: boolean }): { completo: boolean; tutorial: LinhaDoRodizio[]; limiares: boolean } {
  const completo = !p.compartilhado || p.superAdmin;
  return { completo, tutorial: completo ? linhas : linhas.filter((l) => l.sua), limiares: completo };
}
/** A frase embaixo do Claude Code Global para o participante do Compartilhado, que não vê as contas dos outros. */
export const DICA_DO_PARTICIPANTE = (suas: number): string => suas > 0
  ? "As contas de todos os participantes respondem em rodízio nesta máquina. Aqui aparece só a sua; o administrador cuida das outras."
  : "As contas de todos os participantes respondem em rodízio nesta máquina; o administrador cuida delas.";
/**
 * O que o super admin lê embaixo da lista do rodízio quando a máquina o deixa tirar contas dali; para os demais, a
 * frase de sempre (quem tira é o administrador).
 */
export const DICA_SUPER_TIRA = "Você é super admin: «Remover» tira a conta do rodízio desta máquina. Se ela for de um participante, ele entra de novo com ela para voltar.";

/**
 * O tom do recado do cartão das contas, e a classe que o pinta: o que deu certo em verde, o erro em vermelho e o que
 * ainda está em andamento sem cor. Antes todo recado saía em vermelho, e "✓ A sua conta entrou no rodízio" parecia erro.
 */
export type TomDoRecado = "ok" | "bad" | "andamento";
export const classeDoRecado = (tom: TomDoRecado): string => (tom === "ok" ? "hint audio-ok" : tom === "bad" ? "hint guide-pair-note" : "hint");

/**
 * Erro do chat de quem precisa de uma conta própria no rodízio e não tem (`conta_exigida`): o motivo e o que fazer, no
 * lugar de "Backend indisponível". null = não é este erro.
 */
export function avisoContaExigidaNoChat(code: string | undefined): { title: string; text: string } | null {
  if (code !== "conta_exigida") return null;
  return {
    title: "Falta a sua conta do Claude no rodízio",
    text: "No Claude Code Compartilhado cada participante entra com uma conta do Claude dele (Pro, Max ou Team), e ela passa a atender você e os outros. Enquanto isso o Claude não responde aqui; Configurações, «Permitir suporte» e «Este computador» continuam funcionando.",
  };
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
