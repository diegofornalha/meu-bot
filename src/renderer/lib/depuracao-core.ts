/** Faixa de depuração: o que é texto e regra fica aqui, sem DOM, com teste. */
export interface EstadoBatimento { ok: boolean; segundos: number }
/** O main manda um tique por segundo; mais de `limiarMs` sem tique = fio principal preso (Chaveiro, ssh síncrono). */
export function estadoBatimento(ultimoEm: number | null, agora: number, limiarMs = 3000): EstadoBatimento {
  if (ultimoEm === null) return { ok: false, segundos: 0 };
  const d = Math.max(0, agora - ultimoEm);
  return { ok: d < limiarMs, segundos: Math.floor(d / 1000) };
}
/** "v0.4.0 · navegador-recarrega-aba-ao-fechar · 18fb6f9"; sem build.json, só a versão; em dev, "dev". */
export function rotuloBuild(version: string, c: { commit: string; branch: string } | null): string {
  const v = version !== "" ? `v${version}` : "v?";
  if (c === null) return v;
  if (c.branch === "dev" && c.commit === "dev") return `${v} · dev`;
  return [v, c.branch, c.commit].filter((x) => x !== "").join(" · ");
}
export function rotuloReversos(nav: number | null, gmail: number | null): string {
  const p: string[] = [];
  if (nav !== null) p.push(`nav :${nav}`);
  if (gmail !== null) p.push(`gmail :${gmail}`);
  return p.join(" · ");
}
/** Estado do túnel na faixa; fora do "ativo", o `detail` do backend:status vai junto (o motivo: backend parado, SSH, timeout). */
export function rotuloTunel(state: string | null, detail = ""): string {
  const motivo = detail.trim() === "" ? "" : `: ${detail.trim().slice(0, 70)}`;
  switch (state) {
    case "ready": return "túnel ativo";
    case "connecting": return motivo === "" ? "túnel conectando…" : `túnel conectando${motivo}`;
    case "degraded": return `túnel instável${motivo}`;
    case "error": return `túnel: erro${motivo}`;
    case "idle": return "túnel parado";
    default: return "túnel: ?";
  }
}
export function textoSaude(b: EstadoBatimento, marca: string | null): string {
  if (b.ok) return "main ok";
  return `main sem responder há ${b.segundos} s${marca !== null && marca !== "" ? ` · última marca: ${marca}` : ""}`;
}
/** Uma linha do fluxo: "15:40:02 navegador (agente) /fechar: fechou aba 5 → recarregou [4]". */
export function linhaEvento(e: { em: number; origem: string; dono: string | null; rota: string; ok: boolean; resumo: string }, hora: (em: number) => string): string {
  return `${hora(e.em)} ${e.origem}${e.dono !== null ? ` (${e.dono})` : ""} ${e.rota}${e.ok ? "" : " ✗"}: ${e.resumo}`;
}
const EMAIL_RE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const enxugar = (s: string): string => s.replace(/\s+/g, " ").trim().replace(EMAIL_RE, "‹e-mail›");
/**
 * O nome do controle que a pessoa clicou, para o fluxo de depuração: o rótulo (aria-label, o texto, o title) cortado
 * em 60 e sem e-mail; sem rótulo, o id ou a tag. Dentro de uma mensagem da conversa não se lê texto nenhum: só "link
 * na conversa" ou "controle na conversa" (o conteúdo da conversa não vai para o log). Numa lista com conteúdo da pessoa
 * (`naLista`: as conversas da lateral, as abas, o acervo, a paleta) também não: só "item de #<lista>", com o id do
 * controle quando ele tem um.
 */
export function rotuloDoControle(c: { tag: string; id: string; aria: string | null; titulo: string | null; texto: string; naConversa: boolean; naLista?: string | null }): string {
  if (c.naConversa) return c.tag === "a" ? "link na conversa" : "controle na conversa";
  if (c.naLista !== undefined && c.naLista !== null) return `item de #${c.naLista}${c.id !== "" ? ` (#${c.id})` : ""}`;
  const nome = [c.aria, c.texto, c.titulo].map((x) => enxugar(x ?? "")).find((x) => x !== "") ?? "";
  const curto = nome.length > 60 ? `${nome.slice(0, 59)}…` : nome;
  const onde = c.id !== "" ? `#${c.id}` : c.tag;
  return curto === "" ? onde : `${curto} (${onde})`;
}
/**
 * Atalho de teclado que vale anotar: só com Cmd ou Ctrl (Cmd+K, Cmd+B…), mais Escape. Tecla solta é digitação e nunca
 * entra (null): o que a pessoa escreve não vai para o log.
 */
export function rotuloDoAtalho(t: { key: string; meta: boolean; ctrl: boolean; alt: boolean; shift: boolean }): string | null {
  if (t.key === "Escape") return "Esc";
  if (!t.meta && !t.ctrl) return null;
  if (["Meta", "Control", "Alt", "Shift"].includes(t.key)) return null;
  const tecla = t.key.length === 1 ? t.key.toUpperCase() : t.key;
  return [t.meta ? "Cmd" : null, t.ctrl ? "Ctrl" : null, t.alt ? "Alt" : null, t.shift ? "Shift" : null, tecla].filter((x) => x !== null).join("+");
}
