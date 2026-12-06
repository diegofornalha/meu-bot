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
 *
 * App de máquina fixa (`caps.maquinaFixa`): a mesma ideia, com uma máquina remota no lugar de Este Mac, no Mac e no
 * Windows. "maquina-fixa" abre a janela dela; "sem-maquina-fixa" é o computador que ainda não tem o acesso a ela.
 */
export type AberturaSoEsteMac =
  | { destino: "seletor" }
  | { destino: "login" }
  | { destino: "este-mac"; ignorado: string | null }
  /** App de máquina fixa (`caps.maquinaFixa`), com a conta entrada e a máquina configurada: direto a janela dela. */
  | { destino: "maquina-fixa"; host: string; ignorado: string | null }
  /** App de máquina fixa cuja máquina não está no ~/.ssh/config deste computador: o seletor abre só para dizer isso. */
  | { destino: "sem-maquina-fixa"; host: string };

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
  /** `caps().maquinaFixa`: o alias da máquina remota em que o app abre direto; null/ausente = o app não tem. */
  maquinaFixa?: string | null;
  /** O alias da máquina fixa está no ~/.ssh/config deste computador. */
  maquinaFixaExiste?: boolean;
}

export function aberturaSoEsteMac(i: EntradaSoEsteMac): AberturaSoEsteMac {
  const fixa = i.maquinaFixa ?? null;
  // Máquina fixa: vale em qualquer plataforma (é remota). Sem a conta, só o login; sem o alias, o seletor diz o que falta.
  if (fixa !== null) {
    if (!i.contaEntrada) return { destino: "login" };
    if (i.maquinaFixaExiste !== true) return { destino: "sem-maquina-fixa", host: fixa };
    return { destino: "maquina-fixa", host: fixa, ignorado: i.host !== null && i.host !== fixa ? i.host : null };
  }
  if (!i.soEsteMac || !i.hostLocal) return { destino: "seletor" };
  if (!i.contaEntrada) return { destino: "login" };
  return { destino: "este-mac", ignorado: i.host !== null && i.host !== i.hostLocalNome ? i.host : null };
}

/**
 * As máquinas que o seletor conhece: num app soEsteMac (com Este Mac), só a local; num app de máquina fixa, só ela (ou
 * nenhuma, se o alias não existe aqui). O seletor desses apps existe só para o login e não pode sondar as máquinas do
 * ~/.ssh/config (a sondagem instala guarda, CRM e pausa nelas sozinha).
 */
export function hostsDoSeletor(hosts: readonly string[], i: { soEsteMac: boolean; hostLocal: boolean; hostLocalNome: string; maquinaFixa?: string | null }): string[] {
  const fixa = i.maquinaFixa ?? null;
  if (fixa !== null) return hosts.filter((h) => h === fixa);
  return i.soEsteMac && i.hostLocal ? hosts.filter((h) => h === i.hostLocalNome) : [...hosts];
}

/** A máquina única do app (Este Mac num soEsteMac com host local, ou a fixa da ficha); null = o app tem lista de máquinas. */
export function maquinaUnicaDoApp(i: { soEsteMac: boolean; hostLocal: boolean; hostLocalNome: string; maquinaFixa?: string | null }): string | null {
  const fixa = i.maquinaFixa ?? null;
  if (fixa !== null) return fixa;
  return i.soEsteMac && i.hostLocal ? i.hostLocalNome : null;
}

/** O app abre numa máquina só (Este Mac ou a fixa): o menu oferece "abrir a janela dela" no lugar do seletor. */
export function rotuloDaMaquinaUnica(i: { soEsteMac: boolean; hostLocal: boolean; maquinaFixa?: string | null }): string | null {
  if ((i.maquinaFixa ?? null) !== null) return "Abrir a janela da máquina";
  return i.soEsteMac && i.hostLocal ? "Abrir a janela deste Mac" : null;
}
