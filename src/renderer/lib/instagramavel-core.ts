/**
 * Modo instagramável, a parte pura: onde cai na tela cada marca de uma leitura, o rótulo e a cor dela, e o texto dos
 * balões da lista. A tela é depuracao/instagramavel.ts; as marcas vêm do main (EventoDepuracao.marcas, do /ler).
 */

/** Quantas marcas ficam na página de uma vez: mais que isso vira o aviso "+N". */
export const MAX_CURSORES = 20;
/** Quantos balões cabem na lista de logs sem lugar na página; o mais antigo sai quando chega outro. */
export const LISTA_MAX = 6;
/** Por quanto tempo valem as marcas de uma leitura, por aba: depois disso a página pode ter mudado sem a janela ver. */
export const MARCAS_MS = 60_000;
/** Sem log nenhum por este tempo, a lista começa a esvaziar, para a tela não ficar cheia à toa. */
export const SILENCIO_MS = 20_000;
/** Na saída por silêncio, sai o balão mais antigo a cada SAIDA_MS; um log novo interrompe. */
export const SAIDA_MS = 2_500;

/**
 * A cor da marca do elemento n: a roda gira pelo ângulo áureo (~137,5°) a cada número, então vizinhos nunca se
 * parecem. É a mesma conta do número desenhado no print (MARCAR_SCRIPT em nav-api.ts): a mesma cor nos dois lugares.
 */
export function corDaMarca(n: number): string {
  return `hsl(${Math.round((n * 137.508) % 360)} 85% 55%)`;
}

/** Quanto texto cabe no balão de cada cursor. */
export const BALAO_MAX = 70;
const EMAIL_RE = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/gi;
const URL_RE = /\bhttps?:\/\/([^\s/?#]+)[^\s]*/gi;
/** O que vai para a tela (e para o vídeo): e-mail nunca; URL só o domínio, sem caminho, query nem fragmento. */
export function limparParaTela(s: string): string {
  return s.replace(URL_RE, (_m, host: string) => host.replace(/^www\./, "")).replace(EMAIL_RE, "•••@•••").replace(/\s+/g, " ").trim();
}
const VERBO_GMAIL: Record<string, string> = { "/status": "conferiu a conta", "/listar": "listou a caixa de entrada", "/ler": "leu um e-mail", "/apagar": "mandou um e-mail para a lixeira", "/restaurar": "restaurou um e-mail" };
/**
 * O balão da lista (e do cursor do agente): o que aquele log fez, em uma linha curta e sem dado pessoal. A nota é o recado de quem dirige o
 * app (vai inteira, limpa); no Gmail só a ação (o resumo tem assunto e conta); erro leva ✗. Vazio = o log não entra no
 * palco (fica só na faixa): /js e sondas não dizem nada a quem assiste.
 */
export function textoDoBalao(e: { origem: string; rota: string; ok: boolean; resumo: string }): string {
  // Sem informação para quem assiste (código rodando na página, sondas automáticas): não entra no palco.
  if (e.rota === "/js" || e.resumo.startsWith("sonda:")) return "";
  const base = e.origem === "gmail" ? `Gmail: ${VERBO_GMAIL[e.rota] ?? e.rota.replace(/^\//, "")}` : limparParaTela(e.resumo);
  if (base === "" || base === "ok") return "";
  const t = `${e.ok ? "" : "✗ "}${base}`;
  return t.length > BALAO_MAX ? `${t.slice(0, BALAO_MAX - 1).trimEnd()}…` : t;
}

/**
 * O ponto real de uma ação (px da página da aba, com a área visível vw × vh) na tela da janela, dado o retângulo do
 * webview: a escala é a razão entre os dois tamanhos (o zoom da aba). Fora do webview → null.
 */
export function pontoNaTela(p: { x: number; y: number; vw: number; vh: number }, r: { left: number; top: number; width: number; height: number }): { x: number; y: number } | null {
  if (p.vw <= 0 || p.vh <= 0 || r.width <= 0 || r.height <= 0) return null;
  const x = r.left + (p.x * r.width) / p.vw, y = r.top + (p.y * r.height) / p.vh;
  if (x < r.left || x > r.left + r.width || y < r.top || y > r.top + r.height) return null;
  return { x: Math.round(x), y: Math.round(y) };
}
/** Quem age, para a etiqueta do cursor do agente: "Claude Code (MCP) (claude-code)" → "Claude Code (MCP)". */
export function rotuloDoDono(dono: string | null): string {
  if (dono === null || dono.trim() === "") return "agente";
  return dono.replace(/\s*\([^()]*\)\s*$/, "").trim().slice(0, 32) || "agente";
}

/** Quanto do rótulo do elemento cabe ao lado do número. */
export const ROTULO_MAX = 28;
/** O que a marca diz: o número que o agente usa em clicar/digitar e o texto do elemento, limpo para a tela. */
export function rotuloDaMarca(n: number, rotulo: string): string {
  const t = limparParaTela(rotulo);
  return t === "" ? String(n) : `${n} ${t.length > ROTULO_MAX ? `${t.slice(0, ROTULO_MAX - 1).trimEnd()}…` : t}`;
}
/**
 * As marcas de uma leitura na tela da janela, dado o retângulo do webview da aba: cada item convertido como o ponto
 * (zoom da aba), o que cai fora do webview sai, e ficam no máximo `max`; `fora` = quantas não couberam nesse teto.
 */
export function marcasNaTela(m: { vw: number; vh: number; itens: readonly { n: number; x: number; y: number; rotulo: string }[] }, r: { left: number; top: number; width: number; height: number }, max: number = MAX_CURSORES): { itens: { n: number; x: number; y: number; rotulo: string }[]; fora: number } {
  const itens: { n: number; x: number; y: number; rotulo: string }[] = [];
  let fora = 0;
  for (const i of m.itens) {
    const p = pontoNaTela({ x: i.x, y: i.y, vw: m.vw, vh: m.vh }, r);
    if (p === null) continue;
    if (itens.length >= max) { fora++; continue; }
    itens.push({ n: i.n, x: p.x, y: p.y, rotulo: rotuloDaMarca(i.n, i.rotulo) });
  }
  return { itens, fora };
}

/** O voo de cada marca até o lugar dela: rápido no começo, suave na chegada (VOO_CURVA), uma depois da outra. */
export const VOO_MS = 520;
/** Quanto cada marca espera a anterior sair, na ordem dos números: a leitura parece uma varredura. */
export const VOO_INTERVALO_MS = 45;
/** Curva do voo: arranca rápido e desacelera devagar até parar no lugar (ease-out exponencial). */
export const VOO_CURVA = "cubic-bezier(.16, 1, .3, 1)";
/**
 * De onde sai cada marca: a que já estava na tela (mesmo número, leitura anterior) sai de onde estava; as novas saem
 * do lugar da marca anterior na ordem dos números, como um olho que percorre a página; a primeira nova sai de `inicio`.
 */
export function partidaDasMarcas(itens: readonly { n: number; x: number; y: number }[], antes: ReadonlyMap<number, { x: number; y: number }>, inicio: { x: number; y: number }): { x: number; y: number }[] {
  let anterior = inicio;
  return itens.map((i) => {
    const p = antes.get(i.n) ?? anterior;
    anterior = { x: i.x, y: i.y };
    return { x: p.x, y: p.y };
  });
}
/** Quanto cada marca fica na tela depois de chegar, no mínimo; a saída de cada uma cai em algum ponto de SAIDA_ESPALHA_MS depois. */
export const PERMANENCIA_MS = 2_000;
/** Janela em que as marcas vão saindo, cada uma num instante sorteado: parece que coisas estão acontecendo, não que a tela apagou. */
export const SAIDA_ESPALHA_MS = 2_500;
/** Quando a marca de ordem `k` termina o voo, em ms contados do desenho (as além do teto de marcas não esperam mais que a última). */
export const chegadaDaMarca = (k: number): number => Math.min(k, MAX_CURSORES - 1) * VOO_INTERVALO_MS + VOO_MS;
/**
 * Em quantos ms, contados do desenho, sai cada uma de `qtd` marcas: a chegada dela (as últimas voam depois), mais
 * PERMANENCIA_MS parada, mais um sorteio na janela de saída. Assim nenhuma sai antes de ficar parada o tempo todo.
 */
export function saidasDasMarcas(qtd: number, sorteio: () => number = Math.random): number[] {
  return Array.from({ length: qtd }, (_, k) => chegadaDaMarca(k) + PERMANENCIA_MS + Math.round(sorteio() * SAIDA_ESPALHA_MS));
}

/** Onde o rótulo fica em relação à ponta da seta: 0 = direita embaixo (o normal), 1 = direita em cima, 2 = esquerda embaixo, 3 = esquerda em cima. */
export type LadoDoRotulo = 0 | 1 | 2 | 3;
/** Tamanho da seta e deslocamentos do rótulo, iguais aos do style.css (.insta-marca svg, .insta-rotulo e .lado-N). */
const SETA_PX = 18, ROTULO_ALTURA = 18, ROTULO_DX = 13, ROTULO_DY = 14;
const caixaDoRotulo = (x: number, y: number, w: number, lado: LadoDoRotulo): { x0: number; y0: number; x1: number; y1: number } => {
  const x0 = lado < 2 ? x + ROTULO_DX : x - w, y0 = lado % 2 === 0 ? y + ROTULO_DY : y - ROTULO_ALTURA;
  return { x0, y0, x1: x0 + w, y1: y0 + ROTULO_ALTURA };
};
/**
 * O lado do rótulo de cada marca, para um não tapar o outro nem a seta de outra marca: na ordem, cada rótulo fica no
 * primeiro lado livre (direita embaixo, direita em cima, esquerda embaixo, esquerda em cima); sem lado livre, no normal.
 * `w` é a largura do rótulo já desenhado.
 */
export function ladosDosRotulos(itens: readonly { x: number; y: number; w: number }[]): LadoDoRotulo[] {
  const bate = (a: { x0: number; y0: number; x1: number; y1: number }, b: { x0: number; y0: number; x1: number; y1: number }): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const setas = itens.map((i) => ({ x0: i.x, y0: i.y, x1: i.x + SETA_PX, y1: i.y + SETA_PX }));
  const postos: { x0: number; y0: number; x1: number; y1: number }[] = [];
  return itens.map((i, k) => {
    const livre = ([0, 1, 2, 3] as const).find((lado) => {
      const c = caixaDoRotulo(i.x, i.y, i.w, lado);
      return !postos.some((o) => bate(c, o)) && !setas.some((o, j) => j !== k && bate(c, o));
    }) ?? 0;
    postos.push(caixaDoRotulo(i.x, i.y, i.w, livre));
    return livre;
  });
}
