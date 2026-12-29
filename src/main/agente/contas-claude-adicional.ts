/**
 * Mais contas do Claude (add-on `meu-bot-contas-claude`), lado do main: o estado que a lista de contas e o cartão da
 * página Módulos leem, a trava de adicionar e a pausa das contas a mais quando o plano acaba. As regras são as de
 * src/shared/contas-claude-adicional.ts. O direito vem da conta meu-bot (super admin, Pro, teste grátis ou o adicional)
 * ou da licença da máquina (o Pro aplicado nela também vale).
 */
import type { ContasClaudeView, MaisContasEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { ADDON_CONTAS_CLAUDE, pausasDevidas, pausasEmDia, vereditoDaNovaConta } from "../../shared/contas-claude-adicional";
import { caps } from "../app/variant";
import { isValidHost } from "../app/settings";
import { atualizarConta, contaView, papelConfirmado } from "../conta/conta";
import { assertAcesso } from "../licenca/acesso";
import { acessoAddonNaLicenca, acessoModulos, proOk, testeOk } from "../licenca/licenca";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { pausarContasClaude } from "../maquina/backend";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";

type Origem = "super" | "pro" | "teste" | "adicional" | null;

/** De onde vem o direito a mais de uma conta nesta máquina; null = só a conta da pessoa. */
async function origemDoDireito(host: string): Promise<Origem> {
  const lic = licencaDaConta();
  if (contaView().conta?.licenca.semPrazo === true) return "super";
  if (acessoAddonNaLicenca(lic, ADDON_CONTAS_CLAUDE) === "ok") return "adicional";
  if (lic !== null && proOk(lic.license)) return testeOk(lic.license) ? "teste" : "pro";
  if (!isValidHost(host)) return null;
  if (acessoModulos(await lerLicenca(host), host, ADDON_CONTAS_CLAUDE) === "ok") return "adicional";
  return assertAcesso(host).then(() => "pro" as const, () => null);
}
/** A oferta do catálogo do canal; null = não está à venda, ou o catálogo não respondeu (nos dois casos, sem trava). */
const oferta = async (): Promise<MaisContasEstado["aVenda"]> => (await ofertaDoProduto(LOCAL_HOST, ADDON_CONTAS_CLAUDE).catch(() => null))?.aVenda ?? null;
/** O Claude Code Compartilhado: a máquina do produto, ou a que aceita no rodízio a conta de cada um. */
const ehCompartilhado = (v: ContasClaudeView | null): boolean => caps().maquinaFixa !== null || v?.contas.some((c) => c.global === true && c.regras?.aceitaContas === true) === true;

export async function estadoDasMaisContas(host: string): Promise<MaisContasEstado> {
  const [origem, aVenda] = await Promise.all([origemDoDireito(host), oferta()]);
  return {
    liberado: origem !== null, ligado: origem !== null, incluido: origem === "super", peloPro: origem === "pro" || origem === "teste",
    ...(origem === "teste" ? { peloTeste: true as const } : {}), logado: contaView().conta !== null, aVenda,
  };
}
/** "Assinar": o checkout do adicional no navegador, o mesmo caminho dos outros. */
export const assinarMaisContas = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_CONTAS_CLAUDE);
/** "Já assinei: conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirMaisContas(host: string): Promise<MaisContasEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[contas-claude] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDasMaisContas(host);
}

/** Antes de criar uma conta: recusa a segunda de quem não tem o direito, e diz se a nova entra pelo plano. */
export async function autorizarNovaConta(host: string, v: ContasClaudeView | null): Promise<{ doPlano: boolean }> {
  const compartilhado = ehCompartilhado(v);
  const aVenda = !compartilhado && (await oferta()) !== null;
  const r = vereditoDaNovaConta({ compartilhado, aVenda, liberado: aVenda && (await origemDoDireito(host)) !== null, contas: v?.contas ?? [] });
  if (r === "assinar") throw new Error("No plano gratuito você usa só a sua conta do Claude. Para usar mais de uma, assine o adicional em Módulos › Mais contas do Claude.");
  return { doPlano: r === "do-plano" };
}

/**
 * Põe as contas que entraram pelo plano de acordo com o direito de agora: acabou, pausa; voltou, solta. Roda a cada
 * leitura da lista. Antes de pausar, a conta é relida na API (papelConfirmado, que só responde com o servidor): uma assinatura renovada não pode pausar ninguém por causa de
 * uma cópia velha. Sem conta entrada, sem rede ou com o adicional fora de venda, não mexe em nada.
 */
export async function ajustarAoPlano(host: string, v: ContasClaudeView | null): Promise<ContasClaudeView | null> {
  if (v === null || !v.contas.some((c) => c.doPlano === true) || ehCompartilhado(v)) return v;
  try {
    let liberado = (await origemDoDireito(host)) !== null;
    if (pausasEmDia(v.contas, pausasDevidas(v.contas, liberado))) return v;
    if (!liberado) {
      if ((await oferta()) === null) return v;
      if ((await papelConfirmado()) === null) return v;
      liberado = (await origemDoDireito(host)) !== null;
    }
    const devidas = pausasDevidas(v.contas, liberado);
    if (pausasEmDia(v.contas, devidas)) return v;
    const r = await pausarContasClaude(host, devidas);
    if (r !== null) log(`[contas-claude] ${liberado ? "contas a mais de volta" : `${devidas.length} conta(s) a mais pausada(s): o plano acabou`} em ${host}`);
    return r === null ? v : { ...r, ...(v.eventos !== undefined ? { eventos: v.eventos } : {}) };
  } catch (e) { log(`[contas-claude] não ajustei as contas ao plano: ${e instanceof Error ? e.message : String(e)}`); return v; }
}
