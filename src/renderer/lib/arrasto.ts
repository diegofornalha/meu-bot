/**
 * Arrasto de uma alça (as divisórias: conversa | página, e a do "lado a lado" do Navegador) que sempre termina.
 *
 * Enquanto dura, o `body` leva a classe `dragging`, que tira o mouse dos webviews, terminais e iframes (senão eles
 * engolem o movimento). Se o fim do arrasto se perde, essa classe fica: nenhuma página embutida aceita mais clique,
 * e a alça, que continua ouvindo o movimento, passa a seguir o mouse sem botão apertado. Aconteceu de verdade (dez/2026).
 *
 * O `pointerup` na alça pode não chegar: a captura do ponteiro nem sempre pega, e cai quando a alça some no meio do
 * arrasto (a tela recolhe por falta de largura, o modo dividido desliga) ou quando a janela perde o foco; sem ela, basta
 * soltar o botão fora da alça (a divisória para no limite e o mouse segue). Por isso o movimento é ouvido no documento e
 * o arrasto termina em qualquer um destes sinais, o que vier primeiro:
 *   - `pointerup` ou `pointercancel`, na alça ou em qualquer lugar do documento;
 *   - `lostpointercapture` na alça;
 *   - a janela perder o foco;
 *   - um movimento sem botão apertado (o botão foi solto e ninguém avisou);
 *   - outro arrasto começar na mesma alça.
 */
export interface ArrastoAmbiente {
  /** Onde a classe `dragging` entra e sai. */
  corpo: { classList: { add(c: string): void; remove(c: string): void } };
  documento: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  janela: Pick<EventTarget, "addEventListener" | "removeEventListener">;
}
export interface AlcaDeArrasto extends Pick<EventTarget, "addEventListener" | "removeEventListener"> {
  setPointerCapture(id: number): void;
  releasePointerCapture(id: number): void;
}
/** O que o arrasto precisa do evento: o ponteiro, o botão e a posição. */
export interface PontoDoArrasto { pointerId: number; buttons: number; clientX: number; clientY: number; preventDefault?(): void }

const emCurso = new WeakMap<object, () => void>();
/** Na fase de captura do documento: vale mesmo se alguém parar a propagação. Na forma de objeto, igual ao ligar e ao desligar. */
const NA_CAPTURA = { capture: true } as const;

/**
 * Começa o arrasto a partir do `pointerdown` na alça. `mover` roda a cada movimento com o botão apertado; `soltar` roda
 * uma vez só, no fim, seja qual for o motivo. Devolve a função que termina o arrasto (para quem precisar terminar de fora).
 */
export function arrastarAlca(alca: AlcaDeArrasto, ev: PontoDoArrasto, acoes: { mover(e: PontoDoArrasto): void; soltar?(): void }, amb?: ArrastoAmbiente): () => void {
  const a: ArrastoAmbiente = amb ?? { corpo: document.body, documento: document, janela: window };
  ev.preventDefault?.();
  emCurso.get(alca)?.(); // um arrasto anterior nesta alça que não terminou: termina agora
  let vivo = true;
  const aoMover = (e: Event): void => {
    const p = e as unknown as PontoDoArrasto;
    if (p.buttons === 0) { fim(); return; } // o botão já foi solto: o fim se perdeu
    acoes.mover(p);
  };
  const fim = (): void => {
    if (!vivo) return;
    vivo = false;
    emCurso.delete(alca);
    a.corpo.classList.remove("dragging");
    a.documento.removeEventListener("pointermove", aoMover, NA_CAPTURA);
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) alca.removeEventListener(n, fim);
    for (const n of ["pointerup", "pointercancel"]) a.documento.removeEventListener(n, fim, NA_CAPTURA);
    a.janela.removeEventListener("blur", fim);
    try { alca.releasePointerCapture(ev.pointerId); } catch { /* já sem captura */ }
    acoes.soltar?.();
  };
  emCurso.set(alca, fim);
  a.corpo.classList.add("dragging");
  // A captura mantém o cursor de arrasto fora da alça, mas o arrasto não depende dela: o movimento e o fim são ouvidos no
  // documento, porque a captura nem sempre pega (aí o movimento fora da alça e o botão solto longe dela se perdiam).
  try { alca.setPointerCapture(ev.pointerId); } catch { /* segue sem captura */ }
  a.documento.addEventListener("pointermove", aoMover, NA_CAPTURA);
  for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) alca.addEventListener(n, fim);
  for (const n of ["pointerup", "pointercancel"]) a.documento.addEventListener(n, fim, NA_CAPTURA);
  a.janela.addEventListener("blur", fim);
  return fim;
}
