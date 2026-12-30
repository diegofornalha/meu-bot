/** Contrato IPC · Conversas com o meu-bot: mensagens, eventos do chat, exportação. Só tipos (nada é emitido); reexportado por src/shared/ipc.ts. */
import type { Mexeu } from "../desfazer";
import type { UsoDaConversa } from "../uso-conversa";
import type { BackendModel } from "./app";
import type { WhatsappOrigin } from "./whatsapp";
import type { OrigemClaudeCode } from "./importar-claude";

export interface ContextEvent {
  conversationId: string;
  /** Mensagens do histórico enviadas ao vivo. */
  sent: number;
  total: number;
  mode: "full" | "summary" | "truncated";
  summarizing: boolean;
  summaryUpdatedAt?: string;
  /** Tokens estimados do que foi enviado e o orçamento (para a status line). */
  tokens?: number;
  budget?: number;
}

export interface MemoryView {
  notas: string;
  perfil: string;
  updatedAt: string;
  limits: { notas: number; perfil: number };
}

export interface DoneEvent {
  conversationId: string;
  stopReason: string;
  /** O backend retomou a sessão do Claude Code desta conversa. */
  resumed?: boolean;
  refusal?: { category: string | null; explanation: string };
  /** Duração do turno e tokens informados pelo backend (status line). */
  ms?: number;
  usage?: { prompt: number; completion: number };
  /** A soma do que a conversa já gastou, com este turno incluído (o cartão dela mostra). */
  uso?: UsoDaConversa;
  /** Quem respondeu de fato (X-Provider). */
  provider?: string;
  /** Houve fallback de provedor neste turno (aviso do backend), para ficar gravado na mensagem. */
  fallback?: string;
  /**
   * A resposta parou no limite de uso das contas (com texto já entregue e sem outra conta para seguir). `retomarEm`:
   * quando a janela manda o "continue" sozinha (epoch ms); null = não retoma sozinha (limite longe demais, ou muitas seguidas).
   */
  limite?: { retomarEm: number | null };
}

export type ErrorKind = "backend" | "unknown";

export interface ErrorEvent {
  conversationId: string;
  kind: ErrorKind;
  message: string;
  /** Código que o backend da máquina mandou (model_limit, conta_limite, auth…), quando mandou. */
  code?: string;
}

export interface ConversationRef {
  conversationId: string;
}

/** Atividade do agente vinda do backend (x_meu_bot.tool): uso de ferramenta ou resultado. */
export type ToolEvent =
  | { kind: "use"; name: string; summary: string }
  | { kind: "result"; name: string | null; ok: boolean; text: string };

/** Uma pergunta do agente com opções para clicar (módulo Sugestões; `x_meu_bot.pergunta` do backend, shared/perguntas.ts). */
export interface PerguntaItem {
  /** O texto inteiro da pergunta: a resposta volta ao agente presa a ele. */
  pergunta: string;
  /** Rótulo curto, de uma ou duas palavras ("Cor"); pode vir vazio. */
  cabecalho: string;
  opcoes: { rotulo: string; descricao: string }[];
  /** Múltipla escolha: a resposta é uma lista. */
  multipla: boolean;
}
/** O cartão que espera a pessoa: de 1 a 6 perguntas feitas de uma vez, respondidas juntas. */
export interface PerguntaDoAgente { id: string; perguntas: PerguntaItem[] }
/** A resposta de uma pergunta: o rótulo da opção ou o texto que a pessoa escreveu; na múltipla escolha, a lista. */
export type RespostaDaPergunta = string | string[];
/** O que a máquina disse da resposta; `erro` é uma frase para a pessoa. */
export type PerguntaResultado = { ok: true } | { ok: false; erro: string };

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Quem produziu a resposta de fato (X-Provider do backend): "agente", "ollama-local"… Só nas de assistant. */
  provider?: string;
  /** Houve fallback de provedor neste turno: o aviso do backend, guardado ("agente falhou (…); respondendo com ollama-local"). */
  fallback?: string;
  /** Arquivos que esta resposta mudou na pasta de trabalho do agente (Ver · Desfazer). */
  mexeu?: Mexeu;
  /** Arquivos anexados (add-on meu-bot-anexos): o nome que a bolha mostra; o caminho é o da máquina do bot. */
  anexos?: { nome: string; caminho?: string }[];
  /** Mandada pelo celular (Acesso pela web). */
  pelaWeb?: true;
}

/** Um arquivo escolhido para anexar, ainda neste computador (o `ArquivoDaMensagem` do contrato do recurso, src/renderer/recursos/api.ts). */
export interface AnexoEscolhido { caminho: string; nome: string; bytes: number }
/**
 * O estado de um adicional com liga-e-desliga no cartão: a conta tem o add-on, ou a oferta do catálogo (null = não
 * está à venda pelo app agora). O nome vem do primeiro que teve cartão, os Anexos na conversa, que hoje seguem a
 * tabela (`AdicionalEstado`, abaixo); os outros estados continuam com este formato.
 */
export interface AnexosEstado {
  /** A conta tem o adicional (comprado, ou incluído para o super admin). */
  liberado: boolean;
  /** Ligado neste app (página Módulos). */
  ligado: boolean;
  /** Conta de super admin: o adicional vem incluído (sem preço, sem Assinar). */
  incluido: boolean;
  /** Liberado só pelo teste grátis do Pro (sem o adicional): sai quando o teste acaba. */
  peloTeste?: true;
  /** Há conta meu-bot entrada no app (sem ela, a oferta leva ao login). */
  logado: boolean;
  aVenda: { rotulo: string; centavos: number; slug: string | null } | null;
}

/**
 * Um adicional que segue o padrão do Tema pelo chat (src/shared/adicionais.ts; o primeiro é a Fila de mensagens), na
 * janela de uma máquina. O direito é da conta, e quem liga é o módulo dele nessa máquina: com os dois, o recurso roda
 * na janela; com o direito e sem o módulo, o cartão da página Módulos diz "Falta instalar"; sem o direito, mostra a
 * oferta. O formato é o do estado dos anexos, e só o `ligado` quer dizer outra coisa.
 */
export interface AdicionalEstado extends Omit<AnexosEstado, "ligado"> {
  /** O módulo do adicional estava ligado nesta máquina na última vez que o app leu os módulos dela (a lista da página Módulos diz o de agora). */
  ligado: boolean;
}

/**
 * A status line como adicional (add-on meu-bot-statusline), no formato do estado dos anexos: liberada, a linha de uso
 * aparece embaixo da conversa (não há ligar e desligar: `ligado` acompanha `liberado`). `peloPro` = liberada pelo plano
 * Pro da conta; `incluido` = conta de super admin.
 */
export type StatuslineEstado = AnexosEstado & { peloPro: boolean };

/**
 * Mais contas do Claude como adicional (add-on meu-bot-contas-claude), no mesmo formato, pela conta ou pela licença da
 * máquina da janela. Aqui `aVenda` vem também com ele liberado: fora de venda não há trava nenhuma.
 */
export type MaisContasEstado = AnexosEstado & { peloPro: boolean };

/**
 * O medidor de esforço do Claude como adicional (add-on meu-bot-esforco), no mesmo formato, pela conta ou pela licença
 * da máquina da janela. O Pro não o inclui e não há ligar e desligar (`ligado` acompanha `liberado`). Sem `liberado`
 * não há medidor e o turno vai em Baixo, esteja ele à venda ou não; `aVenda` só diz se o cartão tem o que oferecer, e
 * vem null para quem já o tem pela conta (o main não espera o catálogo). `incluido` (super admin) decide o nível inicial.
 */
export type EsforcoEstado = AnexosEstado;

/**
 * As Sugestões como adicional (add-on meu-bot-sugestoes), no mesmo formato, pela conta ou pela licença da máquina da
 * janela: liberado, o agente pode perguntar com opções para clicar nas máquinas em que o módulo dele está ligado. O Pro
 * e o teste grátis não o incluem e não há ligar e desligar aqui (`ligado` acompanha `liberado`; quem liga é o módulo).
 */
export type PerguntasEstado = AnexosEstado & { pelaMaquina: boolean };

/**
 * O Controle externo (MCP) como adicional (add-on meu-bot-controle-externo), no mesmo formato: liberado, o cliente MCP
 * da pessoa entra com a chave dela (ligar e desligar continuam em Configurações: `ligado` acompanha `liberado`).
 * `peloPro` = liberado pelo plano Pro da conta (o teste grátis conta); `incluido` = conta de super admin.
 */
export type ControleExternoEstado = AnexosEstado & { peloPro: boolean };

/**
 * O "Acesso pela web" (add-on meu-bot-acesso-web): aqui `ligado` é a chave da pessoa, que vem desligada. `conectado` = este
 * computador está no ar para a página (`endereco`); `dentro` = o navegador está usando agora. `acordado` = segurar o sono do
 * computador enquanto ele está na tomada; `aoEncerrar` = o que acontece quando a pessoa encerra o app com o acesso ligado.
 */
export type AoEncerrar = "perguntar" | "fundo" | "tudo";
export interface AcessoWebPreferencias { acordado?: boolean; aoEncerrar?: AoEncerrar }
export type AcessoWebEstado = AnexosEstado & { conectado: boolean; endereco: string; acordado: boolean; naTomada: boolean; aoEncerrar: AoEncerrar; navegadores: { chave: string; nome: string; vistoEm: string; dentro: boolean }[] };

/** Mensagem do Suporte Claude guardada na conversa (fora do histórico do agente, para não mexer na retomada da sessão). */
export interface SuporteNaConversa {
  id: string;
  texto: string;
  em: string;
  /** Quantas mensagens do histórico já existiam quando ela chegou: na tela, ela entra logo depois delas. */
  depoisDe: number;
}
export interface StoredConversationView {
  id: string;
  /** Nome dado pelo usuário; ausente = título automático pela primeira mensagem. */
  title?: string;
  model: BackendModel;
  /** Host SSH (máquina) desta conversa; fixo desde a criação. */
  host: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
  /** Posição da aba; menor fica mais à esquerda. */
  order: number;
  archived: boolean;
  /** Está aberta como aba (fechar a aba não apaga a conversa). */
  openAsTab: boolean;
  branchedFrom?: { id: string; index: number };
  /** Trazida de uma conversa do WhatsApp. */
  fromWhatsapp?: WhatsappOrigin;
  /** Trazida de uma sessão do terminal (Importar do Claude Code). */
  fromClaudeCode?: OrigemClaudeCode;
  /** O trecho trazido ainda não foi ao agente (vai com a primeira mensagem). */
  pendingNote?: string;
  /** A resposta parou no limite de uso: a janela retoma sozinha nesta hora (epoch ms). */
  retomarEm?: number;
  /** A soma do que os turnos desta conversa gastaram (shared/uso-conversa.ts); ausente = nenhum turno informou uso. */
  uso?: UsoDaConversa;
  /** Fixada no topo da lista desde esta data (shared/conversa-marcas.ts); ausente = não fixada. */
  pinnedAt?: string;
  /** Não lida: chegou resposta com a conversa fora da frente, ou a pessoa marcou à mão. */
  unread?: boolean;
  /** Mensagens do Suporte Claude nesta conversa. */
  suporte?: SuporteNaConversa[];
}
export type TabMenuAction = "rename" | "duplicate" | "export-md" | "export-json" | "copy-ref" | "copy-link" | "pin" | "unpin" | "mark-unread" | "mark-read" | "archive" | "unarchive" | "close" | "delete";
/** O que o menu da conversa precisa saber dela para escolher os itens. */
export interface TabMenuState { busy: boolean; archived: boolean; pinned: boolean; unread: boolean }
/** Sessão do Claude Code por trás de uma conversa do app (vem do backend; é o .jsonl na máquina). */
export interface ClaudeSessionRef { sessionId: string; file: string; profile: string }
export type ExportFormat = "md" | "json";
