/** A faixa "3 arquivos mudaram · Ver · Desfazer" embaixo da resposta, e a folha com o que mudou (main/conversa/arquivos.ts). */
import { aindaVale, quantos, type ArquivoMexido, type Mexeu } from "../../shared/desfazer.js";
import { ctx } from "../app/ctx.js";

const TIPO: Record<ArquivoMexido["tipo"], string> = { criado: "criado", mudado: "mudou", apagado: "apagado" };
const NAO_VOLTA = "Só voltam os arquivos da pasta de trabalho do agente. E-mails enviados, o que foi publicado ou feito em outros sites, programas instalados e arquivos de outras pastas não voltam.";

function no<K extends keyof HTMLElementTagNameMap>(tag: K, classe?: string, texto?: string): HTMLElementTagNameMap[K] { const n = document.createElement(tag); if (classe !== undefined) n.className = classe; if (texto !== undefined) n.textContent = texto; return n; }
function botao(texto: string, f: () => void): HTMLButtonElement { const b = no("button", "btn-copy arq-btn", texto); b.type = "button"; b.addEventListener("click", f); return b; }
const erroDe = (e: unknown): string => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "") : "Não deu certo. Tente de novo.");

/** null quando não há o que mostrar (as fotos já saíram da máquina). */
export function faixaDeArquivos(conversa: string, mexeu: Mexeu): HTMLElement | null {
  if (!aindaVale(mexeu, Date.now())) return null;
  const f = no("div", "arq-faixa"); f.dataset["turno"] = mexeu.turno; f.setAttribute("role", "status");
  if (mexeu.junto === true) { f.append(no("span", undefined, "Arquivos mudaram, mas outro pedido trabalhava na mesma pasta. Por isso não dá para desfazer só esta resposta.")); return f; }
  const pintar = (texto: string, detalhe = ""): void => {
    const desfeito = mexeu.desfeito === true;
    const agir = botao(desfeito ? "Refazer" : "Desfazer", () => { void trocar(agir, desfeito); });
    f.replaceChildren(no("span", undefined, texto), botao("Ver", () => { void abrir(conversa, mexeu); }), agir);
    if (detalhe !== "") f.append(no("p", "arq-detalhe", detalhe));
  };
  const parado = (): string => (mexeu.desfeito === true ? `${quantos(mexeu.total, "mudança desfeita", "mudanças desfeitas")}` : quantos(mexeu.total, "arquivo mudou", "arquivos mudaram"));
  const trocar = async (b: HTMLButtonElement, refazer: boolean): Promise<void> => {
    b.disabled = true; b.textContent = refazer ? "Refazendo…" : "Desfazendo…";
    try {
      const r = await window.meuBot.desfazerArquivos(conversa, mexeu.turno, refazer);
      if (r.desfeito) mexeu.desfeito = true; else delete mexeu.desfeito;
      const ficou = r.ficaram.length === 0 ? "" : `${r.ficaram.length === 1 ? "Ficou como está, porque mudou depois" : "Ficaram como estão, porque mudaram depois"}: ${r.ficaram.slice(0, 5).map((x) => x.caminho).join(", ")}${r.ficaram.length > 5 ? ` e mais ${r.ficaram.length - 5}` : ""}.`;
      pintar(r.feitos === 0 ? "Nada foi mexido" : refazer ? quantos(r.feitos, "mudança refeita", "mudanças refeitas") : quantos(r.feitos, "mudança desfeita", "mudanças desfeitas"), [ficou, refazer || r.feitos === 0 ? "" : NAO_VOLTA].filter((x) => x !== "").join(" "));
    } catch (e) { pintar(parado(), erroDe(e)); }
    f.querySelector<HTMLButtonElement>(".arq-btn:last-of-type")?.focus();
  };
  pintar(parado()); return f;
}

/** Põe a faixa na bolha (antes dos botões dela) ou, sem bolha, no fim da conversa. */
export function porFaixa(conversa: string, mexeu: Mexeu, bolha: HTMLElement | null, fim: HTMLElement): void {
  const f = faixaDeArquivos(conversa, mexeu); if (f === null) return;
  if (bolha === null) { fim.append(f); return; }
  bolha.querySelector(":scope > .arq-faixa")?.remove(); const acoes = bolha.querySelector(":scope > .msg-actions"); if (acoes === null) bolha.append(f); else acoes.before(f);
}

async function abrir(conversa: string, mexeu: Mexeu): Promise<void> {
  const d = no("dialog", "desenho-grande arq-folha"), topo = no("div", "code-head"), corpo = no("div", "arq-corpo", "Carregando…"); d.setAttribute("aria-label", "Arquivos desta resposta");
  topo.append(no("span", undefined, "Arquivos desta resposta"), botao("Fechar", () => d.close())); d.append(topo, corpo); document.body.append(d);
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); d.addEventListener("close", () => d.remove()); d.showModal();
  try {
    const v = await window.meuBot.verArquivos(conversa, mexeu.turno);
    if (v.estado !== "pronto") { corpo.textContent = "Não há mais o que mostrar desta resposta."; return; }
    corpo.replaceChildren(...v.arquivos.map((a) => arquivo(conversa, mexeu.turno, a)));
    if (v.total > v.arquivos.length) corpo.append(no("p", "arq-detalhe", `E mais ${v.total - v.arquivos.length}.`));
    corpo.append(no("p", "arq-detalhe", NAO_VOLTA));
  } catch (e) { corpo.textContent = erroDe(e); }
}

function arquivo(conversa: string, turno: string, a: ArquivoMexido): HTMLElement {
  const d = no("details", "arq-item"), s = no("summary"); s.append(no("code", undefined, a.caminho), no("span", `arq-tipo ${a.tipo}`, TIPO[a.tipo])); d.append(s);
  d.addEventListener("toggle", () => {
    if (!d.open || d.childElementCount > 1) return; const pre = no("pre", undefined, "Carregando…"); d.append(pre);
    window.meuBot.diferencaDoArquivo(conversa, turno, a.caminho).then((r) => {
      if (r.texto === "") { pre.textContent = "Sem texto para mostrar (arquivo vazio ou que não é de texto)."; return; }
      pre.replaceChildren(...r.texto.trimEnd().split("\n").filter((l) => !l.startsWith("\\ ")).map((l) => no("span", l.startsWith("+") ? "mais" : l.startsWith("-") ? "menos" : l.startsWith("@@") ? "onde" : undefined, `${l}\n`)));
      if (r.cortado) pre.append(no("span", "onde", "… cortado aqui"));
    }, (e) => { pre.textContent = erroDe(e); });
  });
  return d;
}

export function ligarArquivos(): void {
  window.meuBot.on("chat:arquivos", ({ conversationId, indice, mexeu }) => {
    const cur = ctx.index.get(conversationId);
    if (indice !== null && cur?.messages[indice] !== undefined) ctx.patchIndex(conversationId, { updatedAt: cur.updatedAt, messages: cur.messages.map((m, i) => (i === indice ? { ...m, mexeu } : m)) });
    const tab = ctx.tabs.get(conversationId); if (tab === undefined) return;
    porFaixa(conversationId, mexeu, indice === null ? null : tab.messagesEl.querySelector<HTMLElement>(`.msg-assistant[data-index="${indice}"]`), tab.messagesEl);
    ctx.scrollToBottom(tab, false);
  });
}
