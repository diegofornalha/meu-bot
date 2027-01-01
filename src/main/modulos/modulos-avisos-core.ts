/**
 * Avisos de módulo (parte pura, testada em scripts/tests/modulos-avisos.test.mjs). Um módulo com página própria e
 * `"avisos": true` no modulos.json responde `GET /__meu-bot/avisos` com `{ avisos: [{ id, texto }] }`: o que está
 * valendo agora. O app pergunta de tempos em tempos, só para quem marcou "Avisar neste computador" na ficha, e o que
 * ainda não foi visto vira um ponto na linha do módulo e uma notificação sem som. O texto é de fora: puro e cortado.
 */
const AVISO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;
const MODULO_RE = /^[a-z][a-z0-9-]{1,40}$/;
export const AVISO_TEXTO_MAX = 120;
/** Quantos avisos de uma resposta o app olha; o resto fica de fora. */
export const AVISOS_POR_CONSULTA = 3;
/** Quantos ids já vistos o app guarda por módulo (os mais novos). */
export const VISTOS_MAX = 100;
/** O maior corpo que o app lê de um serviço de módulo. */
export const RESPOSTA_MAX = 16 * 1024;
/** De quanto em quanto tempo o app pergunta. */
export const INTERVALO_MS = 15 * 60_000;

export interface AvisoModulo { id: string; texto: string }
/** O que o app guarda de um módulo numa máquina; só existe para quem ligou os avisos dele. */
export interface EstadoAvisos { vistos: string[]; ponto: boolean }
/** modulos-avisos.json: máquina → módulo → estado. */
export type GuardadoAvisos = Record<string, Record<string, EstadoAvisos>>;

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
/** Uma linha só, sem caractere de controle nem de direção do texto (que embaralham a notificação), até o limite. */
function limpar(t: string): string {
  const l = t.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim();
  const letras = [...l];
  return letras.length > AVISO_TEXTO_MAX ? `${letras.slice(0, AVISO_TEXTO_MAX - 1).join("").trimEnd()}…` : l;
}

/** Os avisos da resposta do módulo; null = resposta que o app não entende (não é o mesmo que "nenhum aviso"). */
export function lerAvisos(j: unknown): AvisoModulo[] | null {
  if (!isObj(j) || !Array.isArray(j["avisos"])) return null;
  const out: AvisoModulo[] = [];
  for (const a of j["avisos"].slice(0, 50)) {
    if (!isObj(a) || typeof a["id"] !== "string" || !AVISO_ID_RE.test(a["id"]) || typeof a["texto"] !== "string") continue;
    const texto = limpar(a["texto"]);
    if (texto === "" || out.some((x) => x.id === a["id"])) continue;
    out.push({ id: a["id"], texto });
    if (out.length >= AVISOS_POR_CONSULTA) break;
  }
  return out;
}

/**
 * Depois de uma consulta: os avisos que a pessoa ainda não recebeu e o estado a guardar. Aviso novo acende o ponto;
 * sem aviso nenhum valendo, ele apaga (o que o acendeu se resolveu). Com o de antes ainda valendo, fica como estava.
 */
export function depoisDaConsulta(antes: EstadoAvisos, avisos: readonly AvisoModulo[]): { novos: AvisoModulo[]; estado: EstadoAvisos } {
  const novos = avisos.filter((a) => !antes.vistos.includes(a.id));
  const ids = avisos.map((a) => a.id);
  return { novos, estado: { vistos: [...new Set([...ids, ...antes.vistos])].slice(0, VISTOS_MAX), ponto: avisos.length > 0 && (novos.length > 0 || antes.ponto) } };
}

/** O corpo da única notificação de uma consulta. */
export const corpoDosAvisos = (novos: readonly AvisoModulo[]): string => novos.map((a) => a.texto).join("\n");

/** modulos-avisos.json; o que estiver estragado fica de fora. */
export function lerGuardado(raw: unknown): GuardadoAvisos {
  const out: GuardadoAvisos = Object.create(null) as GuardadoAvisos;
  if (!isObj(raw)) return out;
  for (const [host, mods] of Object.entries(raw)) {
    if (!isObj(mods)) continue;
    const m = Object.create(null) as Record<string, EstadoAvisos>; // sem protótipo: "constructor" também é um id válido
    for (const [id, e] of Object.entries(mods)) {
      if (!MODULO_RE.test(id) || !isObj(e)) continue;
      const vistos = Array.isArray(e["vistos"]) ? e["vistos"].filter((x): x is string => typeof x === "string" && AVISO_ID_RE.test(x)).slice(0, VISTOS_MAX) : [];
      m[id] = { vistos, ponto: e["ponto"] === true };
    }
    if (Object.keys(m).length > 0) out[host] = m;
  }
  return out;
}

/** O que a janela de uma máquina precisa saber: quem avisa neste computador e quem tem aviso não visto. */
export function resumoDaMaquina(g: GuardadoAvisos, host: string): { ligados: string[]; pontos: string[] } {
  const m = Object.entries(g[host] ?? {});
  return { ligados: m.map(([id]) => id), pontos: m.filter(([, e]) => e.ponto).map(([id]) => id) };
}
