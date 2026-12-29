/**
 * Gráficos e diagramas dentro da resposta. `renderMarkdown` deixa cada um como bloco de código; aqui os blocos ```grafico e
 * ```mermaid que já chegaram inteiros viram desenho. O gráfico é SVG feito nó a nó. O diagrama sai do mermaid (carregado
 * só no primeiro) e entra como IMAGEM: dentro de um <img> nada roda nem busca endereço, então o texto do modelo não vira
 * código da página. Qualquer erro deixa o bloco de código como estava.
 */
import { MAX_TEXTO, emPlanilha, fatias, formatar, lerGrafico, marcas, type Grafico } from "./grafico-core.js";

const NS = "http://www.w3.org/2000/svg";
const ALTURA = 200;
let ultimaLargura = 320;

function no<K extends keyof HTMLElementTagNameMap>(tag: K, classe?: string, texto?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag); if (classe !== undefined) n.className = classe; if (texto !== undefined) n.textContent = texto; return n;
}
function svg(tag: string, atributos: Record<string, string | number>, texto?: string): SVGElement {
  const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, String(v)); if (texto !== undefined) n.textContent = texto; return n;
}
const cor = (i: number): string => `serie-${i + 1}`;
const regua = document.createElement("canvas").getContext("2d");
/** Largura real na fonte do gráfico (style.css, .gr-palco svg), com 1 px de folga. */
const larguraDoTexto = (t: string): number => { if (regua === null) return t.length * 7.5; regua.font = "12px system-ui, sans-serif"; return Math.ceil(regua.measureText(t).width) + 1; };
const cortar = (t: string, px: number): string => { if (larguraDoTexto(t) <= px) return t; let n = t.length - 1; while (n > 1 && larguraDoTexto(`${t.slice(0, n)}…`) > px) n--; return `${t.slice(0, n).trimEnd()}…`; };

function legenda(itens: { nome: string; valor?: string }[]): HTMLElement {
  const ul = no("ul", "gr-legenda");
  for (const [i, it] of itens.entries()) {
    const li = no("li"), chave = no("span", `gr-chave ${cor(i)}`); chave.setAttribute("aria-hidden", "true");
    li.append(chave, no("span", undefined, it.nome)); if (it.valor !== undefined) li.append(no("b", undefined, it.valor)); ul.append(li);
  }
  return ul;
}

function tabela(g: Grafico): HTMLElement {
  const t = no("table"), cab = no("tr"); cab.append(no("th", undefined, ""), ...g.series.map((s) => no("th", undefined, s.nome)));
  for (const th of cab.children) th.setAttribute("scope", "col");
  const topo = no("thead"), corpo = no("tbody"); topo.append(cab);
  for (const [i, r] of g.rotulos.entries()) { const tr = no("tr"), th = no("th", undefined, r); th.setAttribute("scope", "row"); tr.append(th, ...g.series.map((s) => no("td", undefined, formatar(s.valores[i] ?? null, g.unidade)))); corpo.append(tr); }
  if (g.titulo !== "") t.append(no("caption", undefined, g.titulo)); t.append(topo, corpo); return t;
}

type Dica = (x: number, y: number, titulo: string, linhas: { i: number | null; nome: string; valor: string }[]) => void;

/** Barras deitadas: o nome inteiro cabe ao lado mesmo no celular, e o valor vai na ponta (dispensa eixo e grade). */
function barras(g: Grafico, L: number, dica: Dica): SVGElement {
  const n = g.series.length, alta = n === 1 ? 18 : 12, grupo = n * (alta + 2) - 2, passo = grupo + (n === 1 ? 12 : 16), H = g.rotulos.length * passo;
  const nomeL = Math.min(L * 0.36, Math.max(...g.rotulos.map(larguraDoTexto)) + 8);
  const todos = g.series.flatMap((s) => s.valores).map((v) => v ?? 0), max = Math.max(0, ...todos), min = Math.min(0, ...todos);
  const valL = Math.max(...todos.map((v) => larguraDoTexto(formatar(v, g.unidade, true)))) + 10;
  const x0 = nomeL + (min < 0 ? valL : 0), util = Math.max(20, L - x0 - valL), x = (v: number): number => x0 + ((v - min) / (max - min || 1)) * util;
  const s = svg("svg", { width: L, height: H, viewBox: `0 0 ${L} ${H}` });
  for (const [r, rotulo] of g.rotulos.entries()) {
    const y = r * passo + (passo - grupo) / 2;
    s.append(svg("text", { x: 0, y: y + grupo / 2, "dominant-baseline": "central", class: "gr-nome" }, cortar(rotulo, nomeL - 8)));
    for (const [i, serie] of g.series.entries()) {
      const v = serie.valores[r] ?? null, yb = y + i * (alta + 2); if (v === null) continue;
      const a = x(0), b = x(v), w = Math.abs(b - a), q = Math.min(4, w), d = v < 0 ? -1 : 1;
      s.append(svg("path", { class: cor(i), d: `M${a} ${yb}H${b - d * q}q${d * q} 0 ${d * q} ${q}V${yb + alta - q}q0 ${q} ${-d * q} ${q}H${a}Z` }));
      s.append(svg("text", { x: b + d * 6, y: yb + alta / 2, "dominant-baseline": "central", "text-anchor": v < 0 ? "end" : "start", class: "gr-valor" }, formatar(v, g.unidade, true)));
    }
    const alvo = svg("rect", { x: 0, y: r * passo, width: L, height: passo, class: "gr-alvo" });
    alvo.addEventListener("pointerenter", () => dica(x(Math.max(0, ...g.series.map((c) => c.valores[r] ?? 0))), y, rotulo, g.series.map((c, i) => ({ i: n > 1 ? i : null, nome: c.nome, valor: formatar(c.valores[r] ?? null, g.unidade) }))));
    s.append(alvo);
  }
  s.append(svg("line", { x1: x(0), x2: x(0), y1: 0, y2: H, class: "gr-eixo" }));
  return s;
}

function linhas(g: Grafico, L: number, dica: Dica): SVGElement {
  const ms = marcas(g.series.flatMap((s) => s.valores), false), baixo = ms[0] ?? 0, alto = ms[ms.length - 1] ?? 1, n = g.rotulos.length;
  const esq = Math.max(...ms.map((m) => larguraDoTexto(formatar(m, g.unidade, true)))) + 8, dir = 12, topo = 10, base = ALTURA - 24;
  const x = (i: number): number => (n === 1 ? (esq + L - dir) / 2 : esq + (i / (n - 1)) * (L - dir - esq)), y = (v: number): number => base - ((v - baixo) / (alto - baixo)) * (base - topo);
  const s = svg("svg", { width: L, height: ALTURA, viewBox: `0 0 ${L} ${ALTURA}` });
  for (const m of ms) s.append(svg("line", { x1: esq, x2: L - dir, y1: y(m), y2: y(m), class: m === (baixo <= 0 && alto >= 0 ? 0 : baixo) ? "gr-eixo" : "gr-grade" }), svg("text", { x: esq - 8, y: y(m), "text-anchor": "end", "dominant-baseline": "central", class: "gr-nome" }, formatar(m, g.unidade, true)));
  // Rótulos de baixo: só os que cabem, sempre com o primeiro; o último entra quando não encosta no anterior.
  const vaga = Math.min(90, Math.max(...g.rotulos.map(larguraDoTexto)) + 12), cada = Math.max(1, Math.ceil((vaga * (n - 1)) / Math.max(1, L - dir - esq)));
  for (let i = 0; i < n; i += cada) {
    const t = cortar(g.rotulos[i] ?? "", vaga - 6), meia = larguraDoTexto(t) / 2;
    s.append(svg("text", { x: Math.min(L - meia, Math.max(meia, x(i))), y: ALTURA - 6, "text-anchor": "middle", class: "gr-nome" }, t));
  }
  const guia = svg("line", { y1: topo, y2: base, class: "gr-guia" }); s.append(guia);
  for (const [i, serie] of g.series.entries()) {
    let d = "", solto = true;
    for (const [k, v] of serie.valores.entries()) { if (v === null) { solto = true; continue; } d += `${solto ? "M" : "L"}${x(k)} ${y(v)}`; solto = false; }
    s.append(svg("path", { d, class: `gr-linha ${cor(i)}` }));
    // Um ponto sozinho entre vazios não aparece na linha; o último marca onde a série está agora.
    const ultimo = serie.valores.reduce<number>((a, v, k) => (v === null ? a : k), 0);
    for (const [k, v] of serie.valores.entries()) if (v !== null && (k === ultimo || n <= 12 || ((serie.valores[k - 1] ?? null) === null && (serie.valores[k + 1] ?? null) === null))) s.append(svg("circle", { cx: x(k), cy: y(v), r: 4, class: `gr-ponto ${cor(i)}` }));
  }
  const alvo = svg("rect", { x: 0, y: 0, width: L, height: ALTURA, class: "gr-alvo" });
  alvo.addEventListener("pointermove", (ev) => {
    const caixa = s.getBoundingClientRect(), px = (ev as PointerEvent).clientX - caixa.left, k = n === 1 ? 0 : Math.min(n - 1, Math.max(0, Math.round(((px - esq) / (L - dir - esq)) * (n - 1))));
    guia.setAttribute("x1", String(x(k))); guia.setAttribute("x2", String(x(k))); guia.classList.add("on");
    dica(x(k), topo, g.rotulos[k] ?? "", g.series.map((c, i) => ({ i: g.series.length > 1 ? i : null, nome: c.nome, valor: formatar(c.valores[k] ?? null, g.unidade) })));
  });
  s.addEventListener("pointerleave", () => guia.classList.remove("on"));
  s.append(alvo); return s;
}

function pizza(g: Grafico, dica: Dica): SVGElement {
  const R = 80, s = svg("svg", { width: 2 * R, height: 2 * R, viewBox: `0 0 ${2 * R} ${2 * R}` }), fs = fatias(g); let ang = -Math.PI / 2;
  for (const [i, f] of fs.entries()) {
    const fim = ang + f.parte * 2 * Math.PI, p = (a: number, r: number): string => `${R + r * Math.cos(a)} ${R + r * Math.sin(a)}`, meio = (ang + fim) / 2;
    const fatia = fs.length === 1 ? svg("circle", { cx: R, cy: R, r: R - 1, class: cor(i) }) : svg("path", { class: `gr-fatia ${cor(i)}`, d: `M${R} ${R}L${p(ang, R - 1)}A${R - 1} ${R - 1} 0 ${f.parte > 0.5 ? 1 : 0} 1 ${p(fim, R - 1)}Z` });
    fatia.addEventListener("pointerenter", () => dica(R + (R / 2) * Math.cos(meio), R + (R / 2) * Math.sin(meio), f.rotulo, [{ i: null, nome: porcento(f.parte), valor: formatar(f.valor, g.unidade) }]));
    s.append(fatia); ang = fim;
  }
  return s;
}
const porcento = (p: number): string => new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: p < 0.1 ? 1 : 0 }).format(p);

/** O quadro do gráfico: título, legenda e desenho, refeito quando a largura muda (o texto não encolhe com a tela). */
function quadroDoGrafico(g: Grafico): HTMLElement {
  const q = no("div", "gr"), palco = no("div", "gr-palco"), balao = no("div", "gr-dica"); balao.hidden = true;
  if (g.titulo !== "") q.append(no("p", "gr-titulo", g.titulo));
  if (g.tipo !== "pizza" && g.series.length > 1) q.append(legenda(g.series));
  const dica: Dica = (x, y, titulo, ls) => {
    balao.replaceChildren(no("b", undefined, titulo));
    for (const l of ls) { const d = no("div"); if (l.i !== null) d.append(no("span", `gr-chave ${cor(l.i)}`)); d.append(no("span", undefined, l.nome), no("b", undefined, l.valor)); balao.append(d); }
    balao.hidden = false; const sobra = palco.clientWidth - balao.offsetWidth;
    balao.style.left = `${Math.max(0, Math.min(sobra, x + 12 > sobra ? x - balao.offsetWidth - 12 : x + 12))}px`; balao.style.top = `${Math.max(0, y)}px`;
  };
  palco.addEventListener("pointerleave", () => { balao.hidden = true; });
  let feita = 0;
  const desenhar = (L: number): void => {
    if (L < 40 || L === feita) return; feita = L; balao.hidden = true;
    const s = g.tipo === "barras" ? barras(g, L, dica) : g.tipo === "linhas" ? linhas(g, L, dica) : pizza(g, dica); s.setAttribute("aria-hidden", "true");
    palco.replaceChildren(s, balao);
  };
  desenhar(ultimaLargura);
  if (g.tipo !== "pizza") new ResizeObserver(([e]) => { const L = Math.floor(e?.contentRect.width ?? 0); if (L >= 40) { if (q.closest("dialog") === null) ultimaLargura = L; desenhar(L); } }).observe(palco);
  if (g.tipo === "pizza") { const linha = no("div", "gr-pizza"); linha.append(palco, legenda(fatias(g).map((f) => ({ nome: f.rotulo, valor: `${formatar(f.valor, g.unidade)} · ${porcento(f.parte)}` })))); q.append(linha); } else q.append(palco);
  return q;
}

// ---- Diagrama ----
interface Mermaid { initialize(c: Record<string, unknown>): void; render(id: string, texto: string): Promise<{ svg: string }> }
interface Diagrama { src: string; largura: number }
const MAX_SVG = 2_000_000;
const prontos = new Map<string, Diagrama | null>();
const fazendo = new Map<string, Promise<Diagrama | null>>();
const noEscuro = matchMedia("(prefers-color-scheme: dark)");
let carga: Promise<Mermaid> | null = null, vez = 0, fila: Promise<unknown> = Promise.resolve();

function carregar(): Promise<Mermaid> {
  carga ??= new Promise<Mermaid>((ok, falha) => {
    const s = document.createElement("script"); s.src = new URL("../vendor/mermaid.min.js", import.meta.url).href;
    s.onload = () => { const m = (globalThis as { mermaid?: Mermaid }).mermaid; if (m === undefined) falha(new Error("mermaid não carregou")); else ok(m); };
    s.onerror = () => falha(new Error("mermaid não carregou")); document.head.append(s);
  });
  return carga;
}

const chaveDe = (fonte: string): string => `${noEscuro.matches ? "e" : "c"}:${fonte}`;

/** O SVG como endereço data:, com o tamanho em px (como imagem, "100%" não teria de onde tirar a medida). */
function comoImagem(texto: string): Diagrama | null {
  if (texto.length > MAX_SVG) return null;
  const raiz = new DOMParser().parseFromString(texto, "image/svg+xml").documentElement;
  if (raiz.nodeName.toLowerCase() !== "svg") return null;
  const [, , w, h] = (raiz.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  if (w === undefined || h === undefined || !(w > 0) || !(h > 0)) return null;
  raiz.setAttribute("width", String(Math.ceil(w))); raiz.setAttribute("height", String(Math.ceil(h))); raiz.style.removeProperty("max-width");
  return { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(raiz))}`, largura: Math.ceil(w) };
}

function diagrama(fonte: string): Promise<Diagrama | null> {
  const chave = chaveDe(fonte), ja = fazendo.get(chave); if (ja !== undefined) return ja;
  const escuro = noEscuro.matches;
  // Um de cada vez: o tema é configuração global do mermaid.
  const p = fila.then(async () => {
    const m = await carregar();
    m.initialize({ startOnLoad: false, securityLevel: "strict", htmlLabels: false, flowchart: { htmlLabels: false }, theme: escuro ? "dark" : "default", fontFamily: "system-ui, sans-serif", maxTextSize: MAX_TEXTO, maxEdges: 300, suppressErrorRendering: true });
    return comoImagem((await m.render(`diagrama-${++vez}`, fonte)).svg);
  }).catch(() => null).then((d) => { if (prontos.size > 60) prontos.clear(); prontos.set(chave, d); fazendo.delete(chave); return d; });
  fila = p; fazendo.set(chave, p); return p;
}

function quadroDoDiagrama(d: Diagrama): HTMLElement {
  const q = no("div", "diagrama"), i = no("img"); i.src = d.src; i.width = d.largura; i.style.minWidth = `${Math.round(d.largura * 0.7)}px`; i.alt = "Diagrama. O botão Ver código mostra o texto dele."; i.draggable = false; q.append(i); return q;
}

// ---- O bloco na resposta ----
function botao(texto: string, classe: string): HTMLButtonElement { const b = no("button", `btn-copy ${classe}`, texto); b.type = "button"; return b; }

function ampliar(titulo: string, quadro: HTMLElement): void {
  const d = no("dialog", "desenho-grande"), topo = no("div", "code-head"), fechar = botao("Fechar", ""); d.setAttribute("aria-label", titulo);
  topo.append(no("span", undefined, titulo), fechar); d.append(topo, quadro); document.body.append(d);
  fechar.addEventListener("click", () => d.close()); d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); d.addEventListener("close", () => d.remove()); d.showModal();
}

/** Troca o miolo do bloco pelo desenho; o texto (ou a tabela) fica a um clique. `copia` é o que o botão Copiar leva. */
function montar(bloco: HTMLElement, titulo: string, fazer: () => HTMLElement, outro: { nome: string; no: HTMLElement } | null, copia?: string): void {
  const pre = bloco.querySelector("pre"), cab = bloco.querySelector(".code-head"), nome = cab?.querySelector("span"); if (pre === null || cab === null || !nome) return;
  bloco.classList.add("desenho"); nome.textContent = titulo; pre.hidden = true;
  if (copia !== undefined) pre.textContent = copia;
  const quadro = fazer(), lado = outro?.no ?? pre, rotulo = outro?.nome ?? "código"; lado.hidden = true; quadro.classList.add("desenho-quadro");
  const ver = botao(`Ver ${rotulo}`, "btn-ver"), abrir = botao("Ampliar", "btn-ampliar"); ver.setAttribute("aria-pressed", "false");
  ver.addEventListener("click", () => { lado.hidden = !lado.hidden; quadro.hidden = !lado.hidden; ver.setAttribute("aria-pressed", String(!lado.hidden)); ver.textContent = lado.hidden ? `Ver ${rotulo}` : "Ver desenho"; });
  abrir.addEventListener("click", () => ampliar(titulo, fazer()));
  cab.querySelector(".btn-copy")?.before(ver, abrir);
  pre.before(quadro); if (outro !== null) { outro.no.classList.add("gr-tabela"); pre.before(outro.no); }
}

/** Desenha os blocos prontos dentro de `raiz`. Pode ser chamado a cada pedaço da resposta: o que já foi feito sai na hora. */
export function desenharBlocos(raiz: ParentNode): void {
  for (const bloco of raiz.querySelectorAll<HTMLElement>('.code-block[data-inteiro][data-lang="grafico"]')) {
    const g = lerGrafico(bloco.querySelector("pre")?.textContent ?? ""); if (g === null) continue;
    const t = no("div"); t.append(tabela(g)); montar(bloco, "gráfico", () => quadroDoGrafico(g), { nome: "tabela", no: t }, emPlanilha(g));
  }
  for (const bloco of raiz.querySelectorAll<HTMLElement>('.code-block[data-inteiro][data-lang="mermaid"]')) {
    const fonte = bloco.querySelector("pre")?.textContent ?? ""; if (fonte.trim() === "" || fonte.length > MAX_TEXTO) continue;
    const por = (d: Diagrama | null): void => { if (d !== null && !bloco.classList.contains("desenho")) montar(bloco, "diagrama", () => quadroDoDiagrama(prontos.get(chaveDe(fonte)) ?? d), null); };
    const pronto = prontos.get(chaveDe(fonte)); if (pronto !== undefined) por(pronto); else void diagrama(fonte).then(por);
  }
}

// Tema trocado: o gráfico segue as cores da página sozinho; o diagrama é imagem, então é refeito.
noEscuro.addEventListener("change", () => {
  for (const bloco of document.querySelectorAll<HTMLElement>('.code-block.desenho[data-lang="mermaid"]')) {
    const img = bloco.querySelector<HTMLImageElement>(".diagrama img"); if (img !== null) void diagrama(bloco.querySelector("pre")?.textContent ?? "").then((d) => { if (d !== null) { img.src = d.src; img.width = d.largura; } });
  }
});
