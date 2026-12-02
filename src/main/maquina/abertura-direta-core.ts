/**
 * Abrir direto na conversa: quem tem sessão e um bot só não precisa escolher numa lista de um item. Puro: testável
 * com node --test; quem abre janela é o picker.ts (abrirAppOuSeletor), chamado na partida e no clique do Dock.
 *
 * O seletor continua existindo para todo o resto: sem sessão (o cartão de login), com dois ou mais bots, no admin
 * (a lista é de pessoas) e pelo menu Arquivo, que sempre o abre (é lá que se instala, renomeia e remove).
 */
export interface EntradaAberturaDireta {
  /** Há sessão da conta e ela pode abrir máquina (picker.ts, podeAbrirMaquina). */
  podeAbrir: boolean;
  /** App de quem dá suporte (a lista é de pessoas) ou sem lista nenhuma: nunca abre direto por esta regra. */
  admin: boolean;
  /** As máquinas que o seletor mostraria, na ordem dele. */
  hosts: readonly string[];
  /** O alias do "Este Windows" (WSL): pode ainda precisar do preparo, que só o seletor oferece. null fora do Windows. */
  wsl: string | null;
}

/** A máquina a abrir sem passar pelo seletor, ou null para o seletor de sempre. */
export function aberturaDireta(i: EntradaAberturaDireta): string | null {
  if (!i.podeAbrir || i.admin || i.hosts.length !== 1) return null;
  const unica = i.hosts[0];
  if (unica === undefined || unica === i.wsl) return null;
  return unica;
}
