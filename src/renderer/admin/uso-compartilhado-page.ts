/**
 * Variante: admin. A visão "Uso do compartilhado" da janela Contas do meu-bot-admin-gestao: quem mais pesa nas contas do
 * Claude que os clientes do Compartilhado dividem. Só pinta: o estado (período, o que está aberto) é de quem chama
 * (admin/contas-page.ts) e as regras ficam em lib/uso-compartilhado-view.ts, o porte de
 * conta-api/public/console/uso-core.js. O console web mostra o mesmo em /account/usage.
 */
import type { UsoCompartilhadoLido } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { agoText } from "../lib/admin-view.js";
import { LEGENDA_DO_USO, PERIODOS_DO_USO, colunasDaCurva, contasDoUso, estadoDoUso, linhasDoUso, type LinhaDoUso } from "../lib/uso-compartilhado-view.js";

export interface UsoPintura {
  box: HTMLElement;
  /** null = lendo. */
  lido: UsoCompartilhadoLido | null;
  dias: number;
  /** As linhas com o detalhe aberto, pela chave (o usuário da máquina). */
  abertos: ReadonlySet<string>;
  aoTrocarPeriodo: (dias: number) => void;
  aoAbrir: (chave: string) => void;
  /** Abre a ficha da conta no console. */
  aoAbrirConsole: (contaId: string) => void;
}

const SVG = "http://www.w3.org/2000/svg";
const LARGURA = 60, ALTURA = 16;
/** A curva por dia, em colunas. A cor e o tamanho vêm do CSS; a geometria vai em atributos (a CSP não deixa `style` no HTML). */
function curva(pesos: readonly number[]): SVGSVGElement | null {
  const colunas = colunasDaCurva(pesos, LARGURA, ALTURA);
  if (colunas.length === 0 || pesos.length < 2) return null;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "uso-curva"); svg.setAttribute("viewBox", `0 0 ${LARGURA} ${ALTURA}`); svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Peso por dia, do mais antigo ao mais novo, em ${pesos.length} dias`);
  for (const c of colunas) {
    const r = document.createElementNS(SVG, "rect");
    r.setAttribute("x", String(c.x)); r.setAttribute("y", String(c.y)); r.setAttribute("width", String(c.w)); r.setAttribute("height", String(c.h));
    svg.append(r);
  }
  return svg;
}
function barra(fracao: number): HTMLElement {
  const b = el("div", "uso-barra"), dentro = el("span");
  dentro.style.width = `${Math.round(fracao * 100)}%`;
  b.append(dentro);
  return b;
}
function detalhe(l: LinhaDoUso): HTMLTableRowElement {
  const tr = el("tr", "uso-detalhe-linha"), td = el("td"); td.colSpan = 6;
  const t = el("table", "auditoria-tabela uso-detalhe");
  const cab = el("tr"); for (const h of ["Dia", "Conta do Claude", "Modelo", "Conversas", "Tokens", "Parte dela"]) cab.append(el("th", "", h)); t.append(cab);
  for (const d of l.detalhe) { const r = el("tr"); for (const v of [d.dia, d.conta, d.modelo, d.pedidos.toLocaleString("pt-BR"), d.tokens, d.parte]) r.append(el("td", "", v)); t.append(r); }
  td.append(l.detalhe.length === 0 ? el("p", "hint", "Sem conversa no período.") : t);
  tr.append(td);
  return tr;
}

export function pintarUsoCompartilhado(p: UsoPintura): void {
  const periodos = el("div", "uso-periodos"); periodos.setAttribute("role", "group"); periodos.setAttribute("aria-label", "Período");
  for (const [d, rotulo] of PERIODOS_DO_USO) {
    const b = el("button", `btn btn-ghost btn-small${d === p.dias ? " on" : ""}`, rotulo); b.type = "button"; b.setAttribute("aria-pressed", String(d === p.dias));
    b.addEventListener("click", () => { if (d !== p.dias) p.aoTrocarPeriodo(d); });
    periodos.append(b);
  }
  p.box.append(periodos);
  if (p.lido === null) { p.box.append(el("p", "hint", "Lendo o uso…")); return; }
  if (p.lido.estado !== "ok") { p.box.append(el("p", "hint bad-hint", `Não deu para ler o uso do compartilhado: ${p.lido.motivo}.`)); return; }
  const uso = p.lido.uso;
  p.box.append(el("p", "hint", estadoDoUso(uso, (iso) => agoText(iso))));

  const contas = contasDoUso(uso);
  if (contas.length > 0) {
    const caixa = el("div", "uso-contas");
    for (const c of contas) {
      const item = el("div", "uso-conta");
      item.append(el("strong", "", c.titulo), el("span", "hint", `semana ${c.semana} · sessão ${c.sessao}`));
      if (c.estado !== "") item.append(el("span", `contas-selo ${c.tom}`, c.estado));
      if (c.email !== null) { const e = el("span", "hint uso-conta-email", c.email); e.title = c.email; item.append(e); }
      if (c.vistoEm !== null) item.title = `Como a máquina viu ${agoText(c.vistoEm)}`;
      caixa.append(item);
    }
    p.box.append(el("p", "hint uso-titulo", "As contas do Claude que todos dividem"), caixa);
  }

  const linhas = linhasDoUso(uso);
  if (linhas.length === 0) { p.box.append(el("p", "hint", "Nenhum cliente do Compartilhado com acesso nesta máquina.")); return; }
  const t = el("table", "auditoria-tabela uso-tabela");
  const cab = el("tr"); for (const h of ["Quem", "Fatia do limite", "Tokens", "Conversas", "No limite", "Última vez"]) cab.append(el("th", "", h)); t.append(cab);
  for (const l of linhas) {
    const tr = el("tr", l.outros ? "uso-outros" : "");
    const quem = el("td"); quem.append(el("strong", "", l.titulo)); if (l.sub !== "") quem.append(el("br"), el("span", "hint", l.sub));
    if (!l.outros) {
      const acoes = el("div", "contas-diag");
      const aberto = p.abertos.has(l.chave);
      const b = el("button", "btn btn-ghost btn-small", aberto ? "Fechar" : "Detalhe"); b.type = "button"; b.setAttribute("aria-expanded", String(aberto));
      b.title = "Por dia, por conta do Claude e por modelo";
      b.addEventListener("click", () => p.aoAbrir(l.chave));
      acoes.append(b);
      if (l.contaId !== null) {
        const id = l.contaId, c = el("button", "btn btn-ghost btn-small", "Console ↗"); c.type = "button"; c.title = "Abre o console na ficha desta conta";
        c.addEventListener("click", () => p.aoAbrirConsole(id));
        acoes.append(c);
      }
      quem.append(acoes);
    }
    const fatia = el("td", "uso-fatia"); fatia.append(el("span", "", l.fatia), barra(l.fracao));
    const svg = curva(l.curva); if (svg !== null) fatia.append(svg);
    const limites = el("td", "", l.limites === 0 ? "—" : `${l.limites}×`);
    limites.title = "Quantas vezes um pedido dela encontrou todas as contas no limite";
    tr.append(quem, fatia, el("td", "", l.tokens), el("td", "", l.pedidos.toLocaleString("pt-BR")), limites, el("td", "", l.ultimaEm === null ? "—" : agoText(l.ultimaEm)));
    t.append(tr);
    if (!l.outros && p.abertos.has(l.chave)) t.append(detalhe(l));
  }
  p.box.append(t, el("p", "hint uso-legenda", LEGENDA_DO_USO));
}
