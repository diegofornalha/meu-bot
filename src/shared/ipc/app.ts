import type { Compilacao } from "./depuracao";
/** Contrato IPC · Janela, configurações, variante do produto e capacidades. Só tipos (nada é emitido); reexportado por src/shared/ipc.ts. */
import type { PlanName } from "./licenca";
import type { NavWorkspaces } from "./navegador";
import type { ModeloClaude } from "../modelo-claude";
import type { EscolhaDeEsforco } from "../esforco-claude";
import type { GrupoMcp } from "../controle-externo";

/**
 * Nome do modelo de uma conversa: um perfil do Claude ou um provedor que o backend da máquina informa (os do
 * providers.json e os que os módulos trazem). Não é uma lista fechada: quem diz o que existe é src/shared/modelos.ts.
 */
export type BackendModel = string;
export type Theme = "system" | "light" | "dark";
/** Quem usa uma aba do Navegador ou um terminal: conversa do meu-bot, conversa do WhatsApp ou o Claude Code deste Mac. */
export type OrigemDono = "meu-bot" | "whatsapp" | "claude-code";
export interface DonoInfo { id: string; rotulo: string; origem: OrigemDono }

export type QuickEntryStatus = "registered" | "taken" | "invalid" | "disabled";

/** Zoom da janela (interface inteira): um passo para cima/baixo, um nível exato ou voltar a 100%. */
export type ZoomAction = { action: "step"; delta: 1 | -1 } | { action: "set"; level: number } | { action: "reset" };
/** Nível aplicado (-8..8), fator (1.2^nível) e percentual arredondado, como o Chromium mostra. */
export interface ZoomState { level: number; factor: number; percent: number }

export interface SettingsView {
  /** Última máquina aberta (pré-seleção do seletor); null antes da primeira escolha. */
  lastHost: string | null;
  /** Modelo padrão global para conversas novas; cada conversa pode trocar o seu. */
  backendModel: BackendModel;
  /** Modelo padrão já resolvido para a máquina da janela que pediu (por máquina vence o global). */
  backendModelForHost: BackendModel;
  /** Modelo do Claude escolhido para a máquina da janela (botão embaixo do balão); null = o da conta dela. */
  claudeModelForHost: ModeloClaude | null;
  /** Esforço do Claude guardado para a máquina da janela: um nível ou "padrao"; null = a pessoa ainda não escolheu (vale o nível em que a conta começa). */
  claudeEffortForHost: EscolhaDeEsforco | null;
  /** Porta padrão do backend (máquinas sem porta própria). */
  backendPort: number;
  /** Porta já resolvida para a máquina da janela que pediu (por máquina vence a padrão). */
  backendPortForHost: number;
  /** Notificações das páginas do Navegador viram conversas com a instrução da pessoa. */
  /** Espaços de trabalho do Navegador da máquina da janela (para o tutorial saber antes de o Navegador abrir). */
  navEspacos: NavWorkspaces;
  /** Zoom da interface inteira (nível -8..8, 0 = 100%). Muda só por `zoomWindow`, nunca por setSettings. */
  zoomLevel: number;
  theme: Theme;
  /** Avisar com notificação do sistema quando uma resposta terminar em segundo plano. */
  notifications: boolean;
  /** Acima disso (tokens estimados), o meio da conversa vai resumido. */
  contextBudgetTokens: number;
  /** A cada N turnos do usuário, extrair memória em background (0 desliga). */
  memoryEveryTurns: number;
  quickEntryEnabled: boolean;
  quickEntryShortcut: string;
  quickEntryStatus: QuickEntryStatus;
  /** Onboarding guiado: "pending" até concluir ("done") ou pular ("skipped"). */
  onboarding: "pending" | "done" | "skipped";
  /** true = a janela abre direto; false = abertura animada toda vez (caixinha do seletor). */
  openDirect: boolean;
  /** Abrir o app ao entrar no Mac (item de início do sistema; o sistema é a fonte da verdade). */
  openAtLogin: boolean;
  /** Só o app empacotado consegue se registrar como item de início. */
  openAtLoginAvailable: boolean;
  /** Apelido de cada máquina ("Renomear" no seletor). */
  hostNames: Record<string, string>;
  /** Reiniciar sozinho na versão nova quando o Mac está ocioso (10 min sem mexer ou tela bloqueada) e nada em andamento. */
  atualizarOcioso: boolean;
  /** Corretor ortográfico enquanto se digita (sublinhado vermelho e sugestões no menu do botão direito). */
  corretorOrtografico: boolean;
  /** A notificação do app toca som (padrão) ou só aparece. */
  notificacaoSom: boolean;
  /** Recursos avançados à vista: versão na barra, modelo na aba e linha de uso. Desligado é a vista simples. */
  recursosAvancados: boolean;
  /** Aceleração por hardware do Chromium; mudar só vale depois de reabrir o app. */
  aceleracaoHardware: boolean;
  /** Modo de depuração gravado (null = o padrão da variante: ligado no staging). */
  depuracao: boolean | null;
  /** Modo instagramável: com a depuração ligada, cada log vira um cursor com o nome de alguém da organização. */
  instagramavel: boolean;
  /** Aba fixada (📌) que fica na frente ao abrir a janela. */
  abaFixa: AbaFixa;
  /** Módulo "Jogo da cobrinha": com todas as abas fechadas, a cobrinha ocupa a tela; desligado (o padrão), quem aparece é a página Módulos. */
  cobrinha: boolean;
  /** Módulo "Inspector" ligado: a linha Inspector em Páginas (shared/inspector-modulo.ts). Desligado é o padrão. */
  inspector: boolean;
  /** Adicional "Anexos na conversa" ligado neste app; null = nunca escolhido (o padrão: ligado só para o super admin). O que vale é o `ligado` de AnexosEstado. */
  anexos: boolean | null;
  /** Adicional "Fila de mensagens" ligado neste app; null = nunca escolhido (o padrão: ligado só para o super admin). O que vale é o `ligado` de FilaEstado. */
  fila: boolean | null;
  /** Repositório de módulos (só nos apps com módulos); "" = o padrão do produto. */
  modulosRepo: string;
}
/**
 * Aba que fica na frente ao abrir: "padrao" = a do produto (a página que a ficha põe na frente, Tutoriais nos outros, para
 * quem chega leigo); "conversa" = sem alfinete, a última conversa; o resto é o id de uma página.
 */
export type AbaFixa = "padrao" | "conversa" | "tutoriais" | "acervo" | "conta-google" | "gmail" | "computador" | "inspector" | "modulos" | "extensao" | "navegador" | "usuarios";

export interface SettingsUpdate {
  backendModel?: BackendModel;
  /** Modelo padrão só para a máquina da janela que salvou. */
  backendModelForHost?: BackendModel;
  /** Modelo do Claude só para a máquina da janela que salvou; null volta ao da conta dela. */
  claudeModelForHost?: ModeloClaude | null;
  /** Esforço do Claude só para a máquina da janela que salvou: um nível, ou "padrao" para o Padrão do menu; null apaga a escolha. */
  claudeEffortForHost?: EscolhaDeEsforco | null;
  backendPort?: number;
  /** Porta só para a máquina da janela que salvou (igual à padrão tira a exceção). */
  backendPortForHost?: number;
  theme?: Theme;
  notifications?: boolean;
  contextBudgetTokens?: number;
  memoryEveryTurns?: number;
  quickEntryEnabled?: boolean;
  quickEntryShortcut?: string;
  /** URL do atalho do Navegador (clique no ícone de extensão sem popup); "" desliga. */
  /** O renderer marca concluído/pulado; "pending" é a ação "Rever onboarding" da paleta. */
  onboarding?: "pending" | "done" | "skipped";
  openAtLogin?: boolean;
  atualizarOcioso?: boolean;
  corretorOrtografico?: boolean;
  notificacaoSom?: boolean;
  recursosAvancados?: boolean;
  cobrinha?: boolean;
  inspector?: boolean;
  anexos?: boolean;
  fila?: boolean;
  aceleracaoHardware?: boolean;
  abaFixa?: AbaFixa;  /** Modo de depuração: true/false grava; null volta ao padrão da variante. */
  depuracao?: boolean | null;
  instagramavel?: boolean;
  modulosRepo?: string;
}
/** Avisos gravados na máquina (o backend envia pelo WhatsApp da própria pessoa): Mac novo, vigia da máquina e da box, cota de disco. */
export interface AlertPrefs { whatsapp: boolean }

/**
 * Controle externo (MCP), como o Remote Control do Rambox: um servidor em 127.0.0.1:<porta>/mcp para um cliente MCP
 * deste Mac (Claude Code, Cursor) controlar o app. O que a tela Configurações › Controle externo mostra.
 */
export interface ControleRemotoView {
  ligado: boolean;
  /** Ferramentas que executam comando no terminal e código nas páginas liberadas (interruptor próprio, desligado por padrão). */
  execucao: boolean;
  /** Os grupos de ferramentas que o cliente da pessoa vê (null = todos); o básico (app, uso, nota) fica sempre. */
  grupos: GrupoMcp[] | null;
  porta: number;
  /** A porta padrão desta variante (Produto.portaMcp). */
  portaPadrao: number;
  /** Token inteiro (a tela mascara e copia); "" até ligar a primeira vez. Fica gravado ao desligar. */
  token: string;
  /** O servidor está de pé agora? (ligado mas com a porta ocupada = false, com `erro`). */
  rodando: boolean;
  erro: string | null;
  url: string;
  /** Nome do servidor nos clientes: o nome do app (meu-bot, meu-bot-staging…). */
  nome: string;
  /** Comando `claude mcp add …` pronto e o trecho do mcp.json do Cursor, com o token (o plano B do botão Instalar). */
  configClaudeCode: string;
  configCursor: string;
  /** Este app já está registrado em cada cliente, com a porta e a chave de agora? `cli`: achou o `claude` neste Mac. */
  clientes: { claudeCode: { estado: EstadoClienteMcp; cli: boolean }; cursor: { estado: EstadoClienteMcp } };
}
/** ausente | instalado (url e chave atuais) | desatualizado (outra porta ou chave) | ilegivel (config quebrada: não mexemos). */
export type EstadoClienteMcp = "ausente" | "instalado" | "desatualizado" | "ilegivel";
export type ClienteMcp = "claude-code" | "cursor";

/**
 * Qual produto é este app: meu-bot (de cada pessoa, com o CRM próprio liberado pela licença), meu-bot-admin (suporte)
 * e os staging. Tabela em src/main/variant-core.ts.
 */
/** `"derivado"`: um app cuja ficha vem de fora do repositório (o produto.json do repositório dele, embutido no asar como produto-embutido.json; variant-core.ts `parseFichaExterna` e `FICHA_EMBUTIDA`). */
export type AppVariant = "client" | "admin" | "client-staging" | "admin-mac" | "derivado";
/** Canal do app: estável (só o aprovado) ou staging (o que está em teste), como VS Code e VS Code Insiders. */
export type Canal = "estavel" | "staging";
/**
 * O que esta variante do app pode fazer. O main decide (variant-core.ts) e manda para a janela em WindowInfo;
 * o renderer esconde/mostra por capacidade, nunca por "é admin?". O admin tem tudo false menos supportAdmin.
 */
export interface Capabilities {
  variant: AppVariant;
  /** Conversar com o agente: compositor, abas de chat, entrada rápida. */
  chat: boolean;
  /** Parear/desconectar o WhatsApp, política de DM, áudio. */
  pair: boolean;
  /** Login do Claude na máquina e as contas dela. */
  login: boolean;
  /** Mexer no espelho do WhatsApp: pausar, limpar, ramificar; menu "…" completo. */
  manageWa: boolean;
  /** Túnel para o backend da máquina (chat, conta). */
  tunnel: boolean;
  /** Instalar coisas na máquina pelo seletor e pelos tutoriais (status line, transcrição). */
  install: boolean;
  /** Configurações › Suporte, lado da pessoa. */
  supportClient: boolean;
  /** Página "Suporte" do admin e as ações de suporte. */
  supportAdmin: boolean;
  /** Aba Navegador (e o agente navegando por você). */
  navegador: boolean;
  /** meu-bot-admin-mac: o app é só a janela das contas deste Mac (sem seletor de máquinas). */
  usuariosMac: boolean;
  /** A ficha do app pediu a página Inspector sempre presente (o MCP Inspector oficial ligado ao controle externo deste app). Nos outros apps da pessoa ele é um módulo que se liga em Módulos (shared/inspector-modulo.ts), e isto fica false. */
  inspector: boolean;
  /**
   * Página própria de um app derivado (o campo `extensao` da ficha; contrato em src/shared/ipc/derivado.ts): o texto do
   * botão da lateral, o glifo do botão e da aba (null = o ✦ de toda extensão) e a dica do botão (null = o próprio
   * rótulo). null = o app não traz página própria, que é o caso de todo app da tabela.
   */
  extensao: { rotulo: string; icone: string | null; dica: string | null } | null;
  /**
   * Produto de módulos fixo deste app (o add-on cujo repositório o app baixa sempre, como o meu-bot-video no
   * meu-bot-video-staging, um app derivado): a página "Módulos" fica sempre. null = sem produto fixo; os add-ons com `modulos` na licença
   * da máquina ainda trazem a página (src/main/modulos/modulos-fonte-core.ts, `produtosDeModulos`).
   */
  modulos: string | null;
  /**
   * Plano que a licença da máquina precisa ter para o app funcionar. "free" = app grátis, com o que é do Pro à parte
   * (etiqueta Pro, "pedir ao admin"); acima disso o app inteiro dependeria do add-on `produto` (hoje nenhum app usa).
   */
  planoExigido: PlanName;
  /**
   * Nome do produto ("meu-bot", "meu-bot-admin"): é o que a licença libera. No staging
   * continua o do estável (meu-bot-staging → "meu-bot"); o nome do app é outro (appTitle). O renderer nunca o deduz.
   */
  produto: string;
  /** Canal deste app (estável ou staging). */
  canal: Canal;
  /** Nome do app ("meu-bot-staging"): texto da atualização, nome do .app. */
  nome: string;
  /** Título da janela: o nome, e no staging a versão junto ("meu-bot-staging 0.2.0-staging.3"). */
  titulo: string;
  /** Add-on que é a razão deste app (a entrada dele fica sempre à vista); null = nenhum. Tabela em variant-core.ts. */
  addon: string | null;
  /** Página que fica na frente quando a janela abre ("inspector", "modulos", "extensao"); null = as abas de conversa. */
  abreEm: string | null;
  /**
   * App de uma página só ("inspector", "modulos", "extensao"): a janela mostra só ela, sem lateral, abas de conversa nem
   * compositor, e não cria conversa nem mostra o tour. null = o app inteiro. Vem da ficha de um derivado.
   */
  paginaUnica: string | null;
  /** Sem lista de máquinas: abrir o app vai direto à janela de Este Mac (ou só ao login). Vem da ficha de um derivado. */
  soEsteMac: boolean;
  /**
   * Sem lista de máquinas: abrir o app vai direto à janela desta máquina remota (o alias dela no ~/.ssh/config), no Mac
   * e no Windows. null = o app não tem máquina fixa. Vem da ficha de um derivado.
   */
  maquinaFixa: string | null;
  /**
   * Os tutoriais que este app mostra (ids do catálogo); null = todos. Com a lista, a página Tutoriais, a contagem, a
   * lateral e o "Resetar tutoriais" só conhecem esses. Vem da ficha de um derivado.
   */
  tutoriais: string[] | null;
  /**
   * As páginas que este app não tem (ids de PAGINAS_ESCONDIVEIS, shared/sem-paginas.ts); vazio = todas. Cada uma sai
   * da lateral, da paleta e do controle externo, e não abre por caminho nenhum. Vem da ficha de um derivado.
   */
  semPaginas: string[];
  /**
   * Ponte local ligável neste computador: o agente da máquina remota age aqui, só dentro de uma pasta que a pessoa
   * escolhe (linha "Este computador" do grupo Agente). Vale quando a ficha pede e a plataforma é o macOS.
   */
  ponteLocal: boolean;
  /** A ficha pede a ponte local. Sem `ponteLocal` (Windows), a lateral só avisa que ela ainda existe só no Mac. */
  ponteLocalPedida: boolean;
  /** O cartão da conversa mostra o custo estimado dela (ficha `custoNaConversa`); sem isso, só os tokens. */
  custoNaConversa: boolean;
  /** A linha de uso começa sem a Sessão, só com o Semanal (ficha `semSessaoNaLinha`), até a pessoa escolher. */
  semSessaoNaLinha: boolean;
  /** Catálogo de add-ons (nome e rótulo para ler), para as telas não escreverem nomes à mão. */
  /** `modulos`: o add-on chega como módulos (página Módulos) quando está na licença da máquina. */
  addons: { nome: string; rotulo: string; modulos: boolean; semLicenca: boolean }[];
  /** O host especial "local" (backend neste computador) é oferecido no seletor de máquinas. Derivada da plataforma (variant-core.ts, CAPS_DE_PLATAFORMA), como as cinco abaixo. */
  hostLocal: boolean;
  /** Terminal neste computador (e não na máquina remota). */
  terminalLocal: boolean;
  /** Atalhos na área de trabalho (applets de src/main/app/shortcuts.ts) e o botão "aliviar" na mesa. */
  atalhosMesa: boolean;
  /** O agente dirigindo o Navegador e o agente do Gmail (socket unix + `ssh -R`: nav-api.ts, gmail-api.ts). */
  agenteNavegador: boolean;
  /** Controle externo (servidor MCP local) e a API do terminal (src/main/controle-remoto, term-api.ts). */
  controleRemoto: boolean;
  /** Painel "Computador": a tela da máquina ao vivo, por noVNC (src/main/maquina/tela.ts). */
  telaComputador: boolean;
  /** Os botões da janela (os semáforos do macOS) ficam por cima da barra do app, à esquerda: a barra guarda a folga. Sem ela, a janela usa a moldura do sistema. */
  semaforoNaBarra: boolean;
  /** A tecla dos atalhos do app é a ⌘; sem ela é a Ctrl (e, com o terminal em foco, Ctrl+Shift: a Ctrl sozinha é do shell). */
  teclaCmd: boolean;
  /**
   * Só no Windows (variant-core.ts, CAPS_SO_WINDOWS): o "Este Windows" no topo do seletor, a máquina Linux (WSL) que o
   * app prepara neste PC e alcança por SSH em 127.0.0.1 (maquina/wsl.ts).
   */
  hostWsl: boolean;
  /** Só no Windows: a barra do app vai até o topo e os botões da janela (minimizar, maximizar, fechar) ficam por cima dela, à direita. */
  botoesNaBarra: boolean;
}

/** O que a janela principal recebe ao nascer: a máquina a que está presa. */
export interface WindowInfo {
  host: string;
  /** O que esta variante pode fazer (ver Capabilities); o admin é `caps.supportAdmin`. */
  caps: Capabilities;
  /** No admin: nome da pessoa dona da máquina. */
  person: string | null;
  /** No admin: apelido que a pessoa usa para a máquina ("colima"); null se o código não trouxe. */
  machine: string | null;
  /** Versão deste app (package.json). */
  version: string;
  /** Identidade do build (versão + quando o renderer foi gerado): muda a cada rebuild; o cache do renderer é por build. */
  build: string;
  /** Modelos conhecidos dessa máquina (da última sondagem); vazio se desconhecido. */
  models: string[];
  /** Modo de depuração ligado neste processo (padrão da variante, gravado ou `--depuracao`). */
  depuracao: boolean;
  /** Commit e branch de onde este build saiu (Resources/build.json). */
  compilacao: Compilacao;
}

/** Eventos da janela de alívio (aliviar <host>). */
export type ReliefEvent =
  | { kind: "init"; host: string; semaforoNaBarra: boolean; botoesNaBarra: boolean }
  | { kind: "step"; step: "connect" | "clean" | "tailscale" | "open"; state: "doing" | "done" | "fail"; text: string }
  | { kind: "stats"; which: "before" | "after"; load: string; memMb: number | null }
  | { kind: "countdown"; seconds: number }
  /** Alívio falhou: contagem até abrir o app do Grok Bot no card Reset (Fechar cancela). */
  | { kind: "reset-countdown"; seconds: number }
  | { kind: "reset-opened"; ok: boolean }
  | { kind: "log"; text: string }
  | { kind: "done"; ok: boolean; text: string };

/**
 * Internet deste Mac (faixa OFFLINE): `online` null = ainda não sondado; `since` = desde quando está fora
 * (ms); `checkedAt` = última sondagem (ms).
 */
export interface NetState { online: boolean | null; checking: boolean; since: number | null; checkedAt: number | null }

