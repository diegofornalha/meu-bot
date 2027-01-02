/**
 * Mais contas do Claude (add-on `meu-bot-contas-claude`), lado do main: o estado que a lista de contas e o cartão da
 * página Módulos leem, a trava de adicionar e a pausa das contas a mais quando o plano acaba. As regras são as de
 * src/shared/contas-claude-adicional.ts. O direito vem da conta meu-bot (super admin, Pro, teste grátis ou o adicional)
 * ou da licença da máquina (o Pro aplicado nela também vale). E vale na máquina em que o módulo dele está ligado
 * (o que o cartão da página Módulos instala, shared/modulos-do-app.ts): sem o módulo, a máquina fica como sem o
 * adicional. Antes de pausar ou recusar por falta do módulo, a máquina é perguntada na hora; sem resposta, nada muda.
 */
import type { ContasClaudeView, MaisContasEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { ADDON_CONTAS_CLAUDE, ERRO_SEM_MODULO_DAS_CONTAS, ERRO_SEM_RESPOSTA_DO_MODULO, passoDoModulo, pausasDevidas, pausasEmDia, pedeModuloDasContas, vereditoDaNovaConta } from "../../shared/contas-claude-adicional";
import { MODULO_CONTAS_CLAUDE, moduloDoAppNaMaquina } from "../../shared/modulos-do-app";
import { caps } from "../app/variant";
import { getModulosDoAppHosts, isValidHost } from "../app/settings";
import { atualizarConta, contaView, papelConfirmado } from "../conta/conta";
import { assertAcesso } from "../licenca/acesso";
import { acessoAddonNaLicenca, acessoModulos, proOk, testeOk } from "../licenca/licenca";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { pausarContasClaude } from "../maquina/backend";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { modulosLigados } from "../modulos/modulos";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { moduloDoAppMudou } from "../modulos/modulos-do-app";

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
/**
 * O direito vale nesta máquina? Com o direito, falta saber do módulo: vale o que o app anotou dela (a listagem da
 * página Módulos e a leitura de quando a janela abre); anotado como fora, a máquina é perguntada agora, porque a
 * anotação pode ser velha (outro computador instalou) e é ela que decide pausar ou recusar. O que a máquina responde
 * fica anotado, e as janelas acompanham. null = ela não respondeu.
 */
async function valeNaMaquina(host: string, direito: boolean): Promise<boolean | null> {
  const passo = passoDoModulo(direito, pedeModuloDasContas(caps()), moduloDoAppNaMaquina(getModulosDoAppHosts(), MODULO_CONTAS_CLAUDE, host));
  if (passo !== "perguntar") return passo === "vale";
  const r = await modulosLigados(host, [MODULO_CONTAS_CLAUDE]).catch(() => null);
  if (r === null) return null;
  const ligado = r[MODULO_CONTAS_CLAUDE] === true;
  if (ligado) moduloDoAppMudou(host, MODULO_CONTAS_CLAUDE, true);
  return ligado;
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
  const direito = aVenda && (await origemDoDireito(host)) !== null;
  // Só pergunta do módulo quem vai pôr uma conta a mais: a primeira conta da pessoa é livre, com ou sem ele.
  const aMais = vereditoDaNovaConta({ compartilhado, aVenda, liberado: true, contas: v?.contas ?? [] }) === "do-plano";
  const vale = direito && aMais ? await valeNaMaquina(host, true) : direito;
  if (vale === null) throw new Error(ERRO_SEM_RESPOSTA_DO_MODULO);
  const r = vereditoDaNovaConta({ compartilhado, aVenda, liberado: vale, contas: v?.contas ?? [] });
  if (r === "assinar") throw new Error(direito ? ERRO_SEM_MODULO_DAS_CONTAS : "No plano gratuito você usa só a sua conta do Claude. Para usar mais de uma, assine o adicional em Módulos › Mais contas do Claude.");
  return { doPlano: r === "do-plano" };
}

/**
 * Põe as contas que entraram pelo plano de acordo com o direito de agora: acabou, pausa; voltou, solta. Roda a cada
 * leitura da lista. Antes de pausar, a conta é relida na API (papelConfirmado, que só responde com o servidor): uma assinatura renovada não pode pausar ninguém por causa de
 * uma cópia velha. Sem conta entrada, sem rede ou com o adicional fora de venda, não mexe em nada. Com o direito e
 * sem o módulo ligado na máquina, pausa também, mas só depois de a máquina dizer agora que ele não está ligado nela
 * (`valeNaMaquina`): sem resposta, fica como está.
 */
export async function ajustarAoPlano(host: string, v: ContasClaudeView | null): Promise<ContasClaudeView | null> {
  if (v === null || !v.contas.some((c) => c.doPlano === true) || ehCompartilhado(v)) return v;
  try {
    let direito = (await origemDoDireito(host)) !== null;
    // Pelo que o app já sabe (sem ir à máquina): o direito e o módulo anotado.
    let liberado = passoDoModulo(direito, pedeModuloDasContas(caps()), moduloDoAppNaMaquina(getModulosDoAppHosts(), MODULO_CONTAS_CLAUDE, host)) === "vale";
    if (pausasEmDia(v.contas, pausasDevidas(v.contas, liberado))) return v;
    if (!liberado) {
      if ((await oferta()) === null) return v;
      if ((await papelConfirmado()) === null) return v;
      direito = (await origemDoDireito(host)) !== null;
      const vale = await valeNaMaquina(host, direito);
      if (vale === null) return v;
      liberado = vale;
    }
    const devidas = pausasDevidas(v.contas, liberado);
    if (pausasEmDia(v.contas, devidas)) return v;
    const r = await pausarContasClaude(host, devidas);
    if (r !== null) log(`[contas-claude] ${liberado ? "contas a mais de volta" : `${devidas.length} conta(s) a mais pausada(s): ${direito ? "o módulo não está ligado na máquina" : "o plano acabou"}`} em ${host}`);
    return r === null ? v : { ...r, ...(v.eventos !== undefined ? { eventos: v.eventos } : {}) };
  } catch (e) { log(`[contas-claude] não ajustei as contas ao plano: ${e instanceof Error ? e.message : String(e)}`); return v; }
}
