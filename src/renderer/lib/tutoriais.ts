/**
 * Tutoriais: guias ao vivo do meu-bot, numa aba própria (como o Acervo). Cada um é um cartão com selo
 * ("COMECE POR AQUI · 4 PASSOS · 3 MIN"), título, resumo e "Começar". Ao começar, o cartão vira um guia no
 * estilo do onboarding: cada passo é uma ação da pessoa, o botão certo pulsa, e o passo se marca concluído
 * sozinho pelo estado real da máquina (QR já lido = concluído). Puro: as regras ficam aqui, testáveis.
 */
import type { ContaEstado, CrmLocal, ObjectiveInfo, OllamaStatus, QuickEntryStatus, StatusLineSegments, SupportInfo, UazapiInfo, WhatsappGroups, WhatsappStatus, CrmInfo, LinkPublicoInfo } from "../../shared/ipc";
import { type FallbackProvider, primarioNaCorrente, temOutroModelo, outroModeloPronto } from "./fallback.js";
import { grupoAlvo, nomeDoGrupo, quemEscolhido, quemResumo } from "./whatsapp-grupos.js";
import { uazapiInstanciaOk, uazapiNumeroOk, uazapiServidor, uazapiWebhookBom, uazapiWebhookOk } from "./uazapi.js";
import { porPlataforma, textoDaPlataforma } from "./plataforma.js";
import { dica } from "./teclas.js";
import { resumoDasContas } from "./contas-claude.js";

/**
 * O que mais o guia sabe além do WhatsApp: o suporte nesta máquina (null = ainda não consultado), a status
 * line do Claude (instalada? null = não consultado; `limits` = a conta já mostra Sessão/Semanal; `liberado` = o adicional
 * Status line ou o Pro, pela conta ou pela máquina, null = ainda não consultado) e a conta do
 * Claude Code (`loggedIn` null = não consultado; `firstReply` = alguma conversa desta máquina já teve resposta).
 */
export interface GuideContext {
  support: SupportInfo | null;
  statusLine: { installed: boolean | null; limits: boolean; segments: StatusLineSegments | null; liberado: boolean | null };
  /** `contasExtras` = contas isoladas logadas (além do login da máquina) mais as que a pessoa pôs no rodízio do Compartilhado; `trocas` = trocas automáticas já vistas (eventos). */
  /**
   * `loggedIn` = a máquina tem uma sessão do Claude que responde: o login dela, o Claude Code Global ou alguma conta
   * adicionada pronta (`claudeResponde`). `soContas` = responde só pelas contas adicionadas, sem o login da máquina.
   */
  claude: { loggedIn: boolean | null; email: string | null; soContas?: boolean; /** Responde pelo Claude Code Global do admin (a sessão já existe). */ global: boolean; firstReply: boolean; contasExtras: number; trocas: number; /** Plano gratuito com o adicional à venda: a pessoa usa só a conta dela. */ umaConta?: boolean };
  /** Guarda do WhatsApp: `possible` = o agente da máquina aceita a guarda (capacidade `guarda`; null = sem status ainda); `installed` = está lá? (null = não consultado). */
  guarda: { installed: boolean | null; possible: boolean | null };
  /** Tutorial 15: o agente da máquina aceita ligar/desligar o "digitando…" (capacidade `digitando`; null = sem status ainda). */
  digitando: { possible: boolean | null };
  /**
   * Tutorial 21: `possivel` = o Hermes desta máquina entrega o WhatsApp pela UAZAPI (false esconde o tutorial; null =
   * sem status ainda); `info` = o que a máquina leu da UAZAPI (null = ainda não consultado).
   */
  uazapi: { possivel: boolean | null; info: UazapiInfo | null };
  /**
   * Navegador (página de adicional: Pro ou o adicional dela): `access` = acesso pela licença (null = não consultado); `installed` = lado da máquina
   * (MCP + regra); `tabs` = abas abertas agora; `extensions` = extensões na sessão; `agentOn` = "agente pode usar".
   */
  navegador: { access: "ok" | "free" | "expired" | "unknown" | "assinatura" | null; installed: boolean | null; tabs: number; extensions: number; agentOn: boolean; /** Sites fixos no espaço de trabalho ativo. */ servicos: number; /** A extensão do CRM próprio (meu-bot-crm) está carregada na sessão. */ extensaoEmbutida: boolean };
  /**
   * Fallback entre contas: `primary` = modelo padrão desta máquina (quem responde sempre); `chain` = a corrente de
   * provedores que o backend informa (null = ainda não consultado), com quem está disponível.
   */
  fallback: { primary: string | null; chain: readonly FallbackProvider[] | null };
  /**
   * Tutorial 16 · modo grátis: `possible` = este Mac com chip Apple, ou a máquina por SSH que aguenta o modelo (Linux x86_64), no canal que já o oferece (false esconde o
   * tutorial e a linha; null = não consultado); `status` = o Ollama do meu-bot nesta máquina (null = não consultado).
   */
  ollama: { possible: boolean | null; status: OllamaStatus | null };
  /**
   * Tutorial 19 · Este computador (ponte local): `possivel` = a ficha do app pede a ponte e este computador é um Mac
   * (false esconde o tutorial; null = não consultado); `pasta` = a pasta escolhida; `ligada` = o Claude a alcança agora.
   */
  ponte: { possivel: boolean | null; pasta: string | null; ligada: boolean; /** Tutorial 20: o nível "acesso completo" está escolhido. */ completo: boolean };
  /** Tutorial 7: objetivo e nível gravados na máquina e a skill salva (null = ainda não consultado). */
  objective: ObjectiveInfo | null;
  /** Tutorial 17 (Pro): acesso pela licença (como o Navegador) e o estado na máquina (null = não consultado). */
  crm: { access: "ok" | "free" | "expired" | "unknown" | "assinatura" | null; info: CrmInfo | null; /** meu-bot-crm: pipelines do CRM da máquina e o padrão do WhatsApp (null = ainda não lido). */ local: CrmLocal | null };
  /**
   * Tutorial 10: grupos da máquina (null = não consultado), o grupo que a pessoa escolheu (jid; null = nenhum) e se
   * o agente já respondeu nesse grupo.
   */
  grupos: { info: WhatsappGroups | null; alvo: string | null; respondeu: boolean };
  /** Tutorial 11: contas de CLI desta máquina (Cloudflare, GitHub); null = ainda não consultado. */
  contas: readonly ContaEstado[] | null;
  /** Tutorial 12: o link público da pessoa nesta máquina (null = desligado pelo admin, máquina fora ou este Mac). */
  linkPublico: LinkPublicoInfo | null;
  /** Tutorial 12: false = esta conta não tem link por desenho (a janela é do root: o link é das contas de usuário); o tutorial some. */
  linkPublicoPossivel: boolean;
  /**
   * Tutorial 14 (Pro): `access` pela licença (como o Navegador; null = não lida); a Conta Google da máquina
   * (`conectado` já desconta `precisaReconectar`; `gmailEscreve` null = sem status) e os fatos que a página Gmail conta
   * ao guia (leu, buscou, mandou para a lixeira, desfez), que viram `lembrar` nos passos.
   */
  gmail: { access: "ok" | "free" | "expired" | "unknown" | "assinatura" | null; conectado: boolean; precisaReconectar: boolean; gmailEscreve: boolean | null; lido: boolean; buscou: boolean; lixeira: boolean; desfez: boolean };
  /** Tutorial 13: o atalho global da entrada rápida e se está registrado (null = as configurações ainda não chegaram). */
  quickEntry: { status: QuickEntryStatus | null; shortcut: string };
  /**
   * O que esta janela oferece de CRM, pela licença da máquina (não pela variante): `crmProprio` = o CRM próprio no Gmail
   * está liberado e é o motor em uso; `crmStreak` = o CRM pelo Streak é o caminho (plano gratuito, ou motor Streak).
   */
  produto: { planoExigido: "free" | "pro"; crmProprio: boolean; crmStreak: boolean };
  /**
   * Tutorial 22 · Jogo da cobrinha: `possivel` = esta janela tem a página Módulos, onde o módulo se instala (false esconde
   * o tutorial; null = a janela ainda está abrindo); `ligada` = o módulo está ligado nesta máquina (null = não lido).
   */
  cobrinha: { possivel: boolean | null; ligada: boolean | null };
  /**
   * Que fontes já foram consultadas nesta janela. "Ainda não consultei" não é "não feito": um tutorial cujas fontes
   * não chegaram fica "verificando", fora da contagem e do selo, em vez de aparecer como pendente e sumir depois.
   */
  known: Record<GuideSource, boolean>;
}
/** De onde vêm os fatos que concluem passos; cada tutorial declara as suas em `needs`. */
export type GuideSource = "whatsapp" | "claude" | "statusline" | "fallback" | "support" | "objective" | "guarda" | "navegador" | "crm" | "grupos" | "contas" | "linkpublico" | "quickentry" | "google" | "ollama" | "ponte" | "uazapi" | "cobrinha";
export const GUIDE_SOURCES: readonly GuideSource[] = ["whatsapp", "claude", "statusline", "fallback", "support", "objective", "guarda", "navegador", "crm", "grupos", "contas", "linkpublico", "quickentry", "google", "ollama", "ponte", "uazapi", "cobrinha"];
const noneKnown = (): Record<GuideSource, boolean> => ({ whatsapp: false, claude: false, statusline: false, fallback: false, support: false, objective: false, guarda: false, navegador: false, crm: false, grupos: false, contas: false, linkpublico: false, quickentry: false, google: false, ollama: false, ponte: false, uazapi: false, cobrinha: false });
export const emptyContext = (): GuideContext => ({
  support: null,
  statusLine: { installed: null, limits: false, segments: null, liberado: null },
  claude: { loggedIn: null, email: null, global: false, firstReply: false, contasExtras: 0, trocas: 0 },
  ollama: { possible: null, status: null },
  ponte: { possivel: null, pasta: null, ligada: false, completo: false },
  guarda: { installed: null, possible: null },
  digitando: { possible: null },
  uazapi: { possivel: null, info: null },
  navegador: { access: null, installed: null, tabs: 0, extensions: 0, agentOn: false, servicos: 0, extensaoEmbutida: false },
  fallback: { primary: null, chain: null },
  objective: null,
  quickEntry: { status: null, shortcut: "" },
  crm: { access: null, info: null, local: null },
  grupos: { info: null, alvo: null, respondeu: false },
  contas: null,
  linkPublico: null,
  linkPublicoPossivel: true,
  gmail: { access: null, conectado: false, precisaReconectar: false, gmailEscreve: null, lido: false, buscou: false, lixeira: false, desfez: false },
  produto: { planoExigido: "free", crmProprio: false, crmStreak: true },
  cobrinha: { possivel: null, ligada: null },
  known: noneKnown(),
});

/** Onde o guia aponta: o botão que deve pulsar enquanto o passo está pendente. */
/** `chat` leva à conversa do meu-bot (passo que se conclui vendo algo no rodapé). */
export type GuideTarget = "wa-line" | "wa-agent" | "wa-pair" | "wa-policy" | "chat" | "none";

/** O que a pessoa marcou à mão (o app não tem como ver uma mensagem de teste chegar). */
export interface GuideFlags { policyChosen: boolean; tested: boolean; statusTested: boolean; claudeSeen: boolean; fallbackChosen: boolean; fallbackSeen: boolean; guardaSeen: boolean; navAgentUsed: boolean; crmSeen: boolean; crmImportSeen: boolean; claudeReplied: boolean; gruposTested: boolean; githubPulado: boolean; cloudflareLogado: boolean; linkNomeVisto: boolean; quickUsado: boolean; digitandoVisto: boolean; gmailLido: boolean; gmailBuscou: boolean; gmailLixeira: boolean; ollamaReplied: boolean; ponteEntendi: boolean; completoEntendi: boolean; completoPedido: boolean; completoVolta: boolean; pontePedido: boolean; ponteVisto: boolean; cobrinhaJogou: boolean; cobrinhaVolta: boolean; /** Passos `lembrar` já vistos concluídos (fato que não se desfaz: abas fechadas não reabrem o tutorial). */ feitos?: string[]; number: string | null }
export const emptyFlags = (): GuideFlags => ({ policyChosen: false, tested: false, statusTested: false, claudeSeen: false, fallbackChosen: false, fallbackSeen: false, guardaSeen: false, navAgentUsed: false, crmSeen: false, crmImportSeen: false, claudeReplied: false, gruposTested: false, githubPulado: false, cloudflareLogado: false, linkNomeVisto: false, quickUsado: false, digitandoVisto: false, gmailLido: false, gmailBuscou: false, gmailLixeira: false, ollamaReplied: false, ponteEntendi: false, completoEntendi: false, completoPedido: false, completoVolta: false, pontePedido: false, ponteVisto: false, cobrinhaJogou: false, cobrinhaVolta: false, number: null });
/**
 * Marcações que um passo pode pedir ("Testei, funcionou") ou que o app grava sozinho (`ollamaReplied`: resposta com
 * X-Provider ollama-local; `fallbackChosen`: a pessoa escolheu o primário; `fallbackSeen`: uma resposta veio da reserva).
 */
export type GuideFlagName = "policyChosen" | "tested" | "statusTested" | "claudeSeen" | "fallbackChosen" | "fallbackSeen" | "guardaSeen" | "navAgentUsed" | "crmSeen" | "crmImportSeen" | "claudeReplied" | "gruposTested" | "githubPulado" | "cloudflareLogado" | "linkNomeVisto" | "quickUsado" | "digitandoVisto" | "gmailLido" | "gmailBuscou" | "gmailLixeira" | "ollamaReplied" | "ponteEntendi" | "completoEntendi" | "completoPedido" | "completoVolta" | "pontePedido" | "ponteVisto" | "cobrinhaJogou" | "cobrinhaVolta";

export interface GuideStep {
  id: string;
  title: string;
  /** Instrução curta de uma ação. */
  text: string;
  /** O texto no app que começa sem a Sessão na linha de uso (`caps.semSessaoNaLinha`), quando o normal a promete. */
  textoSemSessao?: string;
  target: GuideTarget;
  /** Corpo especial do passo no guia: cartões de quem responder, áudio, suporte ou a status line. */
  body?: "agent-choice" | "reply-choice" | "support-name" | "support-switch" | "support-delivery" | "statusline-adicional" | "statusline-install" | "statusline-segments" | "statusline-test" | "claude-login" | "fallback-order" | "objective-choice" | "objective-level" | "objective-skill" | "guarda-install" | "digitando-escolher" | "navegador-pro" | "navegador-install" | "navegador-open" | "crm-pro" | "crm-install" | "crm-config" | "crm-test" | "crm-gmail" | "crm-importar" | "grupos-escolher" | "grupos-quem" | "grupos-modo" | "grupos-teste" | "crm-pipeline" | "cloudflare-entrar" | "conta-cloudflare" | "conta-github" | "link-publico-ver" | "link-publico-testar" | "link-publico-nome" | "quick-atalho" | "quick-testar" | "gmail-pro" | "gmail-conectar" | "gmail-ler" | "gmail-buscar" | "gmail-lixeira" | "ollama-check" | "ollama-prepare" | "ponte-pasta" | "ponte-ligar" | "ponte-completo" | "uazapi-instancia" | "uazapi-numero" | "uazapi-webhook" | "cobrinha-ligar" | "cobrinha-tirar";
  /** Concluído pelo estado real; `null` de status = ainda não consultado. */
  done: (status: WhatsappStatus | null, flags: GuideFlags, ctx: GuideContext) => boolean;
  /** Passo que a pessoa conclui com um botão no próprio cartão ("Testei, funcionou"). */
  manual?: { label: string; flag: GuideFlagName };
  /**
   * Fato que não se desfaz ("abriu um site", "viu os limites"): concluído uma vez, fica concluído (flags.feitos). Sem
   * isso, o estado de agora (abas abertas, resposta recente) faz o tutorial ir e voltar enquanto a janela carrega.
   */
  lembrar?: true;
  /**
   * Concluído, ainda dá para refazer: um "Refazer" ao lado de "concluído" reabre o corpo do passo para remarcar a opção
   * (clicou no grupo errado), sem recomeçar o tutorial; os passos seguintes continuam como estão.
   */
  refazer?: true;
  /** O nome do botão que reabre o passo. Sem isto, "Trocar" (o passo guarda uma escolha); "Refazer" onde não há escolha a trocar. */
  rotuloRefazer?: string;
  /** Concluído, a linha mostra o resultado ("Grupo: status") em vez de só "concluído"; null = sem resumo. */
  resumo?: (ctx: GuideContext, status: WhatsappStatus | null) => string | null;
}
/** O passo está concluído: pelo estado real ou, se for um fato `lembrar`, porque já foi visto concluído. */
export const passoFeito = (s: GuideStep, status: WhatsappStatus | null, flags: GuideFlags, ctx: GuideContext): boolean =>
  s.done(status, flags, ctx) || (s.lembrar === true && (flags.feitos ?? []).includes(s.id));

export interface Tutorial {
  /** Identificador estável (kebab-case). */
  id: string;
  /**
   * Número fixo do tutorial (o mesmo no app da pessoa, no admin e no GUIA), na ordem da trilha: o array é a ordem da
   * lista, então os números sobem; os `oculto` (17, 18) ficam antes do 19, que entrou depois deles. Renumerados em 31 out e em 3 nov 2026 (mapas
   * antigo → novo em docs/guia/app.md). O 4 ficou vago em nov 2026, quando o Grok saiu do app e virou módulo: os
   * outros não foram renumerados, porque textos do app, da máquina e do guia citam os números.
   */
  number: number;
  title: string;
  /** Nome curto para a aba do guia ("WhatsApp"). */
  short: string;
  /** Uma frase: o que a pessoa vai conseguir fazer. */
  summary: string;
  /** Tempo estimado, em minutos. */
  minutes: number;
  /** Selo em caixa alta antes dos passos ("Comece por aqui", "Próximo"); opcional. */
  badge?: string;
  /** Ícone do cartão. */
  icon?: "target" | "chat";
  /** Ainda não existe: o cartão aparece com "Em breve" e não abre guia. */
  comingSoon?: boolean;
  /** Fora da lista de Tutoriais (e do selo) por decisão de produto; o código do guia continua. */
  oculto?: true;
  /** Só aparece quando o meu-bot veio com o pacote de suporte (e a janela é de máquina por SSH). */
  needsSupport?: true;
  /** Só onde a máquina tem outro modelo além do Claude (o modo grátis, o de um módulo); corrente não lida esconde. */
  needsOutroModelo?: true;
  /** Só quando o CRM pelo Streak é o caminho (plano gratuito, ou motor Streak escolhido). */
  needsCrmStreak?: true;
  /** Só quando o CRM próprio no Gmail está liberado pela licença (plano Pro) e é o motor em uso. */
  needsCrmProprio?: true;
  /** Só numa conta que pode ter link público (some na janela do root: o link é das contas de usuário). */
  needsLinkPublico?: true;
  /** Só onde o agente da máquina aceita a guarda (capacidade `guarda`); some numa máquina com outro agente. */
  needsGuarda?: true;
  /** Só onde o agente aceita ligar/desligar o "digitando…" (capacidade `digitando`); some no PicoClaw, que não mostra. */
  needsDigitando?: true;
  /** Só onde o modo grátis existe (Mac com chip Apple ou máquina Linux x86_64), no canal que já o oferece (tutorial 16); null (não consultado) esconde. */
  needsOllama?: true;
  /** Mais de uma conta do Claude: some de quem só pode usar a dela, menos se já tem outras para gerenciar (tutorial 2). A ficha que o pede pelo nome vence. */
  needsMaisContas?: true;
  /** Só no app que tem a ponte local (ficha `ponteLocal`) e num Mac (tutorial 19); null (não consultado) esconde. */
  needsPonte?: true;
  /** Só onde o Hermes da máquina entrega o WhatsApp pela UAZAPI (tutorial 21); null (sem status ainda) esconde. */
  needsUazapi?: true;
  /** Só na janela que tem a página Módulos, onde o módulo da cobrinha se liga (tutorial 22); null (janela abrindo) esconde. */
  needsCobrinha?: true;
  /**
   * A página sem a qual os passos não se fazem (id de sem-paginas.ts). No meu-bot, Navegador e E-mail só existem para
   * quem tem o Pro ou o adicional: sem a página, o tutorial some; quando ela volta, ele volta como estava.
   */
  pagina?: "navegador" | "gmail";
  /** Trilha em ordem: só aparece depois que este tutorial (id) foi concluído. */
  after?: string;
  /** Fontes do contexto que os passos consultam; enquanto alguma não chegou, o tutorial está "verificando". */
  needs: readonly GuideSource[];
  /** "Refazer do zero" (tutorial concluído): o que é desfeito na máquina antes de voltar ao passo 1. */
  reset?: { what: string };
  steps: GuideStep[];
}

/** "Agente: OpenClaw" / "Agente: Hermes" do passo 1 do tutorial 3 concluído; null = ainda não se sabe. */
export function agenteResumo(st: WhatsappStatus | null): string | null {
  const a = st?.escolha ?? (st?.present === true && (st.gateway === "openclaw" || st.gateway === "hermes") ? st.gateway : null);
  return a === null || a === undefined ? null : `Agente: ${a === "openclaw" ? "OpenClaw" : "Hermes"}`;
}
const WHATSAPP_STEPS: GuideStep[] = [
  {
    // "Trocar" na linha concluída: clicou no agente errado, reabre os cartões sem recomeçar o tutorial.
    id: "escolher", title: "Qual agente atende o seu WhatsApp?", target: "none", body: "agent-choice", refazer: true,
    text: "Os dois fazem tudo deste tutorial: responder e escolher quem. Os dois também entendem áudio: a transcrição liga sozinha depois de parear. Se não souber, fique com o recomendado.",
    // Escolhido, ou a máquina já tem um dos dois atendendo (dá para trocar depois, no WhatsApp).
    done: (st) => st !== null && (st.escolha != null || (st.present && (st.gateway === "openclaw" || st.gateway === "hermes"))),
    // Qual dos dois ficou: o escolhido, senão o que a máquina já tinha (a mesma regra de agenteAtual).
    resumo: (_c, st) => agenteResumo(st),
  },
  {
    id: "preparar", title: "Preparar o WhatsApp nesta máquina", target: "wa-agent",
    text: "O agente da máquina instala o que faltar para o WhatsApp. Abra o WhatsApp e clique em \"Pedir ao agente para preparar\".",
    done: (st) => st !== null && st.present && st.ready,
  },
  {
    id: "qr", title: "Conectar o número pelo QR", target: "wa-pair",
    text: "No celular do número: WhatsApp › Aparelhos conectados › Conectar aparelho › aponte para o QR. O app mostra o ✓ verde ao vincular.",
    done: (st) => st !== null && st.connected,
  },
  {
    id: "quem", title: "Quem o agente responde no WhatsApp?", target: "wa-policy", body: "reply-choice",
    text: "Vale assim que o WhatsApp é pareado. Seus contatos não recebem nenhuma mensagem automática enquanto as respostas estiverem desativadas.",
    done: (st, f) => f.policyChosen || (st !== null && st.dmPolicy === "open"),
    // "Pular" mantém o padrão (só você fala com o agente) e segue; dá para mudar depois na mesma aba.
    manual: { label: "Pular: deixar só eu por enquanto", flag: "policyChosen" },
  },
  {
    id: "teste", title: "Testar com uma mensagem", target: "none",
    text: "Com \"só eu\", mande para o seu próprio número (ou, se o dono é outro número, do celular do dono para o número do agente); com \"todo mundo\", mande de outro celular. Mande um texto: o agente deve responder sobre o que você escreveu.",
    done: (_st, f) => f.tested,
    manual: { label: "Testei, funcionou", flag: "tested" },
  },
];

/** A conta está logada na máquina (pelo último status lido). */
export const contaConectada = (c: GuideContext, id: ContaEstado["id"]): boolean => c.contas?.some((x) => x.id === id && x.conectado) === true;

/**
 * "Resetar tutoriais" (como numa conta nova): quais tutoriais desfazer na máquina, em ordem. Só os concluídos que têm
 * `reset`; o login do Claude Code por último, para os outros desfazeres não dependerem de uma sessão que já saiu.
 * `loginTravado` (máquina do produto, quem não é super admin: shared/conta-claude-trava.ts): o login do Claude fica.
 */
export function planoResetTotal(tuts: readonly Tutorial[], feito: (t: Tutorial) => boolean, loginTravado = false): Tutorial[] {
  const lista = tuts.filter((t) => t.reset !== undefined && t.comingSoon !== true && feito(t) && !(loginTravado && t.id === "claude-login"));
  return [...lista.filter((t) => t.id !== "claude-login"), ...lista.filter((t) => t.id === "claude-login")];
}
/**
 * Desfaz na máquina cada tutorial do plano, em ordem. Um desfazer que falha não para os outros: o id dele volta em
 * `falharam` (para não esquecer o tutorial, que continua feito na máquina) e a linha dele em `falhas` (para o recado).
 */
export async function desfazerTodos(plano: readonly Tutorial[], desfazer: (t: Tutorial) => Promise<void>, textoErro: (err: unknown) => string): Promise<{ falharam: Set<string>; falhas: string[] }> {
  const falharam = new Set<string>();
  const falhas: string[] = [];
  for (const t of plano) {
    try { await desfazer(t); } catch (err) { falharam.add(t.id); falhas.push(`${t.number} · ${t.short}: ${textoErro(err)}`); }
  }
  return { falharam, falhas };
}
/** Recado do "Resetar tutoriais": tudo certo, ou quais tutoriais ficaram feitos na máquina (e seguem concluídos). */
export const recadoResetTotal = (falhas: readonly string[]): { text: string; bad: boolean } => falhas.length === 0
  ? { text: "Pronto: os tutoriais recomeçaram como numa conta nova. Comece pelo tour.", bad: false }
  : { text: `Recomeçou, mas não deu para desfazer: ${falhas.join(" · ")}. Esses seguem concluídos; use o "Refazer do zero" de cada um.`, bad: true };
/** Os tutoriais, na ordem em que aparecem (e dos números). */
export const TUTORIAIS: readonly Tutorial[] = [
  {
    id: "claude-login",
    number: 1,
    needs: ["claude"],
    title: "Entrar no Claude Code",
    short: "Claude",
    summary: "Confirma que esta máquina tem uma sessão do Claude: a sua conta, as contas adicionadas ou o Claude Code Global do admin. Com o global, já vem concluído.",
    minutes: 2,
    icon: "chat",
    reset: { what: "sai da conta do Claude Code nesta máquina (o agente para de responder até entrar de novo)" },
    steps: [
      {
        id: "entrar", title: "Entrar na conta do Claude", target: "none", body: "claude-login",
        text: "Clique em Entrar: o link de autorização abre no navegador, você entra na conta e cola aqui o código que a página mostra. Leva um minuto.",
        done: (_st, _f, c) => c.claude.loggedIn === true,
      },
      {
        id: "conferir", title: "Conferir quem está logado", target: "none",
        text: "Na lateral, a linha \"Claude Code\" passa a mostrar o e-mail da conta. É essa conta que paga as respostas do agente nesta máquina.",
        // Só com as contas adicionadas não há e-mail na linha para conferir (ela diz quantas contas respondem).
        done: (_st, f, c) => c.claude.loggedIn === true && (c.claude.email !== null || f.claudeSeen || c.claude.soContas === true),
        manual: { label: "Vi minha conta", flag: "claudeSeen" },
      },
      {
        id: "resposta", title: "Primeira resposta do agente", target: "chat",
        text: "Vá para a conversa e mande uma mensagem: a resposta vem da sua conta do Claude, nesta máquina.",
        // A primeira resposta é um fato que não se desfaz: fica lembrada na flag (apagar as conversas não reabre o
        // tutorial). "Não exibir" marca a mesma flag à mão, para quem não quer passar por aqui.
        // Com o global do admin a sessão já existe e responde: o tutorial 1 só confirma, sem pedir a primeira resposta.
        // Só com as contas adicionadas, também: o tutorial 2 só abre depois deste, então quem as tem já passou por
        // aqui (o "Sair" do Login padrão é que o trouxe de volta), e pendente ele esconderia o tutorial das contas.
        done: (_st, f, c) => c.claude.loggedIn === true && (c.claude.global || c.claude.soContas === true || c.claude.firstReply || f.claudeReplied),
        manual: { label: "Não exibir", flag: "claudeReplied" },
      },
    ],
  },
  {
    // Desmembrado do tutorial 1 (27 out): entrar é obrigatório; contas extras e o rodízio são opcionais e têm outro momento
    // (a primeira vez que o limite bate). Vale para o app, o WhatsApp (porteiro do claude) e o Terminal.
    id: "contas-claude",
    number: 2,
    needsMaisContas: true,
    needs: ["claude"],
    after: "claude-login",
    title: "Mais contas do Claude",
    short: "Contas",
    // O resumo é uma frase (19 dez 2026): o detalhe de cada modo (Global, Compartilhado) está nos cartões de explicação
    // do guia (`explicacoesDoRodizio`), que só mostram o que vale para a máquina.
    summary: "Entre com mais de uma conta e o agente alterna entre elas sozinho. Você nunca para por causa de limite.",
    minutes: 2,
    icon: "chat",
    // Um passo só. A lista das contas não é corpo do passo: o guia a desenha logo abaixo dele, em andamento ou
    // concluído (tutoriais.ts), e as "Últimas trocas" ficam em "Ajustes e histórico", no fim dela.
    steps: [
      {
        id: "adicionar", title: "Adicionar outra conta do Claude", target: "none",
        text: "Clique no botão de adicionar, no fim da lista aqui embaixo, e entre na conta como no tutorial 1. O histórico das conversas é um só. Com mais de uma conta, atende primeiro a que tem mais folga de limite, e cada troca fica em \"Ajustes e histórico\". No Claude Code Compartilhado, a conta em que você entra passa a atender você e os outros participantes.",
        done: (_st, _f, c) => c.claude.contasExtras > 0,
        // "Refazer" só reabre esta explicação (decisão do dono, 19 dez 2026): não mexe em conta nenhuma.
        refazer: true, rotuloRefazer: "Refazer",
        resumo: (c) => resumoDasContas(c.claude),
      },
    ],
  },
  {
    id: "whatsapp-openclaw",
    number: 3,
    needs: ["whatsapp"],
    title: "Conectar o WhatsApp ao agente",
    short: "WhatsApp",
    summary: "Escolha o agente, conecte um número, decida quem ele responde e teste de verdade.",
    minutes: 4,
    icon: "target",
    reset: { what: "desconecta o número desta máquina (o agente para de responder no WhatsApp) e esquece \"escolhi\" e \"testei\"" },
    steps: WHATSAPP_STEPS,
  },
  {
    // Até nov 2026 este era "Fallback: Claude e Grok" e vinha depois do tutorial 4 (o login do Grok), que saiu do app com
    // ele. Sem `after`: quem só tem o modo grátis (tutorial 16) chega aqui para deixá-lo de primário.
    id: "fallback-contas",
    number: 5,
    needs: ["fallback"],
    needsOutroModelo: true,
    title: "Fallback: primário e reserva",
    short: "Fallback",
    summary: "Com mais de um modelo nesta máquina (o Claude e o modo grátis, ou o que um módulo traz), se um falhar o outro responde. Escolha quem é o primário e quem é a reserva.",
    minutes: 2,
    icon: "chat",
    reset: { what: "esquece a escolha do primário e a reserva vista (as contas e os modelos continuam; o modelo padrão não muda)" },
    steps: [
      {
        id: "contas", title: "Outro modelo pronto nesta máquina", target: "none",
        text: "O fallback precisa de outro modelo além do Claude (tutorial 1) pronto nesta máquina: o modo grátis (tutorial 16) ou o que um módulo instalado traz. Se um falhar antes de responder, o outro assume sem você fazer nada.",
        done: (_st, _f, c) => outroModeloPronto(c.fallback.chain),
      },
      {
        id: "ordem", title: "Escolher primário e reserva", target: "none", body: "fallback-order",
        text: "O primário responde sempre e gasta o orçamento da conta dele. A reserva só entra se o primário falhar antes de começar a responder, e não gasta nada até lá. Escolha quem é o primário; a reserva é quem sobrar.",
        done: (_st, f, c) => f.fallbackChosen && c.fallback.primary !== null && primarioNaCorrente(c.fallback.primary, c.fallback.chain),
      },
      {
        id: "reserva", title: "Ver a reserva assumir", target: "none",
        text: "Nada a fazer agora. Na primeira vez que o primário falhar antes de responder, a conversa recebe um aviso amarelo e a resposta vem da reserva, com \"fallback\" no pé da mensagem. Este passo se marca sozinho quando isso acontecer; se preferir, marque que entendeu.",
        done: (_st, f) => f.fallbackSeen,
        manual: { label: "Entendi como funciona", flag: "fallbackSeen" },
      },
    ],
  },
  {
    id: "suporte",
    number: 6,
    needs: ["support"],
    title: "Ligar o suporte",
    short: "Suporte",
    summary: "Deixe o admin do seu meu-bot ver a sua máquina e te ajudar. Você escolhe o que ele vê e acompanha tudo o que ele fizer; só o admin desliga.",
    minutes: 1,
    icon: "target",
    needsSupport: true,
    steps: [
      {
        id: "nome", title: "Dizer seu nome", target: "none", body: "support-name",
        text: "Como você prefere ser chamado. Ao salvar, o admin passa a poder entrar nesta máquina para ver a saúde, o WhatsApp e os registros, e fazer ajustes de suporte. Tudo o que ele fizer aparece no passo seguinte.",
        done: (_st, _f, c) => (c.support?.name ?? "") !== "" && c.support?.on === true,
      },
      {
        id: "entrega", title: "O que o admin recebe", target: "none", body: "support-delivery",
        text: "A sua máquina avisa o admin sozinha, sem você precisar mandar nada; este passo se marca quando o aviso chegar. Abaixo, tudo o que o suporte fez aqui.",
        done: (_st, _f, c) => c.support?.on === true && (c.support.deliveredAt ?? null) !== null,
      },
    ],
  },
  {
    id: "whatsapp-objetivo",
    number: 7,
    needs: ["objective"],
    title: "O que você quer resolver pelo WhatsApp?",
    short: "Objetivo",
    summary: "Escolha um objetivo, diga quanta liberdade o agente tem e salve como skill: o agente passa a trabalhar em cima disso.",
    minutes: 2,
    icon: "chat",
    reset: { what: "apaga a skill do objetivo no workspace do agente e devolve a liberdade total ao dono (os outros contatos continuam sem ferramentas)" },
    steps: [
      {
        id: "objetivo", title: "Escolher o objetivo", target: "none", body: "objective-choice",
        text: "O que o agente resolve pelo WhatsApp. Escolha um cartão e, se quiser, complete em uma frase (em \"Outro\" a frase é obrigatória). Fica gravado na máquina.",
        done: (_st, _f, c) => c.objective?.objective !== null && c.objective?.objective !== undefined,
      },
      {
        id: "liberdade", title: "Dizer quanta liberdade o agente tem", target: "none", body: "objective-level",
        text: "Até onde o agente vai sozinho. Vale para você, o dono do número; os outros contatos nunca têm ferramentas que mudem a máquina.",
        done: (_st, _f, c) => c.objective?.level !== null && c.objective?.level !== undefined,
      },
      {
        id: "skill", title: "Salvar como skill do agente", target: "none", body: "objective-skill",
        text: "Grava uma skill de verdade no workspace do agente (o OpenClaw carrega sozinho) e ajusta as ferramentas ao nível escolhido. Salvar de novo substitui.",
        done: (_st, _f, c) => c.objective?.savedAt !== null && c.objective?.savedAt !== undefined && c.objective.skillPresent,
      },
    ],
  },
  {
    id: "guarda-whatsapp",
    number: 8,
    needs: ["guarda"],
    needsGuarda: true,
    after: "whatsapp-openclaw",
    title: "Guarda do WhatsApp",
    short: "Guarda",
    summary: "Um plugin no agente desta máquina: avisos técnicos do agente nunca vão ao contato, e uma conversa bot-com-bot que entra em loop é pausada sozinha.",
    minutes: 2,
    icon: "target",
    reset: { what: "tira a guarda do agente desta máquina (ele volta a entregar tudo e nada é pausado sozinho)" },
    steps: [
      {
        id: "ativar", title: "Ativar a guarda nesta máquina", target: "none", body: "guarda-install",
        text: "Ela já vem ligada: toda máquina cujo agente aceita a guarda a recebe sozinha quando o app a encontra. É um plugin pequeno do meu-bot dentro do agente, roda 24 horas mesmo com o app fechado; se por algum motivo não estiver aqui, o botão instala.",
        done: (_st, _f, c) => c.guarda.installed === true,
      },
      {
        id: "entender", title: "O que ela faz por você", target: "none",
        text: "1) Linhas técnicas como \"↪️ Model Fallback: …\" (o agente trocou de modelo) não são entregues ao contato. 2) Se outro bot ficar trocando despedidas com o seu agente (\"Até mais!\" → \"Até.\" → …) por 3 ciclos em poucos minutos, a conversa é pausada sozinha: a resposta não sai, o contato aparece como \"pausado\" na lista do WhatsApp e o agente recebe uma nota explicando. Para voltar, é o menu \"…\" do contato › Retomar. Pessoas de verdade não são afetadas: a regra exige mensagens curtas, quase iguais ou de despedida, em menos de 3 minutos entre uma e outra.",
        done: (_st, f) => f.guardaSeen,
        manual: { label: "Entendi", flag: "guardaSeen" },
      },
    ],
  },
  {
    id: "navegador",
    number: 9,
    pagina: "navegador",
    needs: ["navegador"],
    after: "claude-login",
    title: "Navegador do agente (Pro)",
    short: "Navegador",
    summary: "Um navegador dentro do meu-bot, com abas e cookies desta máquina. O agente da conversa pode abrir, ler e clicar por você, avisando antes.",
    reset: { what: "esquece \"o agente navegou\" nesta máquina (o plano, a instalação e as abas continuam)" },
    minutes: 4,
    icon: "chat",
    steps: [
      {
        id: "pro", title: "Ter o plano Pro nesta máquina", target: "none", body: "navegador-pro",
        text: "O Navegador é do plano Pro. Se a sua máquina ainda é free, peça ao admin por aqui: ele libera e o tutorial continua sozinho.",
        done: (_st, _f, c) => c.navegador.access === "ok",
      },
      {
        id: "instalar", title: "Preparar a máquina para o agente", target: "none", body: "navegador-install",
        text: "Um arquivo pequeno na máquina apresenta as ações do navegador ao agente (abrir, ler, clicar, digitar…) e grava a regra de conduta: ele avisa antes de agir e nunca compra, paga ou envia nada sem você confirmar.",
        // O agente já usou o Navegador com sucesso: a máquina está preparada (sem esperar a consulta por SSH).
        done: (_st, f, c) => c.navegador.access === "ok" && (c.navegador.installed === true || f.navAgentUsed),
      },
      {
        id: "abrir", title: "Abrir o Navegador e entrar num site", target: "none", body: "navegador-open", lembrar: true,
        text: dica(textoDaPlataforma("Abra a aba Navegador, digite um endereço e navegue. Cookies e logins ficam guardados só nesta máquina; \"abrir no Mac\" leva a página para o seu navegador de sempre. ☆ guarda a página na barra de favoritos (Cmd+Shift+F mostra ou esconde a barra); o agente também pode favoritar um link para você.")),
        // Idem: o agente abriu um site, então há aba (antes o tutorial esperava a contagem de abas e só concluía depois).
        done: (_st, f, c) => c.navegador.access === "ok" && (c.navegador.tabs > 0 || f.navAgentUsed),
      },
      {
        id: "agente", title: "Deixar o agente navegar", target: "chat",
        text: "Na barra do Navegador, clique no 🤖 para ligar (ele acende quando o agente pode usar). Depois vá para a conversa e peça algo como \"abra o site google.com e me diga o título\": cada ação aparece na conversa com 🌐.",
        done: (_st, f, c) => c.navegador.access === "ok" && f.navAgentUsed,
      },
    ],
  },
  {
    id: "whatsapp-grupos",
    number: 10,
    needs: ["grupos"],
    after: "whatsapp-openclaw",
    title: "O agente nos grupos do WhatsApp",
    short: "Grupos",
    summary: "Ligue o agente num grupo interno sem virar bagunça: só quem você escolher conversa com ele, e ele responde só quando for chamado.",
    minutes: 3,
    icon: "chat",
    steps: [
      {
        id: "grupo", title: "Escolher o grupo", target: "none", body: "grupos-escolher", refazer: true,
        resumo: (c) => { const g = grupoAlvo(c.grupos.info, c.grupos.alvo); return g === null ? null : `Grupo: ${nomeDoGrupo(g)}`; },
        text: "Escolha um grupo interno (só gente de casa) em que o número do agente está.",
        done: (_st, _f, c) => grupoAlvo(c.grupos.info, c.grupos.alvo) !== null,
      },
      {
        id: "quem", title: "Quem pode conversar com o agente no grupo", target: "none", body: "grupos-quem", refazer: true,
        resumo: (c) => quemResumo(c.grupos.info),
        text: "Comece só por você: o número pessoal que você usa no grupo. Acrescente quem mais de casa pode chamar o agente.",
        done: (_st, _f, c) => grupoAlvo(c.grupos.info, c.grupos.alvo) !== null && quemEscolhido(c.grupos.info),
      },
      {
        id: "modo", title: "Como ele responde", target: "none", body: "grupos-modo", refazer: true,
        resumo: (c) => { const g = grupoAlvo(c.grupos.info, c.grupos.alvo); return g === null || g.agente === "desligado" ? null : g.agente === "sempre" ? "Responde sempre que tiver algo útil" : "Responde só quando chamado"; },
        text: "Ligue o agente neste grupo. Ele responde só quando alguém da lista o chama.",
        done: (_st, _f, c) => (grupoAlvo(c.grupos.info, c.grupos.alvo)?.agente ?? "desligado") !== "desligado",
      },
      {
        id: "teste", title: "Testar no grupo", target: "none", body: "grupos-teste", lembrar: true,
        text: "No grupo, mencione o número do agente: \"@agente oi\". O passo se marca sozinho quando ele responder.",
        done: (_st, f, c) => c.grupos.respondeu || f.gruposTested,
        manual: { label: "Testei, funcionou", flag: "gruposTested" },
      },
    ],
  },
  {
    id: "contas-cli",
    number: 11,
    // O retorno do login do Cloudflare só chega à máquina pelo Navegador do app.
    pagina: "navegador",
    needs: ["contas"],
    after: "claude-login",
    title: "Conectar contas na máquina",
    short: "Contas",
    summary: "Um clique e a conta fica ligada na máquina: o agente passa a subir sites no Cloudflare e mexer no GitHub por você, sem terminal.",
    minutes: 2,
    icon: "target",
    steps: [
      {
        // A autorização do wrangler só completa com a pessoa logada no Cloudflare (27 out): entrar vem antes.
        id: "cloudflare-entrar", title: "Entrar no Cloudflare", target: "none", body: "cloudflare-entrar",
        text: "Antes de conectar, entre na sua conta do Cloudflare aqui no Navegador (se não tem, crie uma: é grátis). Sem estar logado, a autorização do próximo passo não termina.",
        done: (_st, f, c) => contaConectada(c, "cloudflare") || f.cloudflareLogado,
        manual: { label: "Já entrei", flag: "cloudflareLogado" },
      },
      {
        id: "cloudflare", title: "Conectar o Cloudflare (subir sites)", target: "none", body: "conta-cloudflare",
        text: "Clique em Conectar: a página do Cloudflare abre aqui no Navegador, você entra e autoriza. O acesso é só para sites (Pages) e ver os domínios; nada de e-mail, bancos ou o resto da conta.",
        done: (_st, _f, c) => contaConectada(c, "cloudflare"),
      },
      {
        id: "github", title: "Conectar o GitHub (opcional)", target: "none", body: "conta-github",
        text: "Clique em Conectar: a página do GitHub abre no Navegador e pede um código de 8 letras, que aparece aqui com o botão de copiar. Se você não usa GitHub, pule.",
        done: (_st, f, c) => contaConectada(c, "github") || f.githubPulado,
        manual: { label: "Não uso GitHub", flag: "githubPulado" },
      },
    ],
  },
  {
    id: "link-publico",
    number: 12,
    needs: ["linkpublico"],
    after: "claude-login",
    needsLinkPublico: true,
    title: "Seu link público",
    short: "Link público",
    summary: "Um endereço só seu na internet (https://<nome>.agentesgrok.com/): peça ao agente o link de qualquer arquivo ou página e mande para quem quiser.",
    minutes: 2,
    icon: "target",
    steps: [
      {
        id: "ligado", title: "Ver o seu link", target: "none", body: "link-publico-ver",
        text: "O admin liga o seu link no meu-bot-admin (Link Público Global). Quando estiver ligado, o endereço aparece aqui e o agente passa a saber publicar.",
        done: (_st, _f, c) => c.linkPublico !== null,
      },
      {
        id: "publicar", title: "Colocar algo no ar", target: "none", body: "link-publico-testar",
        text: textoDaPlataforma("Escolha um arquivo deste Mac e ele vai para o ar no seu link (um .md vira uma página pronta). Ou peça no chat: \"me dá um link público deste arquivo\". Aqui aparece tudo o que está no ar, para abrir ou tirar. Tudo ali é público na internet."),
        done: (_st, _f, c) => c.linkPublico !== null && c.linkPublico.arquivos > 0,
        lembrar: true,
        refazer: true,
      },
      {
        id: "nome", title: "Escolher o nome do link", target: "none", body: "link-publico-nome",
        text: "O link nasce com o seu nome de login (box-2.agentesgrok.com). Troque por um nome seu, como daniel.agentesgrok.com, ou deixe como está. Os links já mandados com o nome antigo param de abrir.",
        done: (_st, f, c) => f.linkNomeVisto || (c.linkPublico !== null && c.linkPublico.nome !== c.linkPublico.usuario),
        manual: { label: "Deixar como está", flag: "linkNomeVisto" },
        refazer: true,
      },
    ],
  },
  {
    // Saiu das Configurações (30 out): a janela flutuante é sempre ativa; aqui a pessoa escolhe o atalho e experimenta.
    id: "entrada-rapida",
    number: 13,
    needs: ["quickentry"],
    after: "claude-login",
    title: "Entrada rápida",
    short: "Entrada rápida",
    summary: "Pressione um atalho em qualquer app e mande uma mensagem ao agente sem procurar a janela do meu-bot. Está sempre ligada; aqui você escolhe o atalho.",
    minutes: 1,
    icon: "chat",
    steps: [
      {
        id: "atalho", title: "Escolher o atalho", target: "none", body: "quick-atalho",
        text: dica("Clique no campo e pressione a combinação desejada (ex.: Cmd+Shift+Espaço). Backspace limpa. Se outro app já usa a combinação, o status mostra \"em uso\": escolha outra."),
        done: (_st, _f, c) => c.quickEntry.status === "registered",
      },
      {
        id: "usar", title: "Mandar uma mensagem pela janela flutuante", target: "none", body: "quick-testar",
        text: "Com o meu-bot em segundo plano, pressione o atalho: uma janelinha aparece por cima de tudo. Digite uma mensagem e Enter: ela vai para a conversa ativa e o meu-bot volta para a frente.",
        done: (_st, f) => f.quickUsado,
        lembrar: true,
        manual: { label: "Funcionou", flag: "quickUsado" },
      },
    ],
  },
  {
    id: "gmail",
    number: 14,
    pagina: "gmail",
    needs: ["google"],
    after: "claude-login",
    title: "Gmail (Pro)",
    short: "Gmail",
    summary: "Leia, busque e mande para a lixeira os e-mails da Conta Google desta máquina, dentro do meu-bot. O que vai para a lixeira volta com um clique.",
    minutes: 4,
    icon: "target",
    steps: [
      {
        id: "pro", title: "Ter o plano Pro nesta máquina", target: "none", body: "gmail-pro",
        text: "O Gmail é do plano Pro. Se a sua máquina ainda é free, peça ao admin por aqui: ele libera e o tutorial continua sozinho.",
        done: (_st, _f, c) => c.gmail.access === "ok",
      },
      {
        id: "conectar", title: "Conectar a Conta Google", target: "none", body: "gmail-conectar",
        text: "O Gmail usa a conta conectada na página Conta Google. Entre lá uma vez; a conta fica nesta máquina e a página Gmail passa a abrir a caixa de entrada.",
        done: (_st, _f, c) => c.gmail.conectado,
      },
      {
        id: "ler", title: "Abrir o Gmail e ler uma mensagem", target: "none", body: "gmail-ler", lembrar: true,
        text: "Abra a página Gmail e clique numa mensagem: o texto aparece aqui dentro, com os anexos pelo nome e um botão para abrir no Gmail.",
        done: (_st, f, c) => c.gmail.lido || f.gmailLido,
        manual: { label: "Li uma mensagem", flag: "gmailLido" },
      },
      {
        id: "buscar", title: "Buscar como no Gmail", target: "none", body: "gmail-buscar", lembrar: true,
        text: "Na caixa de busca vale a sintaxe do próprio Gmail: from:ana is:unread has:attachment. Faça uma busca qualquer.",
        done: (_st, f, c) => c.gmail.buscou || f.gmailBuscou,
        manual: { label: "Fiz uma busca", flag: "gmailBuscou" },
      },
      {
        id: "lixeira", title: "Mandar para a lixeira e desfazer", target: "none", body: "gmail-lixeira", lembrar: true,
        text: "Abra uma mensagem, clique em \"Mover para a lixeira\" (duas vezes, para confirmar) e depois em \"Desfazer\". Nada se perde: a lixeira guarda por 30 dias.",
        done: (_st, f, c) => (c.gmail.lixeira && c.gmail.desfez) || f.gmailLixeira,
        manual: { label: "Testei, funcionou", flag: "gmailLixeira" },
      },
    ],
  },
  {
    // O "digitando…" é do próprio gateway (OpenClaw: `agents.defaults.typingMode`, sem reiniciar; Hermes:
    // `platforms.whatsapp.typing_indicator`, com reinício); vazio = a
    // regra automática do motor, que a pessoa não vê. O tutorial pede uma escolha explícita: mostrar sempre ou nunca.
    id: "digitando-whatsapp",
    number: 15,
    needs: ["whatsapp"],
    after: "whatsapp-openclaw",
    needsDigitando: true,
    title: "Digitando… no WhatsApp",
    short: "Digitando",
    summary: "Quem conversa com o agente vê \"digitando…\" enquanto ele prepara a resposta, como numa conversa com uma pessoa. Você escolhe se mostra ou não; vale no privado e nos grupos.",
    minutes: 1,
    icon: "chat",
    steps: [
      {
        id: "escolher", title: "Mostrar ou não o \"digitando…\"", target: "none", body: "digitando-escolher", refazer: true,
        text: "Escolha um dos cartões. Aplica na hora e dá para trocar quando quiser.",
        done: (st) => st !== null && st.connected && (st.typingMode === "instant" || st.typingMode === "never"),
      },
      {
        id: "teste", title: "Conferir no celular", target: "none",
        text: "Mande uma mensagem para o agente e olhe o topo da conversa enquanto ele responde: com \"Mostrar\", aparece \"digitando…\" até a resposta chegar; com \"Não mostrar\", nada aparece.",
        done: (_st, f) => f.digitandoVisto,
        manual: { label: "Conferi no celular", flag: "digitandoVisto" },
      },
    ],
  },
  {
    // Modo grátis: o Ollama do meu-bot neste Mac (ollamaLocal.ts) ou na máquina por SSH (install-ollama.sh), para quem não tem assinatura de IA. Sem `after`: é a
    // porta de entrada de quem respondeu "Não tenho nenhuma" na primeira abertura.
    id: "ollama-local",
    number: 16,
    needs: ["ollama"],
    needsOllama: true,
    title: "Modo grátis (Ollama)",
    short: "Modo grátis",
    summary: porPlataforma("Sem assinatura de IA: um modelo roda na própria máquina (o seu Mac ou a máquina desta janela), de graça. Mais simples que o Claude, bom para conversar e testar o meu-bot.", "Sem assinatura de IA: um modelo roda na própria máquina desta janela, de graça. Mais simples que o Claude, bom para conversar e testar o meu-bot."),
    minutes: 10,
    icon: "chat",
    reset: { what: "para o Ollama, tira o ollama-local do backend e apaga o programa e os modelos da pasta do meu-bot" },
    steps: [
      {
        id: "conferir", title: "Conferir a máquina", target: "none", body: "ollama-check",
        text: "O modelo roda na memória da máquina. Confira a memória e o espaço livre: o modelo é escolhido por eles.",
        done: (_st, _f, c) => c.ollama.status !== null && (c.ollama.status.pronto || c.ollama.status.livreMb === null || c.ollama.status.livreMb >= c.ollama.status.necessarioMb),
      },
      {
        id: "instalar", title: "Instalar o modo grátis", target: "none", body: "ollama-prepare",
        text: "Um clique: o app baixa o Ollama (versão conferida) e o modelo para uma pasta própria do meu-bot, sem mexer no resto da máquina. Na primeira vez leva alguns minutos.",
        done: (_st, _f, c) => c.ollama.status?.pronto === true,
      },
      {
        id: "resposta", title: "Ver o modo grátis responder", target: "chat",
        text: "Vá para a conversa: ela muda para o Modo grátis (ollama-local) e manda uma mensagem. A resposta vem do modelo instalado na máquina, e a pill do túnel mostra \"respondeu ollama-local\".",
        done: (_st, f, c) => c.ollama.status?.pronto === true && f.ollamaReplied,
      },
    ],
  },
  {
    id: "statusline",
    number: 17,
    needs: ["statusline"],
    after: "claude-login",
    title: "Status line do Claude",
    short: "Status line",
    summary: "Veja no rodapé de cada conversa quanto da sua sessão e da sua semana do Claude você já usou, e escolha o que aparece.",
    minutes: 3,
    icon: "target",
    // Fora da lista (30 out): o admin instala a status line ao criar a conta (prepararUsuario), sem passo para a pessoa.
    oculto: true,
    reset: { what: "desinstala a status line desta máquina (o settings.json anterior volta) e apaga a escolha de segmentos" },
    steps: [
      {
        // O que se vende é a linha de uso e este tutorial (adicional meu-bot-statusline, ou o Pro), e o módulo dela liga
        // em cada máquina: sem os dois, o passo diz o que falta e leva ao cartão dela em Módulos › Adicionais.
        id: "adicional", title: "Ter a Status line", target: "none", body: "statusline-adicional",
        text: "A linha de uso embaixo da conversa é um adicional (o plano Pro também a inclui), e o módulo dela se instala em cada máquina, pelo cartão Status line em Módulos › Adicionais. Com ela ligada nesta máquina, o tutorial continua sozinho.",
        done: (_st, _f, c) => c.statusLine.liberado === true,
      },
      {
        id: "instalar", title: "Instalar a status line nesta máquina", target: "none", body: "statusline-install",
        text: "É um pequeno script do Claude Code que anota os seus limites de uso. O meu-bot lê essa anotação e mostra no rodapé.",
        done: (_st, _f, c) => c.statusLine.installed === true,
      },
      {
        id: "segmentos", title: "Escolher o que aparece", target: "none", body: "statusline-segments",
        text: "Ligue e desligue cada parte da barra: modelo, contexto, conta, sessão (5 horas) e semanal (7 dias). Vale na barra do Claude Code no terminal desta máquina e no rodapé do meu-bot, ao mesmo tempo.",
        done: (_st, _f, c) => c.statusLine.installed === true && c.statusLine.segments !== null,
      },
      {
        id: "conferir", title: "Conferir no terminal", target: "none", body: "statusline-test",
        text: "O botão abre um terminal desta máquina e roda um teste do script com um JSON de exemplo; a linha aparece com as cores. Avisos de \"/dev/tty\" nesse teste são normais fora do Claude Code.",
        done: (_st, f) => f.statusTested,
        manual: { label: "Apareceu certo", flag: "statusTested" },
      },
      {
        id: "limites", title: "Ver os limites na conversa", target: "chat", lembrar: true,
        text: "Vá para a conversa e mande uma mensagem ao agente: quando a resposta chegar, o rodapé dela mostra Sessão e Semanal, os limites da sua conta do Claude nesta máquina.",
        textoSemSessao: "Vá para a conversa e mande uma mensagem ao agente: quando a resposta chegar, o rodapé dela mostra os limites da sua conta do Claude nesta máquina.",
        done: (_st, _f, c) => c.statusLine.installed === true && c.statusLine.limits,
      },
    ],
  },
  {
    id: "crm-gmail",
    number: 18,
    needs: ["crm", "navegador"],
    after: "navegador",
    needsCrmProprio: true,
    // 27 out: fora da lista; o cartão ficava parado em "verificando a máquina…" para quem nem conhece o CRM.
    oculto: true,
    title: "CRM no Gmail e no WhatsApp",
    short: "CRM",
    summary: "O CRM do meu-bot mora na sua máquina e aparece dentro do Gmail: pipelines, caixas e conversas. O agente anota pelo WhatsApp e pela conversa; sem Streak, sem chave de API.",
    minutes: 5,
    icon: "chat",
    steps: [
      {
        id: "instalar", title: "Instalar o CRM na máquina", target: "none", body: "crm-install",
        text: "Entra um plugin no OpenClaw da máquina (vê as conversas do WhatsApp e percebe o silêncio) e a ferramenta que o agente usa para anotar. Os dados ficam só na sua máquina; funciona com o app fechado.",
        done: (_st, _f, c) => c.crm.access === "ok" && c.crm.info?.installed === true,
      },
      {
        id: "gmail", title: "Abrir o Gmail web no Navegador (com a barra do CRM)", target: "none", body: "crm-gmail", lembrar: true,
        text: "Abra o Navegador: o Gmail abre com a barra do CRM (entre na sua conta do Google, se ainda não entrou). Numa conversa, o painel \"CRM\" à direita mostra em que caixa ela está ou deixa adicionar a um pipeline; o botão \"CRM\" na lista abre o pipeline inteiro.",
        done: (_st, _f, c) => c.navegador.extensaoEmbutida && c.navegador.tabs > 0,
      },
      {
        id: "pipeline", title: "Criar o primeiro pipeline", target: "none", body: "crm-pipeline",
        text: "O CRM anota cada conversa do WhatsApp numa caixa de um pipeline (as etapas da sua operação de mídia paga). Sem pipeline, nada é anotado. Escolha um modelo, ajuste o nome e as etapas e crie: ele vira o pipeline do WhatsApp.",
        done: (_st, _f, c) => (c.crm.local?.padrao ?? null) !== null,
      },
      {
        id: "importar", title: "Trazer os dados do Streak (opcional)", target: "none", body: "crm-importar",
        text: "Tem pipelines no Streak? Peça ao agente: \"importa do Streak o pipeline X\" com a sua chave da API do Streak. É só uma vez, as chaves e os boxes são preservados, e a chave não fica gravada.",
        done: (_st, f) => f.crmImportSeen,
        manual: { label: "Importei (ou não preciso)", flag: "crmImportSeen" },
      },
      {
        id: "testar", title: "Testar pelo seu WhatsApp", target: "none", body: "crm-test",
        text: "No WhatsApp, abra a conversa com você mesmo e mande: \"anota no CRM: <nome do contato> <o que aconteceu>\". Em até um minuto chega a confirmação 📇; a mudança aparece no Gmail em segundos.",
        done: (_st, f) => f.crmSeen,
        manual: { label: "Recebi a confirmação", flag: "crmSeen" },
      },
    ],
  },
  {
    id: "crm-whatsapp",
    number: 18,
    needs: ["crm"],
    after: "navegador",
    needsCrmStreak: true,
    // 27 out: fora da lista, como o CRM no Gmail; aparecia (e sumia) assim que o 10 (Navegador) contava como concluído.
    oculto: true,
    title: "CRM pelo WhatsApp (Pro)",
    short: "CRM",
    summary: "O agente da máquina anota no seu Streak CRM, pela API, o que acontece nas conversas do WhatsApp: comentários e campos sozinho; box novo e mudança de etapa só com o seu \"ok\".",
    minutes: 6,
    icon: "chat",
    steps: [
      {
        id: "pro", title: "Ter o plano Pro nesta máquina", target: "none", body: "crm-pro",
        text: "O CRM pelo WhatsApp é do plano Pro, como o Navegador. Se já liberou o Navegador, este passo já está feito.",
        done: (_st, _f, c) => c.crm.access === "ok",
      },
      {
        id: "instalar", title: "Instalar o CRM na máquina", target: "none", body: "crm-install",
        text: "Entra um plugin no OpenClaw da máquina (vê as conversas e percebe quando uma fica em silêncio) e uma ferramenta que fala com o Streak pela API. Nada passa pelo seu computador: funciona com o app fechado.",
        done: (_st, _f, c) => c.crm.access === "ok" && c.crm.info?.installed === true,
      },
      {
        id: "config", title: "Chave da API do Streak, pipeline e regras", target: "none", body: "crm-config",
        text: "Peça ao agente: ele gera a chave no Gmail pelo Navegador (botão do Streak › Integrações e Automações › Integrações personalizadas) e guarda direto na máquina. Ou faça você: copie a chave lá e cole aqui. Nos dois casos ela fica só na máquina (arquivo 0600) e nunca volta ao app. Depois escolha o pipeline (um só, o app escolhe sozinho) e quanto tempo de silêncio na conversa dispara a anotação.",
        done: (_st, _f, c) => c.crm.access === "ok" && c.crm.info?.configured === true && c.crm.info.pipelineKey !== null,
      },
      {
        id: "testar", title: "Testar pelo seu WhatsApp", target: "none", body: "crm-test",
        text: "No WhatsApp, abra a conversa com você mesmo (seu próprio número) e mande: \"anota no CRM: <nome do contato> <o que aconteceu>\". Em até um minuto chega a confirmação 📇. Se ele propuser algo (mudar de etapa, criar box), responda \"ok\" ou \"não\".",
        done: (_st, f) => f.crmSeen,
        manual: { label: "Recebi a confirmação", flag: "crmSeen" },
      },
    ],
  },
  {
    // Ponte local (ficha `ponteLocal`, o app Claude Code Compartilhado): o Claude roda na máquina compartilhada e cria os
    // arquivos no computador da pessoa. Entrou em dez 2026, depois dos ocultos: leva o número seguinte (19) para não
    // renumerar ninguém. Os passos 2 e 3 seguem o estado da ponte e ficam lembrados: desligar depois não reabre o tutorial.
    id: "este-computador",
    number: 19,
    needs: ["ponte"],
    needsPonte: true,
    after: "claude-login",
    title: "O Claude trabalhando no seu computador",
    short: "Este computador",
    summary: "O Claude pensa na máquina compartilhada e cria os arquivos aqui, no seu computador, dentro de uma pasta que você escolhe. Você faz um pedido e vê o arquivo aparecer.",
    minutes: 3,
    icon: "target",
    steps: [
      {
        id: "entender", title: "O que é \"Este computador\"", target: "none",
        text: "O Claude deste app não roda no seu computador: ele roda na máquina compartilhada. Com \"Este computador\" ligado, ele passa a criar, ler e alterar arquivos aqui, no seu computador, mas só dentro de uma pasta que você escolhe. O resto do seu computador fica fora do alcance dele.",
        done: (_st, f) => f.ponteEntendi,
        manual: { label: "Entendi", flag: "ponteEntendi" },
      },
      {
        id: "pasta", title: "Escolher a pasta", target: "none", body: "ponte-pasta", lembrar: true,
        text: "Use uma pasta só para isso, por exemplo uma pasta nova na Mesa (a janela de escolha tem o botão \"Nova Pasta\"). Na lateral, logo abaixo de \"Este computador\", clique em \"Escolher pasta\"; o botão abaixo faz o mesmo. Não escolha uma pasta que tenha senhas ou documentos pessoais.",
        done: (_st, _f, c) => c.ponte.pasta !== null,
        resumo: (c) => (c.ponte.pasta === null ? null : `Pasta: ${c.ponte.pasta}`),
      },
      {
        id: "ligar", title: "Ligar", target: "none", body: "ponte-ligar", lembrar: true,
        text: "Na linha \"Este computador\", ligue o interruptor; o botão abaixo faz o mesmo. Em alguns segundos a bolinha da linha fica verde, com o nível de acesso e o nome da pasta logo abaixo. Se o macOS perguntar se o app pode acessar a pasta, permita. No Windows, da primeira vez o app baixa e prepara um Linux só para isso (uns 350 MB): leva alguns minutos, e o andamento aparece na linha.",
        done: (_st, _f, c) => c.ponte.pasta !== null && c.ponte.ligada,
      },
      {
        id: "pedido", title: "Fazer o primeiro pedido", target: "chat", lembrar: true,
        text: "Vá para a conversa, no modo Agente, e peça: \"Crie uma pasta chamada teste com um arquivo ola.txt de boas-vindas\". O botão abaixo leva o pedido pronto. Quando o Claude responder que criou, marque este passo.",
        done: (_st, f) => f.pontePedido,
        manual: { label: "O Claude criou a pasta", flag: "pontePedido" },
      },
      {
        id: "ver", title: "Ver o arquivo no seu computador", target: "none",
        text: "Abra a pasta que você escolheu (no Finder, no Mac; no Explorador de Arquivos, no Windows): lá dentro está a pasta \"teste\" com o ola.txt, feito pelo Claude da máquina compartilhada. Para lembrar: ele só alcança essa pasta, desligar o interruptor corta o acesso na hora, e quem administra a máquina compartilhada alcança o que estiver nela enquanto estiver ligado. Abaixo da linha, \"Escolher pasta\" troca a pasta. Quando um pedido não couber na pasta (abrir um aplicativo, por exemplo), o tutorial 20 mostra o acesso completo.",
        done: (_st, f) => f.ponteVisto,
        manual: { label: "Vi o arquivo", flag: "ponteVisto" },
      },
    ],
  },
  {
    // O nível "acesso completo" da ponte local (dez 2026): a explicação saiu da lateral, que ficou só com o estado e os
    // botões, e mora aqui. O passo 2 segue o estado e fica lembrado: voltar para "só a pasta" não reabre o tutorial.
    id: "acesso-completo",
    number: 20,
    needs: ["ponte"],
    needsPonte: true,
    after: "este-computador",
    title: "Acesso completo ao seu computador",
    short: "Acesso completo",
    summary: "Para quando o pedido não cabe numa pasta: o Claude passa a rodar qualquer comando no seu computador, como abrir um aplicativo. Você liga, usa e volta para só a pasta.",
    minutes: 2,
    icon: "target",
    steps: [
      {
        id: "entender", title: "Os dois níveis de acesso", target: "none",
        text: "\"Este computador\" tem dois níveis. No padrão, \"só a pasta\", o Claude não sai da pasta que você escolheu. No \"acesso completo\" ele roda qualquer comando no seu computador, com os seus poderes: abre aplicativos, lê e altera qualquer arquivo seu. Quem administra a máquina compartilhada também alcança o que ele alcança. Ligue só quando o pedido precisar e volte depois.",
        done: (_st, f) => f.completoEntendi,
        manual: { label: "Entendi", flag: "completoEntendi" },
      },
      {
        // `refazer`: concluído, o passo mostra o nível que vale agora e "Trocar" reabre o botão. Sem isso, quem já fez o
        // tutorial e voltou para só a pasta só tinha o seletor da lateral para ligar o acesso completo, sem a explicação.
        id: "ligar", title: "Ligar o acesso completo", target: "none", body: "ponte-completo", lembrar: true, refazer: true,
        resumo: (c) => (c.ponte.completo ? "Acesso completo escolhido" : "Agora: só a pasta"),
        text: "Clique no botão abaixo e confirme na janela que abre (\"Acesso completo\", no seletor abaixo da linha \"Este computador\", faz o mesmo). A conexão cai e volta em alguns segundos, e a linha \"Este computador\" fica em negrito, com \"Acesso completo\" marcado no seletor, enquanto ele vale. O macOS pode pedir permissão na primeira vez que o Claude mexer na Mesa, em Documentos ou em outro aplicativo. No Windows, o Claude passa a alcançar os seus discos e a rodar programas do Windows.",
        done: (_st, _f, c) => c.ponte.completo && c.ponte.ligada,
      },
      {
        id: "pedido", title: "Pedir algo fora da pasta", target: "chat", lembrar: true,
        text: "Vá para a conversa, no modo Agente, e peça: \"Abra a Calculadora\". O botão abaixo leva o pedido pronto. Quando a Calculadora abrir no seu computador, marque este passo.",
        done: (_st, f) => f.completoPedido,
        manual: { label: "A Calculadora abriu", flag: "completoPedido" },
      },
      {
        id: "voltar", title: "Voltar para só a pasta", target: "none",
        text: "Terminou? Clique em \"Só a pasta\", no seletor abaixo da linha: o Claude volta a alcançar só a pasta escolhida e o que ele deixou rodando é encerrado (um aplicativo que ele abriu continua aberto). Desligar o interruptor corta todo o acesso na hora.",
        done: (_st, f) => f.completoVolta,
        manual: { label: "Entendi", flag: "completoVolta" },
      },
    ],
  },
  {
    // Hermes com o WhatsApp entregue pela UAZAPI (dez 2026): o número mora na instância da UAZAPI, não na máquina, então
    // o QR e o "Desconectar" do tutorial 3 não valem aqui. Este tutorial é a tela de configuração dela: cada passo
    // concluído mostra o que está valendo e "Trocar" o reabre. Sem `after`: aparece assim que a máquina é reconhecida.
    id: "whatsapp-uazapi",
    number: 21,
    needs: ["whatsapp", "uazapi"],
    needsUazapi: true,
    title: "WhatsApp pela UAZAPI",
    short: "UAZAPI",
    summary: "Nesta máquina o WhatsApp do agente passa pela UAZAPI. Confira o servidor e o token da instância, conecte ou troque o número e veja se as mensagens estão chegando.",
    minutes: 4,
    icon: "target",
    steps: [
      {
        id: "instancia", title: "Servidor e token da instância", target: "none", body: "uazapi-instancia", refazer: true,
        text: "Os dois vêm do painel da UAZAPI: o endereço do servidor (Server URL) e o token da instância. O app confere na UAZAPI antes de gravar, e o token fica só na máquina.",
        done: (_st, _f, c) => uazapiInstanciaOk(c.uazapi.info),
        resumo: (c) => (c.uazapi.info === null || c.uazapi.info.url === "" ? null : `Servidor: ${uazapiServidor(c.uazapi.info.url)}`),
      },
      {
        id: "numero", title: "Conectar o número", target: "none", body: "uazapi-numero", refazer: true,
        text: "No celular do número: WhatsApp › Aparelhos conectados › Conectar aparelho, e aponte para o QR. Sem a tela por perto, peça um código com o telefone e digite-o no celular.",
        done: (_st, _f, c) => uazapiNumeroOk(c.uazapi.info),
        resumo: (c) => { const n = c.uazapi.info?.instancia?.numero ?? null; return n === null ? null : `Número: +${n}`; },
      },
      {
        id: "webhook", title: "Receber as mensagens", target: "none", body: "uazapi-webhook", refazer: true,
        text: "A UAZAPI entrega cada mensagem num endereço público que leva até esta máquina (o webhook). Aqui você vê se a entrega está funcionando, religa e troca o endereço.",
        done: (_st, _f, c) => uazapiWebhookOk(c.uazapi.info),
        resumo: (c) => { const w = (c.uazapi.info?.webhooks ?? []).find(uazapiWebhookBom); return w === undefined ? null : `Entrega: ${uazapiServidor(w.endereco)}`; },
      },
      {
        id: "teste", title: "Testar com uma mensagem", target: "none",
        text: "De outro celular, mande um texto para o número conectado: o agente deve responder sobre o que você escreveu. Quem ele responde é o que você escolheu no tutorial 3.",
        done: (_st, f) => f.tested,
        manual: { label: "Testei, funcionou", flag: "tested" },
      },
    ],
  },
  {
    // A cobrinha da tela vazia virou módulo (19 dez 2026): desligado é o padrão, e fechar todas as abas traz a página
    // Módulos. O passo 1 segue o estado e fica lembrado: tirar o módulo (passo 3) não reabre o tutorial. O passo 2 se
    // marca sozinho quando a cobrinha aparece (a pessoa fechou todas as abas, a do guia inclusive).
    id: "cobrinha",
    number: 22,
    needs: ["cobrinha"],
    needsCobrinha: true,
    title: "Jogo da cobrinha",
    short: "Cobrinha",
    summary: "Um passatempo para quando todas as abas estão fechadas. O jogo é um módulo gratuito: você instala se quiser e remove quando cansar, e a página Módulos volta a ser a tela padrão.",
    minutes: 1,
    icon: "target",
    steps: [
      {
        id: "ligar", title: "Instalar o módulo", target: "none", body: "cobrinha-ligar", lembrar: true, refazer: true,
        resumo: (c) => (c.cobrinha.ligada === true ? "Módulo ligado" : "Agora: sem o módulo (o padrão)"),
        text: "O jogo é um módulo gratuito. Na página Módulos, em \"Módulos gratuitos\", clique em \"Instalar\" no cartão \"Jogo da cobrinha\" e confirme a prévia, que aparece em \"Meus módulos\": ele já sai ligado.",
        done: (_st, _f, c) => c.cobrinha.ligada === true,
      },
      {
        id: "jogar", title: "Fechar todas as abas e jogar", target: "none", lembrar: true,
        text: dica("Feche todas as abas, esta inclusive (o × de cada aba, ou Cmd+W): com a tela sem abas, a cobrinha sai andando. As setas ou W A S D viram, e segurar a tecla acelera. Este passo se marca sozinho quando a cobrinha aparece; para voltar aqui, clique em \"Tutoriais\" na lateral."),
        done: (_st, f) => f.cobrinhaJogou,
      },
      {
        id: "tirar", title: "Tirar o módulo e voltar ao padrão", target: "none", body: "cobrinha-tirar",
        text: "Não quer mais o jogo? Na página Módulos, em \"Meus módulos\", clique em \"Remover\" (ou desligue o módulo na ficha dele). Sem ele, fechar todas as abas volta a mostrar a página Módulos, que é a tela padrão. Para jogar de novo, é só instalar outra vez.",
        done: (_st, f) => f.cobrinhaVolta,
        manual: { label: "Entendi", flag: "cobrinhaVolta" },
      },
    ],
  },
];

/** Selo do cartão: "TUTORIAL 3 · 4 PASSOS · 3 MIN" (o renderer põe em caixa alta); sem número, só passos e minutos. */
export function tutorialBadge(t: Tutorial, withNumber = true): string {
  const n = t.steps.length;
  return [withNumber ? `Tutorial ${t.number}` : undefined, t.badge, `${n} ${n === 1 ? "passo" : "passos"}`, `${t.minutes} min`].filter((x): x is string => x !== undefined && x !== "").join(" · ");
}
/** Número fixo de um tutorial pelo id (o admin recebe só ids); null para id desconhecido. */
export const tutorialNumber = (id: string): number | null => TUTORIAIS.find((t) => t.id === id)?.number ?? null;

/** Rótulo do botão do passo atual, por alvo: o guia leva a pessoa ao lugar certo em vez de pedir para procurar. */
export const GUIDE_ACTION_LABEL: Record<Exclude<GuideTarget, "none">, string> = {
  "wa-line": "Abrir o WhatsApp", "wa-agent": "Pedir ao agente para preparar", "wa-pair": "Gerar QR", "wa-policy": "Escolher no WhatsApp", "chat": "Ir para a conversa",
};

/** Título da aba do guia: "2 · WhatsApp 2/4", ou "2 · WhatsApp ✓" quando tudo está feito. */
export function guideTabTitle(t: Tutorial, v: GuideView): string {
  return v.finished ? `${t.number} · ${t.short} ✓` : `${t.number} · ${t.short} ${v.done.filter(Boolean).length}/${t.steps.length}`;
}

export interface GuideView { done: boolean[]; current: number; finished: boolean }

/**
 * Estado do guia: quais passos estão concluídos e qual é o atual (o primeiro pendente). Sequencial: um passo
 * só conta como concluído se todos os anteriores também estão; assim uma marcação antiga ("testei") não
 * acende o passo 4 enquanto o número está desconectado.
 */
/** Todas as fontes do tutorial já chegaram nesta janela? */
export const tutorialKnown = (t: Tutorial, ctx: GuideContext): boolean => t.needs.every((s) => ctx.known[s]);
export type TutorialState = "done" | "todo" | "unknown";
/**
 * Estado do tutorial para a lista e o selo. Concluído uma vez, fica concluído (`remembered` true): o estado real da
 * máquina oscila (SSH devagar, números de limite ainda não carregados) e fazia o cartão da status line aparecer e sumir
 * depois de feito; só "Refazer do zero" apaga a lembrança. Sem lembrança: o estado real quando as fontes chegaram;
 * antes disso, "unknown" (verificando). "Em breve" nunca conta como feito.
 */
export function tutorialState(t: Tutorial, status: WhatsappStatus | null, flags: GuideFlags, ctx: GuideContext, remembered: boolean | null): TutorialState {
  if (t.comingSoon === true) return "todo";
  if (remembered === true) return "done";
  if (!tutorialKnown(t, ctx)) return remembered === null ? "unknown" : "todo";
  return guideView(t, status, flags, ctx).finished ? "done" : "todo";
}
/** Lembrança por máquina (`tutLembrado:<host>`): id → concluído na última vez em que as fontes chegaram. */
/** Tutoriais que a pessoa pulou nesta máquina (localStorage): ids válidos, sem repetir; lixo vira vazio. */
export function parseTutPulados(json: string | null): Set<string> {
  if (json === null || json === "") return new Set();
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]+$/.test(x))) : new Set();
  } catch { return new Set(); }
}
export function parseTutMemory(json: string | null): Record<string, boolean> {
  if (json === null || json === "") return {};
  try {
    const v = JSON.parse(json) as unknown;
    if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, b] of Object.entries(v as Record<string, unknown>)) if (typeof b === "boolean" && /^[a-z0-9-]+$/.test(k)) out[k] = b;
    return out;
  } catch { return {}; }
}
export function guideView(t: Tutorial, status: WhatsappStatus | null, flags: GuideFlags, ctx: GuideContext = emptyContext()): GuideView {
  const done: boolean[] = [];
  let chain = true;
  for (const s of t.steps) { chain = chain && passoFeito(s, status, flags, ctx); done.push(chain); }
  const current = done.indexOf(false);
  return { done, current, finished: current === -1 };
}

/** A página de que o tutorial depende existe nesta janela? A ficha que o pede pelo nome (`filtro`) vence. */
export const tutorialTemPagina = (t: Tutorial, filtro: readonly string[] | null, semPaginas: readonly string[]): boolean => filtro !== null || t.pagina === undefined || !semPaginas.includes(t.pagina);
/**
 * Os tutoriais desta janela: o do suporte só com o pacote de suporte disponível; o do fallback só onde a máquina tem
 * outro modelo além do Claude (corrente não lida = esconde); o da guarda só onde ela é possível (null = esconde); os da trilha (`after`) só depois que o anterior foi
 * concluído (`finished` é do chamador: concluir depende de flags e da máquina). Um `after` escondido esconde
 * quem depende dele. `filtro` = os tutoriais do app (`caps.tutoriais`, ficha de um derivado; null = todos): o que fica
 * de fora não existe para a janela, e um `after` que ficou de fora não segura quem a ficha pediu. `semPaginas` = as
 * páginas que a janela não tem agora (`caps.semPaginas`): o tutorial que depende de uma delas (`pagina`) some, menos
 * quando a ficha o pediu pelo nome.
 */
export function visibleTutorials(ctx: GuideContext, finished: (t: Tutorial) => boolean = () => false, filtro: readonly string[] | null = null, semPaginas: readonly string[] = []): Tutorial[] {
  const doApp = tutoriaisDoApp(filtro);
  const visible = (t: Tutorial): boolean => {
    if (!doApp.includes(t)) return false;
    if (t.oculto === true) return false;
    if (!tutorialTemPagina(t, filtro, semPaginas)) return false;
    if (t.needsSupport === true && ctx.support?.available !== true) return false;
    if (t.needsOutroModelo === true && !temOutroModelo(ctx.fallback.chain)) return false;
    if (t.needsLinkPublico === true && !ctx.linkPublicoPossivel) return false;
    if (t.needsCrmStreak === true && !ctx.produto.crmStreak) return false;
    if (t.needsCrmProprio === true && !ctx.produto.crmProprio) return false;
    // Só quando a máquina já confirmou que o agente aceita a guarda: com null (ainda consultando) o cartão aparecia e
    // sumia assim que a resposta dizia "sem guarda" (Hermes).
    if (t.needsGuarda === true && ctx.guarda.possible !== true) return false;
    if (t.needsDigitando === true && ctx.digitando.possible !== true) return false;
    if (t.needsOllama === true && ctx.ollama.possible !== true) return false;
    if (t.needsMaisContas === true && filtro === null && ctx.claude.umaConta === true && ctx.claude.contasExtras === 0) return false;
    if (t.needsPonte === true && ctx.ponte.possivel !== true) return false;
    if (t.needsUazapi === true && ctx.uazapi.possivel !== true) return false;
    if (t.needsCobrinha === true && ctx.cobrinha.possivel !== true) return false;
    if (t.after === undefined) return true;
    const prev = TUTORIAIS.find((x) => x.id === t.after);
    if (prev !== undefined && !doApp.includes(prev)) return true;
    return prev !== undefined && visible(prev) && finished(prev);
  };
  return doApp.filter(visible);
}
/**
 * Os tutoriais que o app conhece, na ordem do catálogo: todos, ou só os da ficha de um derivado (`caps.tutoriais`).
 * É a lista de tudo o que percorre "os tutoriais" (página, contagem, lateral, lembrança, "Resetar tutoriais"): um app
 * com a lista nunca desfaz na máquina um tutorial que ele não mostra.
 */
export function tutoriaisDoApp(filtro: readonly string[] | null | undefined): readonly Tutorial[] {
  return filtro === null || filtro === undefined ? TUTORIAIS : TUTORIAIS.filter((t) => filtro.includes(t.id));
}
/** Ids de uma lista `tutoriais` de ficha que não existem no catálogo (o main só confere o formato). */
export const tutoriaisDesconhecidos = (filtro: readonly string[]): string[] => filtro.filter((id) => !TUTORIAIS.some((t) => t.id === id));
/**
 * A dica do botão "Resetar tutoriais": diz o que ele desfaz na máquina. Com a lista da ficha, só o que os tutoriais do
 * app desfazem (o texto fixo da página fala de WhatsApp, guarda e Ollama, que esse app não mostra).
 */
export function dicaResetTotal(doApp: readonly Tutorial[]): string {
  const desfaz = doApp.filter((t) => t.reset !== undefined && t.comingSoon !== true).map((t) => t.reset?.what ?? "");
  return `Como numa conta nova: ${desfaz.length === 0 ? "" : `${desfaz.join("; ")}; `}esquece o que foi marcado e volta o tour para o começo.`;
}

/**
 * Selo ao lado de "Tutoriais" na lateral. Duas notificações distintas: o número são as pendências (tutoriais
 * disponíveis não concluídos; o interruptor "avisar na lateral" desliga isso) e o pulso é novidade (tutorial
 * que apareceu depois da última vez que a pessoa abriu Tutoriais). A novidade não obedece ao interruptor:
 * com o aviso desligado, o selo mostra só as novidades, pulsando, até a pessoa abrir Tutoriais. null = nada.
 */
/** Onde o tour entra na contagem: feito ou pulado vai para Arquivados (pulado conta também em "pulados"); só o tour
 *  ainda por fazer soma no número da lateral. A página já arquivava o tour pulado; a contagem precisa dizer o mesmo. */
export function contagemDoTour(onboarding: string | undefined): { todo: number; archived: number; pulados: number } {
  if (onboarding === "done") return { todo: 0, archived: 1, pulados: 0 };
  if (onboarding === "skipped") return { todo: 0, archived: 1, pulados: 1 };
  return { todo: 1, archived: 0, pulados: 0 };
}
export function sidebarBadge(c: { todo: number; novos: number; avisar: boolean }): { text: string; pulse: boolean } | null {
  if (c.avisar) return c.todo > 0 ? { text: String(c.todo), pulse: c.novos > 0 } : null;
  return c.novos > 0 ? { text: String(c.novos), pulse: true } : null;
}

/** Arquivado da página Tutoriais: "concluido" (feito) ou "pulado" (pendência adiada, não feita). */
export type TutArquivo = "concluido" | "pulado";
/** Estado curto da linha de um arquivado: "Tutorial 3 · concluído", "Tutorial 4 · pulado · 2 de 5" (pulado já começado
 *  diz até onde foi); o tour, sem número, é só "Tour". */
export function estadoCurto(a: { number: number | null; estado: TutArquivo; feitos?: number; passos?: number }): string {
  const quem = a.number === null ? "Tour" : `Tutorial ${a.number}`;
  if (a.estado === "concluido") return `${quem} · concluído`;
  const andou = a.feitos !== undefined && a.passos !== undefined && a.feitos > 0 && a.passos > 0;
  return `${quem} · pulado${andou ? ` · ${a.feitos} de ${a.passos}` : ""}`;
}
/** Separa os arquivados em dois grupos, cada um pela ordem do número (o tour, n = 0, primeiro): pulado ainda pode ser
 *  feito e fica sempre à vista; concluído obedece ao interruptor. Não muda a lista recebida. */
export function separarArquivados<T extends { n: number; estado: TutArquivo }>(itens: readonly T[]): { pulados: T[]; concluidos: T[] } {
  const ordem = (a: T, b: T): number => a.n - b.n;
  return { pulados: itens.filter((x) => x.estado === "pulado").sort(ordem), concluidos: itens.filter((x) => x.estado === "concluido").sort(ordem) };
}
/** Texto da lista sem nenhum pendente. Os pulados estão logo abaixo (sempre à vista), então a frase aponta para eles em
 *  vez de mandar ligar um interruptor; "Nenhum tutorial ainda." só quando não há mesmo nenhum. */
export function listaVaziaTexto(c: { pulados: number; concluidos: number; mostraConcluidos: boolean }): string {
  if (c.pulados > 0) return `Nada pendente. ${c.pulados === 1 ? "O tutorial pulado está" : `Os ${c.pulados} tutoriais pulados estão`} logo abaixo: "Retomar" traz de volta.`;
  if (c.concluidos === 0) return "Nenhum tutorial ainda.";
  return c.mostraConcluidos ? "Tudo feito por aqui." : "Tudo feito por aqui. Ligue \"concluídos\" para rever um tutorial.";
}
