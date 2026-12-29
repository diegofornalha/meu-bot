/**
 * O medidor de esforço do Claude como adicional (add-on `meu-bot-esforco`), lado do main: o estado que o botão da
 * conversa e o cartão da página Módulos leem, o "Assinar", e o nível que vai em cada turno. As regras puras estão em
 * src/shared/esforco-claude.ts. O direito vem da conta meu-bot (super admin ou o adicional) ou da licença da máquina da
 * janela; o Pro não o inclui. A trava só existe onde o adicional está à venda no catálogo do canal.
 */
import type { EsforcoEstado, ModuloAssinarResultado } from "../../shared/ipc";
import { ADDON_ESFORCO, esforcoDoTurno, type EsforcoClaude } from "../../shared/esforco-claude";
import { getClaudeEffort, isValidHost } from "../app/settings";
import { atualizarConta, contaView } from "../conta/conta";
import { acessoAddonNaLicenca, acessoModulos } from "../licenca/licenca";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";

type Origem = "super" | "adicional" | null;

/** De onde vem o direito ao medidor nesta máquina; null = sem ele. */
async function origemDoDireito(host: string): Promise<Origem> {
  if (contaView().conta?.licenca.semPrazo === true) return "super";
  if (acessoAddonNaLicenca(licencaDaConta(), ADDON_ESFORCO) === "ok") return "adicional";
  if (host === LOCAL_HOST || !isValidHost(host)) return null;
  return acessoModulos(await lerLicenca(host), host, ADDON_ESFORCO) === "ok" ? "adicional" : null;
}
/** A oferta do catálogo do canal; null = não está à venda, ou o catálogo não respondeu (nos dois casos, sem trava). */
const oferta = async (): Promise<EsforcoEstado["aVenda"]> => (await ofertaDoProduto(LOCAL_HOST, ADDON_ESFORCO).catch(() => null))?.aVenda ?? null;

/** O último estado lido de cada máquina: o turno não espera a licença da máquina nem o catálogo a cada mensagem. */
const VALE_MS = 5 * 60_000;
const lido = new Map<string, { em: number; estado: EsforcoEstado }>();

export async function estadoDoEsforco(host: string): Promise<EsforcoEstado> {
  const [origem, aVenda] = await Promise.all([origemDoDireito(host), oferta()]);
  const estado: EsforcoEstado = { liberado: origem !== null, ligado: origem !== null, incluido: origem === "super", logado: contaView().conta !== null, aVenda };
  lido.set(host, { em: Date.now(), estado });
  return estado;
}
/** "Assinar": o checkout do adicional no navegador, o mesmo caminho dos outros. */
export const assinarEsforco = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_ESFORCO);
/** "Já assinei: conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirEsforco(host: string): Promise<EsforcoEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[esforco] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDoEsforco(host);
}

/** Quanto o turno espera por um estado novo antes de seguir com o que já se sabia. */
const ESPERA_DO_TURNO_MS = 3000;
/**
 * O nível que vai neste turno (null = sem o cabeçalho): a escolha da pessoa, ou Baixo quando o adicional está à venda e
 * ela não o tem. Usa o estado lido há menos de 5 min; mais velho que isso, relê, sem segurar o turno por mais de 3 s
 * (aí vale o último estado conhecido; sem nenhum, não há trava, como com o catálogo sem resposta).
 */
export async function esforcoParaOTurno(host: string): Promise<EsforcoClaude | null> {
  const guardado = lido.get(host);
  let estado = guardado !== undefined && Date.now() - guardado.em < VALE_MS ? guardado.estado : null;
  if (estado === null) {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const novo = await Promise.race([estadoDoEsforco(host).catch(() => null), new Promise<null>((ok) => { espera = setTimeout(() => ok(null), ESPERA_DO_TURNO_MS); })]);
    clearTimeout(espera); // o estado chegou antes: o timer não fica pendente
    estado = novo ?? guardado?.estado ?? null;
  }
  return esforcoDoTurno(estado, getClaudeEffort(host));
}
