/**
 * Mais contas do Claude (add-on `meu-bot-contas-claude`): o que o main e a janela precisam combinar. No plano gratuito a
 * pessoa conecta só a conta dela; mais de uma é do Pro (o teste grátis conta) ou do adicional. A trava só existe onde o
 * adicional está à venda no catálogo do canal, e o Claude Code Compartilhado fica de fora: lá cada pessoa precisa pôr a
 * conta dela no rodízio. Puro: testável com node --test.
 */
/** O add-on que libera mais de uma conta do Claude (licença da conta ou da máquina; o Pro também libera). */
export const ADDON_CONTAS_CLAUDE = "meu-bot-contas-claude";
/** A página dele no Marketplace (console da conta), quando o catálogo não traz o slug. */
export const SLUG_CONTAS_CLAUDE = "mais-contas-do-claude";

/** O que as regras leem de cada conta da máquina (ContaClaude, shared/ipc/agente.ts). */
export interface ContaNoPlano { id: string; padrao: boolean; global?: boolean; logada: boolean; ordem: number; /** Entrou como conta a mais, com o adicional já à venda. */ doPlano?: boolean; /** Fora do rodízio porque o plano que a trouxe acabou. */ pausada?: boolean }

/** As contas da própria pessoa: as adicionadas (mesmo com o login pela metade) e o login da máquina, se está logado. As do admin não contam. */
export const contasDaPessoa = <T extends ContaNoPlano>(contas: readonly T[]): T[] => contas.filter((c) => c.global !== true && (!c.padrao || c.logada));

export type VereditoDaConta = "livre" | "do-plano" | "assinar";
/**
 * Adicionar uma conta agora:
 * - "livre": o Compartilhado, o adicional fora de venda (ou catálogo sem resposta), ou a primeira conta da pessoa;
 * - "do-plano": conta a mais de quem tem direito; fica marcada, porque só vale enquanto o direito durar;
 * - "assinar": conta a mais sem o direito.
 */
export function vereditoDaNovaConta(p: { compartilhado: boolean; aVenda: boolean; liberado: boolean; contas: readonly ContaNoPlano[] }): VereditoDaConta {
  if (p.compartilhado || !p.aVenda || contasDaPessoa(p.contas).length === 0) return "livre";
  return p.liberado ? "do-plano" : "assinar";
}

/**
 * As contas que devem estar pausadas. Com o direito, nenhuma. Sem ele (o teste ou a assinatura acabou), as que entraram
 * pelo plano; as de antes da venda nunca. A pessoa não fica sem conta: se nenhuma outra dela está logada, a mais antiga
 * das que entraram pelo plano continua respondendo.
 */
export function pausasDevidas(contas: readonly ContaNoPlano[], liberado: boolean): string[] {
  if (liberado) return [];
  const minhas = contasDaPessoa(contas), doPlano = minhas.filter((c) => c.doPlano === true);
  if (minhas.some((c) => c.doPlano !== true && c.logada)) return doPlano.map((c) => c.id);
  const fica = doPlano.filter((c) => c.logada).sort((a, b) => a.ordem - b.ordem)[0];
  return doPlano.filter((c) => c !== fica).map((c) => c.id);
}

/** As pausas de agora já são as devidas? */
export const pausasEmDia = (contas: readonly ContaNoPlano[], devidas: readonly string[]): boolean => {
  const agora = contas.filter((c) => c.pausada === true).map((c) => c.id);
  return agora.length === devidas.length && agora.every((id) => devidas.includes(id));
};
