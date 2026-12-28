/**
 * Tirar da lateral uma página de adicional (Acervo, Conta Google, E-mail, Computador, Navegador) e trazê-la de volta
 * (parte pura, testável em Node). Ter o acesso não obriga a pessoa a ver a linha: o × ao lado dela a tira, e o bloco
 * "Páginas na lateral", em Módulos, a devolve. Vale também para o super admin, que tem as cinco pelo papel.
 *
 * É só a linha: a página continua do app (paleta, links e o agente no Navegador seguem funcionando), nada é apagado na
 * máquina e a assinatura não muda. Quem decide se a página existe é outra regra (shared/paginas-de-adicional.ts). A
 * escolha é deste computador e vale para todas as máquinas: é gosto da pessoa, não estado da máquina.
 */
import { PAGINAS_DE_ADICIONAL } from "../../shared/paginas-de-adicional.js";
import { PAGINAS_ESCONDIVEIS } from "../../shared/sem-paginas.js";

export const CHAVE_FORA_DA_LATERAL = "paginasForaDaLateral";
export interface PaginaNaLateral { id: string; rotulo: string; linha: string; oQueE: string }

/** As páginas que a pessoa pode tirar, na ordem da lateral. */
export const PAGINAS_TIRAVEIS: readonly PaginaNaLateral[] = PAGINAS_ESCONDIVEIS.filter((p) => PAGINAS_DE_ADICIONAL.includes(p.id)).map(({ id, rotulo, linha, oQueE }) => ({ id, rotulo, linha, oQueE }));

/** As páginas que a pessoa tirou (o texto do localStorage); nada gravado ou texto estragado = nenhuma. */
export function lerForaDaLateral(texto: string | null): string[] {
  let v: unknown;
  try { v = JSON.parse(texto ?? "[]"); } catch { return []; }
  return Array.isArray(v) ? PAGINAS_TIRAVEIS.map((p) => p.id).filter((id) => v.includes(id)) : [];
}
/** A lista depois de tirar (`mostrar` falso) ou devolver uma página; id que não é de página tirável não entra. */
export const mudarForaDaLateral = (fora: readonly string[], id: string, mostrar: boolean): string[] =>
  PAGINAS_TIRAVEIS.map((p) => p.id).filter((p) => (p === id ? !mostrar : fora.includes(p)));
