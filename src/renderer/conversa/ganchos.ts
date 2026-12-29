/**
 * O encaixe da conversa para os recursos do app (docs/guia/recursos.md): o que um recurso acompanha e faz na conversa
 * e na caixa de escrever (`api.conversa`, src/renderer/recursos/api.ts). Aqui fica o que cada recurso inscreveu e a
 * repartição dos avisos. Quem tem a conversa são o renderer.ts e o envio.ts: eles se apresentam (`ligar`) e avisam a
 * cada passo (`caixaMudou`, `turnoTerminou`, `conversaLiberou`, `mandouAMao`, `conversaFechou`). O primeiro recurso
 * que usa isto é a Fila de mensagens, que morou no app até 29 dez 2026 e hoje vem do repositório dela.
 *
 * A conversa nunca quebra por causa de um recurso: ouvinte que lança fica no registro e os outros seguem. Fábrica com
 * dependências explícitas, como o carregador dos recursos (../recursos/recursos.ts): o teste roda em Node, sem tela.
 */
import type { ConversaDoRecurso, FimDoTurno, ResultadoDoEnvio } from "../recursos/api.js";

/** O que a conversa empresta aos recursos: quem tem a tela entrega ao ligar. */
export interface ConversaDoApp {
  /** A conversa à frente, ou null. */
  ativa(): string | null;
  /** A conversa está aberta nesta janela, com uma resposta em andamento? */
  ocupada(conversa: string): boolean;
  /** Manda como um envio à mão (envio.ts › enviarPorId). */
  enviar(conversa: string, texto: string): ResultadoDoEnvio;
  /** Põe o texto na caixa da conversa (ou no rascunho dela); false = ela não está aberta nesta janela. */
  porNaCaixa(conversa: string, texto: string): boolean;
  focarCaixa(): void;
  /** Cria, já no lugar, o elemento de um recurso acima da caixa de escrever. */
  criarAcimaDaCaixa(recurso: string): HTMLElement;
  /** A caixa precisa ser repintada: um recurso passou a ficar com as mensagens da resposta, ou deixou de ficar. */
  repintarCaixa(): void;
}

/** Quem fica com o que a pessoa manda durante a resposta. `ficar` devolve false quando o recurso lançou: a mensagem continua na caixa. */
export interface FicaComAMensagem {
  dica: string;
  ficar(conversa: string, texto: string): boolean;
}

export interface GanchosDaConversa {
  /** Quem tem a conversa se apresenta (uma vez, antes de qualquer recurso montar). */
  ligar(app: ConversaDoApp): void;
  /** O `api.conversa` de um recurso. */
  doRecurso(id: string): ConversaDoRecurso;
  /** O recurso foi desmontado: os ouvintes dele somem e o que ele pôs acima da caixa sai. */
  soltar(id: string): void;
  /** O recurso que fica com a mensagem mandada durante a resposta; null = ninguém, a caixa espera a resposta acabar. */
  quemFica(): FicaComAMensagem | null;
  caixaMudou(): void;
  turnoTerminou(conversa: string, fim: FimDoTurno): void;
  conversaLiberou(conversa: string, fim: FimDoTurno | null): void;
  mandouAMao(conversa: string): void;
  conversaFechou(conversa: string): void;
}

interface Inscrito {
  durante: { dica: string; ficar: (conversa: string, texto: string) => void } | null;
  mudou: (() => void)[];
  terminou: ((conversa: string, fim: FimDoTurno) => void)[];
  liberou: ((conversa: string, fim: FimDoTurno | null) => void)[];
  mandou: ((conversa: string) => void)[];
  fechou: ((conversa: string) => void)[];
  acima: HTMLElement | null;
}

const motivo = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** `registrar` = onde a falha de um recurso fica escrita (o console da janela). */
export function criarGanchosDaConversa(registrar: (linha: string) => void): GanchosDaConversa {
  let app: ConversaDoApp | null = null;
  /** Na ordem em que os recursos montaram: é a ordem dos avisos, e a de quem fica com a mensagem. */
  const inscritos = new Map<string, Inscrito>();

  const de = (id: string): Inscrito => {
    let i = inscritos.get(id);
    if (i === undefined) { i = { durante: null, mudou: [], terminou: [], liberou: [], mandou: [], fechou: [], acima: null }; inscritos.set(id, i); }
    return i;
  };
  const exigeFuncao = (o: string, f: unknown): void => { if (typeof f !== "function") throw new Error(`${o}: falta o ouvinte`); };
  /**
   * Chama os ouvintes de todos os recursos; o que lança não cala os outros. Percorre uma cópia da lista, e o recurso
   * que foi solto no meio do aviso (por um ouvinte anterior) não ouve mais nada: solto é solto.
   */
  function avisar<A extends unknown[]>(nome: string, quais: (i: Inscrito) => ((...args: A) => void)[], ...args: A): void {
    for (const [id, i] of [...inscritos]) for (const f of [...quais(i)]) {
      if (inscritos.get(id) !== i) break;
      try { f(...args); } catch (e) { registrar(`[recurso ${id}] ${nome} lançou: ${motivo(e)}`); }
    }
  }

  return {
    ligar(a) { app = a; },
    doRecurso(id) {
      return {
        ativa: () => app?.ativa() ?? null,
        ocupada: (conversa) => app?.ocupada(String(conversa)) ?? false,
        aoMudar: (ouvinte) => { exigeFuncao("conversa.aoMudar()", ouvinte); de(id).mudou.push(ouvinte); },
        aoMandarDuranteAResposta: (dica, ficar) => {
          exigeFuncao("conversa.aoMandarDuranteAResposta()", ficar);
          if (typeof dica !== "string" || dica.trim() === "") throw new Error("conversa.aoMandarDuranteAResposta(): falta a dica da caixa de escrever");
          const i = de(id);
          if (i.durante !== null) throw new Error("conversa.aoMandarDuranteAResposta() já foi chamado: um recurso se inscreve uma vez");
          i.durante = { dica: dica.trim(), ficar };
          // A caixa da conversa que está respondendo destrava agora, sem esperar a próxima repintura.
          app?.repintarCaixa();
        },
        aoTerminarTurno: (ouvinte) => { exigeFuncao("conversa.aoTerminarTurno()", ouvinte); de(id).terminou.push(ouvinte); },
        aoLiberar: (ouvinte) => { exigeFuncao("conversa.aoLiberar()", ouvinte); de(id).liberou.push(ouvinte); },
        aoMandarAMao: (ouvinte) => { exigeFuncao("conversa.aoMandarAMao()", ouvinte); de(id).mandou.push(ouvinte); },
        aoFechar: (ouvinte) => { exigeFuncao("conversa.aoFechar()", ouvinte); de(id).fechou.push(ouvinte); },
        enviar: (conversa, texto) => (app === null || typeof conversa !== "string" || typeof texto !== "string" ? "desconhecida" : app.enviar(conversa, texto)),
        porNaCaixa: (conversa, texto) => app !== null && typeof conversa === "string" && typeof texto === "string" && app.porNaCaixa(conversa, texto),
        focarCaixa: () => { app?.focarCaixa(); },
        acimaDaCaixa: () => {
          const i = de(id);
          if (i.acima !== null) return i.acima;
          if (app === null) throw new Error("conversa.acimaDaCaixa(): a conversa ainda não está pronta");
          i.acima = app.criarAcimaDaCaixa(id);
          return i.acima;
        },
      };
    },
    soltar(id) {
      const i = inscritos.get(id);
      if (i === undefined) return;
      inscritos.delete(id);
      i.acima?.remove();
      // Quem ficava com as mensagens saiu: a caixa volta a esperar a resposta acabar (ou passa ao próximo inscrito).
      if (i.durante !== null) app?.repintarCaixa();
    },
    quemFica() {
      for (const [id, i] of inscritos) {
        const d = i.durante;
        if (d === null) continue;
        return { dica: d.dica, ficar: (conversa, texto) => { try { d.ficar(conversa, texto); return true; } catch (e) { registrar(`[recurso ${id}] não ficou com a mensagem, ela continua na caixa: ${motivo(e)}`); return false; } } };
      }
      return null;
    },
    caixaMudou() { avisar("conversa.aoMudar", (i) => i.mudou); },
    turnoTerminou(conversa, fim) { avisar("conversa.aoTerminarTurno", (i) => i.terminou, conversa, fim); },
    conversaLiberou(conversa, fim) { avisar("conversa.aoLiberar", (i) => i.liberou, conversa, fim); },
    mandouAMao(conversa) { avisar("conversa.aoMandarAMao", (i) => i.mandou, conversa); },
    conversaFechou(conversa) { avisar("conversa.aoFechar", (i) => i.fechou, conversa); },
  };
}

/** Os ganchos desta janela: o renderer.ts e o envio.ts avisam por aqui, e o carregador dos recursos entrega `doRecurso` a cada um. */
export const ganchos = criarGanchosDaConversa((linha) => { console.error(linha); });
