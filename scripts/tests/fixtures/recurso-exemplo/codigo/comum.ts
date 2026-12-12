/**
 * Recurso de exemplo (testes do core): o que os dois lados combinam. É compilado uma vez para cada lado (CommonJS no
 * processo principal, módulo ES na janela), então só pode ter o que serve aos dois.
 */
export const CANAL_CONTAGEM = "contagem";
export const CANAL_ECO = "eco";

/** O que o processo principal sabe de uma aba, e o que ele publica a cada resposta. */
export interface Contagem { aba: number; respostas: number; ultima: string | null }

export function ehContagem(v: unknown): v is Contagem {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o["aba"] === "number" && typeof o["respostas"] === "number" && (o["ultima"] === null || typeof o["ultima"] === "string");
}
