/**
 * Apagar e trocar de lugar a pasta de um clone do git, com a teimosia que o Windows pede. Dois motivos, vistos num
 * cliente na 1.9.0 (os módulos nunca baixaram, com "EPERM, Permission denied: …\modulos-fonte\<produto>.baixando"):
 * - o git grava os pacotes de `.git/objects` como somente leitura, e o `fs.rmSync` recursivo do Node desta versão do
 *   Electron não apaga arquivo somente leitura no Windows;
 * - logo depois do clone o antivírus ainda está lendo os arquivos, e renomear ou apagar a pasta nessa hora dá EPERM
 *   ou EBUSY por alguns instantes.
 * Sem isto, uma tentativa que falhava deixava a pasta `.baixando` para trás e todas as seguintes paravam nela.
 * Sem Electron, para o teste rodar no Node.
 */
import fs from "node:fs";
import path from "node:path";

/** O pedaço do `fs` que estas funções usam (o teste encena as recusas do Windows). */
export type FsDaPasta = Pick<typeof fs, "rmSync" | "renameSync" | "readdirSync" | "chmodSync" | "lstatSync">;
const dormir = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export interface Teimosia { tentativas: number; esperaMs: number; esperar: (ms: number) => Promise<void> }
const PADRAO: Teimosia = { tentativas: 8, esperaMs: 250, esperar: dormir };

/** Tira o "somente leitura" de tudo o que há sob `p` (e de `p`). Link simbólico não é seguido. O que falhar fica como está. */
export function soltarSomenteLeitura(p: string, f: FsDaPasta = fs): void {
  let st: fs.Stats;
  try { st = f.lstatSync(p); } catch { return; }
  if (st.isSymbolicLink()) return;
  try { f.chmodSync(p, st.isDirectory() ? 0o700 : 0o600); } catch { /* segue: a remoção dirá se ainda impede */ }
  if (!st.isDirectory()) return;
  let nomes: string[] = [];
  try { nomes = f.readdirSync(p); } catch { return; }
  for (const n of nomes) soltarSomenteLeitura(path.join(p, n), f);
}

/**
 * Apaga a pasta inteira; não existir não é erro. Recusada, solta o somente leitura, espera um pouco (cada vez mais)
 * e tenta de novo. Esgotadas as tentativas, lança o último erro.
 */
export async function apagarPasta(p: string, f: FsDaPasta = fs, t: Partial<Teimosia> = {}): Promise<void> {
  const { tentativas, esperaMs, esperar } = { ...PADRAO, ...t };
  for (let i = 1; ; i++) {
    try { f.rmSync(p, { recursive: true, force: true }); return; }
    catch (e) {
      if (i >= tentativas) throw e;
      soltarSomenteLeitura(p, f);
      await esperar(esperaMs * i);
    }
  }
}

/** Renomeia `de` para `para`, tentando de novo enquanto o Windows recusa (arquivo em uso por instantes). */
export async function moverPasta(de: string, para: string, f: FsDaPasta = fs, t: Partial<Teimosia> = {}): Promise<void> {
  const { tentativas, esperaMs, esperar } = { ...PADRAO, ...t };
  for (let i = 1; ; i++) {
    try { f.renameSync(de, para); return; }
    catch (e) {
      if (i >= tentativas) throw e;
      await esperar(esperaMs * i);
    }
  }
}
