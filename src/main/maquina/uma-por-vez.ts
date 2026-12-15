/**
 * Uma execução por chave de cada vez. Quem chama com outra em curso para a mesma chave e a mesma `variante` não
 * começa uma segunda: recebe o resultado da primeira e passa a ouvir as linhas dela dali em diante. Com outra
 * `variante` (a instalação em outra porta, por exemplo) o pedido não é o mesmo: espera a que está em curso terminar
 * e só então roda, nunca junto.
 *
 * Nasceu da instalação do backend: a automática (acesso-fixa.ts) e a do botão "Instalar backend" rodavam juntas na
 * mesma máquina, as duas na mesma pasta `~/.meu-bot-install/backend`. A segunda limpava a pasta no meio da primeira,
 * que não achava mais um script e saía com código 127.
 */
export type Ouvinte = (linha: string) => void;

export function umaPorVez<R>(avisoAoEntrar: string, avisoAoEsperar: string): (chave: string, variante: string, onLine: Ouvinte | undefined, rodar: (say: Ouvinte) => Promise<R>) => Promise<R> {
  const emCurso = new Map<string, { p: Promise<R>; variante: string; ouvintes: Set<Ouvinte> }>();
  const avisar = (onLine: Ouvinte | undefined, texto: string): void => { try { onLine?.(texto); } catch { /* segue */ } };
  const chamar = (chave: string, variante: string, onLine: Ouvinte | undefined, rodar: (say: Ouvinte) => Promise<R>): Promise<R> => {
    const ja = emCurso.get(chave);
    if (ja !== undefined && ja.variante !== variante) {
      avisar(onLine, avisoAoEsperar);
      // Olha de novo ao terminar: outra chamada pode ter entrado na frente.
      return ja.p.then(() => undefined, () => undefined).then(() => chamar(chave, variante, onLine, rodar));
    }
    if (ja !== undefined) {
      avisar(onLine, avisoAoEntrar);
      if (onLine !== undefined) ja.ouvintes.add(onLine);
      return ja.p;
    }
    const ouvintes = new Set<Ouvinte>(onLine === undefined ? [] : [onLine]);
    // Ouvinte que quebra (janela fechada) não derruba a instalação nem cala os outros.
    const say: Ouvinte = (l) => { for (const o of ouvintes) { try { o(l); } catch { /* segue */ } } };
    const p = (async () => rodar(say))().finally(() => { emCurso.delete(chave); });
    emCurso.set(chave, { p, variante, ouvintes });
    return p;
  };
  return chamar;
}
