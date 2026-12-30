/**
 * Status line (add-on `meu-bot-statusline`), lado do main: o estado que a linha de uso, o tutorial e o cartão da página
 * Módulos leem, o "Assinar" e a releitura da conta depois da compra, no molde dos adicionais que são recursos (licenca/adicional.ts).
 * Vale pela licença da conta (`licencaDaConta`), sem "Liberar na máquina": a coleta na máquina já é de todos.
 */
import type { ModuloAssinarResultado, StatuslineEstado } from "../../shared/ipc";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { atualizarConta, contaView } from "../conta/conta";
import { acessoAddonNaLicenca, acessoModulos, proOk } from "../licenca/licenca";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { isValidHost } from "../app/settings";
import { assertAcesso } from "../licenca/acesso";
import { ADDON_STATUSLINE, origemDaStatusline, type OrigemDaStatusline } from "./statusline-adicional-core";

/** A origem pela conta meu-bot: super admin, Pro ou o adicional. */
function origemPelaConta(): OrigemDaStatusline {
  const conta = contaView().conta, lic = licencaDaConta();
  return origemDaStatusline(acessoAddonNaLicenca(lic, ADDON_STATUSLINE), lic !== null && proOk(lic.license), conta?.licenca.semPrazo === true);
}

/** A linha de uso, o tutorial e o cartão da página Módulos: liberada (e por quê), ou a oferta do catálogo. */
export async function estadoDaStatusline(): Promise<StatuslineEstado> {
  const origem = origemPelaConta(), logado = contaView().conta !== null;
  if (origem !== null) return { liberado: true, ligado: true, incluido: origem === "super", peloPro: origem === "pro", logado, aVenda: null };
  const o = await ofertaDoProduto(LOCAL_HOST, ADDON_STATUSLINE).catch(() => null);
  return { liberado: false, ligado: false, incluido: false, peloPro: false, logado, aVenda: o?.aVenda ?? null };
}

/** "Assinar" do cartão e do tutorial: o checkout do adicional no navegador, o mesmo caminho do "Assinar" dos módulos. */
export const assinarStatusline = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_STATUSLINE);

/** "Já assinei, conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirStatusline(): Promise<StatuslineEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[statusline] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDaStatusline();
}

/**
 * Os canais do tutorial que gravam na máquina (instalar e escolher o que aparece): a conta (super admin, Pro ou o
 * adicional) ou a licença da máquina (o adicional ou o Pro, assertAcesso). A janela já esconde; aqui é a defesa. A
 * instalação pelo seletor e pelo admin não passa por aqui: a coleta continua de todos.
 */
export async function assertStatusline(host: string): Promise<void> {
  if (origemPelaConta() !== null) return;
  if (isValidHost(host) && acessoModulos(await lerLicenca(host), host, ADDON_STATUSLINE) === "ok") return;
  await assertAcesso(host);
}
