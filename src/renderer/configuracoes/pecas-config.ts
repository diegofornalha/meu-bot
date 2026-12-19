/**
 * As peças das Configurações que o desenho do admin (admin/pecas.ts: cartão, selo, estado com ponto, faixa de aviso)
 * não tem: o cartão de linhas (título em cima, linhas de borda a borda), a tabela de campos, o medidor, a faixa de
 * destaque com botão, o avatar e a linha de aparelho que abre. Sem estado: recebem o que mostrar e devolvem o nó. O
 * desenho mora no style.css (classes `.cfg-*`, só com os tokens), feito primeiro para o Duo fechado.
 */
import type { AparelhoEmPartes } from "../lib/sua-conta-view.js";
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { estadoComPonto } from "../admin/pecas.js";

type Conteudo = string | Node;

/** Cartão com o título e os extras (selo, contagem) no topo, e as linhas embaixo, cada uma separada por uma linha fina. */
export function cartaoDeLinhas(titulo: string, extras: readonly Conteudo[] = []): { raiz: HTMLElement; corpo: HTMLElement } {
  const raiz = el("section", "cfg-cartao");
  const topo = el("div", "cfg-cartao-topo");
  topo.append(el("strong", "", titulo), ...extras);
  const corpo = el("div", "cfg-cartao-corpo");
  raiz.append(topo, corpo);
  return { raiz, corpo };
}

/** Cartão simples, só com o respiro: o conteúdo entra direto. */
export function cartaoSolto(...conteudo: Conteudo[]): HTMLElement {
  const c = el("section", "cfg-cartao cfg-solto");
  c.append(...conteudo);
  return c;
}

/** Tabela de campos: o rótulo apagado à esquerda e o valor (texto, selos, medidor) à direita, uma linha por campo. */
export function camposEmTabela(campos: readonly { rotulo: string; valor: readonly Conteudo[] }[]): HTMLElement {
  const dl = el("dl", "cfg-campos");
  for (const c of campos) {
    const linha = el("div", "cfg-campo");
    const dd = el("dd");
    dd.append(...c.valor);
    linha.append(el("dt", "", c.rotulo), dd);
    dl.append(linha);
  }
  return dl;
}

/**
 * Linha de ajuste com interruptor, para dentro de um cartão: o nome e o interruptor em cima, a explicação embaixo. É a
 * mesma marcação das linhas fixas do index.html (`.cfg-ajuste`). Devolve o interruptor e a explicação para quem liga.
 */
export function linhaDeAjuste(titulo: string, dica: string): { raiz: HTMLElement; input: HTMLInputElement; dica: HTMLElement } {
  const raiz = el("div", "cfg-ajuste");
  const rotulo = el("label", "switch switch-row");
  const input = el("input"); input.type = "checkbox";
  rotulo.append(input, el("span", "track"), el("span", "switch-label", titulo));
  const p = el("p", "hint", dica);
  raiz.append(rotulo, p);
  return { raiz, input, dica: p };
}

/** Barra fina de quanto está em uso (0 a 100). O número vem escrito ao lado; a barra é só o desenho dele. */
export function medidor(pct: number, nivel: "warn" | "bad" | null = null): HTMLElement {
  const barra = el("span", `cfg-medidor${nivel === null ? "" : ` ${nivel}`}`);
  barra.setAttribute("aria-hidden", "true");
  const cheio = el("span"); cheio.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  barra.append(cheio);
  return barra;
}

/** Faixa de destaque: o título na cor do app, a frase e, ao lado (embaixo no Duo fechado), o que fazer. */
export function faixaDeDestaque(titulo: string, texto: string, acoes: readonly HTMLElement[]): HTMLElement {
  const f = el("div", "cfg-destaque");
  const corpo = el("div", "cfg-destaque-texto");
  corpo.append(el("strong", "", titulo), el("p", "", texto));
  f.append(corpo);
  if (acoes.length > 0) { const a = el("div", "cfg-destaque-acoes"); a.append(...acoes); f.append(a); }
  return f;
}

/** O círculo do avatar, vazio: quem chama põe a foto ou a inicial (lib/conta-menu.ts `porFoto`). */
export function avatar(): HTMLElement {
  const a = el("span", "cfg-avatar");
  a.setAttribute("aria-hidden", "true");
  return a;
}

/**
 * Um aparelho numa linha: ícone, nome · sistema, quantos apps, estado com ponto e "visto há". Com apps, a linha abre
 * (a seta gira) e mostra cada app num selo, com a versão apagada; `aoAlternar` avisa quem guarda o que está aberto.
 * Sem apps (registro antigo) não há o que abrir: a mesma linha, sem seta.
 */
export function linhaDeAparelho(p: AparelhoEmPartes, aberto: boolean, aoAlternar?: (aberto: boolean) => void): HTMLElement {
  const abre = p.apps.length > 0;
  const topo = el(abre ? "summary" : "div", "cfg-aparelho-topo");
  const ico = el("span", "cfg-aparelho-ico"); ico.append(icone("laptop", 18));
  const quem = el("div", "cfg-aparelho-quem");
  const nome = el("p", "cfg-aparelho-nome");
  nome.append(el("strong", "", p.nome));
  if (p.sistema !== "") nome.append(el("span", "", ` · ${p.sistema}`));
  quem.append(nome);
  if (p.resumo !== "") quem.append(el("p", "cfg-aparelho-resumo", p.resumo));
  const estado = el("span", "cfg-aparelho-estado");
  estado.append(estadoComPonto(p.estado, p.tom));
  if (p.visto !== "") estado.append(el("span", "cfg-aparelho-visto", ` · ${p.visto}`));
  topo.append(ico, quem, estado);
  if (!abre) { const raiz = el("div", "cfg-aparelho"); raiz.append(topo); return raiz; }
  const seta = el("span", "cfg-aparelho-seta"); seta.append(icone("chevron-down", 16));
  topo.append(seta);
  const raiz = el("details", "cfg-aparelho"); raiz.open = aberto;
  const apps = el("div", "cfg-aparelho-apps");
  for (const a of p.apps) {
    const s = el("span", "cfg-app");
    s.append(el("span", "", a.nome), el("small", "", a.versao));
    apps.append(s);
  }
  raiz.append(topo, apps);
  if (aoAlternar !== undefined) raiz.addEventListener("toggle", () => aoAlternar(raiz.open));
  return raiz;
}
