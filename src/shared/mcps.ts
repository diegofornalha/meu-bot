/**
 * Os MCPs do agente, em duas leituras:
 * - de um turno: a CLI do Claude lista os servidores antes de responder, com o estado de cada um, e o backend repassa
 *   (`x_meu_bot.mcps`, a partir do 1.18.55). A linha de uso conta (`buildSegments`, lib/status-line.ts);
 * - na hora: a pessoa abre a lista no contador da linha, e o backend pergunta à CLI, sem mensagem ao modelo (rota
 *   `/v1/meu-bot/mcps`, a partir do 1.18.58). Vêm também as ferramentas, o motivo de uma falha e de onde cada um é.
 * O main lê as duas com as funções daqui e a janela mostra (conversa/mcps.ts). Puro: testável com node --test.
 */

/** Uma ferramenta de um MCP ligado. */
export interface FerramentaDoMcp { nome: string; descricao?: string }
/**
 * Um MCP, com o estado como a CLI diz (`connected`, `failed`, `needs-auth`…): quem mostra decide o que é aviso. O resto só
 * a leitura na hora traz: `origem` (`modulo:<id>`, `app`, `plugin`, `conta`, `pasta` ou `maquina`), quantas ferramentas
 * um ligado tem (`total`; a lista tem teto) e por que os outros não ligaram.
 */
export interface McpDoTurno { nome: string; estado: string; origem?: string; total?: number; ferramentas?: FerramentaDoMcp[]; erro?: string }
/** A resposta da consulta na hora. `parcial`: o prazo acabou com algum MCP ainda ligando. `erro`: não deu para perguntar (o código do backend, ou `sem_resposta`). */
export type McpsAgora = { mcps: McpDoTurno[]; parcial: boolean } | { erro: string };

const texto = (v: unknown): v is string => typeof v === "string" && v !== "";
const lerFerramentas = (v: unknown): FerramentaDoMcp[] | undefined => (!Array.isArray(v) ? undefined : v.flatMap((f: unknown) => {
  const { nome, descricao } = (f ?? {}) as { nome?: unknown; descricao?: unknown };
  return texto(nome) ? [{ nome, ...(texto(descricao) ? { descricao } : {}) }] : [];
}));

/** Lê a lista, das duas leituras. undefined = não veio, ou veio fora do combinado; [] = o agente não tem nenhum MCP. */
export function lerMcps(v: unknown): McpDoTurno[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.flatMap((m: unknown) => {
    const { nome, estado, origem, total, ferramentas, erro } = (m ?? {}) as Record<string, unknown>;
    if (!texto(nome) || typeof estado !== "string") return [];
    const f = lerFerramentas(ferramentas);
    return [{ nome, estado, ...(texto(origem) ? { origem } : {}), ...(typeof total === "number" && Number.isInteger(total) && total >= 0 ? { total } : {}), ...(f !== undefined ? { ferramentas: f } : {}), ...(texto(erro) ? { erro } : {}) }];
  });
}

/** Lê a resposta da rota. null (backend antigo, sem túnel, prazo) e o que veio fora do combinado são `sem_resposta`. */
export function lerMcpsAgora(v: unknown): McpsAgora {
  const { mcps, parcial, erro } = (v ?? {}) as { mcps?: unknown; parcial?: unknown; erro?: unknown };
  const lista = lerMcps(mcps);
  return lista !== undefined ? { mcps: lista, parcial: parcial === true } : { erro: texto(erro) ? erro : "sem_resposta" };
}

/**
 * A lista de um turno traz só o nome e o estado. O que a consulta já contou de cada MCP continua enquanto o estado dele
 * for o mesmo; se mudou, fica só de onde ele é (as ferramentas de quem caiu e o motivo de quem voltou não valem mais).
 */
export function juntarMcps(antes: readonly McpDoTurno[] | null, novos: readonly McpDoTurno[]): McpDoTurno[] {
  return novos.map((m) => {
    const velho = antes?.find((a) => a.nome === m.nome);
    if (velho === undefined) return m;
    return velho.estado === m.estado ? { ...velho, ...m } : { ...m, ...(m.origem === undefined && velho.origem !== undefined ? { origem: velho.origem } : {}) };
  });
}

/**
 * O módulo Conexões (repositório próprio): os serviços recomendados (Notion, Linear, Sentry…) para a pessoa escolher numa
 * lista e o agente usar por MCP. A lista dos MCPs o sugere no rodapé. Instalar é livre; o agente só usa com o Pro
 * (`MODULOS_DO_PRO`, backend-colima/licenca.js). Não é o Controle externo (MCP), que é o caminho contrário.
 */
export const MODULO_CONEXOES = "conexoes";
export const REPO_CONEXOES = "https://github.com/meu-bot-modulos/meu-bot-conexoes";
