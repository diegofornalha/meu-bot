import type { LicenseView } from "../../shared/ipc";
import { byId as $ } from "../lib/dom.js";
import { computadorAccess, crmProprioOk, googleAccess, proEmVigor } from "../lib/pro.js";
import { ctx } from "../app/ctx.js";
import { licencaDaMaquinaMudou } from "../recursos/adicionais.js";
import { soComAdicional } from "../../shared/paginas-de-adicional.js";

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
// No meu-bot quem tira a página de quem não tem o acesso é a regra das páginas de adicional (paginasDaLicenca,
// renderer.ts), que deixa o super admin vê-la e lembra o que a última licença disse: lá as linhas do Computador, da
// Conta Google e do E-mail não são escondidas aqui (a do Computador só segue a máquina: ter tela para mostrar).
function paintComputadorLine(): void { computadorLine.hidden = !ctx.caps.telaComputador || (!soComAdicional(ctx.caps) && computadorAccess(license, ctx.windowHost, ctx.caps.planoExigido, ctx.caps.produto) !== "ok"); }
/**
 * Linhas "Conta Google" e "E-mail": só com o Pro ou o adicional Google e E-mail em dia; sem eles (ou antes da licença
 * chegar) ficam escondidas. App sem conversa (o admin-mac) não lê licença: as linhas ficam como eram, à vista.
 */
const googleLines = [$<HTMLElement>("conta-google-line"), $<HTMLElement>("gmail-line")];
function paintGoogleLines(): void { const sem = ctx.caps.chat && !soComAdicional(ctx.caps) && googleAccess(license, ctx.windowHost, ctx.caps.planoExigido, ctx.caps.produto) !== "ok"; for (const l of googleLines) l.hidden = sem; }
/**
 * As linhas que nascem escondidas no HTML (Computador, Conta Google, E-mail), pintadas na abertura da janela, antes de a
 * licença chegar: no meu-bot elas seguem o que a última leitura lembrou (paginasDaLicenca), e sem isto só apareceriam
 * para quem comprou quando a licença chegasse. Nos outros apps nada muda: sem licença lida, continuam escondidas.
 */
export function pintarLinhasDaLicenca(): void { paintComputadorLine(); paintGoogleLines(); }
export let navLicenseAsked = false;
export async function refreshLicense(): Promise<LicenseView | null> {
  if (!ctx.caps.chat) { license = null; navLicenseAsked = true; setPlanBadge(false); paintGoogleLines(); ctx.paintEtiquetasPro(); return null; }
  const antes = JSON.stringify(license);
  try { license = await window.meuBot.getLicense(); } catch { /* backend antigo/fora do ar: fica o que havia */ }
  navLicenseAsked = true;
  setPlanBadge(proEmVigor(license?.license));
  ctx.paginasDaLicenca();
  ctx.paintModulosLine();
  paintComputadorLine();
  paintGoogleLines();
  ctx.paintEtiquetasPro();
  // O adicional que vale pela licença da máquina (a Status line: a linha de uso embaixo da conversa) acompanha a mudança
  // dela: o processo principal a lê de novo e avisa a janela (recursos/adicionais.ts). A primeira leitura desta janela
  // não é mudança: o processo principal acabou de ler a máquina, e só a lê de novo se ela não tinha respondido.
  if (JSON.stringify(license) !== antes) licencaDaMaquinaMudou(antes !== "null");
  ctx.paintContext(ctx.active());
  return license;
}
