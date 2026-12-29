/** Desfazer o que uma resposta mexeu na pasta de trabalho (backend-colima/desfazer.js): o que app e backend trocam. */
export const CABECALHO_DESFAZER = "X-Meu-Bot-Desfazer";
export const DIAS_PARA_DESFAZER = 7;
export interface ArquivoMexido { caminho: string; tipo: "criado" | "mudado" | "apagado" }
export interface ArquivosDoTurno { estado: "pronto" | "nada" | "junto" | "aguarde"; arquivos: ArquivoMexido[]; total: number; desfeito: boolean }
/** Resposta de desfazer ou refazer: o que voltou e o que ficou como estava (mexido depois, ou sem permissão). */
export interface Desfeito extends ArquivosDoTurno { feitos: number; ficaram: { caminho: string; motivo: "mudou" | "erro" }[] }
/** Guardado na mensagem da resposta. `junto`: outra conversa trabalhava na mesma pasta, então não há Desfazer. */
export interface Mexeu { turno: string; total: number; em: number; desfeito?: true; junto?: true }

const TURNO = /^[A-Za-z0-9_-]{8,64}$/;
const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});
const inteiro = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);
const texto = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= 4096;

export function lerArquivosDoTurno(v: unknown): ArquivosDoTurno | null {
  const o = obj(v), estado = o["estado"];
  if (estado !== "pronto" && estado !== "nada" && estado !== "junto" && estado !== "aguarde") return null;
  const arquivos = (Array.isArray(o["arquivos"]) ? o["arquivos"] : []).map(obj).flatMap((a): ArquivoMexido[] => { const c = a["caminho"], t = a["tipo"]; return texto(c) && (t === "criado" || t === "mudado" || t === "apagado") ? [{ caminho: c, tipo: t }] : []; }).slice(0, 200);
  return { estado, arquivos, total: Math.max(inteiro(o["total"]), arquivos.length), desfeito: o["desfeito"] === true };
}
export function lerDesfeito(v: unknown): Desfeito | null {
  const base = lerArquivosDoTurno(v), o = obj(v); if (base === null || !Array.isArray(o["feitos"]) || !Array.isArray(o["ficaram"])) return null;
  return { ...base, feitos: o["feitos"].length, ficaram: o["ficaram"].map(obj).flatMap((a) => { const c = a["caminho"]; return texto(c) ? [{ caminho: c, motivo: a["motivo"] === "erro" ? "erro" as const : "mudou" as const }] : []; }).slice(0, 200) };
}
/** O que veio do disco, na mensagem; null quando não presta. */
export function lerMexeu(v: unknown): Mexeu | null {
  const o = obj(v), turno = o["turno"], em = o["em"], total = inteiro(o["total"]);
  if (typeof turno !== "string" || !TURNO.test(turno) || typeof em !== "number" || !Number.isFinite(em) || (total === 0 && o["junto"] !== true)) return null;
  return { turno, total, em, ...(o["desfeito"] === true ? { desfeito: true as const } : {}), ...(o["junto"] === true ? { junto: true as const } : {}) };
}
/** Depois do prazo as fotos saíram da máquina: a faixa não aparece mais. */
export const aindaVale = (m: Mexeu, agora: number): boolean => agora - m.em < DIAS_PARA_DESFAZER * 24 * 3600_000;
export const quantos = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`;
