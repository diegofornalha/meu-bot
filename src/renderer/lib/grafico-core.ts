/**
 * O bloco ```grafico da resposta: um JSON com barras, linhas ou pizza. Aqui só a parte pura (ler, conferir, contas do eixo
 * e texto); o desenho é de `desenhos.ts`. O que não passa na conferência continua um bloco de código, como sempre foi.
 */
export type TipoGrafico = "barras" | "linhas" | "pizza";
export interface SerieGrafico { nome: string; valores: (number | null)[] }
export interface Grafico { tipo: TipoGrafico; titulo: string; unidade: string; rotulos: string[]; series: SerieGrafico[] }

export const MAX_TEXTO = 20_000;
/** Seis cores conferidas para quem não distingue bem as cores; uma sétima série não ganha cor inventada. */
export const MAX_SERIES = 6;
const MAX_ROTULOS: Record<TipoGrafico, number> = { barras: 30, linhas: 120, pizza: 30 };
const TIPOS: readonly string[] = ["barras", "linhas", "pizza"];

const texto = (v: unknown, max: number): string => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
const numero = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e15 ? v : undefined);

/** Lê o JSON do bloco; null quando não dá para desenhar com certeza (melhor o código do que um gráfico errado). */
export function lerGrafico(fonte: string): Grafico | null {
  if (fonte.length > MAX_TEXTO) return null;
  let j: Record<string, unknown>;
  try { const v: unknown = JSON.parse(fonte); if (typeof v !== "object" || v === null || Array.isArray(v)) return null; j = v as Record<string, unknown>; } catch { return null; }
  if (typeof j["tipo"] !== "string" || !TIPOS.includes(j["tipo"])) return null;
  const tipo = j["tipo"] as TipoGrafico;
  if (!Array.isArray(j["rotulos"]) || !Array.isArray(j["series"])) return null;
  const rotulos = j["rotulos"].map((r) => texto(r, 60));
  if (rotulos.length === 0 || rotulos.length > MAX_ROTULOS[tipo] || rotulos.includes("")) return null;
  if (j["series"].length === 0 || j["series"].length > (tipo === "pizza" ? 1 : MAX_SERIES)) return null;
  const series: SerieGrafico[] = [];
  for (const [i, s] of (j["series"] as unknown[]).entries()) {
    const o = typeof s === "object" && s !== null ? (s as Record<string, unknown>) : {};
    if (!Array.isArray(o["valores"]) || o["valores"].length !== rotulos.length) return null;
    const valores = o["valores"].map(numero);
    if (valores.includes(undefined) || valores.every((v) => v === null)) return null;
    series.push({ nome: texto(o["nome"], 40) || (j["series"].length > 1 ? `Série ${i + 1}` : "Valor"), valores: valores as (number | null)[] });
  }
  if (tipo === "pizza" && (series[0]?.valores.some((v) => v === null || v < 0) !== false || soma(series[0].valores) <= 0)) return null;
  return { tipo, titulo: texto(j["titulo"], 120), unidade: texto(j["unidade"], 12), rotulos, series };
}

const soma = (v: readonly (number | null)[]): number => v.reduce<number>((a, b) => a + (b ?? 0), 0);

/** Número em português com a unidade: moeda antes, "%" colado, o resto depois. */
export function formatar(v: number | null, unidade: string, curto = false): string {
  if (v === null) return "–";
  const moeda = /^(R\$|US\$|\$|€|£)$/.test(unidade);
  const n = new Intl.NumberFormat("pt-BR", curto && Math.abs(v) >= 10_000 ? { notation: "compact", maximumFractionDigits: 1 } : { minimumFractionDigits: moeda && !Number.isInteger(v) ? 2 : 0, maximumFractionDigits: 2 }).format(v);
  if (unidade === "") return n;
  if (moeda) return v < 0 ? `-${unidade} ${n.slice(1)}` : `${unidade} ${n}`;
  return unidade === "%" ? `${n}%` : `${n} ${unidade}`;
}

/** Marcas redondas do eixo (passos de 1, 2 ou 5), cobrindo os valores. As barras sempre partem do zero. */
export function marcas(valores: readonly (number | null)[], comZero: boolean, quantas = 4): number[] {
  const v = valores.filter((x): x is number => x !== null);
  let min = Math.min(...v), max = Math.max(...v);
  if (comZero || (min >= 0 && min < max * 0.5)) { min = Math.min(0, min); max = Math.max(0, max); }
  if (min === max) { const folga = Math.abs(min) || 1; min -= min === 0 ? 0 : folga / 2; max += folga / 2; }
  const bruto = (max - min) / quantas, base = 10 ** Math.floor(Math.log10(bruto)), r = bruto / base;
  const passo = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * base;
  const de = Math.floor(min / passo + 1e-9), ate = Math.ceil(max / passo - 1e-9);
  return Array.from({ length: ate - de + 1 }, (_, i) => Number(((de + i) * passo).toPrecision(12)));
}

export interface Fatia { rotulo: string; valor: number; parte: number }
/** Fatias da maior para a menor; da sétima em diante viram "Outros", com a soma. */
export function fatias(g: Grafico): Fatia[] {
  const v = g.series[0]?.valores ?? [], total = soma(v);
  const todas = g.rotulos.map((rotulo, i) => ({ rotulo, valor: v[i] ?? 0, parte: (v[i] ?? 0) / total })).filter((f) => f.valor > 0).sort((a, b) => b.valor - a.valor);
  if (todas.length <= MAX_SERIES) return todas;
  const resto = todas.slice(MAX_SERIES - 1), valor = resto.reduce((a, f) => a + f.valor, 0);
  return [...todas.slice(0, MAX_SERIES - 1), { rotulo: `Outros (${resto.length})`, valor, parte: valor / total }];
}

/** A tabela em texto, para colar numa planilha (é o que o botão Copiar leva). */
export const emPlanilha = (g: Grafico): string =>
  [["", ...g.series.map((s) => s.nome)], ...g.rotulos.map((r, i) => [r, ...g.series.map((s) => { const v = s.valores[i] ?? null; return v === null ? "" : String(v).replace(".", ","); })])].map((l) => l.join("\t")).join("\n");
