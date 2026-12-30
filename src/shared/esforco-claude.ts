/**
 * O esforço do Claude: quanto ele pensa antes de responder. A escolha é por máquina, como a do modelo, e vai em cada
 * turno no cabeçalho `X-Meu-Bot-Claude-Effort`; o backend (backend-colima/esforco-claude.js) a passa à CLI. Sem o
 * cabeçalho vale o que o Claude Code da máquina já usa: é o "Padrão" do menu. Puro (main e renderer usam), com teste.
 *
 * Ver e escolher o nível é o adicional `meu-bot-esforco` (decisão do dono, 29 dez 2026: quanto mais esforço, mais o
 * limite de uso é gasto). Quem não o tem não vê o botão e todo turno vai em Baixo, esteja ele à venda ou não: antes da
 * venda só o super admin e a cortesia o têm. A escolha guardada não se perde e volta com a assinatura. Quem o tem e
 * ainda não escolheu nesta máquina começa no nível da conta dela: Máximo no super admin, Baixo nas outras.
 *
 * Ele é um adicional com repositório (src/shared/adicionais.ts): além do direito, pede o módulo dele ligado na máquina
 * da conversa. Onde não vale (sem o direito, ou sem o módulo ligado), não há medidor e o turno vai em Baixo
 * (`direitoOndeVale`); a escolha guardada fica e volta quando o módulo liga.
 */
export type EsforcoClaude = "low" | "medium" | "high" | "xhigh" | "max";
/** Do menor para o maior: é a ordem do menu e a das barrinhas do botão. */
export const ESFORCOS: readonly EsforcoClaude[] = ["low", "medium", "high", "xhigh", "max"];
export const ehEsforcoClaude = (v: unknown): v is EsforcoClaude => typeof v === "string" && (ESFORCOS as readonly string[]).includes(v);
/** O "Padrão" do menu, guardado como escolha: o turno vai sem o cabeçalho. Não é um nível, e o backend nunca o recebe. */
export const ESFORCO_PADRAO = "padrao";
/** O que as preferências guardam por máquina: um nível, ou o Padrão. Sem nada guardado, vale o nível em que a conta começa (esforcoInicial). */
export type EscolhaDeEsforco = EsforcoClaude | typeof ESFORCO_PADRAO;
export const ehEscolhaDeEsforco = (v: unknown): v is EscolhaDeEsforco => v === ESFORCO_PADRAO || ehEsforcoClaude(v);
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
/** O menu: "Padrão" e os níveis da máquina. `escolha` é o nível que vale (escolhaQueVale); um que a máquina não aceita (mais) conta como Padrão. */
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

/** O add-on que libera o medidor de esforço (licença da conta ou da máquina; o Pro não o inclui). A regra dele está na tabela dos adicionais (src/shared/adicionais.ts). */
export const ADDON_ESFORCO = "meu-bot-esforco";
/** O nível de todo turno onde o adicional não vale, e o de quem o tem e ainda não escolheu: o que menos gasta o limite de uso. */
export const ESFORCO_SEM_ADICIONAL: EsforcoClaude = "low";
/** O nível em que o super admin começa em cada máquina, enquanto não escolhe outro (decisão do dono, 29 dez 2026). */
export const ESFORCO_DO_SUPER: EsforcoClaude = "max";

/** O que as regras leem do direito ao adicional (DireitoAoAdicional no main, AdicionalEstado na janela): tem o medidor, e se é pela conta de super admin. */
export interface DireitoAoEsforco { liberado: boolean; incluido: boolean }

/**
 * O direito de quem tem o medidor nesta máquina; null onde o adicional não vale. `vale` é o que o app diz da máquina
 * da conversa: o direito e o módulo do adicional ligado nela (no main, `adicionalNoTurno`; na janela,
 * `adicionalLigado`). É a mesma pergunta para o botão e para o turno: onde um some, o outro vai em Baixo. Sem o
 * direito lido (null) ele não está provado, e vale o mesmo.
 */
export const direitoOndeVale = (d: DireitoAoEsforco | null, vale: boolean): DireitoAoEsforco | null => (vale && d !== null && d.liberado ? d : null);
/**
 * Só com o adicional: ele não vale aqui, e por isso não há medidor e o turno vai em Baixo. Não depende de ele estar à
 * venda. Sem o direito lido (null) ele não está provado, e vale o mesmo: o medidor só aparece para quem o tem.
 */
export const soComOEsforco = (e: DireitoAoEsforco | null): boolean => e === null || !e.liberado;
/** O nível de quem tem o medidor e ainda não escolheu nesta máquina: Máximo no super admin, Baixo nas outras contas. */
export const esforcoInicial = (e: DireitoAoEsforco): EsforcoClaude => (e.incluido ? ESFORCO_DO_SUPER : ESFORCO_SEM_ADICIONAL);
/** O que o medidor mostra e o turno leva, para quem tem o adicional (null = Padrão): a escolha guardada, ou o nível inicial da conta. */
export const escolhaQueVale = (e: DireitoAoEsforco, guardada: EscolhaDeEsforco | null): EsforcoClaude | null => (guardada === ESFORCO_PADRAO ? null : guardada ?? esforcoInicial(e));
/** O nível que vai no turno (null = sem o cabeçalho, o Padrão): Baixo onde o adicional não vale (`e` null, de `direitoOndeVale`); onde vale, a escolha que vale. */
export const esforcoDoTurno = (e: DireitoAoEsforco | null, guardada: EscolhaDeEsforco | null): EsforcoClaude | null => (e === null || soComOEsforco(e) ? ESFORCO_SEM_ADICIONAL : escolhaQueVale(e, guardada));
