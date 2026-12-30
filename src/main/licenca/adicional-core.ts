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

/** A leitura que deu certo vale por este tempo: depois dele, a próxima pergunta da janela lê a máquina de novo. */
export const LEITURA_VALE_MS = 5 * 60_000;

/**
 * A leitura, fora da página Módulos, dos módulos que se instalam em cada máquina. O app anota o módulo quando a página lista
 * os módulos e quando ele mesmo liga, desliga ou remove um; mas a janela que abre direto na conversa não passa por lá,
 * e o módulo instalado por outro computador (ou por outro app neste Mac, que guarda as configurações dele) deixava o
 * adicional parado até a pessoa abrir a página. Então, na primeira pergunta da janela de uma máquina, o app lê nela só
 * os módulos de `ids` (`ler`: um comando) e entrega o que ela disse de cada um (`entregar`).
 *
 * Uma leitura por máquina de cada vez; a que deu certo vale por LEITURA_VALE_MS (o módulo pode ter sido instalado ou
 * removido por outro computador com este app aberto); a máquina que não respondeu (`null`, ou a leitura lançou) é
 * lida de novo na próxima pergunta, sem intervalo: quem reconecta em seguida não espera. Não lança.
 */
export function criarLeituraDosModulos(dep: { ler(maquina: string, ids: readonly string[]): Promise<Record<string, boolean> | null>; agora(): number; erro(maquina: string, e: unknown): void }): (maquina: string, ids: readonly string[], entregar: (id: string, ligado: boolean) => void) => void {
  const pes = new Map<string, "lendo" | { lidaEm: number }>();
  return (maquina, ids, entregar) => {
    const pe = pes.get(maquina);
    if (pe === "lendo" || (pe !== undefined && dep.agora() - pe.lidaEm < LEITURA_VALE_MS)) return;
    pes.set(maquina, "lendo");
    void (async (): Promise<void> => {
      let lido: Record<string, boolean> | null = null;
      try { lido = await dep.ler(maquina, ids); } catch (e) { dep.erro(maquina, e); }
      if (lido === null) { pes.delete(maquina); return; }
      pes.set(maquina, { lidaEm: dep.agora() });
      for (const [id, ligado] of Object.entries(lido)) {
        try { entregar(id, ligado); } catch (e) { dep.erro(maquina, e); }
      }
    })();
  };
}

/**
 * O recurso do adicional roda no processo principal? Com o direito e o módulo ligado em pelo menos uma máquina: o
 * processo é um só para todas as janelas, e sem máquina nenhuma com o módulo não há quem o use.
 */
export const adicionalRodaNoApp = (d: Pick<DireitoAoAdicional, "liberado">, maquinas: readonly string[]): boolean => d.liberado && maquinas.length > 0;
/** E na janela desta máquina? Com o direito e o módulo ligado nela. */
export const adicionalRodaNaMaquina = (d: Pick<DireitoAoAdicional, "liberado">, maquinas: readonly string[], maquina: string): boolean => d.liberado && maquinas.includes(maquina);
