import { byId as $ } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { linhaDaPonte, PONTE_INDISPONIVEL, type PonteEstado } from "../../shared/ponte-local.js";
import { ctx } from "../app/ctx.js";

// ---- Ponte local (ficha `ponteLocal`): a linha "Este computador" do grupo Agente. O Claude roda na máquina remota do
// app e, com a ponte ligada, trabalha numa pasta deste computador, e só nela. Aqui: escolher a pasta, ligar e desligar.
// O texto de cada estado é puro (shared/ponte-local.ts); o trabalho é do main (src/main/ponte-local).

const linha = $<HTMLDivElement>("ponte-line");
const texto = $<HTMLSpanElement>("ponte-line-text");
const btnPasta = $<HTMLButtonElement>("ponte-line-pasta");
const btn = $<HTMLButtonElement>("ponte-line-btn");
const nota = $<HTMLDivElement>("ponte-line-nota");
const notaTexto = $<HTMLSpanElement>("ponte-line-nota-texto");
const btnAjustes = $<HTMLButtonElement>("ponte-line-ajustes");

let estado: PonteEstado = PONTE_INDISPONIVEL;
let pedindo = false;
/** Recusa da última escolha de pasta (ou erro de um pedido): fica à vista até a próxima ação. */
let recado: string | null = null;
/** A pessoa abriu a explicação da linha (clique nela). */
let aberta = false;

function pintar(): void {
  const l = linhaDaPonte(estado);
  linha.hidden = !l.visivel;
  if (!l.visivel) { nota.hidden = true; return; }
  linha.className = `wa-line cl-line ponte-line ${l.tom}`;
  linha.title = l.dica;
  texto.textContent = l.texto;
  btn.hidden = l.botao === null;
  if (l.botao !== null) { btn.textContent = pedindo ? "…" : l.botao.rotulo; btn.dataset.acao = l.botao.acao; btn.disabled = pedindo || l.botao.desligado; }
  btnPasta.hidden = !l.trocarPasta;
  btnPasta.disabled = pedindo;
  // O que não ligou (e o que a pessoa faz) e a recusa de uma pasta ficam escritos abaixo da linha, não só na dica.
  const dito = recado ?? (estado.erro !== null ? `${estado.erro.motivo} ${estado.erro.oQueFazer}` : aberta ? l.dica : null);
  nota.hidden = dito === null;
  notaTexto.textContent = dito ?? "";
  btnAjustes.hidden = !(recado === null && estado.erro !== null && estado.erro.tcc);
}

async function pedir(fn: () => Promise<PonteEstado>): Promise<void> {
  if (pedindo) return;
  pedindo = true; recado = null; pintar();
  try { estado = await fn(); } catch (e) { recado = ipcErrorText(e); } finally { pedindo = false; pintar(); }
}

const escolher = (): Promise<void> => pedir(async () => { const r = await window.meuBot.ponteEscolherPasta(); recado = r.recusa; return r.estado; });

/** Liga os botões e pede o estado; chamado quando as capacidades da janela chegam. Sem a ponte na ficha não faz nada. */
export function iniciarPonteLocal(): void {
  if (!ctx.caps.ponteLocalPedida) { linha.hidden = true; nota.hidden = true; return; }
  window.meuBot.on("ponte:estado", (e) => { estado = e; pintar(); });
  btn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const acao = btn.dataset.acao;
    if (acao === "escolher") void escolher();
    else if (acao === "ligar") void pedir(() => window.meuBot.ponteLigar());
    else if (acao === "desligar") void pedir(() => window.meuBot.ponteDesligar());
  });
  btnPasta.addEventListener("click", (ev) => { ev.stopPropagation(); void escolher(); });
  btnAjustes.addEventListener("click", (ev) => { ev.stopPropagation(); void window.meuBot.ponteAbrirAjustes().catch(() => undefined); });
  linha.addEventListener("click", () => { aberta = !aberta; recado = null; pintar(); });
  // A licença chegou ou mudou (o portão do add-on abriu): pergunta de novo, que é quando o main religa a ponte lembrada.
  window.meuBot.on("license:changed", () => { void window.meuBot.ponteEstado().then((e) => { estado = e; pintar(); }).catch(() => undefined); });
  void pedir(() => window.meuBot.ponteEstado());
}
