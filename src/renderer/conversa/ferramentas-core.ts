/**
 * Ferramentas do agente no chat, agrupadas num cartão "Usou N ferramentas" (desenho do dono, 19 dez 2026): a parte
 * pura (testada em scripts/tests/ferramentas-agrupadas.test.mjs). Cada evento `use` do backend (tool-events.js:
 * nome + resumo de uma linha, cortado em 240 caracteres) vira um rótulo em pt-BR: ícone, verbo, alvo e o detalhe que
 * a linha mostra aberta. As do MCP chegam com a entrada em JSON, às vezes cortado: a leitura tolera o corte. O
 * backend não muda; quem desenha é atividade.ts. Sem DOM.
 */

/** Ícones de lib/icones.ts usados nas linhas (o renderer confere com `ehIcone`). */
export type IconeDaFerramenta = "terminal" | "book-open" | "pencil" | "search" | "link" | "globe" | "mail" | "plug" | "blocks" | "sparkles" | "wrench" | "message-circle-question";

/** Para o resumo do cabeçalho: o que contar junto. "interna" (buscar ferramentas) não entra no resumo. */
export type CategoriaDaFerramenta = "leu" | "editou" | "buscou" | "comando" | "lote" | "ssh" | "web" | "pesquisa" | "navegador" | "gmail" | "crm" | "tarefa" | "pergunta" | "interna" | "outra";

export interface RotuloDaFerramenta {
  icone: IconeDaFerramenta;
  verbo: string;
  /** O que aparece em letra de código ao lado do verbo, numa linha (pode estar vazio). */
  alvo: string;
  categoria: CategoriaDaFerramenta;
  detalhe: { tecnico: string; sessao: string | null; linhas: string[] };
}

/** A chave do Streak que passa pelo `chave-set` nunca aparece na tela. */
export const esconderChave = (s: string): string => s.replace(/(chave-set\s+)(\S+)/g, "$1••••");

/** Os textos de um JSON cortado: cada string literal inteira, e a última, cortada, com "…". */
function textosDoJson(trecho: string): string[] {
  const out: string[] = [];
  const re = /"((?:[^"\\]|\\.)*)("|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(trecho)) !== null) {
    let v: string;
    try { v = JSON.parse(`"${m[1] ?? ""}"`) as string; } catch { v = (m[1] ?? "").replace(/\\"/g, "\""); }
    out.push(m[2] === "" ? `${v}…` : v);
    if (m[2] === "") break;
  }
  return out;
}
/** A entrada de uma ferramenta MCP: o JSON inteiro quando dá; senão, o que se consegue ler do JSON cortado. */
function entrada(summary: string): Record<string, unknown> {
  try { const v = JSON.parse(summary) as unknown; if (v !== null && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>; } catch { /* cortado: abaixo */ }
  const o: Record<string, unknown> = {};
  // Campos de texto e de número soltos ("chave":"valor" ou "chave":123).
  for (const m of summary.matchAll(/"([a-zA-Z_]+)"\s*:\s*(?:"((?:[^"\\]|\\.)*)("|$)|(-?\d+))/g)) {
    const k = m[1] ?? "";
    if (k in o) continue;
    if (m[4] !== undefined) { o[k] = Number(m[4]); continue; }
    const t = textosDoJson(`"${m[2] ?? ""}${m[3] ?? ""}`)[0] ?? "";
    o[k] = t;
  }
  // Listas de texto ("commands":[ "a", "b", "c… ).
  for (const m of summary.matchAll(/"([a-zA-Z_]+)"\s*:\s*\[([^\]]*)(\]|$)/g)) o[m[1] ?? ""] = textosDoJson(m[2] ?? "");
  return o;
}
const texto = (o: Record<string, unknown>, ...ks: string[]): string => { for (const k of ks) { const v = o[k]; if (typeof v === "string" && v !== "") return v; if (typeof v === "number") return String(v); } return ""; };
const lista = (o: Record<string, unknown>, k: string): string[] => { const v = o[k]; return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; };
/** "mcp__computador__ssh_exec_batch" → servidor "computador", ação "ssh_exec_batch". */
const partesMcp = (name: string): { servidor: string; acao: string } | null => { const m = /^mcp__([^_]+(?:_[^_]+)*?)__(.+)$/.exec(name); return m === null ? null : { servidor: m[1] ?? "", acao: m[2] ?? "" }; };
/** Tira o emoji que o backend põe na frente dos resumos do Navegador, do Gmail e do CRM. */
const semEmoji = (s: string): string => s.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "");

function rotuloSsh(acao: string, o: Record<string, unknown>, tecnico: string): RotuloDaFerramenta {
  const sessao = texto(o, "session_id", "sessionId", "session") || null;
  if (acao === "ssh_connect") {
    const host = texto(o, "host", "address", "hostname");
    const usuario = texto(o, "username", "user");
    const porta = texto(o, "port");
    const alvo = `${usuario !== "" ? `${usuario}@` : ""}${host}${porta !== "" && porta !== "22" ? `:${porta}` : ""}`;
    return { icone: "link", verbo: "Conectou por SSH", alvo, categoria: "ssh", detalhe: { tecnico, sessao, linhas: [] } };
  }
  if (acao === "ssh_exec" || acao === "ssh_exec_batch" || acao === "ssh_run") {
    const cmds = acao === "ssh_exec_batch" ? lista(o, "commands") : [texto(o, "command", "cmd")].filter((x) => x !== "");
    return { icone: "terminal", verbo: "Rodou comandos", alvo: cmds[0] ?? "", categoria: "lote", detalhe: { tecnico, sessao, linhas: cmds.map((c) => `$ ${c}`) } };
  }
  return { icone: "plug", verbo: "Usou o SSH", alvo: acao.replace(/^ssh_/, "").replace(/_/g, " "), categoria: "outra", detalhe: { tecnico, sessao, linhas: [] } };
}

export function rotuloDaFerramenta(name: string, summaryCru: string): RotuloDaFerramenta {
  const summary = esconderChave(summaryCru);
  const det = (linhas: string[] = []): RotuloDaFerramenta["detalhe"] => ({ tecnico: name, sessao: null, linhas });
  switch (name) {
    case "Bash":
      if (summary.startsWith("📇 CRM")) return { icone: "blocks", verbo: "Usou o CRM", alvo: semEmoji(summary).replace(/^CRM:?\s*/, ""), categoria: "crm", detalhe: det() };
      return { icone: "terminal", verbo: "Rodou um comando", alvo: summary, categoria: "comando", detalhe: det(summary === "" ? [] : [`$ ${summary}`]) };
    case "Read": return { icone: "book-open", verbo: "Leu um arquivo", alvo: summary, categoria: "leu", detalhe: det() };
    case "Write": return { icone: "pencil", verbo: "Escreveu um arquivo", alvo: summary, categoria: "editou", detalhe: det() };
    case "Edit": case "MultiEdit": case "NotebookEdit": return { icone: "pencil", verbo: "Editou um arquivo", alvo: summary, categoria: "editou", detalhe: det() };
    case "Glob": case "Grep": return { icone: "search", verbo: "Buscou nos arquivos", alvo: summary, categoria: "buscou", detalhe: det() };
    case "WebFetch": return { icone: "globe", verbo: "Abriu uma página", alvo: summary, categoria: "web", detalhe: det() };
    case "WebSearch": return { icone: "search", verbo: "Pesquisou na web", alvo: summary, categoria: "pesquisa", detalhe: det() };
    case "Task": case "Agent": return { icone: "sparkles", verbo: "Delegou uma tarefa", alvo: summary, categoria: "tarefa", detalhe: det() };
    case "TodoWrite": return { icone: "wrench", verbo: "Atualizou a lista de tarefas", alvo: summary, categoria: "interna", detalhe: det() };
    // Pergunta com opções para clicar (módulo Sugestões): o resumo é o que foi perguntado; o resultado, o que a pessoa respondeu.
    case "AskUserQuestion": return { icone: "message-circle-question", verbo: "Perguntou", alvo: summary, categoria: "pergunta", detalhe: det() };
    case "ToolSearch": {
      const q = texto(entrada(summary), "query") || summary;
      const nomes = q.replace(/^select:/, "").split(",").map((x) => x.trim().replace(/^mcp__.+?__/, "")).filter((x) => x !== "").join(", ");
      return { icone: "search", verbo: "Buscou ferramentas", alvo: nomes, categoria: "interna", detalhe: det() };
    }
    default: break;
  }
  const mcp = partesMcp(name);
  if (mcp !== null) {
    if (mcp.servidor === "navegador") return { icone: "globe", verbo: "Usou o Navegador", alvo: semEmoji(summary), categoria: "navegador", detalhe: det() };
    if (mcp.servidor === "gmail") return { icone: "mail", verbo: "Usou o Gmail", alvo: semEmoji(summary), categoria: "gmail", detalhe: det() };
    if (mcp.acao.startsWith("ssh_")) return rotuloSsh(mcp.acao, entrada(summary), name);
    return { icone: "plug", verbo: `Usou ${mcp.servidor}`, alvo: `${mcp.acao.replace(/_/g, " ")}${summary !== "" && summary !== "{}" ? ` ${summary}` : ""}`, categoria: "outra", detalhe: det() };
  }
  return { icone: "wrench", verbo: `Usou ${name}`, alvo: summary, categoria: "outra", detalhe: det() };
}

const n = (q: number, um: string, varios: string): string => (q === 1 ? um : varios.replace("N", String(q)));
const FRASE: Record<Exclude<CategoriaDaFerramenta, "interna">, (q: number) => string> = {
  leu: (q) => n(q, "leu 1 arquivo", "leu N arquivos"),
  editou: (q) => n(q, "editou 1 arquivo", "editou N arquivos"),
  buscou: (q) => n(q, "buscou nos arquivos", "buscou N vezes nos arquivos"),
  comando: (q) => n(q, "rodou 1 comando", "rodou N comandos"),
  lote: (q) => n(q, "rodou 1 lote de comandos", "rodou N lotes de comandos"),
  ssh: (q) => n(q, "conectou por SSH", "conectou N vezes por SSH"),
  web: (q) => n(q, "abriu 1 página", "abriu N páginas"),
  pesquisa: (q) => n(q, "pesquisou na web", "pesquisou N vezes na web"),
  navegador: () => "usou o Navegador",
  gmail: () => "usou o Gmail",
  crm: () => "usou o CRM",
  tarefa: (q) => n(q, "delegou 1 tarefa", "delegou N tarefas"),
  pergunta: (q) => n(q, "fez 1 pergunta", "fez N perguntas"),
  outra: (q) => n(q, "usou 1 outra", "usou N outras"),
};
/** "leu 1 arquivo · conectou por SSH · rodou 5 lotes de comandos": por categoria, na ordem em que apareceram, até 3. */
export function resumoDoGrupo(categorias: readonly CategoriaDaFerramenta[]): string {
  const conta = new Map<Exclude<CategoriaDaFerramenta, "interna">, number>();
  for (const c of categorias) if (c !== "interna") conta.set(c, (conta.get(c) ?? 0) + 1);
  const partes = [...conta].map(([c, q]) => FRASE[c](q));
  return partes.length > 3 ? `${partes.slice(0, 3).join(" · ")} · …` : partes.join(" · ");
}
/**
 * A linha ao vivo do cartão recolhido (pedido do dono: "animado em tempo real, numa única linha mudando o que está
 * sendo feito"): o verbo da ferramenta que está rodando, no gerúndio. "Rodou comandos" → "Rodando comandos",
 * "Leu um arquivo" → "Lendo um arquivo", "Abriu uma página" → "Abrindo uma página".
 */
export function verboAoVivo(verbo: string): string {
  const [primeira = "", ...resto] = verbo.split(" ");
  const g = primeira.replace(/ou$/, "ando").replace(/eu$/, "endo").replace(/iu$/, "indo");
  return [g, ...resto].join(" ");
}
export const tituloDoGrupo =(q: number, emAndamento: boolean): string => (emAndamento ? "Usando ferramentas…" : n(q, "Usou 1 ferramenta", "Usou N ferramentas"));
