/**
 * "Instalar o que falta" em este Mac: o Node e o Claude Code, quando a sondagem não os acha. Um clique no seletor (ou
 * no cartão da conversa), sem Terminal e sem senha de administrador. Parte pura em prerequisitos-mac-core.ts.
 */
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { InstallBackendResult } from "../../shared/ipc";
import { esquecerClaude } from "../claude-code/cli";
import { scriptLocal } from "../whatsapp/whatsapp-local-core";
import { findClaude, findNode } from "./localBackend";
import { archMac, CLAUDE_INSTALAR_SH, NODE_MAC, oQueFalta, urlNodeMac } from "./prerequisitos-mac-core";

const NODE_DIR = path.join(os.homedir(), ".local", "node");

/** Baixa o tarball do Node da versão fixa, confere o sha256 e extrai em ~/.local/node (troca atômica no fim). */
async function instalarNode(say: (l: string) => void): Promise<void> {
  const arch = archMac(os.arch());
  if (arch === null) throw new Error(`não há Node pronto para este processador (${os.arch()})`);
  const pacote = NODE_MAC.pacotes[arch];
  const base = path.dirname(NODE_DIR);
  fs.mkdirSync(base, { recursive: true });
  const tgz = path.join(base, `node-${NODE_MAC.versao}.tar.gz.parcial`);
  const tmp = `${NODE_DIR}.extraindo`;
  say(`baixando o Node.js ${NODE_MAC.versao} (${Math.round(pacote.bytes / 1_048_576)} MB)…`);
  const r = await fetch(urlNodeMac(arch), { signal: AbortSignal.timeout(20 * 60_000) });
  if (!r.ok || r.body === null) throw new Error(`o download do Node.js falhou (HTTP ${r.status})`);
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(tgz);
  // Disco cheio ou pasta sem permissão: o erro do stream vira mensagem para a pessoa, não exceção solta no main.
  let erroEscrita: Error | null = null;
  out.on("error", (e) => { erroEscrita = e; });
  const falhou = (): Error | null => erroEscrita;
  let feito = 0; let ultima = 0;
  try {
    try {
      for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
        if (falhou() !== null) break;
        hash.update(chunk); feito += chunk.byteLength;
        if (!out.write(chunk)) await new Promise<void>((res) => { out.once("drain", () => res()); out.once("error", () => res()); });
        const pct = Math.floor((feito / pacote.bytes) * 100);
        if (pct >= ultima + 20 && pct < 100) { ultima = pct; say(`baixando o Node.js: ${pct}%`); }
      }
    } finally { await new Promise<void>((res) => { if (out.destroyed) res(); else { out.once("error", () => res()); out.end(() => res()); } }); }
    const erro = falhou();
    if (erro !== null) throw new Error(`não deu para gravar o Node.js em ~/.local (${erro.message}); confira o espaço em disco`);
  } catch (err) {
    // Download ou gravação interrompidos: o pedaço baixado não fica no disco.
    fs.rmSync(tgz, { force: true });
    throw err;
  }
  const digest = hash.digest("hex");
  if (digest !== pacote.sha256) { fs.rmSync(tgz, { force: true }); throw new Error(`o pacote do Node.js não confere (sha256 ${digest.slice(0, 12)}…); nada foi instalado`); }
  say("pacote conferido (sha256); extraindo…");
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  const x = spawnSync("/usr/bin/tar", ["xzf", tgz, "-C", tmp, "--strip-components=1"], { encoding: "utf8", timeout: 5 * 60_000 });
  fs.rmSync(tgz, { force: true });
  const bin = path.join(tmp, "bin", "node");
  const v = x.status === 0 && fs.existsSync(bin) ? spawnSync(bin, ["-v"], { encoding: "utf8", timeout: 10_000 }) : null;
  if (v === null || v.status !== 0) { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error(`não deu para extrair o Node.js (${(x.stderr ?? "").trim().slice(0, 200) || "o node extraído não rodou"})`); }
  // Só chega aqui quem não tinha um node que rodasse: o que houver em ~/.local/node é resto de instalação quebrada.
  fs.rmSync(NODE_DIR, { recursive: true, force: true });
  fs.renameSync(tmp, NODE_DIR);
  say(`Node.js ${v.stdout.trim()} instalado em ~/.local/node`);
}

/** O instalador oficial do Claude Code, com o progresso linha a linha. */
function instalarClaude(say: (l: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("/bin/bash", ["-c", scriptLocal(CLAUDE_INSTALAR_SH)], { stdio: ["ignore", "pipe", "pipe"] });
    let resto = ""; let ultima = "";
    const ler = (d: Buffer): void => {
      const partes = (resto + d.toString("utf8")).split(/\r?\n|\r/);
      resto = partes.pop() ?? "";
      for (const l of partes) if (l.trim() !== "") { ultima = l.trim(); say(ultima); }
    };
    child.stdout.on("data", ler); child.stderr.on("data", ler);
    const prazo = setTimeout(() => { child.kill("SIGKILL"); }, 10 * 60_000);
    child.on("error", (err) => { clearTimeout(prazo); reject(err); });
    child.on("close", (code) => {
      clearTimeout(prazo);
      if (resto.trim() !== "") { ultima = resto.trim(); say(ultima); }
      if (code === 0) resolve(); else reject(new Error(code === null ? "o instalador do Claude Code não terminou em 10 min" : ultima || `o instalador do Claude Code saiu com código ${code}`));
    });
  });
}

let emCurso: Promise<InstallBackendResult> | null = null;

/**
 * Instala o que a sondagem não achou, o Node e depois o Claude Code. O que já entrou fica: se o segundo falhar, o
 * clique seguinte só refaz o que falta. Dois cliques ao mesmo tempo (seletor e janela) esperam a mesma instalação.
 */
export function instalarPrerequisitosMac(onLine?: (line: string) => void): Promise<InstallBackendResult> {
  if (emCurso !== null) return emCurso;
  emCurso = (async (): Promise<InstallBackendResult> => {
    const lines: string[] = [];
    const say = (l: string): void => { lines.push(l); onLine?.(l); };
    try {
      const falta = oQueFalta({ node: findNode(), claude: findClaude() });
      if (falta.length === 0) say("o Node.js e o Claude Code já estão neste Mac; nada a instalar");
      for (const item of falta) await (item === "node" ? instalarNode(say) : instalarClaude(say));
      return { ok: true, log: lines };
    } catch (err) {
      return { ok: false, log: [...lines, err instanceof Error ? err.message : String(err)] };
    } finally {
      esquecerClaude();
      emCurso = null;
    }
  })();
  return emCurso;
}
