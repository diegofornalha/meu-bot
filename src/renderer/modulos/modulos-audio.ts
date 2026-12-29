/**
 * A caixa que toca um áudio pedido pela página de um módulo (ação `audio`, modulos-pagina-core.ts › lerAcao).
 *
 * A página de um módulo pode rodar em outra máquina e não alcança os arquivos deste computador; o app lê o mp3 (só o
 * que `audioParaTocar` aceita) e o toca aqui, numa caixa por cima da janela. A página não recebe nada de volta.
 *
 * Dois botões: "Aprovado", quando a página mandou o pedido de aprovação (ele vai para a caixa do chat, e quem envia é a
 * pessoa), e "Fechar". Uma caixa por vez: um pedido novo fecha a anterior.
 */
import { el } from "../lib/dom.js";

export interface AudioDoModulo { rotulo: string; titulo: string; texto: string; nome: string; dados: Uint8Array | null }

let fecharAnterior: (() => void) | null = null;

export function abrirAudioDoModulo(a: AudioDoModulo, aprovar: (texto: string) => void): void {
  fecharAnterior?.();
  const dlg = el("dialog", "modulo-audio");
  dlg.setAttribute("aria-label", "Ouvir o áudio");
  const titulo = el("p", "modulo-audio-titulo", a.titulo !== "" ? a.titulo : a.nome);
  const botoes = el("div", "modulo-audio-botoes");
  const fechar = el("button", "btn btn-ghost btn-small", "Fechar"); fechar.type = "button";
  let url: string | null = null;
  let som: HTMLAudioElement | null = null;
  const fim = (): void => {
    if (fecharAnterior === fim) fecharAnterior = null;
    if (som !== null) { som.pause(); som.removeAttribute("src"); som.load(); }
    if (url !== null) { URL.revokeObjectURL(url); url = null; }
    if (dlg.open) dlg.close();
    dlg.remove();
  };
  dlg.append(el("h2", undefined, "Ouvir o áudio"), titulo);
  if (a.dados !== null) {
    // Cópia para um ArrayBuffer comum: o que chega do processo principal pode vir sobre um buffer compartilhado.
    url = URL.createObjectURL(new Blob([new Uint8Array(a.dados)], { type: "audio/mpeg" }));
    som = el("audio"); som.controls = true; som.autoplay = true; som.src = url;
    dlg.append(som, el("p", "hint", a.nome));
  } else {
    dlg.append(el("p", "hint bad-hint", "Não achei esse áudio neste computador. O app só toca mp3 que está na sua pasta pessoal, fora de pastas ocultas."));
  }
  if (a.texto !== "" && a.dados !== null) {
    const ok = el("button", "btn btn-primary btn-small", "Aprovado"); ok.type = "button";
    ok.title = `Põe o pedido de aprovação na caixa do chat (página ${a.rotulo}); você revisa e envia`;
    ok.addEventListener("click", () => { fim(); aprovar(a.texto); });
    botoes.append(el("p", "hint", "Aprovado põe o pedido na caixa do chat: é só enviar."), fechar, ok);
  } else botoes.append(fechar);
  dlg.append(botoes);
  fechar.addEventListener("click", fim);
  // Esc e o clique fora da caixa fecham (o clique no véu chega com o próprio <dialog> como alvo).
  dlg.addEventListener("cancel", (ev) => { ev.preventDefault(); fim(); });
  dlg.addEventListener("click", (ev) => { if (ev.target === dlg) fim(); });
  document.body.append(dlg);
  fecharAnterior = fim;
  dlg.showModal();
}
