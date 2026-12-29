/**
 * Linha de uso embaixo da conversa, o desenho: cada grupo (Modelo, Contexto, Uso, MCPs, Limites, Conta, Espaço) é um
 * bloco de duas linhas, rótulo pequeno em cima e valor embaixo. O que entra em cada grupo quem decide é
 * `lib/status-line.ts` (puro, testado); aqui só nascem os nós, sem cor própria (a cor do modo fica na aba) e sem
 * estado. O renderer monta a linha em `paintContext` e mede o aperto em `apertarLinhaDeUso`. O grupo dos MCPs é um botão:
 * abre a lista deles (conversa/mcps.ts).
 */
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { pontosDoMedidor, type GrupoDeSegmentos, type Segment } from "../lib/status-line.js";

/**
 * Um segmento: o que tem percentual (contexto, sessão, semanal, espaço) sai em partes, nome dentro do grupo, medidor
 * pontilhado, número e o resto; a cor só entra como aviso (`nivel-*` nos limites, `seg-*` no Espaço).
 */
export function noDoSegmento(s: Segment): HTMLElement {
  const span = el("span", `seg seg-${s.kind}${s.vazio === true ? " seg-vazio" : ""}${s.tone !== undefined ? ` seg-${s.tone}` : ""}${s.nivel !== undefined ? ` nivel-${s.nivel}` : ""}`);
  if (s.title !== undefined) span.title = s.title;
  if (s.pct === undefined) {
    if (s.kind === "mcps") span.append(icone("plug", 12));
    span.append(el("span", "seg-valor", s.valor ?? s.text));
    if (s.extra !== undefined) span.append(el("span", "seg-extra", s.extra));
    return span;
  }
  if (s.rotulo !== undefined) span.append(el("span", "seg-rot", s.rotulo));
  if (s.medidor !== undefined) {
    // O desenho é do CSS (`.seg-medidor`): daqui só vão as contas, quantas colunas existem, quantas estão cheias e
    // quantos pontos tem a seguinte.
    const { cheias, resto } = pontosDoMedidor(s.pct, s.medidor);
    const medidor = el("span", "seg-medidor"); medidor.setAttribute("aria-hidden", "true");
    for (const [nome, valor] of [["--m-col", s.medidor], ["--m-cheias", cheias], ["--m-resto", resto]] as const) medidor.style.setProperty(nome, String(valor));
    span.append(medidor);
  }
  span.append(el("b", "seg-pct", `${s.pct}%`));
  if (s.resto !== undefined) span.append(el("span", "seg-resto", s.resto));
  return span;
}

/** Um grupo: o rótulo em cima (com o acessório dele, a última resposta ou a idade dos limites) e os segmentos embaixo. */
export function noDoGrupo(g: GrupoDeSegmentos): HTMLElement {
  const grupo = g.chave === "mcps" ? el("button", `grp grp-${g.chave}`) : el("span", `grp grp-${g.chave}`);
  if (grupo instanceof HTMLButtonElement) { grupo.type = "button"; grupo.setAttribute("aria-haspopup", "dialog"); grupo.setAttribute("aria-expanded", "false"); }
  const rotulo = el("span", "grp-rot", g.rotulo);
  if (g.acessorio !== undefined) {
    const extra = el("span", `grp-extra seg-${g.acessorio.kind}`, g.acessorio.text);
    if (g.acessorio.title !== undefined) extra.title = g.acessorio.title;
    rotulo.append(extra);
  }
  const valor = el("span", "grp-val"); valor.append(...g.itens.map(noDoSegmento));
  // Grupo de um valor só: a dica dele vale no bloco inteiro, e não só em cima do número.
  const unico = g.itens.length === 1 ? g.itens[0]?.title : undefined;
  if (unico !== undefined) grupo.title = unico;
  grupo.append(rotulo, valor);
  return grupo;
}

/** Um grupo de um valor só que não vem dos segmentos (o Zoom da janela), no mesmo desenho dos outros. */
export function noDoGrupoAvulso(chave: string, rotulo: string, valor: HTMLElement): HTMLElement {
  const grupo = el("span", `grp grp-${chave}`), linha = el("span", "grp-val");
  linha.append(valor); grupo.append(el("span", "grp-rot", rotulo), linha);
  return grupo;
}
