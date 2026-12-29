/**
 * Permissões de câmera, microfone e localização das páginas do Navegador, como o Brave e o Chrome: o site pede, a janela mostra um
 * balão ("Permitir sempre neste site", "Permitir desta vez", "Não permitir") e a escolha permanente fica por origem
 * (https://accounts.google.com). Puro: testável com node --test. Quem pergunta e grava é nav-permissoes.ts.
 */
export type TipoMidia = "camera" | "microfone" | "localizacao";
export type Decisao = "sempre" | "agora" | "nunca";
/** origem → tipo → true (permitido sempre) | false (nunca). Ausente = perguntar. */
export type PermissoesGuardadas = Record<string, Partial<Record<TipoMidia, boolean>>>;

/** "https://accounts.google.com/v3/signin?x" → "https://accounts.google.com"; null se não for http(s). */
export function origemDe(url: string): string | null {
  try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null; } catch { return null; }
}
/** mediaTypes do Electron ("video", "audio") → os tipos daqui; vazio (pedido genérico) conta como câmera e microfone. */
export function tiposDe(mediaTypes: readonly string[] | undefined): TipoMidia[] {
  const t = new Set<TipoMidia>();
  for (const m of mediaTypes ?? []) { if (m === "video") t.add("camera"); else if (m === "audio") t.add("microfone"); }
  return t.size === 0 ? ["camera", "microfone"] : [...t].sort();
}
/** O nome em `navigator.permissions.query({ name })` → o tipo daqui; null para o que o balão não pergunta. */
export const tipoDaConsulta = (nome: unknown): TipoMidia | null => (nome === "microphone" ? "microfone" : nome === "camera" ? "camera" : nome === "geolocation" ? "localizacao" : null);
/** O que já foi decidido para todos os tipos pedidos: "permitir", "negar" ou "perguntar" (algum ainda sem escolha). */
export function decisaoGuardada(g: PermissoesGuardadas, origem: string, tipos: readonly TipoMidia[]): "permitir" | "negar" | "perguntar" {
  const o = g[origem] ?? {};
  if (tipos.some((t) => o[t] === false)) return "negar";
  return tipos.every((t) => o[t] === true) ? "permitir" : "perguntar";
}
/**
 * As capturas de som que o próprio app pediu (`browserSomDaAba`). O Electron as entrega à aba capturada como um pedido
 * "media" sem tipo nenhum, em nome do site: sem isto, o balão dizia que o site queria a câmera e o microfone. Vale uma
 * vez, para aquela aba e por poucos segundos; pedido com tipo é do site e nunca passa por aqui.
 */
export const PRAZO_DA_CAPTURA_MS = 10_000;
export function criarCapturasDoApp(): { esperar(wcId: number, agora: number): void; consumir(wcId: number, mediaTypes: readonly string[] | undefined, agora: number): boolean } {
  const ate = new Map<number, number>();
  return {
    esperar: (wcId, agora) => { ate.set(wcId, agora + PRAZO_DA_CAPTURA_MS); },
    consumir: (wcId, mediaTypes, agora) => {
      if (mediaTypes === undefined || mediaTypes.length > 0) return false;
      const prazo = ate.get(wcId); ate.delete(wcId);
      return prazo !== undefined && agora <= prazo;
    },
  };
}
/** A resposta a `navigator.permissions.query`: "desta vez" libera; senão a escolha guardada. Origem ou nome que não é nosso nega. */
export function estadoDaConsulta(g: PermissoesGuardadas, url: string, nome: unknown, destaVez: (origem: string, tipo: TipoMidia) => boolean): "permitir" | "negar" | "perguntar" {
  const origem = origemDe(url), tipo = tipoDaConsulta(nome);
  if (origem === null || tipo === null) return "negar";
  return destaVez(origem, tipo) ? "permitir" : decisaoGuardada(g, origem, [tipo]);
}
/** Grava "sempre"/"nunca" (o "agora" não fica guardado). */
export function guardar(g: PermissoesGuardadas, origem: string, tipos: readonly TipoMidia[], d: Decisao): PermissoesGuardadas {
  if (d === "agora") return g;
  const o = { ...(g[origem] ?? {}) };
  for (const t of tipos) o[t] = d === "sempre";
  return { ...g, [origem]: o };
}
export function esquecer(g: PermissoesGuardadas, origem: string): PermissoesGuardadas { const { [origem]: _x, ...resto } = g; return resto; }
/** Lê o arquivo sem confiar nele: só origens http(s) e valores booleanos. */
export function parsePermissoes(v: unknown): PermissoesGuardadas {
  const out: PermissoesGuardadas = {};
  if (v === null || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (origemDe(k) !== k || x === null || typeof x !== "object") continue;
    const o: Partial<Record<TipoMidia, boolean>> = {};
    for (const t of ["camera", "microfone", "localizacao"] as const) { const b = (x as Record<string, unknown>)[t]; if (typeof b === "boolean") o[t] = b; }
    if (Object.keys(o).length > 0) out[k] = o;
  }
  return out;
}
const NOMES: Record<TipoMidia, string> = { camera: "a câmera", microfone: "o microfone", localizacao: "a sua localização" };
/** Com o artigo, para as frases: "a câmera", "o microfone", "a câmera e o microfone", "a sua localização". */
export const nomeTipos = (tipos: readonly TipoMidia[]): string => tipos.map((t) => NOMES[t]).join(" e ");
/** Por que o macOS não liberou: desligado nos Ajustes, ou este build sem o módulo que pede a localização. */
export type MotivoDoMac = "bloqueado" | "sem-localizacao";
/** O recado quando o macOS não libera: onde ligar o app nos Ajustes do Sistema, ou que este build não sabe pedir a localização. */
export function avisoDoMac(tipos: readonly TipoMidia[], app: string, motivo: MotivoDoMac = "bloqueado"): string {
  if (motivo === "sem-localizacao") return `Esta instalação do ${app} não consegue pedir a localização ao macOS: falta o componente de localização. Atualize ou reinstale o ${app} e recarregue a página.`;
  const [oQue, onde] = tipos.includes("localizacao") ? ["a localização", "Serviços de Localização"] : [nomeTipos(tipos), tipos.includes("camera") ? "Câmera" : "Microfone"];
  return `O macOS está bloqueando ${oQue} do ${app}. Abra Ajustes do Sistema › Privacidade e Segurança › ${onde}, ligue o ${app} e recarregue a página.`;
}
