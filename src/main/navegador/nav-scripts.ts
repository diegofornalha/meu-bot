/**
 * Os trechos de JavaScript e de teclado que leem e mexem numa página: saíram do nav-api.ts (25 nov) para o Navegador
 * (webviews, nav-api.ts) e a interface do próprio app (janela principal, term-api.ts, rotas /ui/…) usarem a mesma cópia.
 * Tudo aqui roda no processo principal, por `webContents.executeJavaScript` / `sendInputEvent`.
 */
import type { WebContents } from "electron";
import { literalJs } from "./nav-donos-core";

/**
 * Texto e elementos interativos da página, numerados; o número é o que o agente usa em clicar/digitar. A leitura não
 * depende de "Executar comandos e código", então o valor de um campo de senha (chave de módulo, senha de backup) sai
 * como "•••": quem só lê fica sabendo que o campo está preenchido, não o que há nele.
 */
export const readScript = (ignorar = ""): string => `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && (!e.checkVisibility || e.checkVisibility()); };
  const items = []; const marcas = []; window.__meuBotEls = [];
  const sel = "a[href], button, input, textarea, select, [role=button], [role=link], [role=tab], [role=menuitem], [role=textbox], [contenteditable=true], summary";
  for (const e of document.querySelectorAll(sel)) {
    if (!vis(e) || items.length >= 400) continue;${ignorar === "" ? "" : `\n    if (e.closest(${literalJs(ignorar)})) continue;`}
    const tag = e.tagName.toLowerCase();
    const type = e.getAttribute("type") || "";
    const label = (e.getAttribute("aria-label") || e.getAttribute("placeholder") || e.getAttribute("title") || e.getAttribute("alt") || (e.labels && e.labels[0] && e.labels[0].innerText) || e.innerText || e.value || "").replace(/\\s+/g, " ").trim().slice(0, 80);
    const kind = tag === "a" ? "link" : tag === "input" ? (type === "checkbox" || type === "radio" ? type : type === "submit" || type === "button" ? "botão" : "campo") : tag === "textarea" || e.getAttribute("contenteditable") === "true" || e.getAttribute("role") === "textbox" ? "campo" : tag === "select" ? "seleção" : "botão";
    const n = window.__meuBotEls.push(e);
    const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    // Marca só o que se vê de fato: item de submenu recolhido (cortado pelo overflow) ou coberto por outro elemento fica sem seta.
    const topo = cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight ? document.elementFromPoint(cx, cy) : null;
    const visto = topo !== null && (e === topo || e.contains(topo) || (e.labels && [...e.labels].some((l) => l === topo || l.contains(topo))));
    if (marcas.length < 60 && visto) marcas.push({ n, x: cx, y: cy, rotulo: label.slice(0, 40) });
    items.push(n + ". [" + kind + "] " + label + (tag === "a" && e.href ? "  → " + e.href.slice(0, 100) : "") + (kind === "campo" && e.value ? "  (valor: " + (type.toLowerCase() === "password" ? "•••" : String(e.value).slice(0, 40)) + ")" : ""));
  }
  const text = (document.body ? document.body.innerText : "").replace(/\\n{3,}/g, "\\n\\n").trim();
  return { title: document.title, url: location.href, text: text.slice(0, 12000), truncated: text.length > 12000, elements: items, marcas: { vw: innerWidth, vh: innerHeight, itens: marcas } };
})()`;
/** A leitura do Navegador: a página inteira. */
export const READ_SCRIPT = readScript();
/**
 * `/print` com `marcas`: desenha por um instante, na própria página, o número de cada elemento da última leitura que
 * está à vista (o mesmo número do clicar/digitar), para ele sair na imagem. Shadow DOM fechado e sem eventos: a página
 * não o estiliza nem o recebe em clique. Devolve quantos desenhou; DESMARCAR tira.
 */
export const MARCAR_SCRIPT = `(() => {
  const velho = document.getElementById("__meu-bot-marcas"); if (velho) velho.remove();
  const host = document.createElement("div"); host.id = "__meu-bot-marcas"; host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
  const sombra = host.attachShadow({ mode: "closed" }); let k = 0;
  (window.__meuBotEls || []).forEach((e, i) => {
    if (!e.isConnected) return;
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return;
    const m = document.createElement("span"); m.textContent = String(i + 1);
    m.style.cssText = "position:absolute;left:" + Math.max(0, r.left) + "px;top:" + Math.max(0, r.top) + "px;font:700 11px/1.2 -apple-system,system-ui,sans-serif;padding:1px 4px;border-radius:4px;color:#fff;outline:1px solid #fff;background:hsl(" + Math.round(((i + 1) * 137.508) % 360) + " 85% 38%)";
    sombra.append(m); k++;
  });
  // Um <dialog> modal fica na camada de cima do navegador, acima de qualquer z-index: com um aberto, as marcas vão dentro dele.
  (document.querySelector("dialog[open]") || document.documentElement).append(host);
  return k;
})()`;
export const DESMARCAR_SCRIPT = `(() => { const m = document.getElementById("__meu-bot-marcas"); if (m) m.remove(); })()`;
export const pick = (n: number): string => `(() => { const e = (window.__meuBotEls || [])[${n - 1}]; if (!e) throw new Error("elemento ${n} não existe: use 'ler' de novo"); return e; })()`;

/**
 * O botão/link pelo texto (igual primeiro, depois "contém"), só entre os que estão na tela: um homônimo escondido
 * (o "Buscar" da barra recolhida, o de outra página) recebia o clique sem nada acontecer à vista, e quem grava a tela
 * ganhava o ponto (0, 0). Sem nenhum visível, o erro diz se o texto existe escondido e quais botões estão na tela.
 * Clicáveis por texto: botões, links e os itens de lista que agem no clique (a paleta, o menu de modo: `role=option`).
 */
function porTexto(texto: string): string {
  const t = literalJs(texto);
  return `(() => { const q = ${t}.toLowerCase().trim(); const all = [...document.querySelectorAll("a, button, [role=button], [role=link], [role=tab], [role=menuitem], [role=option], input[type=submit], input[type=button], summary, label")]; const rot = (x) => (x.innerText || x.value || x.getAttribute("aria-label") || "").replace(/\\s+/g, " ").toLowerCase().trim(); const vis = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!x.checkVisibility || x.checkVisibility()); }; const pega = (l) => l.find((x) => rot(x) === q) || l.find((x) => rot(x).includes(q)); const visiveis = all.filter(vis); const e = pega(visiveis); if (e) return e; const na = [...new Set(visiveis.map((x) => (x.innerText || x.value || x.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim()).filter(Boolean))].slice(0, 20).map((s) => JSON.stringify(s.slice(0, 40))); throw new Error((pega(all) ? "o botão/link " + JSON.stringify(${t}) + " existe, mas está escondido agora" : "nenhum botão/link com o texto " + JSON.stringify(${t})) + (na.length ? "; na tela: " + na.join(", ") : "; nenhum botão na tela")); })()`;
}
/** O elemento pedido: pelo número da última leitura, por seletor CSS ou pelo texto do botão/link. */
export function alvoDeClique(b: { n?: unknown; seletor?: unknown; texto?: unknown }): string {
  const target = typeof b.n === "number" ? pick(b.n)
    : typeof b.seletor === "string" ? `(() => { const e = document.querySelector(${literalJs(b.seletor)}); if (!e) throw new Error("nada com o seletor"); return e; })()`
      : typeof b.texto === "string" ? porTexto(b.texto)
        : null;
  if (target === null) throw new Error("diga n (número do 'ler'), texto ou seletor");
  return target;
}
/** Clique direito: o evento `contextmenu` no centro do elemento, que é o que abre os menus da aba e do WhatsApp. */
export const cliqueDireitoScript = (target: string): string => `(() => { const e = ${target}; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); const ponto = { x: r.left + r.width / 2, y: r.top + r.height / 2, vw: innerWidth, vh: innerHeight }; e.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: ponto.x, clientY: ponto.y })); return ponto; })()`;
/** Rola até o elemento, mede o ponto (para a faixa de depuração), foca e clica. */
export const clicarScript = (target: string): string => `(() => { const e = ${target}; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); const ponto = { x: r.left + r.width / 2, y: r.top + r.height / 2, vw: innerWidth, vh: innerHeight }; e.focus && e.focus(); e.click(); return ponto; })()`;
/** O campo onde digitar: pelo número, por seletor, ou o que já está com o foco. */
export const alvoDeDigitacao = (b: { n?: unknown; seletor?: unknown }): string => (typeof b.n === "number" ? pick(b.n) : typeof b.seletor === "string" ? `(() => { const e = document.querySelector(${literalJs(b.seletor)}); if (!e) throw new Error("nada com o seletor"); return e; })()` : "document.activeElement");
/** Foca o campo e seleciona o que há nele, para o texto novo entrar por cima. */
export const focarScript = (target: string): string => `(() => { const e = ${target}; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); const ponto = { x: r.left + r.width / 2, y: r.top + r.height / 2, vw: innerWidth, vh: innerHeight }; e.focus(); if ("value" in e && typeof e.value === "string") { e.select && e.select(); } else if (e.isContentEditable) { const r = document.createRange(); r.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } return ponto; })()`;
/**
 * Digitar num campo da interface do app: o valor entra direto e o campo avisa com `input` e `change`, como se a pessoa
 * tivesse digitado. Na janela do app o `insertText` só funciona com a janela em foco (com o Terminal na frente, não
 * entrava nada); a interface é DOM puro, então isto basta. Devolve false se o alvo não é um campo de valor (área
 * editável): aí quem chamou usa o `insertText`.
 */
export const digitarValorScript = (target: string, texto: string): string => `(() => { const e = ${target}; e.scrollIntoView({ block: "center" }); e.focus(); if (!("value" in e) || typeof e.value !== "string") return false; e.value = ${literalJs(texto)}; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`;
/**
 * O `executeJavaScript` troca qualquer erro lançado na página por "Script failed to execute…", e a mensagem certa
 * ("comando desconhecido", "nada com o seletor") se perdia. Este invólucro a traz de volta como valor; `valorOuErro`
 * a relança no processo principal.
 */
export const comErro = (script: string): string => `(() => { try { return { v: ${script} }; } catch (e) { return { erro: String((e && e.message) || e) }; } })()`;
export function valorOuErro(r: unknown): unknown {
  const o = (r !== null && typeof r === "object" ? r : {}) as { v?: unknown; erro?: unknown };
  if (typeof o.erro === "string") throw new Error(o.erro);
  return o.v;
}

const TECLAS: Record<string, string> = { enter: "Return", tab: "Tab", esc: "Escape", escape: "Escape", backspace: "Backspace", space: "Space", up: "Up", down: "Down", left: "Left", right: "Right", pagedown: "PageDown", pageup: "PageUp" };
/** O nome da tecla pedido → o keyCode do Electron; recusa o que não conhece. */
export function codigoDaTecla(tecla: unknown): string {
  const k = typeof tecla === "string" ? tecla : "";
  const code = TECLAS[k.toLowerCase()] ?? (k.length === 1 ? k : null);
  if (code === null) throw new Error("tecla: enter, tab, esc, backspace, space, up, down, left, right, pageup, pagedown ou um caractere");
  return code;
}
/** Aperta e solta a tecla (com o `char` no meio para caractere e Enter, que é o que os campos esperam). */
export function apertar(wc: WebContents, code: string): void {
  wc.sendInputEvent({ type: "keyDown", keyCode: code }); if (code.length === 1 || code === "Return") wc.sendInputEvent({ type: "char", keyCode: code }); wc.sendInputEvent({ type: "keyUp", keyCode: code });
}

/**
 * A ajuda da pessoa (nav-pessoa.ts): descrever o elemento em que ela clicou ou em que está digitando, com o mesmo tipo
 * e o mesmo nome que a leitura dá (`readScript`), o número dele na última leitura do agente e um seletor que ache só
 * ele. Nunca o conteúdo: de um campo sai o rótulo (aria-label, placeholder, título, label), não o `value` nem o texto
 * digitado; campo de senha volta só como `senha: true`. Só leitura: nada na página é tocado nem fica ouvindo.
 */
const DESCREVER = `
  const interativo = "a[href], button, input, textarea, select, [role=button], [role=link], [role=tab], [role=menuitem], [role=textbox], [contenteditable=true], summary, label";
  const limpo = (s) => String(s || "").replace(/\\s+/g, " ").trim().slice(0, 60);
  const acima = (e) => e.parentElement || (e.getRootNode && e.getRootNode().host) || null;
  const descrever = (alvo) => {
    if (!alvo || alvo === document.body || alvo === document.documentElement) return null;
    let e = alvo; while (e && !(e.matches && e.matches(interativo))) e = acima(e);
    const achou = !!e; if (!e) e = alvo;
    if (e.tagName === "LABEL" && e.control) e = e.control;
    const tag = e.tagName.toLowerCase(); const type = (e.getAttribute("type") || "").toLowerCase();
    if (tag === "input" && type === "password") return { senha: true };
    const kind = !achou ? "elemento" : tag === "a" ? "link" : tag === "input" ? (type === "checkbox" || type === "radio" ? type : type === "submit" || type === "button" || type === "reset" ? "botão" : "campo") : tag === "textarea" || e.getAttribute("contenteditable") === "true" || e.getAttribute("role") === "textbox" ? "campo" : tag === "select" ? "seleção" : "botão";
    const rotulo = e.getAttribute("aria-label") || e.getAttribute("placeholder") || e.getAttribute("title") || e.getAttribute("alt") || (e.labels && e.labels[0] && e.labels[0].innerText) || "";
    const nome = limpo(rotulo || (kind === "campo" || kind === "seleção" ? e.getAttribute("name") : tag === "input" ? e.value : e.innerText));
    const n = (window.__meuBotEls || []).indexOf(e) + 1 || null;
    const raiz = e.getRootNode ? e.getRootNode() : document;
    const esc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\\w-]/g, "\\\\$&"));
    const unico = (s) => { try { const l = document.querySelectorAll(s); return l.length === 1 && l[0] === e; } catch (_) { return false; } };
    let seletor = null;
    if (raiz === document) {
      const tenta = [];
      if (e.id) tenta.push("#" + esc(e.id));
      for (const a of ["data-testid", "data-test-id", "test-id", "aria-label", "name"]) { const v = e.getAttribute(a); if (v && v.length <= 80) tenta.push(tag + "[" + a + "=" + JSON.stringify(v) + "]"); }
      seletor = tenta.find(unico) || null;
      if (!seletor) {
        const partes = []; let p = e;
        for (let i = 0; p && p !== document.body && i < 5; i++) {
          if (p.id) { partes.unshift("#" + esc(p.id)); break; }
          const irmaos = p.parentElement ? [...p.parentElement.children].filter((c) => c.tagName === p.tagName) : [p];
          partes.unshift(p.tagName.toLowerCase() + (irmaos.length > 1 ? ":nth-of-type(" + (irmaos.indexOf(p) + 1) + ")" : ""));
          p = p.parentElement;
        }
        const s = partes.join(" > "); if (s.length <= 200 && unico(s)) seletor = s;
      }
    }
    return { tipo: kind, nome, n, seletor };
  };`;
/** O elemento que está no ponto (x, y) da janela da página, em pixels de CSS; atravessa shadow DOM aberto. */
export const descreverPontoScript = (x: number, y: number): string => `(() => {${DESCREVER}
  let e = document.elementFromPoint(${Number(x) || 0}, ${Number(y) || 0});
  for (let i = 0; e && e.shadowRoot && i < 8; i++) { const d = e.shadowRoot.elementFromPoint(${Number(x) || 0}, ${Number(y) || 0}); if (!d || d === e) break; e = d; }
  return descrever(e);
})()`;
/** O elemento com o foco (onde a pessoa está digitando); atravessa shadow DOM aberto. */
export const DESCREVER_FOCO_SCRIPT = `(() => {${DESCREVER}
  let e = document.activeElement;
  for (let i = 0; e && e.shadowRoot && e.shadowRoot.activeElement && i < 8; i++) e = e.shadowRoot.activeElement;
  return descrever(e);
})()`;
