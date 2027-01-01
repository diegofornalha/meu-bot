/**
 * Módulos de repositório (os do add-on fixo de um app, como o meu-bot-video no meu-bot-video-staging, os dos add-ons com
 * módulos na licença da máquina e os que a pessoa importa pelo link ou pela pasta): o repositório, que o app baixa com
 * git (src/main/modulos/modulos-fonte-core.ts), traz um modulos.json; o meu-bot só conhece este contrato, escrito em
 * docs/guia/modulos.md (que também diz o que é módulo do app). Ver src/main/modulos/modulos-core.ts.
 */

/** Uma credencial que a pessoa cola no app (vai para ~/.config/meu-bot/modulos/<id>.env, 0600; nunca volta ao app). */
export interface ModuloCredencial { chave: string; rotulo: string; ajuda: string }
/** Uma opção do módulo (vai para ~/.local/share/meu-bot/modulos/<id>/opcoes.json). */
export interface ModuloOpcao { chave: string; rotulo: string; tipo: "texto" | "numero" | "booleano"; padrao: string | number | boolean; ajuda: string }
export type ModuloGateway = "openclaw" | "hermes";

/** Um módulo do manifesto, já validado. */
export interface Modulo {
  id: string;
  rotulo: string;
  descricao: string;
  versao: string;
  /** Pasta do módulo no repositório do produto (relativa ao modulos.json). */
  pasta: string;
  /** Scripts dentro da pasta: o instalador recebe MODULO_ID, MODULO_DIR, MODULO_ENV e MODULO_OPCOES. */
  instalar: string;
  desinstalar: string;
  credenciais: ModuloCredencial[];
  opcoes: ModuloOpcao[];
  /** Só nestes gateways do WhatsApp (vazio = qualquer um). */
  gateways: ModuloGateway[];
  /** Avisos do que a máquina precisa ter (Chrome logado, ffmpeg…), mostrados no cartão. */
  requisitos: string[];
  /** A ficha (página Módulos): categoria, pedidos de exemplo, guia, script de teste e primeiros passos. */
  categoria: string;
  exemplos: string[];
  guia: ModuloGuia;
  /** Script de teste na pasta do módulo (`testar.sh`); null = o módulo não sabe se testar. */
  testar: string | null;
  passos: ModuloPasso[];
  /** Página própria do módulo (um serviço web dele na máquina, aberto num <webview> isolado); null = não tem. */
  pagina: ModuloPagina | null;
  /**
   * O módulo trabalha pela ponte "Este computador" (o agente da máquina remota mexendo numa pasta do computador da
   * pessoa). Onde o app não tem a ponte (no Windows, por enquanto), ele não liga: ligado, travaria o agente sem dar o
   * caminho do computador.
   */
  precisaPonte: boolean;
  /** O módulo pode avisar (`GET /__meu-bot/avisos` do serviço da página); só para quem marca "Avisar neste computador". */
  avisos: boolean;
  /** Ids dos módulos que este usa (folhas → generativo): o app liga cada um antes dele. */
  requer: string[];
  /**
   * O módulo veio do repositório próprio dele (importado pelo link ou entrada `repo` de um agregador), fixado neste
   * commit; null = pasta do repositório do produto.
   */
  repo: { url: string; commit: string } | null;
}

/** Entrada `repo` do agregador, antes de o app baixar o repositório dela. `commit` null = o último; `id` null = o do repositório. */
export interface ModuloRepoRef { url: string; commit: string | null; id: string | null }
/** De onde veio um módulo importado pelo link nesta máquina (o origem.json dele). */
export interface ModuloOrigem { url: string; repositorio: string; commit: string; em: string | null }
/**
 * Prévia de um módulo pelo link: o que o repositório traz, antes de instalar. `commit` é o que será instalado
 * (fixado); `arquivos` vem cortado em 200, `total` é a contagem inteira. `atual`: o commit já importado do mesmo
 * repositório nesta máquina (a prévia é uma atualização). `substitui`: o módulo com o mesmo id que este troca (um fork
 * no lugar do original, ou o módulo de um produto); `repositorio` null = veio de um produto. Instalar pede confirmação.
 * `recusa`: por que não dá para instalar aqui (a porta de outro módulo). `mbp`: a versão do protocolo (meu-bot-protocol)
 * que o `modulos.json` segue; o repositório que não diz segue a 1.
 */
export interface ModuloPrevia {
  url: string; repositorio: string; commit: string; data: string | null;
  produto: string; mbp: number; modulo: Modulo;
  arquivos: string[]; total: number; bytes: number;
  atual: string | null;
  substitui: { id: string; rotulo: string; repositorio: string | null } | null;
  recusa: string | null;
}
export type ModuloPreviaResultado = { ok: true; previa: ModuloPrevia } | { ok: false; erro: string };

/** A página do módulo: o rótulo da aba, a porta do serviço na máquina (só 127.0.0.1) e o caminho de entrada. */
export interface ModuloPagina { rotulo: string; porta: number; caminho: string }
/** Para o <webview>: o endereço pelo forward local (com o token) e a partição que o main aceita. */
export interface ModuloPaginaAberta { url: string; particao: string }
/** O que o módulo respondeu sobre a planilha (a prévia ou o resultado), em texto puro. */
export interface ModuloPlanilhaResultado { mensagem: string; linhas: string[]; podeImportar: boolean }

/** O guia da ficha: para que serve, os cuidados, parágrafos a mais e o link do guia completo (só https). */
export interface ModuloGuia { paraQue: string; cuidados: string[]; texto: string[]; completo: string | null }
/**
 * Um passo dos primeiros passos. `conclui`: credenciais (todas preenchidas), ligado, testado (último teste ok),
 * opcao:<chave> (a opção tem valor) ou manual (a pessoa marca com o `botao`). `pergunta`: leva ao chat do agente.
 */
export interface ModuloPasso { id: string; titulo: string; texto: string; conclui: string; botao: string; pergunta: string }
export interface ModuloFerramenta { nome: string; descricao: string }
/** O último teste de conexão do módulo nesta máquina (guardado no Mac). */
export interface ModuloTeste { ok: boolean; em: string; ferramentas: ModuloFerramenta[]; erro: string | null }

/** O que a máquina diz de um módulo. */
export interface ModuloEstado {
  ligado: boolean;
  /** Versão instalada; null = nunca instalado. */
  versao: string | null;
  /** Chaves de credencial que já têm valor (só os nomes). */
  preenchidas: string[];
  opcoes: Record<string, string | number | boolean>;
}

export interface ModuloVista extends Modulo { estado: ModuloEstado; desatualizado: boolean; /** null = nunca testado nesta máquina. */ teste: ModuloTeste | null; /** Por que não liga neste app (`indisponivelAqui`); null = liga. */ indisponivel: string | null; /** Importado pelo link nesta máquina (Meus módulos); null = veio de um produto. */ origem: ModuloOrigem | null }

/** Os módulos de um produto (o app tem o fixo dele e os add-ons com módulos na licença da máquina: uma lista por produto). */
export interface ModulosLista {
  /** Nome do produto dono dos módulos (o add-on na licença). */
  produto: string;
  /** Rótulo do add-on no catálogo ("Módulos do Diego"). */
  rotulo: string;
  modulos: ModuloVista[];
  /** O add-on está liberado na licença desta máquina. */
  liberado: boolean;
  /** Gateway do WhatsApp da máquina; null = nenhum. */
  gateway: ModuloGateway | null;
  /** De onde vieram os módulos (o repositório baixado) e o estado da última tentativa. */
  fonte: FonteModulos;
  /** Não deu para ler a máquina (SSH caiu): a lista vem assim mesmo, sem ligar nem desligar. */
  erroMaquina: string | null;
  /** O que deu errado no manifesto deste produto (inválido, id repetido de outro produto); vazio = nada. */
  avisos: string[];
  /**
   * Só em "Meus módulos": os importados que estão na máquina e que este computador não conseguiu mostrar (a cópia do
   * repositório não está aqui e não deu para baixar, ou o manifesto dela não se lê; o motivo vai em `avisos`), com o
   * que a máquina disse de cada um. Quem anota onde um módulo está ligado conta com eles
   * (shared/modulos-listagem.ts).
   */
  naoMostrados?: ModuloNaoMostrado[];
}
/**
 * Um módulo importado que a máquina tem e a listagem não mostra: o id e se a máquina o tem ligado. `porta`: a da página
 * do módulo de produto com o mesmo id, quando este app traz um (sem ficha, é a única que se conhece dele; a prévia de
 * importar a conta como ocupada). Sem a chave = não se sabe.
 */
export interface ModuloNaoMostrado { id: string; ligado: boolean; porta?: number }

/** A última tentativa de baixar o repositório dos módulos (nunca, atualizado, em dia, ou o motivo de não ter dado). */
export type EstadoFonte = "nunca" | "atualizado" | "em-dia" | "sem-acesso" | "sem-rede" | "sem-git" | "erro";
/** O repositório de módulos baixado neste Mac, como a página mostra. */
export interface FonteModulos {
  /** "dono/nome" (nunca com usuário ou senha). */
  repositorio: string;
  url: string;
  estado: EstadoFonte;
  commit: string | null;
  atualizadoEm: string | null;
  /** Há uma cópia baixada desta mesma URL. */
  baixados: boolean;
  /** Os módulos baixados aparecem (sem acesso, nunca). */
  visiveis: boolean;
  /** "Módulos de dono/nome · commit abc1234 · atualizado há 5 min". */
  linha: string;
  /** O aviso do estado; "" quando não há o que avisar. */
  mensagem: string;
}

export interface ModuloResultado { ok: boolean; log: string[] }

/**
 * Comprar o add-on de um produto de módulos direto na página Módulos (Este Mac, licença da conta). A oferta vem do
 * catálogo do ambiente (o mesmo config.js que o console lê: src/main/modulos/modulos-assinar-core.ts); o preço nunca
 * fica fixo no app.
 */
export interface ModuloOferta {
  /** A janela é Este Mac (a licença é a da conta meu-bot). Numa máquina por SSH a pessoa também assina sozinha: pago, a licença da conta vai para a máquina. */
  local: boolean;
  /** Máquina por SSH: o add-on já está na licença da conta e falta só levá-la a esta máquina ("Liberar nesta máquina"). Em Este Mac é sempre false. */
  naConta: boolean;
  /** O add-on à venda neste ambiente (preço e página do Marketplace); null = fora do catálogo, pagamentos desligados ou o catálogo não respondeu. */
  aVenda: { rotulo: string; centavos: number; slug: string | null } | null;
}
/** "Assinar": o checkout foi aberto no navegador, ou o motivo de não ter aberto. */
export type ModuloAssinarResultado =
  | { ok: true }
  /** `ja-tem`: a conta já tem o add-on (409): vale conferir a licença na hora. */
  | { ok: false; motivo: "ja-tem" | "sem-sessao" | "desligado" | "outro"; erro: string };
/**
 * "Já paguei, conferir" e a espera automática. `problema` só aparece numa máquina por SSH, quando o add-on já está na
 * conta mas a licença dela não chegou à máquina: `sem-vaga` (a conta já usa a licença em outras máquinas; `ocupadas`
 * traz os nomes, se o servidor mandou), `outra-conta` (a máquina usa a licença de outra conta) ou `outro`.
 */
export interface ModuloConferirResultado {
  liberado: boolean;
  problema?: { motivo: "sem-vaga" | "outra-conta" | "outro"; erro: string; ocupadas: string[] };
}
