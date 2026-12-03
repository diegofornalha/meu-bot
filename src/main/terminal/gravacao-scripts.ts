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
    if (typeof MutationObserver === "function" && typeof document.createTreeWalker === "function") {
      const re = ${EMAIL_RE};
      const texto = (n) => { if (re.test(n.nodeValue || "") && n.parentElement) n.parentElement.classList.add("${PESSOAL}"); };
      const marca = (raiz) => {
        if (!raiz) return;
        if (raiz.nodeType === 3) { texto(raiz); return; }
        if (raiz.nodeType !== 1) return;
        const w = document.createTreeWalker(raiz, 4); let n; while ((n = w.nextNode())) texto(n);
      };
      marca(document.body);
      g.obs = new MutationObserver((ms) => { for (const m of ms) { if (m.type === "characterData") marca(m.target); else m.addedNodes.forEach(marca); } });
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
  if (g.obs) { g.obs.disconnect(); g.obs = null; document.querySelectorAll(".${PESSOAL}").forEach((e) => e.classList.remove("${PESSOAL}")); }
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
