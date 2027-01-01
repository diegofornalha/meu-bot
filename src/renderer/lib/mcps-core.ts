/**
 * A lista dos MCPs do agente, que abre no contador da linha de uso (conversa/mcps.ts desenha): o que cada linha diz, a
 * ordem, os avisos da consulta e a sugestão do módulo Conexões no rodapé. O molde é a lista de MCPs do Conductor. Puro
 * (sem DOM), testado em scripts/tests/mcps-lista.test.mjs.
 */
import type { FerramentaDoMcp, McpDoTurno } from "../../shared/mcps.js";
import { ehSemFicha, type NaJanela } from "../../shared/modulos-listagem.js";

/** Como um MCP está. A ordem é a da lista e a da dica do contador: primeiro o que pede atenção, por último o que a pessoa desligou. */
export const SITUACOES = ["falhou", "login", "nao-ligou", "ligado", "desligado"] as const;
export type SituacaoDoMcp = (typeof SITUACOES)[number];
/** O estado da CLI. Qualquer outro (`pending`…) conta como não ligado. */
export const situacaoDoMcp = (estado: string): SituacaoDoMcp =>
  estado === "connected" ? "ligado" : estado === "failed" ? "falhou" : estado === "needs-auth" ? "login" : estado === "disabled" ? "desligado" : "nao-ligou";

/** O nome do MCP como a pessoa o conhece: sem o prefixo que a CLI põe nos que vêm de plugin e nos conectores da conta. */
export const nomeDoMcp = (nome: string): string => nome.replace(/^plugin:[^:]+:/, "").replace(/^claude\.ai /, "");

/** O que dá para fazer com um MCP a partir da linha dele. */
export type AcaoDoMcp = { tipo: "modulo"; id: string; rotulo: string } | { tipo: "terminal"; rotulo: string };
export interface LinhaDoMcp {
  /** O nome como a CLI o conhece: a linha continua aberta quando a lista é atualizada. */
  chave: string;
  nome: string;
  situacao: SituacaoDoMcp;
  /** À direita: "3 ferramentas", "Falhou", "Pede login"… */
  estado: string;
  /** Embaixo do nome, de onde ele é; "" = a consulta ainda não disse. */
  origem: string;
  /** Ao abrir a linha: as ferramentas de um ligado (e quantas ficaram de fora do teto), ou a frase que explica os outros. */
  ferramentas: readonly FerramentaDoMcp[];
  mais: number;
  explica: string;
  acao: AcaoDoMcp | null;
}

export interface OpcoesDaLista {
  /** O nome de um módulo pelo id, como a página Módulos o mostra. */
  rotuloDoModulo: (id: string) => string;
  /** Esta janela abre a página Módulos, e o terminal da máquina. */
  temModulos: boolean;
  temTerminal: boolean;
  /** A consulta está em andamento, ou o prazo acabou com algum ainda ligando: aí "não ligou" é cedo demais para dizer. */
  aindaLigando: boolean;
}

const ORIGENS: Readonly<Record<string, string>> = { app: "deste app", plugin: "de um plugin do Claude Code", conta: "conector da conta do Claude", pasta: "da pasta de trabalho", maquina: "configurado na máquina" };
const moduloDaOrigem = (origem: string | undefined): string | null => (origem?.startsWith("modulo:") === true ? origem.slice("modulo:".length) : null);
const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;

function linha(m: McpDoTurno, o: OpcoesDaLista): LinhaDoMcp {
  const situacao = situacaoDoMcp(m.estado), modulo = moduloDaOrigem(m.origem);
  const ferramentas = m.ferramentas ?? [], total = Math.max(m.total ?? 0, ferramentas.length);
  const ligando = m.estado === "pending" && o.aindaLigando;
  const estado = situacao === "ligado" ? (m.ferramentas === undefined ? "Ligado" : total === 0 ? "Sem ferramentas" : plural(total, "ferramenta", "ferramentas"))
    : situacao === "falhou" ? "Falhou" : situacao === "login" ? "Pede login" : situacao === "desligado" ? "Desligado" : ligando ? "Ligando…" : "Não ligou";
  const motivo = m.erro !== undefined ? `Motivo: ${m.erro}` : null;
  const explica = situacao === "ligado" || ligando ? "" : motivo
    ?? (situacao === "login" ? "Falta entrar com a sua conta neste serviço." : situacao === "desligado" ? "Está desligado na configuração do Claude Code desta máquina." : situacao === "falhou" ? "A máquina não disse o motivo." : "Ele não ligou a tempo da resposta.");
  // De um módulo, quem cuida dele é a página do módulo (em qualquer estado); dos outros, o `/mcp` do Claude Code, só quando
  // há o que resolver. O que é deste app liga e desliga na página dele, e o da pasta depende de estar nela.
  const acao: AcaoDoMcp | null = modulo !== null ? (o.temModulos ? { tipo: "modulo", id: modulo, rotulo: "Abrir o módulo" } : null)
    : o.temTerminal && !ligando && situacao !== "ligado" && ["maquina", "plugin", "conta"].includes(m.origem ?? "") ? { tipo: "terminal", rotulo: situacao === "login" ? "Entrar pelo terminal" : "Ver no terminal" } : null;
  return {
    chave: m.nome, nome: nomeDoMcp(m.nome), situacao, estado,
    origem: modulo !== null ? `módulo ${o.rotuloDoModulo(modulo)}` : ORIGENS[m.origem ?? ""] ?? "",
    ferramentas: situacao === "ligado" ? ferramentas : [], mais: situacao === "ligado" && ferramentas.length > 0 ? total - ferramentas.length : 0, explica, acao,
  };
}
/** As linhas da lista, na ordem de `SITUACOES`; dentro de cada uma, a da CLI. */
export function linhasDosMcps(mcps: readonly McpDoTurno[], o: OpcoesDaLista): LinhaDoMcp[] {
  const todas = mcps.map((m) => linha(m, o));
  return SITUACOES.flatMap((s) => todas.filter((l) => l.situacao === s));
}
/** A linha abre? Só com alguma coisa para mostrar embaixo dela. */
export const abreParaVer = (l: LinhaDoMcp): boolean => l.ferramentas.length > 0 || l.explica !== "" || l.acao !== null;

/** O nome de um módulo que a página Módulos ainda não leu: o id em palavras ("claude-code" → "Claude Code"). */
export const rotuloDoId = (id: string): string => id.split("-").filter((p) => p !== "").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");

/** O recado embaixo da lista quando a consulta não deu conta; null = deu tudo certo. `temLista`: a de antes continua à vista. */
export function avisoDaConsulta(r: { parcial: boolean } | { erro: string }, temLista: boolean): string | null {
  if (!("erro" in r)) return r.parcial ? "Algum MCP ainda estava ligando quando a máquina respondeu. Atualize daqui a pouco." : null;
  const porque = r.erro === "sem_folga" ? "A máquina está sem folga de memória agora." : r.erro === "sem_suporte" ? "O Claude Code desta máquina é antigo e não responde a esta pergunta." : "A máquina não respondeu agora.";
  return `${porque} ${temLista ? "Esta é a última lista que ela informou." : r.erro === "sem_suporte" ? "Atualize-o para ver a lista." : "Tente de novo daqui a pouco."}`;
}

/** O módulo Conexões nesta máquina: a ficha dele, ou por que não dá para dizer (shared/modulos-listagem.ts › moduloNaJanela). */
export type ConexoesNaMaquina = NaJanela<{ estado: { ligado: boolean } }>;
export interface SugestaoDoConexoes { titulo: string; texto: string; botao: { acao: "instalar" | "ligar" | "abrir"; rotulo: string } | null }
/**
 * A sugestão no rodapé: o Conexões tem uma lista de MCPs para a pessoa escolher. O botão é o passo que falta nesta
 * máquina (instalar, ligar ou abrir a lista). Sem o Pro, o texto diz antes que o agente ainda não usaria. null = a
 * máquina não respondeu, e não dá para dizer que falta instalar.
 */
export function sugestaoDoConexoes(naMaquina: ConexoesNaMaquina, pro: boolean): SugestaoDoConexoes | null {
  if (naMaquina === "sem-resposta") return null;
  const titulo = "Quer mais MCPs?";
  const oferta = "O módulo Conexões traz uma lista para você escolher, como Notion, Linear e Sentry, e entrar com a sua conta pelo navegador.";
  if (naMaquina === "lendo") return { titulo, texto: `${oferta} Vendo se ele já está nesta máquina…`, botao: null };
  if (naMaquina === "fora") return { titulo, texto: `${oferta}${pro ? "" : " Instalar é grátis; o agente usa com o Pro."}`, botao: { acao: "instalar", rotulo: "Instalar o Conexões" } };
  // Na máquina e sem ficha neste computador: não há lista para abrir nem como ligar daqui; a página Módulos diz por quê.
  if (ehSemFicha(naMaquina)) return { titulo, texto: `O módulo Conexões está nesta máquina${naMaquina === "desligado-sem-ficha" ? ", desligado" : ""}, mas este computador não conseguiu mostrá-lo. O motivo está na página Módulos, em Meus módulos.`, botao: null };
  const doPro = pro ? "" : " O agente usa com o Pro.";
  return naMaquina.estado.ligado
    ? { titulo, texto: `Escolha na lista do módulo Conexões, como Notion, Linear e Sentry, e entre com a sua conta pelo navegador.${doPro}`, botao: { acao: "abrir", rotulo: "Abrir o Conexões" } }
    : { titulo, texto: `O módulo Conexões está nesta máquina, desligado. Ligue para escolher numa lista, como Notion, Linear e Sentry.${doPro}`, botao: { acao: "ligar", rotulo: "Ligar o Conexões" } };
}
