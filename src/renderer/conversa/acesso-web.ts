/**
 * "Acesso pela web" na janela: o estado que o cartão da página Módulos e o sinal da lateral desenham, e a parte do
 * cartão com o endereço e os navegadores aprovados. Quem conecta e quem pergunta "Permitir?" é o main (acesso-web/).
 */
import type { AcessoWebEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { sinalDaWeb, ultimoAcesso } from "../lib/acesso-web-core.js";

let estado: AcessoWebEstado | null = null;
const ouvintes: (() => void)[] = [];
export const estadoDoAcessoWeb = (): AcessoWebEstado | null => estado;
export function aoMudarAcessoWeb(fn: () => void): void { ouvintes.push(fn); }
function mudou(e: AcessoWebEstado): AcessoWebEstado { estado = e; for (const fn of ouvintes) fn(); return e; }

async function reler(): Promise<void> { try { mudou(await window.meuBot.acessoWebEstado()); } catch { /* sem resposta: fica o último */ } }
export const conferirAcessoWeb = async (): Promise<AcessoWebEstado> => mudou(await window.meuBot.acessoWebConferir());
export const assinarAcessoWeb = (): Promise<ModuloAssinarResultado> => window.meuBot.acessoWebAssinar();
export const mudarAcessoWeb = async (ligar: boolean): Promise<void> => { mudou(await window.meuBot.acessoWebMudar(ligar)); };

/** Com o acesso ligado, embaixo do cartão: o endereço para abrir no celular e quem já foi aprovado. */
export function detalhesDoAcessoWeb(): HTMLElement | null {
  const e = estado;
  if (e === null || !e.liberado || (!e.ligado && e.navegadores.length === 0)) return null;
  const box = el("div", "acesso-web");
  if (e.ligado) {
    const linha = el("div", "acesso-web-endereco"), copiar = el("button", "btn btn-ghost btn-small", "Copiar");
    copiar.type = "button";
    copiar.setAttribute("aria-label", "Copiar o endereço da página");
    copiar.addEventListener("click", () => { void navigator.clipboard.writeText(e.endereco).then(() => { copiar.textContent = "Copiado"; setTimeout(() => { copiar.textContent = "Copiar"; }, 1500); }).catch(() => { copiar.textContent = "Não copiou"; }); });
    linha.append(el("code", "", e.endereco.replace(/^https:\/\//, "")), copiar);
    box.append(linha);
  }
  if (e.navegadores.length === 0) { box.append(el("p", "hint", "Nenhum navegador aprovado ainda.")); return box; }
  const lista = el("ul", "acesso-web-lista");
  for (const n of e.navegadores) {
    const li = el("li"), quem = el("div"), tirar = el("button", "btn btn-ghost btn-small", "Remover acesso");
    quem.append(el("strong", "", n.nome), el("span", n.dentro ? "hint audio-ok" : "hint", ultimoAcesso(n)));
    tirar.type = "button";
    tirar.setAttribute("aria-label", `Remover acesso: ${n.nome}`);
    tirar.addEventListener("click", () => {
      tirar.disabled = true;
      void window.meuBot.acessoWebRemover(n.chave).then(mudou).catch((x: unknown) => { tirar.disabled = false; li.append(el("p", "hint bad-hint", `Não removi: ${ipcErrorText(x)}`)); });
    });
    li.append(quem, tirar);
    lista.append(li);
  }
  box.append(el("span", "hint", "Navegadores aprovados"), lista);
  return box;
}

/** Liga as releituras e o sinal da lateral; o renderer.ts chama uma vez. */
export function ligarAcessoWeb(linha: HTMLElement, texto: HTMLElement, abrirModulos: () => void): void {
  aoMudarAcessoWeb(() => { const s = sinalDaWeb(estado); linha.hidden = s === null; texto.textContent = s ?? ""; });
  linha.addEventListener("click", abrirModulos);
  window.meuBot.on("acesso-web:mudou", mudou);
  window.meuBot.on("conta:changed", () => { void reler(); });
  void reler();
}
