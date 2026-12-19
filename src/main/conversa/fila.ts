/**
 * Fila de mensagens (add-on `meu-bot-fila`), lado do main: o estado que a caixa de escrever e o cartão da página
 * Módulos leem, o "Assinar" e a releitura da conta depois da compra. A regra pura está em fila-core.ts; a fila em si é
 * da janela (renderer/conversa/envio.ts). Vale pela licença da conta (`licencaDaConta`), sem "Liberar na máquina",
 * como os anexos: não há nada no backend da máquina.
 */
import type { FilaEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { atualizarConta, contaView } from "../conta/conta";
import { acessoAddonNaLicenca, testeOk } from "../licenca/licenca";
import { licencaDaConta } from "../licenca/licenca-maquina";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { getFilaEscolha } from "../app/settings";
import { ADDON_FILA, acessoAFila } from "./fila-core";

/** O cartão da página Módulos e a caixa de escrever: liberada e ligada, ou a oferta do catálogo (preço e página do Marketplace). */
export async function estadoDaFila(): Promise<FilaEstado> {
  const conta = contaView().conta, lic = licencaDaConta();
  const a = acessoAFila(acessoAddonNaLicenca(lic, ADDON_FILA), conta?.licenca.semPrazo === true, getFilaEscolha(), lic !== null && testeOk(lic.license));
  const logado = conta !== null;
  if (a.liberado) return { ...a, logado, aVenda: null };
  const o = await ofertaDoProduto(LOCAL_HOST, ADDON_FILA).catch(() => null);
  return { ...a, logado, aVenda: o?.aVenda ?? null };
}

/** "Assinar" do cartão: o checkout do adicional no navegador, o mesmo caminho do "Assinar" dos módulos. */
export const assinarFila = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_FILA);

/** "Já assinei, conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirFila(): Promise<FilaEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[fila] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDaFila();
}
