/**
 * Repositórios de UM módulo (importado pelo link ou entrada `repo` de um agregador), lado do I/O: o git deste computador
 * baixa cada repositório num commit para <userData>/modulos-fonte/repos/<dono-nome-commit> (modulos-importar-core.ts,
 * `pastaDoRepo`). A cópia de um commit nunca muda: atualizar é baixar outro commit. Também mora aqui o `git()` que os
 * produtos de módulos usam (modulos.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { app } from "electron";
import { type ResultadoGit, type SaidaGit, ambienteGit, cloneArgs, lerResultado } from "./modulos-fonte-core";
import { COMMIT_RE } from "./modulos-core";
import { type ArquivoDoRepo, COPIA_MAX_ARQUIVOS, buscarCommitArgs, conferirCopia, dataArgs, headArgs, irAoCommitArgs, moduloDoRepo, pastaDoRepo } from "./modulos-importar-core";
import { apagarPasta, trocarPasta } from "./pasta-teimosa";
import type { Modulo } from "../../shared/ipc";

/**
 * O git com o ambiente do usuário (as credenciais dele valem como no terminal) e o PATH que o app monta para as CLIs
 * (app de GUI tem PATH mínimo). Nunca pede senha: ver `ambienteGit`. Prazo de 2 min; estourado, conta como sem rede.
 */
export function git(args: string[]): Promise<SaidaGit> {
  // No Windows o separador é ";" e as pastas do Homebrew não existem: o PATH fica como veio (o Git for Windows se põe nele).
  const PATH = process.platform === "win32" ? (process.env["PATH"] ?? "") : ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", process.env["PATH"] ?? ""].join(":");
  return new Promise((resolve) => {
    let stdout = ""; let stderr = ""; let fim = false;
    const acabar = (r: SaidaGit): void => { if (!fim) { fim = true; clearTimeout(prazo); resolve(r); } };
    const child = spawn("git", args, { stdio: ["ignore", "pipe", "pipe"], env: ambienteGit(process.env, PATH) });
    const prazo = setTimeout(() => { child.kill("SIGKILL"); acabar({ code: null, stdout, stderr }); }, 120_000);
    child.stdout.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
    child.on("error", (e: NodeJS.ErrnoException) => acabar({ code: 1, stdout, stderr: e.message, naoAchou: e.code === "ENOENT" }));
    child.on("close", (code) => acabar({ code, stdout, stderr }));
  });
}
export const ultimaLinha = (s: string): string => (s.trim().split("\n").pop() ?? "").replace(/^(fatal|error): /, "").slice(0, 200);

const raizRepos = (): string => path.join(app.getPath("userData"), "modulos-fonte", "repos");
/** A pasta da cópia de um repositório num commit (existindo ou não). */
export const pastaRepo = (url: string, commit: string): string => path.join(raizRepos(), pastaDoRepo(url, commit));
const temCopia = (dir: string): boolean => fs.existsSync(path.join(dir, "modulos.json"));

/** `recusado`: o git baixou, mas o repositório não pode virar módulo (atalho para fora dele); `detalhe` é a frase. */
export type RepoBaixado = { ok: true; dir: string; commit: string; data: string | null } | { ok: false; resultado: ResultadoGit | "recusado"; detalhe: string };

const FRASE: Record<Exclude<ResultadoGit, "ok">, string> = {
  "sem-git": "este computador não tem o git, que baixa os módulos",
  "sem-rede": "este computador não alcançou o repositório (sem rede ou endereço errado)",
  "sem-acesso": "este computador não tem acesso a esse repositório. Se ele é privado, deixe-o público no GitHub (no repositório: Settings › Danger Zone › Change visibility) e tente de novo, ou conecte o GitHub neste computador. Se já é público, confira o link.",
  erro: "o git não conseguiu baixar o repositório",
};
/** A falha do `garantirRepo` dita para a pessoa. */
export const fraseRepo = (r: Extract<RepoBaixado, { ok: false }>): string => (r.resultado === "recusado" ? r.detalhe : r.resultado === "erro" && r.detalhe ? `${FRASE.erro}: ${r.detalhe}` : FRASE[r.resultado === "ok" ? "erro" : r.resultado]);

const emCurso = new Map<string, Promise<RepoBaixado>>();
/**
 * A cópia do repositório no commit pedido (null = o último): reaproveita a que já existe; senão clona raso numa pasta
 * ao lado, vai ao commit (fetch só dele) e troca no fim, para um clone que falha no meio nunca deixar cópia pela metade.
 */
export function garantirRepo(url: string, commit: string | null): Promise<RepoBaixado> {
  if (commit !== null && !COMMIT_RE.test(commit)) return Promise.resolve({ ok: false, resultado: "erro", detalhe: "commit inválido" });
  const chave = `${url}#${commit ?? ""}`;
  let p = emCurso.get(chave);
  if (p === undefined) {
    p = baixarRepo(url, commit).catch((e: unknown): RepoBaixado => ({ ok: false, resultado: "erro", detalhe: e instanceof Error ? e.message : String(e) })).finally(() => emCurso.delete(chave));
    emCurso.set(chave, p);
  }
  return p;
}
async function baixarRepo(url: string, commit: string | null): Promise<RepoBaixado> {
  const data = async (dir: string): Promise<string | null> => { const d = await git(dataArgs(dir)); return d.code === 0 && d.stdout.trim() !== "" ? d.stdout.trim() : null; };
  if (commit !== null && temCopia(pastaRepo(url, commit))) return { ok: true, dir: pastaRepo(url, commit), commit, data: await data(pastaRepo(url, commit)) };
  fs.mkdirSync(raizRepos(), { recursive: true, mode: 0o700 });
  const nova = path.join(raizRepos(), `.baixando-${randomBytes(6).toString("hex")}`);
  try {
    const falha = (s: SaidaGit): RepoBaixado => ({ ok: false, resultado: lerResultado(s) === "ok" ? "erro" : lerResultado(s), detalhe: ultimaLinha(s.stderr) });
    let s = await git(cloneArgs(url, nova));
    if (lerResultado(s) !== "ok") return falha(s);
    let h = await git(headArgs(nova));
    if (commit !== null && h.stdout.trim() !== commit) {
      s = await git(buscarCommitArgs(nova, commit)); if (lerResultado(s) !== "ok") return falha(s);
      s = await git(irAoCommitArgs(nova)); if (lerResultado(s) !== "ok") return falha(s);
      h = await git(headArgs(nova));
    }
    const head = h.stdout.trim();
    if (h.code !== 0 || !COMMIT_RE.test(head) || (commit !== null && head !== commit)) return { ok: false, resultado: "erro", detalhe: "não cheguei ao commit pedido" };
    // Atalhos só para dentro do repositório, antes de a cópia valer: vale para a prévia, para a entrada `repo` de um
    // agregador e para a cópia refeita de um módulo já importado (todos passam por aqui). A cópia por SSH segue atalhos.
    // Lista cortada (mais de COPIA_MAX_ARQUIVOS) é recusa: um atalho depois do corte não seria conferido.
    const atalhos = conferirCopia(arquivosDaCopia(nova, COPIA_MAX_ARQUIVOS));
    if (atalhos !== null) return { ok: false, resultado: "recusado", detalhe: atalhos };
    const dir = pastaRepo(url, head);
    const quando = await data(nova);
    if (!temCopia(dir)) await trocarPasta(nova, dir);
    return { ok: true, dir, commit: head, data: quando };
  } finally {
    await apagarPasta(nova).catch(() => undefined);
  }
}

/** O módulo da cópia de um repositório (o modulos.json de um módulo só), já com o `repo` fixado. Lança com a frase do erro. */
export function moduloDaCopia(url: string, commit: string): { produto: string; modulo: Modulo } {
  const dir = pastaRepo(url, commit);
  let raw: unknown;
  try { raw = JSON.parse(fs.readFileSync(path.join(dir, "modulos.json"), "utf8")); }
  catch (e) { throw new Error(`não li o modulos.json de ${url} (${e instanceof Error ? e.message : String(e)})`); }
  const r = moduloDoRepo(raw);
  return { produto: r.produto, modulo: { ...r.modulo, repo: { url, commit } } };
}
export const copiaExiste = (url: string, commit: string): boolean => temCopia(pastaRepo(url, commit));
export const apagarCopia = (url: string, commit: string): Promise<void> => apagarPasta(pastaRepo(url, commit));

/**
 * Os arquivos da cópia (sem a .git, sem entrar nos atalhos), para a prévia: caminho relativo com "/", tamanho e, para
 * atalho, o alvo gravado nele (sem segui-lo). Para em `limite`+1.
 */
export function arquivosDaCopia(dir: string, limite: number): ArquivoDoRepo[] {
  const out: ArquivoDoRepo[] = [];
  const andar = (rel: string): void => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      if (out.length > limite) return;
      const r = rel === "" ? e.name : `${rel}/${e.name}`;
      if (r === ".git") continue;
      if (e.isSymbolicLink()) out.push({ caminho: r, bytes: 0, link: true, alvo: fs.readlinkSync(path.join(dir, r)) });
      else if (e.isDirectory()) andar(r);
      else if (e.isFile()) out.push({ caminho: r, bytes: fs.statSync(path.join(dir, r)).size, link: false });
    }
  };
  andar("");
  return out;
}
