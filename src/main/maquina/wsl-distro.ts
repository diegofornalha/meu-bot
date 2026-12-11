/**
 * O WSL de um app, a parte reaproveitável: rodar o wsl.exe, a arquitetura do Windows, baixar o Ubuntu conferindo o
 * SHA256 e importar uma distro própria, rodar um script como root dentro dela. Quem usa: o "Este Windows" (wsl.ts, a
 * distro <app>) e a ponte local do Windows (ponte-local/ponte-windows.ts, a distro <app>-ponte). Nada aqui mexe numa
 * distro que não seja a de nome pedido.
 */
import { execFile, spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { log } from "./backend";
import { arquiteturaReal, lerListaWsl, pedeVirtualizacao, rootfsDe, sha256DoSums, textoDoWsl, type SaidaWsl } from "./wsl-core";

export const wslExe = (): string => path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "wsl.exe");

/**
 * A arquitetura de verdade do Windows (o registro; o ambiente do app x64 emulado num ARM mente). Lida uma vez, sem
 * travar o processo principal: o cache guarda a Promise.
 */
let arqCache: Promise<ReturnType<typeof arquiteturaReal>> | undefined;
export function arquitetura(): Promise<ReturnType<typeof arquiteturaReal>> {
  arqCache ??= new Promise((resolve) => {
    const reg = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "reg.exe");
    execFile(reg, ["query", "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment", "/v", "PROCESSOR_ARCHITECTURE"], { encoding: "utf8", windowsHide: true, timeout: 10_000 }, (_err, stdout) => {
      const a = arquiteturaReal(stdout ?? "", process.env);
      log(`[wsl] arquitetura deste Windows: ${a ?? "sem suporte"}`);
      resolve(a);
    });
  });
  return arqCache;
}

/**
 * Roda o wsl.exe e junta a saída (stdout e stderr). `entrada` vai pelo stdin (os scripts: `-e bash -s`, sem quoting
 * pelo caminho). `aoLer` recebe cada linha não vazia enquanto roda (progresso do apt).
 */
export function rodarWsl(args: string[], o: { entrada?: string; prazoMs?: number; aoLer?: (linha: string) => void } = {}): Promise<SaidaWsl> {
  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = spawn(wslExe(), args, { env: { ...process.env, WSL_UTF8: "1" }, windowsHide: true, stdio: [o.entrada === undefined ? "ignore" : "pipe", "pipe", "pipe"] });
    } catch (e) { resolve({ rc: null, texto: e instanceof Error ? e.message : String(e) }); return; }
    const partes: Buffer[] = [];
    let resto = "";
    let fim = false;
    const terminar = (r: SaidaWsl): void => { if (fim) return; fim = true; clearTimeout(timer); resolve(r); };
    const timer = setTimeout(() => { child.kill(); terminar({ rc: -2, texto: `${textoJunto()}\n(o wsl.exe não terminou em ${Math.round((o.prazoMs ?? 60_000) / 1000)} s)` }); }, o.prazoMs ?? 60_000);
    const textoJunto = (): string => (partes.length === 0 ? "" : textoDoWsl(Buffer.concat(partes)));
    const ler = (d: Buffer): void => {
      partes.push(d);
      if (o.aoLer === undefined) return;
      const linhas = (resto + d.toString("utf8").replace(/\0/g, "")).split(/\r?\n/);
      resto = linhas.pop() ?? "";
      for (const l of linhas) if (l.trim() !== "") o.aoLer(l.trim());
    };
    child.stdout?.on("data", ler);
    child.stderr?.on("data", ler);
    child.on("error", (e) => terminar({ rc: null, texto: e.message }));
    child.on("close", (code) => { if (resto.trim() !== "" && o.aoLer !== undefined) o.aoLer(resto.trim()); terminar({ rc: code ?? -1, texto: textoJunto() }); });
    if (o.entrada !== undefined) { child.stdin?.on("error", () => { /* o wsl.exe saiu antes de ler */ }); child.stdin?.end(o.entrada); }
  });
}

/** Roda um script como root dentro da distro (bash -s pelo stdin). */
export const comoRootEm = (distro: string, script: string, prazoMs: number, aoLer?: (l: string) => void): Promise<SaidaWsl> =>
  rodarWsl(["-d", distro, "-u", "root", "-e", "bash", "-s"], { entrada: script, prazoMs, ...(aoLer === undefined ? {} : { aoLer }) });

/** A distro `distro` está registrada neste Windows? */
export async function distroExiste(distro: string): Promise<boolean> {
  const l = await rodarWsl(["-l", "-v"], { prazoMs: 30_000 });
  return lerListaWsl(l.texto).some((d) => d.nome.toLowerCase() === distro.toLowerCase());
}

/**
 * Baixa o Ubuntu (conferindo o SHA256) e importa como a distro `distro`, com o disco em `pasta`\distro (o rootfs
 * baixado fica em `pasta` até o import dar certo). Tenta WSL2 e, sem virtualização, WSL1. null = ok; senão, o porquê.
 */
export async function importarUbuntu(distro: string, pasta: string, diz: (l: string) => void): Promise<string | null> {
  const arq = await arquitetura();
  if (arq === null) return "arquitetura do Windows sem Ubuntu para WSL";
  const rf = rootfsDe(arq);
  fs.mkdirSync(pasta, { recursive: true });
  const tar = path.join(pasta, rf.arquivo);
  diz(`conferindo o Ubuntu 24.04 (${arq}) publicado…`);
  const sums = await fetch(rf.sums).then(async (r) => { if (!r.ok) throw new Error(`SHA256SUMS respondeu ${r.status}`); return r.text(); });
  const esperado = sha256DoSums(sums, rf.arquivo);
  if (esperado === null) return `o SHA256SUMS de ${rf.sums} não cita ${rf.arquivo}`;
  if (!fs.existsSync(tar) || (await sha256DoArquivo(tar)) !== esperado) {
    const erro = await baixar(rf.url, tar, esperado, diz);
    if (erro !== null) return erro;
  } else diz("o Ubuntu já estava baixado e confere");
  const disco = path.join(pasta, "distro");
  fs.mkdirSync(disco, { recursive: true });
  diz(`importando a distro ${distro} (WSL2)…`);
  let r = await rodarWsl(["--import", distro, disco, tar, "--version", "2"], { prazoMs: 15 * 60_000 });
  if (r.rc !== 0 && pedeVirtualizacao(r.texto)) {
    diz("o WSL2 não sobe neste Windows (sem virtualização): importando como WSL1…");
    await desregistrarSeExiste(distro);
    r = await rodarWsl(["--import", distro, disco, tar, "--version", "1"], { prazoMs: 15 * 60_000 });
  }
  if (r.rc !== 0) return `o import da distro falhou: ${r.texto.trim().split("\n").slice(-3).join(" ") || `código ${r.rc ?? "?"}`}`;
  try { fs.rmSync(tar, { force: true }); } catch { /* fica para a próxima */ }
  diz(`✓ distro ${distro} importada`);
  return null;
}

/** Apaga a distro `distro`, se existir (só a de nome igual: nunca outra da pessoa). */
export async function desregistrarSeExiste(distro: string): Promise<void> {
  const l = await rodarWsl(["-l", "-v"], { prazoMs: 30_000 });
  if (lerListaWsl(l.texto).some((d) => d.nome.toLowerCase() === distro.toLowerCase())) await rodarWsl(["--unregister", distro], { prazoMs: 120_000 });
}

function sha256DoArquivo(f: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash("sha256");
    fs.createReadStream(f).on("data", (d) => h.update(d)).on("error", reject).on("end", () => resolve(h.digest("hex")));
  });
}

/** Baixa para `destino` conferindo o SHA256 no caminho; arquivo que não confere é apagado. */
async function baixar(url: string, destino: string, esperado: string, diz: (l: string) => void): Promise<string | null> {
  const parcial = `${destino}.baixando`;
  const r = await fetch(url);
  if (!r.ok || r.body === null) return `o download do Ubuntu respondeu ${r.status}`;
  const total = Number(r.headers.get("content-length") ?? "0");
  const h = crypto.createHash("sha256");
  const out = fs.createWriteStream(parcial);
  let feito = 0, ultimoPct = -1;
  diz(`baixando o Ubuntu (${total > 0 ? `${Math.round(total / 1048576)} MB` : "tamanho desconhecido"})…`);
  try {
    for await (const pedaco of r.body as unknown as AsyncIterable<Uint8Array>) {
      h.update(pedaco); feito += pedaco.length;
      if (!out.write(pedaco)) await new Promise<void>((res) => { out.once("drain", () => res()); });
      const pct = total > 0 ? Math.floor((feito / total) * 10) * 10 : -1;
      if (pct !== ultimoPct && pct > 0) { ultimoPct = pct; diz(`baixando o Ubuntu: ${pct}%`); }
    }
  } finally { await new Promise<void>((res) => { out.end(() => res()); }); }
  const obtido = h.digest("hex");
  if (obtido !== esperado) { fs.rmSync(parcial, { force: true }); return `o Ubuntu baixado não confere com o SHA256SUMS (veio ${obtido.slice(0, 12)}…, esperava ${esperado.slice(0, 12)}…)`; }
  fs.renameSync(parcial, destino);
  diz("✓ Ubuntu baixado e conferido (SHA256)");
  return null;
}
