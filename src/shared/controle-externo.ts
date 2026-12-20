/**
 * Controle externo (MCP) como adicional (add-on `meu-bot-controle-externo`): o que o main e a janela precisam combinar.
 * O que se vende é a pessoa ligar o cliente MCP dela (Claude Code, Cursor) ao app e escolher o que ele vê e faz, por
 * grupo de ferramentas. O "Permitir suporte", o Inspector e a página própria dos derivados usam o mesmo servidor com
 * uma chave só da sessão e continuam de todos. A regra de quem tem está em
 * src/main/controle-remoto/controle-externo-adicional-core.ts; as ferramentas de cada grupo, em controle-remoto-core.ts.
 */
/** O add-on que libera o controle externo da pessoa (licença da conta; o Pro também libera). */
export const ADDON_CONTROLE_EXTERNO = "meu-bot-controle-externo";
/** A página dele no Marketplace (console da conta), quando o catálogo não traz o slug. */
export const SLUG_CONTROLE_EXTERNO = "controle-externo";

/** Os grupos de ferramentas que a pessoa liga e desliga. O básico (app, uso, nota) fica sempre. */
export type GrupoMcp = "conversas" | "interface" | "navegador" | "terminais" | "estado";
export interface InfoGrupoMcp { id: GrupoMcp; rotulo: string; libera: string }
export const GRUPOS_MCP: readonly InfoGrupoMcp[] = [
  { id: "conversas", rotulo: "Conversas", libera: "Listar e ler as conversas com o agente, exportar e mandar mensagem a ele." },
  { id: "interface", rotulo: "Interface do app", libera: "Abrir janelas e páginas, ler a tela, clicar, digitar, tirar print, trocar o tema e usar os menus e a paleta de comandos." },
  { id: "navegador", rotulo: "Navegador", libera: "Abrir, ler e usar as abas do Navegador do app, inclusive tirar print delas." },
  { id: "terminais", rotulo: "Terminais e tela dividida", libera: "Abrir, ler e digitar nos terminais, e dividir ou juntar as colunas da tela." },
  { id: "estado", rotulo: "Estado e diagnóstico", libera: "O retrato da máquina, o diagnóstico, o Este computador, os erros, o log e o modo de depuração." },
];
export const isGrupoMcp = (v: unknown): v is GrupoMcp => typeof v === "string" && GRUPOS_MCP.some((g) => g.id === v);
/**
 * Os grupos gravados, limpos: null = todos ligados (o padrão, e o que vale para quem nunca escolheu); lista = só
 * esses, na ordem do catálogo e sem repetir. Lista com todos volta a null, para um grupo novo nascer ligado.
 */
export function normalizarGruposMcp(v: unknown): GrupoMcp[] | null {
  if (!Array.isArray(v)) return null;
  const lista = GRUPOS_MCP.map((g) => g.id).filter((id) => v.includes(id));
  return lista.length === GRUPOS_MCP.length ? null : lista;
}
/** O grupo está ligado? (null = todos.) */
export const grupoLigado = (grupos: readonly string[] | null, g: GrupoMcp): boolean => grupos === null || grupos.includes(g);
/** O aviso da seção: o cliente guarda a lista e só a lê de novo ao reconectar. */
export const AVISO_RECONECTAR = "Depois de mudar, reconecte o Claude Code ou o Cursor para ele ver a lista nova.";
