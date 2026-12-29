/**
 * O esforço do Claude: quanto ele pensa antes de responder. A escolha é por máquina, como a do modelo, e vai em cada
 * turno no cabeçalho `X-Meu-Bot-Claude-Effort`; o backend (backend-colima/esforco-claude.js) a passa à CLI. Sem escolha,
 * o turno vai sem o cabeçalho e vale o padrão da conta. Puro (main e renderer usam), com teste.
 */
export type EsforcoClaude = "low" | "medium" | "high" | "xhigh" | "max";
/** Do menor para o maior: é a ordem do menu e a das barrinhas do botão. */
export const ESFORCOS: readonly EsforcoClaude[] = ["low", "medium", "high", "xhigh", "max"];
export const ehEsforcoClaude = (v: unknown): v is EsforcoClaude => typeof v === "string" && (ESFORCOS as readonly string[]).includes(v);
export const CABECALHO_ESFORCO_CLAUDE = "X-Meu-Bot-Claude-Effort";

/** Os níveis que a máquina aceita (campo `esforcos` do /status), em ordem; [] = backend ou Claude Code sem a opção. */
export const lerEsforcos = (raw: unknown): EsforcoClaude[] => (Array.isArray(raw) ? ESFORCOS.filter((e) => (raw as unknown[]).includes(e)) : []);

const NOME: Readonly<Record<EsforcoClaude, string>> = { low: "Baixo", medium: "Médio", high: "Alto", xhigh: "Muito alto", max: "Máximo" };
const PARA_QUE: Readonly<Record<EsforcoClaude, string>> = {
  low: "responde mais rápido; bom para o simples",
  medium: "equilíbrio para o dia a dia",
  high: "pensa mais; bom para tarefa difícil",
  xhigh: "pensa bastante; gasta o limite de uso mais rápido",
  max: "pensa o máximo; o mais lento e o que mais gasta o limite de uso",
};

export interface ItemDoEsforco { nivel: EsforcoClaude | null; rotulo: string; desc: string; atual: boolean }
/** O menu: "Padrão" e os níveis da máquina. Uma escolha que a máquina não aceita (mais) conta como Padrão. */
export function menuDeEsforco(niveis: readonly EsforcoClaude[], escolha: EsforcoClaude | null): ItemDoEsforco[] {
  const vale = escolha !== null && niveis.includes(escolha) ? escolha : null;
  return [
    { nivel: null, rotulo: "Padrão", desc: "o que o Claude Code desta máquina já usa", atual: vale === null },
    ...niveis.map((n) => ({ nivel: n, rotulo: NOME[n], desc: PARA_QUE[n], atual: n === vale })),
  ];
}
/** O botão: quantas das cinco barrinhas acendem (0 = Padrão) e o texto do title. */
export function botaoDoEsforco(niveis: readonly EsforcoClaude[], escolha: EsforcoClaude | null): { barras: number; titulo: string } {
  const vale = escolha !== null && niveis.includes(escolha) ? escolha : null;
  return { barras: vale === null ? 0 : ESFORCOS.indexOf(vale) + 1, titulo: `Esforço do Claude nesta máquina: ${vale === null ? "Padrão" : NOME[vale]}` };
}
