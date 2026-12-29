/** Contrato IPC · A superfície exposta às telas (window.meuBot) e os eventos do main. Só tipos (nada é emitido); reexportado por src/shared/ipc.ts. */
import type { ArquivosDoTurno, Desfeito, Mexeu } from "../desfazer";
import type { FalaLateral } from "../lateral";
import type { McpDoTurno, McpsAgora } from "../mcps";
import type { BatimentoDepuracao, EstadoDepuracao, EventoDepuracao } from "./depuracao";
import type { AccountStatus, AudioSetup, ClaudeAuthInfo, ClaudeLoginEvent, ContaEstado, ContaEvento, ContaId, ContasClaudeView, EntregaDeConta, RetiradaDoRodizio, ConferenciaDoRodizio, LinkPublicoInfo, LinkPublicoStatus, CotaInfo, LinkPublicoLista, LinkPublicoPublicado, FreedomLevel, LimiaresClaude, ObjectiveChoice, ObjectiveInfo, OllamaEvento, OllamaStatus, SkillImportada, SkillInstalada, SkillPreviaResultado, StatusLineSegments } from "./agente";
import type { AlertPrefs, BackendModel, ClienteMcp, ControleRemotoView, DonoInfo, NetState, SettingsUpdate, SettingsView, WindowInfo, ZoomAction, ZoomState } from "./app";
import type { ReleasePublicada, UpdateState } from "./atualizacao";
import type { ContaView, RecadoApp } from "./conta";
import type { TelaEndereco, TelaInstalacao, TelaStatus } from "./computador";
import type { InspectorAbrir } from "./inspector";
import type { GrupoMcp } from "../controle-externo";
import type { AnexoEscolhido, AdicionalEstado, AnexosEstado, EsforcoEstado, MaisContasEstado, StatuslineEstado, AcessoWebEstado, AcessoWebPreferencias, ControleExternoEstado, ClaudeSessionRef, ContextEvent, ConversationRef, DoneEvent, ErrorEvent, ExportFormat, MemoryView, PerguntaDoAgente, PerguntaResultado, PerguntasEstado, RespostaDaPergunta, StoredConversationView, SuporteNaConversa, TabMenuAction, TabMenuState, ToolEvent } from "./conversa";
import type { PreviaClaudeCode, SessaoClaudeCode } from "./importar-claude";
import type { CrmDiag, CrmInfo, CrmLocal, CrmPipelineExtras } from "./crm";
import type { AgendaEvento, BackupCopiasView, BackupDadosProgresso, BackupDadosView, BackupRestauroPedido, BackupRestauroProgresso, BackupRestauroResultado, GmailAgenteState, GmailApagado, GmailDetalhe, GmailLista, GoogleContaStatus, PlanilhaLeitura } from "./google";
import type { PonteEstado } from "./ponte";
import type { AbrirEmEstado } from "../abrir-em";
import type { SuporteRemotoEstado } from "../suporte-remoto";
import type { LicensePatch, LicenseView, PlanoDaContaResultado } from "./licenca";
import type { ModuloAssinarResultado, ModuloConferirResultado, ModuloOferta, ModuloPaginaAberta, ModuloPreviaResultado, ModuloPlanilhaResultado, ModuloResultado, ModuloTeste, ModulosLista } from "./modulos";
import type { BackendStatusEvent, InstallBackendResult, TailscaleSshResult } from "./maquina";
import type { BrowserAgentState, BrowserExtensionInfo, BrowserOpenInfo, NavFavorito, NavWhatsappInfo, NavWorkspaces } from "./navegador";
import type { RecursoEvento, RecursoInfo } from "./recurso";
import type { TemaEstado, TemaPedido } from "./tema";
import type { MotorNovoUsuario, AcessosVisao, AdminAction, AdminHealth, AtribuirMaquinaResultado, AuditoriaVisao, UsuariosVisao, MedidorVisao, ElasticaModo, PrepararId, PrepararVisao, BackupIndiceView, BackupRestauracao, BotChat, BotMenuAction, BotMessage, SuporteMensagem, ProdutoMvp, SupportInfo, SupportProgress, SupportShare, CgEstado, LpEstado, LpAviso } from "./suporte";
import type { TypingChoice, WaMarkPatch, WhatsappAlvo, WhatsappArchive, WhatsappChat, WhatsappEvent, WhatsappGroupAgent, WhatsappGroupArchive, WhatsappGroupMenuAction, WhatsappGroupPatch, WhatsappGroups, WhatsappMenuAction, WhatsappAgente, WhatsappReplyChoice, WhatsappStatus, WhatsappSugestaoPedido, WhatsappSugestoes, WhatsappThreadMessage, UazapiAcao, UazapiEntrada, UazapiInfo } from "./whatsapp";

export interface MainEvents {
  /** Modo de depuração: tique de 1 s do main (para a faixa saber se ele está preso) e a última marca. */
  "depuracao:batimento": BatimentoDepuracao;
  /** Modo de depuração ligado/desligado (ou o estado inicial pedido). */
  "depuracao:estado": EstadoDepuracao;
  /** Uma ação de fora que o main viu (só com o modo ligado). */
  "depuracao:evento": EventoDepuracao;
  "chat:assistant-start": ConversationRef;
  "chat:delta": ConversationRef & { text: string };
  "chat:done": DoneEvent;
  /** Um pedaço da resposta de uma pergunta ao lado; a resposta inteira volta no invoke. */
  "lateral:delta": ConversationRef & { text: string };
  /** A resposta mudou arquivos: `indice` é o da mensagem (null: ela parou antes da primeira palavra). */
  "chat:arquivos": ConversationRef & { indice: number | null; mexeu: Mexeu };
  "chat:error": ErrorEvent;
  "backend:status": BackendStatusEvent;
  /** Configurações mudaram em outra janela. */
  "settings:changed": SettingsView;
  /** Clique numa notificação: ativar esta conversa. */
  "ui:focus-conversation": ConversationRef;
  /** Chegou uma mensagem do Suporte Claude numa conversa desta máquina (`conversa` = como ela fica, para quem ainda não a tem). */
  "suporte:mensagem": { conversationId: string; mensagem: SuporteNaConversa; conversa: StoredConversationView };
  /** Acesso pela web: o celular mandou `texto` (null = só criou a conversa); `conversa` = como ela estava antes. */
  "chat:da-web": { conversationId: string; texto: string | null; conversa: StoredConversationView };
  /** O turno pedido pelo celular acabou, bem ou mal: a conversa está livre. */
  "chat:da-web-fim": ConversationRef;
  /** O celular apagou a conversa: ela sai da lista e das abas. */
  "chat:da-web-apagou": ConversationRef;
  /** A chave de ligar, a conexão ou os navegadores do Acesso pela web mudaram. */
  "acesso-web:mudou": AcessoWebEstado;
  "chat:context": ContextEvent;
  "memory:changed": MemoryView;
  /** Texto vindo da janela de entrada rápida; responder com quickAck. */
  "ui:quick-submit": { correlationId: string; text: string };
  /** Menu meu-bot › Configurações… (Cmd+,): abre, ou fecha se já está aberto. */
  "ui:toggle-settings": Record<string, never>;
  /** Deep link `<esquema>://app/v1/settings?id=…`: abrir as Configurações nesta seção (null = só abrir). */
  "ui:settings": { grupo: string | null };
  /** Resultado da busca na página: `atual` de `total` (0 e 0 = nada encontrado). */
  "find:result": { atual: number; total: number };
  /** Menu Editar › Localizar (Cmd+F) e Ajuda › Atalhos (Cmd+/): a janela abre a barra ou a folha. */
  "ui:abrir": { oQue: "busca" | "atalhos" };
  /** Aviso do backend no meio de um turno (ex.: caiu para outro provedor). */
  "chat:notice": { conversationId: string; text: string };
  /** O modelo da conversa mudou sem a pessoa pedir: a máquina não tem mais o que ela usava e o turno caiu no de recuo. */
  "chat:model": { conversationId: string; model: BackendModel };
  /** O agente usou uma ferramenta (modo agente): o que rodou/leu e o resultado resumido. */
  "chat:tool": { conversationId: string; tool: ToolEvent };
  /** Os MCPs com que o Claude respondeu e o estado de cada um (linha de uso). Outra conta que continua a resposta manda a lista dela: vale a última. */
  "chat:mcps": { conversationId: string; mcps: McpDoTurno[] };
  /** O agente perguntou com opções para clicar (módulo Sugestões): o cartão da vez desta conversa; null = nenhum espera mais. */
  "chat:pergunta": { conversationId: string; pergunta: PerguntaDoAgente | null };
  /** Conta e limites do Claude na máquina, depois de cada turno. */
  "chat:account": { host: string; status: AccountStatus | null };
  /** Pareamento do WhatsApp do Hermes em andamento. */
  "whatsapp:event": WhatsappEvent;
  /** Linha de progresso do instalador da status line (tutorial). */
  "statusline:progress": { line: string };
  "backend:install-progress": { line: string };
  /** Linha de progresso do instalador da guarda do WhatsApp (tutorial). */
  "guarda:progress": { line: string };
  /** Linha de progresso do instalador do Navegador do agente (tutorial 9). */
  "navegador:progress": { line: string };
  "gmail:progress": { line: string };
  /** Gmail: estado do "o agente pode usar" (socket + túnel reverso). */
  "gmail:agent": GmailAgenteState;
  /** Ponte local (ficha `ponteLocal`): o estado da linha "Este computador" mudou. */
  "ponte:estado": PonteEstado;
  /** "Permitir suporte" (suporte remoto): ligou, desligou, venceu ou falhou. */
  "suporte-remoto:estado": SuporteRemotoEstado;
  /** Instalação do CRM pelo WhatsApp (tutorial 16): uma linha de progresso. */
  "crm:progress": { line: string };
  /** Módulos de produto (meu-bot-diego): uma linha do instalador do módulo `id`. */
  "modulos:progress": { id: string; line: string };
  /** A página de um módulo pediu uma ação ao app (lista fechada: modulos-pagina-core.ts › lerAcao). */
  "modulos:acao": { id: string; rotulo: string } & ({ acao: "chat"; texto: string } | { acao: "planilha"; link: string; aba: string; tipo: string } | { acao: "audio"; titulo: string; texto: string; ref: string; nome: string; dados: Uint8Array | null } | { acao: "aviso"; titulo: string; texto: string } | { acao: "aba"; caminho: string; titulo: string });
  /** meu-bot-admin, backup e mudança de máquina: bytes recebidos ou uma linha da restauração. */
  "admin:backup-progress": { bytes?: number; line?: string };
  /** Uma linha do job de criar/preparar usuário (onboarding), para o log ao vivo da aba Usuários. */
  "admin:usuarios-progresso": { line: string };
  /** Login do Claude Code em andamento. */
  "claude-login:event": ClaudeLoginEvent;
  /** Uma linha do preparo ou da remoção do modo grátis (Ollama, tutorial 16). */
  "ollama:event": OllamaEvento;
  "contas:evento": ContaEvento;
  /** Conta meu-bot deste Mac mudou (entrou, saiu, erro no retorno do login, cópia relida). */
  "conta:changed": ContaView;
  /** Os recados do meu-bot pendentes desta conta mudaram (chegou um, ou a pessoa dispensou). */
  "recados:mudou": RecadoApp[];
  /** A licença desta máquina mudou por baixo (a da conta foi renovada ou tirada): a janela relê. */
  "license:changed": Record<string, never>;
  /** O tema personalizado mudou (o tema, o uso dele, o adicional ou o módulo numa máquina): cada janela relê o estado dela (`temaEstado`). */
  "tema:changed": Record<string, never>;
  /** Terminal: bytes crus do shell (o xterm decodifica) e o fim da sessão. */
  "term:data": { id: string; data: Uint8Array };
  "term:exit": { id: string; code: number; detail: string | null };
  /** Uma versão nova do app foi baixada e preparada: "Reiniciar e atualizar" troca na hora. */
  /** Cada fase da verificação de atualização (verificando, mais recente, baixando, pronta, erro). */
  "update:state": UpdateState;
  /** Seletor pediu: abrir o modal de login do Claude Code nesta janela. */
  "ui:claude-login": Record<string, never>;
  "ui:modo-gratis": Record<string, never>;
  /** Internet deste Mac mudou ou foi sondada (faixa OFFLINE em todas as janelas). */
  "net:state": NetState;
  /** Navegador: a lista de extensões da sessão mudou (instalou pela Web Store, removeu). */
  "browser:extensions": BrowserExtensionInfo[];
  /** Navegador: uma página pediu janela nova (target=_blank): abrir como aba interna. */
  "browser:open-url": { url: string };
  /** Navegador: um site pede câmera, microfone ou localização (balão como o do Brave); `fechar` = o pedido expirou; `aviso` = só um recado (macOS bloqueou). */
  "browser:permissao": { id: string; origem: string; tipos: ("camera" | "microfone" | "localizacao")[]; texto: string; fechar?: boolean; aviso?: boolean };
  /** A extensão do CRM (Gmail) pediu para abrir a aba da conversa do WhatsApp deste número (só dígitos, com DDI). */
  "whatsapp:abrir": { number: string };
  /** Navegador: atalho Cmd+<tecla> apertado com o foco dentro de um webview (o app trata). */
  "browser:key": { key: string; shift: boolean };
  /** Navegador: o agente (pelas ações) pede uma aba nova, ativar ou fechar uma aba (id do webContents). */
  "browser:ask": { kind: "new-tab"; url: string; fundo?: boolean } | { kind: "open" } | { kind: "activate" | "close"; wcId: number };
  /** Terminal: o controle local (term-api.ts) pede uma aba nova de terminal nesta janela. */
  "term:ask": { kind: "new" };
  /** Controle remoto (MCP), ferramenta `pagina_abrir`: põe esta página na frente da janela. */
  "ui:abrir-pagina": { pagina: "tutoriais" | "acervo" | "inspector" | "modulos" | "extensao" | "conta-google" | "gmail" | "computador" | "navegador" };
  /** Controle remoto (MCP) ligou/desligou, trocou de porta ou de token: a seção das Configurações repinta em todas as janelas. */
  "controle-remoto:changed": ControleRemotoView;
  /** Controle local (term-api.ts): mais uma coluna com a página à direita; juntar tira uma (id/pagina) ou todas. */
  "ui:split": { alvo: "terminal"; id: string } | { alvo: "navegador" | "tutoriais" | "acervo" | "vazia" } | { alvo: "juntar"; id?: string; pagina?: "navegador" | "tutoriais" | "acervo" };
  /** Quem está usando cada aba do Navegador (wcId → conversa): selo e ID na faixa de abas. */
  "browser:donos": { donos: Record<number, DonoInfo> };
  /** Terminal: quem o está usando pelo controle local (term-api.ts) e o que fez por último; null = ninguém (só a pessoa). */
  "term:dono": { id: string; dono: (DonoInfo & { acao: "abriu" | "leu" | "digitou" | "dividiu"; em: number }) | null };
  /** Navegador: estado do "agente pode usar" (socket + túnel reverso). */
  "browser:agent": BrowserAgentState;
  /** Navegador: a barra de favoritos da máquina mudou (pela pessoa ou pelo agente). */
  "browser:favorites": NavFavorito[];
  "browser:workspaces": NavWorkspaces;
  /** Navegador: a mídia que uma aba carregou mudou (apareceu, sumiu ao navegar, ou o download dela andou). */
  /** A lista dos recursos mudou (alguém ligou ou desligou um): a janela monta ou desmonta a página dele. */
  "recursos:mudou": RecursoInfo[];
  /** O `publicar` de um recurso, para as janelas da máquina. */
  "recurso:evento": RecursoEvento;
  /** Zoom da janela mudou (atalho, menu Visualizar, paleta, Configurações ou outra janela); vale para todas. */
  "window:zoom-changed": ZoomState;
  /** Conta Google deste Mac conectou/desconectou: a página Conta Google relê o estado. */
  "google-conta:changed": GoogleContaStatus;
  /** Cópia no Drive em curso: uma etapa de um conjunto (só para as janelas da máquina que está copiando). */
  "backup-dados:progress": BackupDadosProgresso;
  /** Restauração de uma cópia em curso: uma etapa de um conjunto (só para as janelas da máquina que recebe). */
  "backup-dados:restauro": BackupRestauroProgresso;
}

export type MainEventChannel = keyof MainEvents;

/** API exposta ao renderer via contextBridge como window.meuBot. */
/** Janela principal, os dois apps: leituras da máquina e o que é só deste Mac. */
export interface MeuBotSharedApi {
  getMemory(): Promise<MemoryView>;
  setMemory(update: { notas?: string; perfil?: string }): Promise<MemoryView>;
  getSettings(): Promise<SettingsView>;
  /** Máquina desta janela; null se a janela não está registrada (não deveria acontecer). */
  getWindowInfo(): Promise<WindowInfo | null>;
  /** Modo de depuração: estado atual (com os últimos eventos) e ligar/desligar (null = padrão da variante). */
  depuracaoEstado(): Promise<EstadoDepuracao>;
  depuracaoLigar(on: boolean | null): Promise<EstadoDepuracao>;
  /** Depuração: uma ação da pessoa na interface desta janela (clique num controle, atalho, passo do tour). */
  depuracaoTela(rota: string, resumo: string): Promise<void>;
  /** Abre o seletor de máquinas (nova janela em outra máquina). */
  openPicker(): Promise<void>;
  /** WhatsApp do Hermes na máquina desta janela. */
  /** `force` pula a validade do cache do main (botão Atualizar); sem ele, dentro de 45 s a resposta é a da última consulta. */
  whatsappStatus(force?: boolean): Promise<WhatsappStatus>;
  /** Terminal na máquina desta janela (pty-broker por ssh; neste Mac, local). Os dois apps; no admin fica no registro da pessoa. */
  termOpen(cols: number, rows: number): Promise<{ id: string }>;
  termInput(id: string, data: string | Uint8Array): void;
  termResize(id: string, cols: number, rows: number): void;
  termClose(id: string): Promise<void>;
  termReplay(id: string): Promise<Uint8Array>;
  /** Atualização automática: estado (versão atual, disponível, pronta) e trocar + reiniciar. */
  updateState(): Promise<UpdateState>;
  /** "Verificar agora": consulta o GitHub fora do ciclo; devolve o estado ao fim. */
  checkUpdate(): Promise<UpdateState>;
  /** "Atualizar agora": verifica, baixa e reinicia na mais nova; devolve o estado quando não há o que instalar. */
  updateNow(): Promise<UpdateState>;
  /** Versões publicadas do canal (só super admin; o main confere no servidor). */
  updateReleases(forcar?: boolean): Promise<ReleasePublicada[]>;
  /** Instala a versão escolhida, mais velha inclusive, e a deixa fixada (só super admin). */
  updateInstalarVersao(versao: string): Promise<UpdateState>;
  /** "Voltar a atualizar sozinho": solta a versão fixada e verifica. */
  updateSoltarFixada(): Promise<UpdateState>;
  /** "Reiniciar e atualizar": só troca se a versão pronta ainda é a que o botão mostrou (`expectedVersion`). */
  /** `forcar` = o clique em "Parar e atualizar": sem ele, uma resposta em andamento não é interrompida. */
  applyUpdate(expectedVersion: string, forcar?: boolean): Promise<void>;
  /** O app está numa pasta sem escrita: copia o bundle para /Applications e reabre de lá. */
  moveAppToApplications(): Promise<void>;
  /** Busca na página (Cmd+F) no conteúdo desta janela; o resultado chega por `find:result`. */
  findInPage(texto: string, opcoes: { adiante: boolean; proximo: boolean }): Promise<void>;
  /** Fecha a busca e tira o realce. */
  stopFindInPage(): Promise<void>;
  /** Internet deste Mac: sonda (com `force`, mesmo com resultado fresco) e devolve o estado. */
  netCheck(force?: boolean): Promise<NetState>;
  /** A máquina desta janela é este próprio Mac (colima)? O túnel para ela não precisa de internet. */
  hostLocalAddr(): Promise<boolean>;
  /** Conversas do WhatsApp (OpenClaw) desta máquina, mais recente primeiro. Só leitura. */
  whatsappChats(): Promise<WhatsappChat[]>;
  /** Histórico de um contato (número só com dígitos). Só leitura. */
  whatsappThread(number: string): Promise<WhatsappThreadMessage[]>;
  /** Menu "…" de uma conversa do WhatsApp na lista. */
  showWhatsappMenu(number: string, state: { archived: boolean; paused: boolean; deleted: boolean; pausaRotulo: string | null; dono: boolean }): Promise<WhatsappMenuAction | null>;
  /** Grupos do WhatsApp desta máquina: agente ligado ou não, quem o aciona, membros (cache da skill). Só leitura. */
  whatsappGroups(): Promise<WhatsappGroups>;
  /** Conversa de um grupo (jid "…@g.us"), com o autor de cada mensagem. Só leitura. */
  whatsappGroupThread(jid: string): Promise<WhatsappThreadMessage[]>;
  /** Liga/desliga o agente num grupo e/ou muda quem o aciona; relê e confere. Os dois apps (registrado na auditoria). */
  setWhatsappGroup(jid: string, patch: WhatsappGroupPatch): Promise<WhatsappGroups>;
  /** Relê a lista de grupos pelo WhatsApp (para o gateway ~30 s). */
  refreshWhatsappGroups(): Promise<WhatsappGroups>;
  /** Menu "…" de um grupo. */
  showWhatsappGroupMenu(jid: string, state: { agente: WhatsappGroupAgent; deleted: boolean }): Promise<WhatsappGroupMenuAction | null>;
  /** Pausa (true) ou retoma (false) as respostas do agente a este contato; `horas` (2|24) só com a capacidade `pausaPrazo`. Os dois apps (no admin, registrado). */
  pauseWhatsapp(number: string, paused: boolean, horas?: 2 | 24): Promise<void>;
  /** Modo "sugere e você aprova": o estado e as respostas que a guarda segurou nesta máquina. */
  whatsappSugestoes(): Promise<WhatsappSugestoes>;
  /** O que limpar o histórico deste contato vai zerar: só sessões dele, ou também a principal (de todos). Os dois apps. */
  /** `definitivo`: nesta máquina limpar apaga de vez as mensagens guardadas; a tela confirma antes e manda `confirmado` no `clearWhatsapp`. */
  whatsappClearPlan(number: string): Promise<{ own: number; shared: number; definitivo: boolean }>;
  /** meu-bot-crm: guarda a conversa no CRM (transcrição + resumo) antes de limpar/excluir. */
  archiveWhatsappToCrm(number: string): Promise<WhatsappArchive>;
  /** Limpa na máquina o histórico do agente com este contato; `includeShared` confirma zerar a principal. */
  clearWhatsapp(number: string, includeShared: boolean, confirmado?: boolean): Promise<void>;
  /** O que "Limpar histórico" de um grupo vai zerar (0 = o agente nunca falou nele). */
  whatsappGroupClearPlan(jid: string): Promise<{ sessoes: number }>;
  /** Guarda a conversa do grupo na caixa fixa dele no CRM antes de limpar (a máquina abre a caixa na primeira vez). */
  archiveWhatsappGroupToCrm(jid: string): Promise<WhatsappGroupArchive>;
  /** Limpa na máquina o histórico do agente neste grupo. */
  clearWhatsappGroup(jid: string): Promise<void>;
  /** Arquiva/desarquiva/exclui conversas na máquina (whatsapp-lista.json): os dois apps veem igual. No admin, registrado. */
  markWhatsapp(marks: WaMarkPatch[]): Promise<void>;
  /** Excluir/restaurar um grupo na lista (marca na máquina, como na conversa; o openclaw.json não muda). */
  markWhatsappGroup(jid: string, deleted: boolean): Promise<void>;
  /** Apelido do grupo na lista (marca na máquina, os dois apps veem); "" apaga. */
  renameWhatsappGroup(jid: string, alias: string): Promise<void>;
  /** Descobre o nome (pushname) de contatos sem nome lendo o histórico deles de uma vez (até 20) e guarda na máquina. Devolve só os achados. */
  learnWhatsappNames(numbers: string[]): Promise<Record<string, string>>;
  /** Salva a conversa toda num arquivo; null = cancelado. */
  exportWhatsapp(number: string, format: ExportFormat): Promise<{ path: string } | null>;
  /** Conta do Claude Code na máquina desta janela (null se não deu para consultar). */
  claudeAuth(): Promise<ClaudeAuthInfo | null>;
  /** Contas de CLI desta máquina (Cloudflare, GitHub); null = máquina fora do alcance. */
  contasStatus(): Promise<ContaEstado[] | null>;
  /** Conta meu-bot deste Mac (login no navegador do sistema, volta por deep link). `forcar` relê a conta na API. */
  contaGet(forcar?: boolean): Promise<ContaView>;
  /** Abre a página de login no navegador; a sessão chega pelo deep link e vem em `conta:changed`. */
  contaEntrar(): Promise<ContaView>;
  contaCancelar(): Promise<ContaView>;
  contaSair(): Promise<ContaView>;
  /** Abre o console da conta no navegador já entrado (código de uso único emitido com a sessão do app). */
  contaAbrirConsole(caminho: string): Promise<void>;
  /** Recados do meu-bot pendentes desta conta (o cartão no topo); vazio no admin. */
  recadosLista(): Promise<RecadoApp[]>;
  /** Fecha o cartão: some em toda janela e não volta. */
  recadosDispensar(id: string): Promise<RecadoApp[]>;
  /** O botão do cartão: abre o link (https) no navegador. */
  recadosAbrir(id: string): Promise<void>;
  /** Link público desta pessoa na máquina (tutorial 12): `info` null = desligado, máquina fora ou este Mac; `possivel` false = conta root (sem link por desenho). */
  linkPublico(): Promise<LinkPublicoStatus>;
  setSettings(update: SettingsUpdate): Promise<SettingsView>;
  /** Controle externo (MCP): estado, ligar/desligar (ligar gera o token na primeira vez; desligar o mantém), liberar execução de comandos/código, trocar a porta (1024–65535) e gerar outro token. Tudo vale na hora. */
  controleRemotoStatus(): Promise<ControleRemotoView>;
  controleRemotoLigar(ligado: boolean): Promise<ControleRemotoView>;
  controleRemotoExecucao(ligado: boolean): Promise<ControleRemotoView>;
  controleRemotoPorta(porta: number): Promise<ControleRemotoView>;
  controleRemotoRegenerar(): Promise<ControleRemotoView>;
  /** Registra (ou atualiza) este app no cliente: Claude Code pelo `claude mcp add-json --scope user`; Cursor abre o pedido de instalação nele. */
  controleRemotoInstalar(cliente: ClienteMcp): Promise<ControleRemotoView>;
  /** Tira este app do Claude Code (`claude mcp remove --scope user`). */
  controleRemotoRemover(cliente: ClienteMcp): Promise<ControleRemotoView>;
  /** Os grupos de ferramentas que o cliente da pessoa vê (null = todos). */
  controleRemotoGrupos(grupos: GrupoMcp[] | null): Promise<ControleRemotoView>;
  /** O adicional Controle externo (MCP): liberado (super admin, Pro ou o adicional na conta), ou a oferta. */
  controleExternoEstado(): Promise<ControleExternoEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado do adicional. */
  controleExternoConferir(): Promise<ControleExternoEstado>;
  /** "Assinar" da seção e do cartão em Módulos: o checkout do adicional no navegador. */
  controleExternoAssinar(): Promise<ModuloAssinarResultado>;
  /** Conta Google geral deste Mac (login + Gmail + Agenda + Sheets): estado, conectar/desconectar e as APIs. */
  /** `forcar`: repete a busca do client na release agora, mesmo tendo tentado há pouco. */
  googleContaStatus(forcar?: boolean): Promise<GoogleContaStatus>;
  /** Usa nesta máquina a conta que estava conectada no Mac antes de a conta ser por máquina. */
  googleContaAdotarDoMac(): Promise<GoogleContaStatus>;
  googleContaConectar(): Promise<GoogleContaStatus>;
  googleContaDesconectar(): Promise<GoogleContaStatus>;
  /** Estado da cópia dos dados desta máquina no Drive. */
  backupDadosStatus(): Promise<BackupDadosView>;
  /** Faz a cópia agora, sem esperar o ciclo diário. */
  backupDadosAgora(): Promise<BackupDadosView>;
  /** Liga ou desliga a cópia diária (vale para todas as máquinas deste Mac). */
  backupDadosLigar(ligado: boolean): Promise<BackupDadosView>;
  /** Abre no Finder a pasta com as cópias locais desta máquina. */
  backupDadosAbrirPasta(): Promise<{ pasta: string }>;
  /** Define a senha do pacote cifrado (credenciais). Mínimo de 8 caracteres. */
  backupDadosSenha(senha: string): Promise<BackupDadosView>;
  /** Apaga a senha: o pacote cifrado deixa de ser enviado (o que já está no Drive continua lá). */
  backupDadosLimparSenha(): Promise<BackupDadosView>;
  /** As cópias que dá para restaurar nesta máquina: de todas as máquinas, no Drive desta conta e na pasta do Mac. */
  backupDadosCopias(): Promise<BackupCopiasView>;
  /** Restaura os conjuntos escolhidos de uma cópia nesta máquina (por cima do que há; o sobrescrito fica numa pasta de segurança). Andamento em `backup-dados:restauro`. */
  backupDadosRestaurar(pedido: BackupRestauroPedido): Promise<BackupRestauroResultado>;
  /** Página Gmail (Pro): uma página da caixa de entrada, ou de uma busca na sintaxe do Gmail; `pagina` é o token de `proxima`. */
  gmailListar(opts?: { busca?: string; max?: number; pagina?: string | undefined }): Promise<GmailLista>;
  gmailLer(id: string): Promise<GmailDetalhe>;
  /** Move para a lixeira (reversível); sem gmail.modify na autorização, falha com GMAIL_SEM_PERMISSAO. */
  gmailApagar(id: string): Promise<GmailApagado>;
  gmailRestaurar(id: string): Promise<GmailApagado>;
  agendaProximos(dias?: number): Promise<AgendaEvento[]>;
  agendaCriar(evento: { titulo: string; inicio: string; fim: string; descricao?: string }): Promise<AgendaEvento>;
  planilhaLer(id: string, intervalo: string): Promise<PlanilhaLeitura>;
  planilhaEscrever(id: string, intervalo: string, valores: string[][]): Promise<{ celulasAtualizadas: number }>;
  /** Zoom da janela (interface inteira, todas as janelas): Cmd+= / Cmd+- / Cmd+0 fora do Navegador, menu Visualizar, paleta. */
  zoomWindow(action: ZoomAction): Promise<ZoomState>;
  /** Fator de zoom desta janela agora (síncrono, do webFrame): para a barra de título compensar os semáforos já na primeira pintura. */
  zoomFactorNow(): number;
  /** Windows: a altura, em pixels da tela, da faixa do topo desta janela; os botões da janela (por cima dela) acompanham. */
  alturaDaBarra(px: number): void;
  /** Abre um link http(s) no navegador do sistema. */
  openExternal(url: string): Promise<void>;
  /** Endereço no disco de um arquivo ou pasta solto na janela (File do evento de drop); "" se não veio do disco. Só neste computador. */
  caminhoDoArquivo(arquivo: object): string;
  on<K extends MainEventChannel>(channel: K, callback: (payload: MainEvents[K]) => void): () => void;
}

/** Variante: cliente. Só o meu-bot normal: conversar com o agente, parear e mexer no WhatsApp, logins, instalar, suporte do lado da pessoa. */
export interface MeuBotClientApi {
  /** `anexos`: caminhos deste computador (add-on meu-bot-anexos); com eles o texto pode ir vazio. */
  send(conversationId: string, text: string, anexos?: readonly string[]): Promise<void>;
  /** O adicional de anexos: liberado e ligado (cartão em Módulos, clipe e arrastar), ou a oferta. */
  anexosEstado(): Promise<AnexosEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado do clipe. */
  anexosConferir(): Promise<AnexosEstado>;
  /** O seletor de arquivos do sistema; lista vazia = cancelou. */
  /** "Assinar" do cartão em Módulos: o checkout do adicional de anexos no navegador. */
  anexosAssinar(): Promise<ModuloAssinarResultado>;
  anexosEscolher(): Promise<AnexoEscolhido[]>;
  /**
   * Um adicional com repositório (src/shared/adicionais.ts; hoje, a Fila de mensagens), pelo add-on: o direito, se o
   * módulo dele estava ligado na máquina desta janela e, sem o direito, a oferta. O add-on que não é um adicional da
   * tabela é recusado.
   */
  adicionalEstado(addon: string): Promise<AdicionalEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado do adicional. */
  adicionalConferir(addon: string): Promise<AdicionalEstado>;
  /** "Assinar" do cartão em Módulos: o checkout do adicional no navegador. */
  adicionalAssinar(addon: string): Promise<ModuloAssinarResultado>;
  /** O adicional Status line: liberada (super admin, Pro ou o adicional na conta), ou a oferta. */
  /** Acesso pela web (add-on meu-bot-acesso-web): o estado, a compra, a chave de ligar e "Remover acesso" de um navegador. */
  acessoWebEstado(): Promise<AcessoWebEstado>;
  acessoWebConferir(): Promise<AcessoWebEstado>;
  acessoWebAssinar(): Promise<ModuloAssinarResultado>;
  acessoWebMudar(ligar: boolean): Promise<AcessoWebEstado>;
  /** A ordem escrita na conversa: pede a confirmação do sistema e liga. Cancelou = volta como estava. */
  acessoWebPermitir(): Promise<AcessoWebEstado>;
  /** "Manter este computador acordado" e "Ao encerrar o app". */
  acessoWebPreferir(p: AcessoWebPreferencias): Promise<AcessoWebEstado>;
  acessoWebRemover(chave: string): Promise<AcessoWebEstado>;
  statuslineEstado(): Promise<StatuslineEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado da status line. */
  statuslineConferir(): Promise<StatuslineEstado>;
  /** "Assinar" do cartão em Módulos e do tutorial: o checkout do adicional Status line no navegador. */
  statuslineAssinar(): Promise<ModuloAssinarResultado>;
  /** O adicional Mais contas do Claude nesta máquina: liberado, ou a oferta. */
  maisContasEstado(): Promise<MaisContasEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado. */
  maisContasConferir(): Promise<MaisContasEstado>;
  /** "Assinar" do cartão em Módulos: o checkout do adicional no navegador. */
  maisContasAssinar(): Promise<ModuloAssinarResultado>;
  /** O adicional Esforço do Claude nesta máquina: liberado (o medidor aparece na conversa), ou a oferta. */
  esforcoEstado(): Promise<EsforcoEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado. */
  esforcoConferir(): Promise<EsforcoEstado>;
  /** "Assinar" do cartão em Módulos: o checkout do adicional no navegador. */
  esforcoAssinar(): Promise<ModuloAssinarResultado>;
  /** O tema personalizado nesta janela: o adicional Tema pelo chat, o módulo na máquina dela e o tema guardado. `fresco`: relê a licença da máquina agora. */
  temaEstado(fresco?: boolean): Promise<TemaEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado. */
  temaConferir(): Promise<TemaEstado>;
  /** "Assinar" do cartão em Módulos: o checkout do adicional no navegador. */
  temaAssinar(): Promise<ModuloAssinarResultado>;
  /** Muda campos do tema e passa a usá-lo, em todas as janelas. Só com o adicional e o módulo ligado na máquina da janela. */
  temaDefinir(pedido: TemaPedido): Promise<TemaEstado>;
  /** Usar o tema guardado (true; pede o adicional e o módulo) ou voltar ao tema do app (false; vale sempre). */
  temaUsar(usar: boolean): Promise<TemaEstado>;
  /** Volta ao que era antes da última mudança do tema. */
  temaDesfazer(): Promise<TemaEstado>;
  /** O adicional Sugestões nesta máquina: liberado (o agente pode perguntar com opções onde o módulo está ligado), ou a oferta. */
  perguntasEstado(): Promise<PerguntasEstado>;
  /** Relê a conta (depois da compra no Marketplace) e devolve o estado. */
  perguntasConferir(): Promise<PerguntasEstado>;
  /** "Assinar" do cartão em Módulos: o checkout do adicional no navegador. */
  perguntasAssinar(): Promise<ModuloAssinarResultado>;
  /** Responde ao cartão de perguntas do agente: uma resposta por pergunta, na ordem; null = a pessoa fechou sem responder. */
  perguntaResponder(conversationId: string, id: string, respostas: readonly RespostaDaPergunta[] | null): Promise<PerguntaResultado>;
  /** O cartão que espera a pessoa nesta conversa (a janela reabriu no meio do turno); null = nenhum. */
  perguntaPendente(conversationId: string): Promise<PerguntaDoAgente | null>;
  /** Interrompe a resposta em andamento desta conversa. */
  cancel(conversationId: string): Promise<void>;
  /** Desmarca a retomada sozinha desta conversa (a resposta parou no limite de uso; src/shared/retomada.ts). */
  cancelarRetomada(conversationId: string): Promise<void>;
  newConversation(): Promise<ConversationRef>;
  closeConversation(conversationId: string): Promise<void>;
  /** Conversas salvas, em ordem de criação, para reabrir as abas. */
  listConversations(): Promise<StoredConversationView[]>;
  /** "" remove o nome e volta ao título automático. */
  renameConversation(conversationId: string, title: string): Promise<void>;
  /** Nova ordem das abas, da esquerda para a direita. */
  reorderConversations(conversationIds: string[]): Promise<void>;
  setConversationModel(conversationId: string, model: BackendModel): Promise<void>;
  /** Marca como aberta em aba e devolve a conversa completa. */
  openConversation(conversationId: string): Promise<StoredConversationView | null>;
  deleteConversation(conversationId: string): Promise<void>;
  /** Tira daqui as conversas que o admin excluiu na máquina (conversas-apagadas.json); devolve os ids que saíram. */
  syncApagadas(): Promise<string[]>;
  archiveConversation(conversationId: string, archived: boolean): Promise<void>;
  /** Fixa a conversa no topo da lista (grupo "Fixadas"), ou solta. */
  pinConversation(conversationId: string, pinned: boolean): Promise<void>;
  /** Marca a conversa como não lida, ou como lida; fica gravado. */
  markConversationUnread(conversationId: string, unread: boolean): Promise<void>;
  /** O link `<esquema>://app/v1/conversa?id=…` desta conversa; null = a conversa não é desta janela. */
  conversationLink(conversationId: string): Promise<string | null>;
  duplicateConversation(conversationId: string): Promise<StoredConversationView | null>;
  /** Nova conversa com o histórico até a mensagem de índice `index` (inclusive). */
  branchConversation(conversationId: string, index: number): Promise<StoredConversationView | null>;
  /** Importar do Claude Code (só o super admin): as sessões do terminal deste computador, da mais nova à mais antiga. */
  claudeSessoes(): Promise<SessaoClaudeCode[]>;
  /** Lê a sessão e diz o que vai; null = cancelada por outra escolha. */
  claudePrevia(id: string): Promise<PreviaClaudeCode | null>;
  /** Cria a conversa da prévia mostrada (`previa`), sem mandar nada à máquina. */
  claudeImportar(previa: string): Promise<StoredConversationView>;
  claudeCancelar(): Promise<void>;
  /** Manda a sessão do terminal para a Lixeira deste computador; recusa a que está aberta no Claude Code. */
  claudeApagar(id: string): Promise<void>;
  /** Pergunta ao lado, sem entrar na conversa: `falas` é o que já se falou no painel. Devolve a resposta (ou o que veio antes de parar). */
  lateralPerguntar(conversationId: string, falas: readonly FalaLateral[], pergunta: string): Promise<string>;
  lateralParar(conversationId: string): Promise<void>;
  /** As falas do painel viram uma conversa nova, com a de origem por trás. */
  lateralContinuar(conversationId: string, falas: readonly FalaLateral[]): Promise<StoredConversationView | null>;
  /** Os arquivos que uma resposta mudou, a diferença de um deles, e desfazer (ou refazer) a resposta inteira. */
  verArquivos(conversationId: string, turno: string): Promise<ArquivosDoTurno>;
  diferencaDoArquivo(conversationId: string, turno: string, caminho: string): Promise<{ texto: string; cortado: boolean }>;
  desfazerArquivos(conversationId: string, turno: string, refazer: boolean): Promise<Desfeito>;
  /** Abre o diálogo de salvar; null se cancelado. */
  exportConversation(conversationId: string, format: ExportFormat): Promise<{ path: string } | null>;
  /** Sessão do Claude Code desta conversa (o .jsonl na máquina), para "Copiar ID"; null = ainda não há. */
  conversationReference(conversationId: string): Promise<{ claude: ClaudeSessionRef | null }>;
  /** Menu de contexto nativo da aba; null se fechado sem escolher. `ponto` (px da página): onde abrir; sem ele, onde o ponteiro está. */
  showTabMenu(conversationId: string, state: TabMenuState, ponto?: { x: number; y: number }): Promise<TabMenuAction | null>;
  notify(conversationId: string, title: string, body: string): Promise<void>;
  /** Notificação de teste do sistema ("as notificações estão funcionando"); o macOS pede a permissão junto, na primeira. */
  notifyTest(): Promise<void>;
  /** Avisos de segurança desta máquina (backend); null = backend sem a rota ou fora do ar. */
  alertPrefs(): Promise<AlertPrefs | null>;
  setAlertPrefs(prefs: AlertPrefs): Promise<void>;
  quickAck(correlationId: string, ok: boolean, message?: string): void;
  /** Mostra/esconde a janela de entrada rápida (mesmo efeito do atalho global). */
  toggleQuickEntry(): Promise<void>;
  /** Os MCPs do agente desta conversa agora, com as ferramentas e o motivo de quem não ligou (a máquina pergunta à CLI, sem gastar limite). */
  mcpsAgora(conversationId: string): Promise<McpsAgora>;
  /** Conta e limites do Claude na máquina desta janela (null se o backend não tem o endpoint). */
  getAccountStatus(): Promise<AccountStatus | null>;
  /** Licença e devices desta conta (plano, status, membro desde, máquinas); null se o backend é antigo/fora do ar. */
  getLicense(): Promise<LicenseView | null>;
  /** Tailscale: ssh check → accept na política do tailnet (precisa da credencial salva no seletor). */
  disableTailscaleCheck(): Promise<TailscaleSshResult>;
  /** Tailscale: volta a política para o backup mais novo. */
  restoreTailscalePolicy(): Promise<TailscaleSshResult>;
  /** Pareia por QR (eventos em whatsapp:event). `reset` apaga a sessão atual antes. Resolve ao terminar. */
  whatsappPair(reset: boolean): Promise<void>;
  /** Desconecta o número da máquina (sem gerar QR novo). */
  whatsappLogout(): Promise<void>;
  /** Suporte (lado da pessoa): estado, ligar/desligar, código para copiar. */
  supportInfo(): Promise<SupportInfo>;
  setSupport(on: boolean, name: string): Promise<SupportInfo>;
  supportCode(): Promise<string>;
  /** Status line do Claude na máquina desta janela: instalada? e instalar (progresso em statusline:progress). */
  statusLineInstalled(): Promise<boolean>;
  /** "Refazer do zero": desfaz a status line na máquina (script, settings.json, preferências). */
  uninstallStatusLine(): Promise<InstallBackendResult>;
  /** "Refazer do zero" do suporte: desliga e esquece o nome. */
  resetSupport(): Promise<SupportInfo>;
  /** Segmentos da status line nesta máquina (null = sem preferência gravada = todos). */
  statusLineSegments(): Promise<StatusLineSegments | null>;
  setStatusLineSegments(prefs: StatusLineSegments): Promise<StatusLineSegments>;
  installStatusLine(): Promise<InstallBackendResult>;
  /** Hermes: instala (ou atualiza) o plugin de pausa por contato com prazo (meu-bot-pausa) na máquina desta janela. */
  installPausaPlugin(): Promise<InstallBackendResult>;
  /** O backend do meu-bot está instalado na máquina desta janela? (este Mac: sempre; `null` = a máquina não respondeu) */
  backendPresente(): Promise<boolean | null>;
  /** Instala o backend do meu-bot na máquina desta janela (o mesmo do seletor); progresso em backend:install-progress. */
  installBackend(): Promise<InstallBackendResult>;
  /** Guarda do WhatsApp (plugin meu-bot-guarda no OpenClaw da máquina): instalada? (null = sem OpenClaw), instalar, desfazer. */
  /**
   * Aba "Navegador" (Pro), como no Rambox: as abas internas são `<webview>` do renderer na partição que
   * `browserOpen` devolve (exige plano Pro na máquina: erro "PRO_REQUIRED"); o main cuida da sessão e das extensões.
   */
  browserOpen(): Promise<BrowserOpenInfo>;
  browserExtensions(): Promise<BrowserExtensionInfo[]>;
  /** Liga/desliga "agente pode usar" (socket de ações + túnel reverso); estado em browser:agent. */
  browserAgent(on: boolean): Promise<BrowserAgentState>;
  /**
   * O agente do WhatsApp também usa o Navegador (sem `on`: só lê). `liberados` = números (só dígitos) que podem.
   * `numeros` troca a lista onde ela é do app (`editavel`: gateway Hermes); no OpenClaw quem pode vem do gateway.
   */
  browserAgentWhatsapp(on?: boolean, numeros?: string[]): Promise<NavWhatsappInfo>;
  /** meu-bot-crm: pipelines do CRM da máquina e o padrão do WhatsApp. */
  crmLocal(): Promise<CrmLocal>;
  /** meu-bot-crm: cria um pipeline (o único vira o padrão do WhatsApp). `extras`: campos e autonomia do modelo escolhido. */
  crmCriarPipeline(name: string, stages: string[], extras?: CrmPipelineExtras): Promise<CrmLocal>;
  /** meu-bot-crm: escolhe o pipeline onde as conversas do WhatsApp são anotadas. */
  crmDefinirPadrao(key: string): Promise<CrmLocal>;
  /** Qual aba interna está ativa (id do webContents): as ações do agente sem `aba` caem nela. */
  browserActive(wcId: number): void;
  /** A conversa que a pessoa acompanha nesta janela (null = nenhuma): só o agente dela abre aba do Navegador na frente. */
  browserConversa(id: string | null): void;
  browserRemoveExtension(extId: string): Promise<BrowserExtensionInfo[]>;
  /** Free pediu o Pro: fica no registro do suporte da máquina. */
  browserRequestPro(): Promise<void>;
  /** A pessoa avisou que já pagou (aviso de plano): fica no registro do suporte da máquina para o admin liberar. */
  planoAvisarPagamento(): Promise<void>;
  /** Leva a licença da conta meu-bot (Pro e add-ons pagos) à máquina desta janela: a API assina, o app grava lá e relê. */
  planoUsarDaConta(): Promise<PlanoDaContaResultado>;
  /** Tira da máquina desta janela a licença da conta (apaga o arquivo de lá e abre a vaga na conta). */
  planoTirarDaConta(): Promise<PlanoDaContaResultado>;
  /** Aviso de device no chat: reemite a licença da conta nesta máquina e apresenta este Mac de novo. `status` é o que o backend deu ("active" = entrou); null = máquina sem resposta. */
  planoConferirDevice(): Promise<{ status: "active" | "pending" | null }>;
  /** Espaço da conta na máquina (Configurações › Espaço): a cota relida agora pelo backend dela; null = sem cota, fora do ar ou este Mac. */
  cotaStatus(): Promise<CotaInfo | null>;
  /** O que ela pode apagar para liberar espaço (só caches de mídia, workspaces e sessões antigas do WhatsApp), como ela. */
  cotaMaiores(): Promise<{ home: string | null; itens: { kb: number; pasta: boolean; caminho: string }[] }>;
  /** Apaga um item dessa lista (conferido de novo na máquina) e devolve a lista nova. */
  cotaApagarItem(caminho: string): Promise<{ home: string | null; itens: { kb: number; pasta: boolean; caminho: string }[] }>;
  /** "Pedir mais espaço ao admin": fica no registro do suporte da máquina, com o % em que ela estava. */
  cotaPedirMais(pct: number): Promise<void>;
  /** Computador (Pro): o que a máquina diz da tela do bot. */
  computadorStatus(): Promise<TelaStatus>;
  /** Liga a tela (até 3 tentativas) e devolve o status depois. */
  computadorAcordar(): Promise<TelaStatus>;
  /** Instala a tela na máquina (pacotes + serviço de usuário). */
  computadorInstalar(): Promise<TelaInstalacao>;
  /** Endereço local do noVNC (abre o forward); lança se a tela não está ligada. */
  computadorUrl(): Promise<TelaEndereco>;
  /** Inspector (com o módulo ligado): sobe o MCP Inspector ligado ao controle externo deste app e devolve o endereço, ou o que falta. */
  inspectorAbrir(): Promise<InspectorAbrir>;
  /**
   * Página própria de um app derivado: chama o canal `nome` que o código do derivado registrou no processo principal
   * (src/main/extensao). É o único caminho da página até lá; sem extensão no app, ou com nome desconhecido, recusa.
   */
  extInvocar(nome: string, payload: unknown): Promise<unknown>;
  /** Recursos que este app leva (docs/guia/recursos.md), com o interruptor de cada um; as mudanças chegam por `recursos:mudou`. */
  recursosLista(): Promise<RecursoInfo[]>;
  /** Liga ou desliga um recurso; vale na hora, em todas as janelas. Devolve a lista nova. */
  recursoLigar(id: string, ligado: boolean): Promise<RecursoInfo[]>;
  /** Chama um canal que o código de um recurso registrou (o `invocar` da página dele). */
  recursoInvocar(recurso: string, nome: string, payload: unknown): Promise<unknown>;
  /** Resposta ao balão de câmera/microfone de um site do Navegador. */
  browserPermissao(id: string, decisao: "sempre" | "agora" | "nunca"): Promise<void>;
  /** Esquece as permissões de câmera/microfone dadas aos sites (uma origem ou todas) nesta máquina. */
  browserPermissoesEsquecer(origem?: string): Promise<void>;
  /** Barra de favoritos do Navegador (por máquina): adicionar (url repetida só atualiza o título) e remover por id. */
  browserFavoriteAdd(f: { titulo: string; url: string }): Promise<NavFavorito[]>;
  browserFavoriteRemove(id: string): Promise<NavFavorito[]>;
  /** Grava os espaços de trabalho desta máquina (o main valida e devolve o que ficou). */
  browserWorkspacesSet(w: NavWorkspaces): Promise<NavWorkspaces>;
  guardaInstalled(): Promise<boolean | null>;
  /** Navegador do agente na máquina (MCP + regra): instalado? e instalar (progresso em navegador:progress). */
  navegadorInstalled(): Promise<boolean | null>;
  installNavegador(): Promise<InstallBackendResult>;
  /** Gmail para o agente (Pro): liga/desliga (socket + túnel reverso) ou só consulta, sem `on` (religa se a chave estiver lembrada); estado em gmail:agent. */
  gmailAgente(on?: boolean): Promise<GmailAgenteState>;
  /** Ponte local: o estado agora (e religa, se a pessoa a deixou ligada); as mudanças chegam em ponte:estado. */
  ponteEstado(): Promise<PonteEstado>;
  /** Abre a escolha de pasta do sistema; recusa as pastas perigosas com o motivo em `recusa`. Trocar a pasta desliga a ponte. */
  ponteEscolherPasta(): Promise<{ estado: PonteEstado; recusa: string | null }>;
  /** Testa o isolamento, sobe o serviço e o túnel. O resultado chega em ponte:estado. */
  ponteLigar(): Promise<PonteEstado>;
  /** Derruba o serviço e o túnel na hora e encerra o que estiver rodando. */
  ponteDesligar(): Promise<PonteEstado>;
  /**
   * Troca o nível de acesso: "pasta" (o Claude só alcança a pasta) ou "completo" (roda qualquer comando neste
   * computador; pede confirmação numa janela do sistema). Com a ponte ligada, ela cai e sobe de novo no nível novo.
   */
  ponteDefinirAcesso(nivel: "pasta" | "completo"): Promise<PonteEstado>;
  /** Abre os Ajustes do Sistema em Privacidade e Segurança › Arquivos e Pastas. */
  ponteAbrirAjustes(): Promise<void>;
  /** "Abrir em": a pasta do Este computador e os apps daqui que a abrem; null = sem pasta escolhida ou app sem a ponte. */
  abrirEmListar(): Promise<AbrirEmEstado | null>;
  /** Abre a pasta do Este computador no app `id` (o caminho é o que o main guarda; a janela não o manda). */
  abrirEmAbrir(id: string): Promise<void>;
  /** "Permitir suporte": o estado agora; as mudanças chegam em suporte-remoto:estado. */
  suporteRemotoEstado(): Promise<SuporteRemotoEstado>;
  /** Pede a confirmação numa janela do sistema e liga o suporte (sem prazo: até desligar ou fechar o app), pela máquina desta janela. */
  suporteRemotoLigar(): Promise<SuporteRemotoEstado>;
  /** Desliga na hora: o acesso do suporte cai e a conta apaga o registro. */
  suporteRemotoDesligar(): Promise<SuporteRemotoEstado>;
  /** O lado da máquina do Gmail (MCP + regra) está instalado? e instalar (progresso em gmail:progress). */
  gmailInstalado(): Promise<boolean | null>;
  instalarGmail(): Promise<InstallBackendResult>;
  installGuarda(): Promise<InstallBackendResult>;
  uninstallGuarda(): Promise<InstallBackendResult>;
  /** Tutorial 18 · CRM pelo WhatsApp (Pro): estado, instalar o plugin na máquina, gravar chave/pipeline/regras, testar a chave, refazer. */
  crmInfo(): Promise<CrmInfo>;
  /**
   * Módulos de produto: o fixo do app (`caps.modulos`) e os add-ons com módulos na licença da máquina, uma lista por
   * produto, com o estado de cada módulo nesta máquina.
   * Atualizar: baixa (clone) ou atualiza (pull) o repositório de cada produto neste Mac e relê; nunca lança por rede ou acesso.
   */
  modulosAtualizarFonte(): Promise<ModulosLista[]>;
  /** Testa a conexão do módulo na máquina (o testar.sh dele) e guarda o resultado no Mac. */
  modulosTestar(id: string): Promise<ModuloTeste>;
  /** Abre a página própria do módulo: forward até o serviço dele na máquina, com o token; o <webview> usa a partição devolvida. */
  modulosAbrirPagina(id: string): Promise<ModuloPaginaAberta>;
  /** Planilha pedida pela página do módulo, já confirmada pela pessoa: lê com a Conta Google e entrega ao módulo. */
  modulosPlanilha(id: string, p: { link: string; aba: string; tipo: string; simular: boolean }): Promise<ModuloPlanilhaResultado>;
  modulosListar(): Promise<ModulosLista[]>;
  /**
   * Importar um módulo pelo link do repositório dele (de qualquer dono: o fork de alguém vale igual). Prévia: este
   * computador baixa e mostra o que vem, o commit e se atualiza, substitui ou é recusado; não instala. Importar: instala
   * o commit da última prévia desta janela (`substituir`: a pessoa confirmou trocar o módulo de mesmo id). Remover: só
   * os importados; os dados ficam. O progresso vai em modulos:progress (id "importar" ao importar).
   */
  modulosPrevia(link: string): Promise<ModuloPreviaResultado>;
  modulosImportar(commit: string, substituir: boolean): Promise<ModuloResultado>;
  modulosRemover(id: string): Promise<ModuloResultado>;
  modulosLigar(id: string): Promise<ModuloResultado>;
  modulosDesligar(id: string): Promise<ModuloResultado>;
  /** Grava credenciais (valor vazio apaga); nunca devolve valores, só o estado. */
  modulosCredenciais(id: string, patch: Record<string, string>): Promise<ModulosLista[]>;
  /** Grava opções; com o módulo ligado, reinstala para valerem. */
  modulosOpcoes(id: string, patch: Record<string, string | number | boolean>): Promise<ModuloResultado>;
  /**
   * Comprar o add-on de um produto de módulos ainda não liberado (página Módulos). Oferta: em Este Mac, o add-on à
   * venda no ambiente, com o preço do catálogo. Assinar: abre o checkout da AbacatePay no navegador (só Este Mac).
   * Conferir: relê a conta na API e diz se o produto já libera aqui.
   */
  modulosOferta(produto: string): Promise<ModuloOferta>;
  modulosAssinar(produto: string): Promise<ModuloAssinarResultado>;
  modulosConferirCompra(produto: string): Promise<ModuloConferirResultado>;
  installCrm(): Promise<InstallBackendResult>;
  setCrm(patch: { apiKey?: string; pipelineKey?: string | null; pipelineName?: string; silencioMin?: number; criarSemPerguntar?: boolean }): Promise<CrmInfo>;
  crmTest(): Promise<CrmDiag>;
  resetCrm(): Promise<CrmInfo>;
  /** Salva só o nome (passo 1 do tutorial), sem ligar nada. */
  setSupportName(name: string): Promise<SupportInfo>;
  /** Skills importadas pelo link nesta máquina (Acervo › Minhas skills). */
  skillsImportadas(): Promise<SkillImportada[]>;
  /** A máquina baixa o repositório do link e devolve a prévia (nome, descrição, arquivos, commit); não instala. */
  skillPrevia(link: string): Promise<SkillPreviaResultado>;
  /** Instala o commit da última prévia pedida nesta janela. */
  skillInstalar(commit: string): Promise<SkillInstalada>;
  skillRemover(nome: string): Promise<SkillImportada[]>;
  /** Tutorial 7: estado na máquina (objetivo, nível, skill salva, skills do workspace). */
  objectiveInfo(): Promise<ObjectiveInfo>;
  /** Tutorial 7, passos 1 e 2: grava o objetivo e/ou o nível em objetivo.json na máquina. */
  setObjective(patch: { objective?: ObjectiveChoice; level?: FreedomLevel }): Promise<ObjectiveInfo>;
  /** Tutorial 7, passo 3: escreve a skill no workspace do OpenClaw e aplica a trava do nível. */
  saveObjectiveSkill(): Promise<ObjectiveInfo & { detail: string }>;
  /** "Refazer do zero" do tutorial 7: apaga a skill e o objetivo; o dono volta à liberdade total. */
  resetObjective(): Promise<ObjectiveInfo>;
  /** "Tentar de novo": entrega o aviso na caixa do admin agora. */
  supportDeliver(): Promise<SupportInfo>;
  /** Progresso nos tutoriais desta pessoa (vai para a máquina só com o suporte ligado). */
  reportProgress(p: SupportProgress): Promise<void>;
  /** O que o app do admin pode ver desta máquina (vale na hora). */
  setSupportShare(share: SupportShare): Promise<SupportInfo>;
  /** Instala/ajusta o áudio do agente do WhatsApp nesta máquina (transcrição ou voz). */
  whatsappAudio(setup: AudioSetup): Promise<InstallBackendResult>;
  whatsappCancel(): Promise<void>;
  /** OpenClaw: "self" = só você fala com o agente; "open" = responde todo mundo; "list" = você + `numbers` (só dígitos, com DDI). Vale sem reiniciar o gateway. */
  whatsappSetDmPolicy(policy: WhatsappReplyChoice, numbers?: readonly string[]): Promise<WhatsappStatus>;
  /** "instant" = mostra "digitando…" assim que o agente começa a responder; "never" = nunca. OpenClaw aplica sem reiniciar; Hermes reinicia o gateway (capacidade `digitandoReinicia`). Devolve o estado novo. */
  whatsappTyping(mode: TypingChoice): Promise<WhatsappStatus>;
  /**
   * Tutorial 21: a UAZAPI de uma máquina cujo Hermes a usa. `info` lê; `salvar` grava servidor e token (reinicia o
   * gateway); `conectar`/`desconectar` o número; `webhook` regrava a entrega. Devolve sempre o estado relido; o token
   * da instância nunca volta.
   */
  whatsappUazapi(acao: UazapiAcao, entrada?: UazapiEntrada): Promise<UazapiInfo>;
  /** Quem manda no agente (null = volta ao número pareado). Reaplica "quem responde" e, no Hermes, o home channel (reinicia o gateway). */
  whatsappSetDono(numero: string | null): Promise<WhatsappStatus>;
  /** Liga/desliga o modo, aprova (com `texto`, a versão editada) ou descarta uma sugestão; devolve a fila depois. */
  whatsappSugestao(pedido: WhatsappSugestaoPedido): Promise<WhatsappSugestoes>;
  /** Grava qual agente atende o WhatsApp desta máquina; trocar desconecta o número do agente anterior. */
  whatsappEscolherAgente(agente: WhatsappAgente): Promise<WhatsappStatus>;
  /** Conversa nova do meu-bot com a conversa do WhatsApp como contexto. */
  whatsappBranch(number: string): Promise<StoredConversationView>;
  /** Login do Claude Code na máquina desta janela (eventos em claude-login:event). Resolve ao terminar. */
  claudeLogin(): Promise<void>;
  /** Código colado pela pessoa; false se não há login em andamento. */
  claudeLoginCode(code: string): Promise<boolean>;
  claudeLoginCancel(): Promise<void>;
  /** `claude auth logout` na máquina; devolve o estado depois. */
  claudeLogout(): Promise<ClaudeAuthInfo | null>;
  /** Contas do Claude na máquina desta janela; null = backend antigo (sem a rota) ou fora do ar. */
  contasClaude(): Promise<ContasClaudeView | null>;
  /** Cria uma conta isolada (pasta própria, histórico compartilhado) e já inicia o login nela (eventos em claude-login:event). */
  contasClaudeCriar(rotulo: string): Promise<ContasClaudeView | null>;
  /** Login numa conta existente (eventos em claude-login:event). Resolve ao terminar; a conta é conferida no fim. */
  contasClaudeEntrar(id: string): Promise<void>;
  contasClaudeAtualizar(id: string, patch: { rotulo?: string; ativa?: boolean }): Promise<ContasClaudeView | null>;
  contasClaudeRemover(id: string): Promise<ContasClaudeView | null>;
  /** "Usar agora": tira a conta de `esgotada` antes da hora. */
  contasClaudeUsarAgora(id: string): Promise<ContasClaudeView | null>;
  /** Relê login, e-mail e uso da conta pela API. */
  contasClaudeConferir(id: string): Promise<ContasClaudeView | null>;
  contasClaudeLimiares(limiares: Partial<LimiaresClaude>): Promise<ContasClaudeView | null>;
  /**
   * Claude Code Compartilhado: põe no rodízio de todos a conta isolada `id`, já logada. Aceita, ela sai da lista desta
   * máquina e só o administrador a tira do rodízio. `descartar`: a conta foi criada só para isto; se a recusa for
   * definitiva (sem plano pago, já está no rodízio, teto de contas), o login feito é apagado.
   */
  contasClaudeCompartilhar(id: string, descartar: boolean): Promise<EntregaDeConta>;
  /**
   * Super admin: tira do rodízio do Claude Code Global a conta de número `n` ("Conta 3"), do app dele, sem passar pelo
   * meu-bot-admin. O main confirma o papel na conta e a máquina confere de novo (o que a conta-api disse a ela); para
   * os demais, as duas recusam. A conta sai inteira: se era de um participante, ele entra de novo com ela para voltar.
   */
  contasClaudeTirarDoRodizio(n: number): Promise<RetiradaDoRodizio>;
  /**
   * Super admin: relê agora o uso (sessão e semana) de todas as contas, o "Conferir tudo" do topo da lista. As do
   * rodízio do Claude Code Global só mudam sozinhas quando uma resposta passa por elas; aqui a máquina pergunta o uso
   * de cada uma à Anthropic (não gasta limite). O main confirma o papel na conta e a máquina confere de novo.
   */
  contasClaudeConferirTudo(): Promise<ConferenciaDoRodizio>;
  /** Modo grátis no Mac (tutorial 16): o Ollama do meu-bot; null = a máquina desta janela não é este Mac. */
  ollamaStatus(): Promise<OllamaStatus | null>;
  /** Baixa o programa (versão fixa, sha256), sobe o serve, baixa o modelo e aponta o backend; progresso em ollama:event. */
  ollamaPrepare(): Promise<InstallBackendResult>;
  /** "ligar"/"parar" o `ollama serve` (linha da lateral). */
  ollamaLigar(ligado: boolean): Promise<OllamaStatus>;
  /** Para o serve, tira o ollama-local do providers.json e apaga a pasta (programa e modelos). */
  ollamaRemover(): Promise<InstallBackendResult>;
  /**
   * Login por SSH; o link vem em contas:evento (abrir no Navegador). `navegador` false = Cloudflare por código;
   * `trocar` = entrar com outra conta (a página não cai na conta que o Navegador já tem).
   */
  contasEntrar(id: ContaId, navegador: boolean, trocar: boolean): Promise<void>;
  /** Tutorial 12: troca o nome do link público dela (`<nome>.<domínio>`); devolve o estado novo. */
  linkPublicoNome(nome: string): Promise<LinkPublicoInfo>;
  /** Tutorial 12: o que está no ar no link dela (`publicar --lista`, como ela); null = desligado, máquina fora ou este Mac. */
  linkPublicoLista(): Promise<LinkPublicoLista | null>;
  /** Tutorial 12: tira um item do ar (`publicar --remover`, como ela); devolve a lista nova. */
  linkPublicoRemover(nome: string): Promise<LinkPublicoLista>;
  /** Tutorial 12: escolhe um arquivo neste Mac (diálogo do main) e publica no link dela (um .md vira página; até 100 MB); `nome` = o nome no link, opcional. null = cancelou. */
  linkPublicoPublicar(nome?: string): Promise<LinkPublicoPublicado | null>;
  contasCancelar(): Promise<void>;
  contasSair(id: ContaId): Promise<ContaEstado[] | null>;
  /** Instala o GitHub CLI (gh) na máquina da janela, sem sudo; devolve o estado novo das contas. */
  contasInstalarGh(): Promise<ContaEstado[] | null>;
}
export interface MeuBotAdminApi {
  /** meu-bot-admin: nomes dos MVPs registrados (botões "＋ produto" da licença); criar e editar ficam no seletor. */
  adminProdutos(): Promise<ProdutoMvp[]>;
  /** meu-bot-admin: saúde, registros e ações na máquina da pessoa desta janela. */
  adminHealth(): Promise<AdminHealth>;
  /** meu-bot-admin: a aba Auditoria aparece (só o super admin). */
  adminAuditoriaVisivel(): Promise<boolean>;
  /** Registro de auditoria da máquina desta janela (central conferida com a cópia da máquina). */
  adminAuditoria(o?: { arquivadas?: boolean }): Promise<AuditoriaVisao>;
  /** Limpa a tela da auditoria desta máquina: os registros de até agora ficam guardados (central e máquina) e fora da tela; a limpeza vira um registro. */
  adminAuditoriaLimpar(): Promise<AuditoriaVisao>;
  /** Salva a prova (JSON com os hashes + CSV legível); null = cancelou. */
  adminAuditoriaExportar(): Promise<{ path: string } | null>;
  /** Aba Usuários: só numa máquina em que o admin entra como root. */
  adminUsuariosVisivel(): Promise<boolean>;
  adminUsuarios(): Promise<UsuariosVisao>;
  /** Histórico de recursos e gargalo da máquina (medidor de root); null para quem não é o super admin. */
  adminMedidor(): Promise<MedidorVisao | null>;
  /** Memória elástica (só o super admin; os outros recebem erro): marca ou desmarca uma box, com a faixa em MB, e troca o modo da máquina. */
  adminElasticaMarcar(nome: string, ligada: boolean, baseMb?: number, maxMb?: number): Promise<MedidorVisao>;
  adminElasticaModo(modo: ElasticaModo): Promise<MedidorVisao>;
  /** `motor`: o agente do WhatsApp da conta nova (Hermes, o padrão, ou OpenClaw); o pareamento no meu-bot dela completa. */
  adminUsuarioCriar(nome: string, pct?: number, motor?: MotorNovoUsuario): Promise<UsuariosVisao>;
  /** Limite de disco em % do disco principal (0 = sem limite). */
  adminUsuarioLimite(nome: string, pct: number): Promise<UsuariosVisao>;
  adminUsuarioApagar(nome: string): Promise<UsuariosVisao>;
  /** Tetos de RAM (MB) e CPU (% de um núcleo) do usuário; 0 = sem teto. */
  adminUsuarioRecursos(nome: string, ramMb: number, cpuPct: number): Promise<UsuariosVisao>;
  /** Liga 8 GB de swap na máquina (só quando não tem nenhuma). */
  adminSwapLigar(): Promise<UsuariosVisao>;
  /** Governança de RAM/CPU: reserva para o sistema (teto no user.slice) e isolamento das boxes que ainda não têm; nada reinicia. */
  adminGovernanca(): Promise<UsuariosVisao>;
  /** Reinstala o backend do meu-bot nas boxes atrás da versão deste app, uma por vez (pula quem está com chat em andamento; a box sem alias neste Mac entra nos seletores antes). */
  adminBackendsAtualizar(): Promise<UsuariosVisao>;
  /** Preparar máquina (root): o checklist (ok / falta / humano). */
  adminPrepararEstado(): Promise<PrepararVisao>;
  /** Aplica os ids pedidos (sem lista = tudo que falta, sem os opcionais) na ordem de dependência; devolve o estado relido com `falhas`. */
  adminPrepararAplicar(ids?: PrepararId[]): Promise<PrepararVisao>;
  /** Instala o Hermes para todos os usuários da máquina (/opt/hermes); só root. */
  adminHermesGlobal(): Promise<UsuariosVisao>;
  /** Instala o OpenClaw para todos os usuários da máquina (/opt/openclaw); só root. O mesmo passo do "Preparar máquina". */
  adminOpenclawGlobal(): Promise<UsuariosVisao>;
  /** Onde vive o WhatsApp de um usuário da máquina (conta/agente num gateway de outro usuário); null volta ao padrão. */
  adminWhatsappAlvo(nome: string, alvo: WhatsappAlvo | null): Promise<{ nome: string; alvo: WhatsappAlvo | null }>;
  /** Apelido (nome de exibição) do usuário; vazio tira. */
  adminUsuarioApelido(nome: string, apelido: string): Promise<UsuariosVisao>;
  /** Liga o linger do usuário: o agente dele segue rodando sem ele conectado e volta ao reiniciar. */
  adminUsuarioManterLigado(nome: string): Promise<UsuariosVisao>;
  /** Refaz o onboarding da conta (Claude Code, backend, Hermes e transcrição); o que já está feito passa direto. */
  adminUsuarioPreparar(nome: string): Promise<UsuariosVisao>;
  /** Claude Code Global: estado (intermediário, conta do root, rodízio, usuários). */
  adminClaudeGlobal(): Promise<CgEstado>;
  /** Instala ou atualiza o intermediário do root (idempotente). */
  adminClaudeGlobalInstalar(): Promise<CgEstado>;
  /** Abre o login do Claude Code do root no Terminal deste Mac. */
  adminClaudeGlobalEntrar(): Promise<void>;
  /** Conta nova no rodízio do root (abre o login dela no Terminal). */
  adminClaudeGlobalContaNova(): Promise<CgEstado>;
  adminClaudeGlobalContaRemover(id: string): Promise<CgEstado>;
  adminClaudeGlobalContaUsar(id: string): Promise<CgEstado>;
  /** Ordem (ids das contas isoladas), ligar/desligar ou conferir uma conta do rodízio do root. */
  adminClaudeGlobalContaEditar(p: { id: string; ativa: boolean } | { id: string; conferir: true }): Promise<CgEstado>;
  /** Liga ou desliga o global para um usuário da máquina. */
  adminClaudeGlobalUsuario(nome: string, ligado: boolean): Promise<CgEstado>;
  /** Limiares do rodízio do root: troca ao passar de sessão %/semana %, e qual conta vai primeiro. */
  adminClaudeGlobalLimiares(t: { sessao?: number; semanal?: number }): Promise<CgEstado>;
  /** Os interruptores do Claude Code Compartilhado na máquina: aceitar contas de usuários no rodízio e exigir a de cada participante. */
  adminClaudeGlobalInterruptores(t: { contribuicao?: boolean; exigirConta?: boolean }): Promise<CgEstado>;
  /** Marca (ou desmarca) um usuário desta máquina para tirar contas do rodízio pelo app (a box feita à mão do dono). */
  adminClaudeGlobalTiraContas(nome: string, ligado: boolean): Promise<CgEstado>;
  /** Link Público Global: estado (instalação, login do root na Cloudflare, túnel, usuários). */
  adminLinkPublico(): Promise<LpEstado>;
  /** Instala nginx e cloudflared com o domínio dos links (idempotente). */
  adminLinkPublicoInstalar(dominio: string): Promise<LpEstado>;
  /** Abre o login do root na Cloudflare (no navegador deste Mac); a página confirma sozinha. */
  adminLinkPublicoEntrar(): Promise<{ url: string }>;
  /** Cria o túnel, aponta `*.<domínio>` e sobe o serviço. */
  adminLinkPublicoTunel(): Promise<LpEstado>;
  /** Liga ou desliga o link de um usuário da máquina; `avisos` = o que o ligar pulou (conta sem Hermes ou sem agent-workspace). */
  adminLinkPublicoUsuario(nome: string, ligado: boolean): Promise<{ estado: LpEstado; avisos: LpAviso[] }>;
  /** Escolhe um arquivo neste Mac e publica no link do usuário, como ele (um .md vira página; até 100 MB). `url` null = cancelou. */
  adminLinkPublicoPublicar(nome: string): Promise<{ estado: LpEstado; url: string | null }>;
  /** Tira um item do ar no link do usuário (`publicar --remover`, como ele). */
  adminLinkPublicoRemover(nome: string, item: string): Promise<LpEstado>;
  /** Põe o usuário no ~/.ssh/config deste Mac como máquina; ele aparece no seletor do meu-bot. */
  /** Põe o usuário nos dois seletores (meu-bot e admin), sem preparar a conta; `aviso` = o do admin falhou. */
  adminUsuarioNosSeletores(nome: string): Promise<{ alias: string; novo: boolean; aviso: string | null }>;
  /** Os usuários comuns com a chave deste Mac que faltam em algum seletor entram (ao abrir a aba). */
  adminUsuariosSincronizar(): Promise<{ entraram: string[]; chavePosta: string[]; falhas: { nome: string; motivo: string }[] }>;
  /** Quem entra em cada conta da máquina (root incluído): as chaves SSH e de quem são. */
  adminAcessos(): Promise<AcessosVisao>;
  /** Só o super admin: autoriza um admin conhecido numa box (arquivo do root) e revoga (`conta` "*" = de tudo, root incluído). */
  adminAcessoAutorizar(conta: string, nome: string): Promise<AcessosVisao>;
  adminAcessoRevogar(conta: string, nome: string): Promise<AcessosVisao>;
  /** Só o super admin: tira de uma conta uma chave que não é deste Mac nem do cliente, pela impressão digital. */
  adminAcessoRemoverChave(conta: string, impressao: string): Promise<AcessosVisao>;
  /** Só o super admin: dá nome de admin a uma chave que já está numa conta. */
  adminAcessoReconhecer(conta: string, impressao: string, nome: string): Promise<AcessosVisao>;
  /** Só o super admin: o código `MBS1.…` da box, para o admin autorizado colar em "Adicionar pessoa". */
  adminAcessoCodigo(conta: string): Promise<{ codigo: string }>;
  /** O que ocupa espaço na pasta do usuário, e apagar um item escolhido (para baixar o limite). */
  adminUsuarioMaiores(nome: string): Promise<{ home: string | null; itens: { kb: number; pasta: boolean; caminho: string }[] }>;
  adminUsuarioApagarItem(nome: string, caminho: string): Promise<{ home: string | null; itens: { kb: number; pasta: boolean; caminho: string }[] }>;
  /** Backup completo e mudança de máquina (a desta janela). Restaurar e trocar o WhatsApp: só o super admin. */
  adminBackupListar(todos?: boolean): Promise<{ backups: BackupIndiceView[]; podeRestaurar: boolean; podeCriar: boolean }>;
  adminBackupCriar(): Promise<BackupIndiceView>;
  adminBackupConferir(arquivo: string, substituir: boolean): Promise<BackupRestauracao>;
  adminBackupRestaurar(arquivo: string, substituir: boolean): Promise<{ log: string[] }>;
  adminBackupWhatsapp(arquivo: string, antigaDesligada: boolean): Promise<{ log: string[] }>;
  adminLogs(): Promise<string>;
  adminAction(action: AdminAction): Promise<{ ok: boolean; detail: string }>;
  /** Conversas dela com o meu-bot (transcrições do Claude Code na máquina), só leitura. */
  adminBotChats(): Promise<BotChat[]>;
  adminBotThread(sessionId: string): Promise<BotMessage[]>;
  /** Apaga na máquina dela a transcrição de uma conversa com o meu-bot (travou, ficou lixo); fica no registro. */
  adminBotDelete(sessionId: string): Promise<void>;
  /** Mensagens do Suporte Claude numa conversa do espelho, com o estado de entrega. */
  adminSuporteMensagens(sessionId: string): Promise<SuporteMensagem[]>;
  /** Manda uma mensagem do Suporte Claude para o chat da pessoa, na conversa do espelho; fica no registro. */
  adminSuporteEnviar(sessionId: string, texto: string): Promise<{ mensagem: SuporteMensagem; ligada: boolean }>;
  /** Menu "…" de uma conversa dela com o meu-bot no espelho. */
  showBotMenu(sessionId: string): Promise<BotMenuAction | null>;
  /** meu-bot-admin: muda a licença da pessoa (plano, status, validade, limite); grava licenca.json por SSH. */
  setLicense(patch: LicensePatch): Promise<LicenseView>;
  /** meu-bot-admin: libera um device pendente (sobe o limite se preciso e marca o device como ativo). */
  approveDevice(deviceId: string): Promise<LicenseView>;
  /** meu-bot-admin: revoga um device (tira do registro); ele volta no próximo hello se couber no limite. */
  removeDevice(deviceId: string): Promise<LicenseView>;
  /** meu-bot-admin: zera o histórico de aberturas do app na máquina da pessoa (aberturas.jsonl); fica no registro. */
  adminAberturasZerar(): Promise<void>;
  /** Gestão: atribui a máquina desta janela à conta desse e-mail (ela aparece no console da pessoa), ou desfaz. */
  adminMaquinaAtribuir(email: string, desfazer?: boolean): Promise<AtribuirMaquinaResultado>;
}

/** O que o renderer vê em `window.meuBot`: os três grupos juntos (o main recusa o que não é da variante). */
export type MeuBotApi = MeuBotSharedApi & MeuBotClientApi & MeuBotAdminApi;
