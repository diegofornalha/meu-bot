/**
 * Um só ponto de gate dos módulos pagos no main (o renderer bloqueia na tela; na máquina o backend recusa de
 * novo: três camadas). Produto free (meu-bot): o módulo Pro exige o plano pro → "PRO_REQUIRED". Um app que exigisse
 * mais que o free precisaria do add-on `caps().produto` contratado e em vigor → "ASSINATURA_REQUIRED". Nunca decide
 * por variante: só por caps().planoExigido e caps().produto.
 */
import { lerLicenca, lerLicencaDaMaquina } from "./licenca-maquina";
import { acessoAddon, acessoModulos, acessoProduto, crmProprioOk, portaoDoAddonFechado, proOk } from "./licenca";
import { temPortaoDoAddon } from "../app/variant-core";
import { LOCAL_HOST } from "../maquina/localBackend";
import { isValidHost } from "../app/settings";
import { caps } from "../app/variant";
import { papelConfirmado } from "../conta/conta";
import { SO_SUPER_ABRE_TERMINAL, terminalTravado } from "../../shared/terminal-trava";
import { ADDON_COMPUTADOR, ADDON_CRM, ADDON_GOOGLE, ADDON_NAVEGADOR } from "../../shared/sem-paginas";

export async function assertAcesso(host: string): Promise<void> {
  const exige = caps().planoExigido;
  // Este Mac entra: a licença dele é a da conta meu-bot (lerLicenca → licencaDaConta).
  if (!isValidHost(host)) throw new Error(exige === "free" ? "PRO_REQUIRED" : "ASSINATURA_REQUIRED");
  const lic = await lerLicenca(host);
  if (exige !== "free") {
    // Backend antigo/fora do ar ("unknown") não é bloqueio do admin: deixa passar; o backend da máquina recusa se for o caso.
    const a = acessoProduto(lic, host, exige, caps().produto);
    if (a === "ausente" || a === "expirada") throw new Error("ASSINATURA_REQUIRED");
    return;
  }
  if (lic === null || !proOk(lic.license)) throw new Error("PRO_REQUIRED");
}

/**
 * O Navegador (a aba e o agente): o adicional Navegador do agente na licença da máquina libera como o Pro; sem ele, a
 * regra dos módulos pagos (assertAcesso). Mesma regra do renderer (lib/pro.ts › navegadorAccess) e do backend
 * (licenca.js › navegadorOk).
 */
export async function assertNavegador(host: string): Promise<void> {
  // acessoModulos, e não acessoAddon: em Este Mac a licença é a da conta, onde o adicional também vale.
  if (isValidHost(host) && acessoModulos(await lerLicenca(host), host, ADDON_NAVEGADOR) === "ok") return;
  await assertAcesso(host);
}

/**
 * Google e E-mail (as páginas Conta Google e E-mail e o Gmail do agente): o adicional na licença da máquina libera como o
 * Pro; sem ele, a regra dos módulos pagos (assertAcesso). Mesma regra do renderer (lib/pro.ts › googleAccess) e do
 * backend (licenca.js › googleOk).
 */
export async function assertGoogle(host: string): Promise<void> {
  if (isValidHost(host) && acessoModulos(await lerLicenca(host), host, ADDON_GOOGLE) === "ok") return;
  await assertAcesso(host);
}

/**
 * O Computador (a tela do bot ao vivo): o adicional Computador na licença da máquina libera como o Pro; sem ele, a
 * regra dos módulos pagos (assertAcesso). Mesma regra do renderer (lib/pro.ts › computadorAccess).
 */
export async function assertComputador(host: string): Promise<void> {
  if (isValidHost(host) && acessoModulos(await lerLicenca(host), host, ADDON_COMPUTADOR) === "ok") return;
  await assertAcesso(host);
}

/**
 * O CRM (instalar, configurar e os pipelines pelo app): o adicional CRM na licença da máquina libera como o Pro; sem
 * ele, a regra dos módulos pagos (assertAcesso). Mesma regra do renderer (lib/pro.ts › crmAccess) e do backend (crmOk).
 */
export async function assertCrm(host: string): Promise<void> {
  if (isValidHost(host) && acessoModulos(await lerLicenca(host), host, ADDON_CRM) === "ok") return;
  await assertAcesso(host);
}

/** O recado do main quando o portão do add-on está fechado (a tela de bloqueio da janela já mostra a oferta). */
export const ADDON_REQUIRED_MSG = "Este app só abre a conversa e o terminal depois que a assinatura dele está liberada nesta máquina.";
/**
 * Portão do add-on (app de produto pago com máquina fixa, `temPortaoDoAddon`): a conversa e o terminal só abrem com o
 * add-on do app liberado na máquina. A janela já bloqueia a tela (renderer, portao-addon.ts); aqui é a segunda camada,
 * para o que não passa por ela. Nos outros apps não faz nada.
 */
export async function assertAddonDoApp(host: string): Promise<void> {
  const c = caps();
  if (!temPortaoDoAddon(c) || c.addon === null) return;
  if (!isValidHost(host)) throw new Error("ADDON_REQUIRED");
  // "unknown" (a máquina não respondeu) não é recusa: sem ela no ar a conversa e o terminal já não abrem.
  if (portaoDoAddonFechado(acessoAddon(await lerLicenca(host), host, c.addon))) throw new Error("ADDON_REQUIRED");
}

/**
 * Terminal na máquina do produto (app com `maquinaFixa`): só o super admin abre (shared/terminal-trava.ts). A tela já
 * não oferece o terminal a quem não é; aqui a recusa vale para qualquer outro caminho (`term:open`, controle externo).
 * O papel vem do servidor na hora (papelConfirmado), não do que está guardado: sem sessão ou sem rede, não abre.
 * Nos outros apps não faz nada, nem chama a API.
 */
export async function assertTerminalDoSuper(): Promise<void> {
  if (caps().maquinaFixa === null) return;
  const p = await papelConfirmado();
  if (p === null) throw new Error("não consegui confirmar a sua conta agora (entre na conta e confira a internet)");
  if (terminalTravado(caps(), p.admin)) throw new Error(SO_SUPER_ABRE_TERMINAL);
}

/**
 * CRM próprio nesta máquina (guardar conversa no CRM…): plano Pro em vigor ("CRM_REQUIRED") E o nosso backend
 * respondendo nela, porque a API do CRM mora nele; Pro sem backend explica o que instalar em vez de deixar o 404 chegar.
 */
export async function assertCrmProprio(host: string): Promise<void> {
  if (host === LOCAL_HOST || !isValidHost(host)) throw new Error("CRM_REQUIRED");
  const lic = await lerLicencaDaMaquina(host);
  if (!crmProprioOk(lic.view, host)) throw new Error("CRM_REQUIRED");
  if (!lic.viaBackend) throw new Error("o backend do meu-bot não responde nesta máquina, e o CRM mora nele: instale-o pelo seletor (botão Instalar) e tente de novo");
}
