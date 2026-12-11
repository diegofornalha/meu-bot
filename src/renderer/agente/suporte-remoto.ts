import { ctx } from "../app/ctx.js";
import { byId as $, el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { avisoDoSuporte, ehLinkDoSuporte, ONDE_DESLIGAR_SUPORTE, SUPORTE_DESLIGADO, suporteNasConfiguracoes, type SuporteRemotoEstado } from "../../shared/suporte-remoto.js";

// ---- "Permitir suporte" (suporte remoto), lado da janela. O estado e o botão moram em Configurações › Suporte (nada
// flutua sobre a tela: atrapalhava a leitura); com o suporte ligado, o botão Configurações ganha um ponto, e cada
// mudança (ligou, não ligou, desligou) entra como aviso na conversa, no molde da troca de acesso do Este computador.
// O link que o Claude oferece no chat quando a pessoa escreve "permitir suporte" pede o mesmo ao main, que abre a
// confirmação (src/main/suporte-remoto).

const corpo = $<HTMLElement>("suporte-remoto-body");
let estado: SuporteRemotoEstado = SUPORTE_DESLIGADO;
let ocupado = false;

/** O suporte chega pela máquina da janela: sem máquina remota (janela local, sem janela) não há o que ligar. */
export const suporteRemotoPossivel = (): boolean => ctx.windowHost !== "" && ctx.windowHost !== "local";

/** O bloco de Configurações › Suporte. Devolve se esta janela o mostra (a seção aparece por ele ou pelo suporte da máquina). */
export function pintarSuporteRemoto(): boolean {
  corpo.replaceChildren();
  corpo.hidden = !suporteRemotoPossivel();
  if (corpo.hidden) return false;
  const v = suporteNasConfiguracoes(estado);
  const botao = el("button", "btn btn-small", v.botao);
  botao.type = "button";
  botao.disabled = ocupado;
  botao.addEventListener("click", () => { void pedir(v.acao === "ligar" ? () => window.meuBot.suporteRemotoLigar() : () => window.meuBot.suporteRemotoDesligar()); });
  const linha = el("div", "suporte-remoto-linha");
  linha.append(el("p", v.erro ? "hint bad" : "hint", v.texto), botao);
  corpo.append(el("h4", "suporte-remoto-titulo", "Permitir suporte"), linha);
  return true;
}

function pintar(): void {
  const ligado = estado.fase === "ligado";
  ctx.settingsBtn.classList.toggle("suporte-ligado", ligado);
  ctx.settingsBtn.title = ligado ? `Suporte conectado. Para desligar: ${ONDE_DESLIGAR_SUPORTE}.` : "";
  if (ctx.dialog.open) pintarSuporteRemoto();
}

function receber(e: SuporteRemotoEstado): void {
  const aviso = avisoDoSuporte(estado.fase, e);
  estado = e;
  pintar();
  const tab = ctx.active();
  if (aviso !== null && tab !== null) ctx.addNotice(tab, aviso.texto, aviso.tom);
}

async function pedir(fn: () => Promise<SuporteRemotoEstado>): Promise<void> {
  ocupado = true; pintar();
  try { receber(await fn()); }
  catch (e) { receber({ fase: "erro", desde: null, erro: `O suporte não ligou: ${ipcErrorText(e)}` }); }
  finally { ocupado = false; pintar(); }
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
  // Também muda por fora desta janela (menu Ajuda, outra janela, o app desligando): o main avisa todas.
  window.meuBot.on("suporte-remoto:estado", (e) => receber(e));
  void window.meuBot.suporteRemotoEstado().then((e) => { estado = e; pintar(); }).catch(() => undefined);
}
