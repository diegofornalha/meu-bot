/**
 * Adicionais do app que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts): quem tem cada um e onde ele
 * roda, a regra pura. São duas perguntas separadas: o **direito** (a conta) e o **módulo** (ligado em cada máquina,
 * importado do repositório dele). Sem Electron: testável com node --test. O estado com a oferta, o "Assinar" e a
 * releitura da conta estão em adicional.ts.
 */
import type { RegraDoAdicional } from "../../shared/adicionais";
import type { ModulosLista } from "../../shared/ipc";
import type { AcessoProduto } from "./licenca";

/** O direito ao adicional. Sem ele, o módulo ligado na máquina não faz nada, e o cartão é a oferta. */
export interface DireitoAoAdicional { liberado: boolean; incluido: boolean; peloTeste?: true }

/**
 * - Super admin (conta Pro sem prazo): o adicional vem incluído. Não depende de o add-on estar na licença: um catálogo
 *   vazio no ambiente não o tira dele.
 * - Os outros: só com o add-on em dia na licença da conta ("ok"; ausente, vencida ou sem licença lida = sem o
 *   adicional).
 * - No teste grátis do Pro (`teste`, licenca.ts › testeOk), sem o add-on, o adicional cuja regra diz `teste`: liberado,
 *   para a pessoa testar com todos os recursos. Acabou o teste, sai junto.
 *
 * Com o direito, falta o módulo: é ele que liga o adicional em cada máquina (`adicionalRodaNaMaquina`).
 */
export function direitoAoAdicional(regra: Pick<RegraDoAdicional, "teste">, addon: AcessoProduto, superAdmin: boolean, teste = false): DireitoAoAdicional {
  if (superAdmin) return { liberado: true, incluido: true };
  if (regra.teste && teste && addon !== "ok") return { liberado: true, incluido: false, peloTeste: true };
  return { liberado: addon === "ok", incluido: false };
}

/**
 * O módulo de um adicional está ligado na máquina, pelo que a listagem dos módulos dela devolveu (ele vem do
 * repositório do adicional, importado em "Meus módulos"). null = a máquina não respondeu: fica o que se sabia.
 */
export function moduloLigadoNasListas(listas: readonly Pick<ModulosLista, "erroMaquina" | "modulos">[], id: string): boolean | null {
  if (listas.some((l) => l.erroMaquina !== null)) return null;
  return listas.some((l) => l.modulos.some((m) => m.id === id && m.estado.ligado));
}

/**
 * O recurso do adicional roda no processo principal? Com o direito e o módulo ligado em pelo menos uma máquina: o
 * processo é um só para todas as janelas, e sem máquina nenhuma com o módulo não há quem o use.
 */
export const adicionalRodaNoApp = (d: Pick<DireitoAoAdicional, "liberado">, maquinas: readonly string[]): boolean => d.liberado && maquinas.length > 0;
/** E na janela desta máquina? Com o direito e o módulo ligado nela. */
export const adicionalRodaNaMaquina = (d: Pick<DireitoAoAdicional, "liberado">, maquinas: readonly string[], maquina: string): boolean => d.liberado && maquinas.includes(maquina);
