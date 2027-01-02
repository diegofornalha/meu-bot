/**
 * Página "Módulos": o produto fixo do app (caps.modulos, como no meu-bot-video-staging) e os add-ons com módulos na
 * licença da máquina. É esta página que diz o que é módulo: o que a pessoa liga e desliga aqui, seja módulo de
 * repositório ou módulo do app (vocabulário, catálogo e a ordem dos blocos em docs/guia/modulos.md). As vistas:
 * - a lista: "Módulos gratuitos" (os agentes de IA, modulos-gratis-core.ts, e o "Jogo da cobrinha", que se instala pelo cartão dele), o bloco "Já incluído" (o que é do próprio meu-bot: o CRM, um cartão com instalar, abrir e configurar, que
 *   não é um módulo) e um bloco por produto, com de onde os módulos vieram (o repositório dele, baixado com git) e um cartão por módulo;
 * - "Meus módulos": importar pelo link do repositório de um módulo (de qualquer dono: o fork de alguém vale igual), com
 *   a prévia antes de instalar, e os importados com Atualizar e Remover;
 * - a faixa "Para quem cria" no alto da lista e o guia "Como criar um módulo" que ela abre (modulos-vitrine.ts);
 * - a ficha de um módulo: cabeçalho com o estado e "Testar conexão", "O que dá para pedir" (vai ao chat), as abas
 *   Visão geral (configurar, ligar, conexão e o guia em resumo), Ferramentas (do último teste), Guia e Primeiros
 *   passos, e a coluna Detalhes.
 * Tudo o que a ficha mostra vem do modulos.json do repositório (modulos-core.ts): é texto puro, desenhado com `el`,
 * nunca HTML. O estado mora na máquina (main › modulos/modulos.ts); aqui só se mostra e se pede.
 */
import type { AdicionalEstado, AnexosEstado, MaisContasEstado, AcessoWebEstado, PerguntasEstado, ControleExternoEstado, MeuBotApi, ModuloAssinarResultado, ModuloConferirResultado, ModuloOferta, ModuloPasso, ModuloPrevia, ModuloVista, ModulosLista, RecursoInfo, TemaEstado } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { ehIcone, icone, type NomeIcone } from "../lib/icones.js";
import { carregando } from "../lib/carregando.js";
import type { PageTab } from "../lib/pages-types.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { moduloReferenceText } from "../lib/reference.js";
import { acoesDoItem, ligaDireto, passoFeito, situacao, tempoDesde } from "./modulos-ficha.js";
import { cartaoCrm, type CrmCartaoEstado } from "./modulos-crm.js";
import { COBRINHA, cartaoCobrinha, chaveDaTelaVazia, chaveDosVistosNaTelaVazia, guardarTelaVazia, lerTelaVazia, telaVaziaEhPadrao, telaVaziaPadrao, telaVaziaVale } from "./modulos-cobrinha.js";
import type { VistaDoCartao } from "../lib/cartao-adicional.js";
import { regraDoAdicional } from "../../shared/adicionais.js";
import { comConfigurar, vistaDoAdicional } from "../recursos/adicional-core.js";
import { DESCRICAO_ACESSO_WEB, cartaoAcessoWeb } from "../lib/acesso-web-core.js";
import { DESCRICAO_MAIS_CONTAS, cartaoMaisContas } from "../lib/contas-claude-adicional-core.js";
import { MODULO_TEMA, REPO_TEMA } from "../../shared/tema.js";
import { DESCRICAO_TEMA, cartaoTema, type ModuloDoTema } from "./modulos-tema-core.js";
import { MODULO_SUGESTOES, REPO_SUGESTOES } from "../../shared/perguntas.js";
import { MODULO_ACESSO_WEB, MODULO_COBRINHA, MODULO_CONTAS_CLAUDE, MODULO_CONTROLE_EXTERNO, REPO_ACESSO_WEB, REPO_COBRINHA, REPO_CONTAS_CLAUDE, REPO_CONTROLE_EXTERNO } from "../../shared/modulos-do-app.js";
import { ehSemFicha, fraseSemImportados, moduloLigadoNaListagem, moduloNaJanela } from "../../shared/modulos-listagem.js";
import { DESCRICAO_SUGESTOES, cartaoSugestoes } from "./modulos-sugestoes-core.js";
import { DESCRICAO_CONTROLE_EXTERNO, cartaoControleExterno } from "../lib/controle-externo-core.js";
import { listasDoApp } from "../lib/pagina-unica.js";
import { caminhoDoMarketplace, proximaConferencia, textoDaEspera, textoDoProblema, vistaDaOferta, type EsperaCompra } from "./modulos-oferta-core.js";
import { CHAVE_FAIXA_FECHADA, ROTULO_DO_GUIA, WHATSAPP_PUBLICAR, fraseDoTopo } from "./modulos-vitrine-core.js";
import { CATEGORIA_GRATIS, MODULOS_GRATIS, TEXTO_GRATIS, TEXTO_GRATIS_SEM_AGENTES, TITULO_GRATIS, cartaoGratis } from "./modulos-gratis-core.js";
import { codigoDaResposta } from "./modulos-resposta-core.js";
import { ABAS_POR_MODULO, idDaAba, tituloDaAba, agentesDepoisDaListagem, chaveDaLateral, chaveDosAgentes, chaveDosDecididos, destinoDaLinha, esquecerModulo, estaNaLateral, ganhaLinhaSozinho, incluirLigados, lerDaLateral, lerDecididos, marcarNaLateral, renomearNaLateral, type ModuloNaLateral } from "./modulos-lateral-core.js";
import { botaoComIcone, estadoVazio, faixaParaQuemCria, guiaDeCriar, linhaDeOrigem, topoDaLista, vistosDeImportar } from "./modulos-vitrine.js";

export interface ModulosPageDeps {
  panelsEl: HTMLElement;
  definePage(id: string, title: string, panel: HTMLElement, render: () => void): PageTab;
  openPage(page: PageTab): void;
  armConfirm(btn: HTMLButtonElement, label: string, run: () => void): void;
  api: Pick<MeuBotApi, "modulosAbrirPagina" | "modulosAvisos" | "modulosAvisar" | "modulosAvisosVistos" | "modulosPlanilha" | "modulosAtualizarFonte" | "modulosListar" | "modulosPrevia" | "modulosImportar" | "modulosRemover" | "modulosLigar" | "modulosDesligar" | "modulosTestar" | "modulosCredenciais" | "modulosOpcoes" | "modulosOferta" | "modulosAssinar" | "modulosConferirCompra" | "openExternal" | "contaAbrirConsole" | "on">;
  /** Leva uma pergunta pronta ao chat do agente (o mesmo caminho dos tutoriais). */
  goToChat(message: string, hint: string): Promise<void>;
  /** Máquina desta janela (as marcações dos primeiros passos são por máquina); lida na hora, não na montagem. */
  host(): string;
  /** O nome da máquina como o app o mostra (apelido incluído), para o ID da página do módulo (lib/reference.ts). */
  maquina(): string;
  /**
   * O CRM do meu-bot, para o cartão do bloco "Já incluído": o estado é o do guia do CRM (crm-guia.ts), montado no
   * renderer; instalar, abrir e configurar são os mesmos caminhos do guia. null = app sem máquina para instalar.
   */
  /**
   * Há produto de módulos nesta máquina (o fixo do app ou um add-on em vigor)? Sem nenhum, a página é só o "Já incluído":
   * não consulta os módulos (o main responde com erro quando a máquina não tem produto) nem oferece atualizá-los.
   */
  temProdutos(): boolean;
  crm: { estado(): CrmCartaoEstado; atualizar(): Promise<void>; instalar(): Promise<void>; abrirNoGmail(): void; configurar(): void } | null;
  /**
   * App de página única ou de máquina fixa, com produto de módulos fixo (lib/pagina-unica.ts, produtoSoDoApp): a página mostra só os
   * módulos dele (quem monta passa `crm: null`, sem o "Já incluído"). null = todos os produtos da máquina.
   */
  soDoProduto: string | null;
  /**
   * O módulo "Jogo da cobrinha" do bloco "Módulos gratuitos" (modulos-cobrinha.ts): o cartão instala o módulo dele
   * (shared/modulos-do-app.ts) e a cobrinha vale na máquina em que ele está ligado. `ligada`: o que o app já sabia desta
   * máquina (vale enquanto a lista dela não chega). `tutorial` abre o guia que mostra como pôr e tirar (null = este app
   * não mostra esse tutorial). null = app de página única, que não tem tela sem abas.
   */
  cobrinha: { ligada(): boolean; tutorial: (() => void) | null } | null;
  /**
   * Os adicionais que são recursos do app (src/shared/adicionais.ts: a "Fila de mensagens" e os "Anexos na
   * conversa"): o código de cada um mora no repositório dele, e o cartão sai do `recurso.json` de lá e da lista de
   * módulos desta página (recursos/adicional-core.ts › vistaDoAdicional), no molde do cartão do Tema: instala o módulo
   * do repositório, em vez de ligar e desligar. `lista` são os que este app leva; o direito de cada um é o da conta
   * (recursos/adicionais.ts). null = app sem conversa. Aparecem também no app de um produto só (o Compartilhado), que
   * não mostra o "Já incluído".
   */
  adicionaisDeRecurso: { lista(): readonly RecursoInfo[]; estado(addon: string): AdicionalEstado | null; assinar(addon: string): Promise<ModuloAssinarResultado>; conferir(addon: string): Promise<AdicionalEstado>; /** O que o core oferece a mais no cartão de um adicional que vale nesta máquina (na Status line, "Escolher o que aparece": abre o guia dela, fora da lista); null = nada. */ configurar(addon: string): { rotulo: string; abrir(): void } | null } | null;
  /** O adicional "Controle externo (MCP)" (lib/controle-externo-core.ts › cartaoControleExterno); ligar e escolher ficam em Configurações. */
  controleExterno: { estado(): ControleExternoEstado | null; assinar(): Promise<ModuloAssinarResultado>; conferir(): Promise<ControleExternoEstado>; mudar(ligar: boolean): Promise<void>; /** "Escolher o que ele vê": abre Configurações › Controle externo (MCP). */ configurar: () => void } | null;
  /**
   * O adicional "Acesso pela web" (lib/acesso-web-core.ts › cartaoAcessoWeb): só aparece para quem tem ou pode comprar.
   * Como o Tema pelo chat, é também um módulo com repositório próprio (shared/modulos-do-app.ts): assinado, o cartão
   * instala o módulo, e só então aparece o "Permitir acesso pela web". `detalhes` = o endereço e os navegadores.
   */
  acessoWeb: { estado(): AcessoWebEstado | null; assinar(): Promise<ModuloAssinarResultado>; conferir(): Promise<AcessoWebEstado>; mudar(ligar: boolean): Promise<void>; detalhes(): HTMLElement | null } | null;
  /** O adicional "Mais contas do Claude" (lib/contas-claude-adicional-core.ts › cartaoMaisContas), sem ligar e desligar; null no app de máquina fixa (o Compartilhado). */
  maisContas: { estado(): MaisContasEstado | null; assinar(): Promise<ModuloAssinarResultado>; conferir(): Promise<MaisContasEstado>; mudar(ligar: boolean): Promise<void>; /** "Gerenciar contas": abre a lista, no tutorial das contas. */ configurar: () => void } | null;
  /**
   * O adicional "Tema pelo chat" (modulos-tema-core.ts › cartaoTema), que é também um módulo com repositório
   * próprio: assinado, o cartão instala, liga e abre a ficha dele. Só aparece para quem tem ou pode comprar. null = app
   * que não muda de tema (shared/tema.ts › temTema).
   */
  tema: { estado(): TemaEstado | null; assinar(): Promise<ModuloAssinarResultado>; conferir(): Promise<TemaEstado>; mudar(ligar: boolean): Promise<void>; /** "Personalizar": abre Configurações › Aparência. */ configurar: () => void } | null;
  /**
   * O adicional "Sugestões" (modulos-sugestoes-core.ts › cartaoSugestoes): o agente pergunta com opções para clicar.
   * Como o Tema pelo chat, é também um módulo com repositório próprio: o direito é da conta e quem liga em cada máquina
   * é o módulo, que o cartão instala, liga e abre. Só aparece para quem tem ou pode comprar; null no app sem conversa
   * e no de máquina fixa.
   */
  sugestoes: { estado(): PerguntasEstado | null; assinar(): Promise<ModuloAssinarResultado>; conferir(): Promise<PerguntasEstado>; mudar(ligar: boolean): Promise<void> } | null;
  /** O bloco "Módulos gratuitos" (modulos-gratis-core.ts): só no meu-bot; nos derivados, quem escolhe os módulos é a ficha. */
  gratuitos: boolean;
  /** App de máquina fixa (o Compartilhado): a frase do topo fala do "seu compartilhado". */
  maquinaCompartilhada: boolean;
  /** Os módulos marcados com "Mostrar na lateral" mudaram (ou os nomes deles): a lateral se repinta. */
  aoMudarLateral?: (lista: ModuloNaLateral[]) => void;
  /** Páginas de adicional que esta janela tem e se a linha de cada uma está na lateral (lib/paginas-na-lateral-core.ts). */
  paginasNaLateral?: { lista(): { id: string; rotulo: string; oQueE: string; mostrar: boolean }[]; mudar(id: string, mostrar: boolean): void };
  /** O módulo da tela sem abas mudou ("Abrir ao fechar todas as abas", na ficha): a tela, as colunas vazias e o guia acompanham. */
  aoMudarTelaVazia?: () => void;
}

type Aba = "geral" | "ferramentas" | "guia" | "passos";
/** A lista "Meus módulos" (main › modulos.ts, IMPORTADOS): os importados pelo link nesta máquina. */
const IMPORTADOS = "importados";
const tamanho = (bytes: number): string => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
/** A compra de um produto não liberado (Este Mac ou máquina por SSH): o que está em andamento, a espera do pagamento e o último recado. */
interface Compra { ocupado: "assinando" | "conferindo" | null; espera: EsperaCompra | null; erro: string | null; info: string | null }

export function mountModulosPage(deps: ModulosPageDeps): { open: () => void; repintarLista: () => void; pedirPlanilha: (a: { id: string; rotulo: string; link: string; aba: string; tipo: string }) => void; responderPagina: (id: string, ref: string) => void; abrirAba: (a: { id: string; caminho: string; titulo: string }) => "aberta" | "limite" | "sem-pagina"; /** A página na lista, mesmo que tenha ficado na ficha de um módulo: para quem manda procurar um cartão dela. */ abrirNaLista: () => void; naLateral: () => ModuloNaLateral[]; /** O módulo tem aviso que a pessoa ainda não viu (o ponto na linha dele). */ comAviso: (id: string) => boolean; /** Os módulos de agente ligados, para o menu de modos. */ agentes: () => ModuloNaLateral[]; tirarDaLateral: (id: string) => void; abrirDaLateral: (id: string) => Promise<void>; /** Pedidos de fora da página (a lista dos MCPs, conversa/mcps.ts). */ situacaoDoModulo: (id: string) => Promise<ModuloDoTema>; rotuloDoModulo: (id: string) => string | null; instalarPeloLink: (repositorio: string) => Promise<void>; abrirFichaDoModulo: (id: string, ligar: boolean) => Promise<void>; daTelaVazia: () => ModuloNaLateral | null; escolherTelaVazia: (m: ModuloNaLateral | null) => void; prepararTelaVazia: () => Promise<void> | null } {
  const panel = el("section", "acervo-panel modulos-panel"); panel.hidden = true;
  deps.panelsEl.append(panel);
  let page: PageTab | null = null;
  /** Uma lista por produto de módulos da máquina; null = ainda não lida. */
  let listas: ModulosLista[] | null = null;
  let erro: string | null = null;
  let lendo = false;
  let baixando = false;
  /** Ficha aberta (id do módulo) e a aba dela; null = a lista. */
  let aberto: string | null = null;
  let aba: Aba = "geral";
  /** O guia "Como criar um módulo" no lugar da lista. */
  let guia = false;
  /** O campo do link de "Meus módulos" (da última pintura) e o pedido de levar o foco a ele depois de pintar. */
  let campoImportar: HTMLInputElement | null = null;
  let focarImportar = false;
  /** Módulo com ação em andamento (só um por vez) e o que cada um disse por último. */
  let ocupado: string | null = null;
  const logs = new Map<string, { linhas: string[]; ruim: boolean }>();
  const rascunhoCred = new Map<string, Record<string, string>>();
  const rascunhoOpc = new Map<string, Record<string, string | number | boolean>>();
  /** Importar pelo link: o link no campo, a prévia aberta, a troca confirmada (fork no lugar de outro) e o recado. */
  const imp: { link: string; previa: ModuloPrevia | null; lendo: boolean; trocar: boolean; msg: { text: string; bad: boolean } | null; removendo: string | null } = { link: "", previa: null, lendo: false, trocar: false, msg: null, removendo: null };

  /** Oferta de cada produto não liberado (lida uma vez por abertura da página) e a compra em andamento. */
  const ofertas = new Map<string, ModuloOferta>();
  const lendoOferta = new Set<string>();
  const compras = new Map<string, Compra>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  deps.api.on("modulos:progress", ({ id, line }) => {
    const l = logs.get(id) ?? { linhas: [], ruim: false };
    logs.set(id, { linhas: [...l.linhas, line].slice(-8), ruim: false });
    if (!panel.hidden) render();
  });

  /* ---------- avisos de módulo ("Avisar neste computador"; main › modulos-avisos.ts) ---------- */
  let avisam: { ligados: string[]; pontos: string[] } = { ligados: [], pontos: [] };
  const receberAvisos = (a: { ligados: string[]; pontos: string[] }): void => { avisam = a; deps.aoMudarLateral?.(naLateral()); if (!panel.hidden) render(); };
  deps.api.on("modulos:avisos", receberAvisos);
  void deps.api.modulosAvisos().then(receberAvisos).catch(() => { /* sem isto só falta o ponto; a próxima mudança chega pelo evento */ });

  /* ---------- marcações à mão dos primeiros passos (por máquina, neste Mac) ---------- */
  /** A lista (o produto) de um módulo: os ids não se repetem entre produtos (o main ignora o repetido). */
  const listaDo = (id: string): ModulosLista | undefined => listas?.find((l) => l.modulos.some((x) => x.id === id));
  const chaveMarcas = (m: ModuloVista): string => `modulos:passos:${listaDo(m.id)?.produto ?? ""}:${deps.host()}:${m.id}`;
  const marcas = (m: ModuloVista): string[] => { try { const v = JSON.parse(localStorage.getItem(chaveMarcas(m)) ?? "[]") as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };
  const marcar = (m: ModuloVista, passo: string, feito: boolean): void => {
    const s = new Set(marcas(m)); if (feito) s.add(passo); else s.delete(passo);
    try { localStorage.setItem(chaveMarcas(m), JSON.stringify([...s])); } catch { /* opcional */ }
  };

  /* ---------- "Mostrar na lateral" (por máquina, neste computador; modulos-lateral-core.ts) ---------- */
  const naLateral = (): ModuloNaLateral[] => { try { return lerDaLateral(localStorage.getItem(chaveDaLateral(deps.host()))); } catch { return []; } };
  const gravarLateral = (lista: ModuloNaLateral[]): void => {
    try { localStorage.setItem(chaveDaLateral(deps.host()), JSON.stringify(lista)); } catch { /* opcional */ }
    deps.aoMudarLateral?.(lista);
  };
  const agentes = (): ModuloNaLateral[] => { try { return lerDaLateral(localStorage.getItem(chaveDosAgentes(deps.host()))); } catch { return []; } };
  const decididos = (): string[] => { try { return lerDecididos(localStorage.getItem(chaveDosDecididos(deps.host()))); } catch { return []; } };
  const gravarDecididos = (ids: string[]): void => { try { localStorage.setItem(chaveDosDecididos(deps.host()), JSON.stringify(ids)); } catch { /* opcional */ } };
  /** A escolha da pessoa, na ficha ou no × da linha: fica decidida, e o padrão não volta a marcar. */
  const escolherLateral = (m: ModuloNaLateral, mostrar: boolean): void => {
    gravarDecididos([...new Set([...decididos(), m.id])]);
    gravarLateral(marcarNaLateral(naLateral(), m, mostrar));
  };
  /** O × da linha, na lateral: o módulo continua instalado; "Mostrar na lateral", na ficha, traz a linha de volta. */
  const tirarDaLateral = (id: string): void => {
    escolherLateral({ id, rotulo: id }, false);
    if (aberto === id) render(); // a caixa "Mostrar na lateral" da ficha aberta acompanha
  };
  /* ---------- "Abrir ao fechar todas as abas" (por máquina, neste computador; modulos-cobrinha.ts) ---------- */
  const daTelaVazia = (): ModuloNaLateral | null => { try { return lerTelaVazia(localStorage.getItem(chaveDaTelaVazia(deps.host()))); } catch { return null; } };
  function escolherTelaVazia(m: ModuloNaLateral | null, padrao = false): void {
    if (daTelaVazia()?.id === m?.id) return;
    try {
      if (m === null) localStorage.removeItem(chaveDaTelaVazia(deps.host()));
      else localStorage.setItem(chaveDaTelaVazia(deps.host()), guardarTelaVazia(m, padrao));
    } catch { /* opcional */ }
    deps.aoMudarTelaVazia?.();
  }
  /** Os módulos por que o padrão da caixa já passou nesta máquina; null = ainda nenhuma leitura. */
  const vistosNaTelaVazia = (): string[] | null => { try { const v = localStorage.getItem(chaveDosVistosNaTelaVazia(deps.host())); return v === null ? null : lerDecididos(v); } catch { return []; } };
  const gravarVistosNaTelaVazia = (ids: string[]): void => { try { localStorage.setItem(chaveDosVistosNaTelaVazia(deps.host()), JSON.stringify(ids)); } catch { /* opcional */ } };
  /** O módulo saiu (desligado ou removido): deixa a tela sem abas, e o padrão volta a valer se ele for ligado de novo. */
  function soltarDaTelaVazia(id: string): void {
    const v = vistosNaTelaVazia();
    if (v !== null) gravarVistosNaTelaVazia(v.filter((x) => x !== id));
    if (daTelaVazia()?.id === id) escolherTelaVazia(null);
  }
  /** O padrão: módulo com página ligado pela primeira vez entra marcado. Só com todas as listas lidas, para não tomar por novo o que só não tinha respondido. */
  function marcarTelaVaziaPadrao(ls: ModulosLista[]): void {
    if (deps.cobrinha === null || ls.some((l) => l.erroMaquina !== null)) return;
    let raw: string | null = null; try { raw = localStorage.getItem(chaveDaTelaVazia(deps.host())); } catch { /* opcional */ }
    const vistos = vistosNaTelaVazia();
    const r = telaVaziaPadrao({ vistos, daPessoa: daTelaVazia() !== null && !telaVaziaEhPadrao(raw), cobrinha: cobrinhaNasListas(ls), modulos: ls.flatMap((l) => l.modulos).map((m) => ({ id: m.id, rotulo: m.rotulo, ligado: m.estado.ligado, temPagina: m.pagina !== null })) });
    if (vistos === null || r.vistos.length !== vistos.length) gravarVistosNaTelaVazia(r.vistos);
    if (r.marcar !== null) escolherTelaVazia(r.marcar, true);
  }
  /**
   * O módulo da cobrinha está ligado nesta máquina, pelo que ela acabou de responder. Conta também quando este
   * computador não conseguiu mostrá-lo (shared/modulos-listagem.ts): senão a cobrinha "chegaria" de novo no dia em
   * que a cópia do repositório baixasse, e tomaria a tela sem abas do módulo que a pessoa pôs lá.
   */
  const cobrinhaNasListas = (ls: ModulosLista[]): boolean => moduloLigadoNaListagem(ls, MODULO_COBRINHA) === true;
  /** Como a cobrinha estava na leitura anterior desta página (null = ainda não li): instalada ou ligada agora, ela toma a tela sem abas. */
  let cobrinhaAntes: boolean | null = null;
  function cobrinhaChegou(ls: ModulosLista[]): void {
    if (deps.cobrinha === null || ls.some((l) => l.erroMaquina !== null)) return;
    const agora = cobrinhaNasListas(ls);
    // Como o "Ligar" de antes: a cobrinha que a pessoa acabou de pôr fica no lugar do módulo que estava na tela sem abas.
    if (cobrinhaAntes === false && agora) escolherTelaVazia(null);
    cobrinhaAntes = agora;
  }
  /** A leitura que a tela sem abas espera, e se ela já foi tentada (falhou: a página Módulos abre e diz o porquê). */
  let lendoTelaVazia: Promise<void> | null = null;
  let telaVaziaLida = false;
  /** Antes de abrir o módulo da tela sem abas: null = a lista da máquina já está aqui; senão, a leitura dela. */
  function prepararTelaVazia(): Promise<void> | null {
    if (listas !== null || telaVaziaLida) return null;
    lendoTelaVazia ??= (async () => {
      if (!lendo && !baixando) await ler();
      while (lendo || baixando) await new Promise((r) => setTimeout(r, 150));
      telaVaziaLida = true;
    })();
    return lendoTelaVazia;
  }

  /**
   * A máquina respondeu: o nome de cada módulo marcado segue o do manifesto de agora, e o módulo que aparece ligado pela
   * primeira vez entra na lateral (o padrão; quem desmarcou não volta).
   */
  const acertarNomes = (): void => {
    if (listas === null) return;
    const todos = listas.flatMap((l) => l.modulos);
    const antes = naLateral();
    // Os módulos do app que se instalam (a cobrinha, o Inspector e o Acesso pela web) e o módulo de um adicional da
    // tabela (a Fila de mensagens) não ganham linha sozinhos: não têm página, e o recurso de cada um aparece em outro
    // lugar (modulos-lateral-core.ts › ganhaLinhaSozinho). "Mostrar na lateral", na ficha, segue valendo para quem quiser.
    const padrao = incluirLigados(renomearNaLateral(antes, todos), decididos(), todos.filter((m) => ganhaLinhaSozinho(m.id)).map((m) => ({ id: m.id, rotulo: m.rotulo, ligado: m.estado.ligado })));
    if (padrao.mudou) gravarDecididos(padrao.decididos);
    if (JSON.stringify(antes) !== JSON.stringify(padrao.lista)) gravarLateral(padrao.lista);
    // Desligado (com a máquina respondendo): sai da tela sem abas, que volta ao que era.
    const tela = daTelaVazia();
    if (tela !== null && !telaVaziaVale(tela, listas.filter((l) => l.erroMaquina === null).flatMap((l) => l.modulos).map((m) => ({ id: m.id, ligado: m.estado.ligado })))) soltarDaTelaVazia(tela.id);
    cobrinhaChegou(listas);
    marcarTelaVaziaPadrao(listas);
    // Os agentes do menu de modos: os que a máquina mostrou ligados agora e, do que se sabia, o que esta leitura não
    // desmente (a máquina não respondeu, ou tem o módulo ligado e este computador não conseguiu mostrá-lo). A regra,
    // com os casos, está em modulos-lateral-core.ts.
    try { localStorage.setItem(chaveDosAgentes(deps.host()), JSON.stringify(agentesDepoisDaListagem(agentes(), listas))); } catch { /* opcional */ }
  };

  /* ---------- dados ---------- */
  async function ler(): Promise<void> {
    lendo = true; erro = null; render();
    try { listas = await deps.api.modulosListar(); } catch (e) { erro = ipcErrorText(e); }
    lendo = false; acertarNomes(); render();
  }
  /** Confere o repositório de cada produto (clone na primeira vez, pull depois) e relê a máquina. */
  async function atualizar(): Promise<void> {
    if (baixando) return;
    void deps.crm?.atualizar().then(repintarLista, repintarLista);
    // Sem produto de módulos: só "Meus módulos" (importar pelo link é grátis e não depende de licença).
    if (!deps.temProdutos()) { listas = null; await ler(); return; }
    baixando = true; erro = null; render();
    try { listas = await deps.api.modulosAtualizarFonte(); } catch (e) { erro = ipcErrorText(e); }
    baixando = false; acertarNomes(); render();
  }
  async function acao(id: string, rodar: () => Promise<{ ok: boolean; log: string[] }>): Promise<void> {
    ocupado = id; logs.set(id, { linhas: [], ruim: false }); render();
    try {
      const r = await rodar();
      const antes = logs.get(id)?.linhas ?? [];
      logs.set(id, { linhas: [...antes, ...r.log.filter((l) => !antes.includes(l))].slice(-8), ruim: !r.ok });
    } catch (e) { logs.set(id, { linhas: [ipcErrorText(e)], ruim: true }); }
    ocupado = null;
    await ler();
  }
  /** O módulo que um cartão está desligando agora (o cartão diz "Desligando na máquina…"); null = nenhum. */
  let desligando: string | null = null;
  /** O que não deu ao desligar um módulo pelo botão do item dele na lista; some quando se tenta de novo. */
  const erroDoItem = new Map<string, string>();
  /**
   * O "Desligar" de um cartão da lista, depois da confirmação no botão (o armConfirm mora no clique de cada cartão,
   * como o da ficha): o mesmo caminho do Desligar da ficha, o `desinstalar.sh` na máquina da janela, sem sair da
   * lista. `falhou` recebe a última linha quando não deu, e null ao começar.
   */
  function desligarPeloCartao(id: string, falhou: (linha: string | null) => void): void {
    desligando = id; falhou(null);
    void acao(id, () => deps.api.modulosDesligar(id)).finally(() => { desligando = null; const l = logs.get(id); if (l?.ruim === true) falhou(l.linhas.at(-1) ?? "Não deu para desligar o módulo."); render(); });
  }
  async function testar(m: ModuloVista): Promise<void> {
    await acao(m.id, async () => { const t = await deps.api.modulosTestar(m.id); return { ok: t.ok, log: [t.ok ? `✓ conexão ok · ${t.ferramentas.length} ferramenta(s)` : `✗ ${t.erro ?? "o teste falhou"}`] }; });
  }

  /* ---------- página própria do módulo (uma aba por módulo, com o <webview> do serviço dele) ---------- */
  /** `origem` e `particao`: de onde o <webview> desta página carrega (o forward aberto pelo main); null até abrir. */
  const paginas = new Map<string, { page: PageTab; caixa: HTMLElement; aviso: HTMLElement; modulo: ModuloVista; origem: string | null; particao: string | null }>();
  /** As abas que a página de um módulo abriu (ação `aba`), pelo id da página (`modulo-<id>@<tela>`). */
  const abas = new Map<string, { page: PageTab; caixa: HTMLElement; aviso: HTMLElement; origem: string | null; caminho: string }>();
  /** O módulo como está agora na lista (versão e commit mudam ao atualizar) e o produto dele; sem a lista, o de quando a página abriu. */
  const moduloAgora = (m: ModuloVista): { atual: ModuloVista; fonte: ModulosLista["fonte"] | null } => {
    const dono = listas?.find((l) => l.modulos.some((x) => x.id === m.id));
    return { atual: dono?.modulos.find((x) => x.id === m.id) ?? m, fonte: dono?.fonte ?? null };
  };
  /** O ID que o clique na aba copia (lib/reference.ts): o módulo e a tela em que o <webview> daquela aba está. */
  const referenciaDe = (m: ModuloVista, caixa: HTMLElement) => (): string => {
    const { atual, fonte } = moduloAgora(m);
    let endereco: string | null = null;
    try { endereco = (caixa.querySelector("webview") as (HTMLElement & { getURL?: () => string }) | null)?.getURL?.() ?? null; } catch { /* ainda não anexado */ }
    return moduloReferenceText(atual, deps.maquina(), fonte, endereco);
  };
  /**
   * O <webview> de uma tela de módulo. Sem preload, com sandbox e só a origem do forward: o main confere tudo de novo
   * ao anexar (windows.ts). O tema chega à página só pelo prefers-color-scheme, que o main faz seguir o tema do app.
   */
  function telaDoModulo(particao: string, src: string, rotulo: string, aviso: HTMLElement): HTMLElement {
    const v = document.createElement("webview");
    v.setAttribute("partition", particao);
    // Sem isto o Electron barra o window.open antes do main, e os pedidos da página (/__meu-bot/acao) somem calados.
    // Nenhuma janela abre: o setWindowOpenHandler (windows.ts) responde "deny" a tudo.
    v.setAttribute("allowpopups", "");
    v.setAttribute("webpreferences", "contextIsolation=yes,sandbox=yes,nodeIntegration=no");
    v.className = "computador-webview";
    v.setAttribute("src", src);
    v.addEventListener("did-fail-load", (ev) => {
      const e = ev as Event & { errorCode?: number; isMainFrame?: boolean };
      if (e.isMainFrame === false || e.errorCode === -3) return;
      aviso.replaceChildren(el("p", "hint bad-hint", `A página de ${rotulo} não carregou. Volte em Módulos e abra de novo.`));
    });
    v.addEventListener("render-process-gone", () => { aviso.replaceChildren(el("p", "hint bad-hint", `A página de ${rotulo} parou. Abra de novo pela lateral ou por Módulos.`)); });
    return v;
  }
  async function abrirPagina(m: ModuloVista): Promise<void> {
    if (m.pagina === null) return;
    if (avisam.pontos.includes(m.id)) void deps.api.modulosAvisosVistos(m.id).then(receberAvisos).catch(() => { /* o ponto fica para a próxima abertura */ });
    let p = paginas.get(m.id);
    if (p === undefined) {
      const painel = el("section", "acervo-panel modulo-pagina-panel"); painel.hidden = true;
      const aviso = el("div", "modulo-pagina-aviso"); const caixa = el("div", "modulo-pagina-tela");
      painel.append(aviso, caixa); deps.panelsEl.append(painel);
      p = { page: deps.definePage(`modulo-${m.id}`, m.pagina.rotulo, painel, () => { /* o <webview> se desenha sozinho */ }), caixa, aviso, modulo: m, origem: null, particao: null };
      p.page.referencia = referenciaDe(m, caixa);
      paginas.set(m.id, p);
    }
    const { page: aba, caixa, aviso } = p;
    const pagina = p;
    // A da tela sem abas volta como estava, mesmo depois do × (o <webview> fica no painel escondido): recarregar
    // recomeçaria o jogo do zero. Módulo atualizado, ou página com erro, recarrega.
    const noAr = caixa.childElementCount > 0 && aviso.childElementCount === 0;
    if (noAr && daTelaVazia()?.id === m.id && pagina.modulo.versao === m.versao && pagina.modulo.origem?.commit === m.origem?.commit) { deps.openPage(aba); return; }
    deps.openPage(aba);
    aviso.replaceChildren(carregando(`Abrindo ${m.pagina.rotulo}…`)); caixa.replaceChildren();
    try {
      const r = await deps.api.modulosAbrirPagina(m.id);
      pagina.modulo = m; pagina.particao = r.particao;
      try { pagina.origem = new URL(r.url).origin; } catch { pagina.origem = null; }
      aviso.replaceChildren(); caixa.replaceChildren(telaDoModulo(r.particao, r.url, m.rotulo, aviso));
    } catch (e) { aviso.replaceChildren(el("p", "hint bad-hint", ipcErrorText(e))); }
  }

  /**
   * A página de um módulo pediu outra tela dela numa aba nova (ação `aba`, modulos-pagina-core.ts): o detalhe de uma
   * etapa ao lado do painel, cada aba com o seu ID. O caminho já veio conferido pelo main; aqui ele é sempre resolvido
   * na origem da página que pediu. O mesmo caminho pedido de novo traz a aba para a frente. No máximo
   * `ABAS_POR_MODULO` abertas por módulo: a que passar disso não abre. Quem chama avisa a pessoa do que não abriu
   * ("limite", ou "sem-pagina" quando a página do módulo não está aberta nesta janela).
   */
  function abrirAba(a: { id: string; caminho: string; titulo: string }): "aberta" | "limite" | "sem-pagina" {
    const mae = paginas.get(a.id);
    if (mae === undefined || mae.origem === null || mae.particao === null) return "sem-pagina";
    let src: string;
    try { const u = new URL(a.caminho, mae.origem); if (u.origin !== mae.origem) return "sem-pagina"; src = u.href; } catch { return "sem-pagina"; }
    const pid = idDaAba(a.id, a.caminho);
    let p = abas.get(pid);
    const aberta = p !== undefined && p.page.tabEl !== null;
    if (!aberta && [...abas.entries()].filter(([k, x]) => k.startsWith(`modulo-${a.id}@`) && x.page.tabEl !== null).length >= ABAS_POR_MODULO) return "limite";
    if (p === undefined) {
      const painel = el("section", "acervo-panel modulo-pagina-panel"); painel.hidden = true;
      const aviso = el("div", "modulo-pagina-aviso"); const caixa = el("div", "modulo-pagina-tela");
      painel.append(aviso, caixa); deps.panelsEl.append(painel);
      p = { page: deps.definePage(pid, tituloDaAba(a.titulo, mae.modulo.pagina?.rotulo ?? mae.modulo.rotulo), painel, () => { /* o <webview> se desenha sozinho */ }), caixa, aviso, origem: null, caminho: a.caminho };
      p.page.referencia = referenciaDe(mae.modulo, caixa);
      abas.set(pid, p);
    }
    // Aba fechada antes, a página do módulo reabriu por outro túnel (a origem mudou) ou dois caminhos deram o mesmo id
    // (`/a-b` e `/a/b`): a tela é carregada de novo, para a aba mostrar sempre o que foi pedido.
    if (!aberta || p.origem !== mae.origem || p.caminho !== a.caminho) { p.origem = mae.origem; p.caminho = a.caminho; p.aviso.replaceChildren(); p.caixa.replaceChildren(telaDoModulo(mae.particao, src, mae.modulo.rotulo, p.aviso)); }
    deps.openPage(p.page);
    return "aberta";
  }

  /** A pessoa clicou em Aprovado na caixa de áudio do app: a página do módulo recebe o aviso (modulos-resposta-core.ts). */
  function responderPagina(id: string, ref: string): void {
    const v = paginas.get(id)?.caixa.querySelector("webview") as (HTMLElement & { executeJavaScript?: (codigo: string) => Promise<unknown> }) | null | undefined;
    const codigo = codigoDaResposta("audio", ref, "aprovado");
    if (v === null || v === undefined || codigo === null || typeof v.executeJavaScript !== "function") return;
    try { void v.executeJavaScript(codigo).catch(() => undefined); } catch { /* a página saiu da tela */ }
  }

  /**
   * A página de um módulo pediu para ler uma planilha do Google: cartão acima da página, e nada é lido sem a pessoa
   * clicar. Prévia primeiro (o módulo diz o que entraria); importar é outro clique.
   */
  function pedirPlanilha(a: { id: string; rotulo: string; link: string; aba: string; tipo: string }): void {
    const p = paginas.get(a.id);
    if (p === undefined) return;
    deps.openPage(p.page);
    const caixa = el("div", "admin-card modulo-pedido");
    const linha = (texto: string, cls = "hint"): HTMLElement => el("p", cls, texto);
    const botao = (rotulo: string, cls: string, run: () => void): HTMLButtonElement => { const b = el("button", `btn ${cls} btn-small`, rotulo); b.type = "button"; b.addEventListener("click", run); return b; };
    const fechar = (): void => { caixa.remove(); };
    const pedir = async (simular: boolean): Promise<void> => {
      caixa.replaceChildren(el("strong", "", `Planilha para ${a.rotulo}`), carregando(simular ? "Lendo a planilha com a sua Conta Google…" : "Importando…"));
      try {
        const r = await deps.api.modulosPlanilha(a.id, { link: a.link, aba: a.aba, tipo: a.tipo, simular });
        caixa.replaceChildren(el("strong", "", simular ? `Prévia da planilha para ${a.rotulo}` : `Planilha importada em ${a.rotulo}`), linha(r.mensagem, simular ? "hint" : "hint audio-ok"));
        if (r.linhas.length > 0) { const ul = el("ul", "admin-health"); for (const x of r.linhas) ul.append(el("li", "", x)); caixa.append(ul); }
        const acoes = el("div", "admin-actions");
        if (simular && r.podeImportar) acoes.append(botao("Importar", "btn-primary", () => { void pedir(false); }));
        acoes.append(botao(simular ? "Cancelar" : "Fechar", "btn-ghost", fechar));
        caixa.append(acoes);
      } catch (e) {
        caixa.replaceChildren(el("strong", "", `Planilha para ${a.rotulo}`), linha(ipcErrorText(e), "hint bad-hint"));
        caixa.append(botao("Fechar", "btn-ghost", fechar));
      }
    };
    caixa.append(el("strong", "", `${a.rotulo} quer ler uma planilha do Google`), linha(`Com a sua Conta Google, o meu-bot lê a planilha ${a.link}${a.aba ? ` (aba ${a.aba})` : ""} e entrega o conteúdo só a este módulo. Nada é lido sem o seu clique.`));
    const acoes = el("div", "admin-actions");
    acoes.append(botao("Ler e ver a prévia", "btn-primary", () => { void pedir(true); }), botao("Cancelar", "btn-ghost", fechar));
    caixa.append(acoes);
    p.aviso.querySelectorAll(".modulo-pedido").forEach((x) => x.remove());
    p.aviso.append(caixa);
  }

  /* ---------- comprar o add-on de um produto ainda não liberado (Este Mac ou máquina por SSH) ---------- */
  const compraDe = (produto: string): Compra => compras.get(produto) ?? { ocupado: null, espera: null, erro: null, info: null };
  const mudarCompra = (produto: string, c: Partial<Compra>): void => { compras.set(produto, { ...compraDe(produto), ...c }); render(); };
  async function pedirOferta(produto: string): Promise<void> {
    if (lendoOferta.has(produto)) return;
    lendoOferta.add(produto);
    // Sem resposta do main: sem oferta (a página não inventa preço); o aviso ainda leva ao Marketplace.
    try { ofertas.set(produto, await deps.api.modulosOferta(produto)); } catch { ofertas.set(produto, { local: deps.host() === "local", naConta: false, aVenda: null }); }
    lendoOferta.delete(produto);
    render();
  }
  function pararEspera(produto: string): void { const t = timers.get(produto); if (t !== undefined) clearTimeout(t); timers.delete(produto); }
  /**
   * Relê a licença da conta (o main faz GET /conta). Liberou: a página relê os módulos e o Ligar habilita, sem reiniciar.
   * `automatico`: a espera depois do "Assinar"; ela não escreve recado a cada volta.
   * Máquina por SSH: com o add-on na conta, o main leva a licença da conta à máquina. Se isso não deu (sem vaga, máquina
   * de outra conta, fora do ar), a espera automática para (insistir só gastaria o limite de pedidos da conta) e a página
   * diz o que fazer; a oferta é relida, e com o add-on já pago o botão vira "Liberar nesta máquina".
   */
  async function conferir(produto: string, automatico: boolean, seNao: string | null = null): Promise<boolean> {
    if (!automatico) mudarCompra(produto, { ocupado: "conferindo", erro: null, info: null });
    let r: ModuloConferirResultado;
    try { r = await deps.api.modulosConferirCompra(produto); }
    catch (e) { if (!automatico) mudarCompra(produto, { ocupado: null, erro: `Não consegui conferir a sua conta: ${ipcErrorText(e)}` }); return false; }
    if (r.liberado) { pararEspera(produto); compras.delete(produto); ofertas.delete(produto); await ler(); return true; }
    if (r.problema !== undefined) {
      const rotulo = ofertas.get(produto)?.aVenda?.rotulo ?? listas?.find((x) => x.produto === produto)?.rotulo ?? produto;
      pararEspera(produto); ofertas.delete(produto);
      mudarCompra(produto, { ocupado: null, espera: null, info: null, erro: textoDoProblema(r.problema, rotulo) });
      return false;
    }
    if (!automatico) mudarCompra(produto, { ocupado: null, info: seNao ?? "Ainda não apareceu na sua conta. A confirmação do pagamento pode levar alguns minutos; confira de novo daqui a pouco." });
    return false;
  }
  function agendar(produto: string): void {
    pararEspera(produto);
    const e = compraDe(produto).espera;
    if (e === null || e.fase !== "aguardando") return;
    const ms = proximaConferencia(e.desde, Date.now());
    if (ms === null) { mudarCompra(produto, { espera: { fase: "esgotada" } }); return; }
    timers.set(produto, setTimeout(() => {
      timers.delete(produto);
      void conferir(produto, true).then((ok) => { if (!ok && compras.has(produto)) agendar(produto); });
    }, ms));
  }
  async function assinar(produto: string): Promise<void> {
    mudarCompra(produto, { ocupado: "assinando", erro: null, info: null });
    let r: ModuloAssinarResultado;
    try { r = await deps.api.modulosAssinar(produto); } catch (e) { r = { ok: false, motivo: "outro", erro: ipcErrorText(e) }; }
    if (r.ok) { mudarCompra(produto, { ocupado: null, espera: { fase: "aguardando", desde: Date.now() } }); agendar(produto); return; }
    mudarCompra(produto, { ocupado: null });
    // A conta já tem o add-on (409): confere na hora; liberou, a página atualiza sozinha.
    if (r.motivo === "ja-tem") { await conferir(produto, false, `${r.erro.charAt(0).toUpperCase()}${r.erro.slice(1)}.`); return; }
    mudarCompra(produto, { erro: `Não deu para abrir o pagamento: ${r.erro}.` });
  }
  function abrirMarketplace(b: HTMLButtonElement, slug: string | null | undefined): void { abrirMarketplaceEm(b, caminhoDoMarketplace(slug)); }
  function abrirMarketplaceEm(b: HTMLButtonElement, caminho: string): void {
    b.parentElement?.parentElement?.querySelector(":scope > .mk-erro")?.remove();
    void deps.api.contaAbrirConsole(caminho).catch((e: unknown) => { b.parentElement?.after(el("p", "hint bad-hint mk-erro", `Não consegui abrir o Marketplace: ${ipcErrorText(e)}`)); });
  }
  /** O lugar do antigo aviso de licença: a oferta (à venda), a espera do pagamento, ou o aviso. */
  function blocoOferta(l: ModulosLista): HTMLElement {
    const box = el("div", "modulos-oferta");
    const o = ofertas.get(l.produto);
    if (o === undefined) { void pedirOferta(l.produto); box.append(carregando("Vendo como liberar estes módulos…")); return box; }
    const v = vistaDaOferta({ local: o.local, liberado: l.liberado, naConta: o.naConta, rotulo: l.rotulo, aVenda: o.aVenda });
    if (v.tipo === "nada") return box;
    if (v.tipo === "lendo") { box.append(carregando("Vendo como liberar estes módulos…")); return box; }
    const c = compraDe(l.produto);
    const acoes = el("div", "admin-actions");
    const botao = (rotulo: string, cls: string, run: () => void): HTMLButtonElement => { const b = el("button", `btn ${cls} btn-small`, rotulo); b.type = "button"; b.disabled = c.ocupado !== null; b.addEventListener("click", run); return b; };
    const mk = botao(v.marketplace, "btn-ghost", () => abrirMarketplace(mk, o.aVenda?.slug));
    const rotulo = o.aVenda?.rotulo ?? l.rotulo;
    if (c.espera !== null) {
      box.append(el("p", "hint", textoDaEspera(c.espera, rotulo)));
      if (c.espera.fase === "aguardando") box.append(carregando("Conferindo a sua conta a cada 5 s…"));
      acoes.append(botao(c.ocupado === "conferindo" ? "Conferindo…" : "Já paguei, conferir", "btn-primary", () => { void conferir(l.produto, false); }));
      acoes.append(botao("Voltar à oferta", "btn-ghost", () => { pararEspera(l.produto); mudarCompra(l.produto, { espera: null, info: null, erro: null }); }));
    } else if (v.tipo === "oferta") {
      box.classList.add("modulos-oferta-venda");
      box.append(el("p", "", v.texto));
      acoes.append(botao(c.ocupado === "assinando" ? "Abrindo o pagamento…" : v.assinar, "btn-primary", () => { void assinar(l.produto); }), mk);
    } else {
      // Sem vermelho: não há nada errado, só não está à venda pelo app ou falta liberar na máquina.
      box.append(el("p", "hint", v.texto));
      if (v.conferir !== null) acoes.append(botao(c.ocupado === "conferindo" ? "Conferindo…" : v.conferir, v.principal ? "btn-primary" : "btn-ghost", () => { ofertas.delete(l.produto); void conferir(l.produto, false); }));
      acoes.append(mk);
    }
    box.append(acoes);
    if (c.erro !== null) box.append(el("p", "hint bad-hint", c.erro));
    if (c.info !== null) box.append(el("p", "hint", c.info));
    return box;
  }

  /* ---------- Meus módulos: importar pelo link ---------- */
  async function pedirPrevia(link: string): Promise<void> {
    if (imp.lendo || ocupado !== null || link.trim() === "") return;
    imp.link = link.trim(); imp.lendo = true; imp.msg = null; imp.previa = null; imp.trocar = false; render();
    try { const r = await deps.api.modulosPrevia(imp.link); if (r.ok) imp.previa = r.previa; else imp.msg = { text: `✗ ${r.erro}`, bad: true }; }
    catch (e) { imp.msg = { text: `✗ ${ipcErrorText(e)}`, bad: true }; }
    imp.lendo = false; render();
  }
  /** "Instalar" num cartão: a prévia aparece em "Meus módulos", mais abaixo, e a tela vai até ela. */
  const instalarDe = (repositorio: string): void => { focarImportar = true; void pedirPrevia(repositorio).then(() => { focarImportar = true; render(); }); };
  /** A ficha de um módulo que já está na máquina; `ligar` = já pede para ligar, com o andamento à vista nela. */
  const abrirFicha = (id: string, ligar = false): void => { aberto = id; aba = "geral"; if (ligar) void acao(id, () => deps.api.modulosLigar(id)); else render(); };
  async function instalarPrevia(p: ModuloPrevia): Promise<void> {
    imp.msg = null;
    await acao("importar", async () => {
      const r = await deps.api.modulosImportar(p.commit, imp.trocar);
      imp.previa = null; imp.link = ""; imp.trocar = false;
      return r;
    });
  }
  async function removerImportado(m: ModuloVista): Promise<void> {
    imp.removendo = null;
    await acao(m.id, async () => {
      const r = await deps.api.modulosRemover(m.id);
      if (r.ok) { const sem = esquecerModulo(naLateral(), decididos(), m.id); gravarDecididos(sem.decididos); gravarLateral(sem.lista); soltarDaTelaVazia(m.id); }
      return r;
    });
    const lg = logs.get(m.id);
    if (lg !== undefined) { imp.msg = { text: lg.linhas.at(-1) ?? "", bad: lg.ruim }; logs.delete(m.id); render(); }
  }
  function cartaoPrevia(p: ModuloPrevia): HTMLElement {
    const m = p.modulo;
    const card = el("div", "modulo-previa");
    card.append(el("strong", "", `${m.rotulo} · ${m.versao}`));
    if (m.descricao) card.append(el("p", "hint", m.descricao));
    const dl = el("dl", "modulo-dl");
    const linha = (k: string, v: string): void => { dl.append(el("dt", "", k), el("dd", "", v)); };
    linha("Repositório", p.repositorio);
    linha("Commit", `${p.commit.slice(0, 7)}${p.data !== null ? ` · ${new Date(p.data).toLocaleDateString()}` : ""}`);
    linha("Identificador", m.id);
    linha("Protocolo", `MBP ${p.mbp}`);
    if (m.pagina !== null) linha("Porta", String(m.pagina.porta));
    if (m.avisos) linha("Avisos", "Este módulo pode avisar você. Só avisa se você marcar isso na ficha dele");
    if (m.requisitos.length > 0) linha("Requisitos", m.requisitos.join(" · "));
    if (m.requer.length > 0) linha("Usa os módulos", m.requer.join(", "));
    if (m.credenciais.length > 0) linha("Chaves", m.credenciais.map((c) => c.rotulo).join(", "));
    linha("Arquivos", `${p.total} · ${tamanho(p.bytes)}`);
    card.append(dl);
    const lista = el("pre", "log modulo-previa-arquivos", p.arquivos.join("\n") + (p.total > p.arquivos.length ? `\n… e mais ${p.total - p.arquivos.length}` : ""));
    card.append(lista);
    const acoes = el("div", "admin-actions");
    if (p.recusa !== null) card.append(el("p", "hint bad-hint", p.recusa));
    else {
      if (p.atual === p.commit) card.append(el("p", "hint", "Esta máquina já tem este mesmo commit; instalar de novo roda o instalador outra vez."));
      else if (p.atual !== null) card.append(el("p", "hint", `Atualiza do commit ${p.atual.slice(0, 7)} para ${p.commit.slice(0, 7)}.`));
      if (p.substitui !== null) {
        const s = p.substitui;
        const box = el("label", "modulo-troca");
        const ck = el("input"); ck.type = "checkbox"; ck.checked = imp.trocar; ck.disabled = ocupado !== null;
        ck.addEventListener("change", () => { imp.trocar = ck.checked; render(); });
        box.append(ck, el("span", "", `Substitui o módulo ${s.rotulo} (${s.id}${s.repositorio !== null ? `, de ${s.repositorio}` : ", de um produto"}). O desinstalador dele roda antes; os dados ficam.`));
        card.append(box);
      }
      card.append(el("p", "hint modulo-previa-aviso", "Ninguém revisou este repositório: o instalador roda na máquina com as suas permissões. Instale só o que é seu ou de quem você confia."));
      const rotulo = ocupado === "importar" ? "Instalando…" : p.atual !== null && p.atual !== p.commit ? `Atualizar para ${p.commit.slice(0, 7)}` : p.substitui !== null ? "Substituir e instalar" : "Instalar";
      acoes.append(btn(rotulo, "btn-primary", () => { void instalarPrevia(p); }, p.substitui !== null && !imp.trocar));
    }
    acoes.append(btn("Cancelar", "btn-ghost", () => { imp.previa = null; imp.trocar = false; render(); }));
    card.append(acoes);
    return card;
  }
  /* ---------- a faixa "Para quem cria" e o guia ---------- */
  const faixaFechada = (): boolean => { try { return localStorage.getItem(CHAVE_FAIXA_FECHADA) === "1"; } catch { return false; } };
  const fecharFaixa = (): void => { try { localStorage.setItem(CHAVE_FAIXA_FECHADA, "1"); } catch { /* sem armazenamento: fecha só até repintar */ } render(); };
  const abrirGuia = (): void => { guia = true; render(); panel.scrollTop = 0; };
  const abrirWhatsapp = (): void => { void deps.api.openExternal(WHATSAPP_PUBLICAR).catch((e: unknown) => { erro = `Não consegui abrir o WhatsApp: ${ipcErrorText(e)}`; render(); }); };
  /** Volta à lista (se o guia estava na frente) e leva o foco ao campo do link. */
  const irAoImportar = (): void => { guia = false; focarImportar = true; render(); };

  /**
   * O item de um módulo na lista, no bloco de um produto ou em "Meus módulos": o cartão, que abre a ficha, e embaixo os
   * botões da regra única (acoesDoItem). O importado tem ainda a origem, Atualizar e Remover; o de um produto não, porque
   * quem o traz e atualiza é o produto.
   */
  function itemDoModulo(m: ModuloVista, l: ModulosLista): HTMLElement {
    const importado = l.produto === IMPORTADOS;
    const item = el("div", "modulo-item");
    item.append(cartaoDaLista(m));
    if (importado && m.origem !== null) item.append(el("span", "hint modulo-item-origem", `${m.origem.repositorio} · commit ${m.origem.commit.slice(0, 7)}`));
    const acoes = el("div", "admin-actions");
    // Desligar leva segundos (roda o desinstalador na máquina da janela): até voltar, o item diz isso.
    const saindo = desligando === m.id;
    if (saindo) item.append(el("span", "hint", "Desligando na máquina…"));
    if (importado && imp.removendo === m.id) {
      acoes.append(btn(ocupado === m.id ? "Removendo…" : "Remover mesmo", "btn-bad", () => { void removerImportado(m); }), btn("Manter", "btn-ghost", () => { imp.removendo = null; render(); }));
    } else {
      const gwOk = m.gateways.length === 0 || (l.gateway !== null && m.gateways.includes(l.gateway));
      const naoDeu = (linha: string | null): void => { if (linha === null) erroDoItem.delete(m.id); else erroDoItem.set(m.id, `Não deu para desligar: ${linha}`); };
      for (const x of acoesDoItem(m, importado)) {
        if (x.acao === "desligar-modulo") { const d: HTMLButtonElement = btn(x.rotulo, "btn-ghost", () => { deps.armConfirm(d, "Confirmar desligar?", () => { desligarPeloCartao(m.id, naoDeu); }); }, l.erroMaquina !== null || saindo); d.title = `Desliga o módulo nesta máquina; ele continua ${importado ? "em Meus módulos" : "nesta lista"}, e Ligar o traz de volta`; acoes.append(d); }
        // Ligar daqui só quando a ficha deixaria: faltando a licença, uma credencial ou o motor dela, o clique abre a ficha, que diz o que falta.
        else if (x.acao === "ligar") acoes.append(btn(x.rotulo, "btn-primary", () => { erroDoItem.delete(m.id); abrirFicha(m.id, ligaDireto(m, l, gwOk)); }, l.erroMaquina !== null || saindo));
        else if (x.acao === "atualizar") { const up = btn(x.rotulo, "btn-ghost", () => { if (m.origem !== null) void pedirPrevia(m.origem.url); }, m.origem === null || imp.lendo || saindo); up.title = "Baixa o repositório de novo e mostra o commit novo antes de trocar"; acoes.append(up); }
        else acoes.append(btn(x.rotulo, "btn-ghost", () => { imp.removendo = m.id; render(); }, l.erroMaquina !== null || saindo));
      }
    }
    item.append(acoes);
    const falha = erroDoItem.get(m.id);
    if (falha !== undefined) item.append(el("p", "hint bad-hint", falha));
    return item;
  }

  /** O bloco "Meus módulos": o campo do link, a prévia, o progresso da instalação e os importados (Atualizar, Remover). */
  function blocoMeus(l: ModulosLista | undefined): HTMLElement {
    const box = el("div", "modulos-bloco");
    const topo = el("div", "modulos-bloco-topo");
    topo.append(el("h3", "", "Meus módulos"));
    // Com a faixa fechada, o guia continua a um clique daqui.
    if (faixaFechada()) { const g = botaoComIcone("book-open", ROTULO_DO_GUIA, "btn-ghost btn-small"); g.addEventListener("click", abrirGuia); topo.append(g); }
    box.append(topo);
    box.append(el("p", "hint modulos-origem", "Cole o link do repositório de um módulo, seu, de outra pessoa ou um fork que você mudou. Vale também a pasta dele neste computador (o último commit dela)."), vistosDeImportar());
    const form = el("form", "modulo-importar");
    const caixa = el("label", "modulo-importar-campo");
    const campo = el("input"); campo.type = "text"; campo.placeholder = "https://github.com/dono/repositorio"; campo.value = imp.link; campo.spellcheck = false;
    campo.setAttribute("aria-label", "Link do repositório do módulo ou pasta neste computador"); campo.disabled = imp.lendo || ocupado !== null;
    campo.addEventListener("input", () => { imp.link = campo.value; });
    caixa.append(icone("link", 14), campo);
    campoImportar = campo;
    const ver = botaoComIcone("download", imp.lendo ? "Baixando…" : "Importar pelo link", "btn-primary"); ver.type = "submit"; ver.disabled = imp.lendo || ocupado !== null;
    form.append(caixa, ver);
    form.addEventListener("submit", (e) => { e.preventDefault(); void pedirPrevia(campo.value); });
    box.append(form);
    if (imp.lendo) box.append(carregando("Baixando o repositório neste computador…"));
    if (imp.msg !== null) box.append(el("p", `hint ${imp.msg.bad ? "bad-hint" : "audio-ok"}`, imp.msg.text));
    if (imp.previa !== null) box.append(cartaoPrevia(imp.previa));
    const lg = logs.get("importar");
    if (ocupado === "importar") box.append(carregando("Instalando na máquina…"));
    if (lg !== undefined && lg.linhas.length > 0) { const pre = el("pre", lg.ruim ? "modulo-log bad-hint" : "modulo-log hint"); pre.textContent = lg.linhas.join("\n"); box.append(pre); }
    if (l === undefined) return box;
    for (const a of l.avisos) box.append(el("p", "hint bad-hint", a));
    // Lista vazia não é máquina sem módulo: o que ela tem e este computador não conseguiu mostrar entra na frase, e a
    // máquina que não respondeu não é dada por vazia.
    if (l.modulos.length === 0) { box.append(estadoVazio(fraseSemImportados(l.naoMostrados?.length ?? 0, l.erroMaquina !== null))); return box; }
    const grade = el("div", "modulo-cartoes");
    for (const m of l.modulos) grade.append(itemDoModulo(m, l));
    box.append(grade);
    return box;
  }

  /* ---------- peças ---------- */
  const btn = (label: string, cls: string, run: () => void, desligado = false): HTMLButtonElement => { const b = el("button", `btn ${cls} btn-small`, label); b.type = "button"; b.disabled = desligado || ocupado !== null; b.addEventListener("click", run); return b; };
  const field = (label: string, ctl: HTMLElement, ajuda: string): HTMLElement => { const w = el("label", "admin-field"); w.append(el("span", "hint", label), ctl); if (ajuda) w.append(el("span", "hint modulo-ajuda", ajuda)); return w; };
  const avatar = (m: ModuloVista): HTMLElement => el("span", "modulo-avatar", (m.rotulo.trim()[0] ?? "?").toUpperCase());
  const selo = (m: ModuloVista): HTMLElement => { const s = situacao(m); return el("span", `pill modulo-selo ${s.classe}`, s.texto); };
  const secao = (titulo: string, ...filhos: HTMLElement[]): HTMLElement => { const s = el("section", "modulo-secao"); s.append(el("h3", "", titulo), ...filhos); return s; };
  const perguntar = (m: ModuloVista, texto: string): void => { void deps.goToChat(texto, `Pergunta do módulo ${m.rotulo}`); };

  function cartaoDaLista(m: ModuloVista): HTMLElement {
    const c = el("button", "modulo-cartao"); c.type = "button";
    const topo = el("div", "modulo-cartao-topo"); topo.append(avatar(m), selo(m));
    c.append(topo, el("strong", "", m.rotulo));
    if (m.categoria) c.append(el("span", "hint", m.categoria));
    if (m.descricao) c.append(el("p", "hint modulo-cartao-desc", m.descricao));
    c.addEventListener("click", () => { aberto = m.id; aba = "geral"; render(); });
    return c;
  }

  /*
   * ---------- o módulo "Jogo da cobrinha" (Módulos gratuitos): o cartão instala o módulo dele ----------
   * Como os agentes de IA do mesmo bloco, instalar passa pela prévia de "Meus módulos"; ligar abre a ficha, desligar
   * roda daqui (como em todo cartão, desligarPeloCartao), e remover é em Meus módulos. O Inspector, que tinha um cartão ao lado do Controle externo, não tem mais: entra só
   * pelo link (shared/modulos-do-app.ts › REPO_INSPECTOR).
   */
  /** O que o Desligar do cartão da cobrinha disse quando não deu; null = nada a dizer. */
  let erroDaCobrinha: string | null = null;
  function cartaoDaCobrinha(cb: NonNullable<ModulosPageDeps["cobrinha"]>): HTMLElement {
    const v = cartaoCobrinha(moduloNaMaquina(MODULO_COBRINHA), cb.ligada(), daTelaVazia()?.rotulo ?? null);
    const c = el("div", "modulo-cartao modulo-cartao-fixo modulo-cartao-cobrinha");
    const topo = el("div", "modulo-cartao-topo"); topo.append(el("span", "modulo-avatar", "J"), el("span", `pill modulo-selo ${v.selo.classe}`, v.selo.texto));
    const saindo = desligando === MODULO_COBRINHA;
    c.append(topo, el("strong", "", COBRINHA.rotulo), el("span", "hint", COBRINHA.categoria), el("p", "hint modulo-cartao-desc", COBRINHA.descricao), el("span", "", saindo ? "Desligando na máquina…" : v.linha));
    const a = el("div", "admin-actions");
    for (const x of v.acoes) {
      const b: HTMLButtonElement = btn(x.rotulo, x.principal ? "btn-primary" : "btn-ghost", () => {
        if (x.acao === "instalar") instalarDe(REPO_COBRINHA);
        else if (x.acao === "usar") { escolherTelaVazia(null); render(); }
        else if (x.acao === "desligar-modulo") deps.armConfirm(b, "Confirmar desligar?", () => { desligarPeloCartao(MODULO_COBRINHA, (linha) => { erroDaCobrinha = linha === null ? null : `Não deu para desligar: ${linha}`; }); });
        else abrirFicha(MODULO_COBRINHA, x.acao === "ligar");
      }, (x.acao === "instalar" && imp.lendo) || saindo);
      b.setAttribute("aria-label", `${x.rotulo}: ${COBRINHA.rotulo}`);
      a.append(b);
    }
    const tutorial = cb.tutorial;
    if (tutorial !== null) a.append(btn("Como funciona", "btn-ghost", tutorial));
    c.append(a);
    if (erroDaCobrinha !== null) c.append(el("p", "hint bad-hint", erroDaCobrinha));
    return c;
  }

  /*
   * ---------- os adicionais (Adicionais): "Anexos na conversa", "Fila de mensagens", "Status line"… ----------
   * Todos seguem o mesmo caminho na compra: assinar e a espera do pagamento. Depois, o adicional com repositório (o
   * Tema, as Sugestões e os da tabela: os Anexos na conversa, a Fila de mensagens, a Status line e o Esforço do Claude) instala o módulo dele, e os outros
   * já valem ou levam ao lugar onde se configuram. Cada um guarda o seu estado de tela (ocupado, espera, erro) e
   * desenha o cartão pela vista pura dele (cartaoMaisContas…). O adicional da tabela não tem vista própria aqui: o
   * cartão sai do `recurso.json` dele (vistaDoAdicional).
   */
  /** O que o cartão de um adicional pede a quem guarda o estado dele (o formato vem do primeiro que teve cartão, os anexos). */
  interface DepAdicional { estado(): AnexosEstado | null; assinar(): Promise<ModuloAssinarResultado>; conferir(): Promise<AnexosEstado>; mudar(ligar: boolean): Promise<void> }
  interface Adicional { rotulo: string; icone: NomeIcone; classe: string; descricao: string; vista(e: AnexosEstado): VistaDoCartao; dep: DepAdicional; configurar: (() => void) | null; /** Onde ele age, embaixo do nome ("Conversa"). */ area: string; /** O adicional que é também um módulo, pela tabela (src/shared/adicionais.ts): o módulo na máquina e o repositório que o Instalar importa. null = os que têm o caminho escrito à mão (o Tema, as Sugestões) e os que não são módulo. */ modulo: { id: string; repo: string } | null; ocupado: boolean; espera: EsperaCompra | null; erro: string | null; info: string | null; timer: ReturnType<typeof setTimeout> | null }
  const novoAdicional = (rotulo: string, ic: Adicional["icone"], classe: string, descricao: string, vista: Adicional["vista"], dep: DepAdicional, configurar: (() => void) | null = null, area = "Conversa"): Adicional =>
    ({ rotulo, icone: ic, classe, descricao, vista, dep, configurar, area, modulo: null, ocupado: false, espera: null, erro: null, info: null, timer: null });
  /**
   * Os cartões dos adicionais que são recursos, pelo add-on. Seguem o padrão do Tema e das Sugestões (o direito é da
   * conta e o módulo liga em cada máquina), com o módulo e o repositório vindos da tabela (src/shared/adicionais.ts) em
   * vez de escritos aqui. A lista chega depois de a página montar e muda com o app aberto (`recursos:mudou`); o estado
   * de tela de cada cartão (a espera do pagamento, o erro) fica guardado aqui.
   */
  const dosRecursos = new Map<string, Adicional>();
  function adicionalDoRecurso(info: RecursoInfo): Adicional | null {
    const dep = deps.adicionaisDeRecurso; const a = info.adicional; const regra = regraDoAdicional(a?.addon);
    if (dep === null || a === null || regra === null) return null;
    const pronto = dosRecursos.get(regra.addon);
    if (pronto !== undefined) return pronto;
    const addon = regra.addon;
    const extra = dep.configurar(addon);
    // A vista só é pedida com o cartão à mostra (adicionalAparece), quando ela não é null. Ligar e desligar são do
    // módulo (o Ligar abre a ficha dele já ligando; o Desligar roda daqui, desligarPeloCartao): o `mudar` do cartão
    // não tem o que fazer.
    const ad = novoAdicional(info.rotulo, ehIcone(a.icone) ? a.icone : "blocks", `modulo-cartao-${info.id}`, info.descricao, (e) => { const naMaquina = moduloNaMaquina(regra.modulo); return comConfigurar(vistaDoAdicional(e, naMaquina, a, regra)!, e, naMaquina, extra?.rotulo ?? null); },
      { estado: () => dep.estado(addon), assinar: () => dep.assinar(addon), conferir: () => dep.conferir(addon), mudar: () => Promise.resolve() }, extra === null ? null : () => { extra.abrir(); }, a.area);
    ad.modulo = { id: regra.modulo, repo: regra.repo };
    dosRecursos.set(addon, ad);
    return ad;
  }
  /** O cartão de um adicional que é recurso aparece? Com o estado lido e, sem o direito, só com ele à venda neste canal (como o do Tema). */
  function adicionalAparece(info: RecursoInfo): boolean {
    const a = info.adicional; const regra = regraDoAdicional(a?.addon); const e = regra === null ? null : deps.adicionaisDeRecurso?.estado(regra.addon) ?? null;
    return a !== null && regra !== null && e !== null && vistaDoAdicional(e, moduloNaMaquina(regra.modulo), a, regra) !== null;
  }
  // O do Controle externo lê o `peloPro` e o `pedeModulo` do estado dele. Como o do Acesso pela web, ele instala um
  // módulo (shared/modulos-do-app.ts): instalar, ligar, desligar e abrir seguem o caminho comum do `ad.modulo`, e
  // "Escolher o que ele vê" leva a Configurações, onde se liga o controle.
  const cx: Adicional | null = deps.controleExterno === null ? null : novoAdicional("Controle externo (MCP)", "plug", "modulo-cartao-controle-externo", DESCRICAO_CONTROLE_EXTERNO, (e) => cartaoControleExterno({ peloPro: false, pedeModulo: true, ...e }, moduloNaMaquina(MODULO_CONTROLE_EXTERNO), true), deps.controleExterno, deps.controleExterno.configurar, "Claude Code e Cursor");
  if (cx !== null) cx.modulo = { id: MODULO_CONTROLE_EXTERNO, repo: REPO_CONTROLE_EXTERNO };
  // O do Mais contas também instala um módulo (shared/modulos-do-app.ts), pelo caminho comum do `ad.modulo`; "Gerenciar contas" abre a lista.
  const mx: Adicional | null = deps.maisContas === null ? null : novoAdicional("Mais contas do Claude", "users-round", "modulo-cartao-mais-contas", DESCRICAO_MAIS_CONTAS, (e) => cartaoMaisContas({ pedeModulo: false, peloPro: false, ...e }, moduloNaMaquina(MODULO_CONTAS_CLAUDE)), deps.maisContas, deps.maisContas.configurar, "Agente");
  if (mx !== null) mx.modulo = { id: MODULO_CONTAS_CLAUDE, repo: REPO_CONTAS_CLAUDE };
  // A vista só é pedida com o cartão à mostra (acessoWebAparece), quando ela não é null.
  /**
   * Um módulo nesta máquina; só com a lista lida e a máquina respondendo dá para dizer que falta instalar. O importado
   * que a máquina tem e este computador não conseguiu mostrar também não "falta instalar" (shared/modulos-listagem.ts).
   */
  const moduloNaMaquina = (id: string): ModuloDoTema => moduloNaJanela(listas, erro !== null, id);
  // O do Acesso pela web, como o Tema: o direito é da conta e o módulo se instala na máquina; só então há o que permitir.
  const acessoWebNaMaquina = (): ModuloDoTema => moduloNaMaquina(MODULO_ACESSO_WEB);
  const wx: Adicional | null = deps.acessoWeb === null ? null : novoAdicional("Acesso pela web", "smartphone", "modulo-cartao-acesso-web", DESCRICAO_ACESSO_WEB, (e) => cartaoAcessoWeb(e as AcessoWebEstado, acessoWebNaMaquina())!, deps.acessoWeb, null, "Celular");
  const acessoWebAparece = (): boolean => { const e = deps.acessoWeb?.estado() ?? null; return e !== null && cartaoAcessoWeb(e, acessoWebNaMaquina()) !== null; };
  const temaNaMaquina = (): ModuloDoTema => moduloNaMaquina(MODULO_TEMA);
  // Como o do Acesso pela web: a vista só é pedida com o cartão à mostra (temaAparece), quando ela não é null.
  const tx: Adicional | null = deps.tema === null ? null : novoAdicional("Tema pelo chat", "palette", "modulo-cartao-tema", DESCRICAO_TEMA, (e) => cartaoTema(e as TemaEstado, temaNaMaquina())!, deps.tema, deps.tema.configurar, "Aparência");
  const temaAparece = (): boolean => { const e = deps.tema?.estado() ?? null; return e !== null && cartaoTema(e, temaNaMaquina()) !== null; };
  // As Sugestões, como o Tema: o direito é da conta e o módulo liga em cada máquina. A vista só é pedida com o cartão à
  // mostra (sugestoesAparece), quando ela não é null.
  const sugestoesNaMaquina = (): ModuloDoTema => moduloNaMaquina(MODULO_SUGESTOES);
  const gx: Adicional | null = deps.sugestoes === null ? null : novoAdicional("Sugestões", "message-circle-question", "modulo-cartao-sugestoes", DESCRICAO_SUGESTOES, (e) => cartaoSugestoes(e as PerguntasEstado, sugestoesNaMaquina())!, deps.sugestoes);
  const sugestoesAparece = (): boolean => { const e = deps.sugestoes?.estado() ?? null; return e !== null && cartaoSugestoes(e, sugestoesNaMaquina()) !== null; };
  const pararAd = (ad: Adicional): void => { if (ad.timer !== null) clearTimeout(ad.timer); ad.timer = null; };
  async function adConferir(ad: Adicional, automatico: boolean): Promise<boolean> {
    if (!automatico) { ad.ocupado = true; ad.erro = null; ad.info = null; render(); }
    try {
      const e = await ad.dep.conferir();
      if (e.liberado) { pararAd(ad); ad.espera = null; ad.info = null; }
      else if (!automatico) ad.info = "A assinatura ainda não chegou à sua conta. A confirmação do pagamento pode levar alguns minutos; confira de novo daqui a pouco.";
      return e.liberado;
    } catch (e) { if (!automatico) ad.erro = `Não consegui conferir a sua conta: ${ipcErrorText(e)}`; return false; }
    finally { if (!automatico) ad.ocupado = false; render(); }
  }
  function adAgendar(ad: Adicional): void {
    pararAd(ad);
    if (ad.espera === null || ad.espera.fase !== "aguardando") return;
    const ms = proximaConferencia(ad.espera.desde, Date.now());
    if (ms === null) { ad.espera = { fase: "esgotada" }; render(); return; }
    ad.timer = setTimeout(() => { ad.timer = null; void adConferir(ad, true).then((ok) => { if (!ok) adAgendar(ad); }); }, ms);
  }
  /** O módulo de repositório de um cartão de adicional (todos têm um desde jan 2027; null só para um cartão futuro sem módulo, que o teste da regra única recusa). */
  const moduloDoCartao = (ad: Adicional): string | null => (ad === tx ? MODULO_TEMA : ad === gx ? MODULO_SUGESTOES : ad === wx ? MODULO_ACESSO_WEB : ad.modulo?.id ?? null);
  async function adAcao(ad: Adicional, acao: string, caminho: string, b: HTMLButtonElement): Promise<void> {
    if (acao === "marketplace") { abrirMarketplaceEm(b, caminho); return; }
    if (acao === "conferir") { await adConferir(ad, false); return; }
    if (acao === "configurar") { ad.configurar?.(); return; }
    // O do tema é também um módulo: instalar passa pela prévia (repositório, commit e arquivos), e ligar acontece na ficha.
    if (ad === tx && acao === "instalar") { instalarDe(REPO_TEMA); return; }
    if (ad === tx && (acao === "abrir" || acao === "ligar")) { abrirFicha(MODULO_TEMA, acao === "ligar"); return; }
    // O das Sugestões segue o mesmo caminho, com o repositório e o módulo dele.
    if (ad === gx && acao === "instalar") { instalarDe(REPO_SUGESTOES); return; }
    if (ad === gx && (acao === "abrir" || acao === "ligar")) { abrirFicha(MODULO_SUGESTOES, acao === "ligar"); return; }
    // E os adicionais da tabela (src/shared/adicionais.ts), cada um com o módulo e o repositório da regra dele.
    if (ad.modulo !== null && acao === "instalar") { instalarDe(ad.modulo.repo); return; }
    if (ad.modulo !== null && (acao === "abrir" || acao === "ligar")) { abrirFicha(ad.modulo.id, acao === "ligar"); return; }
    // O do Acesso pela web também se instala; nele "ligar" é permitir o acesso (segue abaixo), e ligar o módulo tem nome próprio.
    if (ad === wx && acao === "instalar") { instalarDe(REPO_ACESSO_WEB); return; }
    if (ad === wx && (acao === "abrir" || acao === "ligar-modulo")) { abrirFicha(MODULO_ACESSO_WEB, acao === "ligar-modulo"); return; }
    ad.ocupado = true; ad.erro = null; ad.info = null; render();
    try {
      if (acao === "ligar" || acao === "desligar") await ad.dep.mudar(acao === "ligar");
      else {
        const r = await ad.dep.assinar();
        if (r.ok) { ad.espera = { fase: "aguardando", desde: Date.now() }; adAgendar(ad); }
        else if (r.motivo === "ja-tem") { ad.ocupado = false; await adConferir(ad, false); return; }
        else ad.erro = `Não deu para abrir o pagamento: ${r.erro}.`;
      }
    } catch (e) { ad.erro = acao === "assinar" ? `Não deu para abrir o pagamento: ${ipcErrorText(e)}` : `Não deu para gravar a escolha: ${ipcErrorText(e)}`; }
    ad.ocupado = false; render();
  }
  function cartaoDoAdicional(ad: Adicional): HTMLElement {
    const c = el("div", `modulo-cartao modulo-cartao-fixo ${ad.classe}`);
    const e = ad.dep.estado();
    const topo = el("div", "modulo-cartao-topo"); const av = el("span", "modulo-avatar"); av.append(icone(ad.icone, 16)); topo.append(av);
    if (e === null) { c.append(topo, el("strong", "", ad.rotulo), carregando("Vendo a sua conta…")); return c; }
    const v = ad.vista(e);
    topo.append(el("span", `pill modulo-selo ${v.selo.classe}`, v.selo.texto));
    c.append(topo, el("strong", "", ad.rotulo), el("span", "hint", ad.area), el("p", "hint modulo-cartao-desc", ad.descricao));
    if (ad.espera !== null && !e.liberado) {
      c.append(el("p", "hint", textoDaEspera(ad.espera, ad.rotulo).replace("os módulos liberam aqui", ad === tx || ad === gx || ad === wx || ad.modulo !== null ? "o cartão passa a Instalar" : "o cartão passa a Ligar")));
      const a = el("div", "admin-actions");
      a.append(btn(ad.ocupado ? "Conferindo…" : "Já paguei, conferir", "btn-primary", () => { void adConferir(ad, false); }, ad.ocupado));
      a.append(btn("Voltar à oferta", "btn-ghost", () => { pararAd(ad); ad.espera = null; render(); }));
      c.append(a);
    } else {
      // Desligar leva segundos (roda o desinstalador na máquina da janela): até voltar, o cartão diz isso e não aceita outro clique.
      const saindo = desligando !== null && desligando === moduloDoCartao(ad);
      c.append(el("span", "", saindo ? "Desligando na máquina…" : v.linha));
      const a = el("div", "admin-actions");
      const id = moduloDoCartao(ad), naoDeu = (linha: string | null): void => { ad.erro = linha === null ? null : `Não deu para desligar: ${linha}`; };
      for (const x of v.acoes) {
        const b: HTMLButtonElement = btn(x.rotulo, x.principal ? "btn-primary" : "btn-ghost", () => { if (x.acao === "desligar-modulo") { if (id !== null) deps.armConfirm(b, "Confirmar desligar?", () => { desligarPeloCartao(id, naoDeu); }); } else void adAcao(ad, x.acao, v.caminho, b); }, ad.ocupado || saindo);
        a.append(b);
      }
      c.append(a);
    }
    if (ad === wx) { const d = deps.acessoWeb?.detalhes() ?? null; if (d !== null) c.append(d); }
    if (ad.erro !== null) c.append(el("p", "hint bad-hint", ad.erro));
    if (ad.info !== null) c.append(el("p", "hint", ad.info));
    return c;
  }
  /** "Adicionais": o que se assina à parte e vale em qualquer app com conversa (os anexos, a fila de mensagens, a status line e o esforço do Claude). */
  function blocoAdicionais(): HTMLElement | null {
    // Os adicionais que são recursos: cada um no lugar que o cartão dele tinha quando o código morava aqui (os Anexos
    // na conversa, depois deles a Fila de mensagens e o Esforço do Claude, e a Status line depois do Mais contas); o
    // que não tem lugar marcado vai para o fim.
    const recursos = new Map<string, Adicional>();
    for (const info of deps.adicionaisDeRecurso?.lista() ?? []) { const ad = adicionalAparece(info) ? adicionalDoRecurso(info) : null; if (ad !== null && info.adicional !== null) recursos.set(info.adicional.addon, ad); }
    const lugarDe = (addon: string): Adicional | null => { const ad = recursos.get(addon) ?? null; recursos.delete(addon); return ad; };
    const ax = lugarDe("meu-bot-anexos"), fx = lugarDe("meu-bot-fila"), ex = lugarDe("meu-bot-esforco"), sx = lugarDe("meu-bot-statusline");
    const lista = [ax, fx, ex, mx, sx, cx, temaAparece() ? tx : null, sugestoesAparece() ? gx : null, acessoWebAparece() ? wx : null, ...recursos.values()].filter((a): a is Adicional => a !== null);
    if (lista.length === 0) return null;
    const box = el("div", "modulos-bloco");
    box.append(el("h3", "", "Adicionais"), el("p", "hint modulos-origem", "Assinados à parte, na sua conta meu-bot. Os que têm módulo próprio se instalam aqui, uma vez em cada máquina."));
    const grade = el("div", "modulo-cartoes");
    for (const a of lista) grade.append(cartaoDoAdicional(a));
    box.append(grade);
    return box;
  }

  /** "Páginas na lateral": as páginas de adicional que a pessoa tem; desmarcar tira só a linha (o × da lateral faz o mesmo). */
  function blocoPaginas(): HTMLElement | null {
    const lista = deps.paginasNaLateral?.lista() ?? [];
    if (lista.length === 0) return null;
    const box = el("div", "modulos-bloco");
    box.append(el("h3", "", "Páginas na lateral"), el("p", "hint modulos-origem", "Deixe na lateral só o que você usa. Tirar uma página não apaga nada e não muda a sua assinatura."));
    const itens = el("div", "paginas-na-lateral");
    for (const p of lista) {
      const l = el("label", "modulo-na-lateral"); const c = el("input"); c.type = "checkbox"; c.checked = p.mostrar; c.id = `pagina-na-lateral-${p.id}`;
      c.addEventListener("change", () => { deps.paginasNaLateral?.mudar(p.id, c.checked); document.getElementById(c.id)?.focus({ preventScroll: true }); });
      l.append(c, el("span", "", `${p.rotulo}: ${p.oQueE}`)); itens.append(l);
    }
    box.append(itens);
    return box;
  }

  /**
   * "Já incluído": o que é do próprio meu-bot e não de um produto de módulos: o CRM. O cartão não abre ficha: mostra a
   * situação na máquina e leva a instalar, ao Gmail e ao guia do CRM. (O jogo da cobrinha saiu daqui em 29 dez 2026:
   * ele tem repositório para baixar, e fica sempre em "Módulos gratuitos".)
   */
  function blocoIncluido(): HTMLElement | null {
    const crm = deps.crm === null ? null : cartaoDoCrm(deps.crm);
    if (crm === null) return null;
    const box = el("div", "modulos-bloco");
    box.append(el("h3", "", "Já incluído"), el("p", "hint modulos-origem", "Vem com o meu-bot: sem licença à parte e sem repositório para baixar."));
    const grade = el("div", "modulo-cartoes");
    grade.append(crm);
    box.append(grade);
    return box;
  }
  /**
   * "Módulos gratuitos": um cartão por agente de IA (só no meu-bot: nos derivados, quem escolhe os agentes é a ficha) e
   * o jogo da cobrinha, em todo app com tela sem abas; o que já está na máquina abre a ficha dele.
   */
  function blocoGratuitos(): HTMLElement | null {
    if (!deps.gratuitos && deps.cobrinha === null) return null;
    const box = el("div", "modulos-bloco");
    box.append(el("h3", "", TITULO_GRATIS), el("p", "hint modulos-origem", deps.gratuitos ? TEXTO_GRATIS : TEXTO_GRATIS_SEM_AGENTES));
    const grade = el("div", "modulo-cartoes");
    for (const g of deps.gratuitos ? MODULOS_GRATIS : []) {
      // Sem a ficha neste computador, vale o que a máquina disse: o cartão não oferece instalar o que ela já tem.
      const naMaquina = moduloNaMaquina(g.id);
      const v = cartaoGratis(g, listaDo(g.id)?.modulos.find((x) => x.id === g.id) ?? (ehSemFicha(naMaquina) ? naMaquina : undefined));
      const c = el("div", "modulo-cartao modulo-cartao-fixo");
      const topo = el("div", "modulo-cartao-topo"); topo.append(el("span", "modulo-avatar", g.rotulo[0]), el("span", `pill modulo-selo ${v.selo.classe}`, v.selo.texto));
      c.append(topo, el("strong", "", g.rotulo), el("span", "hint", CATEGORIA_GRATIS), el("p", "hint modulo-cartao-desc", g.descricao));
      if (v.acao !== null) {
        const instala = v.acao.tipo === "instalar";
        const b = btn(v.acao.rotulo, instala ? "btn-primary" : "btn-ghost", () => {
          if (instala) instalarDe(g.repositorio); else abrirFicha(g.id);
        }, instala && imp.lendo);
        b.setAttribute("aria-label", `${v.acao.rotulo} ${g.rotulo}`);
        const a = el("div", "admin-actions"); a.append(b); c.append(a);
      }
      grade.append(c);
    }
    if (deps.cobrinha !== null) grade.append(cartaoDaCobrinha(deps.cobrinha));
    box.append(grade);
    return box;
  }
  function cartaoDoCrm(crm: NonNullable<ModulosPageDeps["crm"]>): HTMLElement | null {
    const v = cartaoCrm(crm.estado());
    if (v === null) return null;
    const c = el("div", "modulo-cartao modulo-cartao-fixo");
    const topo = el("div", "modulo-cartao-topo"); topo.append(el("span", "modulo-avatar", "C"));
    topo.append(el("span", `pill modulo-selo ${v.selo.classe}`, v.selo.texto));
    c.append(topo, el("strong", "", "CRM"), el("span", "hint", "Vendas e atendimento"), el("p", "hint modulo-cartao-desc", "Pipelines e caixas dentro do Gmail; o agente anota as conversas do WhatsApp."));
    for (const l of v.linhas) c.append(el("span", "", l));
    if (v.aviso !== null) c.append(el("p", v.aviso.ruim ? "hint bad-hint" : "hint", v.aviso.texto));
    if (v.log.length > 0) { const pre = el("pre", "modulo-log hint"); pre.textContent = v.log.join("\n"); c.append(pre); }
    if (v.acoes.length > 0) {
      const a = el("div", "admin-actions");
      for (const x of v.acoes) {
        if (x === "instalar") a.append(btn("Instalar", "btn-primary", () => { void crm.instalar(); }));
        else if (x === "gmail") a.append(btn("Abrir o CRM no Gmail", "btn-primary", () => crm.abrirNoGmail()));
        else a.append(btn("Configurar", "btn-ghost", () => crm.configurar()));
      }
      c.append(a);
    }
    return c;
  }

  /* ---------- Visão geral ---------- */
  function configuracao(m: ModuloVista, l: ModulosLista): HTMLElement {
    const box = el("div", "modulo-config");
    const gwOk = m.gateways.length === 0 || (l.gateway !== null && m.gateways.includes(l.gateway));
    const avisos: string[] = [...m.requisitos];
    if (m.indisponivel !== null) avisos.unshift(m.indisponivel);
    if (!gwOk) avisos.unshift(`Precisa do WhatsApp pelo ${m.gateways.join(" ou ")}; esta máquina usa ${l.gateway ?? "nenhum"}.`);
    if (avisos.length > 0) { const ul = el("ul", "admin-health"); for (const a of avisos) ul.append(el("li", "", a)); box.append(ul); }
    // Chaves: campo de senha; o que já tem valor aparece como "preenchida" (o valor nunca volta da máquina).
    if (m.credenciais.length > 0) {
      const rc = rascunhoCred.get(m.id) ?? {};
      const f = el("div", "admin-actions modulo-campos");
      for (const cr of m.credenciais) {
        const i = el("input"); i.type = "password"; i.autocomplete = "off"; i.maxLength = 4000;
        i.placeholder = m.estado.preenchidas.includes(cr.chave) ? "preenchida ✓ (cole para trocar)" : "cole aqui";
        i.value = rc[cr.chave] ?? ""; i.disabled = ocupado !== null;
        i.addEventListener("input", () => { rascunhoCred.set(m.id, { ...(rascunhoCred.get(m.id) ?? {}), [cr.chave]: i.value }); });
        f.append(field(cr.rotulo, i, cr.ajuda));
      }
      f.append(btn("Salvar chaves", "btn-ghost", () => {
        const patch = Object.fromEntries(Object.entries(rascunhoCred.get(m.id) ?? {}).filter(([, v]) => v.trim() !== ""));
        if (Object.keys(patch).length === 0) return;
        void acao(m.id, async () => { listas = await deps.api.modulosCredenciais(m.id, patch); rascunhoCred.delete(m.id); return { ok: true, log: ["chaves salvas na máquina"] }; });
      }, !l.liberado || l.erroMaquina !== null));
      box.append(f);
    }
    if (m.opcoes.length > 0) {
      const ro = rascunhoOpc.get(m.id) ?? {};
      const f = el("div", "admin-actions modulo-campos");
      for (const o of m.opcoes) {
        const atual = ro[o.chave] ?? m.estado.opcoes[o.chave] ?? o.padrao;
        const set = (v: string | number | boolean): void => { rascunhoOpc.set(m.id, { ...(rascunhoOpc.get(m.id) ?? {}), [o.chave]: v }); };
        const ctl = el("input");
        if (o.tipo === "booleano") { ctl.type = "checkbox"; ctl.checked = atual === true; ctl.addEventListener("change", () => set(ctl.checked)); }
        else { ctl.type = o.tipo === "numero" ? "number" : "text"; ctl.value = String(atual); ctl.maxLength = 2000; ctl.addEventListener("input", () => set(o.tipo === "numero" ? Number(ctl.value) : ctl.value)); }
        ctl.disabled = ocupado !== null;
        f.append(field(o.rotulo, ctl, o.ajuda));
      }
      f.append(btn("Salvar opções", "btn-ghost", () => {
        const patch = rascunhoOpc.get(m.id) ?? {};
        if (Object.keys(patch).length === 0) return;
        void acao(m.id, async () => { const r = await deps.api.modulosOpcoes(m.id, patch); if (r.ok) rascunhoOpc.delete(m.id); return r; });
      }, !l.liberado || l.erroMaquina !== null));
      box.append(f);
    }
    const a = el("div", "admin-actions");
    if (ocupado === m.id) a.append(carregando(m.estado.ligado ? "Trabalhando na máquina…" : "Ligando na máquina…"));
    else if (m.estado.ligado) {
      if (m.desatualizado) a.append(btn("Atualizar", "btn-primary", () => { void acao(m.id, () => deps.api.modulosLigar(m.id)); }, !l.liberado || l.erroMaquina !== null || m.indisponivel !== null));
      // O armConfirm é o clique: chamado ao desenhar, o botão nascia em "Confirmar desligar?" e o clique não fazia nada.
      const d = btn("Desligar", "btn-ghost", () => { deps.armConfirm(d, "Confirmar desligar?", () => { void acao(m.id, () => deps.api.modulosDesligar(m.id)); }); }, l.erroMaquina !== null);
      a.append(d);
    } else {
      const faltam = m.credenciais.filter((cr) => !m.estado.preenchidas.includes(cr.chave));
      a.append(btn("Ligar", "btn-primary", () => { void acao(m.id, () => deps.api.modulosLigar(m.id)); }, !l.liberado || l.erroMaquina !== null || !gwOk || faltam.length > 0 || m.indisponivel !== null));
      if (faltam.length > 0) a.append(el("span", "hint", `Falta: ${faltam.map((x) => x.rotulo).join(", ")}`));
    }
    box.append(a);
    const lg = logs.get(m.id);
    if (lg !== undefined && lg.linhas.length > 0) { const pre = el("pre", lg.ruim ? "modulo-log bad-hint" : "modulo-log hint"); pre.textContent = lg.linhas.join("\n"); box.append(pre); }
    return box;
  }
  function conexao(m: ModuloVista): HTMLElement {
    const box = el("div", "modulo-caixa");
    const linha = el("div", "modulo-caixa-linha");
    const t = m.teste;
    if (m.testar === null) linha.append(el("span", "hint", "Este módulo não traz teste de conexão."));
    else if (t === null) linha.append(el("span", "modulo-ponto"), el("span", "", "A conexão ainda não foi testada."), el("span", "hint modulo-direita", "Nunca testada"));
    else linha.append(el("span", `modulo-ponto ${t.ok ? "ok" : "bad"}`), el("span", "", t.ok ? `Conexão ok · ${t.ferramentas.length} ferramenta(s)` : `Falhou: ${t.erro ?? "sem motivo"}`), el("span", "hint modulo-direita", `Testada ${tempoDesde(t.em, Date.now())}`));
    box.append(linha);
    return box;
  }
  function guiaResumo(m: ModuloVista): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (m.guia.paraQue) out.push(el("h4", "", "Para que serve"), el("p", "", m.guia.paraQue));
    if (m.guia.cuidados.length > 0) { out.push(el("h4", "", "Cuidados")); const ul = el("ul", "modulo-lista"); for (const c of m.guia.cuidados) ul.append(el("li", "", c)); out.push(ul); }
    return out;
  }
  function linkGuia(m: ModuloVista): HTMLElement | null {
    if (m.guia.completo === null) return null;
    const url = m.guia.completo;
    return btn("Ler guia completo →", "btn-ghost", () => { void deps.api.openExternal(url); });
  }

  /* ---------- abas ---------- */
  function abaGeral(m: ModuloVista, l: ModulosLista): HTMLElement[] {
    const out = [secao(m.estado.ligado ? "Configuração" : "Ligar nesta máquina", configuracao(m, l)), secao("Conexão", conexao(m))];
    const resumo = guiaResumo(m); const link = linkGuia(m);
    if (resumo.length > 0 || link !== null) out.push(secao("Guia", ...resumo, ...(link === null ? [] : [link])));
    return out;
  }
  function abaFerramentas(m: ModuloVista): HTMLElement[] {
    const t = m.teste;
    if (t === null || t.ferramentas.length === 0) return [el("p", "hint", m.testar === null ? "Este módulo não lista as ferramentas." : "Teste a conexão para ver as ferramentas que o agente ganha com este módulo.")];
    const ul = el("ul", "modulo-ferramentas");
    for (const f of t.ferramentas) { const li = el("li"); li.append(el("code", "", f.nome)); if (f.descricao) li.append(el("span", "hint", f.descricao)); ul.append(li); }
    return [el("p", "hint", `${t.ferramentas.length} ferramenta(s), do teste ${tempoDesde(t.em, Date.now())}.`), ul];
  }
  function abaGuia(m: ModuloVista): HTMLElement[] {
    const out = guiaResumo(m);
    for (const p of m.guia.texto) out.push(el("p", "", p));
    const link = linkGuia(m); if (link !== null) out.push(link);
    return out.length > 0 ? out : [el("p", "hint", "Este módulo não traz guia.")];
  }
  function abaPassos(m: ModuloVista): HTMLElement[] {
    const feitas = marcas(m);
    const ol = el("ol", "modulo-passos");
    let anteriorFeito = true;
    m.passos.forEach((p: ModuloPasso, i) => {
      const feito = anteriorFeito && passoFeito(p, m, feitas);
      const li = el("li", `modulo-passo${feito ? " feito" : anteriorFeito ? " atual" : ""}`);
      li.append(el("span", "modulo-passo-n", feito ? "✓" : String(i + 1)));
      const corpo = el("div", "modulo-passo-corpo");
      corpo.append(el("strong", "", p.titulo));
      if (p.texto) corpo.append(el("p", "hint", p.texto));
      const acoes = el("div", "admin-actions");
      if (anteriorFeito && !feito) {
        if (p.pergunta) acoes.append(btn("Perguntar no chat", "btn-ghost", () => perguntar(m, p.pergunta)));
        if (p.conclui === "manual") acoes.append(btn(p.botao, "btn-primary", () => { marcar(m, p.id, true); render(); }));
        else if (p.conclui === "testado" && m.testar !== null && m.estado.ligado) acoes.append(btn("Testar conexão", "btn-primary", () => { void testar(m); }));
        else if (p.conclui !== "manual") acoes.append(el("span", "hint", "Conclui sozinho quando acontecer (veja Visão geral)."));
      }
      if (acoes.childElementCount > 0) corpo.append(acoes);
      li.append(corpo); ol.append(li);
      anteriorFeito = feito;
    });
    const refazer = btn("Refazer as marcações", "btn-ghost", () => { for (const p of m.passos) marcar(m, p.id, false); render(); });
    return [ol, refazer];
  }

  function detalhes(m: ModuloVista, l: ModulosLista): HTMLElement {
    const col = el("aside", "modulo-detalhes");
    const dl = el("dl", "modulo-dl");
    const linha = (k: string, v: string | HTMLElement): void => { dl.append(el("dt", "", k)); const dd = el("dd"); if (typeof v === "string") dd.textContent = v; else dd.append(v); dl.append(dd); };
    linha("Situação", situacao(m).texto);
    if (m.categoria) linha("Categoria", m.categoria);
    linha("Versão", m.estado.ligado && m.estado.versao !== null && m.estado.versao !== m.versao ? `${m.estado.versao} (há ${m.versao})` : m.versao);
    linha("Acesso", m.credenciais.length > 0 ? `Chave guardada na máquina (${m.credenciais.map((c) => c.rotulo).join(", ")})` : "Sem chave no app (o módulo cuida do login)");
    linha("Onde roda", `Agente da máquina ${deps.host()}`);
    const id = el("code", "", m.id); linha("Identificador", id);
    linha("Origem", m.origem !== null ? `${m.origem.repositorio} · commit ${m.origem.commit.slice(0, 7)}` : m.repo !== null ? `${l.fonte.repositorio} → ${m.repo.url.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "")} · commit ${m.repo.commit.slice(0, 7)}` : l.fonte.repositorio);
    if (m.requer.length > 0) linha("Usa os módulos", m.requer.join(", "));
    const box = el("div", "modulo-caixa"); box.append(dl);
    col.append(el("h3", "", "Detalhes"), box);
    return col;
  }

  /** "Mostrar na lateral": em todo módulo, ligado ou não (a linha abre a ficha até ele ter a página aberta). */
  function caixaDaLateral(m: ModuloVista): HTMLElement {
    const rot = el("label", "modulo-na-lateral");
    const cx = document.createElement("input"); cx.type = "checkbox"; cx.checked = estaNaLateral(naLateral(), m.id);
    rot.title = m.pagina !== null ? `Uma linha em Páginas, na lateral, que abre ${m.pagina.rotulo}` : "Uma linha em Páginas, na lateral, que abre este módulo";
    cx.addEventListener("change", () => { escolherLateral(m, cx.checked); });
    rot.append(cx, el("span", "", "Mostrar na lateral"));
    return rot;
  }

  /** "Avisar neste computador": só em módulo que declara `avisos`; começa desligado e vale para este computador. */
  function caixaDosAvisos(m: ModuloVista): HTMLElement {
    const rot = el("label", "modulo-na-lateral");
    const cx = document.createElement("input"); cx.type = "checkbox"; cx.checked = avisam.ligados.includes(m.id); cx.disabled = !m.estado.ligado && !cx.checked;
    rot.title = m.estado.ligado ? "Um ponto na linha do módulo e uma notificação sem som quando ele tiver algo novo. O app pergunta a cada 15 minutos, com esta janela aberta" : "Ligue o módulo para escolher";
    cx.addEventListener("change", () => { const quer = cx.checked; cx.disabled = true; void deps.api.modulosAvisar(m.id, quer).then(receberAvisos).catch(() => { cx.checked = !quer; cx.disabled = false; }); });
    rot.append(cx, el("span", "", "Avisar neste computador"));
    return rot;
  }

  /** "Abrir ao fechar todas as abas": em módulo com página própria, no app que tem tela sem abas; desligado, não dá para marcar. */
  function caixaDaTelaVazia(m: ModuloVista): HTMLElement {
    const rot = el("label", "modulo-na-lateral");
    const cx = document.createElement("input"); cx.type = "checkbox"; cx.checked = daTelaVazia()?.id === m.id; cx.disabled = !m.estado.ligado;
    rot.title = m.estado.ligado ? "Com todas as abas fechadas, a página deste módulo aparece no lugar de Módulos (ou da cobrinha)" : "Ligue o módulo para escolher";
    cx.addEventListener("change", () => { escolherTelaVazia(cx.checked ? m : null); });
    rot.append(cx, el("span", "", "Abrir ao fechar todas as abas"));
    return rot;
  }

  function ficha(m: ModuloVista, l: ModulosLista): HTMLElement {
    const f = el("div", "modulo-ficha");
    const voltar = el("button", "btn btn-ghost btn-small modulo-voltar", "← Módulos"); voltar.type = "button";
    voltar.addEventListener("click", () => { aberto = null; render(); });
    const cab = el("header", "modulo-cabecalho");
    const tit = el("div", "modulo-titulo");
    const linhaNome = el("div", "modulo-nome"); linhaNome.append(el("h2", "", m.rotulo), selo(m));
    tit.append(linhaNome);
    if (m.descricao) tit.append(el("p", "hint", m.descricao));
    cab.append(avatar(m), tit);
    if (m.pagina !== null) { const pg = m.pagina; const ab = btn(`Abrir ${pg.rotulo}`, "btn-primary", () => { void abrirPagina(m); }, !m.estado.ligado || l.erroMaquina !== null || !l.liberado); if (!m.estado.ligado) ab.title = "Ligue o módulo para abrir a página dele"; cab.append(ab); }
    if (m.testar !== null) cab.append(btn(ocupado === m.id ? "Testando…" : "↻ Testar conexão", "btn-ghost modulo-testar", () => { void testar(m); }, !m.estado.ligado || l.erroMaquina !== null));
    // As duas escolhas, uma embaixo da outra: lado a lado espremiam a descrição do módulo.
    const escolhas = el("div", "modulo-escolhas"); escolhas.append(caixaDaLateral(m));
    if (m.avisos) escolhas.append(caixaDosAvisos(m));
    if (m.pagina !== null && deps.cobrinha !== null) escolhas.append(caixaDaTelaVazia(m));
    cab.append(escolhas);
    f.append(voltar, cab);
    if (m.exemplos.length > 0) {
      const ex = el("div", "modulo-exemplos"); ex.append(el("span", "hint", "O que dá para pedir"));
      for (const e of m.exemplos) { const b = btn(e, "btn-ghost modulo-chip", () => perguntar(m, e), !m.estado.ligado); if (!m.estado.ligado) b.title = "Ligue o módulo para o agente conseguir responder"; ex.append(b); }
      f.append(ex);
    }
    const abas: [Aba, string][] = [["geral", "Visão geral"], ["ferramentas", "Ferramentas"], ["guia", "Guia"], ...(m.passos.length > 0 ? [["passos", "Primeiros passos"] as [Aba, string]] : [])];
    if (!abas.some(([a]) => a === aba)) aba = "geral";
    const barra = el("nav", "modulo-abas");
    for (const [a, rot] of abas) { const b = el("button", `modulo-aba${a === aba ? " ativa" : ""}`, rot); b.type = "button"; b.addEventListener("click", () => { aba = a; render(); }); barra.append(b); }
    const grade = el("div", "modulo-grade");
    const principal = el("div", "modulo-principal");
    principal.append(barra, ...(aba === "geral" ? abaGeral(m, l) : aba === "ferramentas" ? abaFerramentas(m) : aba === "guia" ? abaGuia(m) : abaPassos(m)));
    grade.append(principal, detalhes(m, l));
    f.append(grade);
    return f;
  }

  /** O bloco de um produto: de onde vieram os módulos, os avisos (fonte, licença, manifesto) e um item por módulo (itemDoModulo). */
  function blocoDoProduto(l: ModulosLista): HTMLElement {
    const box = el("div", "modulos-bloco");
    box.append(el("h3", "", l.rotulo));
    // Origem: de qual repositório os módulos vieram, em que commit e há quanto tempo (o app não leva módulo nenhum dentro).
    box.append(linhaDeOrigem(l.fonte.linha, l.fonte.repositorio));
    // Aviso da fonte: sem acesso (o bloco fica só nisso), sem rede ou sem git (com os já baixados embaixo), erro do git.
    const f = l.fonte;
    if (f.mensagem !== "" && f.estado !== "atualizado" && f.estado !== "em-dia") box.append(el("p", `hint ${f.estado === "sem-rede" && f.baixados ? "guide-pair-note" : "bad-hint"}`, f.mensagem));
    if (!f.visiveis) return box;
    if (!l.liberado) box.append(blocoOferta(l));
    for (const a of l.avisos) box.append(el("p", "hint bad-hint", a));
    const grade = el("div", "modulo-cartoes");
    for (const m of l.modulos) grade.append(itemDoModulo(m, l));
    box.append(grade);
    return box;
  }

  function render(): void {
    if (page === null) return;
    // O pedido de foco no campo do link vale só para esta pintura: se ela não chegar a "Meus módulos" (ficha aberta,
    // lista ainda lendo), ele se perde em vez de puxar o foco numa repintura qualquer depois.
    const focar = focarImportar; focarImportar = false;
    panel.replaceChildren();
    const l = aberto === null ? undefined : listaDo(aberto);
    const m = l?.modulos.find((x) => x.id === aberto);
    if (m !== undefined && l !== undefined) {
      panel.classList.remove("modulos-lista");
      if (erro !== null) panel.append(el("p", "hint bad-hint", erro));
      if (l.erroMaquina !== null) panel.append(el("p", "hint bad-hint", l.erroMaquina));
      panel.append(ficha(m, l));
      return;
    }
    aberto = null;
    panel.classList.toggle("modulos-lista", !guia);
    if (guia) { panel.append(guiaDeCriar({ aoVoltar: () => { guia = false; render(); }, aoImportar: irAoImportar, aoWhatsapp: abrirWhatsapp })); return; }
    // A página junta o que já vem no meu-bot e os produtos, e cada bloco leva o seu nome. Os botões do topo ficam ao lado
    // do título, no tamanho do texto (abaixo da frase quando a página é estreita).
    const temProdutos = deps.temProdutos();
    // O que mais dá para contratar fica no console da conta (abre logado, no navegador). Falha ao abrir (sem navegador
    // padrão, IPC fora): o motivo aparece abaixo dos botões, em vez de o clique não fazer nada.
    const mk = botaoComIcone("arrow-up-right", "Ver o Marketplace", "btn-ghost", true);
    mk.title = "Abre no site o que dá para somar à sua conta: apps, máquinas e Macs a mais";
    mk.addEventListener("click", () => abrirMarketplace(mk, null));
    const acoes: HTMLElement[] = [];
    if (temProdutos) {
      const b = botaoComIcone("rotate-cw", "Atualizar módulos", "btn-ghost");
      b.disabled = baixando || lendo || ocupado !== null;
      b.title = "Confere o repositório de cada produto de módulos (git pull) e relê o estado na máquina";
      b.addEventListener("click", () => { void atualizar(); });
      acoes.push(b);
    }
    acoes.push(mk);
    panel.append(topoDaLista("Módulos", fraseDoTopo(temProdutos, deps.maquinaCompartilhada), acoes));
    const faixa = (): void => { if (!faixaFechada()) panel.append(faixaParaQuemCria({ aoPasso: (a) => { if (a === "guia") abrirGuia(); else if (a === "whatsapp") abrirWhatsapp(); else irAoImportar(); }, aoMarketplace: (b) => abrirMarketplace(b, null), aoFechar: fecharFaixa })); };
    const meus = (l: ModulosLista | undefined): void => {
      panel.append(blocoMeus(l));
      if (!focar) return;
      campoImportar?.scrollIntoView({ block: "center" });
      campoImportar?.focus({ preventScroll: true });
    };
    // Sem produto de módulos nesta máquina: só o que já vem no meu-bot, sem "Atualizar módulos" e sem lista para ler.
    if (!temProdutos) {
      faixa();
      for (const b of [blocoGratuitos(), blocoIncluido()]) if (b !== null) panel.append(b);
    const adicionais = blocoAdicionais(); if (adicionais !== null) panel.append(adicionais);
    const paginas = blocoPaginas(); if (paginas !== null) panel.append(paginas);
      if (erro !== null) panel.append(el("p", "hint bad-hint", erro));
      if (listas === null && lendo) panel.append(carregando("Lendo os módulos da máquina…"));
      // A máquina que não respondeu: o motivo aparece aqui também, acima de Meus módulos (os botões ficam parados).
      const semResposta = listas?.find((x) => x.erroMaquina !== null)?.erroMaquina ?? null;
      if (semResposta !== null) panel.append(el("p", "hint bad-hint", semResposta));
      meus(listas?.find((x) => x.produto === IMPORTADOS));
      return;
    }
    if (baixando) panel.append(carregando("Conferindo os repositórios dos módulos…"));
    if (erro !== null) panel.append(el("p", "hint bad-hint", erro));
    faixa();
    for (const b of [blocoGratuitos(), blocoIncluido()]) if (b !== null) panel.append(b);
    const adicionais = blocoAdicionais(); if (adicionais !== null) panel.append(adicionais);
    const paginas = blocoPaginas(); if (paginas !== null) panel.append(paginas);
    if (listas === null) { if (lendo) panel.append(carregando("Lendo os módulos da máquina…")); return; }
    // O SSH é um só para todos os produtos: o erro da máquina aparece uma vez, em cima.
    const erroMaquina = listas.find((x) => x.erroMaquina !== null)?.erroMaquina ?? null;
    if (erroMaquina !== null) panel.append(el("p", "hint bad-hint", erroMaquina));
    for (const x of listasDoApp(listas.filter((y) => y.produto !== IMPORTADOS), deps.soDoProduto)) panel.append(blocoDoProduto(x));
    meus(listas.find((x) => x.produto === IMPORTADOS));
  }
  /** O estado do CRM mudou (consulta, instalação, progresso): repinta a lista se ela está na tela; a ficha não mostra o CRM. */
  function repintarLista(): void {
    // A licença chegou (ou mudou) depois de a página abrir: os produtos que passaram a existir são lidos agora.
    if (page !== null && deps.temProdutos() && listas === null && !lendo && !baixando && erro === null) { void atualizar(); return; }
    if (!panel.hidden && aberto === null) render();
  }

  const abrirLista = (): void => {
    if (page === null) { page = deps.definePage("modulos", "Módulos", panel, render); void atualizar(); }
    deps.openPage(page);
  };
  /** A página na lista, mesmo que a pessoa a tenha deixado na ficha de um módulo: quem chama manda procurar um cartão dela. */
  const abrirNaLista = (): void => { aberto = null; guia = false; abrirLista(); render(); };
  /** A linha de um módulo na lateral: a página dele quando pode abrir; senão a ficha; sumiu da máquina, a lista. */
  async function abrirDaLateral(id: string): Promise<void> {
    if (listas === null) { abrirLista(); while (listas === null && (lendo || baixando)) await new Promise((r) => setTimeout(r, 150)); }
    const l = listaDo(id); const m = l?.modulos.find((x) => x.id === id) ?? null;
    const destino = destinoDaLinha(m === null ? null : { pagina: m.pagina, ligado: m.estado.ligado }, l !== undefined && l.liberado && l.erroMaquina === null);
    if (destino === "pagina" && m !== null) { await abrirPagina(m); return; }
    aberto = destino === "ficha" && m !== null ? m.id : null; aba = "geral"; guia = false;
    abrirLista(); render();
  }

  /* ---------- pedidos de fora da página (a lista dos MCPs, conversa/mcps.ts) ---------- */
  const lidas = async (): Promise<void> => { while (lendo || baixando) await new Promise((r) => setTimeout(r, 150)); };
  /**
   * Um módulo nesta máquina. Sem a lista (ou com a máquina muda na última leitura), ela é lida agora, sem abrir a
   * página. O que a máquina tem e este computador não mostra volta na hora, como o que está fora: é o que a última
   * leitura disse. A lista dos MCPs pergunta a cada abertura, e cada leitura tenta baixar de novo as cópias que
   * faltam; a ficha chega na leitura seguinte da página (ao abri-la pela primeira vez, em "Atualizar módulos" ou
   * depois de uma ação nela).
   */
  async function situacaoDoModulo(id: string): Promise<ModuloDoTema> {
    const agora = moduloNaMaquina(id);
    if (agora !== "lendo" && agora !== "sem-resposta") return agora;
    if (!lendo && !baixando) await ler();
    await lidas();
    return moduloNaMaquina(id);
  }
  /** O nome do módulo: o do manifesto ou, antes de a lista ser lida, o que a lateral guardou. null = ninguém sabe ainda. */
  const rotuloDoModulo = (id: string): string | null => listaDo(id)?.modulos.find((x) => x.id === id)?.rotulo ?? [...naLateral(), ...agentes()].find((x) => x.id === id)?.rotulo ?? null;
  /** O mesmo "Instalar" de um cartão, com a página aberta antes: a prévia aparece em "Meus módulos", que só existe com a lista lida. */
  async function instalarPeloLink(repositorio: string): Promise<void> {
    aberto = null; guia = false; abrirLista(); render();
    await lidas(); instalarDe(repositorio);
  }
  async function abrirFichaDoModulo(id: string, ligar: boolean): Promise<void> {
    guia = false; abrirLista();
    await lidas(); abrirFicha(id, ligar);
  }

  return {
    pedirPlanilha,
    responderPagina,
    abrirAba,
    repintarLista,
    naLateral,
    comAviso: (id: string): boolean => avisam.pontos.includes(id),
    agentes,
    tirarDaLateral,
    abrirDaLateral,
    situacaoDoModulo,
    rotuloDoModulo,
    instalarPeloLink,
    abrirFichaDoModulo,
    daTelaVazia,
    escolherTelaVazia,
    prepararTelaVazia,
    abrirNaLista,
    open: abrirLista,
  };
}
