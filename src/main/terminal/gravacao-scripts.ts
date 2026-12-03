/**
 * Modo gravação (3 dez 2026), para o Estúdio de tela do meu-bot-video gravar o app sem dado pessoal e saber se alguém
 * mexeu durante a gravação. Ligado, a janela: esconde o e-mail da conta na linha de status, as prévias das conversas
 * da lateral e todo texto com e-mail (`EMAIL_RE`) (classe `gravando` no body; o CSS está no style.css) e anota todo clique, rolagem ou tecla de verdade
 * (`isTrusted`) que não veio do controle remoto. O clique do controle é `element.click()` (não confiável, não conta);
 * as teclas do controle são de verdade (`sendInputEvent`), então a rota marca a janela antes de apertar
 * (`GRAVACAO_CONTROLE`) e as teclas dos 800 ms seguintes não contam. Desligar devolve o que veio de fora.
 */
const G = "window.__meuBotGravacao";

/**
 * Texto com e-mail (inteiro ou cortado, como "m7@datab…"): o elemento dele some na gravação. Vale para a tela toda e o
 * que aparecer depois (Configurações › Sua conta, a linha do Claude Code na lateral), sem lista de lugares.
 */
export const EMAIL_RE = /[^\s@<>()"'·|]+@[^\s@<>()"'·|]{2,}/;
const PESSOAL = "gravando-pessoal";

/** O pedaço do DOM que o marcador usa (o processo principal não tem os tipos do DOM; o teste passa um DOM de mentira). */
interface NoP { nodeType: number; nodeValue?: string | null; parentElement?: ElP | null; childNodes?: ArrayLike<NoP>; splitText?(i: number): NoP }
interface ElP extends NoP {
  tagName: string; value?: string; placeholder?: string; textContent: string | null;
  classList: { add(c: string): void; remove(c: string): void };
  hasAttribute(a: string): boolean; setAttribute(a: string, v: string): void;
  replaceChild(novo: NoP, velho: NoP): void; appendChild(n: NoP): void; normalize(): void;
}
interface DocP { createElement(t: string): ElP; querySelectorAll(s: string): ArrayLike<ElP> }

/**
 * Esconde na gravação só o e-mail: o trecho do texto com ele vai para um span marcado e o resto fica à vista
 * ("Claude Code · " continua, o "m7@datab…" some). Campo (input, textarea) com e-mail no valor ou no placeholder: o
 * campo. Span cujo texto perde o e-mail volta a aparecer. `limpa` desfaz tudo e junta os textos de novo.
 * Roda na página (vai para o script por toString): nada de fora desta função.
 */
export function marcadorPessoal(doc: DocP, re: RegExp, cls: string): { marca(n: NoP | null): void; limpa(): void } {
  const ENVOLTO = "data-gravando-envolto";
  const texto = (n: NoP): void => {
    const p = n.parentElement; if (!p) return;
    if (p.hasAttribute(ENVOLTO)) { if (re.test(p.textContent || "")) p.classList.add(cls); else p.classList.remove(cls); return; }
    const v = n.nodeValue || "", m = re.exec(v); if (!m || !n.splitText) return;
    const alvo = m.index > 0 ? n.splitText(m.index) : n;
    const resto = (alvo.nodeValue || "").length > m[0].length && alvo.splitText ? alvo.splitText(m[0].length) : null;
    const s = doc.createElement("span"); s.setAttribute(ENVOLTO, ""); s.classList.add(cls); p.replaceChild(s, alvo); s.appendChild(alvo);
    if (resto) texto(resto);   // pode haver outro e-mail no resto da linha
  };
  const campo = (e: ElP): void => {
    if (!/^(INPUT|TEXTAREA)$/.test(e.tagName)) return;
    if (re.test(e.value || "") || re.test(e.placeholder || "")) e.classList.add(cls); else e.classList.remove(cls);
  };
  const marca = (raiz: NoP | null): void => {
    if (!raiz) return;
    if (raiz.nodeType === 3) { texto(raiz); return; }
    if (raiz.nodeType !== 1) return;
    campo(raiz as ElP);
    for (const f of Array.from(raiz.childNodes || [])) marca(f);
  };
  const limpa = (): void => {
    for (const s of Array.from(doc.querySelectorAll(`[${ENVOLTO}]`))) { const p = s.parentElement, t = s.childNodes?.[0]; if (p && t) { p.replaceChild(t, s); p.normalize(); } }
    for (const e of Array.from(doc.querySelectorAll(`.${cls}`))) e.classList.remove(cls);
  };
  return { marca, limpa };
}

export const GRAVACAO_LIGAR = `(() => {
  const g = ${G} || (${G} = { ligado: false, fora: [], controleAte: 0, ouvinte: null });
  if (!g.ligado) {
    g.ligado = true; g.fora = []; g.desde = Date.now();
    g.ouvinte = (ev) => {
      if (!ev.isTrusted) return;
      if (ev.type === "keydown" && Date.now() < g.controleAte) return;
      if (g.fora.length >= 50) return;
      const alvo = ev.target && ev.target.closest ? ev.target.closest("button, a, input, textarea, [role], .tab, [id]") : null;
      const rotulo = alvo ? (alvo.getAttribute("aria-label") || alvo.innerText || alvo.id || alvo.tagName).replace(/\\s+/g, " ").trim().slice(0, 40) : "";
      g.fora.push({ ms: Date.now() - g.desde, tipo: ev.type === "keydown" ? "tecla" : ev.type === "wheel" ? "rolagem" : "clique", ...(ev.type === "keydown" ? { tecla: ev.key.length === 1 ? "caractere" : ev.key } : {}), ...(rotulo ? { em: rotulo } : {}) });
    };
    for (const t of ["pointerdown", "keydown", "wheel"]) addEventListener(t, g.ouvinte, true);
    if (typeof MutationObserver === "function") {
      g.pessoal = (${marcadorPessoal.toString()})(document, ${EMAIL_RE}, "${PESSOAL}");
      g.pessoal.marca(document.body);
      g.obs = new MutationObserver((ms) => { for (const m of ms) { if (m.type === "characterData") g.pessoal.marca(m.target); else m.addedNodes.forEach(g.pessoal.marca); } });
      g.obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    }
  }
  document.body.classList.add("gravando");
  return { gravando: true };
})()`;

export const GRAVACAO_DESLIGAR = `(() => {
  const g = ${G};
  document.body.classList.remove("gravando");
  if (!g || !g.ligado) return { gravando: false, fora: [] };
  for (const t of ["pointerdown", "keydown", "wheel"]) removeEventListener(t, g.ouvinte, true);
  if (g.obs) { g.obs.disconnect(); g.obs = null; g.pessoal.limpa(); g.pessoal = null; }
  g.ligado = false;
  return { gravando: false, fora: g.fora };
})()`;

export const GRAVACAO_ESTADO = `(() => { const g = ${G}; return { gravando: !!(g && g.ligado), fora: g && g.ligado ? g.fora : [] }; })()`;

/** Antes de uma tecla ou digitação do controle: as teclas de verdade dos próximos 800 ms são dele, não de fora. */
export const GRAVACAO_CONTROLE = `(() => { const g = ${G}; if (g && g.ligado) g.controleAte = Date.now() + 800; return true; })()`;

/** Resposta da rota /ui/gravacao: o script devolve um objeto; qualquer outra coisa é a página que não respondeu. */
export function respostaGravacao(r: unknown): Record<string, unknown> {
  if (r === null || typeof r !== "object" || Array.isArray(r)) throw new Error("a janela não respondeu ao modo gravação (o e-mail pode estar à mostra)");
  return r as Record<string, unknown>;
}
