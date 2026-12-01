/**
 * App sem lista de máquinas (`caps.soEsteMac`, ficha de um derivado): para onde vai uma abertura (primeira instância,
 * Dock/Finder, segunda instância, atalho da mesa, menu). Puro: testável com node --test; quem abre janela é o main.ts
 * (openFromArgs) e o picker.ts (mostrarSeletorOuEsteMac).
 *
 * - "seletor": a regra de sempre (o app não é soEsteMac, ou não tem Este Mac, como no Windows): quem decide é o resto
 *   do openFromArgs.
 * - "login": sem conta entrada. O seletor abre, e sem sessão ele só mostra o cartão de login (nunca a lista); quando o
 *   login conclui, o main abre Este Mac e fecha o seletor (aoEntrar).
 * - "este-mac": com a conta entrada, direto na janela da máquina local. Um atalho da mesa para outra máquina (feito
 *   antes de o app virar soEsteMac) não tem lista para onde ir: abre Este Mac também, e `ignorado` diz qual era, para o log.
 */
export type AberturaSoEsteMac = { destino: "seletor" } | { destino: "login" } | { destino: "este-mac"; ignorado: string | null };

export interface EntradaSoEsteMac {
  soEsteMac: boolean;
  /** caps().hostLocal: o "local" (Este Mac) existe nesta plataforma. */
  hostLocal: boolean;
  /** Há sessão da conta neste app (e, no Gestão, com papel; aqui um derivado nunca é o Gestão). */
  contaEntrada: boolean;
  /** `--host=<x>` do argv (atalho da mesa); null = sem host. */
  host: string | null;
  /** O nome do host local ("local"), para não chamar o atalho dele de ignorado. */
  hostLocalNome: string;
}

export function aberturaSoEsteMac(i: EntradaSoEsteMac): AberturaSoEsteMac {
  if (!i.soEsteMac || !i.hostLocal) return { destino: "seletor" };
  if (!i.contaEntrada) return { destino: "login" };
  return { destino: "este-mac", ignorado: i.host !== null && i.host !== i.hostLocalNome ? i.host : null };
}

/**
 * As máquinas que o seletor conhece: num app soEsteMac (com Este Mac), só a local. O seletor desse app existe só para
 * o login e não pode sondar as máquinas do ~/.ssh/config (a sondagem instala guarda, CRM e pausa nelas sozinha).
 */
export function hostsDoSeletor(hosts: readonly string[], i: { soEsteMac: boolean; hostLocal: boolean; hostLocalNome: string }): string[] {
  return i.soEsteMac && i.hostLocal ? hosts.filter((h) => h === i.hostLocalNome) : [...hosts];
}
