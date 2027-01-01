/**
 * Os arquivos da mensagem, a parte da janela que é de todos: o clipe ao lado do Novo, o arrastar de arquivos para a
 * caixa e os nomes na bolha. Quem guarda os arquivos de cada conversa, desenha as etiquetas e avisa o que ficou de fora é
 * o recurso do adicional Anexos na conversa (repositório meu-bot-modulos/meu-bot-anexos), que se inscreve em
 * `api.conversa.cuidarDosArquivos` (./ganchos.ts). Quem leva o arquivo à máquina e confere o adicional de novo é o
 * main (src/main/conversa/anexos.ts).
 *
 * Sem ninguém cuidando (a conta sem o adicional, ou o módulo dele fora desta máquina), o clipe não existe e o arquivo
 * solto na caixa não escreve o caminho no texto: aparece um aviso na conversa que leva à página Módulos
 * (lib/anexos-core.ts › avisoDoSoltar).
 */
import { ADDON_ANEXOS } from "../../shared/anexos.js";
import { avisoDoSoltar } from "../lib/anexos-core.js";
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { ctx } from "../app/ctx.js";
import { estadoDoAdicional, relerAdicional } from "../recursos/adicionais.js";
import { ganchos } from "./ganchos.js";

let abrirModulos: (() => void) | null = null;
/** O botão "Abrir Módulos" do aviso de arrastar; o renderer.ts liga quando monta a página. */
export function aoAbrirModulos(fn: () => void): void { abrirModulos = fn; }

/** O clipe só existe com um recurso cuidando dos arquivos (o dos Anexos na conversa, ligado nesta máquina); a caixa repinta quando ele chega ou sai. */
export function pintarClipe(): void {
  const b = document.getElementById("btn-attach");
  if (b !== null) b.hidden = ganchos.quemCuidaDosArquivos() === null;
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

async function aoClicarNoClipe(): Promise<void> {
  const tab = ctx.active();
  if (tab === null || ganchos.quemCuidaDosArquivos() === null) return;
  try {
    const escolhidos = await window.meuBot.anexosEscolher();
    // A escolha demora: a conversa pode ter fechado, e quem cuidava pode ter saído (o módulo desligado).
    if (escolhidos.length === 0 || !ctx.tabs.has(tab.id)) return;
    ganchos.quemCuidaDosArquivos()?.chegaram(tab.id, escolhidos, 0);
    ctx.inputEl.focus();
  } catch (err) { if (ctx.tabs.has(tab.id)) ctx.addNotice(tab, ipcErrorText(err), "warn"); }
}

/** Arquivo solto sem ninguém cuidando dos arquivos. O aviso com botão fica um por conversa: soltar de novo o traz para o fim, em vez de empilhar outro. */
function avisarSemAnexos(): void {
  const tab = ctx.active();
  const a = avisoDoSoltar(estadoDoAdicional(ADDON_ANEXOS));
  // O aviso é o do estado guardado; por trás, ele é lido de novo: a compra feita por fora, o módulo que outro
  // computador instalou e a oferta que não veio (o catálogo lido sem rede) valem na próxima vez que a pessoa soltar.
  void relerAdicional(ADDON_ANEXOS);
  if (a.tipo === "linha") {
    if (tab !== null) ctx.addNotice(tab, a.texto, "warn");
    return;
  }
  if (tab === null) { abrirModulos?.(); return; }
  tab.messagesEl.querySelector(".notice-oferta-anexos")?.remove();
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
  ctx.scrollToBottom(tab, false);
}

/**
 * Arrastar arquivos para a caixa: o arrastar é sempre dos anexos (nada de caminho escrito no texto, nem o Chromium
 * abrindo o arquivo na janela). Com um recurso cuidando: realce enquanto passa, e os arquivos vão para ele. Sem
 * ninguém: o aviso que leva a Módulos.
 */
function ligarArrastar(caixa: HTMLElement): void {
  const trazArquivos = (ev: DragEvent): boolean => ev.dataTransfer?.types.includes("Files") === true;
  caixa.addEventListener("dragover", (ev) => {
    if (!trazArquivos(ev) || ev.dataTransfer === null) return;
    ev.preventDefault();
    // "copy" também sem ninguém cuidando: com "none" o Chromium não entrega o `drop` (a caixa só recebe um
    // `dragleave`), e o aviso que leva a Módulos nunca aparecia.
    ev.dataTransfer.dropEffect = "copy";
    caixa.classList.toggle("soltando", ganchos.quemCuidaDosArquivos() !== null);
  });
  caixa.addEventListener("dragleave", (ev) => { if (!(ev.relatedTarget instanceof Node) || !caixa.contains(ev.relatedTarget)) caixa.classList.remove("soltando"); });
  caixa.addEventListener("drop", (ev) => {
    caixa.classList.remove("soltando");
    if (!trazArquivos(ev) || ev.dataTransfer === null) return;
    ev.preventDefault();
    const cuida = ganchos.quemCuidaDosArquivos();
    if (cuida === null) { avisarSemAnexos(); return; }
    const tab = ctx.active();
    if (tab === null) return;
    const itens = Array.from(ev.dataTransfer.items).filter((i) => i.kind === "file");
    // Pasta não vai como arquivo: o recurso recebe quantas vieram e avisa.
    const pastas = itens.filter((i) => i.webkitGetAsEntry()?.isDirectory === true).length;
    const arquivos = itens.filter((i) => i.webkitGetAsEntry()?.isDirectory !== true).map((i) => i.getAsFile()).filter((f): f is File => f !== null);
    cuida.chegaram(tab.id, arquivos.map((f) => ({ caminho: window.meuBot.caminhoDoArquivo(f), nome: f.name, bytes: f.size })), pastas);
    ctx.inputEl.focus();
  });
}

/** Liga o clipe e o arrastar; o renderer.ts chama uma vez. */
export function ligarAnexos(): void {
  document.getElementById("btn-attach")?.addEventListener("click", () => { void aoClicarNoClipe(); });
  const caixa = document.querySelector<HTMLElement>(".composer-caixa");
  if (caixa !== null) ligarArrastar(caixa);
}
