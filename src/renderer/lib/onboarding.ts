/**
 * Onboarding guiado da primeira vez: a pessoa executa cada ação e o app só orienta. Puro (sem DOM):
 * passos, avanço por evento e o sorteio do feedback, testáveis com node --test.
 */
import { porPlataforma } from "./plataforma.js";
import { dica } from "./teclas.js";

/** O que o renderer observa acontecer; cada passo espera um deles. */
export type OnboardEvent = "sidebar" | "palette-open" | "palette-close" | "settings-closed" | "new-tab";

export interface OnboardStep {
  id: "sidebar" | "palette" | "settings" | "new";
  title: string;
  text: string;
  /** Evento que conclui o passo. */
  completes: OnboardEvent;
  /** Evento que precisa ter acontecido antes (ex.: abrir a paleta antes de fechá-la contar). */
  after?: OnboardEvent;
}

export const ONBOARD_STEPS: readonly OnboardStep[] = [
  { id: "sidebar", title: "Lista de conversas", text: dica("Ela fica recolhida por padrão. Abra com o botão de lista, à esquerda das abas, ou com Cmd + B."), completes: "sidebar" },
  { id: "palette", title: "Paleta de comandos", text: dica("Aperte Cmd + K DUAS vezes: a primeira abre a paleta, que acha conversas e ações pelo nome; a segunda fecha. O passo só conclui quando ela fechar."), completes: "palette-close", after: "palette-open" },
  { id: "settings", title: "Configurações", text: porPlataforma("Aperte Cmd + vírgula (⌘ ,) DUAS vezes: a primeira abre as Configurações, o mesmo atalho de preferências de todo app do Mac; a segunda fecha. Entre uma e outra, espie as seções.", "Aperte Ctrl + vírgula DUAS vezes: a primeira abre as Configurações; a segunda fecha. Entre uma e outra, espie as seções."), completes: "settings-closed" },
  { id: "new", title: "Primeira conversa", text: dica("Aperte Cmd + N, ou clique no botão Novo, para criar a primeira conversa. A primeira mensagem vai sozinha."), completes: "new-tab" },
];

/**
 * Boas-vindas no fim do tour: mensagem local (não vai ao agente, não gasta nada e não falha sem login). Com o
 * Claude Code deslogado na máquina, explica que falta entrar; o renderer põe o botão "Entrar no Claude Code".
 * `loggedIn` null = não deu para saber (ex.: este Mac): segue como logado.
 */
export function welcomeMessage(machine: string, loggedIn: boolean | null): string {
  const head = `**Bem-vindo ao meu-bot.** Você está falando com o seu bot (**${machine}**): ele lê, escreve e faz as tarefas por você.`;
  if (loggedIn === false) {
    return `${head}\n\nPara ele responder, falta **entrar no Claude Code**: é o **tutorial 1**. O link abre no navegador e você cola o código no passo 1; leva um minuto.`;
  }
  return [
    head, "",
    "Algumas ideias para começar:",
    "- \"O que você consegue fazer por mim?\"",
    "- \"Resuma o que mudou no projeto hoje.\"",
    "- Conectar o WhatsApp: **Tutoriais**, na lateral.",
    "",
    "Escreva abaixo quando quiser.",
  ].join("\n");
}
/** Aviso ao pular: deixa claro que acabou e como refazer. */
export const SKIPPED_MESSAGE = { title: "Tour pulado", text: "Tudo bem. Para fazer depois: Tutoriais, na lateral, › Tour do meu-bot. Ou ligue \"Onboarding\" no rodapé do seletor." };
/** Convite da primeira abertura: o tour só começa se a pessoa aceitar. */
export const TOUR_INVITE = { title: "Vamos fazer um tour", text: "Quer que eu te mostre a lateral, a paleta de comandos, as configurações e a primeira conversa, ou prefere explorar por conta própria?" };
/** Cartão do tour em Tutoriais (o primeiro da lista). */
export const TOUR_CARD = { title: "Tour do meu-bot", summary: "A lateral, a paleta de comandos, as configurações e a primeira conversa, em quatro ações suas.", minutes: 1 };
/** Transição de encerramento, mostrada no cartão por alguns segundos. */
export const FINAL_MESSAGE = { title: "Isso é tudo", text: "Fim do tour. Agora te levo aos Tutoriais para o próximo passo; a conversa fica na aba dela." };

/**
 * O que do tour fica na tela: o cartão (passo atual ou despedida), os mascotes e o convite ("Vamos fazer um tour", ou a
 * pergunta da assinatura de IA). Com uma página na frente (Tutoriais, Módulos, Navegador…) nenhum deles aparece: moram
 * na tela inicial e voltam quando a página sai da frente. O mesmo vale para o vídeo do tour (`video`), que roda antes
 * do primeiro passo: com ele na tela o cartão não aparece, mesmo que haja um (a despedida de um tour anterior).
 */
export interface TourNaTela { cartao: boolean; mascotes: boolean; convite: boolean; video: boolean }
export function tourNaTela(e: { cartao: boolean; mascotes: number; convite: boolean; paginaNaFrente: boolean; video?: boolean }): TourNaTela {
  const livre = !e.paginaNaFrente;
  const video = e.video === true;
  return { cartao: e.cartao && livre && !video, mascotes: e.mascotes > 0 && livre && !video, convite: e.convite && livre, video: video && livre };
}
/** Sem conversa nenhuma, a última página aberta toma a frente, menos com o tour, o convite ou o vídeo do tour abertos: a tela inicial é deles. */
export const telaInicialDoTour = (e: { cartao: boolean; convite: boolean; video?: boolean }): boolean => e.cartao || e.convite || e.video === true;
/**
 * Em que tela o tour (vídeo, cartão e mascotes) começa. Ele mora na frente do painel das conversas: com uma conversa
 * que já tem mensagens aberta, ficava por cima do texto dela. Então começa numa conversa vazia: a ativa, se estiver
 * vazia; senão a vazia mais recente; sem nenhuma, uma conversa nova. Sem conversa alguma, a tela inicial, como sempre.
 */
export type OndeOTour = { tipo: "tela-inicial" } | { tipo: "conversa"; id: string } | { tipo: "nova" };
export function ondeOTourComeca(conversas: readonly { id: string; vazia: boolean }[], ativa: string | null): OndeOTour {
  if (conversas.length === 0) return { tipo: "tela-inicial" };
  const vazias = conversas.filter((c) => c.vazia);
  const escolhida = vazias.find((c) => c.id === ativa) ?? vazias.at(-1);
  return escolhida === undefined ? { tipo: "nova" } : { tipo: "conversa", id: escolhida.id };
}
/**
 * O tour começa pelo vídeo (26 s, sem som) que mostra as ações antes de pedi-las? Não para quem pediu menos movimento
 * no sistema: aí o primeiro passo aparece direto, como antes.
 */
export const tourComecaPeloVideo = (e: { menosMovimento: boolean }): boolean => !e.menosMovimento;

export interface OnboardState { step: number; armed: boolean }
export const initialOnboardState = (): OnboardState => ({ step: 0, armed: false });

export interface OnboardAdvance { state: OnboardState; advanced: boolean; finished: boolean }

/** Aplica um evento ao estado: só o evento do passo atual avança; os outros são ignorados. */
export function advanceOnboard(state: OnboardState, ev: OnboardEvent): OnboardAdvance {
  const step = ONBOARD_STEPS[state.step];
  if (step === undefined) return { state, advanced: false, finished: true };
  if (step.after !== undefined && ev === step.after) return { state: { ...state, armed: true }, advanced: false, finished: false };
  if (ev !== step.completes || (step.after !== undefined && !state.armed)) return { state, advanced: false, finished: false };
  const next = state.step + 1;
  return { state: { step: next, armed: false }, advanced: true, finished: next >= ONBOARD_STEPS.length };
}

export type Feedback = { kind: "text"; text: string } | { kind: "icon"; text: string } | { kind: "none" };

const PHRASES = ["Isso.", "Boa.", "Simples assim.", "Mais um.", "Fluiu.", "Já era.", "Era só isso."];
const ICONS = ["✓", "✨", "👌", "🎯", "🙌", "⚡"];

/** Feedback pequeno e variado: às vezes frase, às vezes ícone, às vezes nada; nunca repete o anterior. */
export function pickFeedback(rand: () => number = Math.random, previous?: Feedback): Feedback {
  const r = rand();
  const pool = (list: readonly string[]): readonly string[] => (previous !== undefined && previous.kind !== "none" ? list.filter((x) => x !== previous.text) : list);
  const pick = (list: readonly string[]): string => list[Math.min(list.length - 1, Math.floor(rand() * list.length))] ?? list[0]!;
  if (r < 0.4) return { kind: "text", text: pick(pool(PHRASES)) };
  if (r < 0.7) return { kind: "icon", text: pick(pool(ICONS)) };
  if (previous?.kind === "none") return { kind: "icon", text: pick(ICONS) };
  return { kind: "none" };
}

// ---- Primeira abertura (staging): "Você já tem assinatura de IA?" antes do tour. Leva direto ao tutorial da conta
// que a pessoa tem; quem não tem nenhuma vai ao modo grátis (onde ele existe) ou vê como assinar.

export type AiChoice = "claude" | "nenhuma";

export interface AiChoiceOption { id: AiChoice; title: string; text: string }

export const AI_CHOICE_INVITE = { title: "Você já tem assinatura de IA?", text: "O agente pensa com a sua conta de IA. Diga se já tem uma e eu te levo direto ao passo a passo." };

export const AI_CHOICES: readonly AiChoiceOption[] = [
  { id: "claude", title: "Tenho Claude", text: "Plano Pro ou Max da Anthropic. Você entra na sua conta e o agente já responde." },
  { id: "nenhuma", title: "Não tenho nenhuma", text: porPlataforma("Eu te mostro como assinar. Um modo grátis, rodando no seu Mac, está a caminho.", "Eu te mostro como assinar. Um modo grátis, rodando na máquina do seu bot, está a caminho.") },
];

/** Painel de quem escolheu "Não tenho nenhuma". */
export const AI_NONE_INFO = {
  title: "Para o agente responder, ele precisa de uma IA",
  text: "Assine o Claude e volte: a entrada na conta fica em Tutoriais, no tutorial 1.",
  soon: porPlataforma("Em breve: modo grátis no Mac. Ele sugere as respostas e você aprova antes de enviar.", "Em breve: modo grátis na máquina do seu bot. Ele sugere as respostas e você aprova antes de enviar."),
  links: [
    { label: "Assinar o Claude", url: "https://claude.ai" },
  ],
} as const;

/** "Não tenho nenhuma" quando o modo grátis (tutorial 16) existe nesta janela: leva direto à instalação. */
export const AI_NONE_GRATIS: AiChoiceOption = { id: "nenhuma", title: "Não tenho nenhuma", text: "Comece de graça: eu instalo um modelo que roda no próprio computador. Dá para assinar o Claude depois." };

/** As opções com o texto certo do "Não tenho nenhuma" (com o modo grátis, ele instala; sem, mostra como assinar). */
export const comModoGratis = (opcoes: readonly AiChoiceOption[], gratis: boolean): readonly AiChoiceOption[] =>
  gratis ? opcoes.map((o) => (o.id === "nenhuma" ? AI_NONE_GRATIS : o)) : opcoes;

/** Tutorial que abre para cada escolha; "nenhuma" não tem conta para entrar (null). */
export function tutorialDaEscolha(c: AiChoice): "claude-login" | null {
  return c === "claude" ? "claude-login" : null;
}

export interface AiAccounts { claude: { loggedIn: boolean | null; global: boolean } }

/** Com o Claude Code Global do admin a conta já existe (tutorial 1 concluído): a pergunta não aparece. */
export const pularEscolhaIa = (a: AiAccounts): boolean => a.claude.global;

/** Opção já marcada a partir da conta logada; nada logado (ou não consultado) = nenhuma marcada. */
export function preselecao(a: AiAccounts): AiChoice | null {
  return a.claude.loggedIn === true ? "claude" : null;
}

const AI_CHOICE_IDS: readonly string[] = AI_CHOICES.map((o) => o.id);
/**
 * Lê a escolha guardada (localStorage). Valor de uma versão anterior: "ambos" tinha o Claude e vira "claude"; qualquer
 * outra coisa (inclusive a opção que não existe mais) = sem escolha, e a pergunta volta sem nada marcado.
 */
export const parseAiChoice = (raw: string | null): AiChoice | null => (raw === "ambos" ? "claude" : raw !== null && AI_CHOICE_IDS.includes(raw) ? (raw as AiChoice) : null);
