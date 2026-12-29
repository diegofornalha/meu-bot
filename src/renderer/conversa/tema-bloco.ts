/**
 * O bloco ```tema da resposta vira um cartão: a prévia do app com aquelas cores, o nome, se está em uso e o botão que cabe
 * agora ("Desfazer", "Usar"). O que mostrar em cada caso é do lib/tema-bloco-core.ts, a partir do estado que o
 * configuracoes/tema-personalizado.ts mantém; quem aplica o bloco da resposta é o main. Enquanto o estado não chega, nos
 * apps sem tema personalizado e para quem não tem o adicional com ele fora de venda, o bloco continua código.
 */
import type { TemaEstado } from "../../shared/ipc";
import { TOKENS_DO_TEMA, derivarTema, pedidoDoTexto, type PedidoDeTema, type Tema } from "../../shared/tema.js";
import { ctx } from "../app/ctx.js";
import { aoMudarTema, desfazerTema, estadoDoTema, usarPedido } from "../configuracoes/tema-personalizado.js";
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { blocoViraCartao, vistaDoBloco, type AcaoDoBloco } from "../lib/tema-bloco-core.js";

interface Cartao {
  pedido: PedidoDeTema; acao: AcaoDoBloco | null;
  previa: HTMLElement; amostra: HTMLElement; titulo: HTMLElement; selo: HTMLElement; resumo: HTMLElement; recado: HTMLElement; botao: HTMLButtonElement;
  /** O que o main recusou, enquanto o estado for o mesmo de quando recusou. */
  erro: { texto: string; em: TemaEstado | null } | null;
}
/** Os nós ficam os mesmos enquanto a bolha não é refeita: o foco do botão não se perde quando o tema muda. */
const cartoes = new WeakMap<HTMLElement, Cartao>();
const ROTULO: Readonly<Record<AcaoDoBloco, string>> = { usar: "Usar", desfazer: "Desfazer", modulos: "Ver em Módulos" };
const temasDe = (raiz: ParentNode): HTMLElement[] => [...raiz.querySelectorAll<HTMLElement>('.code-block[data-inteiro][data-lang="tema"]')];

function montar(bloco: HTMLElement): Cartao {
  const raiz = el("div", "tema-cartao"), corpo = el("div", "tema-cartao-corpo"), topo = el("div", "tema-cartao-topo");
  const previa = el("div", "tema-previa"), barra = el("span", "tema-previa-barra"), tela = el("span", "tema-previa-tela"), amostra = el("b", undefined, "Aa");
  previa.setAttribute("aria-hidden", "true");
  barra.append(el("i"), el("i"), el("i")); tela.append(amostra, el("i", "tema-previa-balao"), el("i", "tema-previa-destaque"));
  previa.append(barra, tela, icone("palette", 22));
  const titulo = el("b"), selo = el("span"), resumo = el("p"), recado = el("p", "tema-cartao-recado"), botao = el("button", "btn btn-ghost btn-small");
  botao.type = "button";
  topo.append(titulo, selo); corpo.append(topo, resumo, recado); raiz.append(previa, corpo, botao);
  const c: Cartao = { pedido: pedidoDoTexto(bloco.querySelector("pre")?.textContent ?? ""), acao: null, previa, amostra, titulo, selo, resumo, recado, botao, erro: null };
  // O segundo clique de um clique duplo cairia no botão já trocado: "Usar" viraria "Desfazer" na mesma hora.
  botao.addEventListener("click", (ev) => { if (ev.detail < 2) void agir(c); });
  for (const n of bloco.children) (n as HTMLElement).hidden = true;
  bloco.classList.add("tema-bloco"); bloco.append(raiz);
  return c;
}
function pintarPrevia(c: Cartao, t: Tema | null): void {
  c.previa.classList.toggle("sem-tema", t === null);
  if (t === null) return;
  const { tokens, fonte } = derivarTema(t);
  for (const nome of TOKENS_DO_TEMA) c.previa.style.setProperty(nome, tokens[nome]);
  c.amostra.style.fontFamily = fonte ?? "";
}
function pintar(c: Cartao, e: TemaEstado, aplicando: boolean): void {
  const v = vistaDoBloco(e, c.pedido, aplicando), erro = c.erro !== null && c.erro.em === e ? c.erro.texto : "";
  c.acao = v.acao;
  pintarPrevia(c, v.tema);
  c.titulo.textContent = v.titulo; c.resumo.textContent = v.resumo;
  c.selo.hidden = v.selo === null; c.selo.className = `pill ${v.selo?.classe ?? ""}`; c.selo.textContent = v.selo?.texto ?? "";
  c.recado.textContent = erro === "" ? v.recado : erro; c.recado.classList.toggle("bad", erro !== "");
  if (erro === "") c.recado.removeAttribute("role"); else c.recado.setAttribute("role", "alert");
  c.botao.hidden = v.acao === null;
  if (v.acao !== null) { c.botao.textContent = ROTULO[v.acao]; c.botao.setAttribute("aria-label", `${ROTULO[v.acao]}: ${v.titulo}`); }
}

/** "Usar" e "Desfazer": o main muda o tema e responde com o estado, que repinta todos os cartões da janela. */
async function agir(c: Cartao): Promise<void> {
  const { acao, pedido } = c;
  if (acao === "modulos") { ctx.abrirModulos(); return; }
  if (acao === null || pedido.acao === "nada") return;
  c.botao.disabled = true; c.erro = null;
  try { await (acao === "desfazer" ? desfazerTema() : usarPedido(pedido)); } catch (e) { c.erro = { texto: ipcErrorText(e), em: estadoDoTema() }; }
  c.botao.disabled = false; desenharTemas(document);
  // Desligado, o botão perdeu o foco: ele volta para quem segue no teclado, a não ser que a pessoa já esteja noutro lugar.
  if (document.activeElement === null || document.activeElement === document.body) c.botao.focus();
}

/**
 * Quando cada resposta em andamento mostrou o primeiro tema que vale, o que o main aplica sozinho: até ele entrar em uso,
 * ou passar este tempo (a licença da máquina pode precisar ser lida), o cartão diz "Aplicando…" em vez de oferecer "Usar".
 */
const chegouEm = new WeakMap<HTMLElement, number>();
const ESPERA_MS = 2500;
function estaAplicando(bloco: HTMLElement): boolean {
  const bolha = bloco.closest<HTMLElement>(".msg-assistant");
  if (bolha === null || temasDe(bolha).find((b) => pedidoDoTexto(b.querySelector("pre")?.textContent ?? "").acao !== "nada") !== bloco) return false;
  let em = chegouEm.get(bolha);
  if (em === undefined) {
    if (![...ctx.tabs.values()].some((t) => t.busy && t.currentAssistant === bolha)) return false;
    em = Date.now(); chegouEm.set(bolha, em);
    window.setTimeout(() => desenharTemas(bolha), ESPERA_MS);
  }
  return Date.now() - em < ESPERA_MS;
}

/** Os blocos ```tema de `raiz`, já dentro da bolha, viram cartões; os que já são só acompanham o tema de agora. */
export function desenharTemas(raiz: ParentNode): void {
  const e = estadoDoTema();
  if (e === null) return;
  for (const bloco of temasDe(raiz)) {
    let c = cartoes.get(bloco);
    if (c === undefined) { if (!blocoViraCartao(e)) continue; c = montar(bloco); cartoes.set(bloco, c); }
    pintar(c, e, estaAplicando(bloco));
  }
}
aoMudarTema(() => desenharTemas(document));
