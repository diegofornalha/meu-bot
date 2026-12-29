/**
 * O tema personalizado como adicional (add-on `meu-bot-tema`), lado do main: o estado que Configurações › Aparência, o
 * cartão da conversa e o da página Módulos leem, o "Assinar", e toda mudança do tema, venha da tela ou da resposta do
 * agente: ela passa pelo portão daqui. Mudar pede duas coisas na janela que pediu: o adicional (a conta meu-bot, por
 * super admin ou pela compra, ou a licença da máquina; o Pro não o inclui) e o módulo Tema pelo chat ligado na máquina
 * dela. Voltar ao tema do app, pela tela, vale sempre.
 *
 * Sem o adicional, lido com certeza em todas as janelas abertas, o tema da pessoa fica suspenso: o app volta ao tema
 * dele e guarda o dela para quando a assinatura voltar. Falha de leitura nunca suspende. As regras puras estão no
 * tema-core.ts; quem pinta as janelas é o tema.ts.
 */
import { nativeTheme } from "electron";
import type { ModuloAssinarResultado, ModulosLista, TemaEstado } from "../../shared/ipc";
import { ADDON_TEMA, MODULO_TEMA, lerTema, primeiroPedido, temTema, type PedidoQueVale } from "../../shared/tema";
import { getTemaGuardado, isTemaHost, isValidHost, setTemaGuardado, setTemaHost } from "../app/settings";
import { caps } from "../app/variant";
import { allMainWindows, broadcast, hostOfWindow } from "../app/windows";
import { contaView } from "../conta/conta";
import { acessoAddonNaLicenca, acessoModulos } from "../licenca/licenca";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { assinarProduto, conferirCompra, ofertaDoProduto } from "../modulos/modulos-assinar";
import { aplicarTema } from "./tema";
import { comDireito, comMudanca, comUso, desfeito, direitoDaJanela, direitoDoApp, leituraDoAcesso, moduloLigadoNasListas, notaDoTema, temaEmUso, type DireitoDaJanela, type DireitoDoApp, type Leitura, type MensagemDoHistorico, type TemaGuardado } from "./tema-core";

export const ERRO_SEM_ADICIONAL = "O tema personalizado é do adicional Tema pelo chat: assine em Módulos › Adicionais.";
export const ERRO_SEM_MODULO = "Ligue o módulo Tema pelo chat nesta máquina (Módulos › Adicionais) para mudar o tema por aqui.";

/** A licença de cada máquina, lida há pouco: arrastar um seletor de cor manda dezenas de mudanças, e nenhuma espera um SSH. */
const VALE_MS = 5 * 60_000;
const daMaquina = new Map<string, { em: number; leitura: Leitura }>();
const lendo = new Map<string, Promise<Leitura>>();
function licencaDaMaquina(host: string, fresco: boolean): Promise<Leitura> {
  const guardada = daMaquina.get(host);
  if (!fresco && guardada !== undefined && Date.now() - guardada.em < VALE_MS) return Promise.resolve(guardada.leitura);
  const emCurso = lendo.get(host);
  if (emCurso !== undefined) return emCurso;
  const p = (async (): Promise<Leitura> => {
    const l = leituraDoAcesso(acessoModulos(await lerLicenca(host).catch(() => null), host, ADDON_TEMA));
    // A máquina não respondeu: vale o que ela disse por último (uma queda de rede não muda o tema de ninguém).
    if (l === "incerto") return guardada?.leitura ?? "incerto";
    daMaquina.set(host, { em: Date.now(), leitura: l });
    return l;
  })().finally(() => { lendo.delete(host); });
  lendo.set(host, p);
  return p;
}

/** O adicional na janela desta máquina. Em Este Mac a licença é a da própria conta. */
async function lerDireito(host: string, fresco: boolean): Promise<DireitoDaJanela> {
  const superAdmin = contaView().conta?.licenca.semPrazo === true;
  const conta = leituraDoAcesso(acessoAddonNaLicenca(licencaDaConta(), ADDON_TEMA));
  // Com o adicional na conta, ela decide sozinha: a janela não espera a licença da máquina.
  if (superAdmin || conta === "ok" || host === LOCAL_HOST || !isValidHost(host)) return direitoDaJanela({ superAdmin, conta, maquina: null });
  return direitoDaJanela({ superAdmin, conta, maquina: await licencaDaMaquina(host, fresco) });
}

/** O que cada janela aberta leu por último; a soma decide se o tema da pessoa segue em uso (`direitoDoApp`). */
const lidos = new Map<string, DireitoDaJanela>();
function direitoAgora(): DireitoDoApp {
  const abertas = new Set(allMainWindows().map((w) => hostOfWindow(w)).filter((h): h is string => h !== undefined));
  for (const h of [...lidos.keys()]) if (!abertas.has(h)) lidos.delete(h);
  // Janela aberta que ainda não leu conta como dúvida: ninguém perde o tema por causa de uma janela que está abrindo.
  return direitoDoApp([...abertas].map((h) => lidos.get(h) ?? { origem: null, certo: false }));
}

/** Grava o tema, pinta as janelas e só então avisa as telas: elas leem as cores novas já no lugar. */
async function gravar(novo: TemaGuardado): Promise<void> {
  if (novo === getTemaGuardado()) return;
  setTemaGuardado(novo);
  await aplicarTema();
  broadcast("tema:changed", {});
}
async function anotarDireito(host: string, d: DireitoDaJanela): Promise<void> {
  lidos.set(host, d);
  const antes = getTemaGuardado(), depois = comDireito(antes, direitoAgora());
  if (depois === antes) return;
  log(depois.suspenso ? "[tema] o adicional Tema pelo chat não vale mais: o app volta ao tema dele e guarda o da pessoa" : "[tema] o adicional Tema pelo chat voltou a valer: o tema da pessoa volta a ser usado");
  await gravar(depois);
}

/** A oferta do catálogo do canal (lido no máximo a cada 5 min); null = fora de venda, ou o catálogo não respondeu. */
const oferta = async (): Promise<TemaEstado["aVenda"]> => (await ofertaDoProduto(LOCAL_HOST, ADDON_TEMA).catch(() => null))?.aVenda ?? null;

/** `fresco`: relê a licença da máquina agora (a conta ou a licença mudou), em vez de usar a de até 5 min atrás. */
export async function estadoDoTema(host: string, fresco = false): Promise<TemaEstado> {
  const logado = contaView().conta !== null;
  if (!temTema(caps())) return { liberado: false, ligado: false, incluido: false, pelaMaquina: false, logado, aVenda: null, tema: null, escolhido: false, suspenso: false, desfazer: null, escuro: nativeTheme.shouldUseDarkColors };
  const [direito, aVenda] = await Promise.all([lerDireito(host, fresco), oferta()]);
  await anotarDireito(host, direito);
  const g = getTemaGuardado();
  return {
    liberado: direito.origem !== null, incluido: direito.origem === "super", pelaMaquina: direito.origem === "maquina", logado, aVenda, ligado: isTemaHost(host),
    tema: g.tema, escolhido: g.ligado, suspenso: g.ligado && g.suspenso, desfazer: g.anterior === null ? null : { tema: temaEmUso(desfeito(g)) }, escuro: nativeTheme.shouldUseDarkColors,
  };
}
/** "Assinar": o checkout do adicional no navegador, o mesmo caminho dos outros. */
export const assinarTema = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_TEMA);
/**
 * "Já assinei: conferir" (e a espera do pagamento): relê a conta na API e, numa máquina por SSH, leva a licença da conta
 * a ela, que é o que faz o backend da máquina aceitar as regras do módulo. `mudou` = a licença da máquina foi regravada.
 */
export async function conferirTema(host: string): Promise<{ estado: TemaEstado; mudou: boolean }> {
  let mudou = false;
  try { mudou = (await conferirCompra(host, ADDON_TEMA)).mudou; } catch (e) { log(`[tema] não conferi a compra em ${host}: ${e instanceof Error ? e.message : String(e)}`); }
  return { estado: await estadoDoTema(host, true), mudou };
}

/** O módulo Tema pelo chat foi ligado ou desligado nesta máquina (o app acabou de fazer isso, ou de ler os módulos dela). */
export function anotarModuloDoTema(host: string, ligado: boolean): void {
  if (!temTema(caps()) || !setTemaHost(host, ligado)) return;
  log(`[tema] ${host}: módulo Tema pelo chat ${ligado ? "ligado" : "desligado"}`);
  broadcast("tema:changed", {});
}
/** A listagem dos módulos da máquina: anota se o Tema pelo chat está ligado nela (máquina sem resposta não muda nada). */
export function anotarModulosDoTema(host: string, listas: readonly ModulosLista[]): void {
  const ligado = moduloLigadoNasListas(listas);
  if (ligado !== null) anotarModuloDoTema(host, ligado);
}
/** Ligar, desligar ou remover um módulo deu certo: se foi o do tema, a seção de Configurações acompanha na hora. */
export function moduloMudou(host: string, id: string, ligado: boolean): void { if (id === MODULO_TEMA) anotarModuloDoTema(host, ligado); }

/** O portão de toda mudança que põe (ou mantém) o tema da pessoa em uso. */
async function exigir(host: string): Promise<void> {
  if (!temTema(caps())) throw new Error("Este app não tem tema personalizado.");
  if ((await lerDireito(host, false)).origem === null) throw new Error(ERRO_SEM_ADICIONAL);
  if (!isTemaHost(host)) throw new Error(ERRO_SEM_MODULO);
}

/** O gesto da última mudança: as seguintes com o mesmo número somam ao mesmo Desfazer. */
let ultimoGesto: number | null = null;

/** Muda campos do tema e passa a usá-lo em todas as janelas (Configurações › Aparência). */
export async function definirTema(host: string, pedido: unknown): Promise<TemaEstado> {
  await exigir(host);
  const p = (pedido ?? {}) as { parcial?: unknown; gesto?: unknown };
  const lido = lerTema(p.parcial);
  if (lido.erros.length > 0 || lido.padrao) throw new Error(`Tema inválido: ${lido.padrao ? "para voltar ao tema do app, use Voltar ao padrão" : lido.erros.join("; ")}.`);
  const gesto = typeof p.gesto === "number" && Number.isFinite(p.gesto) ? p.gesto : null;
  await gravar(comMudanca(getTemaGuardado(), lido.parcial, nativeTheme.shouldUseDarkColors, gesto !== null && gesto === ultimoGesto));
  ultimoGesto = gesto;
  return estadoDoTema(host);
}
/** Usar o tema guardado (pede o adicional e o módulo) ou voltar ao tema do app (vale sempre; o guardado fica). */
export async function usarTema(host: string, usar: boolean): Promise<TemaEstado> {
  if (usar) await exigir(host);
  ultimoGesto = null;
  await gravar(comUso(getTemaGuardado(), usar, nativeTheme.shouldUseDarkColors));
  return estadoDoTema(host);
}
/** Volta ao que era antes da última mudança; se isso põe o tema da pessoa em uso de novo, passa pelo portão. */
export async function desfazerTema(host: string): Promise<TemaEstado> {
  const g = getTemaGuardado();
  if (g.anterior?.ligado === true) await exigir(host);
  ultimoGesto = null;
  await gravar(desfeito(g));
  return estadoDoTema(host);
}
/**
 * A pessoa escolheu claro, escuro ou o do computador (Configurações ou o controle externo): o tema dela sai de uso e
 * fica guardado, e o claro ou escuro escolhido entra em todas as janelas.
 */
export async function temaDoAppEscolhido(): Promise<void> {
  const antes = getTemaGuardado(), depois = comUso(antes, false, nativeTheme.shouldUseDarkColors);
  ultimoGesto = null;
  if (depois !== antes) setTemaGuardado(depois);
  await aplicarTema();
  if (depois !== antes) broadcast("tema:changed", {});
}

/* ---------- Pelo chat (src/main/maquina/backend.ts, a cada turno) ---------- */

/**
 * A nota do tema para a mensagem que está saindo; undefined = nada a dizer. Não espera nada de fora: usa o que a janela
 * leu por último. Só com o adicional e o módulo ligado: sem eles o bloco não mudaria nada, e o agente prometeria o que o
 * app não faz.
 */
export function notaDoTemaPara(host: string, mensagem: string, historico: readonly MensagemDoHistorico[]): string | undefined {
  if (!temTema(caps()) || !isTemaHost(host) || (lidos.get(host)?.origem ?? null) === null) return undefined;
  return notaDoTema(getTemaGuardado(), nativeTheme.shouldUseDarkColors, mensagem, historico);
}
/** O que o agente pediu num bloco da resposta. Nunca lança: o turno segue, e o cartão da conversa mostra se entrou em uso. */
async function aplicarDoChat(host: string, pedido: PedidoQueVale): Promise<void> {
  try {
    await exigir(host);
    const g = getTemaGuardado(), escuro = nativeTheme.shouldUseDarkColors;
    ultimoGesto = null;
    await gravar(pedido.acao === "padrao" ? comUso(g, false, escuro) : comMudanca(g, pedido.parcial, escuro));
    log(`[tema] ${host}: a conversa ${pedido.acao === "padrao" ? "voltou ao tema do app" : `mudou ${Object.keys(pedido.parcial).join(", ")}`}`);
  } catch (e) { log(`[tema] ${host}: o bloco da conversa não mudou o tema: ${e instanceof Error ? e.message : String(e)}`); }
}
/**
 * Acompanha a resposta de um turno: a função recebe o texto que já chegou e aplica o primeiro bloco ```tema que fechar
 * com um tema que se use. É um por resposta: quando o agente mostra opções, ou o jeito de voltar atrás, o app não pula de
 * um tema para o outro, e os demais ficam na conversa com o "Usar" (src/renderer/conversa/tema-bloco.ts).
 */
export function ouvirTema(host: string): (texto: string) => void {
  let feito = !temTema(caps());
  return (texto) => {
    if (feito) return;
    const pedido = primeiroPedido(texto);
    if (pedido === null) return;
    feito = true;
    void aplicarDoChat(host, pedido);
  };
}
