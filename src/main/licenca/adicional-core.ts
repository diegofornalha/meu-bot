/**
 * Adicionais do app que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts): quem tem cada um e onde ele
 * roda, a regra pura. São duas perguntas separadas: o **direito** (a conta) e o **módulo** (ligado em cada máquina,
 * importado do repositório dele). Sem Electron: testável com node --test. O estado com a oferta, o "Assinar" e a
 * releitura da conta estão em adicional.ts.
 */
import type { RegraDoAdicional } from "../../shared/adicionais";
import type { LicenseView, ModulosLista, PlanName } from "../../shared/ipc";
import { moduloLigadoNaListagem } from "../../shared/modulos-listagem";
import { acessoModulos, acessoProduto, proOk, type AcessoProduto } from "./licenca";

/**
 * O direito ao adicional. Sem ele, o módulo ligado na máquina não faz nada, e o cartão é a oferta. De onde veio:
 * `incluido` (super admin), `peloPro` (o plano o traz), `peloTeste` (o teste grátis) ou `pelaMaquina` (a licença
 * da máquina da janela, e só nela); sem nenhum, o add-on assinado na conta.
 */
export interface DireitoAoAdicional { liberado: boolean; incluido: boolean; peloTeste?: true; peloPro?: true; pelaMaquina?: true }

/**
 * O direito pela conta meu-bot:
 * - Super admin (conta Pro sem prazo): o adicional vem incluído. Não depende de o add-on estar na licença: um catálogo
 *   vazio no ambiente não o tira dele.
 * - Com o Pro em vigor (`pro`, licenca.ts › proOk), o adicional cuja regra diz `pro`: incluído no plano, com ou sem
 *   o add-on à parte (quem paga os dois lê que o plano já o traz). O teste grátis do Pro é Pro em vigor.
 * - Os outros: só com o add-on em dia na licença da conta ("ok"; ausente, vencida ou sem licença lida = sem o
 *   adicional).
 * - No teste grátis do Pro (`teste`, licenca.ts › testeOk), sem o add-on, o adicional cuja regra diz `teste`: liberado,
 *   para a pessoa testar com todos os recursos. Acabou o teste, sai junto.
 *
 * Com o direito, falta o módulo: é ele que liga o adicional em cada máquina (`adicionalRodaNaMaquina`).
 */
export function direitoAoAdicional(regra: Pick<RegraDoAdicional, "teste" | "pro">, addon: AcessoProduto, superAdmin: boolean, teste = false, pro = false): DireitoAoAdicional {
  if (superAdmin) return { liberado: true, incluido: true };
  if (regra.pro === true && pro) return { liberado: true, incluido: false, peloPro: true };
  if (regra.teste && teste && addon !== "ok") return { liberado: true, incluido: false, peloTeste: true };
  return { liberado: addon === "ok", incluido: false };
}

/**
 * O direito pela licença da máquina da janela, para a regra que a aceita (`maquina`): o add-on aplicado nela ou, na
 * regra que o Pro inclui, o Pro em vigor nela. No app de um produto (`exige` acima do free) o que vale no lugar do Pro
 * é o produto em dia, como em todo portão do Pro (acesso.ts › assertAcesso). null = não deu para saber (a licença não
 * foi lida, ou a máquina não diz do produto): fica o que se sabia dela. Em Este Mac a licença é a da conta, e quem
 * chama nem pergunta.
 */
export function direitoPelaMaquina(regra: Pick<RegraDoAdicional, "addon" | "pro" | "maquina">, view: LicenseView | null, maquina: string, exige: PlanName, produto: string, now: number = Date.now()): boolean | null {
  if (regra.maquina !== true) return false;
  if (view === null) return null;
  if (acessoModulos(view, maquina, regra.addon, now) === "ok") return true;
  if (regra.pro !== true) return false;
  if (exige === "free") return proOk(view.license, now);
  const a = acessoProduto(view, maquina, exige, produto, now);
  return a === "unknown" ? null : a === "ok";
}

/**
 * O direito que a licença de cada máquina dá (a regra `maquina`), guardado como a licença que ela disse por último e
 * não como sim ou não: a licença também vence pelo relógio, sem evento nenhum, e um "sim" guardado continuaria valendo
 * depois da data, até alguém ler a máquina de novo. `chave` é de quem chama (o add-on e a máquina).
 */
export interface DireitosPelaMaquina<V> {
  /** A máquina disse a licença dela. Quando `avaliar` devolve null (não deu para saber), fica o que se sabia. */
  anotar(chave: string, vista: V): void;
  /** A licença guardada dá o direito agora? Avaliada na hora da pergunta. */
  tem(chave: string): boolean;
  /** Quem tem o direito agora. */
  chaves(): string[];
  /**
   * O que virou desde a última vez que isto foi perguntado: a licença lida que passou a dar (ou deixou de dar) o
   * direito, e a que venceu pelo relógio. É o que quem avisa as janelas pergunta, depois de cada leitura e de tempos
   * em tempos. A licença que venceu sai da lista: só volta a valer lida de novo.
   */
  mudancas(): { chave: string; tem: boolean }[];
  /** Não há licença guardada: ninguém para vigiar. */
  vazio(): boolean;
}
export function criarDireitosPelaMaquina<V>(avaliar: (chave: string, vista: V, agora: number) => boolean | null, agora: () => number): DireitosPelaMaquina<V> {
  const vistas = new Map<string, V>();
  /** Quem tinha o direito da última vez que `mudancas` respondeu. */
  let ditas = new Set<string>();
  const tem = (chave: string): boolean => { const v = vistas.get(chave); return v !== undefined && avaliar(chave, v, agora()) === true; };
  return {
    anotar(chave, vista) {
      const d = avaliar(chave, vista, agora());
      if (d === null) return;
      if (d) vistas.set(chave, vista); else vistas.delete(chave);
    },
    tem,
    chaves: () => [...vistas.keys()].filter(tem),
    mudancas() {
      for (const chave of [...vistas.keys()]) if (!tem(chave)) vistas.delete(chave);
      const agoraTem = new Set(vistas.keys());
      const viradas = [
        ...[...agoraTem].filter((chave) => !ditas.has(chave)).map((chave) => ({ chave, tem: true })),
        ...[...ditas].filter((chave) => !agoraTem.has(chave)).map((chave) => ({ chave, tem: false })),
      ];
      ditas = agoraTem;
      return viradas;
    },
    vazio: () => vistas.size === 0,
  };
}

/**
 * O módulo de um adicional está ligado na máquina, pelo que a listagem dos módulos dela devolveu (ele vem do
 * repositório do adicional, importado em "Meus módulos"; o que este computador não conseguiu mostrar conta pelo que a
 * máquina disse dele). null = a máquina não respondeu: fica o que se sabia.
 */
export function moduloLigadoNasListas(listas: readonly Pick<ModulosLista, "erroMaquina" | "modulos" | "naoMostrados">[], id: string): boolean | null {
  return moduloLigadoNaListagem(listas, id);
}

/** A leitura que deu certo vale por este tempo: depois dele, a próxima pergunta da janela lê a máquina de novo. */
export const LEITURA_VALE_MS = 5 * 60_000;

/**
 * As importações de módulo em curso em cada máquina, e quantas já começaram nela. Importar no lugar de outro
 * repositório (o fork no lugar do original) desliga o módulo antigo antes de instalar o novo: no meio da troca a
 * máquina diz "desligado" de um módulo que a pessoa não tirou. Quem importa avisa o começo e chama, no fim, o que
 * `comecar` devolveu; quem lê os módulos fora da página (a leitura abaixo) pergunta aqui se cruzou com uma.
 */
export interface ImportacoesDeModulo {
  /** Começou uma importação nesta máquina. Devolve o aviso do fim (chamar duas vezes não conta duas). */
  comecar(maquina: string): () => void;
  emCurso(maquina: string): boolean;
  /** Quantas importações já começaram nesta máquina: quem leu compara o antes e o depois. */
  comecadas(maquina: string): number;
}
export function criarImportacoes(): ImportacoesDeModulo {
  const emCurso = new Map<string, number>(), comecadas = new Map<string, number>();
  return {
    comecar(maquina) {
      emCurso.set(maquina, (emCurso.get(maquina) ?? 0) + 1);
      comecadas.set(maquina, (comecadas.get(maquina) ?? 0) + 1);
      let aberta = true;
      return () => {
        if (!aberta) return;
        aberta = false;
        const n = (emCurso.get(maquina) ?? 1) - 1;
        if (n > 0) emCurso.set(maquina, n); else emCurso.delete(maquina);
      };
    },
    emCurso: (maquina) => emCurso.has(maquina),
    comecadas: (maquina) => comecadas.get(maquina) ?? 0,
  };
}

/**
 * A leitura, fora da página Módulos, dos módulos que se instalam em cada máquina. O app anota o módulo quando a página
 * lista os módulos e quando ele mesmo liga, desliga ou remove um; mas a janela que abre direto na conversa não passa
 * por lá, e o módulo instalado por outro computador (ou por outro app neste Mac, que guarda as configurações dele)
 * deixava o recurso parado até a pessoa abrir a página. Então, na primeira pergunta da janela de uma máquina, o app lê
 * nela só os módulos de `ids` (`ler`: um comando) e entrega o que ela disse de cada um (`entregar`).
 *
 * Uma leitura por máquina de cada vez; a que deu certo vale por LEITURA_VALE_MS (o módulo pode ter sido instalado ou
 * removido por outro computador com este app aberto); a máquina que não respondeu (`null`, ou a leitura lançou) é
 * lida de novo na próxima pergunta, sem intervalo: quem reconecta em seguida não espera. A leitura que cruza com uma
 * importação de módulo deste app na mesma máquina (`importacoes`) não vale: com uma em curso ela nem começa, e a que
 * começou durante a leitura a descarta como se a máquina não tivesse respondido. Sem isso, o "desligado" do meio de uma
 * troca de repositório desligaria o que depende do módulo (o Acesso pela web, na última máquina). Não lança.
 */
export function criarLeituraDosModulos(dep: { ler(maquina: string, ids: readonly string[]): Promise<Record<string, boolean> | null>; agora(): number; erro(maquina: string, e: unknown): void; importacoes: Pick<ImportacoesDeModulo, "emCurso" | "comecadas"> }): (maquina: string, ids: readonly string[], entregar: (id: string, ligado: boolean) => void) => void {
  const pes = new Map<string, "lendo" | { lidaEm: number }>();
  return (maquina, ids, entregar) => {
    const pe = pes.get(maquina);
    if (pe === "lendo" || (pe !== undefined && dep.agora() - pe.lidaEm < LEITURA_VALE_MS)) return;
    if (dep.importacoes.emCurso(maquina)) return;
    const comecadas = dep.importacoes.comecadas(maquina);
    pes.set(maquina, "lendo");
    void (async (): Promise<void> => {
      let lido: Record<string, boolean> | null = null;
      try { lido = await dep.ler(maquina, ids); } catch (e) { dep.erro(maquina, e); }
      if (lido === null || dep.importacoes.comecadas(maquina) !== comecadas) { pes.delete(maquina); return; }
      pes.set(maquina, { lidaEm: dep.agora() });
      for (const [id, ligado] of Object.entries(lido)) {
        try { entregar(id, ligado); } catch (e) { dep.erro(maquina, e); }
      }
    })();
  };
}

/**
 * A leitura da licença de uma máquina, para o adicional que vale por ela (a regra `maquina`). Uma de cada vez por
 * máquina; a que deu certo vale por LEITURA_VALE_MS, e a máquina que não respondeu (`ler` devolve false, ou lança) é
 * lida de novo na próxima pergunta. `fresco`: a licença acabou de mudar, e não serve a leitura de há pouco nem a que
 * já corria quando o pedido chegou (ela pode ter lido a licença de antes): espera por ela e lê de novo. Dois pedidos
 * frescos que chegam juntos dividem a mesma leitura nova. Resolve se a licença está lida: `true` pela leitura que deu
 * certo (a deste pedido, a que já corria ou a de há pouco), `false` quando a máquina não respondeu. Não lança.
 */
export function criarLeituraDaLicenca(dep: { ler(maquina: string): Promise<boolean>; agora(): number }): (maquina: string, fresco: boolean) => Promise<boolean> {
  const lidaEm = new Map<string, number>();
  /** A leitura em curso de cada máquina, com a vez em que começou; `fim` resolve se ela leu. */
  const emCurso = new Map<string, { vez: number; fim: Promise<boolean> }>();
  /** Pedidos e leituras tiram a vez do mesmo contador: a leitura de vez maior que a do pedido começou depois dele. */
  let vez = 0;
  return async (maquina, fresco) => {
    const pedido = ++vez;
    for (let c = emCurso.get(maquina); c !== undefined; c = emCurso.get(maquina)) {
      const leu = await c.fim;
      if (!fresco || c.vez > pedido) return leu;
    }
    const lida = lidaEm.get(maquina);
    if (!fresco && lida !== undefined && dep.agora() - lida < LEITURA_VALE_MS) return true;
    const minha: { vez: number; fim: Promise<boolean> } = { vez: ++vez, fim: Promise.resolve(false) };
    emCurso.set(maquina, minha);
    minha.fim = (async (): Promise<boolean> => {
      let leu = false;
      try { leu = await dep.ler(maquina); } catch { /* a máquina não respondeu: fica o que se sabia */ }
      if (leu) lidaEm.set(maquina, dep.agora());
      if (emCurso.get(maquina) === minha) emCurso.delete(maquina);
      return leu;
    })();
    return minha.fim;
  };
}

/** Depois de uma espera sem resposta, os turnos seguintes não esperam por esta máquina (nem a leem) durante este tempo. */
export const SEM_RESPOSTA_VALE_MS = 30_000;
/**
 * A espera de um turno pela licença da máquina: no máximo `esperaMs` pela leitura (`ler` resolve se a licença está
 * lida; a leitura que já corre serve, e dois turnos juntos esperam a mesma). A máquina que não respondeu a tempo, ou
 * cuja leitura falhou, fica marcada por `intervaloMs`: nesse tempo os turnos seguintes seguem sem esperar nem ler,
 * para a mensagem não pagar a espera inteira a cada vez. A marca é da resposta que faltou, não da pergunta: enquanto a
 * primeira leitura corre, o turno que chega espera por ela também (marcada na pergunta, o segundo turno seguia sem
 * esperar a licença que o primeiro ainda lia). `dormir(ms)` é o timer do teto, com o `parar` dele. Não lança.
 */
export function criarEsperaDoTurno(dep: { ler(maquina: string): Promise<boolean>; agora(): number; dormir(ms: number): { fim: Promise<void>; parar(): void } }, intervaloMs: number = SEM_RESPOSTA_VALE_MS): (maquina: string, esperaMs: number) => Promise<void> {
  const semRespostaEm = new Map<string, number>();
  return async (maquina, esperaMs) => {
    const marca = semRespostaEm.get(maquina);
    if (marca !== undefined && dep.agora() - marca < intervaloMs) return;
    const teto = dep.dormir(esperaMs);
    let leu: boolean | null = null;
    try { leu = await Promise.race([Promise.resolve().then(() => dep.ler(maquina)).catch(() => false), teto.fim.then(() => null)]); } finally { teto.parar(); }
    if (leu === true) semRespostaEm.delete(maquina); else semRespostaEm.set(maquina, dep.agora());
  };
}

/**
 * O recurso do adicional roda no processo principal? Com alguma máquina em que o módulo está ligado e há o direito: o
 * processo é um só para todas as janelas, e sem máquina nenhuma assim não há quem o use. `direitoEm`: o direito na
 * janela de cada máquina (o da conta vale em todas; o da licença de uma máquina, só nela).
 */
export const adicionalRodaNoApp = (direitoEm: (maquina: string) => Pick<DireitoAoAdicional, "liberado">, maquinas: readonly string[]): boolean => maquinas.some((m) => direitoEm(m).liberado);
/** E na janela desta máquina? Com o direito e o módulo ligado nela. */
export const adicionalRodaNaMaquina = (d: Pick<DireitoAoAdicional, "liberado">, maquinas: readonly string[], maquina: string): boolean => d.liberado && maquinas.includes(maquina);
