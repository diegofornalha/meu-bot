/**
 * O módulo "Jogo da cobrinha" (bloco "Módulos gratuitos" da página Módulos), a parte pura (testada): o que a tela sem aba
 * nenhuma mostra e o que o cartão do módulo diz. Decisão do dono em 19 dez 2026: a cobrinha deixou de ser a tela
 * vazia de todo mundo e virou um módulo que a pessoa põe se quiser; sem ele (o padrão), fechar todas as abas traz a
 * página Módulos. Desde 29 dez 2026 o módulo se instala (shared/modulos-do-app.ts): o cartão começa em "Instalar", o
 * módulo aparece em Meus módulos (Atualizar, Remover) e a cobrinha vale na máquina em que ele está ligado. O jogo em
 * si continua no app (snake.ts). Sem DOM.
 *
 * Desde 26 dez 2026 a pessoa também pode pôr ali a página de um módulo (um jogo importado pelo link, por exemplo): "Abrir
 * ao fechar todas as abas", na ficha dele. Essa escolha é por máquina, neste computador, e vem antes da cobrinha.
 * Desde 28 dez 2026 a caixa já vem marcada no módulo com página que é ligado pela primeira vez (telaVaziaPadrao).
 */
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import { DESLIGAR_MODULO } from "../lib/cartao-adicional.js";
import { situacao } from "./modulos-ficha.js";
import { lerDaLateral, type ModuloNaLateral } from "./modulos-lateral-core.js";

/** O que ocupa a tela quando todas as abas fecham; "nada" = a janela ainda está abrindo (não se sabe o que vale). */
export type TelaVazia = "modulos" | "cobrinha" | "modulo" | "nada";

export const chaveDaTelaVazia = (host: string): string => `modulos:tela-vazia:${host}`;
/** O módulo escolhido para a tela sem abas, como está guardado (lista de um, no formato da lateral); null = nenhum. */
export const lerTelaVazia = (raw: string | null): ModuloNaLateral | null => lerDaLateral(raw)[0] ?? null;
/** A escolha ainda vale? Módulo que a máquina disse estar desligado sai dela; o que não veio na lista fica (a máquina pode só não ter respondido). */
export const telaVaziaVale = (escolhido: ModuloNaLateral, vistos: readonly { id: string; ligado: boolean }[]): boolean => vistos.find((m) => m.id === escolhido.id)?.ligado !== false;

export const chaveDosVistosNaTelaVazia = (host: string): string => `modulos:tela-vazia-vistos:${host}`;
/** O que se grava: `padrao` separa o que o app marcou sozinho (um módulo mais novo o troca) da escolha da pessoa (fica). */
export const guardarTelaVazia = (m: ModuloNaLateral, padrao: boolean): string => JSON.stringify([{ id: m.id, rotulo: m.rotulo, ...(padrao ? { padrao: true } : {}) }]);
/** Foi o app que marcou? Escolha gravada antes de haver padrão não tem a marca: é da pessoa. */
export function telaVaziaEhPadrao(raw: string | null): boolean {
  if (lerTelaVazia(raw) === null) return false;
  try { return (JSON.parse(raw ?? "[]") as { padrao?: unknown }[])[0]?.padrao === true; } catch { return false; }
}

/**
 * O padrão da caixa: o módulo com página que aparece ligado pela primeira vez entra marcado. Cada módulo passa por aqui
 * uma vez só (`vistos`), então quem desmarca não o vê voltar. Não toma o lugar do que a pessoa escolheu nem da cobrinha.
 * `vistos` null = primeira leitura nesta máquina: o que já estava ligado fica como está, e só os próximos entram.
 * `marcar` null = nada a mudar.
 */
export function telaVaziaPadrao(e: { vistos: readonly string[] | null; daPessoa: boolean; cobrinha: boolean; modulos: readonly { id: string; rotulo: string; ligado: boolean; temPagina: boolean }[] }): { vistos: string[]; marcar: ModuloNaLateral | null } {
  const novos = e.modulos.filter((m) => m.ligado && m.temPagina && !(e.vistos ?? []).includes(m.id));
  const ultimo = e.vistos === null || e.daPessoa || e.cobrinha ? undefined : novos.at(-1);
  return { vistos: [...(e.vistos ?? []), ...novos.map((m) => m.id)], marcar: ultimo === undefined ? null : { id: ultimo.id, rotulo: ultimo.rotulo } };
}

/**
 * `cobrinha`: o módulo está ligado nesta máquina? (null = as configurações ainda não chegaram.) `temModulos`: esta janela tem a página
 * Módulos? (null = a janela ainda está montando as páginas.) App sem a página Módulos não tem onde instalar nem tirar
 * o módulo: lá a cobrinha continua sendo a tela vazia, como sempre foi. `modulo`: há a página de um módulo escolhida?
 */
export function telaVazia(e: { cobrinha: boolean | null; temModulos: boolean | null; modulo: boolean }): TelaVazia {
  if (e.temModulos === true && e.modulo) return "modulo";
  if (e.temModulos === false || e.cobrinha === true) return "cobrinha";
  if (e.cobrinha === null || e.temModulos === null) return "nada";
  return "modulos";
}

export const COBRINHA = {
  rotulo: "Jogo da cobrinha",
  categoria: "Passatempo",
  descricao: "Com todas as abas fechadas, a cobrinha ocupa a tela no lugar de Módulos. Setas ou WASD viram; segurar a tecla acelera.",
  /** O tutorial que mostra como pôr e como tirar o módulo (lib/tutoriais.ts). */
  tutorial: "cobrinha",
} as const;

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDaCobrinha = NaJanela<Parameters<typeof situacao>[0]>;

export interface CobrinhaCartaoVista {
  selo: { texto: string; classe: "" | "pill-on" | "pill-off" };
  /** O que acontece hoje ao fechar todas as abas, ou o que falta para a cobrinha valer. */
  linha: string;
  /**
   * Os botões: "instalar" abre a prévia de Meus módulos com o repositório dele; "ligar" e "abrir" levam à ficha do
   * módulo; "desligar-modulo" desliga o módulo nesta máquina sem sair da lista, como em todo cartão
   * (lib/cartao-adicional.ts › DESLIGAR_MODULO; remover é em Meus módulos); "usar" põe a cobrinha no lugar do módulo
   * que está na tela sem abas.
   */
  acoes: readonly { acao: "instalar" | "ligar" | "abrir" | "usar" | "desligar-modulo"; rotulo: string; principal: boolean }[];
}

/**
 * O cartão. `sabia`: o app já tinha visto o módulo ligado nesta máquina (vale enquanto a lista dela não chega).
 * `noLugar`: o nome do módulo que está na tela sem abas no lugar da cobrinha (null = nenhum).
 */
export function cartaoCobrinha(naMaquina: ModuloDaCobrinha, sabia: boolean, noLugar: string | null = null): CobrinhaCartaoVista {
  // O que a tela sem abas mostra sem a cobrinha, e com ela.
  const sem = noLugar !== null ? `Ao fechar todas as abas: ${noLugar}.` : "Ao fechar todas as abas: esta página (o padrão).";
  const com = noLugar !== null ? `Ao fechar todas as abas: ${noLugar}.` : "Ao fechar todas as abas: a cobrinha.";
  if (naMaquina === "fora") return { selo: { texto: "Grátis", classe: "" }, linha: `${sem} Instale para a cobrinha ocupar a tela: o módulo já sai ligado.`, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }] };
  // Na máquina e sem ficha neste computador: vale o que ela disse. Não há o que abrir nem como ligar daqui.
  if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, linha: `${sem} ${DESLIGADO_SEM_FICHA}`, acoes: [] };
  const usar = { acao: "usar", rotulo: "Usar a cobrinha", principal: true } as const;
  // Ligado e sem ficha: trocar o módulo que está na tela sem abas pela cobrinha é escolha deste computador, e não
  // pede a ficha.
  if (naMaquina === "ligado-sem-ficha") return { selo: { texto: "Ligado", classe: "pill-on" }, linha: noLugar !== null ? `${com} Foi escolhido na ficha dele.` : com, acoes: noLugar !== null ? [usar] : [] };
  if (typeof naMaquina === "string") {
    // Sem a lista da máquina, vale o que o app já sabia dela; o que ele não sabe, diz que não sabe.
    if (sabia) return { selo: { texto: "Ligado", classe: "pill-on" }, linha: com, acoes: [] };
    return { selo: { texto: "Grátis", classe: "" }, linha: naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina.", acoes: [] };
  }
  const abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
  if (!naMaquina.estado.ligado) return { selo: situacao(naMaquina), linha: `${sem} Ligue o módulo para a cobrinha ocupar a tela.`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }, abrir] };
  if (noLugar !== null) return { selo: situacao(naMaquina), linha: `${com} Foi escolhido na ficha dele.`, acoes: [usar, DESLIGAR_MODULO, abrir] };
  return { selo: situacao(naMaquina), linha: `${com} Para tirar, desligue aqui ou remova em Meus módulos.`, acoes: [DESLIGAR_MODULO, abrir] };
}
