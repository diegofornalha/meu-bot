/**
 * Contrato · Recurso do app, lado do processo principal. Só tipos; reexportado por src/shared/ipc.ts. O lado da janela
 * está em src/renderer/recursos/api.ts. Este arquivo não importa nada: o repositório de um recurso guarda uma cópia
 * dele para se conferir sozinho, e no empacotamento o core confere o código contra este aqui.
 *
 * Um recurso (docs/guia/recursos.md) é uma função opcional do app que mora num repositório próprio: `recurso.json`
 * e a pasta `codigo/`, com `main.ts` (processo principal) e `pagina.ts` (janela). O core compila os dois no
 * empacotamento, do commit escrito em `recursos.json`, e o código vai dentro do asar (scripts/recursos.mjs). Cada
 * app leva os recursos da lista do produto (`Produto.recursos`); quem liga e desliga é a pessoa, em Configurações.
 * Do core, o código só faz `import type` deste contrato: o que precisa chega por argumento.
 *
 * Desde a versão 2 um recurso pode ser um **adicional** (campo `adicional` do `recurso.json`): em vez do interruptor
 * de Configurações, ele ganha o cartão do bloco "Adicionais" da página Módulos, no padrão do Tema pelo chat: o mesmo
 * repositório traz o módulo (`modulos.json`) que a pessoa instala em cada máquina pelo "Instalar" do cartão, e o
 * recurso só roda na janela da máquina em que o módulo está ligado, para quem tem o add-on. Quem libera (preço, teste
 * grátis, super admin), qual é o módulo e qual é o repositório, tudo isso é do core, numa tabela dele
 * (src/shared/adicionais.ts): o repositório do recurso diz o add-on, nunca a regra.
 */

/**
 * Versão deste contrato. O `recurso.json` diz qual o recurso fala (`api`); o core recusa a que ele não conhece.
 * 1: o recurso da barra do Navegador. 2: acrescenta o `adicional` do manifesto e a `conversa` da janela
 * (src/renderer/recursos/api.ts). 3: acrescenta, na `conversa`, os arquivos da mensagem (`cuidarDosArquivos`) e o
 * aviso (`avisar`). Nenhuma versão tirou nada da anterior: quem fala 1 ou 2 segue valendo.
 */
export type RecursoApiVersao = 1 | 2 | 3;

/**
 * O recurso que é um adicional (desde a `api` 2): o cartão dele no bloco "Adicionais" da página Módulos. O nome e a
 * descrição do cartão são o `rotulo` e a `descricao` do manifesto; o selo, a origem ("Assinada na sua conta."), o
 * preço e os botões são do core, iguais para todos. As quatro frases daqui são inteiras, com ponto final.
 */
export interface AdicionalDoRecurso {
  /** O add-on que libera (`meu-bot-<nome>`). Tem de estar na tabela do core (src/shared/adicionais.ts). */
  addon: string;
  /** O ícone do cartão: um nome da lista do core (src/renderer/lib/icones.ts); o que ela não tem vira o ícone padrão. */
  icone: string;
  /** Onde ele age, embaixo do nome no cartão ("Conversa"). Até 40 caracteres. */
  area: string;
  /** A concordância de "Incluído"/"Incluída" e "Assinado"/"Assinada" na frase do cartão: "o" ou "a". */
  genero: "o" | "a";
  /** Com o direito e sem o módulo nesta máquina ("Falta instalar"), depois da origem: o que instalar muda. Até 200 caracteres. */
  falta: string;
  /** Com o módulo ligado nesta máquina, depois da origem: onde a pessoa vê o adicional agindo. Até 200 caracteres. */
  ligado: string;
  /** Com o módulo na máquina, desligado: o que a pessoa ganha ao ligar. Até 200 caracteres. */
  desligado: string;
  /** Sem o direito, antes do preço: o que muda para quem assina. Até 300 caracteres. */
  venda: string;
}

/** O `recurso.json` do repositório do recurso. */
export interface RecursoManifesto {
  /** `^[a-z][a-z0-9-]{1,30}$`: o nome da pasta do compilado, da chave em Configurações e dos canais. */
  id: string;
  api: RecursoApiVersao;
  /** Nome do recurso em Configurações › Recursos (ou no cartão dele, quando é um adicional). */
  rotulo: string;
  /** Uma ou duas frases, para a pessoa decidir se liga. */
  descricao: string;
  versao: string;
  /** Desde a `api` 2: este recurso é um adicional. Ausente = recurso comum, com o interruptor em Configurações. */
  adicional?: AdicionalDoRecurso;
}

/** O recurso como a janela o vê (Configurações e o carregador da janela). */
export interface RecursoInfo {
  id: string;
  rotulo: string;
  descricao: string;
  versao: string;
  /**
   * Rodando na janela que perguntou: a pessoa ligou em Configurações ou, no adicional, a conta tem o add-on e o
   * módulo dele está ligado na máquina desta janela (em outra máquina a resposta pode ser outra).
   */
  ligado: boolean;
  /** Ligado, mas o código não carregou ou o `ativar` lançou (o motivo está no log do app). */
  falhou: boolean;
  /** O recurso é um adicional (o cartão dele fica na página Módulos, não em Configurações); null = recurso comum. */
  adicional: AdicionalDoRecurso | null;
  /** O recurso traz `codigo/estilo.css`: a janela liga a folha ao montar e tira ao desmontar. */
  estilo: boolean;
}

/** De onde veio a chamada de um canal: a máquina da janela. Quem diz é o core, nunca o payload. */
export interface RecursoContexto {
  maquina: string;
}

/** Handler de um canal do recurso: recebe o que a página mandou (não confie: valide) e devolve o que ela recebe. */
export type RecursoHandler = (ctx: RecursoContexto, payload: unknown) => Promise<unknown>;

/** Os tipos de resposta que um recurso pode acompanhar: o que um `<video>`/`<audio>` pede e o que a página busca por fetch/XHR. */
export type TipoDeResposta = "media" | "xhr";

/** Uma aba do Navegador: a máquina da janela e o id da aba (o mesmo que a janela recebe em `abaAtiva`). */
export interface IdDaAba {
  maquina: string;
  aba: number;
}

/** Uma resposta que uma aba do Navegador começou a receber. Só leitura: nada do pedido pode ser alterado. */
export interface RespostaDaAba extends IdDaAba {
  url: string;
  status: number;
  tipo: TipoDeResposta;
  /** Cabeçalhos da resposta, com os nomes como o servidor mandou. */
  cabecalhos: Record<string, string[]>;
  /** A página que fez o pedido (o `referrer` dele, ou o endereço da aba). */
  pagina: string | null;
}

export interface AbaDoNavegador {
  url: string;
  titulo: string;
}

export interface OpcoesDeBusca {
  /** A página em nome de quem o pedido sai: o core monta o Referer que o navegador mandaria. */
  pagina?: string | null;
  cabecalhos?: Record<string, string>;
  sinal?: AbortSignal;
}

/** A resposta de `navegador.buscar`: os cabeçalhos em minúsculas e o corpo aos pedaços. */
export interface RespostaDeBusca {
  status: number;
  /** O endereço final, depois dos redirecionamentos. */
  url: string;
  cabecalhos: Record<string, string>;
  corpo: AsyncIterable<Uint8Array>;
}

/** O que o core entrega a `ativar`, no processo principal. Estreito de propósito: o que faltar entra no core, para todos. */
export interface RecursoMainApi {
  /** Pasta só do recurso, dentro dos dados do app (`<dados>/recursos/<id>`). O core não a cria. */
  readonly pastaDados: string;
  /** A pasta Downloads deste computador. */
  readonly pastaDownloads: string;
  /** Uma linha no log do app, já com o nome do recurso na frente. */
  log(linha: string): void;
  /**
   * Registra um canal que a página chama com `invocar(nome, payload)`. Nome: `^[a-z][a-z0-9-]{0,40}$`, uma vez só.
   * Só durante o `ativar`, como as inscrições de `navegador`: depois dele a lista está fechada.
   */
  canal(nome: string, handler: RecursoHandler): void;
  /** Manda um aviso às janelas da máquina; chega em `aoEvento` da página. */
  publicar(maquina: string, payload: unknown): void;
  /** Mostra no Finder (ou no Explorador) um arquivo que está em `pastaDownloads` ou em `pastaDados`; fora delas, lança. */
  mostrarArquivo(caminho: string): void;
  /** Manda para a Lixeira um arquivo dessas mesmas duas pastas; fora delas, rejeita. */
  jogarNaLixeira(caminho: string): Promise<void>;
  readonly navegador: {
    /** Acompanha as respostas desses tipos nas abas de página do Navegador, em todas as máquinas abertas. */
    aoResponder(tipos: readonly TipoDeResposta[], ouvinte: (r: RespostaDaAba) => void): void;
    /** A aba foi para outra página. */
    aoNavegar(ouvinte: (aba: IdDaAba) => void): void;
    /** A aba fechou. */
    aoFechar(ouvinte: (aba: IdDaAba) => void): void;
    /** A aba agora, ou null se ela não existe mais. */
    aba(maquina: string, aba: number): AbaDoNavegador | null;
    /**
     * Busca um endereço http(s) pela sessão do Navegador da máquina: os cookies dela e o Referer da `pagina`. Rejeita
     * quando o Navegador dessa máquina não está aberto, quando o servidor emudece e quando o `sinal` cancela.
     */
    buscar(maquina: string, url: string, opc?: OpcoesDeBusca): Promise<RespostaDeBusca>;
  };
}

/** O que `ativar` devolve: o core chama `encerrar` ao desligar o recurso e ao sair do app (downloads, processos filhos). */
export interface RecursoMain {
  encerrar(): void;
}

/** `codigo/main.ts` exporta `ativar` com esta assinatura. O `ativar` não inicia nada que o `encerrar` devolvido não pare. */
export type AtivarRecurso = (api: RecursoMainApi) => RecursoMain;

/** Payload do canal IPC `recurso:invoke`, o único por onde a página de um recurso fala com o processo principal. */
export interface RecursoInvoke {
  recurso: string;
  nome: string;
  payload: unknown;
}

/** Payload do evento `recurso:evento`: o que o `publicar` de um recurso mandou às janelas da máquina. */
export interface RecursoEvento {
  recurso: string;
  payload: unknown;
}
