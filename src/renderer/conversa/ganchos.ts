/**
 * O encaixe da conversa para os recursos do app (docs/guia/recursos.md): o que um recurso acompanha e faz na conversa
 * e na caixa de escrever (`api.conversa`, src/renderer/recursos/api.ts). Aqui fica o que cada recurso inscreveu e a
 * repartição dos avisos. Quem tem a conversa são o renderer.ts e o envio.ts: eles se apresentam (`ligar`) e avisam a
 * cada passo (`caixaMudou`, `turnoTerminou`, `conversaLiberou`, `mandouAMao`, `conversaFechou`). O primeiro recurso
 * que usa isto é a Fila de mensagens, que morou no app até 29 dez 2026 e hoje vem do repositório dela. O segundo são
 * os Anexos na conversa: o recurso guarda os arquivos que vão com a próxima mensagem (`cuidarDosArquivos`), e o
 * envio.ts pergunta por eles quando a mensagem sai (`quemCuidaDosArquivos`).
 *
 * A conversa nunca quebra por causa de um recurso: ouvinte que lança fica no registro e os outros seguem. Fábrica com
 * dependências explícitas, como o carregador dos recursos (../recursos/recursos.ts): o teste roda em Node, sem tela.
 */
import { ANEXO_MAX_BYTES, ANEXOS_MAX } from "../../shared/anexos.js";
import type { ArquivoDaMensagem, ConversaDoRecurso, CuidaDosArquivos, FimDoTurno, ResultadoDoEnvio } from "../recursos/api.js";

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
  /**
   * A caixa precisa ser repintada: um recurso passou a ficar com as mensagens da resposta ou com os arquivos (o clipe
   * aparece), ou deixou de ficar.
   */
  repintarCaixa(): void;
  /** Uma linha de aviso na conversa, no tom de atenção; false = ela não está aberta nesta janela. */
  avisar(conversa: string, texto: string): boolean;
}

/** Quem fica com o que a pessoa manda durante a resposta. `ficar` devolve false quando o recurso lançou: a mensagem continua na caixa. */
export interface FicaComAMensagem {
  dica: string;
  ficar(conversa: string, texto: string): boolean;
}

/**
 * Quem cuida dos arquivos das mensagens, como o envio.ts e a caixa o veem: o recurso que lança não derruba o envio
 * (a falha fica no registro) e o que ele devolve é conferido antes de virar mensagem.
 */
export interface CuidadorDosArquivos {
  /** false = o recurso lançou: os arquivos não entraram. */
  chegaram(conversa: string, arquivos: readonly ArquivoDaMensagem[], pastas: number): boolean;
  /** Os que vão com a próxima mensagem: só os bem formados, sem repetir o caminho, até o limite do app. */
  daVez(conversa: string): ArquivoDaMensagem[];
  sairam(conversa: string): void;
  voltaram(conversa: string, arquivos: readonly ArquivoDaMensagem[]): void;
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
  /** O recurso que cuida dos arquivos das mensagens; null = ninguém: o clipe não existe e o arquivo solto na caixa vira aviso. */
  quemCuidaDosArquivos(): CuidadorDosArquivos | null;
  caixaMudou(): void;
  turnoTerminou(conversa: string, fim: FimDoTurno): void;
  conversaLiberou(conversa: string, fim: FimDoTurno | null): void;
  mandouAMao(conversa: string): void;
  conversaFechou(conversa: string): void;
}

interface Inscrito {
  durante: { dica: string; ficar: (conversa: string, texto: string) => void } | null;
  arquivos: CuidaDosArquivos | null;
  mudou: (() => void)[];
  terminou: ((conversa: string, fim: FimDoTurno) => void)[];
  liberou: ((conversa: string, fim: FimDoTurno | null) => void)[];
  mandou: ((conversa: string) => void)[];
  fechou: ((conversa: string) => void)[];
  acima: HTMLElement | null;
}

const motivo = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Onde o bloco de um recurso entra acima da caixa de escrever: em ordem do id, e não de quem montou primeiro. Sem isso
 * o desenho dependeria da ordem em que a pessoa instalou os módulos; assim os arquivos que esperam (anexos) ficam
 * sempre acima da fila de mensagens (fila), como eram quando os dois moravam no app. Devolve a posição entre os
 * blocos que já estão lá (`jaEstao`, os ids na ordem da tela).
 */
export function lugarAcimaDaCaixa(jaEstao: readonly string[], novo: string): number {
  const i = jaEstao.findIndex((id) => id > novo);
  return i < 0 ? jaEstao.length : i;
}

/** Os arquivos que um recurso devolveu: só os bem formados, sem repetir o caminho, até o limite do app. O resto some. */
export function arquivosConferidos(v: unknown): ArquivoDaMensagem[] {
  if (!Array.isArray(v)) return [];
  const out: ArquivoDaMensagem[] = [];
  for (const a of v as unknown[]) {
    if (typeof a !== "object" || a === null) continue;
    const { caminho, nome, bytes } = a as Record<string, unknown>;
    if (typeof caminho !== "string" || caminho === "" || typeof nome !== "string" || nome === "" || typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) continue;
    if (out.some((x) => x.caminho === caminho)) continue;
    out.push({ caminho, nome, bytes });
    if (out.length >= ANEXOS_MAX) break;
  }
  return out;
}

/** `registrar` = onde a falha de um recurso fica escrita (o console da janela). */
export function criarGanchosDaConversa(registrar: (linha: string) => void): GanchosDaConversa {
  let app: ConversaDoApp | null = null;
  /** Na ordem em que os recursos montaram: é a ordem dos avisos, e a de quem fica com a mensagem. */
  const inscritos = new Map<string, Inscrito>();

  const de = (id: string): Inscrito => {
    let i = inscritos.get(id);
    if (i === undefined) { i = { durante: null, arquivos: null, mudou: [], terminou: [], liberou: [], mandou: [], fechou: [], acima: null }; inscritos.set(id, i); }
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
        cuidarDosArquivos: (quem) => {
          const q = quem as Partial<CuidaDosArquivos> | null | undefined;
          for (const f of ["chegaram", "daVez", "sairam", "voltaram"] as const) if (typeof q?.[f] !== "function") throw new Error(`conversa.cuidarDosArquivos(): falta ${f}()`);
          const i = de(id);
          if (i.arquivos !== null) throw new Error("conversa.cuidarDosArquivos() já foi chamado: um recurso se inscreve uma vez");
          i.arquivos = quem;
          // O clipe aparece agora, sem esperar a próxima repintura.
          app?.repintarCaixa();
          return { porMensagem: ANEXOS_MAX, bytesPorArquivo: ANEXO_MAX_BYTES };
        },
        avisar: (conversa, texto) => app !== null && typeof conversa === "string" && typeof texto === "string" && texto.trim() !== "" && app.avisar(conversa, texto.trim()),
      };
    },
    soltar(id) {
      const i = inscritos.get(id);
      if (i === undefined) return;
      inscritos.delete(id);
      i.acima?.remove();
      // Quem ficava com as mensagens saiu: a caixa volta a esperar a resposta acabar (ou passa ao próximo inscrito).
      // Quem cuidava dos arquivos saiu: o clipe some, e o que ele guardava não vai em mensagem nenhuma.
      if (i.durante !== null || i.arquivos !== null) app?.repintarCaixa();
    },
    quemFica() {
      for (const [id, i] of inscritos) {
        const d = i.durante;
        if (d === null) continue;
        return { dica: d.dica, ficar: (conversa, texto) => { try { d.ficar(conversa, texto); return true; } catch (e) { registrar(`[recurso ${id}] não ficou com a mensagem, ela continua na caixa: ${motivo(e)}`); return false; } } };
      }
      return null;
    },
    quemCuidaDosArquivos() {
      for (const [id, i] of inscritos) {
        const q = i.arquivos;
        if (q === null) continue;
        const tentar = <T>(nome: string, f: () => T, senao: T): T => { try { return f(); } catch (e) { registrar(`[recurso ${id}] arquivos.${nome} lançou: ${motivo(e)}`); return senao; } };
        return {
          chegaram: (conversa, arquivos, pastas) => tentar("chegaram", () => { q.chegaram(conversa, arquivos, pastas); return true; }, false),
          daVez: (conversa) => arquivosConferidos(tentar<unknown>("daVez", () => q.daVez(conversa), [])),
          sairam: (conversa) => { tentar("sairam", () => { q.sairam(conversa); }, undefined); },
          voltaram: (conversa, arquivos) => { tentar("voltaram", () => { q.voltaram(conversa, arquivos); }, undefined); },
        };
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
