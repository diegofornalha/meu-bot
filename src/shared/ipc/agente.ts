/** Contrato IPC · Contas e ferramentas do agente: Claude, status line, objetivo, voz. Só tipos (nada é emitido); reexportado por src/shared/ipc.ts. */
import type { ProvedorDaMaquina } from "../modelos";
import type { EsforcoClaude } from "../esforco-claude";
import type { ModelosClaudeDaMaquina } from "../modelo-claude";

/** Segmentos da status line (barra do Claude Code na máquina e rodapé do app): ligar/desligar. `espaco` só existe no rodapé (o statusline.sh ignora). */
export interface StatusLineSegments { model: boolean; ctx: boolean; account: boolean; session: boolean; weekly: boolean; espaco: boolean }

/** Nível do espaço da conta na máquina: ok, perto (≥80%), crítico (≥95%), cheio (≥100%, ainda grava por 7 dias com a folga). */
export type CotaNivel = "ok" | "perto" | "critico" | "cheio";
/** O que ocupa espaço: `dela` = conta como uso dela (programas do agente não); `apagavel` = entra no "Liberar espaço". */
export interface CotaItem { id: string; rotulo: string; kb: number; dela: boolean; apagavel: boolean }
/** Cota de disco da conta na máquina, lida pelo backend dela (`quota -wu`): usado, limite macio, duro (null = igual), %, nível, carência quando acima do macio, o que ocupa e quando leu. */
export interface CotaInfo { usadoKb: number; limiteKb: number; hardKb: number | null; pct: number; nivel: CotaNivel; grace: string | null; itens: CotaItem[]; em: string }

export interface AccountStatus {
  /** Preferência de segmentos gravada na máquina (~/.claude/statusline-segments.json); ausente/null = todos. */
  segments?: StatusLineSegments | null;
  email: string | null;
  assento: string | null;
  /** Só no Claude Code Global (`assento` "global"): a conta do rodízio que respondeu por último ("Conta 2"); null = o intermediário não contou. */
  contaDoGlobal?: string | null;
  sessionPct: number | null;
  weeklyPct: number | null;
  /** Epoch em segundos. */
  sessionResets: number | null;
  weeklyResets: number | null;
  updated: number | null;
  /** Corrente de provedores do backend, em ordem de prioridade. */
  providers: ProvedorDaMaquina[];
  /** Modelo que o Claude Code da máquina usa agora ("Fable 5.1", ou "Opus 5.5" durante o limite); null = backend antigo. */
  modelName?: string | null;
  /** Os modelos do Claude que dá para escolher nesta máquina e o que responde agora; null/ausente = backend sem o seletor. */
  modelos?: ModelosClaudeDaMaquina | null;
  /** Os níveis de esforço que esta máquina aceita; []/ausente = o backend ou o Claude Code dela não tem a opção. */
  esforcos?: EsforcoClaude[];
  /** O backend da máquina responde a perguntas ao lado de uma conversa (1.18.43). */
  lateral?: boolean;
  /** Contas do Claude na máquina: a que respondeu por último, quantas há e quantas estão fora (limite/bloqueio); null = backend antigo. */
  contas?: { atual: string | null; rotulo: string | null; total: number; esgotadas: number; proximaEm: number | null } | null;
  /** Cota de disco da conta na máquina; null = sem cota; ausente = backend antigo (antes do 1.9). */
  cota?: CotaInfo | null;
}


/** Quando o agente responde em áudio: nunca, só quando recebe áudio, ou sempre. */
export type VoiceReplyMode = "off" | "inbound" | "always";
/** Instaladores de áudio do agente do WhatsApp: ouvir (transcrição) ou falar (voz, com o modo). */
/** "in" liga a transcrição (padrão do app ao parear); `off: true` desliga. "out" é a voz, pelo modo. */
/** Voz das respostas em áudio: faber (masculina, Piper), dora (feminina, Kokoro), alex (masculina natural, Kokoro). */
export type VozId = "faber" | "dora" | "alex";
export type AudioSetup = { kind: "in"; off?: boolean } | { kind: "out"; mode: VoiceReplyMode; voz?: VozId; /** Hermes: mandar só o áudio, sem o texto embaixo nem o eco da transcrição (ausente = não mexe). */ soAudio?: boolean };

/** Tutorial 7 · objetivo do WhatsApp: a escolha da pessoa (rótulo do cartão + frase livre; "outro" exige a frase). */
export interface ObjectiveChoice { id: string; label: string; text: string }
/** Quanta liberdade o agente tem: só conversa, consulta e organiza, ou age pelo dono. */
export type FreedomLevel = "conversa" | "consulta" | "age";
/** Uma skill do workspace do OpenClaw na máquina (`<workspace>/skills/<nome>/SKILL.md`); `objective` = a do tutorial 7. */
export interface MachineSkill { name: string; description: string; objective: boolean; /** Skill aprendida/instalada para o Claude Code da máquina (~/.claude/skills), não do workspace do OpenClaw. */ learned?: boolean }
/** Estado do tutorial 7 na máquina (objetivo.json + skills do workspace). */
export interface ObjectiveInfo {
  /** Janela de máquina por SSH (neste Mac não há agente). */
  available: boolean;
  objective: ObjectiveChoice | null;
  level: FreedomLevel | null;
  /** Quando a skill foi salva pela última vez; null = ainda não. */
  savedAt: string | null;
  /** Nome fixo da skill do objetivo. */
  skill: string;
  /** O SKILL.md do objetivo existe no workspace. */
  skillPresent: boolean;
  /** Todas as skills do workspace (o Acervo lista; a do objetivo primeiro). */
  skills: MachineSkill[];
}

/** Conta do Claude Code na máquina. */
/** `global`: a máquina responde pelo Claude Code Global do admin (a assinatura do root); a pessoa vê, sem mexer. */
/**
 * O login do Claude Code numa máquina. `loggedIn` é o login padrão dela (`~/.claude`) ou o Claude Code Global
 * (`global`); `contas` é quantas contas adicionadas (tutorial 2) estão prontas para responder, ausente quando nenhuma.
 * A máquina responde com qualquer um dos três: quem pergunta "o Claude responde aqui?" usa `claudeResponde`
 * (renderer/lib/contas-claude.ts), não o `loggedIn` sozinho.
 */
export interface ClaudeAuthInfo { loggedIn: boolean; email: string | null; global?: boolean; contas?: number }

/** Janela de uso de uma conta do Claude: % usado e quando reseta (epoch s). */
export interface ContaClaudeJanela { pct: number; resets: number | null }
/** Estado efetivo de uma conta: `aviso` = acima do limiar (derivado), `esgotada` = limite batido até `ate`, `bloqueada` = login vencido ou conta com problema. */
export type ContaClaudeEstado = "ok" | "aviso" | "esgotada" | "bloqueada" | "desconhecida";
/** Uma conta do admin atrás do Claude Code Global, como o usuário a vê: `atual` = a que respondeu a ele por último; `ate` = quando volta, se esgotada. */
export interface ContaDoRodizio { n: number; rotulo: string; estado: ContaClaudeEstado; sessao: ContaClaudeJanela | null; semanal: ContaClaudeJanela | null; ate: number | null; vistoEm: number | null; atual: boolean; /** Foi este usuário quem a pôs no rodízio. Ausente em backend de antes. */ sua?: boolean; /** A máquina deixa este usuário (o super admin) tirar esta conta do rodízio. Ausente nos demais. */ tira?: boolean; /** O e-mail da conta: só nas que este usuário pôs e, para o super admin, em todas. Ausente nas demais. */ email?: string }
/**
 * As regras do rodízio do Claude Code Compartilhado para este usuário, como a máquina as conta: ela aceita contas de
 * usuários (`aceitaContas`), ele precisa ter uma (`exige`), está em dia (`emDia`), quantas dele estão lá (`suas`) e,
 * em cortesia, até quando ela vai (`cortesiaAte`, ISO). Quem não é exigido está sempre em dia. `confere`: a máquina
 * deixa este usuário (o super admin) mandar reler o uso de todas as contas; ausente nos demais e em máquina de antes.
 */
export interface RegrasDoRodizio { aceitaContas: boolean; exige: boolean; emDia: boolean; suas: number; cortesiaAte: string | null; confere?: boolean }
/**
 * O resultado de pôr uma conta no rodízio (`contasClaudeCompartilhar`). Aceita: o número que ela ganhou e, se ela não
 * saiu da lista desta máquina, o `aviso`. Recusada: o motivo da máquina, e `descartada` quando o login feito só para
 * isto foi apagado daqui. `contas` é a lista relida (null se a máquina não respondeu).
 */
export type EntregaDeConta =
  | { ok: true; n: number | null; aviso: string | null; contas: ContasClaudeView | null }
  | { ok: false; codigo: string; mensagem: string; descartada: boolean; contas: ContasClaudeView | null };
/**
 * O resultado de o super admin tirar uma conta do rodízio (`contasClaudeTirarDoRodizio`), pelo número dela. Recusada:
 * o motivo da máquina (não é super admin, a conta já saiu, é a do login do root). `contas` é a lista relida.
 */
export type RetiradaDoRodizio =
  | { ok: true; n: number; contas: ContasClaudeView | null }
  | { ok: false; codigo: string; mensagem: string; contas: ContasClaudeView | null };
/**
 * O resultado de o super admin mandar conferir todas as contas (`contasClaudeConferirTudo`): quantas tiveram o uso
 * relido agora e quantas não responderam (essas ficam como estavam). Recusada: o motivo da máquina (não é super admin,
 * acabou de conferir, máquina de antes). `contas` é a lista relida, com os percentuais novos.
 */
export type ConferenciaDoRodizio =
  | { ok: true; conferidas: number; falhas: number; contas: ContasClaudeView | null }
  | { ok: false; codigo: string; mensagem: string; contas: ContasClaudeView | null };
/** Uma conta do Claude Code na máquina (contas-claude.js no backend). `padrao` = o login normal de ~/.claude. */
export interface ContaClaude {
  id: string;
  rotulo: string;
  email: string | null;
  padrao: boolean;
  /** O Claude Code Global do admin: primeiro da fila, travado (a gestão é do admin). */
  global?: boolean;
  /** Número fixo da conta na máquina ("Conta 3"): não muda quando outra sai. Ausente em backend de antes. */
  numero?: number;
  /**
   * Só na global: as contas do admin que respondem por ela, em fila, pelo número ("Conta 1"), sem e-mail. null ou
   * ausente = o intermediário da máquina é de antes disto (ou não respondeu).
   */
  rodizio?: ContaDoRodizio[] | null;
  /** Só na global: as regras do rodízio para este usuário. Ausente em backend de antes. */
  regras?: RegrasDoRodizio;
  /** Pasta isolada (CLAUDE_CONFIG_DIR); null na padrão. */
  home: string | null;
  ordem: number;
  ativa: boolean;
  /** Conta a mais, que entrou pelo plano (teste grátis, Pro ou o adicional): só vale enquanto ele durar. */
  doPlano?: boolean;
  /** Fora do rodízio porque o plano acabou ou o módulo está desligado na máquina; o login fica guardado e ela volta sozinha. */
  pausada?: boolean;
  logada: boolean;
  uso: { sessao: ContaClaudeJanela | null; semanal: ContaClaudeJanela | null; estado: ContaClaudeEstado; motivo: string | null; ate: number | null; vistoEm: number | null };
}
/** Limiares do rodízio: % da sessão (5 h) e da semana a partir dos quais a conta sai de preferência; estratégia de ordem. */
/** Quando trocar de conta: ao passar destes percentuais. Quem responde primeiro é sempre a conta com mais folga de limite. */
export interface LimiaresClaude { sessao: number; semanal: number }
/** GET /v1/meu-bot/contas-claude. `atual` = a conta que responderia agora; `proximaEm` = quando alguma volta (epoch s) se nenhuma serve. */
export interface ContasClaudeView { contas: ContaClaude[]; limiares: LimiaresClaude; atual: string | null; proximaEm: number | null; eventos?: ContaClaudeEvento[]; /** O backend sabe pausar qualquer conta a mais, e o módulo vale nesta máquina. Ausente: backend de antes, ou o root, cujas contas atendem todos os usuários. */ pausaPeloModulo?: boolean }
/** Troca de conta feita fora do backend (porteiro do claude: WhatsApp pelo OpenClaw, Terminal); `em` em epoch s. */
export interface ContaClaudeEvento { em: number; origem: string; de: string | null; para: string | null; motivo: string; resets: number | null }

/** Eventos do login do Claude Code numa máquina (claude auth login por SSH). */
export type ClaudeLoginEvent =
  | { kind: "url"; url: string }
  | { kind: "waiting-code" }
  | { kind: "log"; text: string }
  | { kind: "done"; ok: boolean; text: string };

/** Contas de CLI na máquina (tutorial 11). */
export type ContaId = "cloudflare" | "github";
/** `presente` = a ferramenta existe na máquina; `amplo` = logada com mais acesso que o necessário (refazer limita). */
export interface ContaEstado { id: ContaId; presente: boolean; conectado: boolean; conta: string | null; amplo: boolean }
/** Link público da pessoa (tutorial 12): a URL, o nome (subdomínio), o domínio e quantos arquivos estão no ar. */
export interface LinkPublicoInfo { url: string; nome: string; dominio: string; arquivos: number; /** O nome de login dela (o nome inicial do link). */ usuario: string }
/** Estado do link dela: `info` null = desligado, máquina fora ou este Mac; `possivel` false = esta conta não tem link por desenho (o root: o link é das contas de usuário). */
export interface LinkPublicoStatus { info: LinkPublicoInfo | null; possivel: boolean; /** A máquina tem o Link Público Global (instalado pelo admin); false = nem o admin instalou ainda. */ global: boolean }
/** Um item no ar no link dela (`publicar --lista`): a URL, o nome (último segmento) e se é pasta ou página (termina em /). */
export interface LinkPublicoItem { url: string; nome: string; pasta: boolean }
/** O link dela e o que está no ar. */
export interface LinkPublicoLista { info: LinkPublicoInfo; itens: LinkPublicoItem[] }
/** Depois de publicar: a URL do que acabou de ir ao ar, mais o link e a lista novos. */
export interface LinkPublicoPublicado extends LinkPublicoLista { url: string }
/** Login de uma conta de CLI: o link (e o código de dispositivo, se a página pedir) e o fim, com o estado conferido. */
export type ContaEvento =
  | { kind: "url"; id: ContaId; url: string; codigo: string | null }
  | { kind: "log"; id: ContaId; text: string }
  | { kind: "done"; id: ContaId; ok: boolean; text: string; estado?: ContaEstado | null };

/**
 * Modo grátis no Mac (tutorial 16): o Ollama do meu-bot nesta máquina. `possivel` = este Mac com chip Apple (as outras
 * máquinas e o Intel não têm); `modelo` = o que o providers.json usa (null = não preparado); `pronto` = o serve
 * responde e já tem esse modelo baixado. `recomendado`/`necessarioMb` saem da memória e do espaço do Mac.
 */
export interface OllamaStatus {
  possivel: boolean;
  instalado: boolean;
  rodando: boolean;
  pronto: boolean;
  modelo: string | null;
  recomendado: { id: string; rotulo: string; downloadMb: number };
  memMb: number | null;
  livreMb: number | null;
  necessarioMb: number;
  versao: string;
  /** O Ollama é o da máquina por SSH (Linux, serviço do usuário), não o deste Mac: os textos dizem "nesta máquina". */
  remoto?: true;
  /** Tamanho do download do programa, em MB (ausente = o do Mac, ~0,2 GB). */
  programaMb?: number;
  /** A máquina tem o modo grátis para todos (um Ollama do root, install-ollama-global.sh): a conta não baixa nada e não liga nem para o serviço. */
  global?: true;
}
/** Progresso do preparo/remoção do Ollama: uma linha do log. */
export interface OllamaEvento { text: string }

/**
 * Skill importada pelo link do repositório (docs/planos/marketplace-skills.md): a prévia do que a máquina baixou, antes
 * de instalar. `commit` é o que será instalado (fixado); `arquivos` vem cortado em 200, `total` é a contagem inteira.
 */
export interface SkillPrevia { url: string; rotulo: string; nome: string; descricao: string; commit: string; data: string | null; arquivos: string[]; total: number; bytes: number }
export type SkillPreviaResultado = { ok: true; previa: SkillPrevia } | { ok: false; erro: string };
/** Uma skill importada nesta máquina, com o repositório e o commit instalado. */
export interface SkillImportada { nome: string; descricao: string; url: string; rotulo: string; commit: string; em: string | null }
/** Onde a skill ficou: a pasta de qual agente; `editada` = o SKILL.md que o agente tinha editado foi mantido. */
export interface SkillDestino { agente: "Claude" | "Hermes" | "OpenClaw"; editada: boolean }
/** `skills` null = a skill foi instalada, mas a lista não pôde ser relida agora (a tela relê por conta própria). */
export interface SkillInstalada { skills: SkillImportada[] | null; destinos: SkillDestino[] }
