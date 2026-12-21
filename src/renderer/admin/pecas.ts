/**
 * Variante: admin. As peças do desenho das páginas do meu-bot-admin (19 dez 2026, a partir da imagem do dono):
 * cabeçalho da página, cartão com título e ações, botão com ícone, faixa de aviso, selo, bloco de número e a caixa da
 * tabela. Cada página monta a tela com estas peças em vez de repetir classes e medidas; o desenho mora em admin.css
 * (classes `.adm-*`, só com os tokens do tokens.css). Sem estado: recebe o que mostrar e devolve o nó.
 * O guia dos tutoriais do cliente usa as mesmas peças (selo, faixa de aviso, cartão recolhido, botão com ícone) na lista
 * "Mais contas do Claude" (agente/contas-agente.ts): o admin.css é carregado pelo index.html nas duas variantes.
 */
import type { BlocoDeNumero, HealthLine, HistoricoDaBox } from "../lib/admin-view.js";
import { el } from "../lib/dom.js";
import { icone, type NomeIcone } from "../lib/icones.js";

export type Tom = "ok" | "aviso" | "erro" | "neutro";
type Conteudo = string | Node;

/** A página inteira: respiro e distância entre os cartões. Chame uma vez no painel da página. */
export function marcarPagina(panel: HTMLElement): void { panel.classList.add("adm-pagina"); }

/** Selo em caixa alta, título e a frase de apoio, com a linha embaixo. */
export function cabecalhoDaPagina(selo: string, titulo: string, texto: string): HTMLElement {
  const head = el("div", "guide-head adm-cabecalho");
  const corpo = el("div", "tut-body");
  corpo.append(el("span", "tut-badge", selo), el("h2", "", titulo), el("p", "", texto));
  head.append(corpo);
  return head;
}

/** Cartão com o título à esquerda e as ações à direita. O conteúdo entra em `raiz`, abaixo do topo. */
export function cartao(titulo: string, acoes: readonly HTMLElement[] = []): { raiz: HTMLElement; topo: HTMLElement } {
  const raiz = el("div", "adm-cartao");
  const topo = el("div", "adm-cartao-topo");
  topo.append(el("strong", "", titulo), ...acoes);
  raiz.append(topo);
  return { raiz, topo };
}

/**
 * Cartão que abre e fecha (os Registros): a seta gira, o título e os extras ficam no topo e o conteúdo entra em
 * `corpo`. Quem usa ouve o `toggle` de `raiz`, ou passa `aoMudar` quando a tela é remontada com frequência (o guia dos
 * tutoriais repinta a cada leitura da máquina) e precisa guardar o aberto/fechado fora do nó: `aoMudar` roda no próprio
 * clique, antes de qualquer repintura. O `toggle` chega depois e, numa tela remontada no mesmo instante, chegava de um
 * nó que já tinha saído da página: o cartão que a pessoa acabou de fechar reabria.
 */
export function cartaoRecolhido(titulo: string, aberto: boolean, extras: readonly HTMLElement[] = [], aoMudar?: (aberto: boolean) => void): { raiz: HTMLDetailsElement; corpo: HTMLElement } {
  const raiz = el("details", "adm-cartao adm-recolhido"); raiz.open = aberto;
  const topo = el("summary", "adm-cartao-topo");
  topo.append(icone("chevron-right", 14), el("strong", "", titulo), ...extras);
  const corpo = el("div", "adm-recolhido-corpo");
  raiz.append(topo, corpo);
  if (aoMudar !== undefined) ouvirRecolhido(raiz, topo, aoMudar);
  return { raiz, corpo };
}
/** O que `ouvirRecolhido` precisa do `<details>` e do `<summary>`: só o estado e os eventos (o teste passa objetos simples). */
interface NoRecolhido { open: boolean; isConnected: boolean; addEventListener(tipo: string, ouvinte: (ev: Event) => void): void }
/**
 * Avisa `aoMudar` do aberto/fechado de um cartão recolhido. No clique do título (o Enter e o espaço viram clique) o
 * estado ainda não trocou, então o que vale é o contrário do de agora. O `toggle` cobre o que abre por outro caminho
 * (a busca da página abre o que casa) e só vale de um nó que ainda está na tela.
 */
export function ouvirRecolhido(raiz: NoRecolhido, topo: Pick<NoRecolhido, "addEventListener">, aoMudar: (aberto: boolean) => void): void {
  topo.addEventListener("click", (ev) => { if (!ev.defaultPrevented) aoMudar(!raiz.open); });
  raiz.addEventListener("toggle", () => { if (raiz.isConnected) aoMudar(raiz.open); });
}

/** Uma parte de um cartão com o seu rótulo em caixa alta; a segunda em diante ganha a linha que a separa da anterior. */
export function secao(rotulo: string, ...conteudo: Conteudo[]): HTMLElement {
  const s = el("div", "adm-secao");
  s.append(el("span", "adm-secao-rotulo", rotulo), ...conteudo);
  return s;
}

/**
 * Linhas de estado (saúde, licença, progresso, uso, checklist): ✓ verde no que está certo, ✗ vermelho no que falhou e um
 * ponto no que só informa. O desenho não fica só na cor: quem não distingue verde de vermelho lê a forma. `step` (o
 * passo do tutorial em que a pessoa parou, ou o que falta num item) vem apagado, depois do texto. `aoLado` põe, à
 * direita de cada linha, o selo e o botão dela (o checklist do Preparar máquina); em janela estreita eles descem.
 */
export function linhasDeEstado(linhas: readonly HealthLine[], aoLado?: (indice: number) => readonly Node[]): HTMLUListElement {
  const ul = el("ul", `adm-estados${aoLado === undefined ? "" : " com-lado"}`);
  for (const [i, l] of linhas.entries()) {
    const li = el("li", l.ok === null ? "" : l.ok ? "ok" : "bad");
    const texto = el("span", "adm-estado-texto", l.text);
    if (l.step !== undefined) texto.append(el("span", "adm-passo", l.step));
    li.append(l.ok === null ? el("span", "adm-ponto") : icone(l.ok ? "check" : "x", 14), texto);
    if (aoLado !== undefined) li.append(...aoLado(i));
    ul.append(li);
  }
  return ul;
}

/** Botão pequeno com ícone e rótulo (o rótulo fica em `.rot`, para `rotular` trocar o texto sem apagar o desenho). */
export function botaoComIcone(nome: NomeIcone, rotulo: string, classe = "btn btn-ghost btn-small"): HTMLButtonElement {
  const b = el("button", `${classe} adm-btn-icone`); b.type = "button";
  b.append(icone(nome, 14), el("span", "rot", rotulo));
  return b;
}

/** Botão só de ícone, discreto (o lápis do apelido). `rotulo` vira a dica e o nome para leitor de tela. */
export function botaoSoIcone(nome: NomeIcone, rotulo: string): HTMLButtonElement {
  const b = el("button", "adm-btn-so-icone"); b.type = "button"; b.title = rotulo; b.setAttribute("aria-label", rotulo);
  b.append(icone(nome, 13));
  return b;
}

/** O "Atualizar" do canto do cartão. */
export function botaoAtualizar(titulo: string, onClick: () => void): HTMLButtonElement {
  const b = botaoComIcone("rotate-cw", "Atualizar");
  b.title = titulo;
  b.addEventListener("click", onClick);
  return b;
}

const ICONE_DO_TOM: Record<"ok" | "aviso" | "erro", NomeIcone> = { ok: "check", aviso: "triangle-alert", erro: "triangle-alert" };

/** Faixa de aviso: ícone, fundo tingido e o texto (com `strong` onde o caminho merece destaque). */
export function faixaDeAviso(tom: "ok" | "aviso" | "erro", ...conteudo: Conteudo[]): HTMLElement {
  const f = el("div", `adm-aviso ${tom}`);
  f.setAttribute("role", tom === "erro" ? "alert" : "status");
  const texto = el("span");
  texto.append(...conteudo);
  f.append(icone(ICONE_DO_TOM[tom], 16), texto);
  return f;
}

/** O resultado de uma ação (o `msg` das páginas): verde ou vermelho, sem repetir o ✓/✗ que o ícone já diz. */
export function faixaDoResultado(msg: { text: string; bad: boolean }): HTMLElement {
  return faixaDeAviso(msg.bad ? "erro" : "ok", msg.text.replace(/^[✓✗]\s*/, ""));
}

/** Selo em pílula. `quebra`: texto longo (comentário de uma chave) pode quebrar de linha em vez de vazar. */
export function selo(texto: string, tom: Tom = "neutro", quebra = false): HTMLElement {
  return el("span", `adm-selo${tom === "neutro" ? "" : ` ${tom}`}${quebra ? " quebra" : ""}`, texto);
}

/** Estado com ponto colorido na frente ("● instalado"). */
export function estadoComPonto(texto: string, tom: Tom = "ok"): HTMLElement {
  return el("span", `adm-estado ${tom}`, texto);
}

/** Um bloco de número (lib/admin-view.ts `blocosDaMaquina`): rótulo, valor, barra e detalhe. */
export function blocoDeNumero(b: BlocoDeNumero): HTMLElement {
  const c = el("div", `adm-bloco${b.tom === null ? "" : ` ${b.tom}`}`);
  c.title = b.dica;
  const valor = el("div", "adm-bloco-valor", b.valor);
  if (b.resto !== "") valor.append(el("small", "", b.resto));
  c.append(el("div", "adm-bloco-rotulo", b.rotulo), valor);
  if (b.barraPct !== null) {
    const barra = el("div", `adm-bloco-barra${b.nivel === null ? "" : ` ${b.nivel}`}`);
    const cheio = el("span"); cheio.style.width = `${b.barraPct}%`;
    barra.append(cheio); c.append(barra);
  }
  for (const d of b.detalhe) c.append(el("p", "adm-bloco-detalhe", d));
  if (b.alerta !== null) c.append(el("p", "adm-bloco-detalhe alerta", b.alerta));
  return c;
}

/** A fileira de blocos. */
export function blocos(itens: readonly BlocoDeNumero[]): HTMLElement {
  const g = el("div", "adm-blocos");
  for (const b of itens) g.append(blocoDeNumero(b));
  return g;
}

/** Nota de uma linha com o assunto em negrito: "Hermes e transcritor: um só para todos…". Caminhos entre crases viram `code`. */
export function nota(assunto: string, texto: string): HTMLElement {
  const p = el("p", "adm-nota");
  p.append(el("strong", "", `${assunto}:`), " ");
  for (const [i, parte] of texto.split("`").entries()) p.append(i % 2 === 1 ? el("code", "", parte) : parte);
  return p;
}

/**
 * Tabela do admin: cabeçalho em caixa alta e, com `emCartoes`, um cartão por linha no Duo fechado (cada célula leva o
 * nome da coluna em `data-rotulo`; célula `larga` ocupa a linha inteira do cartão).
 */
export function tabela(colunas: readonly string[], emCartoes = false): { t: HTMLTableElement; linha: (celulas: readonly HTMLTableCellElement[]) => HTMLTableRowElement } {
  const t = el("table", `adm-tabela${emCartoes ? " em-cartoes" : ""}`);
  const cab = el("tr");
  for (const h of colunas) cab.append(el("th", "", h));
  t.append(cab);
  const linha = (celulas: readonly HTMLTableCellElement[]): HTMLTableRowElement => {
    const tr = el("tr");
    for (const [i, td] of celulas.entries()) { const r = colunas[i] ?? ""; if (r !== "") td.dataset["rotulo"] = r; tr.append(td); }
    t.append(tr);
    return tr;
  };
  return { t, linha };
}

/** A caixa com borda em volta da tabela; larga demais, a tabela rola de lado dentro dela. */
export function caixaDaTabela(t: HTMLTableElement): HTMLElement {
  const c = el("div", "adm-tabela-caixa");
  c.append(t);
  return c;
}

const SVG = "http://www.w3.org/2000/svg";
/**
 * O histórico de um usuário em barras (uma por hora, a mais nova à direita), com a linha do aperto e a frase curta
 * embaixo. Cada barra diz o valor ao passar o mouse; o título do conjunto traz todos os números. Uma série só: sem
 * legenda. A barra que passou de 85% do aperto muda de cor, e a frase ao lado diz o mesmo em palavras.
 */
export function historicoEmBarras(h: HistoricoDaBox): HTMLElement {
  const L = 4, A = 20, largura = h.barras.length * L;
  const caixa = el("div", "adm-historico"); caixa.title = h.titulo;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${largura} ${A}`); svg.setAttribute("width", String(largura)); svg.setAttribute("height", String(A));
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", h.titulo);
  h.barras.forEach((b, i) => {
    const r = document.createElementNS(SVG, "rect");
    const alt = b.pct === null ? 1 : Math.max(1, Math.round((Math.min(100, b.pct) * A) / 100));
    r.setAttribute("x", String(i * L)); r.setAttribute("y", String(A - alt)); r.setAttribute("width", String(L - 1)); r.setAttribute("height", String(alt)); r.setAttribute("rx", "1");
    r.setAttribute("class", b.pct === null ? "sem" : b.alto ? "alto" : "");
    const t = document.createElementNS(SVG, "title"); t.textContent = b.titulo; r.append(t);
    svg.append(r);
  });
  if (h.linhaPct !== null && h.linhaPct <= 100) {
    const y = Math.min(A - 0.5, Math.max(0.5, A - (h.linhaPct * A) / 100));
    const l = document.createElementNS(SVG, "line");
    l.setAttribute("x1", "0"); l.setAttribute("x2", String(largura)); l.setAttribute("y1", String(y)); l.setAttribute("y2", String(y)); l.setAttribute("class", "aperto");
    svg.append(l);
  }
  caixa.append(svg, el("span", "hint", h.texto));
  return caixa;
}
