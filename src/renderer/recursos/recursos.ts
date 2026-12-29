/**
 * Recursos do app (docs/guia/recursos.md), lado da janela: para cada recurso ligado, carrega o módulo que o
 * empacotamento compilou para dentro do asar (dist/renderer/recursos-codigo/<id>/pagina.js, de scripts/recursos.mjs)
 * e chama o `montar` dele com a API estreita do contrato (./api.ts); ao desligar, chama o `desmontar` e tira o que o
 * core pôs na tela por ele (o botão da barra do Navegador, o que ele pôs acima da caixa de escrever, a folha de estilo,
 * os ouvintes). A lista vem do processo principal (`recursos:lista`) e cada mudança chega por `recursos:mudou`, em
 * todas as janelas. "Ligado" é o que o processo principal diz: o interruptor de Configurações › Recursos ou, no
 * recurso que é um adicional, o direito na conta e o módulo dele ligado na máquina desta janela.
 *
 * A janela nunca quebra por causa de um recurso: módulo que falta, que lança ao carregar ou ao montar fica no
 * console, e o app segue sem ele. Fábrica com dependências explícitas, como a página de um derivado
 * (../extensao/extensao.ts): o `importar` e a parte de tela são trocáveis para o teste rodar em Node.
 */
import type { MeuBotApi, RecursoInfo } from "../../shared/ipc";
import { ipcErrorText } from "../lib/ipc-error.js";
import type { RecursoPagina, RecursoPaginaApi } from "./api.js";

export interface RecursosDeps {
  api: Pick<MeuBotApi, "recursosLista" | "recursoInvocar" | "on">;
  /** O `api.navegador` do recurso e o que desfaz o que ele pôs na barra (../navegador/nav-recursos.ts). */
  navegador(id: string): RecursoPaginaApi["navegador"];
  tirarDaBarra(id: string): void;
  /** O `api.conversa` do recurso e o que solta os ouvintes dele e tira o que ele pôs acima da caixa (../conversa/ganchos.ts). */
  conversa(id: string): RecursoPaginaApi["conversa"];
  soltarConversa(id: string): void;
  /** Liga a folha de estilo do recurso e devolve como tirá-la. */
  ligarEstilo(id: string): () => void;
  /** A lista mudou (para Configurações › Recursos repintar). Chega inteira: quem pinta separa os que são adicionais. */
  aoMudar(infos: RecursoInfo[]): void;
  /** Onde a falha fica registrada (o console da janela). */
  registrar(linha: string): void;
}

interface Montado { pagina: RecursoPagina; tirarEstilo: (() => void) | null }

const motivo = (e: unknown): string => (e instanceof Error ? e.message : String(e));
/** O módulo do recurso, ao lado desta pasta no compilado. Calculado: o arquivo não existe em src/, só no pacote. */
const importarDoPacote = (id: string): Promise<unknown> => import(new URL(`../recursos-codigo/${id}/pagina.js`, import.meta.url).href);

/** Liga os recursos desta janela. Devolve `sincronizar`, para o teste esperar; o app não precisa do retorno. Não lança. */
export function ligarRecursos(deps: RecursosDeps, importar: (id: string) => Promise<unknown> = importarDoPacote): { sincronizar(infos: RecursoInfo[]): Promise<void> } {
  const montados = new Map<string, Montado>();
  const eventos = new Map<string, ((payload: unknown) => void)[]>();
  /** Uma mudança de cada vez: ligar e desligar depressa não monta duas vezes nem desmonta o que ainda está montando. */
  let fila: Promise<void> = Promise.resolve();

  async function montar(info: RecursoInfo): Promise<void> {
    const id = info.id;
    let tirarEstilo: (() => void) | null = null;
    try {
      const modulo = await importar(id);
      const f = typeof modulo === "object" && modulo !== null ? (modulo as { montar?: unknown }).montar : undefined;
      if (typeof f !== "function") throw new Error("o código do recurso não exporta a função montar");
      if (info.estilo) tirarEstilo = deps.ligarEstilo(id);
      const api: RecursoPaginaApi = {
        // A recusa chega ao recurso só com a frase do handler, sem o prefixo que o Electron põe no erro do IPC.
        invocar: (nome, payload) => deps.api.recursoInvocar(id, nome, payload).catch((e: unknown) => { throw new Error(ipcErrorText(e)); }),
        aoEvento: (ouvinte) => { eventos.set(id, [...(eventos.get(id) ?? []), ouvinte]); },
        navegador: deps.navegador(id),
        conversa: deps.conversa(id),
      };
      const pagina: unknown = (f as (api: RecursoPaginaApi) => unknown)(api);
      const desmontar = typeof pagina === "object" && pagina !== null ? (pagina as { desmontar?: unknown }).desmontar : undefined;
      if (typeof desmontar !== "function") throw new Error("o montar não devolveu { desmontar }");
      montados.set(id, { pagina: { desmontar: () => { (desmontar as () => void).call(pagina); } }, tirarEstilo });
    } catch (e) {
      // O `montar` pode ter posto o botão na barra ou se inscrito na conversa antes de falhar: sai tudo o que o core pôs por ele.
      eventos.delete(id); deps.tirarDaBarra(id); deps.soltarConversa(id); tirarEstilo?.();
      deps.registrar(`[recurso ${id}] a página não carregou, o app segue sem ela: ${motivo(e)}`);
    }
  }

  function desmontar(id: string): void {
    const m = montados.get(id);
    if (m === undefined) return;
    montados.delete(id);
    eventos.delete(id);
    // O `desmontar` ainda fala com a conversa (a Fila de mensagens devolve à caixa o que esperava); só depois os ouvintes saem.
    try { m.pagina.desmontar(); } catch (e) { deps.registrar(`[recurso ${id}] o desmontar falhou: ${motivo(e)}`); }
    deps.tirarDaBarra(id);
    deps.soltarConversa(id);
    m.tirarEstilo?.();
  }

  async function aplicar(infos: RecursoInfo[]): Promise<void> {
    const quer = new Map(infos.filter((i) => i.ligado && !i.falhou).map((i) => [i.id, i]));
    for (const id of [...montados.keys()]) if (!quer.has(id)) desmontar(id);
    for (const [id, info] of quer) if (!montados.has(id)) await montar(info);
    try { deps.aoMudar(infos); } catch (e) { deps.registrar(`[recursos] Configurações não repintou: ${motivo(e)}`); }
  }
  /** Já chegou alguma lista: a primeira leitura, se responder depois de um `recursos:mudou`, é mais velha e não vale. */
  let chegou = false;
  const sincronizar = (infos: RecursoInfo[]): Promise<void> => { chegou = true; fila = fila.then(() => aplicar(infos)).catch((e: unknown) => { deps.registrar(`[recursos] ${motivo(e)}`); }); return fila; };

  deps.api.on("recurso:evento", ({ recurso, payload }) => {
    for (const f of eventos.get(recurso) ?? []) { try { f(payload); } catch (e) { deps.registrar(`[recurso ${recurso}] aoEvento lançou: ${motivo(e)}`); } }
  });
  deps.api.on("recursos:mudou", (infos) => { void sincronizar(infos); });
  void deps.api.recursosLista().then((infos) => { if (!chegou) void sincronizar(infos); }).catch((e: unknown) => { deps.registrar(`[recursos] não li a lista: ${motivo(e)}`); });
  return { sincronizar };
}
