import { byId as $, el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { acessoDoLink, avisoDaTrocaDeAcesso, chaveDaPonte, linhaDaPonte, PONTE_INDISPONIVEL, SEGMENTOS_DE_ACESSO, type PonteEstado } from "../../shared/ponte-local.js";
import { ctx } from "../app/ctx.js";
import { registrarFonte } from "../tutoriais/fontes.js";
import { registrarPassos } from "../tutoriais/passos.js";
import { TUTORIAIS } from "../lib/tutoriais.js";

// ---- Ponte local (ficha `ponteLocal`): a linha "Este computador" do grupo Agente. O Claude roda na máquina remota do
// app e, com a ponte ligada, trabalha numa pasta deste computador, e só nela. Aqui: escolher a pasta, ligar e desligar
// (o interruptor da linha) e trocar o nível de acesso (o seletor de dois segmentos, abaixo dela).
// O texto de cada estado é puro (shared/ponte-local.ts); o trabalho é do main (src/main/ponte-local).

const linha = $<HTMLDivElement>("ponte-line");
const texto = $<HTMLSpanElement>("ponte-line-text");
const btnPasta = $<HTMLButtonElement>("ponte-line-pasta");
const btn = $<HTMLButtonElement>("ponte-line-btn");
const escolherLinha = $<HTMLDivElement>("ponte-escolher");
const chave = $<HTMLButtonElement>("ponte-line-chave");
const nota = $<HTMLDivElement>("ponte-line-nota");
const notaTexto = $<HTMLSpanElement>("ponte-line-nota-texto");
const btnAjustes = $<HTMLButtonElement>("ponte-line-ajustes");
const acessoLinha = $<HTMLDivElement>("ponte-acesso");
const acessoTexto = $<HTMLSpanElement>("ponte-acesso-texto");
const acessoPastaLinha = $<HTMLDivElement>("ponte-acesso-pasta-linha");
/** Os dois segmentos do seletor de acesso, com o nível que cada um pede. */
const segmentos = SEGMENTOS_DE_ACESSO.map((seg) => ({ ...seg, bt: $<HTMLButtonElement>(`ponte-acesso-${seg.nivel}`) }));

let estado: PonteEstado = PONTE_INDISPONIVEL;
/** O main já disse o estado uma vez: antes disso o guia não sabe se a ponte existe aqui (tutorial 19 "verificando"). */
let consultado = false;
let pedindo = false;
/** Recusa da última escolha de pasta (ou erro de um pedido): fica à vista até a próxima ação. */
let recado: string | null = null;

function pintar(): void {
  const l = linhaDaPonte(estado);
  linha.hidden = !l.visivel;
  acessoLinha.hidden = !l.visivel || l.acesso === null;
  if (l.acesso !== null) {
    acessoLinha.title = l.acesso.dica;
    for (const seg of segmentos) { seg.bt.setAttribute("aria-pressed", String(seg.nivel === l.acesso.nivel)); seg.bt.disabled = pedindo; }
    // Com acesso completo o nome da pasta sai da vista, mas "Escolher pasta" fica quando a linha pede (a ponte que
    // não ligou): sem ele não haveria como trocar a pasta.
    acessoPastaLinha.hidden = !l.acesso.mostrarPasta && !l.trocarPasta;
    acessoTexto.hidden = !l.acesso.mostrarPasta;
    acessoTexto.textContent = l.acesso.pasta;
  }
  if (!l.visivel) { nota.hidden = true; escolherLinha.hidden = true; return; }
  // "alerta" (acesso completo ligado) conta como pronta no resumo do grupo (classe `on`) e fica com o nome em negrito.
  linha.className = `wa-line cl-line ponte-line ${l.tom === "alerta" ? "on alerta" : l.tom}`;
  linha.title = l.dica;
  texto.textContent = l.texto;
  // Sem pasta, o botão "Escolher pasta" (na linha de baixo); com pasta, o interruptor. Ele só muda de posição quando
  // o main responde (`pedindo` o deixa parado no meio do pedido), para nunca mostrar ligado o que ainda não ligou.
  const pos = chaveDaPonte(l);
  escolherLinha.hidden = l.botao === null || pos !== null;
  if (l.botao !== null && pos === null) { btn.textContent = pedindo ? "…" : l.botao.rotulo; btn.disabled = pedindo || l.botao.desligado; }
  chave.hidden = pos === null;
  if (pos !== null) { chave.setAttribute("aria-checked", String(pos.ligada)); chave.setAttribute("aria-label", pos.rotulo); chave.title = pos.rotulo; chave.disabled = pedindo; chave.setAttribute("aria-busy", String(pedindo)); }
  btnPasta.hidden = !l.trocarPasta;
  btnPasta.disabled = pedindo;
  // O que não ligou (e o que a pessoa faz) e a recusa de uma pasta ficam escritos abaixo da linha, não só na dica.
  const dito = recado ?? (estado.erro !== null ? `${estado.erro.motivo} ${estado.erro.oQueFazer}` : null);
  nota.hidden = dito === null;
  notaTexto.textContent = dito ?? "";
  btnAjustes.hidden = !(recado === null && estado.erro !== null && estado.erro.tcc);
}

// ---- passos 2 e 3 do tutorial 19 ("Este computador"): os mesmos pedidos da linha da lateral, dentro do guia ----
const guiaPasta = (() => {
  const box = el("div", "guide-login");
  const status = el("p", "hint");
  const escolherBtn = el("button", "btn btn-primary btn-small", "Escolher pasta"); escolherBtn.type = "button";
  const actions = el("div", "actions"); actions.append(escolherBtn);
  box.append(status, actions);
  escolherBtn.addEventListener("click", () => { void escolher(); });
  return { box, status, escolherBtn };
})();
const guiaLigar = (() => {
  const box = el("div", "guide-login");
  const status = el("p", "hint");
  const ligarBtn = el("button", "btn btn-primary btn-small", "Ligar"); ligarBtn.type = "button";
  const ajustesBtn = el("button", "btn btn-ghost btn-small", "abrir os Ajustes"); ajustesBtn.type = "button";
  const actions = el("div", "actions"); actions.append(ligarBtn, ajustesBtn);
  box.append(status, actions);
  ligarBtn.addEventListener("click", () => { void pedir(() => window.meuBot.ponteLigar()); });
  ajustesBtn.addEventListener("click", () => { void window.meuBot.ponteAbrirAjustes().catch(() => undefined); });
  return { box, status, ligarBtn, ajustesBtn };
})();
// ---- passo 2 do tutorial 20 ("Acesso completo"): liga o acesso completo com a explicação ao lado (o seletor da lateral e o link do chat pedem a mesma confirmação, no main) ----
const guiaCompleto = (() => {
  const box = el("div", "guide-login");
  const status = el("p", "hint");
  const ligarBtn = el("button", "btn btn-primary btn-small", "Ligar o acesso completo"); ligarBtn.type = "button";
  const actions = el("div", "actions"); actions.append(ligarBtn);
  box.append(status, actions);
  ligarBtn.addEventListener("click", () => { void pedir(() => window.meuBot.ponteDefinirAcesso("completo")); });
  return { box, status, ligarBtn };
})();
function pintarGuia(): void {
  const completo = estado.acesso === "completo";
  guiaCompleto.status.textContent = recado ?? (estado.pasta === null ? "Escolha a pasta primeiro (tutorial 19)." : estado.fase === "subindo" ? "Ligando…" : completo && estado.fase === "ligada" ? "O acesso completo está ligado." : completo ? "O acesso completo está escolhido, mas \"Este computador\" está desligado: ligue na lateral." : "O Claude alcança só a pasta.");
  guiaCompleto.ligarBtn.hidden = completo || estado.pasta === null;
  guiaCompleto.ligarBtn.disabled = pedindo;
  const l = linhaDaPonte(estado);
  guiaPasta.status.textContent = recado ?? (estado.pasta === null ? "Nenhuma pasta escolhida ainda." : `Pasta escolhida: ${estado.pasta}`);
  guiaPasta.escolherBtn.textContent = estado.pasta === null ? "Escolher pasta" : "Escolher outra pasta";
  guiaPasta.escolherBtn.disabled = pedindo;
  guiaPasta.escolherBtn.classList.toggle("pulse", estado.pasta === null && !pedindo);
  const podeLigar = estado.pasta !== null && (estado.fase === "desligada" || estado.fase === "erro");
  guiaLigar.status.textContent = recado ?? (estado.erro !== null ? `${estado.erro.motivo} ${estado.erro.oQueFazer}` : estado.fase === "subindo" && estado.detalhe !== "" ? `${l.texto} · ${estado.detalhe}` : estado.fase === "ligada" ? "Este computador está ligado." : estado.fase === "desligada" ? "Este computador está desligado." : l.texto);
  guiaLigar.ligarBtn.hidden = !podeLigar;
  guiaLigar.ligarBtn.textContent = pedindo ? "…" : estado.fase === "erro" ? "Tentar de novo" : "Ligar";
  guiaLigar.ligarBtn.disabled = pedindo;
  guiaLigar.ligarBtn.classList.toggle("pulse", podeLigar && !pedindo);
  guiaLigar.ajustesBtn.hidden = !(recado === null && estado.erro !== null && estado.erro.tcc);
}
/** O estado mudou: a linha da lateral, os passos do guia e a lista de tutoriais acompanham. */
function pintarTudo(): void {
  pintar(); pintarGuia();
  if (ctx.tutorialsReady) ctx.paintGuide();
}

/**
 * A fonte `ponte` do guia e os corpos dos passos; o renderer.ts chama uma vez, na montagem da janela (antes de as
 * capacidades chegarem: até lá `ponteLocalPedida` é false e o tutorial fica escondido, como nos apps sem a ponte).
 */
export function ligarPonteLocal(): void {
  registrarFonte("ponte", () => ({
    known: !ctx.caps.ponteLocalPedida || consultado,
    dados: { ponte: { possivel: !ctx.caps.ponteLocalPedida ? false : consultado ? estado.disponivel : null, pasta: estado.pasta, ligada: estado.fase === "ligada", completo: estado.acesso === "completo" } },
  }));
  registrarPassos({
    "ponte-pasta": (txt) => { txt.append(guiaPasta.box); pintarGuia(); },
    "ponte-ligar": (txt) => { txt.append(guiaLigar.box); pintarGuia(); },
    "ponte-completo": (txt) => { txt.append(guiaCompleto.box); pintarGuia(); },
  });
}

async function pedir(fn: () => Promise<PonteEstado>): Promise<void> {
  if (pedindo) return;
  pedindo = true; recado = null; pintarTudo();
  try { estado = await fn(); } catch (e) { recado = ipcErrorText(e); } finally { pedindo = false; consultado = true; pintarTudo(); }
}

const escolher = (): Promise<void> => pedir(async () => { const r = await window.meuBot.ponteEscolherPasta(); recado = r.recusa; return r.estado; });

/**
 * Clique num link do chat: se é o link de trocar o nível de acesso (o Claude o oferece quando a pessoa pede) e este
 * app tem a ponte, pede a troca e devolve true (o link não abre). O acesso completo passa pela confirmação do sistema,
 * como pelo tutorial 20; sem pasta escolhida o main não troca nada, e o aviso diz o que falta.
 */
export function trocarAcessoPeloLink(url: string): boolean {
  const nivel = acessoDoLink(url);
  if (nivel === null || !ctx.caps.ponteLocalPedida) return false;
  const tab = ctx.active();
  if (estado.pasta === null) { if (tab !== null) ctx.addNotice(tab, "Escolha primeiro a pasta em \"Este computador\", na lateral.", "warn"); return true; }
  void pedir(() => window.meuBot.ponteDefinirAcesso(nivel)).then(() => {
    const t = ctx.active(); if (t === null) return;
    if (recado !== null) ctx.addNotice(t, recado, "warn");
    else { const a = avisoDaTrocaDeAcesso(nivel, estado.acesso); ctx.addNotice(t, a.texto, a.tom); }
  });
  return true;
}

/** Liga os botões e pede o estado; chamado quando as capacidades da janela chegam. Sem a ponte na ficha não faz nada. */
export function iniciarPonteLocal(): void {
  if (!ctx.caps.ponteLocalPedida) { linha.hidden = true; nota.hidden = true; escolherLinha.hidden = true; acessoLinha.hidden = true; return; }
  window.meuBot.on("ponte:estado", (e) => { estado = e; consultado = true; pintarTudo(); });
  btn.addEventListener("click", () => { void escolher(); });
  // O interruptor pede o contrário do que a linha mostra agora (a posição vem do estado, não do clique).
  chave.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const pos = chaveDaPonte(linhaDaPonte(estado));
    if (pos !== null) void pedir(() => (pos.ligada ? window.meuBot.ponteDesligar() : window.meuBot.ponteLigar()));
  });
  btnPasta.addEventListener("click", (ev) => { ev.stopPropagation(); void escolher(); });
  // O seletor de acesso: "Só a pasta" vale no clique; "Acesso completo" abre a confirmação do sistema (no main, com
  // Cancelar de padrão) e só troca se a pessoa confirmar. O segmento que já vale não pede nada.
  for (const seg of segmentos) {
    seg.bt.textContent = seg.rotulo; seg.bt.title = seg.dica;
    seg.bt.addEventListener("click", () => { if (estado.acesso !== seg.nivel) void pedir(() => window.meuBot.ponteDefinirAcesso(seg.nivel)); });
  }
  btnAjustes.addEventListener("click", (ev) => { ev.stopPropagation(); void window.meuBot.ponteAbrirAjustes().catch(() => undefined); });
  // A explicação mora nos tutoriais 19 ("Este computador") e 20 ("Acesso completo"): o clique na linha abre o guia, em vez de despejar o texto na lateral.
  // Onde a ponte ainda não existe (Windows), o tutorial ofereceria "Escolher pasta" e o botão só diria que não há ponte:
  // o clique escreve o porquê abaixo da linha, e mais nada.
  linha.addEventListener("click", () => { if (estado.soNoMac) { recado = linhaDaPonte(estado).dica; pintar(); return; } recado = null; pintar(); const t = TUTORIAIS.find((x) => x.id === (estado.acesso === "completo" ? "acesso-completo" : "este-computador")); if (t !== undefined) { ctx.tutNext = false; ctx.openGuide(t); } });
  // A licença chegou ou mudou (o portão do add-on abriu): pergunta de novo, que é quando o main religa a ponte lembrada.
  window.meuBot.on("license:changed", () => { void window.meuBot.ponteEstado().then((e) => { estado = e; consultado = true; pintarTudo(); }).catch(() => undefined); });
  void pedir(() => window.meuBot.ponteEstado());
}
