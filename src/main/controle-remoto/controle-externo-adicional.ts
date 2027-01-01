/**
 * Controle externo (MCP) como adicional (add-on `meu-bot-controle-externo`), lado do main: se o cliente da pessoa
 * entra (lido a cada pedido pelo servidor, controle-remoto.ts), o estado que a seção de Configurações e o cartão da
 * página Módulos leem, o "Assinar" e a releitura da conta depois da compra. Vale pela licença da conta guardada no
 * app (`licencaDaConta`): sem internet, vale a
 * última lida, e não há consulta a cada pedido.
 */
import type { ControleExternoEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { ADDON_NAVEGADOR, semPaginasComAddons } from "../../shared/sem-paginas";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { atualizarConta, contaView } from "../conta/conta";
import { acessoAddonNaLicenca, proOk } from "../licenca/licenca";
import { licencaDaConta } from "../licenca/licenca-maquina";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { caps } from "../app/variant";
import { getControleRemoto, getModulosDoAppHosts } from "../app/settings";
import { MODULO_CONTROLE_EXTERNO, moduloDoAppEmAlguma } from "../../shared/modulos-do-app";
import { ADDON_CONTROLE_EXTERNO, origemDoControleExterno, pedeModuloDoControle, type OrigemDoControleExterno } from "./controle-externo-adicional-core";

/**
 * A origem pela conta meu-bot: super admin, Pro ou o adicional. O meu-bot-admin conta como super admin: é a ferramenta
 * de quem administra (suporte_mensagens e suporte_enviar só existem nele), não um produto à venda.
 */
function origemPelaConta(): OrigemDoControleExterno {
  const conta = contaView().conta, lic = licencaDaConta();
  return origemDoControleExterno(acessoAddonNaLicenca(lic, ADDON_CONTROLE_EXTERNO), lic !== null && proOk(lic.license), conta?.licenca.semPrazo === true || caps().supportAdmin);
}

/** O cliente MCP da pessoa pode entrar? O portão único do servidor (controle-remoto.ts › handle) e do "ligar". */
export const controleExternoLiberado = (): boolean => origemPelaConta() !== null;

/**
 * O `semPaginas` que vale para o controle externo: o da ficha, menos o Navegador quando a conta tem o acesso que o
 * devolve à lateral (o Pro, o adicional ou o super admin; a mesma volta de renderer.ts › paginasDaLicenca). Sem isto, no
 * Claude Code Compartilhado a página existia e as ferramentas nav_* não. É só a lista: quem abre o Navegador é
 * `browser:open`, que confere a licença da máquina, e o 🤖 desligado continua barrando.
 */
export function semPaginasDoControle(): string[] {
  const conta = contaView().conta, lic = licencaDaConta();
  return semPaginasComAddons(caps().semPaginas, (addon) => addon === ADDON_NAVEGADOR
    && origemDoControleExterno(acessoAddonNaLicenca(lic, ADDON_NAVEGADOR), lic !== null && proOk(lic.license), conta?.licenca.semPrazo === true) !== null);
}

/** Este app pede o módulo para ligar o controle (controle-externo-adicional-core.ts › pedeModuloDoControle)? */
export const pedeModulo = (): boolean => pedeModuloDoControle(caps());
/**
 * Falta o módulo para ligar o controle? O módulo (o que o cartão da página Módulos instala, shared/modulos-do-app.ts)
 * tem de estar ligado em alguma máquina deste app. Só o "ligar" pergunta: o que já estava ligado antes de o módulo
 * existir continua, e o servidor não confere isto a cada pedido.
 */
export const faltaOModulo = (): boolean => pedeModulo() && !moduloDoAppEmAlguma(getModulosDoAppHosts(), MODULO_CONTROLE_EXTERNO);

/**
 * A seção de Configurações e o cartão da página Módulos: liberado (e por quê), ou a oferta do catálogo. `ligado` é o
 * interruptor da pessoa (Configurações), para o cartão dizer se o controle já está valendo.
 */
export async function estadoDoControleExterno(): Promise<ControleExternoEstado> {
  const origem = origemPelaConta(), logado = contaView().conta !== null;
  if (origem !== null) return { liberado: true, ligado: getControleRemoto().ligado && caps().controleRemoto, incluido: origem === "super", peloPro: origem === "pro", pedeModulo: pedeModulo(), logado, aVenda: null };
  const o = await ofertaDoProduto(LOCAL_HOST, ADDON_CONTROLE_EXTERNO).catch(() => null);
  return { liberado: false, ligado: false, incluido: false, peloPro: false, pedeModulo: pedeModulo(), logado, aVenda: o?.aVenda ?? null };
}

/** "Assinar" da seção e do cartão: o checkout do adicional no navegador, o mesmo caminho do "Assinar" dos módulos. */
export const assinarControleExterno = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_CONTROLE_EXTERNO);

/** "Já assinei: conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirControleExterno(): Promise<ControleExternoEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[mcp] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDoControleExterno();
}
