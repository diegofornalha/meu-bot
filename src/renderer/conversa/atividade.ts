import type { ToolEvent } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import type { PageTab } from "../lib/pages-types.js";
import { hostLabel } from "../lib/probe-text.js";
import type { XTermCtor } from "../terminal/terminal.js";
import type { Tab } from "../renderer.js";
import { ehAcaoDoNavegador } from "../lib/navegador-ferramenta.js";
import { ctx } from "../app/ctx.js";
import { icone, ehIcone } from "../lib/icones.js";
import { esconderChave, resumoDoGrupo, rotuloDaFerramenta, tituloDoGrupo, verboAoVivo, type RotuloDaFerramenta } from "./ferramentas-core.js";

/* ---------- Atividade do agente: o que o modo agente roda (chat:tool), na conversa e numa aba só leitura ---------- */
let activity: { page: PageTab; term: InstanceType<XTermCtor> | null; fit: InstanceType<typeof window.FitAddon.FitAddon> | null; box: HTMLElement; pending: string[] } | null = null;
export function activityPage(): PageTab {
  if (activity !== null) return activity.page;
  const panel = el("section", "term-panel"); panel.hidden = true;
  const head = el("div", "term-head");
  head.append(el("span", "term-where", `${hostLabel(ctx.windowHost)} · atividade do agente`), el("span", "hint", "só leitura: cada ferramenta que o modo agente usa aparece aqui ao vivo"));
  const box = el("div", "term-box");
  panel.append(head, box);
  ctx.panelsEl.append(panel);
  const a = { page: null as unknown as PageTab, term: null as InstanceType<XTermCtor> | null, fit: null as InstanceType<typeof window.FitAddon.FitAddon> | null, box, pending: [] as string[] };
  a.page = ctx.definePage("atividade", `Agente · atividade`, panel, () => {
    if (a.term === null) {
      const Term = ctx.xtermClass();
      const term = new Term({ fontFamily: ctx.cssVar("--mono") || "ui-monospace, Menlo, monospace", fontSize: 12.5, lineHeight: 1.2, scrollback: 20_000, disableStdin: true, cursorBlink: false, cursorStyle: "underline", theme: ctx.themeNow(), allowProposedApi: true });
      const fit = new window.FitAddon.FitAddon(); term.loadAddon(fit);
      term.loadAddon(new window.WebLinksAddon.WebLinksAddon((ev: MouseEvent, uri: string) => { void ctx.abrirLinkDoChat(uri, ev.metaKey); }));
      term.open(box);
      a.term = term; a.fit = fit;
      new ResizeObserver(() => { if (!panel.hidden) fit.fit(); }).observe(box);
      for (const line of a.pending.splice(0)) term.write(line);
    }
    requestAnimationFrame(() => a.fit?.fit());
  });
  activity = a;
  return a.page;
}
/** Linhas guardadas enquanto a aba nunca foi aberta: o bastante para o histórico recente, sem crescer sem fim. */
const PENDENTES_MAX = 2000;
/**
 * A aba não nasce sozinha (31 out): cada ferramenta já aparece na conversa como linha recolhível, e a aba surgindo
 * (e voltando a cada ferramenta depois de fechada) só atrapalhava. Ela abre pela paleta ("Atividade do agente") ou
 * pelo modo dividido, já com o histórico; fechada, fica fechada e segue recebendo as linhas por trás.
 */
function activityWrite(text: string): void {
  activityPage();
  const a = activity!;
  if (a.term !== null) { a.term.write(text); return; }
  a.pending.push(text);
  if (a.pending.length > PENDENTES_MAX) a.pending.splice(0, a.pending.length - PENDENTES_MAX);
}
const ANSI = { dim: "\u001b[2m", bold: "\u001b[1m", yellow: "\u001b[33m", cyan: "\u001b[36m", red: "\u001b[31m", green: "\u001b[32m", reset: "\u001b[0m" };

/*
 * As ferramentas de uma resposta num cartão só (desenho do dono, 19 dez 2026), recolhido por padrão. Enquanto o
 * agente trabalha (classe `vivo`), o cabeçalho é uma linha única e animada com o que está sendo feito agora
 * ("Rodando comandos  pwd; ls -la"), trocando a cada ferramenta; quando a resposta acaba, vira "Usou N ferramentas ·
 * leu 1 arquivo · rodou 2 comandos". Aberto, uma linha por ferramenta (ícone, verbo, alvo, ponto de estado), que se
 * abre no detalhe (nome técnico, sessão, comandos, resultado, Copiar). Cada linha segue sendo `.tool-line` com
 * `data-tool`: o resultado acha a dela como antes, e o tutorial do Navegador e o CRM seguem marcando.
 */
const rotulos = new WeakMap<HTMLElement, RotuloDaFerramenta>();
const iconeDe = (nome: string, tamanho = 14): SVGSVGElement => icone(ehIcone(nome) ? nome : "wrench", tamanho);

/** O cartão desta resposta: o que está logo antes da bolha em curso (ou no fim da conversa); não havendo, nasce. */
function grupoDoTurno(tab: Tab): HTMLDetailsElement {
  const antes = tab.currentAssistant !== null ? tab.currentAssistant.previousElementSibling : tab.messagesEl.lastElementChild;
  if (antes instanceof HTMLDetailsElement && antes.classList.contains("tool-grupo") && antes.classList.contains("vivo")) return antes;
  const g = el("details", "tool-grupo vivo");
  const cab = el("summary", "tool-grupo-cab");
  const ic = el("span", "tool-grupo-icone");
  ic.append(iconeDe("loader-circle", 16));
  cab.append(ic, el("span", "tool-grupo-texto"), el("span", "tool-ponto"), el("span", "tool-seta"));
  cab.lastElementChild!.append(iconeDe("chevron-right"));
  g.append(cab, el("div", "tool-grupo-corpo"));
  if (tab.currentAssistant !== null) tab.currentAssistant.insertAdjacentElement("beforebegin", g);
  else tab.messagesEl.append(g);
  return g;
}

/** Repinta o cabeçalho: ao vivo, a ferramenta atual numa linha (com troca animada); no fim, o título e o resumo. */
function pintarGrupo(g: HTMLDetailsElement): void {
  const linhas = [...g.querySelectorAll<HTMLElement>(":scope > .tool-grupo-corpo > .tool-line")];
  const vivo = g.classList.contains("vivo");
  const texto = g.querySelector<HTMLElement>(".tool-grupo-texto")!;
  const ic = g.querySelector<HTMLElement>(".tool-grupo-icone")!;
  const ruim = linhas.some((l) => l.classList.contains("bad"));
  g.classList.toggle("bad", ruim);
  const ponto = g.querySelector<HTMLElement>(":scope > summary > .tool-ponto")!;
  ponto.className = `tool-ponto${vivo ? " rodando" : ruim ? " bad" : " ok"}`;
  if (vivo) {
    const atual = [...linhas].reverse().find((l) => !l.classList.contains("done")) ?? linhas[linhas.length - 1];
    const r = atual !== undefined ? rotulos.get(atual) : undefined;
    const rodando = atual !== undefined && !atual.classList.contains("done");
    const chave = `${linhas.indexOf(atual!)}|${rodando ? "1" : "0"}`;
    if (texto.dataset["chave"] === chave) return;
    texto.dataset["chave"] = chave;
    const linha = el("span", "tool-ao-vivo");
    linha.append(el("span", "tool-grupo-titulo", r === undefined ? "Usando ferramentas…" : rodando ? `${verboAoVivo(r.verbo)}…` : r.verbo));
    if (r !== undefined && r.alvo !== "") linha.append(el("code", "tool-alvo", r.alvo));
    texto.replaceChildren(linha);
    if (ic.dataset["ic"] !== "vivo") { ic.dataset["ic"] = "vivo"; ic.replaceChildren(iconeDe("loader-circle", 16)); }
    return;
  }
  delete texto.dataset["chave"];
  const resumo = resumoDoGrupo(linhas.map((l) => rotulos.get(l)?.categoria ?? "outra"));
  texto.replaceChildren(el("span", "tool-grupo-titulo", tituloDoGrupo(linhas.length, false)));
  if (resumo !== "") texto.append(el("span", "tool-grupo-resumo", resumo));
  if (ic.dataset["ic"] !== "fim") { ic.dataset["ic"] = "fim"; ic.replaceChildren(iconeDe("wrench", 16)); }
}

/** A linha de uma ferramenta: recolhida (ícone, verbo, alvo, ponto, seta) e o detalhe que ela abre. */
function linhaDaFerramenta(name: string, r: RotuloDaFerramenta): HTMLDetailsElement {
  const d = el("details", "tool-line");
  d.dataset["tool"] = name;
  rotulos.set(d, r);
  const s = el("summary");
  const ic = el("span", "tool-icone"); ic.append(iconeDe(r.icone));
  const seta = el("span", "tool-seta"); seta.append(iconeDe("chevron-right"));
  s.append(ic, el("span", "tool-verbo", r.verbo), el("code", "tool-alvo", r.alvo), el("span", "tool-ponto rodando"), seta);
  const det = el("div", "tool-detalhe");
  const topo = el("div", "tool-detalhe-topo");
  topo.append(el("code", "tool-tecnico", r.detalhe.tecnico));
  if (r.detalhe.sessao !== null) topo.append(el("span", "tool-sessao", `sessão ${r.detalhe.sessao}`));
  const copiar = el("button", "btn btn-ghost tool-copiar", "Copiar");
  copiar.type = "button";
  copiar.addEventListener("click", (ev) => {
    ev.preventDefault();
    const res = d.querySelector(".tool-result")?.textContent ?? "";
    const txt = [r.detalhe.linhas.length > 0 ? r.detalhe.linhas.join("\n") : `${r.detalhe.tecnico} ${r.alvo}`.trim(), res].filter((x) => x !== "").join("\n\n");
    void navigator.clipboard.writeText(txt).then(() => { copiar.textContent = "Copiado"; window.setTimeout(() => { copiar.textContent = "Copiar"; }, 1500); }, () => { copiar.textContent = "Não consegui copiar"; });
  });
  topo.append(copiar);
  det.append(topo);
  if (r.detalhe.linhas.length > 0) det.append(el("pre", "tool-cmds", r.detalhe.linhas.join("\n")));
  else if (r.alvo !== "") det.append(el("pre", "tool-cmds", r.alvo));
  d.append(s, det);
  return d;
}

/** A resposta acabou (ou deu erro): os cartões ao vivo desta conversa viram o resumo "Usou N ferramentas". */
export function encerrarFerramentas(tab: Tab): void {
  for (const g of tab.messagesEl.querySelectorAll<HTMLDetailsElement>(".tool-grupo.vivo")) {
    g.classList.remove("vivo");
    for (const l of g.querySelectorAll<HTMLElement>(".tool-line:not(.done)")) { l.classList.add("done"); l.querySelector(".tool-ponto")?.classList.remove("rodando"); }
    pintarGrupo(g);
  }
}

/** Desenha a ferramenta no cartão da resposta + eco na aba de atividade; devolve o nome dela (no resultado sem nome, o da linha que ele fechou). */
function showTool(tab: Tab, tool: ToolEvent): string | null {
  let resolved: string | null = tool.name;
  if (tool.kind === "use") {
    // A chave da API do Streak passa pelo `chave-set`: na tela ela não aparece (fica só no crm.json da máquina).
    const summary = esconderChave(tool.summary);
    if (tool.name === "Bash" && /streak\.mjs\s+chave-set/.test(tool.summary)) ctx.crmKeyFromAgent = true;
    const g = grupoDoTurno(tab);
    g.querySelector(".tool-grupo-corpo")!.append(linhaDaFerramenta(tool.name, rotuloDaFerramenta(tool.name, tool.summary)));
    pintarGrupo(g);
    const when = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    activityWrite(`\r\n${ANSI.dim}${when}${ANSI.reset} ${tool.name === "Bash" ? `${ANSI.bold}${ANSI.yellow}$ ${summary}` : `${ANSI.cyan}• ${tool.name} ${summary}`}${ANSI.reset}\r\n`);
  } else {
    const lines = [...tab.messagesEl.querySelectorAll<HTMLDetailsElement>(".tool-line")];
    const target = [...lines].reverse().find((d) => !d.classList.contains("done") && (tool.name === null || d.dataset["tool"] === tool.name));
    if (target !== undefined) {
      resolved = target.dataset["tool"] ?? tool.name;
      target.classList.add("done", tool.ok ? "ok" : "bad");
      const ponto = target.querySelector(":scope > summary > .tool-ponto");
      if (ponto !== null) ponto.className = `tool-ponto ${tool.ok ? "ok" : "bad"}`;
      if (tool.text.trim() !== "") target.querySelector(".tool-detalhe")?.append(el("pre", "tool-result", tool.text));
      const g = target.closest<HTMLDetailsElement>(".tool-grupo");
      if (g !== null) pintarGrupo(g);
    }
    if (tool.text.trim() !== "") activityWrite(`${tool.ok ? "" : ANSI.red}${tool.text.replace(/\n/g, "\r\n")}${ANSI.reset}\r\n`);
  }
  ctx.scrollToBottom(tab, false);
  return resolved;
}

/** Liga eventos e o estado inicial desta parte; o renderer.ts chama uma vez, no ponto em que isto rodava antes. */
export function ligarAtividade(): void {
  window.meuBot.on("chat:tool", ({ conversationId, tool }) => {
    const tab = ctx.tabs.get(conversationId);
    const name = tab !== undefined ? showTool(tab, tool) : tool.name;
    if (tab !== undefined && tool.kind === "use" && tool.name.startsWith("mcp__navegador__")) { for (const h of ctx.navHostsIn(tool.summary)) tab.navSitesTurn.add(h); if (tab.navSitesTurn.size === 0) tab.navSitesTurn.add(ctx.navCurrentHost() ?? "*"); }
    // "Deixar o agente navegar" só conclui com uma ação do Navegador que deu certo. A tentativa (o `use`) e o erro
    // com "agente pode usar" desligado não contam: antes, qualquer tentativa marcava o passo e o tutorial "concluía".
    if (tool.kind === "result" && tool.ok && name !== null && ehAcaoDoNavegador(name) && !ctx.loadGuideFlags(ctx.NAV_TUTORIAL).navAgentUsed) { ctx.saveGuideFlag(ctx.NAV_TUTORIAL, "navAgentUsed"); ctx.paintGuide(); }
    // O agente acabou de gravar a chave do Streak na máquina: o passo 3 do CRM segue sozinho (teste, pipeline único).
    if (tool.kind === "result" && ctx.crmKeyFromAgent && name === "Bash") void ctx.crmAfterAgentKey();
  });
}
