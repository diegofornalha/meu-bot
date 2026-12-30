/**
 * Adicionais do app que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts), lado do main: o direito e as
 * máquinas que o carregador dos recursos consulta (src/main/recursos/recursos.ts), o estado que o cartão da página
 * Módulos lê, o "Assinar", a releitura da conta depois da compra e a anotação de em que máquina o módulo de cada um
 * está ligado. Um caminho só para todos: antes cada adicional tinha os três canais dele (`fila:estado`,
 * `fila:assinar`, `fila:conferir`). A regra pura está em adicional-core.ts.
 *
 * O direito vale pela licença da conta (`licencaDaConta`), sem "Liberar na máquina". O módulo é da máquina: a pessoa
 * o importa do repositório do adicional (Módulos › Meus módulos, pelo "Instalar" do cartão), e o app anota o que cada
 * máquina disse por último: na listagem dos módulos dela, como faz com o Tema pelo chat
 * (src/main/tema/tema-adicional.ts), e numa leitura só disso quando a janela dela abre (`lerModulosNaAbertura`).
 */
import type { AdicionalEstado, ModuloAssinarResultado, ModulosLista } from "../../shared/ipc";
import { ADICIONAIS_DO_APP, regraDoAdicional, regraDoModulo, type RegraDoAdicional } from "../../shared/adicionais";
import { hostsDoAdicional, setAdicionalHost } from "../app/settings";
import { atualizarConta, contaView } from "../conta/conta";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { modulosLigados } from "../modulos/modulos";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { criarImportacoes, criarLeituraDosModulos, direitoAoAdicional, moduloLigadoNasListas, type DireitoAoAdicional } from "./adicional-core";
import { acessoAddonNaLicenca, testeOk } from "./licenca";
import { licencaDaConta } from "./licenca-maquina";

/** A regra do add-on que a janela pediu; o que não é um adicional da tabela é recusado (o payload vem da janela). */
function regraOuRecusa(addon: unknown): RegraDoAdicional {
  const regra = regraDoAdicional(addon);
  if (regra === null) throw new Error("este app não tem esse adicional");
  return regra;
}

/** O direito agora, com a conta guardada neste Mac: sem rede e sem esperar (o carregador dos recursos o consulta a cada mudança). */
export function direitoDoAdicional(regra: RegraDoAdicional): DireitoAoAdicional {
  const conta = contaView().conta, lic = licencaDaConta();
  return direitoAoAdicional(regra, acessoAddonNaLicenca(lic, regra.addon), conta?.licenca.semPrazo === true, lic !== null && testeOk(lic.license));
}

/** As máquinas em que o módulo deste adicional está ligado, pelo que cada uma disse por último. */
export const maquinasDoAdicional = (regra: RegraDoAdicional): readonly string[] => hostsDoAdicional(regra.modulo);

/**
 * O cartão da página Módulos, na janela desta máquina: o direito, se o módulo estava ligado nela na última leitura
 * (a lista da própria página diz o de agora) e, sem o direito, a oferta do catálogo (preço e página do Marketplace).
 */
export async function estadoDoAdicional(addon: unknown, host: string): Promise<AdicionalEstado> {
  const regra = regraOuRecusa(addon);
  const d = direitoDoAdicional(regra);
  const ligado = maquinasDoAdicional(regra).includes(host);
  const logado = contaView().conta !== null;
  if (d.liberado) return { ...d, ligado, logado, aVenda: null };
  const o = await ofertaDoProduto(LOCAL_HOST, regra.addon).catch(() => null);
  return { ...d, ligado, logado, aVenda: o?.aVenda ?? null };
}

/** "Assinar" do cartão: o checkout do adicional no navegador, o mesmo caminho do "Assinar" dos módulos. */
export const assinarAdicional = (addon: unknown): Promise<ModuloAssinarResultado> => assinarProduto(regraOuRecusa(addon).addon);

/** "Já assinei, conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirAdicional(addon: unknown, host: string): Promise<AdicionalEstado> {
  const regra = regraOuRecusa(addon);
  await atualizarConta().catch((e: unknown) => { log(`[adicional ${regra.addon}] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDoAdicional(regra.addon, host);
}

function anotar(regra: RegraDoAdicional, host: string, ligado: boolean): boolean {
  if (!setAdicionalHost(regra.modulo, host, ligado)) return false;
  log(`[adicional ${regra.addon}] ${host}: módulo ${ligado ? "ligado" : "desligado"}`);
  return true;
}
/**
 * A listagem dos módulos de uma máquina: anota, de cada adicional, se o módulo dele está ligado nela (máquina sem
 * resposta não muda nada). Devolve se algo mudou: quem chama confere os recursos de novo (`reaplicarRecursos`).
 */
export function anotarModulosDosAdicionais(host: string, listas: readonly ModulosLista[]): boolean {
  let mudou = false;
  for (const regra of ADICIONAIS_DO_APP) {
    const ligado = moduloLigadoNasListas(listas, regra.modulo);
    if (ligado !== null && anotar(regra, host, ligado)) mudou = true;
  }
  return mudou;
}
/**
 * As importações de módulo em curso, por máquina. Quem importa (ipc/client.ts › modulos:importar) avisa o começo e o
 * fim; a leitura abaixo não lê a máquina no meio de uma, e descarta o que leu se uma começou enquanto lia.
 */
export const importacoesDeModulo = criarImportacoes();
/**
 * A janela desta máquina perguntou por um adicional (ou pelo tema): se o app ainda não leu os módulos dela, ou leu há
 * mais de 5 minutos, lê agora, por trás (a resposta à janela não espera), e entrega o que ela disse de cada módulo de
 * `ids`.
 * Quem chama diz quais são e anota (`mudouModulo` no ipc/client.ts: o do Tema, os da tabela e os módulos do app que
 * se instalam). As regras de quando ler estão em adicional-core.ts (`criarLeituraDosModulos`).
 */
export const lerModulosNaAbertura = criarLeituraDosModulos({
  importacoes: importacoesDeModulo,
  ler: async (host, ids) => {
    const lido = await modulosLigados(host, ids);
    log(lido === null
      ? `[adicional] ${host}: não li na máquina os módulos que se instalam (ela não respondeu); fica o que eu sabia`
      : `[adicional] ${host}: módulos que se instalam, lidos na máquina (${Object.entries(lido).map(([id, l]) => `${id}=${l ? "ligado" : "não"}`).join(", ") || "nenhum"})`);
    return lido;
  },
  agora: () => Date.now(),
  erro: (host, e) => { log(`[adicional] ${host}: a leitura dos módulos que se instalam falhou: ${e instanceof Error ? e.message : String(e)}`); },
});
/** O app acabou de ligar, desligar ou remover um módulo nesta máquina: se é o de um adicional, anota. Devolve se mudou. */
export function moduloDoAdicionalMudou(host: string, id: string, ligado: boolean): boolean {
  const regra = regraDoModulo(id);
  return regra !== null && anotar(regra, host, ligado);
}
