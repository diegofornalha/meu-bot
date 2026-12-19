/**
 * Anexos na conversa (add-on meu-bot-anexos), a parte da janela: o clipe ao lado do Novo, os chips em cima do campo
 * (um conjunto por aba, como o rascunho), o arrastar de arquivos para a caixa e o estado do adicional que o cartão da
 * página Módulos mostra (modulos-page.ts, bloco Adicionais). A regra pura está em lib/anexos-core.ts; quem leva o
 * arquivo à máquina e confere o adicional de novo é o main (conversa/anexos.ts).
 *
 * O clipe só aparece com o adicional comprado e ligado em Módulos. Arquivo solto na caixa sem ele não escreve mais o
 * caminho no texto: aparece um aviso na conversa que leva à página Módulos (assinar, ou ligar).
 */
import type { AnexoEscolhido, AnexosEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { avisoDoSoltar, clipeVisivel, juntarAnexos, rotuloDoTamanho, vistaDoSoltar } from "../lib/anexos-core.js";
import { byId as $, el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { ctx } from "../app/ctx.js";

let estado: AnexosEstado | null = null;
const porAba = new Map<string, AnexoEscolhido[]>();

const faixa = (): HTMLElement => $("anexos-faixa");
const clipe = (): HTMLButtonElement => $("btn-attach") as HTMLButtonElement;

/** Os anexos que a aba vai mandar na próxima mensagem. */
export const anexosDaAba = (id: string): AnexoEscolhido[] => porAba.get(id) ?? [];
/** A mensagem saiu (ou a aba fechou): os chips somem. */
export function limparAnexos(id: string): void { porAba.delete(id); pintarAnexos(); }
/** A mensagem foi recusada antes do turno: os chips voltam (na frente dos que a pessoa já tenha posto de novo). */
export function devolverAnexos(id: string, anexos: readonly AnexoEscolhido[]): void {
  porAba.set(id, juntarAnexos(anexos, anexosDaAba(id)).lista);
  pintarAnexos();
}
/** O estado lido por último (null = ainda não chegou): o cartão da página Módulos desenha a partir dele. */
export const estadoDosAnexos = (): AnexosEstado | null => estado;
const ouvintes: (() => void)[] = [];
/** A página Módulos repinta o cartão quando o estado muda (compra conferida, ligar, troca de conta). */
export function aoMudarAnexos(fn: () => void): void { ouvintes.push(fn); }
let abrirModulos: (() => void) | null = null;
/** O botão "Abrir Módulos" do aviso de arrastar; o renderer.ts liga quando monta a página. */
export function aoAbrirModulos(fn: () => void): void { abrirModulos = fn; }

/** Repinta os chips da aba da frente e o clipe: na troca de aba, ao anexar e ao tirar, e quando o adicional muda. */
export function pintarAnexos(): void {
  const f = document.getElementById("anexos-faixa");
  if (f === null) return;
  const pode = clipeVisivel(estado);
  // Desligou (ou a assinatura acabou): os chips que esperavam saem, como o clipe.
  if (!pode && estado !== null) porAba.clear();
  const id = ctx.activeId;
  const lista = id === null || !pode ? [] : anexosDaAba(id);
  f.replaceChildren(...lista.map((a) => chip(a, id!)));
  f.hidden = lista.length === 0;
  const b = document.getElementById("btn-attach");
  if (b !== null) b.hidden = !pode;
}

function chip(a: AnexoEscolhido, id: string): HTMLElement {
  const c = el("span", "anexo-chip");
  c.title = `${a.nome} · ${rotuloDoTamanho(a.bytes)}`;
  const x = el("button", "anexo-chip-x"); x.type = "button";
  x.setAttribute("aria-label", `Tirar ${a.nome}`); x.title = "Tirar";
  x.append(icone("x", 14));
  x.addEventListener("click", () => {
    const resto = anexosDaAba(id).filter((o) => o.caminho !== a.caminho);
    if (resto.length === 0) porAba.delete(id); else porAba.set(id, resto);
    pintarAnexos();
    ctx.inputEl.focus();
  });
  const ic = el("span"); ic.append(icone("file", 14));
  c.append(ic, el("span", "anexo-nome", a.nome), el("span", "anexo-tam", rotuloDoTamanho(a.bytes)), x);
  return c;
}

/** Os nomes dos arquivos na bolha da pessoa (mensagem enviada agora ou lida do histórico). */
export function anexosNaBolha(anexos: readonly { nome: string }[]): HTMLElement {
  const box = el("div", "msg-anexos");
  for (const a of anexos) {
    const item = el("span", "msg-anexo"); item.title = a.nome;
    const ic = el("span"); ic.append(icone("paperclip", 12));
    item.append(ic, el("span", "anexo-nome", a.nome));
    box.appendChild(item);
  }
  return box;
}

function anexar(novos: readonly AnexoEscolhido[]): void {
  const tab = ctx.active();
  if (tab === null || novos.length === 0) return;
  const r = juntarAnexos(anexosDaAba(tab.id), novos);
  porAba.set(tab.id, r.lista);
  pintarAnexos();
  if (r.recusa !== null) ctx.addNotice(tab, r.recusa, "warn");
  ctx.inputEl.focus();
}

function mudou(e: AnexosEstado): void {
  estado = e;
  pintarAnexos();
  for (const fn of ouvintes) fn();
}

/** Lê o estado de novo (sem reler a conta na API). */
export async function relerAnexos(): Promise<AnexosEstado | null> {
  try { mudou(await window.meuBot.anexosEstado()); } catch { /* sem resposta: fica o último */ }
  return estado;
}
/** "Já assinei: conferir" e a espera do pagamento: relê a conta na API. */
export async function conferirAnexos(): Promise<AnexosEstado> {
  const e = await window.meuBot.anexosConferir();
  mudou(e);
  return e;
}
export const assinarAnexos = (): Promise<ModuloAssinarResultado> => window.meuBot.anexosAssinar();
/** Ligar ou desligar neste app (setting `anexos`); as outras janelas ficam sabendo por settings:changed. */
export async function mudarAnexos(ligar: boolean): Promise<void> {
  await window.meuBot.setSettings({ anexos: ligar });
  await relerAnexos();
}

async function aoClicarNoClipe(): Promise<void> {
  if (!clipeVisivel(estado)) return;
  try { anexar(await window.meuBot.anexosEscolher()); }
  catch (err) { const tab = ctx.active(); if (tab !== null) ctx.addNotice(tab, ipcErrorText(err), "warn"); }
}

/** O aviso de arrastar fica um por aba: soltar de novo leva até ele em vez de empilhar outro. */
const avisos = new Map<string, HTMLElement>();
function avisarSoltar(e: AnexosEstado, v: "ligar" | "oferta"): void {
  const tab = ctx.active();
  if (tab === null) { abrirModulos?.(); return; }
  const antigo = avisos.get(tab.id);
  if (antigo !== undefined && antigo.isConnected) { antigo.remove(); }
  const a = avisoDoSoltar(e, v);
  const box = el("div", "notice notice-oferta-anexos");
  const acoes = el("div", "notice-actions");
  if (abrirModulos !== null) {
    const b = el("button", "btn btn-primary btn-small", a.botao); b.type = "button";
    const abrir = abrirModulos;
    b.addEventListener("click", () => abrir());
    acoes.append(b);
  }
  box.append(el("strong", "", a.titulo), el("p", "", a.texto), acoes);
  tab.messagesEl.appendChild(box);
  avisos.set(tab.id, box);
  ctx.scrollToBottom(tab, false);
}

/**
 * Arrastar arquivos para a caixa: o arrastar é sempre dos anexos (nada de caminho escrito no texto, nem o Chromium
 * abrindo o arquivo na janela). Ligado: realce enquanto passa e um chip por arquivo; senão, o aviso que leva a Módulos.
 */
function ligarArrastar(caixa: HTMLElement): void {
  const trazArquivos = (ev: DragEvent): boolean => ev.dataTransfer?.types.includes("Files") === true;
  caixa.addEventListener("dragover", (ev) => {
    if (!trazArquivos(ev) || ev.dataTransfer === null) return;
    ev.preventDefault();
    const pode = clipeVisivel(estado);
    ev.dataTransfer.dropEffect = pode ? "copy" : "none";
    caixa.classList.toggle("soltando", pode);
  });
  caixa.addEventListener("dragleave", (ev) => { if (!(ev.relatedTarget instanceof Node) || !caixa.contains(ev.relatedTarget)) caixa.classList.remove("soltando"); });
  caixa.addEventListener("drop", (ev) => {
    caixa.classList.remove("soltando");
    if (!trazArquivos(ev) || ev.dataTransfer === null) return;
    ev.preventDefault();
    const v = vistaDoSoltar(estado);
    if (v === "lendo") { void relerAnexos(); const tab = ctx.active(); if (tab !== null) ctx.addNotice(tab, "Não consegui saber agora se a sua conta tem os anexos. Tente de novo em instantes.", "warn"); return; }
    if (v !== "anexar") { avisarSoltar(estado!, v); return; }
    const itens = Array.from(ev.dataTransfer.items);
    const pastas = itens.filter((i) => i.kind === "file" && i.webkitGetAsEntry()?.isDirectory === true).length;
    const arquivos = itens.filter((i) => i.kind === "file" && i.webkitGetAsEntry()?.isDirectory !== true).map((i) => i.getAsFile()).filter((f): f is File => f !== null);
    anexar(arquivos.map((f) => ({ caminho: window.meuBot.caminhoDoArquivo(f), nome: f.name, bytes: f.size })));
    const tab = ctx.active();
    if (pastas > 0 && tab !== null) ctx.addNotice(tab, "Pasta não entra como anexo: anexe os arquivos dela, ou escreva o caminho da pasta na mensagem.", "warn");
  });
}

/** Liga o clipe, o arrastar e as releituras do estado; o renderer.ts chama uma vez. */
export function ligarAnexos(): void {
  clipe().addEventListener("click", () => { void aoClicarNoClipe(); });
  const caixa = document.querySelector<HTMLElement>(".composer-caixa");
  if (caixa !== null) ligarArrastar(caixa);
  // A conta ou a licença mudou (login, troca de conta, compra conferida): o clipe e o cartão releem.
  window.meuBot.on("conta:changed", () => { void relerAnexos(); });
  window.meuBot.on("license:changed", () => { void relerAnexos(); });
  void relerAnexos();
}
