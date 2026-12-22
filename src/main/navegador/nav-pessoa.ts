/**
 * A ajuda da pessoa nas abas do agente, parte do Electron: escuta a entrada de verdade de cada aba (`input-event`,
 * mouse e teclado que chegam à página) e as mudanças de endereço, e guarda os atos da pessoa nas abas que uma conversa
 * está usando. A conversa dona recebe o aviso na ação seguinte (nav-api.ts, `atender`). As regras e o texto estão em
 * nav-pessoa-core.ts (testado).
 *
 * Por que `input-event` e não um ouvinte na página: os webviews não têm preload do app e a página não fala com o
 * meu-bot (browser.ts). O clique do agente é por script (`e.click()`) e não passa por aqui; as teclas dele passam
 * (`sendInputEvent`), por isso a janela da ação dele é ignorada inteira (`agenteComeca`/`agenteTermina`).
 * O ponto do evento vem na medida da janela; a página trabalha em pixels de CSS: divide-se pelo zoom da aba.
 */
import type { WebContents } from "electron";
import type { Posse } from "./nav-donos-core";
import { RAJADA_MS, ajudaVazia, atribuirNavegacao, avisoPara, ehDoAgente, janelaVazia, lerDescricao, registrar, resumoDoAto, temAtoDaPessoa, ultimoQueLeva, type Ajuda, type AtoDaPessoa, type AvisoDaAjuda, type JanelaDoAgente } from "./nav-pessoa-core";
import { DESCREVER_FOCO_SCRIPT, descreverPontoScript } from "./nav-scripts";
import { evento } from "../app/depuracao";

/** As posses de cada máquina: o mesmo mapa do nav-api (vivo: quem toma ou perde uma aba muda aqui também). */
const posses = new Map<string, ReadonlyMap<number, Posse>>();
/** A ajuda guardada por aba, com a conversa que era a dona quando ela aconteceu: é a essa conversa que se entrega. */
const ajudas = new Map<number, { host: string; donoId: string; ajuda: Ajuda }>();
/** Descrições ainda a caminho por aba (o nome do elemento de um ato já guardado): quem colhe espera por elas. */
const descrevendo = new Map<number, Set<Promise<void>>>();
/** Quanto `colher` espera por uma descrição a caminho antes de entregar o ato sem nome (página travada, aba fechando). */
const ESPERA_DESCRICAO_MS = 600;
const janelas = new Map<number, JanelaDoAgente>();
const enderecos = new Map<number, string>();
/** A digitação em curso por aba: teclas seguidas no mesmo campo viram um ato só. */
const rajadas = new Map<number, { em: number; ato: AtoDaPessoa }>();

const TECLAS_COM_NOME: ReadonlySet<string> = new Set(["Enter", "Escape", "Tab"]);
const SO_MODIFICADOR: ReadonlySet<string> = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Dead", "Process", "Unidentified"]);

/** O nav-api entrega o mapa de posses da máquina (uma vez, quando o cria). */
export function ligarPosses(host: string, mapa: ReadonlyMap<number, Posse>): void { posses.set(host, mapa); }

/**
 * A conversa dona da aba, como a tela mostra (o selo): enquanto a posse está no mapa. Posse vencida só sai do mapa na
 * ação seguinte de alguma conversa, e até lá o selo continua na aba: é o caso do agente que parou para a pessoa
 * conferir e volta 15 min depois, justamente quando a ajuda dela mais importa.
 */
const donoDe = (host: string, wcId: number): Posse | null => posses.get(host)?.get(wcId) ?? null;
const janelaDe = (wcId: number): JanelaDoAgente => { let j = janelas.get(wcId); if (j === undefined) { j = janelaVazia(); janelas.set(wcId, j); } return j; };

/** O agente começa a mexer nessa aba: a entrada e as mudanças de página até ele terminar são dele. */
export function agenteComeca(wcId: number): void { janelaDe(wcId).agindo += 1; }
export function agenteTermina(wcId: number): void { const j = janelaDe(wcId); j.agindo = Math.max(0, j.agindo - 1); j.fimEm = Date.now(); rajadas.delete(wcId); }

/** O ato entra na hora em que acontece (a ordem e a causa de uma mudança de página dependem disso). */
function guardar(host: string, dono: Posse, ato: AtoDaPessoa): void {
  const g = ajudas.get(ato.aba);
  // A aba mudou de conversa: o que era da anterior não vai para a nova.
  const antes = g !== undefined && g.host === host && g.donoId === dono.id ? g.ajuda : ajudaVazia();
  ajudas.set(ato.aba, { host, donoId: dono.id, ajuda: registrar(antes, ato, Date.now()) });
}
/** A faixa de depuração mostra à pessoa que a ajuda dela foi registrada. */
function anunciar(dono: Posse, ato: AtoDaPessoa): void {
  evento({ origem: "navegador", dono: `${dono.rotulo} (${dono.origem})`, rota: "/pessoa", ok: true, ms: null, resumo: resumoDoAto(ato), aba: ato.aba });
}

async function descrever(wc: WebContents, script: string): Promise<ReturnType<typeof lerDescricao>> {
  try { return wc.isDestroyed() ? lerDescricao(null) : lerDescricao(await wc.executeJavaScript(script, false)); }
  catch { return lerDescricao(null); }
}

/**
 * Guarda o ato já (a ordem e a causa de uma mudança de página dependem de ele estar lá) e completa com o nome do
 * elemento quando a página responder, um instante depois. A descrição a caminho fica anotada: `colher` espera por ela,
 * para o agente que age logo em seguida não receber "um ponto sem elemento reconhecível".
 */
function guardarDescrevendo(host: string, dono: Posse, wc: WebContents, ato: AtoDaPessoa, script: string): void {
  guardar(host, dono, ato);
  const aba = ato.aba;
  const p: Promise<void> = descrever(wc, script).then((d) => { Object.assign(ato, d); anunciar(dono, ato); }).finally(() => { const s = descrevendo.get(aba); if (s !== undefined) { s.delete(p); if (s.size === 0) descrevendo.delete(aba); } });
  let s = descrevendo.get(aba); if (s === undefined) { s = new Set(); descrevendo.set(aba, s); }
  s.add(p);
}

const novoAto = (aba: number, tipo: AtoDaPessoa["tipo"], em: number): AtoDaPessoa => ({ em, aba, tipo, alvo: null, n: null, seletor: null, tecla: null, url: null, sozinha: false, recarregou: false });

/** Entrada de verdade numa aba (browser.ts, `input-event`). Barato para o que não interessa: sai na primeira linha. */
export function aoEntrada(host: string, wc: WebContents, input: Electron.InputEvent): void {
  const t = input.type;
  if (t !== "mouseDown" && t !== "rawKeyDown" && t !== "keyDown") return;
  const agora = Date.now();
  const dono = donoDe(host, wc.id);
  if (dono === null || ehDoAgente(janelaDe(wc.id), agora)) return;
  if (t === "mouseDown") {
    const m = input as Electron.MouseInputEvent;
    if (m.button !== undefined && m.button !== "left") return;
    rajadas.delete(wc.id);
    const z = wc.getZoomFactor() || 1;
    const ato = novoAto(wc.id, "clique", agora);
    guardarDescrevendo(host, dono, wc, ato, descreverPontoScript(m.x / z, m.y / z));
    return;
  }
  const k = input as Electron.KeyboardInputEvent & { key?: string; meta?: boolean; control?: boolean };
  const tecla = typeof k.key === "string" ? k.key : "";
  // Atalho (Cmd/Ctrl + tecla) não é digitação, e tecla de modificador sozinha não é nada.
  if (SO_MODIFICADOR.has(tecla) || k.meta === true || k.control === true) return;
  if (TECLAS_COM_NOME.has(tecla)) {
    rajadas.delete(wc.id);
    const ato = novoAto(wc.id, "tecla", agora); ato.tecla = tecla;
    guardarDescrevendo(host, dono, wc, ato, DESCREVER_FOCO_SCRIPT);
    return;
  }
  const r = rajadas.get(wc.id);
  if (r !== undefined && agora - r.em < RAJADA_MS) { r.em = agora; r.ato.em = agora; return; }
  const ato = novoAto(wc.id, "digitou", agora);
  rajadas.set(wc.id, { em: agora, ato });
  guardarDescrevendo(host, dono, wc, ato, DESCREVER_FOCO_SCRIPT);
}

/** A aba foi para outro endereço (carga inteira, ou troca dentro da página no quadro principal). */
export function aoNavegar(host: string, wcId: number, url: string, naPagina: boolean): void {
  const antes = enderecos.get(wcId);
  enderecos.set(wcId, url);
  if (naPagina && url === antes) return;
  const agora = Date.now();
  const dono = donoDe(host, wcId);
  if (dono === null) return;
  rajadas.delete(wcId);
  const g = ajudas.get(wcId);
  const atos = g !== undefined && g.host === host && g.donoId === dono.id ? g.ajuda.atos : [];
  const ultimo = ultimoQueLeva(atos);
  const de = atribuirNavegacao({ janela: janelaDe(wcId), ultimo, agora });
  if (de === "agente") return;
  if (de === "pessoa" && ultimo !== null) { ultimo.url = url; return; }
  // Trocas seguidas sem ato da pessoa (redirecionamentos, a página se ajeitando): fica a última.
  const anterior = atos[atos.length - 1];
  if (anterior !== undefined && anterior.tipo === "navegou" && anterior.sozinha) { anterior.url = url; anterior.em = agora; anterior.recarregou = false; return; }
  const ato = novoAto(wcId, "navegou", agora); ato.url = url; ato.sozinha = true; ato.recarregou = !naPagina && url === antes;
  guardar(host, dono, ato); anunciar(dono, ato);
}

/** A aba fechou. */
export function aoFechar(wcId: number): void { ajudas.delete(wcId); janelas.delete(wcId); enderecos.delete(wcId); rajadas.delete(wcId); descrevendo.delete(wcId); }

/** Há ato da pessoa (não só a página mudando) esperando esta conversa? É o que faz um clicar/digitar ser recusado. */
export function haAjuda(host: string, donoId: string): boolean {
  for (const g of ajudas.values()) if (g.host === host && g.donoId === donoId && temAtoDaPessoa(g.ajuda.atos)) return true;
  return false;
}

/**
 * O que aconteceu nas abas desta conversa desde a última vez (atos da pessoa e mudanças de página); entrega e esquece.
 * null = nada. Espera (pouco) as descrições a caminho dessas abas: o ato já está guardado, falta só o nome do elemento.
 */
export async function colher(host: string, donoId: string): Promise<AvisoDaAjuda | null> {
  const minhas = (): number[] => [...ajudas].filter(([, g]) => g.host === host && g.donoId === donoId).map(([aba]) => aba);
  const aCaminho = minhas().flatMap((aba) => [...(descrevendo.get(aba) ?? [])]);
  if (aCaminho.length > 0) await Promise.race([Promise.allSettled(aCaminho), new Promise((r) => setTimeout(r, ESPERA_DESCRICAO_MS))]);
  const entregues: Ajuda[] = [];
  for (const aba of minhas()) {
    const g = ajudas.get(aba)!;
    ajudas.delete(aba); rajadas.delete(aba);
    if (g.ajuda.atos.length > 0) entregues.push(g.ajuda);
  }
  return entregues.length === 0 ? null : avisoPara(entregues, Date.now());
}
