/**
 * Anexos na conversa (add-on meu-bot-anexos), a parte da janela: o clipe ao lado do Novo, os chips em cima do campo
 * (um conjunto por aba, como o rascunho), o arrastar de arquivos para a caixa e o cartão da oferta. A regra pura está
 * em lib/anexos-core.ts; quem leva o arquivo à máquina e confere o adicional de novo é o main (conversa/anexos.ts).
 *
 * Sem o adicional, o clipe abre a oferta na conversa e o arrastar continua escrevendo o caminho no texto, como antes
 * (lib/soltar-caminho.ts). Comprou no Marketplace, a conta relida libera o clipe sem reiniciar o app.
 */
import type { AnexoEscolhido, AnexosEstado } from "../../shared/ipc";
import { acaoDoClipe, juntarAnexos, ofertaDosAnexos, rotuloDoTamanho, tituloDoClipe } from "../lib/anexos-core.js";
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
/** Com o adicional, arrastar arquivos para a caixa vira anexo; sem ele, o caminho vai no texto (soltar-caminho.ts). */
export const anexosAssumemOArrastar = (): boolean => estado?.liberado === true;

/** Repinta os chips da aba da frente e o title do clipe: na troca de aba, ao anexar e ao tirar. */
export function pintarAnexos(): void {
  const f = document.getElementById("anexos-faixa");
  if (f === null) return;
  const id = ctx.activeId;
  const lista = id === null ? [] : anexosDaAba(id);
  f.replaceChildren(...lista.map((a) => chip(a, id!)));
  f.hidden = lista.length === 0;
  const b = document.getElementById("btn-attach");
  if (b !== null) { const t = tituloDoClipe(estado); b.title = t; b.setAttribute("aria-label", t); }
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

async function lerEstado(): Promise<AnexosEstado | null> {
  try { estado = await window.meuBot.anexosEstado(); } catch { /* sem resposta: o clipe tenta de novo no clique */ }
  pintarAnexos();
  return estado;
}

async function aoClicarNoClipe(): Promise<void> {
  const e = estado ?? await lerEstado();
  const acao = acaoDoClipe(e);
  if (acao === "lendo") { const tab = ctx.active(); if (tab !== null) ctx.addNotice(tab, "Não consegui saber agora se a sua conta tem os anexos. Tente de novo em instantes.", "warn"); return; }
  if (acao === "oferta") { mostrarOferta(e!); return; }
  try { anexar(await window.meuBot.anexosEscolher()); }
  catch (err) { const tab = ctx.active(); if (tab !== null) ctx.addNotice(tab, ipcErrorText(err), "warn"); }
}

/** O cartão da oferta fica um por aba: clicar de novo no clipe leva até ele em vez de empilhar outro. */
const cartoes = new Map<string, HTMLElement>();
let espera: number | null = null;

function mostrarOferta(e: AnexosEstado): void {
  const tab = ctx.active();
  if (tab === null) { void window.meuBot.contaAbrirConsole(ofertaDosAnexos(e).caminho).catch(() => undefined); return; }
  const antigo = cartoes.get(tab.id);
  if (antigo !== undefined && antigo.isConnected) { antigo.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
  const v = ofertaDosAnexos(e);
  const box = el("div", "notice notice-oferta-anexos");
  const texto = el("p", "", v.texto);
  const resultado = el("p", "hint"); resultado.setAttribute("role", "status");
  const assinar = el("button", "btn btn-primary btn-small", v.assinar); assinar.type = "button";
  assinar.addEventListener("click", () => {
    void window.meuBot.contaAbrirConsole(v.caminho)
      .then(() => { resultado.textContent = "O Marketplace abriu no navegador. Assim que o pagamento for confirmado, o clipe libera aqui."; esperarCompra(); })
      .catch((err: unknown) => { resultado.textContent = `Não consegui abrir o Marketplace: ${ipcErrorText(err)}`; });
  });
  const conferir = el("button", "btn btn-ghost btn-small", "Já assinei: conferir"); conferir.type = "button";
  conferir.addEventListener("click", () => {
    conferir.disabled = true; resultado.textContent = "Conferindo a sua conta…";
    void conferirCompra().then((ok) => { resultado.textContent = ok ? "" : "A assinatura ainda não chegou à sua conta. Se você acabou de pagar, espere um minuto e confira de novo."; })
      .finally(() => { conferir.disabled = false; });
  });
  const acoes = el("div", "notice-actions"); acoes.append(assinar, conferir);
  box.append(el("strong", "", v.titulo), texto, acoes, resultado);
  tab.messagesEl.appendChild(box);
  cartoes.set(tab.id, box);
  ctx.scrollToBottom(tab, false);
}

/** Relê a conta; liberou, os cartões abertos viram o aviso de pronto. */
async function conferirCompra(): Promise<boolean> {
  try { estado = await window.meuBot.anexosConferir(); } catch { return false; }
  pintarAnexos();
  if (estado.liberado) liberou();
  return estado.liberado;
}

function liberou(): void {
  if (espera !== null) { clearInterval(espera); espera = null; }
  for (const box of cartoes.values()) {
    if (!box.isConnected) continue;
    box.replaceChildren(el("strong", "", "Anexos liberados"), el("p", "", "Toque no clipe, ao lado do Novo, ou arraste arquivos para a caixa."));
  }
  cartoes.clear();
}

/** Depois do "Assinar": confere a conta a cada 15 s por 10 min (e a cada volta do foco à janela, em `ligarAnexos`). */
function esperarCompra(): void {
  if (espera !== null) return;
  let vezes = 0;
  espera = window.setInterval(() => {
    if (++vezes > 40 || estado?.liberado === true) { if (espera !== null) clearInterval(espera); espera = null; return; }
    void conferirCompra();
  }, 15_000);
}

/** Arrastar arquivos para a caixa, com o adicional: realce enquanto passa e um chip por arquivo ao soltar. */
function ligarArrastar(caixa: HTMLElement): void {
  const trazArquivos = (ev: DragEvent): boolean => anexosAssumemOArrastar() && ev.dataTransfer?.types.includes("Files") === true;
  caixa.addEventListener("dragover", (ev) => {
    if (!trazArquivos(ev) || ev.dataTransfer === null) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = "copy";
    caixa.classList.add("soltando");
  });
  caixa.addEventListener("dragleave", (ev) => { if (!(ev.relatedTarget instanceof Node) || !caixa.contains(ev.relatedTarget)) caixa.classList.remove("soltando"); });
  caixa.addEventListener("drop", (ev) => {
    caixa.classList.remove("soltando");
    if (!trazArquivos(ev) || ev.dataTransfer === null) return;
    ev.preventDefault();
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
  // A conta ou a licença mudou (login, troca de conta, compra conferida por outra tela): o clipe relê.
  window.meuBot.on("conta:changed", () => { void lerEstado().then((e) => { if (e?.liberado === true) liberou(); }); });
  window.meuBot.on("license:changed", () => { void lerEstado(); });
  // Voltou do navegador depois de pagar: confere a conta, se há uma oferta esperando.
  window.addEventListener("focus", () => { if (espera !== null) void conferirCompra(); });
  void lerEstado();
}
