/**
 * Mais contas do Claude (add-on `meu-bot-contas-claude`): o que o main e a janela precisam combinar. No plano gratuito a
 * pessoa conecta só a conta dela; mais de uma é do Pro (o teste grátis conta) ou do adicional. A trava só existe onde o
 * adicional está à venda no catálogo do canal, e o Claude Code Compartilhado fica de fora: lá cada pessoa precisa pôr a
 * conta dela no rodízio. Desde jan 2027 o adicional é também um módulo que se instala (shared/modulos-do-app.ts ›
 * MODULO_CONTAS_CLAUDE): o direito é da conta, e o módulo diz em que máquina ele vale. Com o direito e sem o módulo
 * ligado na máquina, ela fica como sem o adicional: as contas a mais pausadas, e a da pessoa respondendo.
 * Puro: testável com node --test.
 */
import { paginaDoApp } from "./sem-paginas.js";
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

/**
 * Este app pede o módulo para as contas a mais valerem na máquina? Só o app que mostra o cartão dele: tem conversa,
 * não é de máquina fixa (o Compartilhado não tem a trava) e tem a página Módulos. O app de administração, que lê as
 * contas das máquinas dos clientes, fica de fora: ele não instala módulo nem pausa a conta de ninguém por isso.
 */
export function pedeModuloDasContas(c: { chat: boolean; maquinaFixa: string | null; paginaUnica: string | null; semPaginas: readonly string[] }): boolean {
  if (!c.chat || c.maquinaFixa !== null) return false;
  return c.paginaUnica === null ? paginaDoApp(c.semPaginas, "modulos") : c.paginaUnica === "modulos";
}

/**
 * O que a lista de contas faz quando o direito não vale na máquina (para pausar, ou para recusar a conta nova):
 * - "vale": a conta tem o direito, e o módulo está ligado (ou este app não o pede);
 * - "perguntar": tem o direito e o app anotou o módulo como fora: antes de pausar ou recusar, pergunta à máquina agora
 *   (a anotação pode ser velha: outro computador pode tê-lo instalado);
 * - "sem-direito": a conta não tem o adicional; o módulo não muda nada.
 */
export type PassoDoModulo = "vale" | "perguntar" | "sem-direito";
export function passoDoModulo(direito: boolean, pede: boolean, anotado: boolean): PassoDoModulo {
  if (!direito) return "sem-direito";
  return !pede || anotado ? "vale" : "perguntar";
}
export const ERRO_SEM_MODULO_DAS_CONTAS = "Para usar mais de uma conta nesta máquina, instale o módulo: em Módulos › Adicionais, clique em Instalar no cartão Mais contas do Claude.";
export const ERRO_SEM_RESPOSTA_DO_MODULO = "Não consegui ver se o módulo Mais contas do Claude está ligado nesta máquina. Tente de novo daqui a pouco.";
