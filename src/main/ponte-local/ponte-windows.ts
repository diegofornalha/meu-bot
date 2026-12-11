/**
 * Ponte local no Windows, os efeitos (a parte pura é ponte-windows-core.ts; a orquestração é a mesma do Mac, em
 * ponte.ts): preparar a distro WSL da ponte (`<app>-ponte`, baixada e importada como a do "Este Windows",
 * maquina/wsl-distro.ts), gravar o wsl.conf do nível, subir o sshd dela pelo wsl.exe guardião, rodar o autoteste e
 * derrubar tudo com `wsl --terminate`. Nada aqui mexe em outra distro nem no ~/.ssh do Windows.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { produto } from "../app/variant";
import { log } from "../maquina/tunnel";
import { comoRootEm, distroExiste, importarUbuntu, rodarWsl, wslExe } from "../maquina/wsl-distro";
import { chaveDoHost, wslInstalado } from "../maquina/wsl-core";
import type { PonteErro } from "../../shared/ponte-local";
import { ARQ_LIGAR, MARCA_PREPARO_PONTE, comandoGravarArquivo, USUARIO_PONTE, distroDaPonte, lerAutotestePonte, pastaNaDistro, preparoEmDia, scriptAutotestePonte, scriptGravarWslConf, scriptLigarPonte, scriptPreparoPonte, type PlanoWin } from "./ponte-windows-core";

const registro = (linha: string): void => log(`[ponte] ${linha}`);
export const distro = (): string => distroDaPonte(produto().nome);
/** %LOCALAPPDATA%\<app>\ponte: o rootfs baixado e o disco da distro (fora do roaming: são gigas). */
function pastaDaPonte(): string {
  const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
  return path.join(local, produto().nome, "ponte");
}
const ultimas = (t: string, n = 2): string => t.trim().split(/\r?\n/).slice(-n).join(" ").slice(0, 240);

/** O que o ponte.ts precisa de uma subida do Windows. */
export interface SubidaWin { processo: ChildProcess; chaveHostPub: string; usuario: string; pastaRemota: string }

/**
 * Deixa a distro da ponte pronta: o WSL instalado, a distro importada (a primeira vez baixa o Ubuntu, ~350 MB) e o
 * preparo na versão atual. null = pronta; senão, o erro para a lateral.
 */
async function prepararDistro(passo: (t: string) => void): Promise<PonteErro | null> {
  const status = await rodarWsl(["--status"], { prazoMs: 30_000 });
  if (!wslInstalado(status)) return { motivo: "Este Windows ainda não tem o WSL, que a ponte usa para trabalhar só na pasta escolhida.", oQueFazer: "Abra o PowerShell como administrador, rode  wsl --install --no-distribution  e reinicie o Windows. Depois clique em ligar de novo.", tcc: false };
  const d = distro();
  if (!(await distroExiste(d))) {
    passo("Baixando o Linux da ponte (~350 MB, só da primeira vez)…");
    const erro = await importarUbuntu(d, pastaDaPonte(), (l) => { registro(l); if (/baixando o Ubuntu: \d+%|importando/.test(l)) passo(`Preparando o Linux da ponte: ${l.replace(/^baixando o Ubuntu: /, "baixando ")}…`); });
    if (erro !== null) return { motivo: `Não consegui preparar o Linux da ponte: ${erro}`, oQueFazer: "Confira a internet e clique em ligar de novo.", tcc: false };
  }
  const marca = await rodarWsl(["-d", d, "-u", "root", "-e", "cat", MARCA_PREPARO_PONTE], { prazoMs: 60_000 });
  if (marca.rc === 0 && preparoEmDia(marca.texto)) return null;
  passo("Instalando o necessário no Linux da ponte (só da primeira vez)…");
  const r = await comoRootEm(d, scriptPreparoPonte(), 20 * 60_000, (l) => { if (!/^(Get|Hit|Ign|Reading|Building|Selecting|Preparing|Unpacking|Setting up|Processing)\b/.test(l)) registro(`preparo: ${l}`); });
  if (r.rc !== 0 || !r.texto.includes("preparo-ok")) return { motivo: `O Linux da ponte não ficou pronto: ${ultimas(r.texto)}`, oQueFazer: "Confira a internet e clique em ligar de novo. Se repetir, avise o suporte.", tcc: false };
  registro(`distro ${d} preparada`);
  return null;
}

/** Espera a subida dizer "MB:sshd=ok" (ou o erro dela) na saída do guardião. */
function esperarSubida(c: ChildProcess, prazoMs: number): Promise<{ ok: true } | { ok: false; motivo: string }> {
  return new Promise((resolve) => {
    let resto = "", visto = "", fim = false;
    const terminar = (r: { ok: true } | { ok: false; motivo: string }): void => { if (fim) return; fim = true; clearTimeout(t); resolve(r); };
    const t = setTimeout(() => terminar({ ok: false, motivo: `a ponte não subiu em ${Math.round(prazoMs / 1000)} s` }), prazoMs);
    const ler = (b: Buffer): void => {
      const linhas = (resto + b.toString("utf8").replace(/\0/g, "")).split(/\r?\n/);
      resto = linhas.pop() ?? "";
      for (const l of linhas) {
        const s = l.trim(); if (s === "") continue;
        visto = s; registro(`subida: ${s}`);
        if (s === "MB:sshd=ok") terminar({ ok: true });
        const m = /^MB:erro=(.*)$/.exec(s); if (m !== null) terminar({ ok: false, motivo: m[1] as string });
      }
    };
    c.stdout?.on("data", ler); c.stderr?.on("data", ler);
    c.once("exit", (code) => terminar({ ok: false, motivo: `o Linux da ponte saiu (${code ?? "?"})${visto === "" ? "" : `: ${visto.slice(0, 200)}`}` }));
    c.once("error", (e) => terminar({ ok: false, motivo: e.message }));
  });
}

/**
 * Sobe a ponte no Windows: prepara a distro (se faltar), grava o wsl.conf do nível e reinicia a distro, grava o script
 * da subida, abre o guardião (wsl.exe filho, entrada padrão aberta) e roda o autoteste como o usuário da ponte. Volta
 * a subida, ou o erro. `atropelado()` verdadeiro = alguém desligou no meio: para sem subir nada.
 */
export async function subirPonteWindows(plano: PlanoWin, passo: (t: string) => void, atropelado: () => boolean): Promise<SubidaWin | PonteErro | null> {
  const d = distro();
  const prep = await prepararDistro(passo);
  if (prep !== null) return prep;
  if (atropelado()) return null;
  passo(plano.acesso === "completo" ? "Abrindo o acesso completo neste computador…" : "Isolando a pasta escolhida…");
  const conf = await comoRootEm(d, scriptGravarWslConf(plano.acesso), 60_000);
  if (conf.rc !== 0 || !conf.texto.includes("wslconf-ok")) return { motivo: `Não consegui configurar o Linux da ponte: ${ultimas(conf.texto)}`, oQueFazer: "Clique em ligar de novo. Se repetir, avise o suporte.", tcc: false };
  await rodarWsl(["--terminate", d], { prazoMs: 30_000 });
  const script = scriptLigarPonte(plano);
  const grava = await comoRootEm(d, comandoGravarArquivo(ARQ_LIGAR, script, "700"), 60_000);
  if (grava.rc !== 0 || !grava.texto.includes("gravado-ok")) return { motivo: `Não consegui preparar a subida da ponte: ${ultimas(grava.texto)}`, oQueFazer: "Clique em ligar de novo.", tcc: false };
  if (atropelado()) return null;
  passo("Subindo a ponte neste computador…");
  // O guardião: enquanto ele vive (e a entrada padrão dele está aberta), a distro e o sshd ficam de pé.
  const processo = spawn(wslExe(), ["-d", d, "-u", "root", "-e", "bash", ARQ_LIGAR], { env: { ...process.env, WSL_UTF8: "1" }, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  processo.stdin?.on("error", () => { /* o wsl.exe saiu */ });
  const subiu = await esperarSubida(processo, 90_000);
  if (!subiu.ok) { processo.kill(); return { motivo: `A ponte não subiu neste computador: ${subiu.motivo}`, oQueFazer: "Clique em ligar de novo. Se repetir, avise o suporte.", tcc: false }; }
  if (atropelado()) { processo.kill(); return null; }
  passo(plano.acesso === "completo" ? "Testando a sessão de acesso completo…" : "Testando o isolamento da pasta…");
  const segredo = crypto.randomBytes(8).toString("hex");
  const t = await rodarWsl(["-d", d, "-u", USUARIO_PONTE, "-e", "bash", "-s"], { entrada: scriptAutotestePonte(plano.acesso, segredo), prazoMs: 60_000 });
  const lido = lerAutotestePonte(t.texto, plano.acesso);
  if (!lido.ok) { registro(`autoteste falhou: ${t.texto.replace(/\r?\n/g, " | ").slice(0, 400)}`); processo.kill(); return { motivo: lido.motivo, oQueFazer: lido.oQueFazer, tcc: false }; }
  const hk = await rodarWsl(["-d", d, "-u", "root", "-e", "cat", "/etc/ssh/meu-bot-ponte/host_ed25519.pub"], { prazoMs: 60_000 });
  const chaveHostPub = chaveDoHost(hk.texto);
  if (chaveHostPub === null) { processo.kill(); return { motivo: "Não consegui ler a chave do Linux da ponte.", oQueFazer: "Clique em ligar de novo. Se repetir, avise o suporte.", tcc: false }; }
  return { processo, chaveHostPub, usuario: USUARIO_PONTE, pastaRemota: pastaNaDistro(plano.pastaWindows, plano.acesso) };
}

/** Derruba tudo da ponte agora (síncrono, rápido): a distro para, e com ela o sshd e as sessões. Serve sem ponte viva. */
export function faxinarWindows(): void {
  const r = spawnSync(wslExe(), ["--terminate", distro()], { windowsHide: true, timeout: 20_000, encoding: "utf8", env: { ...process.env, WSL_UTF8: "1" } });
  if (r.status === 0) registro(`faxina: distro ${distro()} parada`);
}

/**
 * A prova da fumaça (MEU_BOT_FUMACA_PONTE, workflow Windows `-f ponte=true`): sobe a ponte na pasta pedida, com uma
 * chave de teste no lugar da do agente, e entra pelo ssh.exe do Windows como a máquina entraria pelo túnel. No nível
 * "pasta": a sessão abre em /pasta, o arquivo criado aparece no Windows e não há disco nem programa do Windows à vista.
 * No "completo": a sessão abre na pasta pela automontagem e o C: aparece. Volta no formato do "Este Windows".
 */
export async function provaDaPonteWindows(pasta: string): Promise<{ ok: boolean; estado: string; alias: string; erro: string | null; log: string[]; ms: number }> {
  const t0 = Date.now();
  const linhas: string[] = [];
  const diz = (l: string): void => { linhas.push(l); registro(`prova: ${l}`); };
  const fim = (erro: string | null) => ({ ok: erro === null, estado: erro === null ? "pronto" : "ponte-falhou", alias: "ponte", erro, log: linhas.slice(-60), ms: Date.now() - t0 });
  const fs = await import("node:fs");
  const net = await import("node:net");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "meu-bot-prova-ponte-"));
  const chave = path.join(tmp, "chave");
  const kg = spawnSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "prova", "-f", chave], { windowsHide: true, encoding: "utf8" });
  if (kg.status !== 0) return fim(`ssh-keygen do Windows falhou: ${kg.stderr}`);
  const pub = fs.readFileSync(`${chave}.pub`, "utf8");
  const porta = await new Promise<number>((resolve, reject) => { const s = net.createServer(); s.once("error", reject); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(() => (typeof a === "object" && a !== null ? resolve(a.port) : reject(new Error("sem porta")))); }); });
  const entrar = (comando: string, kh: string): { status: number | null; saida: string } => {
    const r = spawnSync("ssh", ["-i", chave, "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes", "-o", `UserKnownHostsFile=${kh}`, "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10", "-p", String(porta), `${USUARIO_PONTE}@127.0.0.1`, comando], { windowsHide: true, encoding: "utf8", timeout: 60_000 });
    return { status: r.status, saida: `${r.stdout ?? ""}${r.stderr ?? ""}`.replace(/\r/g, "").trim() };
  };
  const nivel = async (acesso: "pasta" | "completo"): Promise<string | null> => {
    diz(`subindo a ponte (${acesso}) em ${pasta}, porta ${porta}`);
    const s = await subirPonteWindows({ pastaWindows: pasta, acesso, porta, publicaDaMaquina: pub }, diz, () => false);
    if (s === null) return "a subida parou sem motivo";
    if ("motivo" in s) return `${s.motivo} ${s.oQueFazer}`;
    try {
      const kh = path.join(tmp, `kh-${acesso}`);
      fs.writeFileSync(kh, `[127.0.0.1]:${porta} ${s.chaveHostPub}\n`);
      let pronta = false;
      for (let i = 0; i < 30 && !pronta; i++) { pronta = await new Promise<boolean>((r) => { const c = net.connect({ port: porta, host: "127.0.0.1" }); c.once("data", (d) => { c.destroy(); r(d.toString().startsWith("SSH-")); }); c.once("error", () => r(false)); c.setTimeout(1500, () => { c.destroy(); r(false); }); }); if (!pronta) await new Promise((r) => setTimeout(r, 500)); }
      if (!pronta) return "a porta da ponte não respondeu no Windows";
      const nome = `ola-${acesso}.txt`;
      const r = entrar(`pwd; echo ola > ${nome}; echo "c=$(ls -A /mnt/c 2>/dev/null | wc -l)"; id -un; echo "exe=$(timeout 20 ./whoami.exe 2>&1 | head -1)"; cmd.exe /c ver 2>&1 | tr -d '\\r' | grep -v '^$' | head -2`, kh);
      diz(`ssh (${acesso}): saída ${String(r.status)}: ${r.saida.replace(/\n/g, " | ").slice(0, 400)}`);
      if (r.status !== 0) {
        const logSshd = await rodarWsl(["-d", distro(), "-u", "root", "-e", "tail", "-5", "/tmp/meu-bot-ponte-sshd.log"], { prazoMs: 30_000 });
        diz(`log do sshd: ${logSshd.texto.replace(/\r?\n/g, " | ").slice(0, 600)}`);
        return `o ssh.exe não entrou na ponte (${String(r.status)}): ${r.saida.slice(-200)}`;
      }
      const linhasSsh = r.saida.split("\n");
      const esperada = pastaNaDistro(pasta, acesso);
      if (linhasSsh[0] !== esperada) return `a sessão abriu em ${linhasSsh[0] ?? "?"}, e não em ${esperada}`;
      if (!fs.existsSync(path.join(pasta, nome))) return `o ${nome} criado pela ponte não apareceu em ${pasta}`;
      const c = Number(/c=(\d+)/.exec(r.saida)?.[1] ?? "-1");
      if (acesso === "pasta" && c !== 0) return `no nível pasta o /mnt/c tem ${c} itens`;
      if (acesso === "completo" && c <= 0) return "no nível completo o /mnt/c não apareceu";
      if (acesso === "pasta" && /Microsoft Windows \[/.test(r.saida)) return "no nível pasta um programa do Windows rodou";
      // whoami.exe dentro da pasta: no nível pasta não pode responder "computador\\usuário".
      if (acesso === "pasta" && /exe=[^\n]*\\/.test(r.saida)) return "no nível pasta o whoami.exe da pasta rodou no Windows";
      if (acesso === "completo" && !/Microsoft Windows \[/.test(r.saida)) return "no nível completo o cmd.exe não rodou pelo nome";
      diz(`✓ ${acesso}: sessão em ${esperada}, arquivo no Windows, /mnt/c com ${c} itens${/Microsoft Windows \[/.test(r.saida) ? ", cmd.exe rodou" : ""}`);
      return null;
    } finally { s.processo.kill(); faxinarWindows(); }
  };
  try {
    // Um programa do Windows DENTRO da pasta: no nível pasta ele não pode rodar (o canal de interop fica trancado).
    try { fs.copyFileSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "whoami.exe"), path.join(pasta, "whoami.exe")); } catch (e) { diz(`sem whoami.exe para a prova: ${e instanceof Error ? e.message : String(e)}`); }
    const p = await nivel("pasta");
    if (p !== null) return fim(p);
    const c = await nivel("completo");
    return fim(c);
  } catch (e) { return fim(e instanceof Error ? e.message : String(e)); } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* temporário */ } }
}
