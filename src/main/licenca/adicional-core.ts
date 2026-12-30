/**
 * Adicionais do app que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts): quem tem cada um e onde ele
 * roda, a regra pura. São duas perguntas separadas: o **direito** (a conta) e o **módulo** (ligado em cada máquina,
 * importado do repositório dele). Sem Electron: testável com node --test. O estado com a oferta, o "Assinar" e a
 * releitura da conta estão em adicional.ts.
 */
import type { RegraDoAdicional } from "../../shared/adicionais";
import type { ModulosLista } from "../../shared/ipc";
import { moduloLigadoNaListagem } from "../../shared/modulos-listagem";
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
 * repositório do adicional, importado em "Meus módulos"; o que este computador não conseguiu mostrar conta pelo que a
 * máquina disse dele). null = a máquina não respondeu: fica o que se sabia.
 */
export function moduloLigadoNasListas(listas: readonly Pick<ModulosLista, "erroMaquina" | "modulos" | "naoMostrados">[], id: string): boolean | null {
  return moduloLigadoNaListagem(listas, id);
}

/** A leitura que deu certo vale por este tempo: depois dele, a próxima pergunta da janela lê a máquina de novo. */
export const LEITURA_VALE_MS = 5 * 60_000;

/**
 * As importações de módulo em curso em cada máquina, e quantas já começaram nela. Importar no lugar de outro
 * repositório (o fork no lugar do original) desliga o módulo antigo antes de instalar o novo: no meio da troca a
 * máquina diz "desligado" de um módulo que a pessoa não tirou. Quem importa avisa o começo e chama, no fim, o que
 * `comecar` devolveu; quem lê os módulos fora da página (a leitura abaixo) pergunta aqui se cruzou com uma.
 */
export interface ImportacoesDeModulo {
  /** Começou uma importação nesta máquina. Devolve o aviso do fim (chamar duas vezes não conta duas). */
  comecar(maquina: string): () => void;
  emCurso(maquina: string): boolean;
  /** Quantas importações já começaram nesta máquina: quem leu compara o antes e o depois. */
  comecadas(maquina: string): number;
}
export function criarImportacoes(): ImportacoesDeModulo {
  const emCurso = new Map<string, number>(), comecadas = new Map<string, number>();
  return {
    comecar(maquina) {
      emCurso.set(maquina, (emCurso.get(maquina) ?? 0) + 1);
      comecadas.set(maquina, (comecadas.get(maquina) ?? 0) + 1);
      let aberta = true;
      return () => {
        if (!aberta) return;
        aberta = false;
        const n = (emCurso.get(maquina) ?? 1) - 1;
        if (n > 0) emCurso.set(maquina, n); else emCurso.delete(maquina);
      };
    },
    emCurso: (maquina) => emCurso.has(maquina),
    comecadas: (maquina) => comecadas.get(maquina) ?? 0,
  };
}

/**
 * A leitura, fora da página Módulos, dos módulos que se instalam em cada máquina. O app anota o módulo quando a página
 * lista os módulos e quando ele mesmo liga, desliga ou remove um; mas a janela que abre direto na conversa não passa
 * por lá, e o módulo instalado por outro computador (ou por outro app neste Mac, que guarda as configurações dele)
 * deixava o recurso parado até a pessoa abrir a página. Então, na primeira pergunta da janela de uma máquina, o app lê
 * nela só os módulos de `ids` (`ler`: um comando) e entrega o que ela disse de cada um (`entregar`).
 *
 * Uma leitura por máquina de cada vez; a que deu certo vale por LEITURA_VALE_MS (o módulo pode ter sido instalado ou
 * removido por outro computador com este app aberto); a máquina que não respondeu (`null`, ou a leitura lançou) é
 * lida de novo na próxima pergunta, sem intervalo: quem reconecta em seguida não espera. A leitura que cruza com uma
 * importação de módulo deste app na mesma máquina (`importacoes`) não vale: com uma em curso ela nem começa, e a que
 * começou durante a leitura a descarta como se a máquina não tivesse respondido. Sem isso, o "desligado" do meio de uma
 * troca de repositório desligaria o que depende do módulo (o Acesso pela web, na última máquina). Não lança.
 */
export function criarLeituraDosModulos(dep: { ler(maquina: string, ids: readonly string[]): Promise<Record<string, boolean> | null>; agora(): number; erro(maquina: string, e: unknown): void; importacoes: Pick<ImportacoesDeModulo, "emCurso" | "comecadas"> }): (maquina: string, ids: readonly string[], entregar: (id: string, ligado: boolean) => void) => void {
  const pes = new Map<string, "lendo" | { lidaEm: number }>();
  return (maquina, ids, entregar) => {
    const pe = pes.get(maquina);
    if (pe === "lendo" || (pe !== undefined && dep.agora() - pe.lidaEm < LEITURA_VALE_MS)) return;
    if (dep.importacoes.emCurso(maquina)) return;
    const comecadas = dep.importacoes.comecadas(maquina);
    pes.set(maquina, "lendo");
    void (async (): Promise<void> => {
      let lido: Record<string, boolean> | null = null;
      try { lido = await dep.ler(maquina, ids); } catch (e) { dep.erro(maquina, e); }
      if (lido === null || dep.importacoes.comecadas(maquina) !== comecadas) { pes.delete(maquina); return; }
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
