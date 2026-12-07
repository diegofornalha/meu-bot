/**
 * Depuração: o que a PESSOA faz na interface (clique num controle, atalho com Cmd/Ctrl, andamento do tour) entra no
 * fluxo e no log, com a origem "tela". Antes o modo só mostrava o que vinha de fora (agente, Claude Code, hooks): quem
 * depurava não via que a pessoa tinha começado o tour ou clicado em "Sair". Só com o modo ligado, só evento de verdade
 * (`isTrusted`: o clique do controle remoto já entra pela rota dele) e só o nome do controle, nunca o que se digita
 * nem o texto de uma mensagem (regras em lib/depuracao-core.ts).
 */
import { rotuloDoControle, rotuloDoAtalho } from "../lib/depuracao-core.js";

let ligado = false;
/** Um controle da interface: o que a pessoa aciona. Texto solto e área vazia não contam. */
const CONTROLE = "button, a, summary, select, label, [role=button], [role=tab], [role=menuitem], [role=option], input[type=checkbox], input[type=radio]";
/** Listas cujos itens trazem conteúdo da pessoa (título de conversa, arquivo do acervo, busca da paleta): ali não se lê texto. */
const LISTAS_DA_PESSOA = "#sidebar-list, #tabs, #acervo-list, #palette-list";

/** Anota uma ação da pessoa (ou um passo que a tela deu por causa dela). Sem o modo ligado, não faz nada. */
export function anotarTela(rota: string, resumo: string): void {
  if (!ligado) return;
  void window.meuBot.depuracaoTela(rota, resumo).catch(() => undefined);
}
function aoClicar(ev: MouseEvent): void {
  if (!ligado || !ev.isTrusted || !(ev.target instanceof Element)) return;
  const alvo = ev.target.closest<HTMLElement>(CONTROLE);
  if (alvo === null) return;
  anotarTela("clique", rotuloDoControle({
    tag: alvo.tagName.toLowerCase(), id: alvo.id, aria: alvo.getAttribute("aria-label"), titulo: alvo.getAttribute("title"), texto: alvo.textContent ?? "",
    naConversa: alvo.closest(".msg") !== null && alvo.closest(".msg-actions") === null,
    naLista: alvo.closest<HTMLElement>(LISTAS_DA_PESSOA)?.id ?? null,
  }));
}
function aoTeclar(ev: KeyboardEvent): void {
  if (!ligado || !ev.isTrusted || ev.repeat) return;
  const r = rotuloDoAtalho({ key: ev.key, meta: ev.metaKey, ctrl: ev.ctrlKey, alt: ev.altKey, shift: ev.shiftKey });
  if (r !== null) anotarTela("tecla", r);
}
/** Liga os ouvintes e acompanha o modo; o renderer.ts chama uma vez, junto da faixa. */
export function ligarTelaDepuracao(): void {
  void window.meuBot.depuracaoEstado().then((e) => { ligado = e.ligado; }).catch(() => undefined);
  window.meuBot.on("depuracao:estado", (e: { ligado: boolean }) => { ligado = e.ligado; });
  document.addEventListener("click", aoClicar, true);
  document.addEventListener("keydown", aoTeclar, true);
}
