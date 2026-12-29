/**
 * Perguntas com opções para clicar (módulo Sugestões, add-on `meu-bot-sugestoes`), lado do main: o direito da conta, o
 * cabeçalho que vai em cada turno, os cartões que esperam a pessoa e a resposta que volta à máquina. As regras puras
 * estão em src/shared/perguntas.ts; quem abre a CLI em duas vias é o backend da máquina (backend-colima/perguntas.js).
 *
 * O direito vem da conta meu-bot (super admin ou o adicional) ou da licença da máquina da janela; o Pro e o teste
 * grátis não o incluem. É o app que o confere porque em Este Mac a licença da conta não chega ao backend local. Quem
 * não tem o direito não manda o cabeçalho, e o agente segue perguntando em texto. No molde de esforco-adicional.ts.
 */
import type { ModuloAssinarResultado, PerguntaResultado, PerguntasEstado, RespostaDaPergunta } from "../../shared/ipc";
import { ADDON_SUGESTOES, criarFilaDePerguntas } from "../../shared/perguntas";
import { isValidHost } from "../app/settings";
import { caps } from "../app/variant";
import { atualizarConta, contaView } from "../conta/conta";
import { acessoAddonNaLicenca, acessoModulos } from "../licenca/licenca";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { backendJson } from "../maquina/backend";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";

type Origem = "super" | "adicional" | "maquina" | null;

/** De onde vem o direito às perguntas nesta máquina; null = sem ele. */
async function origemDoDireito(host: string): Promise<Origem> {
  if (contaView().conta?.licenca.semPrazo === true) return "super";
  if (acessoAddonNaLicenca(licencaDaConta(), ADDON_SUGESTOES) === "ok") return "adicional";
  if (host === LOCAL_HOST || !isValidHost(host)) return null;
  return acessoModulos(await lerLicenca(host), host, ADDON_SUGESTOES) === "ok" ? "maquina" : null;
}
/** A oferta do catálogo do canal; null = não está à venda, ou o catálogo não respondeu. */
const oferta = async (): Promise<PerguntasEstado["aVenda"]> => (await ofertaDoProduto(LOCAL_HOST, ADDON_SUGESTOES).catch(() => null))?.aVenda ?? null;

/** O último direito lido de cada máquina: o turno não espera a licença da máquina a cada mensagem. */
const VALE_MS = 5 * 60_000;
const lido = new Map<string, { em: number; tem: boolean }>();
async function lerDireito(host: string): Promise<Origem> {
  const origem = await origemDoDireito(host);
  lido.set(host, { em: Date.now(), tem: origem !== null });
  return origem;
}

/** O estado para o cartão da página Módulos: liberado, ou a oferta (sem oferta e sem direito, o cartão nem aparece). */
export async function estadoDasPerguntas(host: string): Promise<PerguntasEstado> {
  const [origem, aVenda] = await Promise.all([lerDireito(host), oferta()]);
  return { liberado: origem !== null, ligado: origem !== null, incluido: origem === "super", pelaMaquina: origem === "maquina", logado: contaView().conta !== null, aVenda };
}
/** "Assinar": o checkout do adicional no navegador, o mesmo caminho dos outros. */
export const assinarPerguntas = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_SUGESTOES);
/** "Já assinei: conferir" (e a espera do pagamento): relê a conta na API e diz o estado de novo. */
export async function conferirPerguntas(host: string): Promise<PerguntasEstado> {
  await atualizarConta().catch((e: unknown) => { log(`[perguntas] não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  return estadoDasPerguntas(host);
}

/** Quanto o turno espera por um direito novo antes de seguir com o que já se sabia. */
const ESPERA_DO_TURNO_MS = 3000;
/**
 * O turno leva o cabeçalho das perguntas? Só com o direito, e nunca num turno pedido pelo celular (lá não há cartão: o
 * agente ficaria esperando uma resposta que ninguém consegue dar) nem no app de máquina fixa (o Compartilhado, onde a
 * máquina é de várias pessoas e o recurso ainda não foi provado). Usa o direito lido há menos de 5 min; mais velho,
 * relê sem segurar o turno por mais de 3 s (aí vale o último conhecido; sem nenhum, não vai: recurso pago não abre no escuro).
 */
export async function perguntasParaOTurno(host: string, pelaWeb: boolean): Promise<boolean> {
  if (pelaWeb || caps().maquinaFixa !== null) return false;
  const guardado = lido.get(host);
  if (guardado !== undefined && Date.now() - guardado.em < VALE_MS) return guardado.tem;
  let espera: ReturnType<typeof setTimeout> | undefined;
  const novo = await Promise.race([lerDireito(host).then((o) => o !== null).catch(() => null), new Promise<null>((ok) => { espera = setTimeout(() => ok(null), ESPERA_DO_TURNO_MS); })]);
  clearTimeout(espera); // o direito chegou antes: o timer não fica pendente
  return novo ?? guardado?.tem ?? false;
}

/** Os cartões que esperam a pessoa, por conversa (só na memória: um turno não atravessa o fechar do app). */
export const perguntasPendentes = criarFilaDePerguntas();

const SEM_RESPOSTA = "a máquina não respondeu: tente de novo";
/**
 * Leva a resposta da pessoa à máquina (ou o "fechei sem responder", com `respostas` null). O backend confere tudo de
 * novo e devolve uma frase quando não aceita; o cartão só sai da tela quando o fim dele chega pelo stream do turno.
 */
export async function responderPergunta(conv: { id: string; host: string }, id: string, respostas: readonly RespostaDaPergunta[] | null): Promise<PerguntaResultado> {
  if (!perguntasPendentes.espera(conv.id, id)) return { ok: false, erro: "essa pergunta já não espera resposta" };
  const r = await backendJson<{ ok?: unknown; erro?: unknown }>(conv.host, "POST", "/v1/meu-bot/pergunta", respostas === null ? { id, pular: true } : { id, respostas });
  if (r === null) return { ok: false, erro: SEM_RESPOSTA };
  if (r.ok === true) return { ok: true };
  return { ok: false, erro: typeof r.erro === "string" && r.erro !== "" ? r.erro.slice(0, 300) : SEM_RESPOSTA };
}
