import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { ehLinkDoSuporte, SUPORTE_DESLIGADO, textoDaFaixa, type SuporteRemotoEstado } from "../../shared/suporte-remoto.js";

// ---- "Permitir suporte" (suporte remoto): a faixa no alto da janela enquanto o suporte está ligado (com Desligar), e o
// link que o Claude oferece no chat quando a pessoa escreve "permitir suporte" (o mesmo molde do link do acesso
// completo, ponte-local.ts). Liga e desliga no main (src/main/suporte-remoto); a confirmação é uma janela do sistema.

const faixa = el("div", "suporte-faixa");
faixa.setAttribute("role", "status");
faixa.hidden = true;
const texto = el("span", "suporte-faixa-texto");
const botao = el("button", "btn btn-small suporte-faixa-btn", "Desligar");
botao.type = "button";
faixa.append(texto, botao);

let estado: SuporteRemotoEstado = SUPORTE_DESLIGADO;
let recado: string | null = null;

function pintar(): void {
  const t = recado ?? (estado.fase === "erro" ? `O suporte não ligou: ${estado.erro ?? "erro"}` : textoDaFaixa(estado));
  faixa.hidden = t === null;
  faixa.classList.toggle("erro", recado !== null || estado.fase === "erro");
  texto.textContent = t ?? "";
  botao.textContent = estado.fase === "ligado" || estado.fase === "ligando" ? "Desligar" : "Fechar";
}

async function pedir(fn: () => Promise<SuporteRemotoEstado>): Promise<void> {
  recado = null;
  try { estado = await fn(); } catch (e) { recado = `O suporte não ligou: ${ipcErrorText(e)}`; }
  pintar();
}

/**
 * Clique num link do chat: se é o de ligar o suporte, pede ao main (que abre a confirmação) e devolve true (o link
 * não abre no navegador).
 */
export function ligarSuportePeloLink(url: string): boolean {
  if (!ehLinkDoSuporte(url)) return false;
  void pedir(() => window.meuBot.suporteRemotoLigar());
  return true;
}

/** Pela paleta de comandos: o mesmo pedido do link (a confirmação é do main). */
export const ligarSuportePelaPaleta = (): void => { void pedir(() => window.meuBot.suporteRemotoLigar()); };

export function iniciarSuporteRemoto(): void {
  document.body.append(faixa);
  botao.addEventListener("click", () => {
    if (estado.fase === "ligado" || estado.fase === "ligando") void pedir(() => window.meuBot.suporteRemotoDesligar());
    else { recado = null; void pedir(() => window.meuBot.suporteRemotoDesligar()); }
  });
  window.meuBot.on("suporte-remoto:estado", (e) => { estado = e; recado = null; pintar(); });
  // O "faltam N min" anda sozinho.
  window.setInterval(pintar, 30_000);
  void pedir(() => window.meuBot.suporteRemotoEstado());
}
