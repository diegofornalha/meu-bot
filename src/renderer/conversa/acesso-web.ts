/**
 * "Acesso pela web" na janela: o estado que o cartão da página Módulos e o sinal da lateral desenham, e a parte do
 * cartão com o endereço e os navegadores aprovados. Quem conecta e quem pergunta "Permitir?" é o main (acesso-web/).
 */
import type { AcessoWebEstado, AcessoWebPreferencias, AoEncerrar, ModuloAssinarResultado } from "../../shared/ipc";
import type { Tab } from "../renderer.js";
import { ctx } from "../app/ctx.js";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { MODULO_ACESSO_WEB, moduloDoAppEmAlguma } from "../../shared/modulos-do-app.js";
import { AO_ENCERRAR, avisoDaOrdem, frasesDoSono, ordemDeAcesso, passoDaOrdem, sinalDaWeb, ultimoAcesso } from "../lib/acesso-web-core.js";

let estado: AcessoWebEstado | null = null;
const ouvintes: (() => void)[] = [];
export const estadoDoAcessoWeb = (): AcessoWebEstado | null => estado;
export function aoMudarAcessoWeb(fn: () => void): void { ouvintes.push(fn); }
function mudou(e: AcessoWebEstado): AcessoWebEstado { estado = e; for (const fn of ouvintes) fn(); return e; }

async function reler(): Promise<void> { try { mudou(await window.meuBot.acessoWebEstado()); } catch { /* sem resposta: fica o último */ } }
export const conferirAcessoWeb = async (): Promise<AcessoWebEstado> => mudou(await window.meuBot.acessoWebConferir());
export const assinarAcessoWeb = (): Promise<ModuloAssinarResultado> => window.meuBot.acessoWebAssinar();
export const mudarAcessoWeb = async (ligar: boolean): Promise<void> => { mudou(await window.meuBot.acessoWebMudar(ligar)); };

/**
 * A pessoa escreveu "permitir acesso remoto" na caixa: o app resolve aqui, sem gastar um turno do agente. Ligar passa
 * pela confirmação do sistema (no main); desligar vale na hora. true = era a ordem, e a mensagem não segue.
 */
export function ordemNaConversa(tab: Tab, texto: string): boolean {
  const passo = passoDaOrdem(estado, ordemDeAcesso(texto), moduloDoAppEmAlguma(ctx.settings?.modulosDoApp, MODULO_ACESSO_WEB));
  if (passo === null) return false;
  if (passo === "assinar") { ctx.addNotice(tab, "O Acesso pela web é um adicional, à parte do plano. Para assinar: Módulos › Adicionais › Acesso pela web."); return true; }
  if (passo === "instalar") { ctx.addNotice(tab, "Falta instalar o módulo do Acesso pela web: em Módulos › Adicionais › Acesso pela web, clique em Instalar. Depois é só pedir de novo."); return true; }
  void (passo === "ligar" ? window.meuBot.acessoWebPermitir() : window.meuBot.acessoWebMudar(false))
    .then((e) => { ctx.addNotice(tab, avisoDaOrdem(mudou(e))); })
    .catch((x: unknown) => { ctx.addNotice(tab, `Não deu para ${passo} o Acesso pela web: ${ipcErrorText(x)}`, "error"); });
  return true;
}

/** Ficar disponível: segurar o sono do computador e o que fazer quando a pessoa encerra o app. */
function preferencias(e: AcessoWebEstado): HTMLElement {
  const box = el("div", "acesso-web-pref"), acordado = el("label", "acesso-web-linha"), marca = el("input"), encerrar = el("label", "acesso-web-linha"), lista = el("select"), erro = el("p", "hint bad-hint");
  erro.hidden = true;
  const mudar = (p: AcessoWebPreferencias, voltar: () => void): void => {
    void window.meuBot.acessoWebPreferir(p).then(mudou).catch((x: unknown) => { voltar(); erro.hidden = false; erro.textContent = `Não guardei: ${ipcErrorText(x)}`; });
  };
  marca.type = "checkbox"; marca.checked = e.acordado;
  marca.addEventListener("change", () => { mudar({ acordado: marca.checked }, () => { marca.checked = e.acordado; }); });
  acordado.append(el("span", "", "Manter este computador acordado"), marca);
  for (const [valor, rotulo] of AO_ENCERRAR) { const o = el("option", "", rotulo); o.value = valor; lista.append(o); }
  lista.value = e.aoEncerrar;
  lista.addEventListener("change", () => { mudar({ aoEncerrar: lista.value as AoEncerrar }, () => { lista.value = e.aoEncerrar; }); });
  encerrar.append(el("span", "", "Ao encerrar o app"), lista);
  box.append(acordado, el("span", "hint", frasesDoSono(e)), encerrar, erro);
  return box;
}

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
    box.append(linha, preferencias(e));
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
