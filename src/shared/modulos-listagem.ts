/**
 * O que a listagem dos módulos de uma máquina (main/modulos/modulos.ts › listarModulos) diz de um módulo: se ele está
 * ligado e o que a página pode afirmar dele. Quem pergunta: os três que guardam "em que máquina o módulo de X está
 * ligado" (o Tema pelo chat, main/tema; os módulos do app que se instalam, shared/modulos-do-app.ts; os adicionais com
 * repositório, main/licenca/adicional.ts) e a página Módulos da janela (os cartões e a cobrinha).
 *
 * A regra é uma só: o importado que a máquina tem e este computador não conseguiu mostrar (`naoMostrados`: a cópia do
 * repositório não está aqui e não deu para baixar, ou ela traz outro módulo) conta pelo que a máquina disse dele. Não
 * aparecer na lista não é ter saído da máquina.
 *
 * Puro (main e janela usam), sem DOM nem Electron, com teste (scripts/tests/modulos-importado-sem-copia.test.mjs).
 */

/** O que a listagem traz de cada lista da máquina: o bastante para saber quem está ligado. */
export interface ListaDaMaquina {
  erroMaquina: string | null;
  modulos: readonly { id: string; estado: { ligado: boolean } }[];
  naoMostrados?: readonly { id: string; ligado: boolean }[];
}

/**
 * O módulo `id` está ligado na máquina, pelo que a listagem dela devolveu? Conta o que a página mostra e o que a
 * máquina disse dos importados que este computador não conseguiu mostrar (`naoMostrados`: a cópia do repositório não
 * está aqui e não deu para baixar). Sem contar com eles, a listagem feita de um computador sem o git, ou sem rede até
 * o GitHub, dava por desligado o módulo que outro computador importou. null = a máquina não respondeu: fica o que se
 * sabia.
 */
export function moduloLigadoNaListagem(listas: readonly ListaDaMaquina[], id: string): boolean | null {
  if (listas.some((l) => l.erroMaquina !== null)) return null;
  return listas.some((l) => l.modulos.some((m) => m.id === id && m.estado.ligado) || (l.naoMostrados ?? []).some((m) => m.id === id && m.ligado));
}

/**
 * O módulo que a máquina tem e este computador não conseguiu mostrar, pelo que ela disse dele. Não há ficha: o cartão
 * não oferece "Instalar" (está instalado), nem "Abrir o módulo" ou "Ligar" (pedem a ficha).
 */
export type SemFicha = "ligado-sem-ficha" | "desligado-sem-ficha";
export const ehSemFicha = (x: unknown): x is SemFicha => x === "ligado-sem-ficha" || x === "desligado-sem-ficha";
/**
 * O que a página Módulos sabe de um módulo (moduloNaJanela): a ficha dele (`M`); "fora" = a máquina respondeu e não o
 * tem; "lendo" = a lista ainda não chegou; "sem-resposta" = a máquina não respondeu, e o cartão fica com o que o app
 * já sabia dela; ou ele está na máquina, sem ficha neste computador (SemFicha).
 */
export type NaJanela<M> = M | "fora" | "lendo" | "sem-resposta" | SemFicha;
/** O que o cartão diz do módulo desligado na máquina e sem ficha aqui: deste computador não dá para ligar. */
export const DESLIGADO_SEM_FICHA = "O módulo está nesta máquina, desligado. Este computador não conseguiu mostrá-lo: o motivo está em Meus módulos.";

/**
 * O módulo `id` para a página Módulos da janela, pela listagem que ela tem em mãos (`listas` null = ainda não chegou;
 * `comErro`: a leitura falhou). O importado que a máquina tem e este computador não conseguiu mostrar não é "fora"
 * (não falta instalar) nem "sem-resposta" (a máquina respondeu; o que falta é a cópia neste computador, que a listagem
 * seguinte tenta baixar de novo): vem com o que ela disse dele.
 */
export function moduloNaJanela<M extends { id: string }>(listas: readonly { erroMaquina: string | null; modulos: readonly M[]; naoMostrados?: readonly { id: string; ligado: boolean }[] }[] | null, comErro: boolean, id: string): NaJanela<M> {
  if (listas === null) return comErro ? "sem-resposta" : "lendo";
  if (listas.some((l) => l.erroMaquina !== null)) return "sem-resposta";
  for (const l of listas) { const m = l.modulos.find((x) => x.id === id); if (m !== undefined) return m; }
  const semFicha = listas.flatMap((l) => l.naoMostrados ?? []).filter((x) => x.id === id);
  if (semFicha.length === 0) return "fora";
  return semFicha.some((x) => x.ligado) ? "ligado-sem-ficha" : "desligado-sem-ficha";
}

/**
 * O que "Meus módulos" diz quando não tem nenhum módulo para mostrar. `naoMostrados`: quantos a máquina tem e ficaram
 * de fora da lista; o motivo de cada um é um aviso da listagem, que a página põe logo acima desta frase.
 * `semResposta`: a máquina não respondeu nesta leitura (a página já diz o erro): não se afirma que ela está vazia.
 */
export function fraseSemImportados(naoMostrados: number, semResposta = false): string {
  if (semResposta) return "A máquina não respondeu: não deu para ver os módulos importados dela.";
  if (naoMostrados <= 0) return "Nenhum módulo importado nesta máquina ainda.";
  return naoMostrados === 1
    ? "Esta máquina tem 1 módulo importado que este computador não conseguiu mostrar. O motivo está logo acima."
    : `Esta máquina tem ${naoMostrados} módulos importados que este computador não conseguiu mostrar. O motivo de cada um está logo acima.`;
}
