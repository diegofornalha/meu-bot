/** Textos da seção "Contas do Claude" (tutorial 1): estado, uso e aviso de "todas no limite". Puro: testável. */
import type { ConferenciaDoRodizio, ContaClaudeEstado, ContaClaudeEvento, ContaClaude, ContasClaudeView, EntregaDeConta, RegrasDoRodizio, RetiradaDoRodizio } from "../../shared/ipc";
import { AGORA, nivelDoPct, timeUntil } from "./status-line.js";

/** "17:05" no fuso deste Mac para um epoch em segundos. */
export const horaLocal = (epochS: number): string => new Date(epochS * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Rótulo curto do estado da conta, como aparece na lista. */
export function estadoTexto(c: ContaClaude, atual: string | null, nowMs = Date.now()): { text: string; tone: "ok" | "warn" | "err" | "muted" } {
  if (c.pausada === true) return { text: "pausada", tone: "warn" };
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
/** Uma janela de uso pronta para a barra: o percentual (0 a 100), a cor perto do limite e em quanto tempo ela zera. */
export interface MedidaDeUso { pct: number; nivel: "warn" | "bad" | null; prazo: string | null }
const medidaDeUso = (w: { pct: number; resets: number | null } | null, nowMs: number): MedidaDeUso | null => {
  if (w === null || !Number.isFinite(w.pct)) return null;
  const pct = Math.max(0, Math.min(100, Math.round(w.pct)));
  return { pct, nivel: nivelDoPct(pct) ?? null, prazo: w.resets !== null && w.resets * 1000 > nowMs ? timeUntil(w.resets, nowMs) : null };
};
export interface LinhaDoRodizio { /** O número fixo da conta na máquina ("Conta 3"). */ n: number; nome: string; uso: string; /** As duas janelas, para as barras do cartão; null sem dado e na conta fora do rodízio. */ sessao: MedidaDeUso | null; semanal: MedidaDeUso | null; estado: string; tone: "ok" | "warn" | "err" | "muted"; atual: boolean; /** Foi este usuário quem pôs a conta no rodízio. */ sua: boolean; /** A máquina deixa este usuário (o super admin) tirar esta conta do rodízio. */ tira: boolean; /** O e-mail da conta, quando a máquina o mandou: nas contas da própria pessoa e, para o super admin, em todas. */ email: string | null }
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
    const fora = estado === "bloqueada";
    out.push({ n, nome, uso, sessao: fora ? null : medidaDeUso(sessao, nowMs), semanal: fora ? null : medidaDeUso(semanal, nowMs), estado: st.text, tone: st.tone, atual, sua, tira: x.tira === true, email });
  }
  return out;
}

// ---- Claude Code Compartilhado: cada participante entra com uma conta do Claude, e todos usam todas.
/**
 * As regras do rodízio para este usuário, como vieram na conta global da lista. O dado é da máquina: só `true` liga, e
 * quem não é exigido está em dia. null = a máquina não manda regras (backend ou intermediário de antes): a tela segue
 * como era. `confere` só entra quando a máquina disse `true`: este usuário manda reler o uso de todas as contas.
 */
export function regrasDoRodizio(view: ContasClaudeView | null): RegrasDoRodizio | null {
  const g = view?.contas.find((c) => c.global === true);
  const r = g?.regras as Partial<Record<keyof RegrasDoRodizio, unknown>> | undefined;
  if (r === undefined || r === null || typeof r !== "object") return null;
  const exige = r.exige === true;
  const suas = typeof r.suas === "number" && Number.isInteger(r.suas) && r.suas >= 0 && r.suas <= 99 ? r.suas : 0;
  const cortesiaAte = typeof r.cortesiaAte === "string" && !Number.isNaN(Date.parse(r.cortesiaAte)) ? r.cortesiaAte : null;
  return { aceitaContas: r.aceitaContas === true, exige, emDia: !exige || r.emDia === true, suas, cortesiaAte, ...(r.confere === true ? { confere: true } : {}) };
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
  if (r.suas > 0) return { tone: "ok", text: `${tem.charAt(0).toUpperCase()}${tem.slice(1)} e ${r.suas === 1 ? "atende" : "atendem"} você e os outros participantes.` };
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
 * O recado depois do "Conferir tudo" do super admin: quantas contas tiveram o uso relido, quantas não responderam (e
 * ficaram como estavam), ou o motivo de a máquina não ter conferido.
 */
export function textoDaConferencia(r: ConferenciaDoRodizio): { text: string; ok: boolean } {
  if (!r.ok) return { ok: false, text: `✗ Os limites não foram conferidos: ${r.mensagem}.` };
  const contas = (n: number): string => (n === 1 ? "1 conta" : `${n} contas`);
  if (r.conferidas === 0) return { ok: false, text: r.falhas === 0 ? "✗ Nenhuma conta com login para conferir." : `✗ Nenhuma conta respondeu agora (${contas(r.falhas)}): os limites ficaram como estavam.` };
  if (r.falhas === 0) return { ok: true, text: `✓ Limites atualizados: ${contas(r.conferidas)}.` };
  return { ok: true, text: `✓ Limites atualizados em ${r.conferidas} de ${contas(r.conferidas + r.falhas)}; ${r.falhas === 1 ? "1 não respondeu e ficou como estava" : `${r.falhas} não responderam e ficaram como estavam`}.` };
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

// ---- O tutorial "Mais contas do Claude" no desenho de 19 dez 2026: cartões de explicação e um cartão por conta.
/** Um cartão de explicação do rodízio (ícone, título e uma frase). */
export interface ExplicacaoDoRodizio { icone: "arrow-right-left" | "globe" | "users-round"; titulo: string; texto: string }
/**
 * Os cartões de explicação que valem para esta máquina: a troca automática sempre; o Claude Code Global só quando ele
 * está na lista; o Claude Code Compartilhado só quando a máquina aceita no rodízio a conta de cada participante.
 */
export function explicacoesDoRodizio(view: ContasClaudeView | null): ExplicacaoDoRodizio[] {
  const global = view?.contas.some((c) => c.global === true) === true;
  const compartilhado = regrasDoRodizio(view)?.aceitaContas === true;
  const out: ExplicacaoDoRodizio[] = [{
    icone: "arrow-right-left", titulo: "Responde a conta com mais folga",
    texto: compartilhado
      ? "Quando uma chega ao limite, a próxima assume sozinha, e a conversa continua do ponto em que parou."
      : "Quando uma bate o limite, a próxima assume sozinha no app, no WhatsApp e no Terminal. A conversa continua do ponto em que parou.",
  }];
  if (global) out.push({
    icone: "globe", titulo: "Claude Code Global",
    texto: compartilhado
      ? "As contas do rodízio respondem por todos nesta máquina, uma de cada vez."
      : "As contas do admin respondem primeiro por todos nesta máquina. As suas são a reserva quando elas chegam ao limite.",
  });
  if (compartilhado) out.push({ icone: "users-round", titulo: "Claude Code Compartilhado", texto: "A conta em que você entra vai para o rodízio de todos: atende você e os outros participantes." });
  return out;
}

/** O que dá para fazer numa conta, na ordem em que os botões aparecem. Quem desenha liga cada um à ação dele. */
export type AcaoDaConta = "tirar" | "por-no-rodizio" | "entrar-no-rodizio" | "entrar" | "usar-agora" | "conferir" | "desligar" | "ligar" | "sair" | "remover";
export type TomDoSelo = "ok" | "aviso" | "erro" | "neutro";
/** Uma conta pronta para o cartão dela: avatar, título, selos, as duas barras e os botões. */
export interface CartaoDeConta {
  /** `rodizio`: uma conta atrás do Claude Code Global; `propria`: uma conta desta pessoa nesta máquina; `global`: o Claude Code Global inteiro, quando a máquina não conta as contas dele. */
  tipo: "rodizio" | "propria" | "global";
  /** O número da conta no rodízio (para tirá-la de lá); null fora dele. */
  n: number | null;
  /** O id da conta desta máquina (para entrar, conferir, desligar…); null nas do rodízio. */
  id: string | null;
  iniciais: string; titulo: string; sub: string | null;
  selos: { texto: string; tom: TomDoSelo }[];
  emUso: boolean; sua: boolean;
  sessao: MedidaDeUso | null; semanal: MedidaDeUso | null;
  acoes: AcaoDaConta[];
  /** O que aparece no lugar do botão quando não há o que fazer ("conta do admin"). */
  nota: string | null;
}
/** As contas na ordem da tela: as do rodízio, a frase que as explica e as contas da própria pessoa nesta máquina. */
export interface ContasNaTela { rodizio: CartaoDeConta[]; dica: string | null; proprias: CartaoDeConta[]; /** A pessoa vê o rodízio inteiro (fora do Compartilhado, ou super admin). */ completo: boolean; compartilhado: boolean; /** O "Conferir tudo" do topo: super admin na conta e a máquina disse que ele pode (`confere` nas regras). */ confereTudo: boolean }

const TOM_DO_SELO: Record<"ok" | "warn" | "err" | "muted", TomDoSelo> = { ok: "ok", warn: "aviso", err: "erro", muted: "neutro" };
/** "pronta" é o estado de sempre: sai sem cor, para o verde ficar com a conta que está respondendo. */
const seloDoEstado = (text: string, tone: "ok" | "warn" | "err" | "muted"): { texto: string; tom: TomDoSelo } => ({ texto: text, tom: text === "pronta" ? "neutro" : TOM_DO_SELO[tone] });
/** As letras do avatar: as duas primeiras do e-mail; sem e-mail, a inicial do rótulo e o número ("Conta 3" → "C3", "Login padrão" → "LP"). */
export function iniciaisDaConta(email: string | null, rotulo: string): string {
  const doEmail = email === null ? "" : (email.split("@")[0] ?? "").replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2);
  if (doEmail !== "") return doEmail.toUpperCase();
  const p = rotulo.trim().split(/\s+/).map((x) => x.replace(/[^\p{L}\p{N}]/gu, "")).filter((x) => x !== "");
  const segunda = p[1] === undefined ? "" : /^\d+$/.test(p[1]) ? p[1].slice(0, 2) : (p[1][0] ?? "");
  return `${p[0]?.[0] ?? "?"}${segunda}`.toUpperCase();
}
/**
 * O modelo da lista "Contas do Claude nesta máquina": um cartão por conta. As do rodízio do Claude Code Global passam
 * por `linhasDoRodizio` e `rodizioParaQuem`, então a regra de privacidade é a de sempre: o e-mail só entra quando a
 * máquina o mandou, e o participante do Compartilhado só recebe as contas dele. `tiraDoRodizio` é o papel na conta
 * (super admin); o botão "tirar" pede também a marca da máquina em cada conta. `travada`: máquina do produto, onde só o
 * super admin sai do login padrão ou remove uma conta. `confere`: o papel na conta deixa conferir todas (super admin);
 * o "Conferir tudo" pede também a marca da máquina nas regras do rodízio, como o "tirar".
 */
export function cartoesDeConta(view: ContasClaudeView, p: { superAdmin: boolean; tiraDoRodizio: boolean; travada: boolean; confere?: boolean }, nowMs = Date.now()): ContasNaTela {
  const regras = regrasDoRodizio(view);
  const compartilhado = regras?.aceitaContas === true;
  const out: ContasNaTela = { rodizio: [], dica: null, proprias: [], completo: !compartilhado || p.superAdmin, compartilhado, confereTudo: p.confere === true && regras?.confere === true };
  for (const c of view.contas) {
    if (c.global === true) {
      const quem = rodizioParaQuem(linhasDoRodizio(c.rodizio, nowMs), { compartilhado, superAdmin: p.superAdmin });
      const linhas = quem.tutorial;
      const superTira = p.tiraDoRodizio && linhas.some((l) => l.tira);
      for (const l of linhas) {
        const doAdmin = !l.sua && (superTira ? !l.tira : !compartilhado);
        const selos: CartaoDeConta["selos"] = [];
        if (l.atual && l.estado !== "em uso") selos.push({ texto: "em uso", tom: "ok" });
        selos.push(seloDoEstado(l.estado, l.tone));
        if (l.sua) selos.push({ texto: "sua", tom: "neutro" });
        const partes = [l.email !== null ? `Conta ${l.n}` : null, doAdmin ? "admin" : null].filter((x): x is string => x !== null);
        out.rodizio.push({
          tipo: "rodizio", n: l.n, id: null, iniciais: iniciaisDaConta(l.email, `Conta ${l.n}`), titulo: l.email ?? `Conta ${l.n}`, sub: partes.length > 0 ? partes.join(" · ") : null,
          selos, emUso: l.atual, sua: l.sua, sessao: l.sessao, semanal: l.semanal,
          acoes: superTira && l.tira ? ["tirar"] : [], nota: superTira && !l.tira ? "conta do admin" : null,
        });
      }
      if (linhas.length === 0) {
        // A máquina não contou as contas (intermediário de antes) ou a pessoa não vê nenhuma: o global inteiro, com o estado dele.
        const st = estadoTexto(c, view.atual, nowMs);
        out.rodizio.push({
          tipo: "global", n: null, id: null, iniciais: "CG", titulo: "Claude Code Global", sub: "do administrador", selos: [seloDoEstado(st.text, st.tone)],
          emUso: st.text === "em uso", sua: false, sessao: c.logada ? medidaDeUso(c.uso.sessao, nowMs) : null, semanal: c.logada ? medidaDeUso(c.uso.semanal, nowMs) : null, acoes: [], nota: null,
        });
      }
      out.dica = !quem.completo
        ? DICA_DO_PARTICIPANTE(linhas.length)
        : superTira
        ? `Respondem por todos nesta máquina, em rodízio.${compartilhado ? " As marcadas como «sua» foram postas por você." : ""} ${DICA_SUPER_TIRA}`
        : compartilhado
        ? "Respondem por todos nesta máquina, em rodízio. As marcadas como «sua» foram postas por você; só o administrador tira uma conta do rodízio."
        : linhas.length > 1
        ? "Do admin: respondem primeiro por todos nesta máquina, em rodízio (quando uma chega ao limite, a próxima assume). As suas contas abaixo são a reserva quando todas chegam ao limite."
        : "Do admin: responde primeiro por todos nesta máquina. As suas contas abaixo são a reserva quando ele chega ao limite.";
      continue;
    }
    // No Compartilhado o login da máquina não é caminho: deslogado, não aparece (a conta entra pelo botão do rodízio).
    // Fora dele, também some quando outra conta já responde (uma adicionada logada, ou o Global): deslogado, o cartão
    // não responde nem gasta, e o selo vermelho só sugeria um problema (decisão do dono, 21 dez 2026). Sozinho na
    // máquina ele fica: é o caminho para entrar.
    if (c.padrao && !c.logada && (compartilhado || view.contas.some((o) => o !== c && (o.global === true || o.logada)))) continue;
    // Conta que está aqui e ainda não foi para o rodízio (a entrega não terminou, ou o login ficou pela metade).
    const isoladaDoRodizio = compartilhado && !c.padrao;
    const st = estadoTexto(c, view.atual, nowMs);
    const acoes: AcaoDaConta[] = [];
    // Pausada pelo fim do plano: não há o que ligar nem conferir; ela volta com a assinatura, ou sai.
    if (c.pausada === true) { /* só o "remover", abaixo */ }
    else if (isoladaDoRodizio) acoes.push(c.logada ? "por-no-rodizio" : "entrar-no-rodizio");
    else if (!c.logada || c.uso.estado === "bloqueada") acoes.push("entrar");
    if (c.uso.estado === "esgotada" && c.pausada !== true) acoes.push("usar-agora");
    if (c.pausada !== true) acoes.push("conferir");
    if (!isoladaDoRodizio && c.pausada !== true) acoes.push(c.ativa ? "desligar" : "ligar");
    if (c.padrao && c.logada && !p.travada) acoes.push("sair");
    if (!c.padrao && !p.travada) acoes.push("remover");
    out.proprias.push({
      tipo: "propria", n: null, id: c.id, iniciais: iniciaisDaConta(c.email, c.rotulo), titulo: c.email ?? c.rotulo, sub: c.email !== null && !c.rotulo.includes(c.email) ? c.rotulo : null,
      selos: [isoladaDoRodizio ? { texto: c.logada ? "ainda fora do rodízio" : "login não concluído", tom: "aviso" } : seloDoEstado(st.text, st.tone)],
      emUso: !isoladaDoRodizio && st.text === "em uso", sua: true, sessao: c.logada ? medidaDeUso(c.uso.sessao, nowMs) : null, semanal: c.logada ? medidaDeUso(c.uso.semanal, nowMs) : null, acoes, nota: null,
    });
  }
  return out;
}
/**
 * A chave de um cartão para "Ocultar": a conta do rodízio pelo número fixo dela, a conta desta pessoa pelo id. O cartão
 * "Claude Code Global" inteiro (a máquina não contou as contas) não se oculta: null.
 */
export function chaveDoCartao(k: CartaoDeConta): string | null {
  if (k.tipo === "rodizio" && k.n !== null) return `rodizio:${k.n}`;
  if (k.tipo === "propria" && k.id !== null) return `propria:${k.id}`;
  return null;
}
/** As chaves ocultas guardadas (JSON de lista de textos); lixo vira lista vazia. */
export function lerOcultas(bruto: string | null): Set<string> {
  try {
    const v = JSON.parse(bruto ?? "[]") as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^(rodizio|propria):\S{1,80}$/.test(x)).slice(0, 200) : []);
  } catch { return new Set(); }
}
/**
 * Tira da lista os cartões que a pessoa ocultou neste computador e os devolve à parte, para a área "Ocultas". Só a
 * vista muda: a conta segue no rodízio e na contagem do topo.
 */
export function separarOcultas(t: ContasNaTela, ocultas: ReadonlySet<string>): { tela: ContasNaTela; ocultas: CartaoDeConta[] } {
  const fora: CartaoDeConta[] = [];
  const filtra = (l: CartaoDeConta[]): CartaoDeConta[] => l.filter((k) => { const c = chaveDoCartao(k); if (c !== null && ocultas.has(c)) { fora.push(k); return false; } return true; });
  return { tela: { ...t, rodizio: filtra(t.rodizio), proprias: filtra(t.proprias) }, ocultas: fora };
}
/**
 * Os números do topo da lista: "4 contas", "2 suas", "1 em uso". Número que seria zero não aparece; "suas" só quando
 * não são todas. Quem não vê o rodízio inteiro (participante do Compartilhado) não lê um total que seria só o dele.
 */
export function contagemDasContas(t: ContasNaTela): string[] {
  const contas = [...t.rodizio, ...t.proprias].filter((c) => c.tipo !== "global");
  const suas = contas.filter((c) => c.sua).length, emUso = contas.filter((c) => c.emUso).length;
  const out: string[] = [];
  if (t.completo && contas.length > 0) out.push(contas.length === 1 ? "1 conta" : `${contas.length} contas`);
  if (suas > 0 && (!t.completo || suas < contas.length)) out.push(suas === 1 ? "1 sua" : `${suas} suas`);
  if (emUso > 0) out.push(`${emUso} em uso`);
  return out;
}
/** A linha do passo concluído do tutorial 2: quantas contas a pessoa pôs. null sem nenhuma. */
export function resumoDasContas(claude: { contasExtras: number; global: boolean; soContas?: boolean }): string | null {
  const n = claude.contasExtras;
  if (!Number.isInteger(n) || n <= 0) return null;
  if (claude.global) return n === 1 ? "1 conta sua no rodízio" : `${n} contas suas no rodízio`;
  // Sem o login padrão não há "principal": as contas adicionadas são todas as contas.
  if (claude.soContas === true) return n === 1 ? "1 conta" : `${n} contas`;
  return n === 1 ? "1 conta além da principal" : `${n} contas além da principal`;
}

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
  if (view.contas.every((c) => !c.logada || !c.ativa || c.pausada === true)) return "Nenhuma conta logada e ligada: entre em uma conta para o agente responder pelo Claude.";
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
    text: "Não é falha do meu-bot nem da máquina: o Claude limita o uso por conta e o reserva também esgotou. Dá para esperar a volta do limite, usar mais de uma conta do Claude (tutorial 2, «Mais contas do Claude»; no plano gratuito, pode pedir o adicional em Módulos) ou pedir ao admin uma conta a mais.",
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

/** O que estas funções leem do login da máquina (`ClaudeAuthInfo`). */
type LoginDaMaquina = { loggedIn: boolean; email?: string | null; global?: boolean; contas?: number };
/**
 * O Claude responde nesta máquina? Pelo login padrão, pelo Claude Code Global ou por alguma conta adicionada pronta.
 * null = ainda não consultado. É a pergunta da lateral, do tutorial 1, das boas-vindas e do modo grátis; o `loggedIn`
 * sozinho só serve a quem quer saber do login padrão (o "Sair").
 */
export const claudeResponde = (a: LoginDaMaquina | null | undefined): boolean | null =>
  a === null || a === undefined ? null : a.loggedIn || a.global === true || (a.contas ?? 0) > 0;
/** Quantas contas adicionadas respondem sozinhas, sem o login padrão nem o Global. 0 = não é o caso. */
export const soPelasContas = (a: LoginDaMaquina | null | undefined): number =>
  a === null || a === undefined || a.loggedIn || a.global === true ? 0 : Math.max(0, a.contas ?? 0);
/**
 * A linha "Claude Code" da lateral fora do Global: o texto, se está ligada (ponto verde), o botão e a dica. Sem o login
 * padrão mas com contas adicionadas prontas, a linha diz quantas e não oferece "entrar": o Claude já responde, e as
 * contas se mexem no tutorial 2 (o clique na linha o abre).
 */
export function linhaDoClaude(a: LoginDaMaquina): { texto: string; ligada: boolean; botao: "sair" | "entrar" | null; dica: string } {
  if (a.loggedIn) return { texto: `Claude Code · ${a.email ?? "logado"}`, ligada: true, botao: "sair", dica: "Conta do Claude Code nesta máquina" };
  const n = soPelasContas(a);
  if (n > 0) return { texto: `Claude Code · ${n === 1 ? "1 conta" : `${n} contas`}`, ligada: true, botao: null, dica: `O Claude responde ${n === 1 ? "pela conta adicionada" : `pelas ${n} contas adicionadas`} nesta máquina (tutorial 2). Clique para ver.` };
  return { texto: "Claude Code · deslogado", ligada: false, botao: "entrar", dica: "Conta do Claude Code nesta máquina" };
}
