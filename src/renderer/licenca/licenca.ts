import type { LicenseView } from "../../shared/ipc";
import { byId as $ } from "../lib/dom.js";
import { computadorAccess, crmProprioOk, googleAccess, planoLiberaPro } from "../lib/pro.js";
import { ctx } from "../app/ctx.js";

export let license: LicenseView | null = null;
/** CRM próprio nesta máquina, pela licença (Pro ou superior, ou o produto meu-bot-crm); fechado enquanto a licença não chegou. */
export const crmProprio = (): boolean => crmProprioOk(license, ctx.windowHost);
/** Motor do CRM em uso: o gravado em crm.json; sem ele, CRM contratado → próprio, chave do Streak → Streak, senão licença (regra do crm-core.ts). */
export const motorCrm = (): "proprio" | "streak" => ctx.crmState?.motor ?? (ctx.crmState?.streakKey === true ? "streak" : crmProprio() ? "proprio" : "streak");
/** Licença da máquina (cache; a aba Navegador e as Configurações leem daqui). */
/** Selo "PRO" no canto superior direito: mostra quando a conta desta janela é Pro (barra cheia e recolhida). */
const planBadge = $<HTMLElement>("plan-badge");
const miniPlan = $<HTMLElement>("mini-plan");
export function setPlanBadge(pro: boolean): void { const show = pro && ctx.caps.planoExigido === "free"; planBadge.hidden = !show; miniPlan.hidden = !show; }
/** Linha "Computador" na lateral: só com o Pro ou o adicional Computador em dia; sem eles (ou antes da licença chegar) fica escondida. */
const computadorLine = $<HTMLElement>("computador-line");
function paintComputadorLine(): void { computadorLine.hidden = !ctx.caps.telaComputador || computadorAccess(license, ctx.windowHost, ctx.caps.planoExigido, ctx.caps.produto) !== "ok"; }
/**
 * Linhas "Conta Google" e "E-mail": só com o Pro ou o adicional Google e E-mail em dia; sem eles (ou antes da licença
 * chegar) ficam escondidas. App sem conversa (o admin-mac) não lê licença: as linhas ficam como eram, à vista.
 */
const googleLines = [$<HTMLElement>("conta-google-line"), $<HTMLElement>("gmail-line")];
function paintGoogleLines(): void { const sem = ctx.caps.chat && googleAccess(license, ctx.windowHost, ctx.caps.planoExigido, ctx.caps.produto) !== "ok"; for (const l of googleLines) l.hidden = sem; }
export let navLicenseAsked = false;
export async function refreshLicense(): Promise<LicenseView | null> {
  if (!ctx.caps.chat) { license = null; navLicenseAsked = true; setPlanBadge(false); paintGoogleLines(); ctx.paintEtiquetasPro(); return null; }
  try { license = await window.meuBot.getLicense(); } catch { /* backend antigo/fora do ar: fica o que havia */ }
  navLicenseAsked = true;
  setPlanBadge(license !== null && planoLiberaPro(license.license.plan));
  ctx.paginasDaLicenca();
  ctx.paintModulosLine();
  paintComputadorLine();
  paintGoogleLines();
  ctx.paintEtiquetasPro();
  return license;
}
