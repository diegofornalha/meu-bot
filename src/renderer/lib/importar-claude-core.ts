/** Importar do Claude Code: os textos e a busca da janela. Puro, com teste (scripts/tests/importar-claude-core.test.mjs). */
import type { OrigemClaudeCode, PreviaClaudeCode, SessaoClaudeCode } from "../../shared/ipc";
import { normalize } from "./sidebar.js";

export const plural = (n: number, um: string, varios: string): string => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
export const quando = (iso: string): string => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); };

export function filtrarSessoes(lista: readonly SessaoClaudeCode[], busca: string): SessaoClaudeCode[] {
  const palavras = normalize(busca).split(/\s+/).filter((p) => p !== "");
  return lista.filter((s) => { const t = normalize(`${s.titulo} ${s.projeto} ${s.branch ?? ""}`); return palavras.every((p) => t.includes(p)); });
}

export interface LinhaPrevia { nome: string; valor: string; alerta: boolean }
export function linhasDaPrevia(p: PreviaClaudeCode, maquina: string): LinhaPrevia[] {
  const l: LinhaPrevia[] = [];
  const add = (nome: string, valor: string, alerta = false): void => { l.push({ nome, valor, alerta }); };
  add("Mensagens", p.fora === 0 ? `${plural(p.mensagens, "mensagem", "mensagens")}, a conversa toda`
    : `${plural(p.mensagens, "mensagem vai", "mensagens vão")}: a primeira e as mais recentes. ${plural(p.fora, "fica", "ficam")} de fora por tamanho${p.resumo ? ", com o resumo que o Claude Code fez delas" : ""}`);
  add("Projeto", p.branch === null ? p.projeto : `${p.projeto} · ${p.branch}`);
  add("GitHub", p.repo ?? "sem repositório: o seu bot recebe só a conversa");
  if (p.repo !== null && p.pendente === true) add("Atenção", "há mudanças neste computador que não estão no GitHub; o seu bot não vai vê-las", true);
  add("Vai para", maquina);
  return l;
}
export const textoDaOrigem = (o: OrigemClaudeCode): string =>
  `Trazida do Claude Code: ${[o.projeto, o.branch, quando(o.ate)].filter((x) => x !== undefined && x !== "").join(" · ")}${o.fora > 0 ? ` (${plural(o.fora, "mensagem antiga ficou", "mensagens antigas ficaram")} de fora)` : ""}`;
