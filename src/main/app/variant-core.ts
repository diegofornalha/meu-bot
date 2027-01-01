/**
 * Qual produto é este app (meu-bot, meu-bot-admin e os staging) e o que cada um pode fazer. Puro: testável com
 * node --test. Ler o variant.json e o ambiente é tarefa do variant.ts; aqui só a decisão e a tabela.
 *
 * PRODUTOS é a fonte dos apps do core: o runtime (caps, título, userData) e os scripts de empacotamento
 * (scripts/produtos.mjs lê dist/main/app/variant-core.js) saem daqui. Um app derivado (meu-bot-vendas,
 * meu-bot-imobiliaria…) NÃO entra aqui: a ficha dele vem do repositório dele (`parseFichaExterna`, abaixo).
 *
 * Canais (modelo VS Code / Insiders): o meu-bot tem cópias staging lado a lado, com nome, ícone,
 * dados e porta próprios, que recebe o que está em teste; a linha staging sai da estável (`staging()`), não é
 * escrita à mão. O meu-bot-admin é só estável.
 */
import type { AppVariant, Canal, Capabilities, DerivadoApiVersao, PlanName } from "../../shared/ipc";
import { conferirSemPaginas } from "../../shared/sem-paginas";
import { ADICIONAIS_DO_APP } from "../../shared/adicionais";

export type { AppVariant, Canal, Capabilities };

export interface Produto {
  variant: AppVariant;
  /** Nome do app: bundle (`<nome>.app`), título da janela, pasta de userData, asset da atualização. */
  nome: string;
  bundleId: string;
  /** Ícone .icns (o .svg de origem fica ao lado, mesmo nome). */
  icone: string;
  /** Pasta própria em ~/Library/Application Support; null = a padrão do Electron (productName "meu-bot"). */
  userData: string | null;
  /** Extensões embutidas (meu-bot CRM no Gmail, Autenticador): pastas de saída do build (relativas a build/ em dev, Resources/ empacotado). */
  extensoes: readonly string[];
  /**
   * Recursos do app que este produto leva (docs/guia/recursos.md): ids da lista `recursos.json`, que o empacotamento
   * busca e compila para dentro do asar (scripts/recursos.mjs). Só o empacotamento lê este campo: o app aberto mostra
   * o que veio no pacote. Levar não é ligar: o recurso comum cada pessoa liga em Configurações › Recursos; o que é um
   * adicional (RECURSOS_DE_ADICIONAL) só roda para quem tem o add-on dele, e liga no cartão da página Módulos.
   */
  recursos: readonly string[];
  canal: Canal;
  /** Produto contratado que a licença libera (no staging, o do estável): vira `caps.produto`. */
  licenca: string;
  /** Pasta de dados de onde a primeira abertura copia (uma vez só); null = começa vazio. */
  herdaDe: string | null;
  /** Porta do backend local deste Mac (host "local"): apps abertos juntos não podem dividir. */
  portaLocal: number;
  /**
   * Porta do sshd da distro WSL do "Este Windows" (maquina/wsl-core.ts), em 127.0.0.1 do Windows: uma por produto, como a
   * `portaLocal`, porque cada app prepara a sua distro e dois apps abertos juntos não podem dividir.
   */
  portaWsl: number;
  /** Porta padrão do controle remoto (MCP) em 127.0.0.1; uma por app, fora da 7822 do Rambox. A pessoa pode trocar. */
  portaMcp: number;
  /** Pasta de dados de um app antecessor que a primeira abertura funde (união, sem apagar a origem); null = nenhum. */
  fundeDe: string | null;
  /** O que é este app, em uma frase (janela Produtos do admin). */
  descricao: string;
  /** Add-on (de ADDONS) que é a razão deste app: a entrada dele fica sempre à vista, mesmo antes da licença. null = nenhum. */
  addon: string | null;
  /** A release publica também o instalador .dmg deste app (scripts/dmg.mjs) e o site entrega ele: só o app das pessoas. */
  instalador: boolean;
  /** Sai também para Windows (x64, cliente remoto): tem ícone .ico ao lado do .icns e `--plataforma win32` empacota. */
  windows: boolean;
  /** Página que fica na frente quando a janela abre (de PAGINAS_INICIAIS); null = as abas de conversa, como sempre. */
  abreEm: PaginaInicial | null;
  /**
   * App de uma página só (de PAGINAS_INICIAIS); null = o app inteiro, como sempre. Com ela, a janela mostra só essa
   * página: sem a lateral (Agente, Páginas, conversas, busca), sem abas de conversa nem compositor, e não cria
   * conversa nem mostra o convite do tour. `abreEm` é a própria página. Só um derivado pede (`paginaUnica` da ficha).
   */
  paginaUnica: PaginaInicial | null;
  /**
   * Sem lista de máquinas: abrir o app vai direto à janela de Este Mac (com a conta entrada) ou mostra só o login,
   * que ao concluir abre Este Mac. Só onde o host local existe (caps.hostLocal). Só um derivado pede (`soEsteMac`).
   */
  soEsteMac: boolean;
  /**
   * Sem lista de máquinas, numa máquina remota: abrir o app vai direto à janela dela (o alias no ~/.ssh/config deste
   * computador), no Mac e no Windows; sem a conta entrada, só o login. Não combina com `soEsteMac`. Só um derivado
   * pede (`maquinaFixa` da ficha).
   */
  maquinaFixa: string | null;
  /**
   * Os tutoriais que este app mostra (ids do catálogo, src/renderer/lib/tutoriais.ts); null = todos, como sempre. Com a
   * lista, a página Tutoriais, a contagem, a lateral, a paleta e o "Resetar tutoriais" só conhecem esses. O tour fica.
   * Só um derivado pede (`tutoriais` da ficha).
   */
  tutoriais: readonly string[] | null;
  /**
   * As páginas que este app não tem (ids de PAGINAS_ESCONDIVEIS, src/shared/sem-paginas.ts); vazio = todas, como
   * sempre. Cada uma sai da lateral, da paleta, da aba fixada e do controle externo, e não abre por caminho nenhum.
   * Só um derivado pede (`semPaginas` da ficha).
   */
  semPaginas: readonly string[];
  /**
   * Ponte local (src/main/ponte-local): o agente, que roda na máquina remota, age NESTE computador, só dentro de uma
   * pasta que a pessoa escolhe (um sshd do próprio usuário, confinado por sandbox, levado à máquina por `ssh -R`).
   * Pede `maquinaFixa`. Só existe no macOS: nas outras plataformas a ficha é aceita e a ponte fica desligada, com
   * aviso (`caps.ponteLocalPedida` sem `caps.ponteLocal`). Só um derivado pede (`ponteLocal` da ficha).
   */
  ponteLocal: boolean;
  /**
   * O cartão da conversa mostra o custo estimado dela, em dólar, além dos tokens. O número é o que o Claude Code
   * calcula a preço de API: serve onde as contas são divididas e interessa saber quanto cada conversa pesa; para quem
   * usa a própria assinatura ele não é a fatura e confunde. Só um derivado pede (`custoNaConversa` da ficha).
   */
  custoNaConversa: boolean;
  /**
   * A linha de uso embaixo da conversa começa sem a Sessão (o limite de 5 horas do Claude): dos limites, só o Semanal.
   * É o padrão de quem nunca escolheu; a escolha gravada na máquina (Módulos › Status line) vale mais. Só um derivado
   * pede (`semSessaoNaLinha` da ficha).
   */
  semSessaoNaLinha: boolean;
  /**
   * Repositório do GitHub ("dono/nome") onde saem as releases deste app; null = o do core (UPDATE_REPO). Um derivado
   * publica no repositório dele, e é lá que o atualizador dele procura (updater-core.ts `releasesUrl`). A confiança
   * não muda: o que se baixa passa pela mesma assinatura Ed25519, pelo mesmo bundle id e pelo Developer ID do time.
   */
  repoReleases: string | null;
  caps: Omit<Capabilities, "variant" | "produto" | "canal" | "nome" | "titulo" | "addon" | "abreEm" | "paginaUnica" | "soEsteMac" | "maquinaFixa" | "tutoriais" | "semPaginas" | "ponteLocal" | "ponteLocalPedida" | "custoNaConversa" | "semSessaoNaLinha" | "addons" | CapDePlataforma>;
}
/**
 * Capacidades que saem da plataforma por cima das do produto (capsFor): o que nasceu só no macOS (backend local,
 * sockets unix, AppleScript). No Windows cada uma fica desligada até ser portada e entrar em `CAPS_JA_NO_WINDOWS`.
 */
export const CAPS_DE_PLATAFORMA = ["hostLocal", "terminalLocal", "atalhosMesa", "agenteNavegador", "controleRemoto", "telaComputador", "semaforoNaBarra", "teclaCmd"] as const;
/**
 * As de plataforma que o Windows já tem. Religar uma é pôr o nome aqui, na mesma PR da prova no Windows
 * (docs/guia/app.md, "Windows"): o contrato da fumaça (scripts/fumaca-conferir.mjs) lê esta lista por `capsFor`.
 * `controleRemoto`: o servidor do controle externo atende as ferramentas no próprio processo (term-api.ts ›
 * atenderNoApp), sem socket Unix; é o mesmo que o "Permitir suporte" já usava no Windows.
 * `telaComputador`: a página Computador só fala com a máquina por SSH (comando, scp e um forward para o noVNC,
 * maquina/tela.ts), os mesmos caminhos da ponte e dos módulos; vale também para o "Este Windows".
 * `atalhosMesa`: o atalho da máquina na Área de Trabalho é um .lnk com o ícone num .ico (app/shortcuts.ts).
 */
export const CAPS_JA_NO_WINDOWS: readonly (typeof CAPS_DE_PLATAFORMA)[number][] = ["controleRemoto", "telaComputador", "atalhosMesa", "agenteNavegador"];
/**
 * O inverso: o que só existe no Windows. `hostWsl` = o "Este Windows" do seletor, a máquina Linux (WSL) que o app
 * prepara no próprio PC e alcança por SSH em 127.0.0.1 (maquina/wsl.ts). Só nos apps que instalam o backend.
 */
export const CAPS_SO_WINDOWS = ["hostWsl", "botoesNaBarra"] as const;
export type CapDePlataforma = (typeof CAPS_DE_PLATAFORMA)[number] | (typeof CAPS_SO_WINDOWS)[number];

/**
 * Add-ons: o que se paga à parte, acumulativo por cima do plano, com ou sem o Pro, liberado por máquina na licença
 * (`licenca.produtos`). Add-on diz quem libera, não o que a coisa é (vocabulário e catálogo em docs/guia/modulos.md):
 * uns trazem módulos de repositório (`modulos: true`); os outros liberam um módulo do app, uma página de adicional ou
 * algo que não é nem um nem outro (o CRM, o modelo mais avançado do Compartilhado). Única lista do app: licença, admin
 * (rótulo, candidatos a incluir) e nomes reservados saem daqui. O backend da máquina tem a cópia em
 * backend-colima/licenca.js; o teste produtos-alinhados confere as duas.
 */
/**
 * `modulos`: o add-on chega como módulos baixados do repositório dele (`github.com/diegofornalha/<nome>`, ou `meu-bot-modulos/<nome>` para os já migrados: modulos-fonte-core.ts):
 * com ele na licença da máquina, a página Módulos aparece em qualquer app de cliente, com os módulos dele. É o whitelabel:
 * quem decide o que a pessoa vê é a licença, não o app. Liga-se quando o repositório existe e foi testado.
 */
export interface Addon {
  nome: string; rotulo: string; descricao: string; modulos: boolean;
  /**
   * `semLicenca`: os módulos dele não pedem o add-on na licença; a trava é o acesso git ao repositório privado (quem não
   * tem acesso nem baixa os módulos). Vale para o produto próprio de alguém (meu-bot-diego); add-on pago, de repositório
   * público, continua na licença. A cópia no backend é `MODULOS_SEM_LICENCA` (backend-colima/licenca.js).
   */
  semLicenca: boolean;
}
export const ADDONS: readonly Addon[] = [
  { nome: "meu-bot-finance", rotulo: "Finanças", descricao: "O agente vira o financeiro da pessoa no WhatsApp e no chat; página Finanças e Curva ABC. É o módulo Finanças (página Módulos).", modulos: true, semLicenca: false },
  { nome: "meu-bot-diego", rotulo: "Módulos do Diego", descricao: "Os módulos do produto meu-bot-diego (Salvy, Sendfy…), baixados do repositório dele e ligados um a um na página Módulos, cada um com o seu tutorial.", modulos: true, semLicenca: true },
  { nome: "meu-bot-grok", rotulo: "Grok (xAI)", descricao: "O Grok da xAI como mais um modelo do agente, com o login da conta xAI da pessoa e sem chave de API; pode servir de reserva quando o Claude falha. É o módulo Grok (xAI) (página Módulos).", modulos: true, semLicenca: false },
  { nome: "meu-bot-video", rotulo: "Vídeos", descricao: "Vídeos cartoon de divulgação: a pessoa conta a ideia numa frase, escolhe o estilo, e o agente escreve a história, monta o vídeo e pede o OK em cada etapa. É o módulo Vídeos (página Módulos) e o app meu-bot-video-staging.", modulos: true, semLicenca: false },
  { nome: "meu-bot-compartilhado", rotulo: "Claude Code Compartilhado", descricao: "O Claude Code numa máquina compartilhada (CCC): as contas do Claude são de todos, as do administrador e a que cada participante entra, num rodízio só. É o módulo Claude Code (página Módulos) e o app meu-bot-compartilhado-staging.", modulos: true, semLicenca: false },
  { nome: "meu-bot-modelo-avancado", rotulo: "Modelo mais avançado", descricao: "Adicional do Claude Code Compartilhado: libera o modelo mais avançado do Claude (hoje o Fable) no botão de modelo e no terminal da máquina compartilhada. Não traz módulos nem app: quem aplica é o Claude Code Global da máquina, pela regra que a conta manda.", modulos: false, semLicenca: false },
  { nome: "meu-bot-anexos", rotulo: "Anexos na conversa", descricao: "O clipe ao lado do Novo e o arrastar para a caixa anexam imagens e arquivos à conversa: o Claude Code lê cada um pelo caminho (no bot de outra máquina, o app copia o arquivo para lá antes). O direito é da conta; o módulo que liga em cada máquina e o código da janela vêm do repositório próprio (ADICIONAIS_DO_APP, shared/adicionais.ts) e se instalam pela página Módulos. Não traz app.", modulos: false, semLicenca: false },
  { nome: "meu-bot-navegador", rotulo: "Navegador do agente", descricao: "O Navegador avulso: a aba Navegador e o agente navegando por você, no meu-bot e no Claude Code Compartilhado (cujo app só mostra o Navegador com ele). O Pro também o libera. Não traz módulos nem app: quem libera é a licença da máquina (ADDON_NAVEGADOR, shared/sem-paginas.ts).", modulos: false, semLicenca: false },
  { nome: "meu-bot-google", rotulo: "Google e E-mail", descricao: "O Google e E-mail avulso: as páginas Conta Google e E-mail e o Gmail do agente, em qualquer app da pessoa. O Pro também o libera. Não traz módulos nem app: quem libera é a licença da máquina (ADDON_GOOGLE, shared/sem-paginas.ts; no backend, licenca.googleOk).", modulos: false, semLicenca: false },
  { nome: "meu-bot-crm-avulso", rotulo: "CRM", descricao: "O CRM avulso: o CRM próprio da máquina, com o agente anotando as conversas do WhatsApp e, com o Navegador, a extensão no Gmail. O Pro também o libera. Não traz módulos nem app: quem libera é a licença da máquina (ADDON_CRM, shared/sem-paginas.ts; no backend, licenca.crmOk). Não é o meu-bot-crm de NAO_ADDON.", modulos: false, semLicenca: false },
  { nome: "meu-bot-fila", rotulo: "Fila de mensagens", descricao: "Enquanto o agente responde, a caixa de escrever segue livre: o que a pessoa manda entra numa fila acima da caixa e sai sozinho, um de cada vez, quando a resposta termina. Sem o adicional, a caixa espera a resposta acabar. O direito é da conta; o módulo que liga em cada máquina e o código da janela vêm do repositório próprio (ADICIONAIS_DO_APP, shared/adicionais.ts) e se instalam pela página Módulos. Não traz app.", modulos: false, semLicenca: false },
  { nome: "meu-bot-computador", rotulo: "Computador", descricao: "O Computador avulso: a página Computador, com a tela do computador do bot ao vivo, em qualquer app da pessoa. O Pro também o libera. Não traz módulos nem app: quem libera é a licença da máquina (ADDON_COMPUTADOR, shared/sem-paginas.ts).", modulos: false, semLicenca: false },
  { nome: "meu-bot-controle-externo", rotulo: "Controle externo (MCP)", descricao: "O cliente MCP da pessoa (Claude Code, Cursor) usando o app por ela, com o que ele vê escolhido por grupo de ferramentas em Configurações › Controle externo (MCP). O Pro também o libera. O Permitir suporte, o Inspector e a página própria dos derivados usam o mesmo servidor com uma chave da sessão e continuam de todos. Não traz módulos nem app: vale pela licença da conta (ADDON_CONTROLE_EXTERNO, shared/controle-externo.ts).", modulos: false, semLicenca: false },
  { nome: "meu-bot-statusline", rotulo: "Status line", descricao: "A linha de uso embaixo da conversa (modelo, contexto, conta, sessão, semanal e espaço) e o tutorial Status line, que escolhe o que aparece. O Pro também a inclui. A coleta na máquina (statusline.sh, o cache de limites e /v1/meu-bot/status) continua de todos: as Contas Claude e os avisos de limite dependem dela. O direito é da conta ou da licença da máquina; o módulo que liga em cada máquina e o cartão vêm do repositório próprio (ADICIONAIS_DO_APP, shared/adicionais.ts) e se instalam pela página Módulos; o desenho da linha continua no app. Não traz app.", modulos: false, semLicenca: false },
  { nome: "meu-bot-contas-claude", rotulo: "Mais contas do Claude", descricao: "Mais de uma conta do Claude na máquina da pessoa, com o agente alternando entre elas. O Pro também o libera. Sem ele, no plano gratuito, a pessoa usa só a conta dela; as contas que entraram pelo plano ficam pausadas quando ele acaba. O Claude Code Compartilhado não depende dele. Não traz módulos nem app: vale pela licença da conta ou da máquina (ADDON_CONTAS_CLAUDE, shared/contas-claude-adicional.ts).", modulos: false, semLicenca: false },
  { nome: "meu-bot-esforco", rotulo: "Esforço do Claude", descricao: "O medidor de esforço da conversa: a pessoa vê e escolhe quanto o Claude pensa antes de responder (de Baixo a Máximo). O Pro NÃO o inclui; o super admin sempre tem, e começa no Máximo. Sem ele, ou sem o módulo dele ligado na máquina, o botão não aparece e todo turno vai no esforço Baixo, que é o que menos gasta o limite de uso, esteja o adicional à venda ou não. O direito é da conta ou da licença da máquina; o módulo que liga em cada máquina e o cartão vêm do repositório próprio (ADICIONAIS_DO_APP, shared/adicionais.ts) e se instalam pela página Módulos; o medidor e o nível de cada turno continuam no app (ADDON_ESFORCO, shared/esforco-claude.ts). Não traz app.", modulos: false, semLicenca: false },
  { nome: "meu-bot-tema", rotulo: "Tema pelo chat", descricao: "O tema personalizado do app, pedido na conversa (\"deixe o app rosa\") ou montado em Configurações › Aparência: destaque, fundo, texto, barra lateral, contraste e fonte, em todas as janelas. O Pro NÃO o inclui; o super admin sempre tem. O módulo que ensina o agente vem do repositório próprio (REPO_TEMA) e se instala na máquina pela página Módulos; ele não traz app. Vale pela licença da conta ou da máquina (ADDON_TEMA, shared/tema.ts).", modulos: false, semLicenca: false },
  { nome: "meu-bot-sugestoes", rotulo: "Sugestões", descricao: "O agente pergunta com opções para clicar: quando falta uma decisão da pessoa, aparece um cartão em cima da caixa de escrever, em vez de uma pergunta em texto corrido. O Pro NÃO o inclui; o super admin sempre tem. O direito é da conta ou da licença da máquina (ADDON_SUGESTOES, shared/perguntas.ts), e quem liga o recurso em cada máquina é o módulo Sugestões, importado pelo link em Meus módulos: por isso este add-on não lista módulos.", modulos: false, semLicenca: false },
  { nome: "meu-bot-acesso-web", rotulo: "Acesso pela web", descricao: "O meu-bot pelo celular, numa página da web, sem app para instalar: ler, responder, começar conversa e parar o agente, com a conversa cifrada até o computador da pessoa. O Pro NÃO o inclui; o super admin sempre tem. Não traz módulos nem app: vale pela licença da conta (ADDON_ACESSO_WEB, shared/acesso-web.ts), e o servidor confere de novo a cada conexão.", modulos: false, semLicenca: false },
  { nome: "meu-bot-acervo", rotulo: "Acervo", descricao: "O Acervo avulso: a página Acervo no meu-bot, com o que o bot sabe fazer (as skills), as que a pessoa criou e a biblioteca para pedir novas. O Pro também o libera. É só a página: as skills continuam com o bot sem ele. Não traz módulos nem app: quem libera é a licença da máquina (ADDON_ACERVO, shared/sem-paginas.ts).", modulos: false, semLicenca: false },
];
/** Nomes na licença que não são add-on: o admin, e o meu-bot-crm (o CRM entrou no Pro em 22 out). */
export const NAO_ADDON: readonly string[] = ["meu-bot-admin", "meu-bot-crm"];
/** O plano "personalizado" (removido em 22 out) liberava o Pro e estes add-ons; quem o tinha vira Pro com eles. */
export const ADDONS_DO_PERSONALIZADO: readonly string[] = ["meu-bot-finance"];
/** Páginas que um produto pode pôr na frente ao abrir (Produto.abreEm); o renderer sabe abrir cada uma. */
export const PAGINAS_INICIAIS = ["inspector", "modulos", "extensao"] as const;
export type PaginaInicial = (typeof PAGINAS_INICIAIS)[number];

// `inspector`: false nos apps da tabela, onde o Inspector é um módulo que a pessoa liga (shared/inspector-modulo.ts);
// true só na ficha de um derivado que quer a página sempre presente.
const PESSOA: Produto["caps"] = {
  chat: true, pair: true, login: true, manageWa: true, tunnel: true, install: true, supportClient: true, supportAdmin: false,
  navegador: true, planoExigido: "free", usuariosMac: false, inspector: false, modulos: null, extensao: null,
};
const ADMIN: Produto["caps"] = {
  chat: false, pair: false, login: false, manageWa: false, tunnel: false, install: false, supportClient: false, supportAdmin: true,
  navegador: false, planoExigido: "free", usuariosMac: false, inspector: false, modulos: null, extensao: null,
};

/**
 * Os recursos que são adicionais (src/shared/adicionais.ts; o primeiro é a Fila de mensagens): funções da conversa
 * que moraram neste repositório e hoje vêm cada uma do repositório dela. Todo app com conversa os leva, o meu-bot e
 * os derivados; os de administração não têm conversa e não levam.
 */
const RECURSOS_DE_ADICIONAL: readonly string[] = ADICIONAIS_DO_APP.map((r) => r.recurso);

// meu-bot: o app da pessoa. Traz as duas extensões; o CRM próprio no Gmail abre pela licença da máquina (Pro ou superior,
// ou o produto meu-bot-crm contratado), nunca por variante. Funde a pasta do antigo meu-bot-crm na primeira abertura.
const CLIENT: Produto = { variant: "client", nome: "meu-bot", bundleId: "local.meu-bot", icone: "assets/icon.icns", userData: null, extensoes: ["extensao-crm", "extensao-autenticador"], recursos: ["baixar-midia", ...RECURSOS_DE_ADICIONAL], canal: "estavel", licenca: "meu-bot", herdaDe: null, portaLocal: 8790, portaWsl: 2290, portaMcp: 7830, fundeDe: "meu-bot-crm", addon: null, instalador: true, windows: true, abreEm: null, paginaUnica: null, soEsteMac: false, maquinaFixa: null, tutoriais: null, semPaginas: [], ponteLocal: false, custoNaConversa: false, semSessaoNaLinha: false, repoReleases: null, caps: PESSOA,
  descricao: "O app da pessoa: chat e WhatsApp no plano Free; Navegador e CRM próprio no Pro; add-ons por cima, com ou sem o Pro." };

/** A cópia staging de um app estável: "<nome>-staging", ícone com a faixa, dados próprios herdados dele, porta própria. */
function staging(base: Produto, variant: AppVariant, portaLocal: number, portaWsl: number, portaMcp: number): Produto {
  const nome = `${base.nome}-staging`;
  return { ...base, descricao: `Canal de teste do ${base.nome}, ao lado do estável (como o VS Code Insiders): recebe o que está em teste; a licença é a do estável.`, variant, nome, bundleId: `${base.bundleId}.staging`, icone: base.icone.replace(/\.icns$/, "-staging.icns"), userData: nome, canal: "staging", herdaDe: base.nome, portaLocal, portaWsl, portaMcp, fundeDe: base.fundeDe === null ? null : `${base.fundeDe}-staging` };
}

export const PRODUTOS: readonly Produto[] = [
  CLIENT,
  // Até 4 nov chamava-se meu-bot-admin: a pasta de dados antiga é trazida na primeira abertura (admin/user-data.ts). A licença
  // continua "meu-bot-admin" (é o nome contratado, não o do app).
  { variant: "admin", nome: "meu-bot-admin-gestao", bundleId: "local.meu-bot-admin-gestao", icone: "assets/icon-admin.icns", userData: "meu-bot-admin-gestao", extensoes: [], recursos: [], canal: "estavel", licenca: "meu-bot-admin", herdaDe: null, portaLocal: 8790, portaWsl: 2292, portaMcp: 7833, fundeDe: null, addon: null, instalador: false, windows: false, abreEm: null, paginaUnica: null, soEsteMac: false, maquinaFixa: null, tutoriais: null, semPaginas: [], ponteLocal: false, custoNaConversa: false, semSessaoNaLinha: false, repoReleases: null, caps: ADMIN,
    descricao: "Este app: suporte, licenças, espelho das máquinas, auditoria e o registro de produtos (MVPs)." },
  // Windows nos dois canais desde 9 dez 2026 (decisão do dono): o instalador ainda sem assinatura Authenticode (o
  // SmartScreen avisa); a atualização é conferida pela assinatura Ed25519 da release (docs/planos/windows-producao.md).
  { ...staging(CLIENT, "client-staging", 8791, 2291, 7831), windows: true },
  // meu-bot-admin-mac: só as contas deste Mac (quem abre o meu-bot aqui; o bot de cada um roda numa VM, assunto do
  // meu-bot-admin). Sem seletor, sem chat; cria contas administrador com o meu-bot na mesa, muda o apelido e apaga.
  { variant: "admin-mac", nome: "meu-bot-admin-mac", bundleId: "local.meu-bot-admin-mac", icone: "assets/icon-admin-mac.icns", userData: "meu-bot-admin-mac", extensoes: [], recursos: [], canal: "estavel", licenca: "meu-bot-admin", herdaDe: null, portaLocal: 8790, portaWsl: 2295, portaMcp: 7834, fundeDe: null, addon: null, instalador: false, windows: false, abreEm: null, paginaUnica: null, soEsteMac: false, maquinaFixa: null, tutoriais: null, semPaginas: [], ponteLocal: false, custoNaConversa: false, semSessaoNaLinha: false, repoReleases: null, caps: { ...ADMIN, supportAdmin: false, usuariosMac: true },
    descricao: "As contas deste Mac: cria (administrador, senha mostrada uma vez, meu-bot na mesa), muda o apelido e apaga. O bot de cada pessoa roda numa VM." },
];

/**
 * Apps que saíram da tabela mas já foram instalados: a pasta de dados e o bundle id deles existem em Macs por aí, então
 * o nome não volta para um MVP nem para a ficha de um derivado. O meu-bot-inspector-staging saiu em 29 dez 2026 (o
 * Inspector virou módulo do app, shared/inspector-modulo.ts).
 */
export const APPS_APOSENTADOS: readonly string[] = ["meu-bot-inspector-staging"];
/**
 * Nomes que um MVP novo não pode usar: os apps da tabela (e o que eles herdam ou fundem), os aposentados, os nomes de
 * licença e os add-ons. Derivado, para um produto novo na tabela já entrar aqui sozinho.
 */
export function nomesReservados(): Set<string> {
  const r = new Set<string>([...ADDONS.map((a) => a.nome), ...NAO_ADDON, ...APPS_APOSENTADOS]);
  for (const p of PRODUTOS) for (const n of [p.nome, p.licenca, p.herdaDe, p.fundeDe]) if (n !== null) r.add(n);
  return r;
}

/**
 * Esquema de URL (deep link) de um produto: `meu-bot://`, `meu-bot-staging://`… É o próprio nome do app, que já é
 * único e válido como scheme (RFC 3986: letra, depois letras, dígitos e hífen). Um por variante, para o staging não
 * roubar o retorno do login do estável. Entra no Info.plist (CFBundleURLTypes, scripts/package.mjs) e no
 * `setAsDefaultProtocolClient` (src/main/conta/deep-link.ts).
 */
export const ESQUEMA_RE = /^[a-z][a-z0-9-]*$/;
export const esquemaDe = (p: Produto): string => p.nome;

/**
 * Apps derivados: um derivado é um meu-bot com nome, ícone, dados e portas próprios, cuja FICHA mora no repositório
 * dele (`produto.json`), não nesta tabela. O empacotamento (`--produto <pasta>`, scripts/produtos.mjs) valida a ficha e
 * a embute DENTRO do asar (dist/main/app/produto-embutido.json, FICHA_EMBUTIDA): a integridade do asar a cobre, e
 * ninguém troca as capacidades do app editando um arquivo solto em Resources/. Ao abrir, o app a registra aqui
 * (variant.ts) e passa a ser a variante "derivado". Assim um derivado novo não acrescenta linha nenhuma ao core
 * (docs/guia/derivados.md).
 *
 * A tabela não tem mais derivado antigo: o meu-bot-diego-staging foi aposentado em 29 dez 2026 (os módulos dele entram
 * pela licença, em qualquer app) e o meu-bot-inspector-staging saiu no mesmo dia (o Inspector virou módulo do app,
 * shared/inspector-modulo.ts).
 */
/** Os apps do core: a tabela inteira. */
export const produtosDoCore = (): readonly Produto[] => PRODUTOS;

/** Campos que a ficha de um derivado aceita; qualquer outro é erro (um nome trocado não pode passar calado). */
/** Alias de máquina como o ~/.ssh/config aceita num Host sem curinga. */
/** O alias que o suporte cria (`isSupportAlias`, suporte/support-code.ts): o seletor não o lista, e a ficha não o aceita. */
const ALIAS_DE_SUPORTE_RE = /^suporte-[a-z0-9-]+-[0-9a-f]{4}$/;
const MAQUINA_FIXA_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;
/** Id de um tutorial do catálogo (o mesmo formato que o renderer aceita na lembrança por máquina). */
const TUTORIAL_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Teto folgado: o catálogo tem umas duas dezenas de tutoriais. */
const TUTORIAIS_MAX = 40;
const CAMPOS_DA_FICHA = ["nome", "bundleId", "canal", "portaLocal", "portaWsl", "portaMcp", "herdaDe", "abreEm", "paginaUnica", "soEsteMac", "maquinaFixa", "tutoriais", "semPaginas", "ponteLocal", "custoNaConversa", "semSessaoNaLinha", "modulos", "inspector", "extensao", "addon", "descricao", "releases", "windows", "estavel"] as const;
/**
 * O nome é também a pasta de dados, o esquema do deep link e o nome do app no servidor de contas, que só aceita
 * `meu-bot` mais até 6 pedaços de letras e dígitos, com no máximo 30 caracteres depois de "meu-bot-"
 * (ESQUEMA_RE e APP_RE em conta-api/src/sessao-core.ts): fora disso o login da conta falharia.
 */
const NOME_DERIVADO_RE = /^meu-bot(?:-[a-z0-9]+){1,6}$/;
const NOME_DERIVADO_MAX = "meu-bot-".length + 30;
const BUNDLE_RE = /^[a-z0-9]+(\.[a-z0-9-]+){1,5}$/;
const PRODUTO_MODULOS_RE = /^meu-bot-[a-z0-9-]{1,30}$/;
/** "dono/repositório" do GitHub: só o que cabe num caminho de URL sem barra a mais, ponto-ponto nem espaço. */
export const REPO_GITHUB_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9_.-]{1,100}$/;
export const repoGithubValido = (v: unknown): v is string => typeof v === "string" && REPO_GITHUB_RE.test(v) && !v.includes("..");
/**
 * Versão do contrato de extensão que este core fala (src/shared/ipc/derivado.ts): um derivado pode trazer UMA página
 * própria, e a ficha dele diz em `extensao.api` para qual versão o código foi escrito. Sobe quando o contrato muda de
 * um jeito que o código de um derivado antigo não aguenta; a ficha que pede outra é recusada, em vez de o app abrir
 * com uma página que quebra.
 */
export const DERIVADO_API: DerivadoApiVersao = 1;
/** Texto do botão da lateral e da aba da página de uma extensão: curto, de uma linha só. */
const ROTULO_EXTENSAO_MAX = 30;
/** O glifo do botão e da aba: um emoji ou símbolo. 8 pontos de código cobrem os emojis compostos (pessoa + ofício + tom de pele). */
const ICONE_EXTENSAO_MAX = 8;
/** A dica (o `title`) do botão da lateral: uma frase. */
const DICA_EXTENSAO_MAX = 160;
const CAMPOS_DA_EXTENSAO = ["api", "rotulo", "icone", "dica"] as const;
/** Caractere de controle (quebra de linha, tab…): nenhum texto de botão leva. */
const CONTROLE_RE = /[\u0000-\u001f\u007f]/;
/**
 * O ícone é texto puro em toda parte (o `textContent` do botão e uma cadeia de CSS na aba, nunca HTML), mas a ficha
 * recusa de saída o que só serviria para tentar sair de um desses lugares: `<`, `>`, aspas, crase, barra invertida
 * (o escape de uma cadeia de CSS), espaço e caractere de controle.
 */
const ICONE_PROIBIDO_RE = /[<>"'`\\\s\u0000-\u001f\u007f]/;
/** O que a ficha diz da página própria e vira `caps.extensao`. */
export interface ExtensaoDaFicha { rotulo: string; icone: string | null; dica: string | null }
/** O campo `extensao` da ficha: `{ api, rotulo, icone?, dica? }`, mais nada. Devolve o que vira `caps.extensao`, ou o motivo da recusa. */
function parseExtensao(v: unknown): { ok: true; extensao: ExtensaoDaFicha | null } | { ok: false; erro: string } {
  if (v === undefined || v === null) return { ok: true, extensao: null };
  if (typeof v !== "object" || Array.isArray(v)) return { ok: false, erro: 'extensao: null ou um objeto { "api": 1, "rotulo": "…" }' };
  const e = v as Record<string, unknown>;
  const estranho = Object.keys(e).find((k) => !(CAMPOS_DA_EXTENSAO as readonly string[]).includes(k));
  if (estranho !== undefined) return { ok: false, erro: `extensao: campo desconhecido "${estranho}" (aceitos: ${CAMPOS_DA_EXTENSAO.join(", ")})` };
  if (e.api !== DERIVADO_API) return { ok: false, erro: `extensao.api: este core fala a API ${DERIVADO_API} de extensão; a ficha pede ${typeof e.api === "number" || typeof e.api === "string" ? String(e.api) : "um valor que não é número"}` };
  const rotulo = e.rotulo;
  // Sem espaço nas pontas nem caractere de controle (quebra de linha, tab): é o texto de um botão.
  if (typeof rotulo !== "string" || rotulo === "" || rotulo.length > ROTULO_EXTENSAO_MAX || rotulo !== rotulo.trim() || CONTROLE_RE.test(rotulo)) return { ok: false, erro: `extensao.rotulo: o texto do botão, de 1 a ${ROTULO_EXTENSAO_MAX} caracteres, numa linha só` };
  const icone = e.icone ?? null;
  if (icone !== null && (typeof icone !== "string" || icone === "" || [...icone].length > ICONE_EXTENSAO_MAX || ICONE_PROIBIDO_RE.test(icone))) return { ok: false, erro: `extensao.icone: null ou um emoji ou símbolo (até ${ICONE_EXTENSAO_MAX} caracteres, sem espaço, <, >, aspas nem barra invertida)` };
  const dica = e.dica ?? null;
  if (dica !== null && (typeof dica !== "string" || dica === "" || dica.length > DICA_EXTENSAO_MAX || dica !== dica.trim() || CONTROLE_RE.test(dica))) return { ok: false, erro: `extensao.dica: null ou a dica do botão, de 1 a ${DICA_EXTENSAO_MAX} caracteres, numa linha só` };
  return { ok: true, extensao: { rotulo, icone, dica } };
}
const ehPorta = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1024 && v <= 65535;
export type FichaExterna = { ok: true; produto: Produto } | { ok: false; erro: string };
/**
 * A ficha de um derivado (o `produto.json` do repositório dele) vira um Produto, ou o motivo da recusa. Um derivado é
 * sempre um app da pessoa (as capacidades do meu-bot): a ficha escolhe o nome, o bundle id, o canal, as portas, de
 * quem herda os dados na primeira abertura, a página que abre na frente, o produto de módulos fixo e se o app traz uma
 * página própria (`extensao`; o código dela mora na pasta `codigo/` do repositório do derivado); e, para um app enxuto,
 * se ele é de uma página só (`paginaUnica`) e se dispensa a lista de máquinas (`soEsteMac`). O resto vem do
 * meu-bot (extensões, licença "meu-bot") e não é da ficha. Não pode repetir nome, bundle id nem porta de um app do core.
 */
export function parseFichaExterna(raw: unknown): FichaExterna {
  const nao = (erro: string): FichaExterna => ({ ok: false, erro });
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return nao("a ficha tem de ser um objeto");
  const o = raw as Record<string, unknown>;
  const estranho = Object.keys(o).find((k) => !(CAMPOS_DA_FICHA as readonly string[]).includes(k));
  if (estranho !== undefined) return nao(`campo desconhecido "${estranho}" (aceitos: ${CAMPOS_DA_FICHA.join(", ")})`);
  const core = produtosDoCore();
  const { nome, bundleId, canal, portaLocal, portaWsl, portaMcp } = o;
  if (typeof nome !== "string" || !NOME_DERIVADO_RE.test(nome) || nome.length > NOME_DERIVADO_MAX) return nao("nome: use meu-bot-<nome>, só minúsculas, dígitos e hífen (até 6 pedaços e 30 caracteres depois de meu-bot-)");
  const reservados = new Set<string>([...ADDONS.map((a) => a.nome), ...NAO_ADDON]);
  for (const p of core) for (const n of [p.nome, p.licenca, p.fundeDe]) if (n !== null) reservados.add(n);
  // O app estável de um produto leva o nome do add-on que ele abre (meu-bot-video: o app, o add-on e a página do site).
  const ehOAddonDele = canal === "estavel" && nome === o.addon && ADDONS.some((a) => a.nome === nome);
  if (reservados.has(nome) && !ehOAddonDele) return nao(`nome: "${nome}" já é de um app do core, de uma licença ou de um add-on`);
  if (APPS_APOSENTADOS.includes(nome)) return nao(`nome: "${nome}" é de um app aposentado (ainda há instalações com a pasta de dados dele)`);
  if (typeof bundleId !== "string" || !BUNDLE_RE.test(bundleId)) return nao("bundleId: use o formato local.meu-bot-<nome>");
  if (core.some((p) => p.bundleId === bundleId)) return nao(`bundleId: "${bundleId}" já é de um app do core`);
  // O repositório do derivado guarda UMA ficha, a do app de teste. A do estável é gerada dela (fichaEstavelDe, pelo
  // bloco `estavel`) na hora de empacotar: é essa ficha gerada que chega aqui com canal "estavel".
  if (canal !== "staging" && canal !== "estavel") return nao('canal: "staging" (a ficha do repositório) ou "estavel" (a ficha gerada dela pelo bloco estavel)');
  if (canal === "estavel") {
    if (nome.endsWith("-staging") || bundleId.endsWith(".staging")) return nao("canal estavel: o nome e o bundleId do app estável não levam staging");
    if (o.estavel !== undefined && o.estavel !== null) return nao("estavel: o bloco é da ficha de teste; a do estável é gerada dela");
  }
  for (const [campo, v] of [["portaLocal", portaLocal], ["portaWsl", portaWsl], ["portaMcp", portaMcp]] as const) {
    if (!ehPorta(v)) return nao(`${campo}: um número inteiro de 1024 a 65535`);
    if (core.some((p) => p[campo] === v)) return nao(`${campo}: ${v} já é de um app do core (dois apps abertos juntos não podem dividir a porta)`);
  }
  const herdaDe = o.herdaDe ?? null;
  // Só de um app da pessoa do core: é de lá que vêm as configurações que um derivado sabe ler.
  if (herdaDe !== null && !core.some((p) => p.nome === herdaDe && p.caps.chat)) return nao(`herdaDe: null ou um destes: ${core.filter((p) => p.caps.chat).map((p) => p.nome).join(", ")}`);
  const ext = parseExtensao(o.extensao);
  if (!ext.ok) return nao(ext.erro);
  const abreEmFicha = o.abreEm ?? null;
  if (abreEmFicha !== null && !(PAGINAS_INICIAIS as readonly unknown[]).includes(abreEmFicha)) return nao(`abreEm: null ou uma destas: ${PAGINAS_INICIAIS.join(", ")}`);
  if (abreEmFicha === "extensao" && ext.extensao === null) return nao('abreEm: "extensao" só vale numa ficha que tem o campo extensao');
  const paginaUnica = o.paginaUnica ?? null;
  if (paginaUnica !== null && !(PAGINAS_INICIAIS as readonly unknown[]).includes(paginaUnica)) return nao(`paginaUnica: null ou uma destas: ${PAGINAS_INICIAIS.join(", ")}`);
  if (paginaUnica === "extensao" && ext.extensao === null) return nao('paginaUnica: "extensao" só vale numa ficha que tem o campo extensao');
  // A página única é a que abre: repetir no abreEm pode; pedir outra é contradição, e a ficha não escolhe por ela.
  if (paginaUnica !== null && abreEmFicha !== null && abreEmFicha !== paginaUnica) return nao(`abreEm: "${String(abreEmFicha)}" contradiz paginaUnica "${String(paginaUnica)}" (o app de página única abre nela; tire o abreEm ou use o mesmo valor)`);
  const abreEm = paginaUnica ?? abreEmFicha;
  const soEsteMac = o.soEsteMac ?? false;
  if (typeof soEsteMac !== "boolean") return nao("soEsteMac: true ou false");
  // A máquina fixa é um alias do ~/.ssh/config (o mesmo formato que o seletor lista); "local" é o Este Mac, que é o soEsteMac.
  const maquinaFixa = o.maquinaFixa ?? null;
  if (maquinaFixa !== null && (typeof maquinaFixa !== "string" || !MAQUINA_FIXA_RE.test(maquinaFixa) || maquinaFixa === "local" || ALIAS_DE_SUPORTE_RE.test(maquinaFixa))) return nao("maquinaFixa: null ou o alias da máquina no ~/.ssh/config (letras, dígitos, ponto, hífen e sublinhado, até 63; nunca um alias de suporte)");
  if (maquinaFixa !== null && soEsteMac) return nao("maquinaFixa: não combina com soEsteMac (o app abre direto numa máquina só: Este Mac ou a fixa)");
  // Os tutoriais do app: só o formato é conferido aqui (o catálogo mora no renderer); que cada id existe e que a
  // trilha (`after`) vem junto, quem confere é o teste que cruza a ficha com o catálogo (scripts/tests/tutoriais.test.mjs).
  const tutoriais = o.tutoriais ?? null;
  if (tutoriais !== null && (!Array.isArray(tutoriais) || tutoriais.length === 0 || tutoriais.length > TUTORIAIS_MAX || tutoriais.some((t) => typeof t !== "string" || t.length > 40 || !TUTORIAL_ID_RE.test(t)) || new Set(tutoriais).size !== tutoriais.length)) return nao('tutoriais: null (todos) ou a lista dos ids de tutoriais que o app mostra, sem repetir (ex.: ["claude-login", "contas-claude"])');
  if (tutoriais !== null && paginaUnica !== null) return nao("tutoriais: não combina com paginaUnica (o app de uma página só não tem a página Tutoriais)");
  const modulos = o.modulos ?? null;
  if (modulos !== null && (typeof modulos !== "string" || !PRODUTO_MODULOS_RE.test(modulos))) return nao("modulos: null ou o nome do produto de módulos (meu-bot-<nome>)");
  // As páginas que o app não tem: a lista dos ids aceitos e o que não combina moram no core puro (shared/sem-paginas.ts).
  const semPaginas = o.semPaginas ?? null;
  if (semPaginas !== null) { const motivo = conferirSemPaginas(semPaginas, { tutoriais, paginaUnica, abreEm, modulos }); if (motivo !== null) return nao(motivo); }
  // A ponte local leva o agente da máquina remota a uma pasta deste computador: sem máquina fixa não há de onde vir,
  // e o app de uma página só não tem a lateral, onde a pessoa escolhe a pasta e liga.
  const ponteLocal = o.ponteLocal ?? false;
  if (typeof ponteLocal !== "boolean") return nao("ponteLocal: true ou false");
  if (ponteLocal && maquinaFixa === null) return nao("ponteLocal: pede maquinaFixa (a ponte liga este computador à máquina remota do app)");
  if (ponteLocal && paginaUnica !== null) return nao("ponteLocal: não combina com paginaUnica (a linha da ponte fica na lateral, que o app de uma página só não tem)");
  const custoNaConversa = o.custoNaConversa ?? false;
  if (typeof custoNaConversa !== "boolean") return nao("custoNaConversa: true ou false");
  const semSessaoNaLinha = o.semSessaoNaLinha ?? false;
  if (typeof semSessaoNaLinha !== "boolean") return nao("semSessaoNaLinha: true ou false");
  const inspector = o.inspector ?? false;
  if (typeof inspector !== "boolean") return nao("inspector: true ou false");
  // A página Inspector só é montada com a capacidade: um app só dela sem ela abriria em branco.
  if (paginaUnica === "inspector" && !inspector) return nao('paginaUnica: "inspector" só vale numa ficha com "inspector": true');
  const addon = o.addon ?? null;
  if (addon !== null && !ADDONS.some((a) => a.nome === addon)) return nao(`addon: null ou um destes: ${ADDONS.map((a) => a.nome).join(", ")}`);
  const releases = o.releases ?? null;
  if (releases !== null && !repoGithubValido(releases)) return nao('releases: null ou "dono/repositório" do GitHub, o repositório público onde saem as releases do app');
  const descricao = o.descricao ?? "";
  if (typeof descricao !== "string" || descricao.length > 300) return nao("descricao: um texto de até 300 caracteres");
  // Bloco `estavel` (só na ficha de teste): o produto também tem o app ESTÁVEL, com as portas dele. O resto do estável
  // é gerado desta ficha (fichaEstavelDe) e tem de passar pelas mesmas regras.
  const estavel = o.estavel ?? null;
  if (estavel !== null) {
    if (typeof estavel !== "object" || Array.isArray(estavel)) return nao("estavel: null ou { portaLocal, portaWsl, portaMcp }, as portas do app estável");
    const e = estavel as Record<string, unknown>;
    const sobra = Object.keys(e).find((k) => !["portaLocal", "portaWsl", "portaMcp"].includes(k));
    if (sobra !== undefined) return nao(`estavel: campo desconhecido "${sobra}" (aceitos: portaLocal, portaWsl, portaMcp)`);
    if (!nome.endsWith("-staging") || !bundleId.endsWith(".staging")) return nao("estavel: o app de teste tem de se chamar <nome>-staging, com o bundleId terminado em .staging (o estável é o mesmo nome sem isso)");
    for (const campo of ["portaLocal", "portaWsl", "portaMcp"] as const) if (e[campo] === o[campo]) return nao(`estavel: ${campo} ${String(e[campo])} é a do app de teste (os dois ficam abertos ao mesmo tempo: portas diferentes)`);
    const doEstavel = parseFichaExterna(fichaEstavelDe(o));
    if (!doEstavel.ok) return nao(`estavel: ${doEstavel.erro}`);
  }
  // O app também sai para Windows (instalador x64 na mesma release): o repositório do derivado traz o assets/icon.ico,
  // que o empacotamento exige (scripts/produtos.mjs). Lá o app é o cliente de uma máquina remota, como o do core.
  const windows = o.windows ?? false;
  if (typeof windows !== "boolean") return nao("windows: true ou false");
  return { ok: true, produto: {
    // Dos recursos do app, o derivado leva os que são adicionais (funções da conversa que todo app com conversa sempre
    // teve, como a Fila de mensagens); os outros, só quando a ficha dele pedir (ainda não há esse campo).
    ...CLIENT, recursos: RECURSOS_DE_ADICIONAL, variant: "derivado", nome, bundleId, icone: canal === "estavel" ? ICONE_DO_ESTAVEL : "assets/icon.icns", userData: nome, canal, herdaDe: herdaDe as string | null, portaLocal: portaLocal as number, portaWsl: portaWsl as number, portaMcp: portaMcp as number,
    fundeDe: null, descricao, addon: addon as string | null, instalador: false, windows, abreEm: abreEm as PaginaInicial | null, paginaUnica: paginaUnica as PaginaInicial | null, soEsteMac, maquinaFixa: maquinaFixa as string | null, tutoriais: tutoriais === null ? null : [...(tutoriais as string[])], semPaginas: semPaginas === null ? [] : [...(semPaginas as string[])], ponteLocal, custoNaConversa, semSessaoNaLinha, repoReleases: releases, caps: { ...PESSOA, inspector, modulos: modulos as string | null, extensao: ext.extensao },
  } };
}
/** O ícone do app estável no repositório do derivado (o `assets/icon.icns` é o do app de teste, com a faixa). */
export const ICONE_DO_ESTAVEL = "assets/icon-estavel.icns";
/**
 * A ficha do app ESTÁVEL de um derivado, gerada da ficha de teste do repositório dele (como `staging()` gera o de teste
 * do meu-bot): o mesmo produto sem "-staging" no nome e ".staging" no bundle id, canal estável, as portas do bloco
 * `estavel`, com o Windows da ficha de teste (sai nos dois canais), e herdando do meu-bot estável quando o de teste
 * herda do meu-bot-staging. null = a ficha não tem o bloco (o produto só tem o app de teste). O resultado ainda passa
 * pelo parseFichaExterna, como qualquer ficha.
 */
export function fichaEstavelDe(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { estavel, ...resto } = raw as Record<string, unknown>;
  if (typeof estavel !== "object" || estavel === null || Array.isArray(estavel)) return null;
  const e = estavel as Record<string, unknown>;
  const sem = (v: unknown, fim: string): unknown => (typeof v === "string" && v.endsWith(fim) ? v.slice(0, -fim.length) : v);
  return { ...resto, nome: sem(resto.nome, "-staging"), bundleId: sem(resto.bundleId, ".staging"), canal: "estavel", portaLocal: e.portaLocal, portaWsl: e.portaWsl, portaMcp: e.portaMcp, herdaDe: resto.herdaDe === "meu-bot-staging" ? "meu-bot" : null };
}
/** Nome do arquivo da ficha embutida, ao lado do variant-core.js compilado (dentro do asar). */
export const FICHA_EMBUTIDA = "produto-embutido.json";
/** O derivado deste processo: a ficha embutida no pacote, registrada uma vez ao abrir (variant.ts). null = app da tabela. */
let derivado: Produto | null = null;
export function registrarDerivado(p: Produto | null): void { derivado = p; }
/**
 * A ficha embutida no pacote (o conteúdo de FICHA_EMBUTIDA), já validada; null quando o pacote é de um app da tabela
 * (não há arquivo) ou a ficha não passa. O empacotamento recusa ficha inválida, então null com arquivo presente é
 * pacote estragado: o app abre como meu-bot, a regra de sempre para o que não reconhece.
 */
export function fichaEmbutida(conteudo: unknown): Produto | null {
  if (conteudo === undefined || conteudo === null) return null;
  const r = parseFichaExterna(conteudo);
  return r.ok ? r.produto : null;
}

export function produtoDe(v: AppVariant): Produto {
  if (v === "derivado") { if (derivado === null) throw new Error("produto desconhecido: derivado sem ficha registrada"); return derivado; }
  const p = PRODUTOS.find((x) => x.variant === v);
  if (p === undefined) throw new Error(`produto desconhecido: ${v}`);
  return p;
}
const isVariant = (v: unknown): v is AppVariant => typeof v === "string" && PRODUTOS.some((p) => p.variant === v);

export interface VariantInput {
  /** app.isPackaged: empacotado lê o variant.json; em dev vale a variável de ambiente. */
  packaged: boolean;
  /** MEU_BOT_VARIANT (só em dev). */
  env: string | undefined;
  /** Conteúdo do Resources/variant.json já parseado (undefined/null = sem arquivo ou inválido). */
  variantJson: unknown;
}

export function resolveVariant(i: VariantInput): AppVariant {
  if (!i.packaged) return isVariant(i.env) ? i.env : "client";
  const v = i.variantJson !== null && typeof i.variantJson === "object" ? (i.variantJson as { variant?: unknown }).variant : undefined;
  return isVariant(v) ? v : "client";
}

/** Nome do app; no staging com a versão junto ("meu-bot-staging 0.2.0-staging.3"): a janela diz qual build está aberto. */
export const titleFor = (v: AppVariant, versao?: string): string => { const p = produtoDe(v); return p.canal === "staging" && versao !== undefined && versao !== "" ? `${p.nome} ${versao}` : p.nome; };
export const userDataNameFor = (v: AppVariant): string | null => produtoDe(v).userData;

/**
 * O admin só lê e faz as ações de suporte; os outros produtos fazem tudo o mais (ver a tabela). As de CAPS_DE_PLATAFORMA
 * saem daqui: fora do Windows valem onde o produto já permitia (o agente no Navegador pede `navegador`, o Computador
 * pede `chat`; as outras quatro são de todos os apps, como os canais IPC comuns delas); no Windows, nenhuma. As de
 * CAPS_SO_WINDOWS ao contrário: só no Windows, onde o produto instala o backend (`install`).
 */
/**
 * O cartão de login do seletor diz "Conta nova começa com 3 dias de teste do Pro"? Só no app geral. No app de um
 * produto (`addon`) o teste do Pro não libera os módulos dele, e o app de máquina fixa (`maquinaFixa`) não tem teste
 * grátis: lá a frase prometeria o que a pessoa não recebe.
 */
export const anunciaTesteDoPro = (c: Pick<Capabilities, "addon" | "maquinaFixa">): boolean => c.addon === null && c.maquinaFixa === null;
/**
 * Portão do add-on: no app de um produto pago que abre direto numa máquina remota (`addon` + `maquinaFixa`), a janela
 * só serve depois que o add-on está liberado na máquina. Antes disso ela mostra a oferta (renderer, portao-addon.ts) e
 * o main recusa a conversa e o terminal (licenca/acesso.ts). Os outros apps não têm portão, nem o de um add-on que
 * dispensa a licença (`semLicenca`: a trava dele é o acesso ao repositório, e a licença nunca o traria).
 */
export const temPortaoDoAddon = (c: Pick<Capabilities, "addon" | "maquinaFixa" | "addons">): boolean =>
  c.addon !== null && c.maquinaFixa !== null && !c.addons.some((a) => a.nome === c.addon && a.semLicenca);
export function capsFor(variant: AppVariant, versao?: string, plataforma: NodeJS.Platform = "darwin"): Capabilities {
  const p = produtoDe(variant);
  const tem = plataforma !== "win32";
  const ja = (k: (typeof CAPS_DE_PLATAFORMA)[number]): boolean => tem || CAPS_JA_NO_WINDOWS.includes(k);
  return { variant, produto: p.licenca, canal: p.canal, nome: p.nome, titulo: titleFor(variant, versao), addon: p.addon, abreEm: p.abreEm, paginaUnica: p.paginaUnica, soEsteMac: p.soEsteMac, maquinaFixa: p.maquinaFixa, tutoriais: p.tutoriais === null ? null : [...p.tutoriais], semPaginas: [...p.semPaginas], ponteLocal: p.ponteLocal && (plataforma === "darwin" || plataforma === "win32"), ponteLocalPedida: p.ponteLocal, custoNaConversa: p.custoNaConversa, semSessaoNaLinha: p.semSessaoNaLinha, addons: ADDONS.map((a) => ({ nome: a.nome, rotulo: a.rotulo, modulos: a.modulos, semLicenca: a.semLicenca })), ...p.caps,
    hostLocal: tem, terminalLocal: tem, atalhosMesa: ja("atalhosMesa"), agenteNavegador: ja("agenteNavegador") && p.caps.navegador, controleRemoto: ja("controleRemoto"), telaComputador: ja("telaComputador") && p.caps.chat, semaforoNaBarra: tem, teclaCmd: tem,
    // O app de máquina fixa (o Compartilhado) abre direto na máquina remota: no Windows não há Linux local a preparar.
    hostWsl: !tem && p.caps.install && p.maquinaFixa === null,
    // A moldura do Windows: a barra do app até o topo, com os botões da janela por cima dela (moldura-core.ts).
    botoesNaBarra: !tem };
}
