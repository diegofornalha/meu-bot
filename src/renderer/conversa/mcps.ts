/**
 * A lista dos MCPs do agente: o clique no contador da linha de uso mostra quais são, as ferramentas de cada um, quem
 * falhou e por quê, e embaixo a sugestão do módulo Conexões, que tem uma lista para escolher outros. O molde é a lista de
 * MCPs do Conductor: uma consulta por abertura (e o Atualizar), com a lista que a janela já tinha à vista enquanto isso.
 * O que cada linha diz é da regra pura (lib/mcps-core.ts); quem liga as pontas é o renderer (`abrirMcps`, lá).
 *
 * iPhone Duo first: no Duo fechado é uma folha de baixo para cima, como o cartão da conversa, de quem vêm o véu e a caixa
 * (`.cartao-conversa`, style.css); aberto ou no Mac largo, um popover em cima do contador.
 */
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { CLASSE_DUO_FECHADO } from "../lib/dobra.js";
import { carregando } from "../lib/carregando.js";
import { cliqueForaFecha } from "../lib/cartao-conversa-core.js";
import { abreParaVer, avisoDaConsulta, linhasDosMcps, sugestaoDoConexoes, type ConexoesNaMaquina, type LinhaDoMcp } from "../lib/mcps-core.js";
import type { McpDoTurno, McpsAgora } from "../../shared/mcps.js";

export interface McpsDeps {
  /** O contador na linha de uso, se está à vista (a linha se repinta, e o botão muda); null = a lista abriu pela paleta. */
  contador: () => HTMLElement | null;
  /** Onde o popover se apoia sem o contador. */
  apoio: HTMLElement;
  /** A lista que a janela tem: a da última resposta ou a da última consulta. null = nenhuma ainda. */
  lista: () => readonly McpDoTurno[] | null;
  /** Pergunta de novo à máquina e guarda a resposta (`lista` já a devolve depois). */
  consultar: () => Promise<McpsAgora>;
  rotuloDoModulo: (id: string) => string;
  /** Abre a página ou a ficha de um módulo; null = esta janela não tem a página Módulos, e aí não há sugestão. */
  abrirModulo: ((id: string) => void) | null;
  /** Abre o `/mcp` do Claude Code num terminal da máquina; null = app sem terminal. */
  abrirNoTerminal: (() => void) | null;
  conexoes: { naMaquina: () => Promise<ConexoesNaMaquina>; pro: () => boolean; instalar: () => void; ligar: () => void; abrir: () => void } | null;
}

const LARGURA = 340, MARGEM = 8, ALTURA_MAX = 520;
let aberto: { veu: HTMLElement; deps: McpsDeps; antes: Element | null; soltar: () => void } | null = null;

export const listaDeMcpsAberta = (): boolean => aberto !== null;

/** Fecha a lista. `foco`: devolve o foco ao contador ou, sem ele à vista, a quem o tinha antes (a caixa de escrever). */
export function fecharListaDeMcps(foco = false): void {
  if (aberto === null) return;
  const a = aberto;
  aberto = null;
  a.soltar();
  a.veu.remove();
  const contador = a.deps.contador();
  contador?.setAttribute("aria-expanded", "false");
  const volta = contador ?? a.antes;
  if (foco && volta instanceof HTMLElement) volta.focus({ preventScroll: true });
}

const ICONE = { falhou: "triangle-alert", login: "user-round", "nao-ligou": "triangle-alert", ligado: "check", desligado: "x" } as const;

/** Abre a lista; com ela já aberta, fecha. */
export function abrirListaDeMcps(deps: McpsDeps): void {
  if (aberto !== null) { fecharListaDeMcps(true); return; }
  const veu = el("div", "cartao-conversa-veu");
  const caixa = el("div", "cartao-conversa cartao-mcps");
  caixa.setAttribute("role", "dialog"); caixa.setAttribute("aria-label", "MCPs do agente"); caixa.tabIndex = -1;

  const topo = el("div", "mcp-topo");
  const nomes = el("div", "mcp-titulos"); nomes.append(el("strong", "", "MCPs"), el("span", "hint", "As ferramentas a mais que o agente tem nesta máquina."));
  const atualizar = el("button", "cc-menu mcp-atualizar"); atualizar.type = "button"; atualizar.title = "Atualizar a lista"; atualizar.setAttribute("aria-label", "Atualizar a lista"); atualizar.append(icone("rotate-cw", 15));
  topo.append(nomes, atualizar);
  const lista = el("div", "mcp-lista"), sugestao = el("div", "mcp-sugestao"); sugestao.hidden = true;
  caixa.append(topo, lista, sugestao);
  veu.append(caixa); document.body.append(veu);

  // Popover: em cima do contador, sem sair da janela, e nunca mais alto que o espaço até o topo dela. A folha é do CSS.
  if (!document.body.classList.contains(CLASSE_DUO_FECHADO)) {
    const r = (deps.contador() ?? deps.apoio).getBoundingClientRect();
    const topoDoApoio = r.height > 0 ? r.top : window.innerHeight - MARGEM;
    caixa.style.bottom = `${Math.round(window.innerHeight - topoDoApoio + MARGEM)}px`;
    caixa.style.left = `${Math.max(MARGEM, Math.min(Math.round(r.left) - MARGEM, window.innerWidth - LARGURA - MARGEM))}px`;
    caixa.style.maxHeight = `${Math.round(Math.min(ALTURA_MAX, topoDoApoio - 2 * MARGEM))}px`;
  }

  const abertas = new Set<string>();
  let consultando = false, ultima: McpsAgora | null = null;

  /** O que aparece embaixo da linha aberta: a frase ou as ferramentas, e o caminho para resolver ou configurar. */
  function detalhe(l: LinhaDoMcp, id: string): HTMLElement {
    const d = el("div", "mcp-detalhe"); d.id = id;
    if (l.explica !== "") d.append(el("p", "mcp-explica", l.explica));
    if (l.ferramentas.length > 0) {
      const ul = el("ul", "mcp-ferramentas");
      for (const f of l.ferramentas) {
        const li = el("li"); li.append(el("span", "mcp-ferramenta", f.nome));
        if (f.descricao !== undefined) { li.append(el("span", "mcp-descricao", f.descricao)); li.title = `${f.nome}: ${f.descricao}`; }
        ul.append(li);
      }
      if (l.mais > 0) ul.append(el("li", "mcp-descricao", `e mais ${l.mais}`));
      d.append(ul);
    }
    const acao = l.acao;
    if (acao !== null) {
      const b = el("button", "btn btn-ghost btn-small", acao.rotulo); b.type = "button";
      b.addEventListener("click", () => { fecharListaDeMcps(); if (acao.tipo === "modulo") deps.abrirModulo?.(acao.id); else deps.abrirNoTerminal?.(); });
      d.append(b);
    }
    return d;
  }
  function linhaDaLista(l: LinhaDoMcp, i: number): HTMLElement {
    const item = el("div", `mcp-item mcp-${l.situacao}`), abre = abreParaVer(l), aberta = abre && abertas.has(l.chave);
    const cab = abre ? el("button", "mcp-linha") : el("div", "mcp-linha");
    const nome = el("span", "mcp-nome"); nome.append(el("span", "mcp-nome-texto", l.nome));
    if (l.origem !== "") nome.append(el("span", "mcp-origem", l.origem));
    const estado = el("span", "mcp-estado"); estado.append(el("span", "", l.estado), icone(ICONE[l.situacao], 13));
    const seta = el("span", "mcp-seta"); if (abre) seta.append(icone("chevron-right", 13));
    cab.append(seta, nome, estado); item.append(cab);
    if (cab instanceof HTMLButtonElement) {
      const id = `mcp-detalhe-${i}`;
      cab.type = "button"; cab.dataset["mcp"] = l.chave; cab.setAttribute("aria-expanded", aberta ? "true" : "false");
      if (aberta) cab.setAttribute("aria-controls", id);
      cab.addEventListener("click", () => { if (!abertas.delete(l.chave)) abertas.add(l.chave); pintar(); });
      if (aberta) item.append(detalhe(l, id));
    }
    return item;
  }
  function pintar(): void {
    const mcps = deps.lista();
    atualizar.disabled = consultando; atualizar.classList.toggle("girando", consultando);
    // Os nós são refeitos: quem abriu uma linha pelo teclado continua nela, e a rolagem fica onde estava.
    const ativo = document.activeElement, tinhaFoco = ativo instanceof HTMLElement && lista.contains(ativo), linhaAtiva = tinhaFoco ? ativo.dataset["mcp"] : undefined, rolagem = lista.scrollTop;
    const nos: HTMLElement[] = mcps === null ? [] : linhasDosMcps(mcps, { rotuloDoModulo: deps.rotuloDoModulo, temModulos: deps.abrirModulo !== null, temTerminal: deps.abrirNoTerminal !== null, aindaLigando: consultando || (ultima !== null && "parcial" in ultima && ultima.parcial) }).map(linhaDaLista);
    if (mcps === null && consultando) nos.push(carregando("Vendo os MCPs desta máquina…"));
    if (mcps !== null && mcps.length === 0) nos.push(el("p", "hint mcp-aviso", "O agente não tem nenhum MCP nesta máquina."));
    const aviso = consultando || ultima === null ? null : avisoDaConsulta(ultima, mcps !== null);
    if (aviso !== null) { const p = el("p", "hint mcp-aviso", aviso); p.setAttribute("role", "status"); nos.push(p); }
    lista.replaceChildren(...nos); lista.scrollTop = rolagem;
    if (tinhaFoco) ([...lista.querySelectorAll<HTMLElement>("button.mcp-linha")].find((b) => b.dataset["mcp"] === linhaAtiva) ?? caixa).focus({ preventScroll: true });
  }
  function pintarSugestao(naMaquina: ConexoesNaMaquina): void {
    const c = deps.conexoes, s = c === null ? null : sugestaoDoConexoes(naMaquina, c.pro());
    sugestao.hidden = s === null;
    if (c === null || s === null) return;
    const texto = el("div", "mcp-sugestao-texto"); texto.append(el("strong", "", s.titulo), el("p", "hint", s.texto));
    sugestao.replaceChildren(texto);
    const botao = s.botao;
    if (botao === null) return;
    const b = el("button", "btn btn-small", botao.rotulo); b.type = "button";
    b.addEventListener("click", () => { fecharListaDeMcps(); c[botao.acao](); });
    sugestao.append(b);
  }

  const abertoEm = performance.now();
  const onTecla = (ev: KeyboardEvent): void => { if (ev.key === "Escape") { ev.stopPropagation(); ev.preventDefault(); fecharListaDeMcps(true); } };
  const onResize = (): void => fecharListaDeMcps();
  document.addEventListener("keydown", onTecla, true); window.addEventListener("resize", onResize);
  const atual = { veu, deps, antes: document.activeElement, soltar: (): void => { document.removeEventListener("keydown", onTecla, true); window.removeEventListener("resize", onResize); } };
  aberto = atual;
  deps.contador()?.setAttribute("aria-expanded", "true");
  veu.addEventListener("click", (ev) => { if (ev.target === veu && cliqueForaFecha(performance.now() - abertoEm)) fecharListaDeMcps(); });

  async function consultar(): Promise<void> {
    if (consultando) return;
    consultando = true; pintar();
    const r = await deps.consultar().catch((): McpsAgora => ({ erro: "sem_resposta" }));
    consultando = false; ultima = r;
    if (aberto === atual) pintar();
  }
  atualizar.addEventListener("click", () => { void consultar(); });
  void consultar();
  if (deps.conexoes !== null) {
    pintarSugestao("lendo");
    // A leitura dos módulos traz junto o nome de cada um, que as linhas mostram na origem.
    void deps.conexoes.naMaquina().catch((): ConexoesNaMaquina => "sem-resposta").then((m) => { if (aberto === atual) { pintarSugestao(m); pintar(); } });
  }
  caixa.focus();
}
