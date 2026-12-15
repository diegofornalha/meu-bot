/**
 * Uma execução por chave de cada vez. Quem chama com outra em curso para a mesma chave não começa uma segunda:
 * recebe o resultado da primeira e passa a ouvir as linhas dela dali em diante.
 *
 * Nasceu da instalação do backend: a automática (acesso-fixa.ts) e a do botão "Instalar backend" rodavam juntas na
 * mesma máquina, as duas na mesma pasta `~/.meu-bot-install/backend`. A segunda limpava a pasta no meio da primeira,
 * que não achava mais um script e saía com código 127.
 */
export type Ouvinte = (linha: string) => void;

export function umaPorVez<R>(avisoAoEntrar: string): (chave: string, onLine: Ouvinte | undefined, rodar: (say: Ouvinte) => Promise<R>) => Promise<R> {
  const emCurso = new Map<string, { p: Promise<R>; ouvintes: Set<Ouvinte> }>();
  return (chave, onLine, rodar) => {
    const ja = emCurso.get(chave);
    if (ja !== undefined) {
      if (onLine !== undefined) { onLine(avisoAoEntrar); ja.ouvintes.add(onLine); }
      return ja.p;
    }
    const ouvintes = new Set<Ouvinte>(onLine === undefined ? [] : [onLine]);
    // Ouvinte que quebra (janela fechada) não derruba a instalação nem cala os outros.
    const say: Ouvinte = (l) => { for (const o of ouvintes) { try { o(l); } catch { /* segue */ } } };
    const p = (async () => rodar(say))().finally(() => { emCurso.delete(chave); });
    emCurso.set(chave, { p, ouvintes });
    return p;
  };
}
