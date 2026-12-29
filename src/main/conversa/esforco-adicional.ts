/**
 * O medidor de esforço do Claude como adicional (add-on `meu-bot-esforco`), lado do main: o estado que o botão da
 * conversa e o cartão da página Módulos leem, o "Assinar", e o nível que vai em cada turno. As regras puras estão em
 * src/shared/esforco-claude.ts. O direito vem da conta meu-bot (super admin ou o adicional) ou da licença da máquina da
 * janela; o Pro não o inclui. Sem o direito não há medidor e o turno vai em Baixo, esteja o adicional à venda ou não.
 */
import type { EsforcoEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { ADDON_ESFORCO, direitoPelaOrigem, esforcoDoTurno, type EsforcoClaude, type OrigemDoEsforco } from "../../shared/esforco-claude";
import { getClaudeEffort, isValidHost } from "../app/settings";
import { atualizarConta, contaView } from "../conta/conta";
import { acessoAddonNaLicenca, acessoModulos } from "../licenca/licenca";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";

/** O direito que a conta meu-bot dá, sem rede: o super admin, ou o adicional na licença dela. null = a conta não o dá. */
const origemPelaConta = (): OrigemDoEsforco =>
  contaView().conta?.licenca.semPrazo === true ? "super" : acessoAddonNaLicenca(licencaDaConta(), ADDON_ESFORCO) === "ok" ? "adicional" : null;

/** O que a licença de cada máquina disse por último, e até quando vale: o turno não a relê a cada mensagem. */
const VALE_MS = 5 * 60_000, SEM_RESPOSTA_VALE_MS = 30_000;
const naMaquina = new Map<string, { ate: number; tem: boolean }>();
/** O adicional na licença da máquina da janela, lida pela rede. Este Mac não tem licença própria: lá vale só a conta. */
async function lerDaMaquina(host: string): Promise<boolean> {
  if (host === LOCAL_HOST || !isValidHost(host)) return false;
  const view = await lerLicenca(host).catch(() => null);
  // A máquina não respondeu: fica o que se sabia dela (sem nada, o direito não está provado) e a próxima leitura vem logo.
  const tem = view === null ? naMaquina.get(host)?.tem ?? false : acessoModulos(view, host, ADDON_ESFORCO) === "ok";
  naMaquina.set(host, { ate: Date.now() + (view === null ? SEM_RESPOSTA_VALE_MS : VALE_MS), tem });
  return tem;
}
/** A oferta do catálogo do canal; null = não está à venda, ou o catálogo não respondeu (nos dois casos o cartão não oferece nada). */
const oferta = async (): Promise<EsforcoEstado["aVenda"]> => (await ofertaDoProduto(LOCAL_HOST, ADDON_ESFORCO).catch(() => null))?.aVenda ?? null;

export async function estadoDoEsforco(host: string): Promise<EsforcoEstado> {
  // Quem tem o direito pela conta não espera a máquina nem o catálogo: o medidor aparece na hora, mesmo sem rede.
  const pelaConta = origemPelaConta();
  const [origem, aVenda]: [OrigemDoEsforco, EsforcoEstado["aVenda"]] = pelaConta !== null ? [pelaConta, null]
    : await Promise.all([lerDaMaquina(host).then((tem): OrigemDoEsforco => (tem ? "adicional" : null)), oferta()]);
  return { ...direitoPelaOrigem(origem), ligado: origem !== null, logado: contaView().conta !== null, aVenda };
}
/** "Assinar": o checkout do adicional no navegador, o mesmo caminho dos outros. */
export const assinarEsforco = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_ESFORCO);
/** "Já assinei: conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirEsforco(host: string): Promise<EsforcoEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[esforco] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDoEsforco(host);
}

/** Quanto o turno espera pela licença da máquina antes de seguir com o que já se sabia. */
const ESPERA_DO_TURNO_MS = 3000;
/**
 * O nível que vai neste turno (null = sem o cabeçalho, o Padrão): Baixo para quem não tem o adicional; para quem tem, a
 * escolha guardada ou o nível em que a conta começa (Máximo no super admin). A conta responde sem rede. Só quem não tem o
 * direito por ela depende da licença da máquina: vale a lida há menos de 5 min; mais velha que isso, relê, sem segurar o
 * turno por mais de 3 s (aí fica o que se sabia; sem nada, o direito não está provado e o turno vai em Baixo).
 */
export async function esforcoParaOTurno(host: string): Promise<EsforcoClaude | null> {
  const guardada = getClaudeEffort(host), pelaConta = origemPelaConta();
  if (pelaConta !== null) return esforcoDoTurno(direitoPelaOrigem(pelaConta), guardada);
  const sabido = naMaquina.get(host);
  let tem = sabido !== undefined && Date.now() < sabido.ate ? sabido.tem : null;
  if (tem === null) {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const novo = await Promise.race([lerDaMaquina(host).catch(() => null), new Promise<null>((ok) => { espera = setTimeout(() => ok(null), ESPERA_DO_TURNO_MS); })]);
    clearTimeout(espera); // a licença chegou antes: o timer não fica pendente
    tem = novo ?? sabido?.tem ?? false;
  }
  return esforcoDoTurno(direitoPelaOrigem(tem ? "adicional" : null), guardada);
}
