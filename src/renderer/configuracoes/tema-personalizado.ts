/**
 * O tema personalizado (módulo Tema pelo chat, add-on meu-bot-tema) na janela: o estado, que o cartão da página Módulos
 * e os da conversa (conversa/tema-bloco.ts) também leem, a opção "Personalizado" e o cartão "Tema personalizado" de
 * Configurações › Aparência, que nasce quando o módulo é ligado nesta máquina. O que mostrar em cada caso é do
 * lib/tema-personalizado-core.ts; quem confere o adicional, guarda o tema e pinta as janelas é o main (src/main/tema/).
 */
import type { ModuloAssinarResultado, TemaEstado, TemaPedido } from "../../shared/ipc";
import { CORES_DO_TEMA, FONTES_DO_TEMA, NOME_MAX, ROTULO_DA_COR, ROTULO_DA_FONTE, corValida, textoDoTema, type CorDoTema, type FonteDoTema, type PedidoQueVale, type TemaParcial } from "../../shared/tema.js";
import { ctx } from "../app/ctx.js";
import { preencherChat } from "../conversa/ponte-chat.js";
import { byId as $, el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { leiturasEmOrdem } from "../lib/leitura-mais-nova.js";
import { aposMudanca, lerColado, pedidoDaMudanca, somarPedidos, vistaDoTema, type VistaDoTema } from "../lib/tema-personalizado-core.js";
import { cartaoDeLinhas } from "./pecas-config.js";

/* ---------- O estado ---------- */
let estado: TemaEstado | null = null;
const ouvintes: (() => void)[] = [];
/** O estado lido por último (null = ainda não chegou, ou este app não muda de tema). */
export const estadoDoTema = (): TemaEstado | null => estado;
/** O cartão da página Módulos, os da conversa e os terminais abertos acompanham: compra conferida, módulo ligado, tema trocado. */
export function aoMudarTema(fn: () => void): void { ouvintes.push(fn); }

const leituras = leiturasEmOrdem();
/** Mudança à espera de o main terminar a anterior: arrastar o seletor de cor manda dezenas. */
let fila: TemaPedido | null = null;
let mandando = false;
/** Toda resposta do main é o estado inteiro: só a da pergunta mais nova pinta, e nenhuma com uma mudança ainda na fila. */
async function perguntar(pergunta: () => Promise<TemaEstado>): Promise<TemaEstado> {
  const aindaAMaisNova = leituras.comecar();
  const e = await pergunta();
  if (aindaAMaisNova() && fila === null) { estado = e; pintar(); for (const fn of ouvintes) fn(); }
  return e;
}
/** Lê o estado de novo (sem reler a conta na API); `fresco` relê a licença da máquina agora. */
export async function relerTema(fresco = false): Promise<void> { try { await perguntar(() => window.meuBot.temaEstado(fresco)); } catch { /* sem resposta: fica o último */ } }
/** "Já assinei: conferir" e a espera do pagamento: relê a conta na API. */
export const conferirTema = (): Promise<TemaEstado> => perguntar(() => window.meuBot.temaConferir());
export const assinarTema = (): Promise<ModuloAssinarResultado> => window.meuBot.temaAssinar();
/** Quem liga e desliga é o módulo, pela ficha dele (modulos-page.ts); a página Módulos pede a função. */
export const mudarTema = async (): Promise<void> => undefined;

/** Mostra a mudança na hora e a manda, uma por vez; o que chega enquanto o main trabalha vira um pedido só. */
async function mudar(parcial: TemaParcial, gesto?: number): Promise<void> {
  if (estado === null) return;
  fila = somarPedidos(fila, pedidoDaMudanca(estado, parcial, gesto));
  estado = aposMudanca(estado, parcial);
  dizer(""); pintar();
  if (mandando) return;
  mandando = true;
  try { while (fila !== null) { const pedido: TemaPedido = fila; fila = null; await perguntar(() => window.meuBot.temaDefinir(pedido)); } }
  catch (e) { fila = null; dizer(ipcErrorText(e), true); void relerTema(); }
  finally { mandando = false; }
}
/** "Personalizado" e "Voltar ao padrão" (o main responde com as janelas já pintadas). */
export async function usarTema(usar: boolean): Promise<void> { await pedir(() => window.meuBot.temaUsar(usar)); }
async function pedir(pedido: () => Promise<TemaEstado>): Promise<void> {
  dizer("");
  try { await perguntar(pedido); } catch (e) { dizer(ipcErrorText(e), true); }
}
/** "Usar" e "Desfazer" do cartão da conversa. Vão só os campos do bloco, como quando o agente o manda; o erro sai para quem chamou, que o mostra no cartão. */
export const usarPedido = (p: PedidoQueVale): Promise<TemaEstado> => perguntar(() => (p.acao === "padrao" ? window.meuBot.temaUsar(false) : window.meuBot.temaDefinir({ parcial: p.parcial })));
export const desfazerTema = (): Promise<TemaEstado> => perguntar(() => window.meuBot.temaDesfazer());

/* ---------- A tela ---------- */
interface Campos {
  raiz: HTMLElement; selo: HTMLElement; frase: HTMLElement; ajustes: HTMLElement; recado: HTMLElement;
  nome: HTMLInputElement; cores: Record<CorDoTema, { cor: HTMLInputElement; codigo: HTMLInputElement }>;
  contraste: HTMLInputElement; porcento: HTMLElement; fontes: Map<FonteDoTema, HTMLButtonElement>;
  desfazer: HTMLButtonElement; voltar: HTMLButtonElement;
}
/** Os campos ficam os mesmos enquanto o cartão está na tela: trocar o nó fecharia o seletor de cor no meio do arrasto. */
let campos: Campos | null = null;

/** Um gesto (arrastar a cor ou o contraste) manda muitas mudanças com o mesmo número: o Desfazer volta de uma vez. */
let gesto: { campo: string; n: number } | null = null;
const noGesto = (campo: string): number => { if (gesto?.campo !== campo) gesto = { campo, n: Date.now() }; return gesto.n; };
const fimDoGesto = (): void => { if (gesto !== null) { gesto = null; pintar(); } };

function dizer(texto: string, ruim = false): void {
  if (campos === null) { ctx.settingsError.textContent = texto; ctx.settingsError.hidden = texto === ""; return; }
  campos.recado.textContent = texto;
  campos.recado.classList.toggle("bad", ruim);
}
const botao = (texto: string, classe: string, fazer: () => void): HTMLButtonElement => { const b = el("button", `btn ${classe} btn-small`, texto); b.type = "button"; b.addEventListener("click", fazer); return b; };
/** Uma linha de ajuste: o nome à esquerda e o controle à direita, como as do index.html. */
function linha(rotulo: string, controle: HTMLElement): HTMLElement {
  const raiz = el("div", "cfg-ajuste"), topo = el("div", "cfg-ajuste-topo");
  topo.append(el("span", "cfg-ajuste-titulo", rotulo), controle);
  raiz.append(topo);
  return raiz;
}
/** Enter termina a edição do campo. As Configurações são um formulário: sem isto, ele as salvaria e fecharia. */
const enterTermina = (i: HTMLInputElement): void => i.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); i.blur(); } });
/** Campo de texto que só vale ao terminar: Enter ou sair dele. */
function campoDeTexto(rotulo: string, maximo: number, classe: string, aoTerminar: (texto: string) => void): HTMLInputElement {
  const i = el("input", classe); i.type = "text"; i.maxLength = maximo; i.spellcheck = false; i.setAttribute("aria-label", rotulo);
  enterTermina(i);
  i.addEventListener("change", () => aoTerminar(i.value.trim()));
  return i;
}

function montarCampos(): Campos {
  const selo = el("span", "pill");
  const { raiz, corpo } = cartaoDeLinhas("Tema personalizado", [selo]);
  const nome = campoDeTexto("Nome do tema", NOME_MAX, "tema-nome", (t) => { if (t === "") pintar(); else void mudar({ nome: t }); });
  corpo.append(linha("Nome", nome));

  const cores = {} as Campos["cores"];
  for (const campo of CORES_DO_TEMA) {
    const rotulo = ROTULO_DA_COR[campo], par = el("span", "tema-cor");
    const cor = el("input"); cor.type = "color"; cor.setAttribute("aria-label", rotulo);
    cor.addEventListener("input", () => { void mudar({ [campo]: cor.value }, noGesto(campo)); });
    for (const fim of ["change", "blur"]) cor.addEventListener(fim, fimDoGesto);
    const codigo = campoDeTexto(`${rotulo}: código da cor`, 7, "mono", (t) => {
      const v = corValida(t);
      if (v === null) { codigo.value = estado === null ? "" : vistaDoTema(estado).tema[campo]; dizer("Use uma cor no formato #rrggbb.", true); return; }
      void mudar({ [campo]: v });
    });
    par.append(cor, codigo);
    cores[campo] = { cor, codigo };
    corpo.append(linha(rotulo, par));
  }

  const contraste = el("input"); contraste.type = "range"; contraste.min = "0"; contraste.max = "100"; contraste.setAttribute("aria-label", "Contraste");
  enterTermina(contraste);
  contraste.addEventListener("input", () => { void mudar({ contraste: Number(contraste.value) / 100 }, noGesto("contraste")); });
  for (const fim of ["change", "blur"]) contraste.addEventListener(fim, fimDoGesto);
  const porcento = el("span", "cfg-contagem"), faixa = el("span", "tema-contraste");
  faixa.append(contraste, porcento);
  corpo.append(linha("Contraste", faixa));

  const fontes = new Map<FonteDoTema, HTMLButtonElement>(), grupo = el("div", "segmentos");
  grupo.setAttribute("role", "group"); grupo.setAttribute("aria-label", "Fonte");
  for (const f of FONTES_DO_TEMA) {
    const b = el("button", "", ROTULO_DA_FONTE[f]); b.type = "button";
    b.addEventListener("click", () => { void mudar({ fonte: f }); });
    fontes.set(f, b); grupo.append(b);
  }
  corpo.append(linha("Fonte", grupo));

  const colar = el("div", "tema-colar"); colar.hidden = true;
  const texto = el("textarea", "mono"); texto.rows = 3; texto.spellcheck = false; texto.setAttribute("aria-label", "Tema para colar");
  texto.placeholder = '{"nome":"Rosa claro","destaque":"#d6336c","fundo":"#fff5f8"}';
  const fecharColar = (): void => { colar.hidden = true; texto.value = ""; };
  const usarColado = (): void => {
    const c = lerColado(texto.value);
    if (c.acao === "nada") { dizer(c.aviso, true); return; }
    fecharColar();
    if (c.acao === "padrao") { void usarTema(false); return; }
    void mudar(c.parcial);
    if (c.aviso !== "") dizer(c.aviso);
  };
  const acoesDeColar = el("div", "cfg-acoes");
  acoesDeColar.append(botao("Usar este tema", "btn-primary", usarColado), botao("Cancelar", "btn-ghost", () => { fecharColar(); dizer(""); }));
  colar.append(texto, acoesDeColar);

  const desfazer = botao("Desfazer", "btn-ghost", () => { void pedir(() => window.meuBot.temaDesfazer()); });
  const copiar = botao("Copiar tema", "btn-ghost", () => {
    const depois = (t: string): void => { copiar.textContent = t; window.setTimeout(() => { copiar.textContent = "Copiar tema"; }, 1500); };
    void navigator.clipboard.writeText(textoDoTema(vistaDoTema(estado).tema)).then(() => depois("Copiado"), () => depois("Não consegui copiar"));
  });
  const abrirColar = botao("Colar tema", "btn-ghost", () => { colar.hidden = false; texto.focus(); });
  const voltar = botao("Voltar ao padrão", "btn-ghost", () => { void usarTema(false); });
  // O outro jeito de mudar: a conversa, com o começo do pedido na caixa (o que já estava escrito nela fica).
  const conversar = botao("Pedir na conversa", "btn-ghost", () => {
    ctx.dialog.close();
    void preencherChat("Mude o tema do app: ", "Diga como quer o app e envie: por exemplo, “um tema claro com rosa” ou “fundo azul-escuro e letra mono”.", true);
  });
  const acoes = el("div", "cfg-acoes"); acoes.append(conversar, desfazer, copiar, abrirColar, voltar);
  const frase = el("p", "hint"), ajustes = el("p", "hint"), recado = el("p", "hint"); recado.setAttribute("role", "status");
  const pe = el("div", "cfg-linha tema-pe"); pe.append(frase, ajustes, acoes, colar, recado);
  corpo.append(pe);
  return { raiz, selo, frase, ajustes, recado, nome, cores, contraste, porcento, fontes, desfazer, voltar };
}
function pintarCampos(c: Campos, v: VistaDoTema): void {
  c.selo.textContent = v.selo.texto; c.selo.className = `pill ${v.selo.classe}`;
  // O que a pessoa está digitando ou arrastando fica como ela deixou.
  const livre = (i: HTMLInputElement): boolean => document.activeElement !== i;
  if (livre(c.nome)) c.nome.value = v.tema.nome;
  for (const campo of CORES_DO_TEMA) {
    const { cor, codigo } = c.cores[campo];
    if (gesto?.campo !== campo) cor.value = v.tema[campo];
    if (livre(codigo)) codigo.value = v.tema[campo];
  }
  if (gesto?.campo !== "contraste") c.contraste.value = String(Math.round(v.tema.contraste * 100));
  c.porcento.textContent = `${Math.round(v.tema.contraste * 100)}%`;
  for (const [f, b] of c.fontes) b.setAttribute("aria-pressed", String(f === v.tema.fonte));
  c.frase.textContent = v.frase; c.ajustes.textContent = v.ajustes;
  c.desfazer.disabled = (estado?.desfazer ?? null) === null;
  c.voltar.hidden = !v.emUso;
}
/** Sem poder mudar por aqui: o que está guardado, onde se resolve e o caminho de volta ao tema do app. */
function cartaoGuardado(v: VistaDoTema): HTMLElement {
  const { raiz, corpo } = cartaoDeLinhas("Tema personalizado", [el("span", `pill ${v.selo.classe}`, v.selo.texto)]);
  const pe = el("div", "cfg-linha tema-pe"), acoes = el("div", "cfg-acoes");
  acoes.append(botao("Ver em Módulos", "btn-primary", () => { ctx.dialog.close(); ctx.abrirModulos(); }), botao(v.emUso ? "Voltar ao padrão" : "Ficar com o tema do app", "btn-ghost", () => { void usarTema(false); }));
  pe.append(el("p", "hint", v.frase), acoes);
  corpo.append(pe);
  return raiz;
}

/** A opção marcada em Aparência e o claro ou escuro que a janela declara; as preferências chegam pelo applySettings (renderer.ts). */
export function pintarEscolhaDoTema(): void {
  const doApp = ctx.settings?.theme ?? "system", v = vistaDoTema(estado);
  // Com o tema da pessoa em uso, claro ou escuro sai do fundo dela: o main já pôs o nativeTheme, e a janela só o segue.
  document.documentElement.dataset["theme"] = v.emUso ? "system" : doApp;
  const marcada = v.emUso ? "personalizado" : doApp;
  for (const b of document.querySelectorAll<HTMLButtonElement>("#tema-escolha button")) {
    if (b.dataset["tema"] === "personalizado") b.hidden = !v.opcao;
    const on = b.dataset["tema"] === marcada; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on));
  }
}
function pintar(): void {
  pintarEscolhaDoTema();
  const v = vistaDoTema(estado), caixa = $<HTMLElement>("tema-personalizado");
  caixa.hidden = v.cartao === null;
  if (v.cartao === "editar") {
    if (campos === null) { campos = montarCampos(); caixa.replaceChildren(campos.raiz); }
    pintarCampos(campos, v);
    return;
  }
  campos = null; gesto = null;
  caixa.replaceChildren(...(v.cartao === null ? [] : [cartaoGuardado(v)]));
}

/** Liga as releituras do estado; o renderer.ts chama uma vez, só no app que muda de tema (shared/tema.ts › temTema). */
export function ligarTema(): void {
  window.meuBot.on("conta:changed", () => { void relerTema(); });
  window.meuBot.on("license:changed", () => { void relerTema(true); });
  window.meuBot.on("tema:changed", () => { void relerTema(); });
  void relerTema();
}
