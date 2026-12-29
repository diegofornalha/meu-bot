/**
 * As peças da vitrine da página Módulos (desenho do dono, 19 dez 2026): o topo com os botões, a faixa "Para quem cria",
 * a linha de origem com o repositório num selo, os vistos e o estado vazio de "Meus módulos" e o guia "Como criar um
 * módulo". Sem estado: cada peça recebe o que mostrar e o que fazer no clique, e devolve o nó. Os textos e as regras
 * são do modulos-vitrine-core.ts; o desenho mora em style.css (`.modulos-*`), só com os tokens do tokens.css.
 * A ilustração é feita de elementos e dos ícones embutidos: a CSP de algumas janelas não deixa carregar imagem.
 */
import { el } from "../lib/dom.js";
import { icone, type NomeIcone } from "../lib/icones.js";
import { cabecalho } from "../lib/pagina.js";
import { FAIXA, GUIA_DE_CRIAR, PASSOS_DA_FAIXA, ROTULO_DO_GUIA, ROTULO_WHATSAPP, VISTOS_DE_IMPORTAR, pedacosDaOrigem, type AcaoDoPasso } from "./modulos-vitrine-core.js";

/**
 * Botão com ícone e rótulo, na altura dos botões da vitrine. O rótulo fica em `.rot` (o `rotular` do lib/dom.ts troca o
 * texto sem apagar o desenho); `depois` põe o ícone à direita (a seta de "abre em outro lugar").
 */
export function botaoComIcone(nome: NomeIcone, rotulo: string, classe: string, depois = false): HTMLButtonElement {
  const b = el("button", `btn ${classe} modulos-btn`); b.type = "button";
  const rot = el("span", "rot", rotulo);
  if (depois) b.append(rot, icone(nome, 14)); else b.append(icone(nome, 14), rot);
  return b;
}

/** O topo da lista: o título e a frase à esquerda, os botões à direita (abaixo da frase quando a página é estreita). */
export function topoDaLista(titulo: string, frase: string, acoes: readonly HTMLElement[]): HTMLElement {
  const topo = el("div", "modulos-topo");
  const lado = el("div", "modulos-topo-acoes");
  lado.append(...acoes);
  topo.append(cabecalho(titulo, frase), lado);
  return topo;
}

/** A arte da faixa: a grade de módulos, o fone do suporte e o selo "Grátis". Só enfeite: fica fora da leitura de tela. */
function ilustracao(): HTMLElement {
  const arte = el("div", "modulos-arte");
  arte.setAttribute("aria-hidden", "true");
  const grade = el("div", "modulos-arte-grade");
  for (let i = 0; i < 4; i++) grade.append(el("span"));
  const fone = el("div", "modulos-arte-fone"); fone.append(icone("headset", 40));
  const gratis = el("div", "modulos-arte-gratis"); gratis.append(icone("check", 16), el("span", "", "Grátis"));
  const brilho1 = el("span", "modulos-arte-brilho um"); brilho1.append(icone("sparkle", 22));
  const brilho2 = el("span", "modulos-arte-brilho dois"); brilho2.append(icone("sparkle", 16));
  arte.append(grade, fone, gratis, brilho1, brilho2);
  return arte;
}

export interface FaixaAcoes {
  /** Passo com ação (abrir o guia, ir ao campo de importar). */
  aoPasso(acao: Exclude<AcaoDoPasso, null>): void;
  /** "Ver o Marketplace": recebe o botão, para o erro de abrir aparecer ao lado dele. */
  aoMarketplace(botao: HTMLButtonElement): void;
  aoFechar(): void;
}

/** A faixa "Para quem cria": o convite, os dois botões, a arte e os três passos. O passo sem ação não é botão. */
export function faixaParaQuemCria(a: FaixaAcoes): HTMLElement {
  const faixa = el("section", "modulos-faixa");
  faixa.setAttribute("aria-label", FAIXA.selo);
  const fechar = el("button", "modulos-faixa-fechar"); fechar.type = "button";
  fechar.title = "Fechar"; fechar.setAttribute("aria-label", "Fechar o convite para criar um módulo");
  fechar.append(icone("x", 14));
  fechar.addEventListener("click", () => a.aoFechar());

  const corpo = el("div", "modulos-faixa-corpo");
  const selo = el("span", "modulos-faixa-selo"); selo.append(icone("star", 12), el("span", "", FAIXA.selo));
  const titulo = el("h3", "modulos-faixa-titulo");
  titulo.append(FAIXA.titulo[0], el("span", "destaque", FAIXA.titulo[1]));
  const acoes = el("div", "modulos-faixa-acoes");
  const guia = botaoComIcone("arrow-right", ROTULO_DO_GUIA, "btn-primary", true);
  guia.addEventListener("click", () => a.aoPasso("guia"));
  const mk = botaoComIcone("arrow-up-right", "Ver o Marketplace", "btn-ghost", true);
  mk.title = "Abre no site o que dá para somar à sua conta";
  mk.addEventListener("click", () => a.aoMarketplace(mk));
  acoes.append(guia, mk);
  corpo.append(selo, titulo, el("p", "modulos-faixa-texto", FAIXA.texto), acoes);

  const passos = el("ol", "modulos-faixa-passos");
  for (const [i, p] of PASSOS_DA_FAIXA.entries()) {
    const li = el("li");
    const acao = p.acao;
    const item = acao === null ? el("div", "modulos-faixa-passo sem-acao") : el("button", "modulos-faixa-passo");
    if (item instanceof HTMLButtonElement && acao !== null) { item.type = "button"; if (acao === "whatsapp") item.title = "Abre a conversa no WhatsApp"; item.addEventListener("click", () => a.aoPasso(acao)); }
    // O selo vai dentro do rótulo: em coluna estreita ele desce com o texto, em vez de espremer as palavras.
    const rotulo = el("span", "modulos-faixa-rotulo", p.rotulo);
    if (p.selo !== null) rotulo.append(el("span", "pill modulos-em-breve", p.selo));
    item.append(el("span", "modulos-faixa-n", String(i + 1)), rotulo);
    if (acao === "whatsapp") item.append(icone("arrow-up-right", 14));
    li.append(item); passos.append(li);
  }
  faixa.append(corpo, ilustracao(), passos, fechar);
  return faixa;
}

/** A linha "Módulos de [dono/repositório] · commit abc1234 · atualizado há …", com o repositório num selo. */
export function linhaDeOrigem(linha: string, repositorio: string): HTMLElement {
  const p = el("p", "hint modulos-origem");
  for (const x of pedacosDaOrigem(linha, repositorio)) {
    if (x.tipo === "texto") p.append(x.texto);
    else if (x.tipo === "commit") p.append(el("code", "modulos-commit", x.texto));
    else { const s = el("span", "modulos-repo"); s.append(icone("book-marked", 12), el("code", "", x.texto)); p.append(s); }
  }
  return p;
}

/** Os três vistos verdes acima do campo do link. */
export function vistosDeImportar(): HTMLElement {
  const ul = el("ul", "modulos-vistos");
  for (const v of VISTOS_DE_IMPORTAR) { const li = el("li"); li.append(icone("check", 14), el("span", "", v)); ul.append(li); }
  return ul;
}

/** A caixa tracejada de quando a lista está vazia. */
export function estadoVazio(texto: string): HTMLElement {
  const box = el("div", "modulos-vazio");
  const ic = el("span", "modulos-vazio-icone"); ic.append(icone("blocks", 18));
  box.append(ic, el("p", "", texto));
  return box;
}

/** O guia "Como criar um módulo": os passos por extenso, com voltar e o atalho para o campo de importar. */
export function guiaDeCriar(a: { aoVoltar(): void; aoImportar(): void; aoWhatsapp(): void }): HTMLElement {
  const g = el("div", "modulo-ficha modulos-guia");
  const voltar = el("button", "btn btn-ghost btn-small modulo-voltar", "← Módulos"); voltar.type = "button";
  voltar.addEventListener("click", () => a.aoVoltar());
  const cab = cabecalho(GUIA_DE_CRIAR.titulo, GUIA_DE_CRIAR.resumo);
  const ol = el("ol", "modulos-guia-passos");
  for (const [i, p] of GUIA_DE_CRIAR.passos.entries()) {
    const li = el("li", `modulos-guia-passo${p.selo === null ? "" : " em-breve"}`);
    const corpo = el("div", "modulos-guia-corpo");
    const titulo = el("h3"); titulo.append(p.titulo);
    if (p.selo !== null) titulo.append(el("span", "pill modulos-em-breve", p.selo));
    corpo.append(titulo);
    for (const t of p.texto) corpo.append(el("p", "", t));
    if (p.itens.length > 0) {
      const ul = el("ul", "modulos-guia-itens");
      for (const x of p.itens) { const item = el("li"); if (x.nome !== "") item.append(el("code", "", x.nome), ": "); item.append(x.texto); ul.append(item); }
      corpo.append(ul);
    }
    if (p.codigo !== null) corpo.append(el("pre", "log modulos-guia-codigo", p.codigo));
    if (p.nota !== null) corpo.append(el("p", "hint", p.nota));
    // O último passo (publicar e vender) termina na conversa do WhatsApp, como o passo 3 da faixa.
    if (i === GUIA_DE_CRIAR.passos.length - 1) {
      const zap = botaoComIcone("arrow-up-right", ROTULO_WHATSAPP, "btn-ghost", true); zap.addEventListener("click", () => a.aoWhatsapp());
      const linha = el("div", "admin-actions"); linha.append(zap); corpo.append(linha);
    }
    li.append(el("span", "modulos-faixa-n", String(i + 1)), corpo);
    ol.append(li);
  }
  const acoes = el("div", "admin-actions");
  const importar = botaoComIcone("download", "Importar pelo link", "btn-primary");
  importar.addEventListener("click", () => a.aoImportar());
  acoes.append(importar);
  g.append(voltar, cab, ol, acoes);
  return g;
}
