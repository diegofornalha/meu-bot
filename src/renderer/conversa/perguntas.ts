/**
 * O cartão de perguntas do agente (módulo Sugestões), em cima da caixa de escrever: quando falta uma decisão da
 * pessoa, o agente pergunta com opções para clicar (a ferramenta AskUserQuestion do Claude Code, que o backend da
 * máquina abre em duas vias). O main manda o cartão da vez de cada conversa por `chat:pergunta` (null = nenhum espera
 * mais) e leva a resposta por `perguntaResponder`. Aqui ficam o que a pessoa marcou em cada conversa (trocar de aba não
 * perde) e o desenho; as regras puras estão em lib/perguntas-core.ts.
 *
 * Desenhado primeiro para o Duo fechado: uma coluna, uma pergunta por vez, com rolagem própria. Enquanto o cartão
 * espera, o campo de texto sai da frente (o rascunho fica guardado): o que a pessoa escrever agora é a resposta, e vai
 * em "Outro…". O X avisa o agente de que ficou sem resposta, e ele segue; o Parar continua cancelando a resposta.
 */
import type { PerguntaDoAgente } from "../../shared/ipc";
import { ctx } from "../app/ctx.js";
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { renderMarkdown } from "../lib/markdown.js";
import { MAX_TEXTO_DO_OUTRO, andar, avisoDaPergunta, escreverOutro, estadoPara, marcarOpcao, marcarOutro, opcaoDaTecla, passoDoCartao, respostasDoCartao, type EstadoDoCartao } from "../lib/perguntas-core.js";

interface Cartao { pergunta: PerguntaDoAgente; estado: EstadoDoCartao; /** A resposta (ou o fechar) está a caminho da máquina. */ enviando: boolean; erro: string | null }
/** O cartão que espera em cada conversa, com o que a pessoa já marcou nele. */
const cartoes = new Map<string, Cartao>();
/** Conversas em que já se perguntou ao main se havia cartão esperando (a aba, ou a janela, reabriu no meio da resposta). */
const conferidas = new Set<string>();

const caixa = (): HTMLElement => document.getElementById("pergunta-cartao") as HTMLElement;
/** A classe na aba: o título ganha um "?" enquanto o agente espera a pessoa (style.css). */
const marcarAba = (conversa: string, esperando: boolean): void => { ctx.tabs.get(conversa)?.tabEl.classList.toggle("pergunta", esperando); };

/** O que está desenhado: de que conversa, cartão e pergunta. Mudou, desenha de novo; igual, só acerta as marcas (o foco e o que se escreve ficam). */
interface Montado { chave: string; conversa: string; opcoes: HTMLButtonElement[]; outro: HTMLButtonElement; campo: HTMLInputElement; anterior: HTMLButtonElement; principal: HTMLButtonElement; fechar: HTMLButtonElement; erro: HTMLElement }
let montado: Montado | null = null;

/** Quem está escrevendo em outro lugar não perde o foco para o cartão (e um Enter dele não vira resposta). */
function podeLevarOFoco(): boolean {
  const a = document.activeElement;
  if (a === null || a === document.body || caixa().contains(a)) return true;
  if (a === ctx.inputEl) return ctx.inputEl.value.trim() === "";
  return !(a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement || (a instanceof HTMLElement && (a.isContentEditable || a.tagName === "WEBVIEW")));
}

function mudar(conversa: string, novo: EstadoDoCartao): void {
  const c = cartoes.get(conversa);
  if (c === undefined || c.enviando || novo === c.estado) return;
  c.estado = novo; c.erro = null;
  paintPergunta();
}

/** Leva a resposta (ou o fechar, com null) à máquina. O cartão sai quando o main avisa que ele já não espera. */
async function responder(conversa: string, pular: boolean): Promise<void> {
  const c = cartoes.get(conversa);
  if (c === undefined || c.enviando) return;
  const respostas = pular ? null : respostasDoCartao(c.pergunta, c.estado);
  if (!pular && respostas === null) return;
  const id = c.pergunta.id;
  c.enviando = true; c.erro = null;
  paintPergunta();
  let erro: string | null = null;
  try { const r = await window.meuBot.perguntaResponder(conversa, id, respostas); if (!r.ok) erro = r.erro; }
  catch (e) { erro = ipcErrorText(e); }
  const agora = cartoes.get(conversa);
  if (agora === undefined || agora.pergunta.id !== id) return; // o fim deste cartão (ou o próximo) já chegou pelo main
  if (erro === null) { tirar(conversa); return; }
  // A máquina não aceitou: o cartão pode já não esperar (a resposta acabou, outro tomou a vez). O main diz o que vale agora.
  let daVez: PerguntaDoAgente | null | undefined;
  try { daVez = await window.meuBot.perguntaPendente(conversa); } catch { daVez = undefined; }
  if (cartoes.get(conversa)?.pergunta.id !== id) return;
  if (daVez === null) { tirar(conversa); return; }
  if (daVez !== undefined && daVez.id !== id) { receber(conversa, daVez); return; }
  agora.enviando = false; agora.erro = `Não deu para enviar: ${erro}.`;
  paintPergunta();
}

function tirar(conversa: string): void {
  if (!cartoes.delete(conversa)) return;
  marcarAba(conversa, false);
  if (conversa === ctx.activeId) paintPergunta();
}

/** O cartão da vez desta conversa chegou do main (novo, ou o mesmo de novo). */
function receber(conversa: string, pergunta: PerguntaDoAgente): void {
  const antes = cartoes.get(conversa);
  const mesmo = antes !== undefined && antes.pergunta.id === pergunta.id;
  cartoes.set(conversa, { pergunta, estado: estadoPara(antes?.estado, pergunta), enviando: mesmo && antes.enviando, erro: mesmo ? antes.erro : null });
  marcarAba(conversa, true);
  if (!mesmo) {
    // Fora da frente: o ponto de não lida na aba e na lista, e a notificação do sistema (se a pessoa as ligou).
    if (conversa !== ctx.activeId) ctx.marcarNaoLida(conversa, true);
    const tab = ctx.tabs.get(conversa);
    if (tab !== undefined) ctx.maybeNotify(tab, avisoDaPergunta(pergunta));
  }
  if (conversa === ctx.activeId) paintPergunta();
}

/** A aba reabriu (ou a janela recarregou) com a resposta em andamento: o cartão que esperava volta. Uma vez por conversa. */
function conferir(conversa: string): void {
  conferidas.add(conversa);
  void window.meuBot.perguntaPendente(conversa).then((p) => { if (p !== null && !cartoes.has(conversa)) receber(conversa, p); }, () => { conferidas.delete(conversa); });
}

/** A conversa fechou: o cartão dela sai daqui (no main ele continua esperando; reabrir a conversa o traz de volta). */
export function esquecerPergunta(conversa: string): void {
  cartoes.delete(conversa);
  conferidas.delete(conversa);
}

function desmontar(): void {
  const box = caixa();
  if (montado === null && box.hidden) return;
  const tinhaFoco = box.contains(document.activeElement);
  box.hidden = true;
  box.replaceChildren();
  box.parentElement?.classList.remove("com-pergunta");
  montado = null;
  if (tinhaFoco && !ctx.inputEl.disabled) ctx.inputEl.focus();
}

function montar(conversa: string, c: Cartao, chave: string): void {
  const item = c.pergunta.perguntas[c.estado.atual];
  if (item === undefined) { desmontar(); return; }
  const box = caixa();
  const focar = podeLevarOFoco();
  const passo = passoDoCartao(c.pergunta, c.estado);

  const topo = el("div", "pergunta-topo");
  topo.append(el("span", "pergunta-selo", item.cabecalho.trim() !== "" ? item.cabecalho.trim() : "Pergunta"));
  if (passo.posicao !== "") topo.append(el("span", "pergunta-posicao", passo.posicao));
  const fechar = el("button", "pergunta-fechar"); fechar.type = "button";
  fechar.title = "Fechar sem responder: o agente segue sem a sua resposta"; fechar.setAttribute("aria-label", "Fechar a pergunta sem responder");
  fechar.append(icone("x", 16));
  fechar.addEventListener("click", () => { void responder(conversa, true); });
  topo.append(fechar);

  const texto = el("div", "pergunta-texto"); texto.id = "pergunta-texto";
  const md = renderMarkdown(item.pergunta);
  // Os botões dos blocos de código (Copiar, Rodar) são da conversa: aqui não teriam quem os ouvisse.
  for (const b of md.querySelectorAll(".code-head button")) b.remove();
  texto.append(md);
  texto.addEventListener("click", (ev) => {
    const link = (ev.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
    if (link === null) return;
    ev.preventDefault();
    void ctx.abrirLinkDoChat(link.href, ev.metaKey || ev.ctrlKey);
  });

  const lista = el("div", "pergunta-opcoes");
  lista.setAttribute("role", item.multipla ? "group" : "radiogroup");
  lista.setAttribute("aria-labelledby", "pergunta-texto");
  const papel = item.multipla ? "checkbox" : "radio";
  const marca = (): HTMLElement => el("span", item.multipla ? "pergunta-marca pergunta-caixa" : "pergunta-marca");
  const opcoes = item.opcoes.map((o, i) => {
    const b = el("button", "pergunta-opcao"); b.type = "button"; b.setAttribute("role", papel);
    const corpo = el("span", "pergunta-corpo");
    corpo.append(el("strong", "", o.rotulo));
    if (o.descricao.trim() !== "") corpo.append(el("span", "pergunta-descricao", o.descricao));
    b.append(el("span", "pergunta-num", i < 9 ? String(i + 1) : ""), marca(), corpo);
    b.addEventListener("click", () => { const at = cartoes.get(conversa); if (at !== undefined) mudar(conversa, marcarOpcao(at.estado, item, i)); });
    lista.append(b);
    return b;
  });
  // "Outro…": o botão marca e o campo, ao lado, recebe a resposta escrita. Escrever já marca.
  const linhaOutro = el("div", "pergunta-opcao pergunta-outro");
  const outro = el("button", "pergunta-outro-marca"); outro.type = "button"; outro.setAttribute("role", papel);
  outro.setAttribute("aria-label", "Outro: escrever a resposta");
  outro.append(el("span", "pergunta-num", "0"), marca());
  const campo = el("input", "pergunta-campo"); campo.type = "text"; campo.maxLength = MAX_TEXTO_DO_OUTRO; campo.autocomplete = "off"; campo.spellcheck = true;
  campo.placeholder = "Outro: escreva a sua resposta…"; campo.setAttribute("aria-label", "A sua resposta, com as suas palavras");
  campo.value = c.estado.marcas[c.estado.atual]?.texto ?? "";
  outro.addEventListener("click", () => {
    const at = cartoes.get(conversa); if (at === undefined) return;
    mudar(conversa, marcarOutro(at.estado, item));
    if (cartoes.get(conversa)?.estado.marcas[c.estado.atual]?.outro === true) campo.focus();
  });
  campo.addEventListener("input", () => { const at = cartoes.get(conversa); if (at !== undefined) mudar(conversa, escreverOutro(at.estado, item, campo.value)); });
  // Clicar no campo já é escolher o "Outro". O foco sozinho não escolhe: quem passa por ele com o Tab não perde a opção marcada.
  campo.addEventListener("pointerdown", () => { escolherOutro(conversa); });
  linhaOutro.append(outro, campo);
  lista.append(linhaOutro);

  const rodape = el("div", "pergunta-rodape");
  const erro = el("p", "pergunta-erro hint bad-hint"); erro.setAttribute("role", "alert"); erro.hidden = true;
  const dica = el("span", "pergunta-dica", item.multipla ? "Pode marcar mais de uma." : "");
  const anterior = el("button", "btn btn-ghost", "Anterior"); anterior.type = "button"; anterior.hidden = !passo.anterior;
  anterior.addEventListener("click", () => { const at = cartoes.get(conversa); if (at !== undefined) mudar(conversa, andar(at.pergunta, at.estado, -1)); });
  const principal = el("button", "btn btn-primary pergunta-principal"); principal.type = "button";
  principal.addEventListener("click", () => { avancar(conversa); });
  rodape.append(dica, anterior, principal);

  // Só a pergunta e as opções rolam: o X, em cima, e o Enviar, embaixo, ficam sempre à vista (Duo fechado, 360 px).
  const corpo = el("div", "pergunta-rolagem");
  corpo.append(texto, lista);
  box.replaceChildren(topo, corpo, erro, rodape);
  box.hidden = false;
  box.parentElement?.classList.add("com-pergunta");
  montado = { chave, conversa, opcoes, outro, campo, anterior, principal, fechar, erro };
  acertar(c);
  if (focar) {
    const m = c.estado.marcas[c.estado.atual];
    if (m?.outro === true && !item.multipla) campo.focus(); else (opcoes[m?.opcoes[0] ?? 0] ?? opcoes[0] ?? outro).focus();
  }
}

/** Garante o "Outro…" marcado na pergunta atual (clique no campo, tecla 0): nunca desmarca. */
function escolherOutro(conversa: string): void {
  const c = cartoes.get(conversa), item = c?.pergunta.perguntas[c.estado.atual];
  if (c === undefined || item === undefined || c.estado.marcas[c.estado.atual]?.outro === true) return;
  mudar(conversa, marcarOutro(c.estado, item));
}

/** O botão principal: a próxima pergunta, ou o envio na última. */
function avancar(conversa: string): void {
  const c = cartoes.get(conversa);
  if (c === undefined || c.enviando) return;
  const passo = passoDoCartao(c.pergunta, c.estado);
  if (!passo.pode) return;
  if (passo.principal === "enviar") void responder(conversa, false); else mudar(conversa, andar(c.pergunta, c.estado, 1));
}

/** Acerta o que muda sem redesenhar: as marcas, o botão principal, o recado de erro e o "enviando". */
function acertar(c: Cartao): void {
  if (montado === null) return;
  const m = c.estado.marcas[c.estado.atual];
  const passo = passoDoCartao(c.pergunta, c.estado);
  for (const [i, b] of montado.opcoes.entries()) {
    const on = m?.opcoes.includes(i) === true;
    b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); b.disabled = c.enviando;
  }
  const outroOn = m?.outro === true;
  montado.outro.parentElement?.classList.toggle("on", outroOn);
  montado.outro.setAttribute("aria-checked", String(outroOn)); montado.outro.disabled = c.enviando;
  montado.campo.disabled = c.enviando;
  // O texto só é reescrito se outra coisa o mudou: escrever no campo não pode mover o cursor.
  if (m !== undefined && montado.campo.value !== m.texto) montado.campo.value = m.texto;
  montado.anterior.disabled = c.enviando;
  montado.fechar.disabled = c.enviando;
  montado.principal.textContent = c.enviando ? "Enviando…" : passo.principal === "enviar" ? "Enviar" : "Próxima";
  montado.principal.disabled = c.enviando || !passo.pode;
  montado.erro.hidden = c.erro === null;
  montado.erro.textContent = c.erro ?? "";
}

/** Pinta o cartão da conversa da frente (ou o tira). O syncComposer chama a cada mudança da caixa. */
export function paintPergunta(): void {
  const tab = ctx.active();
  if (tab !== null && !conferidas.has(tab.id)) conferir(tab.id);
  const c = tab === null ? undefined : cartoes.get(tab.id);
  if (tab === null || c === undefined) { desmontar(); return; }
  const chave = `${tab.id}:${c.pergunta.id}:${c.estado.atual}`;
  if (montado === null || montado.chave !== chave) montar(tab.id, c, chave); else acertar(c);
}

/** As teclas do cartão, só com o foco dentro dele: 1 a 9 escolhem, 0 é o "Outro…", as setas andam e o Enter avança. */
function tecla(ev: KeyboardEvent): void {
  if (montado === null || ev.metaKey || ev.ctrlKey || ev.altKey || ev.isComposing) return;
  const conversa = montado.conversa, c = cartoes.get(conversa);
  if (c === undefined || c.enviando) return;
  const item = c.pergunta.perguntas[c.estado.atual];
  if (item === undefined) return;
  const alvo = ev.target as HTMLElement;
  const noCampo = alvo === montado.campo;
  if (ev.key === "Enter") {
    // Nos botões de ação (fechar, anterior, enviar) o Enter é o clique de sempre.
    if (alvo === montado.fechar || alvo === montado.anterior || alvo === montado.principal) return;
    ev.preventDefault();
    if (passoDoCartao(c.pergunta, c.estado).pode) { avancar(conversa); return; }
    // Ainda falta escolher: o Enter escolhe a opção em foco, em vez de não fazer nada.
    const i = montado.opcoes.indexOf(alvo as HTMLButtonElement);
    if (i >= 0) mudar(conversa, marcarOpcao(c.estado, item, i));
    else if (alvo === montado.outro) { escolherOutro(conversa); montado.campo.focus(); }
    return;
  }
  if (noCampo) return; // no campo, as outras teclas são do texto
  const escolha = opcaoDaTecla(ev.key, montado.opcoes.length);
  if (escolha !== null) {
    ev.preventDefault();
    if (escolha === "outro") { escolherOutro(conversa); montado.campo.focus(); return; }
    mudar(conversa, marcarOpcao(c.estado, item, escolha));
    montado.opcoes[escolha]?.focus();
    return;
  }
  if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
    ev.preventDefault();
    mudar(conversa, andar(c.pergunta, c.estado, ev.key === "ArrowLeft" ? -1 : 1));
    return;
  }
  if (ev.key === "ArrowUp" || ev.key === "ArrowDown") {
    const ordem: HTMLElement[] = [...montado.opcoes, montado.outro];
    const onde = ordem.indexOf(alvo);
    if (onde < 0) return;
    ev.preventDefault();
    ordem[(onde + (ev.key === "ArrowDown" ? 1 : ordem.length - 1)) % ordem.length]?.focus();
  }
}

/** Liga o cartão ao main; o renderer.ts chama uma vez. */
export function ligarPerguntas(): void {
  caixa().addEventListener("keydown", tecla);
  window.meuBot.on("chat:pergunta", ({ conversationId, pergunta }) => { if (pergunta === null) tirar(conversationId); else receber(conversationId, pergunta); });
}
