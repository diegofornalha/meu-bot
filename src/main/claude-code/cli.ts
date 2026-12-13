/**
 * Claude Code deste computador, IO: achar o `claude` e rodá-lo. O CLI é o único dono do `~/.claude.json` (o app só o
 * lê, com claude-code/config-core.ts). Usado pelo botão Instalar do controle externo e pelas Conexões. No Windows a
 * procura e o jeito de rodar são outros (cli-core.ts).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "../app/proc";
import { findClaude } from "../maquina/localBackend";
import { candidatosDoClaudeNoWindows, comoRodarClaude, escolherDoWhere } from "./cli-core";

export const CONFIG_CLAUDE_CODE = path.join(os.homedir(), ".claude.json");
const PRAZO_CLI_MS = 30_000;
export const SEM_CLAUDE = "não achei o Claude Code (comando claude) neste computador; instale-o ou use \"Copiar comando\" e cole no terminal";

export const lerSeExiste = (f: string): string | null => { try { return fs.readFileSync(f, "utf8"); } catch { return null; } };
export const lerConfigClaudeCode = (): string | null => lerSeExiste(CONFIG_CLAUDE_CODE);
export const pastaExiste = (p: string): boolean => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

const arquivoExiste = (f: string): boolean => { try { return fs.statSync(f).isFile(); } catch { return false; } };
/** No Windows: os lugares conhecidos e, por fim, o `where.exe`; só vale o que o app sabe rodar sem shell (cli-core.ts). */
function acharClaudeNoWindows(): string | null {
  const roda = (c: string): boolean => comoRodarClaude(c, "win32", lerSeExiste, arquivoExiste) !== null;
  for (const c of candidatosDoClaudeNoWindows(process.env)) if (arquivoExiste(c) && roda(c)) return c;
  try {
    const r = spawnSync("where.exe", ["claude"], { encoding: "utf8", timeout: 8000, windowsHide: true });
    const achado = r.status === 0 ? escolherDoWhere(r.stdout) : null;
    if (achado !== null && roda(achado)) return achado;
  } catch { /* sem where.exe: não achei */ }
  return null;
}

/**
 * O `claude` deste computador. No Mac o `findClaude` pode cair num zsh de login (até 8 s), e o estado é lido a cada
 * repintura: guarda o achado; o "não achei" vale 1 min (a pessoa pode instalar o Claude Code com o app aberto).
 */
let claudeCache: { caminho: string | null; em: number } | null = null;
export function claude(): string | null {
  if (claudeCache !== null && (claudeCache.caminho !== null || Date.now() - claudeCache.em < 60_000)) return claudeCache.caminho;
  claudeCache = { caminho: process.platform === "win32" ? acharClaudeNoWindows() : findClaude(), em: Date.now() };
  return claudeCache.caminho;
}

/** O app acabou de instalar (ou tentar instalar) o Claude Code: a próxima leitura procura de novo. */
export const esquecerClaude = (): void => { claudeCache = null; };

/**
 * O `claude` instalado pelo npm é um script `#!/usr/bin/env node`: o PATH do app de GUI não acha o node sozinho. No
 * Windows o PATH do app já é o da pessoa, e o .cmd do npm roda pelo alvo dele (cli-core.ts). `cwd`: a pasta de uma entrada local.
 */
export function rodarClaude(cli: string, args: string[], cwd?: string): Promise<unknown> {
  const como = comoRodarClaude(cli, process.platform, lerSeExiste, arquivoExiste);
  if (como === null) return Promise.reject(new Error(SEM_CLAUDE));
  const env = process.platform === "win32" ? process.env : { ...process.env, PATH: [path.dirname(cli), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", process.env["PATH"] ?? ""].join(":") };
  return run(como.cmd, [...como.antes, ...args], { timeoutMs: PRAZO_CLI_MS, env, ...(cwd === undefined ? {} : { cwd }) });
}

/** Tira a entrada local de `nome` de cada pasta (o `claude` só a tira rodando dentro dela). */
export async function removerLocais(cli: string, nome: string, pastas: string[]): Promise<void> {
  for (const pasta of pastas) await rodarClaude(cli, ["mcp", "remove", "--scope", "local", nome], pasta);
}
