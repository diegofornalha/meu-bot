/**
 * O tema personalizado (módulo "Tema pelo chat", add-on `meu-bot-tema`), as decisões do processo principal. Puro: sem
 * Electron nem disco, com teste (scripts/tests/tema-estado.test.mjs). O I/O é o tema.ts (janelas) e o tema-adicional.ts
 * (o direito, o módulo em cada máquina e as mudanças). As cores e o CSS são do src/shared/tema.ts.
 */
import type { ModulosLista } from "../../shared/ipc";
import { moduloLigadoNaListagem } from "../../shared/modulos-listagem";
import { MODULO_TEMA, blocosDeTema, mesclarTema, mesmoTema, normalizarTema, temaInicial, textoDoTema, type Tema, type TemaParcial } from "../../shared/tema";

/** Como estava antes da última mudança: é para onde o "Desfazer" volta. */
export interface TemaAnterior { tema: Tema | null; ligado: boolean }
/**
 * O que o settings.json guarda. `tema`: o tema da pessoa (null = nunca definiu). `ligado`: ela escolheu usá-lo.
 * `suspenso`: o adicional foi lido como ausente; o app usa o tema padrão e guarda este para quando a assinatura voltar.
 */
export interface TemaGuardado { tema: Tema | null; ligado: boolean; anterior: TemaAnterior | null; suspenso: boolean }
export const SEM_TEMA: TemaGuardado = { tema: null, ligado: false, anterior: null, suspenso: false };
/** O que veio do settings.json, conferido parte a parte: tema que não confere vira "sem tema", e sem tema não há o que ligar. */
export function normalizarTemaGuardado(v: unknown): TemaGuardado {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return { ...SEM_TEMA };
  const p = v as Record<string, unknown>;
  const tema = normalizarTema(p["tema"]);
  const a = p["anterior"];
  let anterior: TemaAnterior | null = null;
  if (a !== null && typeof a === "object" && !Array.isArray(a)) {
    const antes = normalizarTema((a as Record<string, unknown>)["tema"]);
    anterior = { tema: antes, ligado: antes !== null && (a as Record<string, unknown>)["ligado"] === true };
  }
  return { tema, ligado: tema !== null && p["ligado"] === true, anterior, suspenso: p["suspenso"] === true };
}

/** O tema que as janelas mostram agora; null = o tema do app (claro, escuro ou o do computador). */
export const temaEmUso = (g: TemaGuardado): Tema | null => (g.ligado && !g.suspenso ? g.tema : null);

/**
 * Mudar campos do tema e passar a usá-lo. Parte do tema em uso; com o tema do app na tela, parte dele (o claro ou o
 * escuro), que é o que a pessoa está vendo quando pede "deixe o destaque rosa". `continua`: a mudança é do mesmo gesto
 * da anterior (arrastar o seletor de cor manda dezenas), e o Desfazer segue voltando para antes do gesto.
 */
export function comMudanca(g: TemaGuardado, parcial: TemaParcial, escuro: boolean, continua = false): TemaGuardado {
  const base = g.ligado && g.tema !== null ? g.tema : temaInicial(escuro);
  const tema = mesclarTema(base, parcial);
  if (g.ligado && mesmoTema(tema, g.tema)) return g;
  return { ...g, tema, ligado: true, anterior: continua && g.anterior !== null ? g.anterior : { tema: g.tema, ligado: g.ligado } };
}
/** Usar o tema guardado (sem nenhum, nasce um igual ao tema do app) ou voltar ao tema do app; o guardado fica. */
export function comUso(g: TemaGuardado, usar: boolean, escuro: boolean): TemaGuardado {
  if (usar === g.ligado && (!usar || g.tema !== null)) return g;
  return { ...g, tema: usar ? (g.tema ?? temaInicial(escuro)) : g.tema, ligado: usar, anterior: { tema: g.tema, ligado: g.ligado } };
}
/** Desfazer a última mudança. Não há refazer: depois dele não sobra o que desfazer. */
export const desfeito = (g: TemaGuardado): TemaGuardado => (g.anterior === null ? g : { ...g, tema: g.anterior.tema, ligado: g.anterior.ligado, anterior: null });

/** Como a nota começa: as regras do módulo (tema/regras.md, no repositório dele) falam dela por estas palavras. */
const MARCA_DA_NOTA = "Tema do app agora:";
const COMO_MUDAR = `Só se a pessoa pedir para mudar a aparência do app, responda com um bloco de código na linguagem tema, com uma linha de JSON e só os campos que mudam; o app o aplica na hora. Exemplo:
\`\`\`tema
{"nome":"Rosa claro","destaque":"#d6336c","fundo":"#fff5f8","texto":"#2b1a21","lateral":"#fde7ef"}
\`\`\`
Cores em #rrggbb, contraste de 0 a 1, fonte padrao, serifa ou mono; {"padrao":true} volta ao tema do próprio app. Não comente esta nota.`;
/** O que a nota lê de cada mensagem que o modelo ainda vê: a nota que foi com ela e, na resposta, o texto. */
export interface MensagemDoHistorico { role?: string; content?: string; note?: string }
/**
 * A nota que vai com a mensagem da pessoa: o tema que ela está vendo e o formato do bloco que o muda. As regras do módulo
 * só chegam ao Claude Code; o Codex e os outros ficam sabendo do bloco por aqui. Só vai quando muda: quem diz qual foi a
 * última é o próprio `historico` que o modelo ainda vê, e assim voltar atrás na conversa, ramificar ou refazer a pergunta
 * noutro modelo não deixam o agente sem ela. Mensagem que começa com "/" é comando do agente e tem de chegar limpa.
 *
 * Igual à última, a nota ainda vai quando o agente respondeu com um tema depois dela: ele passou a contar com o tema
 * dele, e a pessoa pode ter desfeito ou escolhido outro no cartão da conversa. Sem a nota, "um pouco mais claro" partiria
 * de um tema que não está mais na tela.
 */
export function notaDoTema(g: TemaGuardado, escuro: boolean, mensagem: string, historico: readonly MensagemDoHistorico[]): string | undefined {
  if (mensagem.trimStart().startsWith("/")) return undefined;
  const emUso = temaEmUso(g);
  const doApp = (): string => `o do próprio meu-bot, no ${escuro ? "escuro" : "claro"}: ${JSON.stringify({ ...temaInicial(escuro), nome: undefined })}.${g.tema === null ? "" : ` A pessoa tem um tema guardado, fora de uso: ${textoDoTema(g.tema)}.`}`;
  const nota = `[Nota do app meu-bot, não é fala do usuário: ${MARCA_DA_NOTA} ${emUso === null ? doApp() : `${textoDoTema(emUso)}.`} ${COMO_MUDAR}]`;
  let ultima = historico.length - 1;
  while (ultima >= 0 && historico[ultima]?.note?.includes(MARCA_DA_NOTA) !== true) ultima--;
  if (ultima < 0 || historico[ultima]?.note?.includes(nota) !== true) return nota;
  const agenteMudou = historico.slice(ultima + 1).some((m) => m.role === "assistant" && blocosDeTema(m.content ?? "").length > 0);
  return agenteMudou ? nota : undefined;
}

/** O adicional numa fonte (a conta, ou a licença de uma máquina): tem, não tem (lido com certeza) ou não deu para saber. */
export type Leitura = "ok" | "sem" | "incerto";
export const leituraDoAcesso = (a: "ok" | "ausente" | "expirada" | "unknown"): Leitura => (a === "ok" ? "ok" : a === "unknown" ? "incerto" : "sem");

/** O adicional numa janela: de onde vem (null = não tem) e, quando falta, se a falta é certa (todas as fontes lidas). */
export interface DireitoDaJanela { origem: "super" | "conta" | "maquina" | null; certo: boolean }
/**
 * `maquina`: a licença da máquina da janela; null em Este Mac, onde a licença é a da própria conta. Sem conta entrada a
 * leitura da conta é "incerto": pode ser o Chaveiro negando a sessão, e isso nunca tira o tema de ninguém.
 */
export function direitoDaJanela(i: { superAdmin: boolean; conta: Leitura; maquina: Leitura | null }): DireitoDaJanela {
  if (i.superAdmin) return { origem: "super", certo: true };
  if (i.conta === "ok") return { origem: "conta", certo: true };
  if (i.maquina === "ok") return { origem: "maquina", certo: true };
  return { origem: null, certo: i.conta === "sem" && (i.maquina === null || i.maquina === "sem") };
}
/**
 * O adicional vale para o app? O tema é um só para todas as janelas, e basta uma fonte: "sim" com o direito em alguma
 * janela aberta; "nao" só quando todas as janelas de máquina abertas foram lidas com certeza e nenhuma tem; no resto
 * (falha de leitura, nenhuma janela de máquina aberta), "incerto", e o tema fica como está.
 */
export type DireitoDoApp = "sim" | "nao" | "incerto";
export function direitoDoApp(janelas: readonly DireitoDaJanela[]): DireitoDoApp {
  if (janelas.some((j) => j.origem !== null)) return "sim";
  return janelas.length > 0 && janelas.every((j) => j.certo) ? "nao" : "incerto";
}
/**
 * Sem o adicional (certo), o tema escolhido fica suspenso; com ele, volta; na dúvida, fica como estava. Só há o que
 * suspender com o tema escolhido: quem nunca usou um tema não ganha marca nenhuma.
 */
export function comDireito(g: TemaGuardado, d: DireitoDoApp): TemaGuardado {
  const suspenso = g.ligado && (d === "nao" || (d === "incerto" && g.suspenso));
  return suspenso === g.suspenso ? g : { ...g, suspenso };
}

/**
 * O módulo Tema pelo chat está ligado na máquina, pelo que a listagem dos módulos dela devolveu (o módulo vem do
 * repositório dele, importado em "Meus módulos"; o que este computador não conseguiu mostrar conta pelo que a máquina
 * disse dele). null = a máquina não respondeu: fica o que se sabia.
 */
export function moduloLigadoNasListas(listas: readonly Pick<ModulosLista, "erroMaquina" | "modulos" | "naoMostrados">[]): boolean | null {
  return moduloLigadoNaListagem(listas, MODULO_TEMA);
}

/** O fundo de cada janela do app antes de o CSS chegar: a moldura (janela de máquina), o cartão (entrada rápida) ou a tela. */
export type FundoDaJanela = "moldura" | "fundo" | "cartao";
const FUNDO_DA_PAGINA: Readonly<Record<string, FundoDaJanela>> = { "index.html": "moldura", "quick-entry.html": "cartao" };
/**
 * A página que a janela carrega é do app (um HTML de dist/renderer, aberto do disco)? Devolve o fundo dela; null = não é
 * (página em branco, `data:`, qualquer endereço de fora), e aí o tema não é injetado.
 */
export function fundoDaPagina(url: string): FundoDaJanela | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "file:") return null;
  const m = /\/renderer\/([a-z-]+\.html)$/.exec(u.pathname);
  return m === null ? null : (FUNDO_DA_PAGINA[m[1] ?? ""] ?? "fundo");
}
