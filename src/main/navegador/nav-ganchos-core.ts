/**
 * Ganchos do Navegador, parte pura: o que o core empresta a quem acompanha as abas (os recursos, por
 * src/main/recursos, e o ⬇ embutido). Sem Electron: testável com node --test. A parte do Electron está em
 * nav-ganchos.ts.
 */
import type { TipoDeResposta } from "../../shared/ipc";

/**
 * O Referer que o navegador mandaria da página `pagina` para `destino`, pela política padrão do Chromium
 * (strict-origin-when-cross-origin): na mesma origem, o endereço inteiro; para outro site, só a origem; de https para
 * http, nenhum. Não é enfeite: o Electron cancela o pedido cujo Referer fuja dessa política ("invalid referrer").
 */
export function refererPara(destino: string, pagina: string | null): string | null {
  if (pagina === null || pagina === "") return null;
  try {
    const d = new URL(destino), p = new URL(pagina);
    if (p.protocol !== "http:" && p.protocol !== "https:") return null;
    if (p.origin === d.origin) { p.hash = ""; p.username = ""; p.password = ""; return p.toString(); }
    if (p.protocol === "https:" && d.protocol !== "https:") return null;
    return `${p.origin}/`;
  } catch { return null; }
}

/**
 * Os tipos de resposta que a sessão precisa escutar para atender todos os inscritos: a união, sem repetição e em
 * ordem estável (a mesma lista dá a mesma chave, e a escuta só é refeita quando ela muda).
 */
export function uniaoDosTipos(listas: readonly (readonly TipoDeResposta[])[]): TipoDeResposta[] {
  const todos = new Set<TipoDeResposta>();
  for (const l of listas) for (const t of l) todos.add(t);
  return [...todos].sort();
}

/** Cabeçalhos de uma resposta do `net` com os nomes em minúsculas e um valor só por nome (os repetidos, juntos por vírgula). */
export function cabecalhosSimples(headers: Record<string, string | string[]>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) out[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
  return out;
}
