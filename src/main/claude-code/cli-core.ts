/**
 * Claude Code deste computador, parte pura do Windows: onde procurar o `claude` e como rodá-lo sem shell. Lá o
 * instalador nativo deixa um `claude.exe` (roda direto); o npm deixa um `claude.cmd`, que o Node não roda sem shell
 * (e um JSON como argumento não sobrevive ao cmd.exe): lê-se o alvo do atalho e roda-se ele, com o node quando é
 * um .js. Puro, com teste (scripts/tests/claude-cli-core.test.mjs): os caminhos são sempre os do Windows (path.win32).
 */
import path from "node:path";

const w = path.win32;
const ext = (f: string): string => w.extname(f).toLowerCase();

/** Lugares conhecidos, antes de perguntar ao `where.exe`: o instalador nativo e o `npm i -g`. */
export function candidatosDoClaudeNoWindows(env: Record<string, string | undefined>): string[] {
  const casa = env["USERPROFILE"] ?? "", appData = env["APPDATA"] ?? "";
  return [...(casa === "" ? [] : [w.join(casa, ".local", "bin", "claude.exe")]), ...(appData === "" ? [] : [w.join(appData, "npm", "claude.cmd")])];
}

/** A saída do `where.exe claude` (um caminho por linha): o primeiro .exe; sem ele, o primeiro .cmd. O atalho sem extensão (o do Git Bash) não serve. */
export function escolherDoWhere(saida: string): string | null {
  const linhas = saida.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  return linhas.find((l) => ext(l) === ".exe") ?? linhas.find((l) => ext(l) === ".cmd") ?? null;
}

/** O alvo de um atalho .cmd do npm (cmd-shim): o que vem depois de `%dp0%\`, na linha que repassa os argumentos (`%*`). */
export function alvoDoAtalhoCmd(conteudo: string): string | null {
  const m = /"%(?:~dp0|dp0%)\\([^"\r\n]+)"\s*%\*/.exec(conteudo);
  return m === null ? null : m[1]!;
}

export interface ComoRodar { cmd: string; antes: string[] }
/**
 * Como rodar o `claude` achado, sem shell. Fora do Windows, e com um .exe, é ele mesmo. Com um .cmd do npm: o alvo
 * do atalho (um .exe roda direto; um .js roda com o node.exe ao lado do atalho, senão o do PATH). `null` = não sei
 * rodar este (atalho que não é do npm, alvo que sumiu): para a pessoa vale como "não achei", e fica o "Copiar comando".
 */
export function comoRodarClaude(cli: string, plataforma: string, ler: (f: string) => string | null, existe: (f: string) => boolean): ComoRodar | null {
  if (plataforma !== "win32" || ext(cli) === ".exe") return { cmd: cli, antes: [] };
  if (ext(cli) !== ".cmd") return null;
  const conteudo = ler(cli);
  const rel = conteudo === null ? null : alvoDoAtalhoCmd(conteudo);
  if (rel === null) return null;
  const pasta = w.dirname(cli), alvo = w.join(pasta, rel);
  if (!existe(alvo)) return null;
  if (ext(alvo) === ".exe") return { cmd: alvo, antes: [] };
  if (![".js", ".mjs", ".cjs"].includes(ext(alvo))) return null;
  const nodeAoLado = w.join(pasta, "node.exe");
  return { cmd: existe(nodeAoLado) ? nodeAoLado : "node.exe", antes: [alvo] };
}
