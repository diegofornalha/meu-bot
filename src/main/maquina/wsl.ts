/**
 * "Este Windows", a parte que executa (a decisão é pura, em wsl-core.ts): prepara a distro WSL própria do app e a
 * mantém de pé enquanto o app está aberto. Só roda com `caps().hostWsl` (Windows).
 *
 * O preparo é uma sequência refazível, do passo em que a máquina está: instalar o WSL (com elevação, UAC, só quando
 * falta; depois o Windows reinicia e o preparo retoma sozinho na abertura seguinte), baixar o Ubuntu e conferir o
 * SHA256 contra o SHA256SUMS publicado, importar como distro própria em %LOCALAPPDATA%\<app>\wsl, instalar os pacotes,
 * criar o usuário comum, ligar um sshd só em 127.0.0.1 na porta do produto, gerar a chave, gravar o alias num arquivo
 * próprio incluído no ~/.ssh/config e conferir `ssh <alias>`. Daí em diante o alias é uma máquina SSH comum.
 *
 * Nada aqui mexe numa distro que a pessoa já tenha: só na de nome igual ao do app.
 */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { app } from "electron";
import { caps, produto } from "../app/variant";
import { log } from "./backend";
import { runSsh } from "../whatsapp/whatsapp-ssh";
import { arquitetura, comoRootEm, desregistrarSeExiste, importarUbuntu, rodarWsl, wslExe } from "./wsl-distro";
import {
  MARCA_PREPARO, chaveDoHost, formatoErrado, chavePublicaLimpa, confDoAlias, configComInclude, decidirEstadoWsl, knownHostsDoAlias,
  lerListaWsl, linhaInclude, nomesWsl, scriptManterDePe, scriptPacotes, scriptPreparo, textoDoEstadoWsl,
  wslInstalado, type EstadoWsl, type NomesWsl, type SaidaWsl, type SinaisWsl,
} from "./wsl-core";

export type { EstadoWsl };

/** O que o seletor recebe do "Este Windows". */
export interface EstadoWslView { alias: string; estado: EstadoWsl; texto: string; acao: boolean; preparando: boolean }
/** Fim de um preparo: o estado em que parou e, se falhou, o porquê. */
export interface ResultadoWsl { ok: boolean; estado: EstadoWsl; alias: string; erro: string | null; log: string[]; ms: number }

export const nomes = (): NomesWsl => nomesWsl(produto().nome, produto().portaWsl);
/** O alias do "Este Windows" neste app; null onde ele não existe (fora do Windows, ou no admin). */
export const aliasWsl = (): string | null => (caps().hostWsl ? nomes().alias : null);
export const ehHostWsl = (host: string): boolean => aliasWsl() === host;

const sshDir = (): string => path.join(os.homedir(), ".ssh");
const naSsh = (f: string): string => path.join(sshDir(), f);
/** %LOCALAPPDATA%\<app>\wsl: o rootfs baixado e o disco da distro. Fora do roaming (%APPDATA%): são gigas. */
function pastaWsl(): string {
  const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
  return path.join(local, produto().nome, "wsl");
}


/** Marca do app (na pasta de dados): quando pediu a instalação do WSL e se há um preparo a retomar. */
interface Marca { instalacaoPedidaEm: number | null; retomar: boolean; ultimoPreparo: PreparoGuardado | null }
/** O fim do último preparo, guardado para o diagnóstico que o app manda à conta (conta/diagnostico.ts): sem isto o resultado sumia com a tela. */
export interface PreparoGuardado { ok: boolean; estado: string; erro: string | null; em: string; log: string[] }
function lerPreparo(v: unknown): PreparoGuardado | null {
  if (v === null || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  if (typeof p.ok !== "boolean" || typeof p.estado !== "string" || typeof p.em !== "string") return null;
  return { ok: p.ok, estado: p.estado, erro: typeof p.erro === "string" ? p.erro : null, em: p.em, log: Array.isArray(p.log) ? p.log.filter((l): l is string => typeof l === "string") : [] };
}
const arquivoMarca = (): string => path.join(app.getPath("userData"), "wsl.json");
function lerMarca(): Marca {
  try {
    const j = JSON.parse(fs.readFileSync(arquivoMarca(), "utf8")) as Partial<Marca>;
    return { instalacaoPedidaEm: typeof j.instalacaoPedidaEm === "number" ? j.instalacaoPedidaEm : null, retomar: j.retomar === true, ultimoPreparo: lerPreparo(j.ultimoPreparo) };
  } catch { return { instalacaoPedidaEm: null, retomar: false, ultimoPreparo: null }; }
}
/** O fim do último "Preparar este Windows" deste app; null se nunca rodou. */
export const ultimoPreparo = (): PreparoGuardado | null => lerMarca().ultimoPreparo;
const aoFim = new Set<() => void>();
/** Quem quer saber quando um preparo termina, bem ou mal (o diagnóstico vai à conta na hora). */
export function aoFimDoPreparoWsl(cb: () => void): void { aoFim.add(cb); }
function gravarMarca(m: Partial<Marca>): void {
  try { fs.writeFileSync(arquivoMarca(), JSON.stringify({ ...lerMarca(), ...m }, null, 2)); } catch (e) { log(`[wsl] não gravei ${arquivoMarca()}: ${e instanceof Error ? e.message : String(e)}`); }
}


/** Roda um script como root dentro da distro do app (bash -s pelo stdin). */
const comoRoot = (script: string, prazoMs: number, aoLer?: (l: string) => void): Promise<SaidaWsl> => comoRootEm(nomes().distro, script, prazoMs, aoLer);
/** Baixa o Ubuntu e importa como a distro do app. */
const importarDistro = (n: NomesWsl, diz: (l: string) => void): Promise<string | null> => importarUbuntu(n.distro, pastaWsl(), diz);

function arquivosLocaisNoLugar(n: NomesWsl): boolean {
  if (![n.chave, `${n.chave}.pub`, n.conf, n.knownHosts].every((f) => fs.existsSync(naSsh(f)))) return false;
  try { return configComInclude(fs.readFileSync(naSsh("config"), "utf8"), n) === null; } catch { return false; }
}

async function sinais(): Promise<SinaisWsl> {
  const n = nomes();
  const marca = lerMarca();
  const base = { arquitetura: await arquitetura(), instalacaoPedidaEm: marca.instalacaoPedidaEm, ligadoDesde: Date.now() - os.uptime() * 1000, nomes: n, arquivosLocais: arquivosLocaisNoLugar(n) };
  const status = await rodarWsl(["--status"], { prazoMs: 30_000 });
  if (!wslInstalado(status)) return { ...base, status, lista: { rc: null, texto: "" }, preparo: null };
  const lista = await rodarWsl(["-l", "-v"], { prazoMs: 30_000 });
  let preparo: number | null = null;
  if (lerListaWsl(lista.texto).some((d) => d.nome.toLowerCase() === n.distro.toLowerCase())) {
    const r = await rodarWsl(["-d", n.distro, "-u", "root", "-e", "cat", MARCA_PREPARO], { prazoMs: 60_000 });
    const v = Number.parseInt(r.texto.trim(), 10);
    preparo = r.rc === 0 && Number.isFinite(v) ? v : null;
  }
  return { ...base, status, lista, preparo };
}

export async function estadoAtual(): Promise<EstadoWsl> {
  const s = await sinais();
  const e = decidirEstadoWsl(s);
  if (e !== "pronto") log(`[wsl] ${nomes().distro}: ${e} (status rc=${s.status.rc}, preparo=${s.preparo ?? "-"}, arquivos=${s.arquivosLocais ? "ok" : "faltam"})`);
  return e;
}

/* ---------- Progresso para a tela ---------- */
const ouvintes = new Set<(linha: string) => void>();
/** O seletor ouve o progresso do preparo (o que começa na abertura também aparece nele). */
export function aoProgressoWsl(cb: (linha: string) => void): () => void { ouvintes.add(cb); return () => ouvintes.delete(cb); }

let emCurso: Promise<ResultadoWsl> | null = null;
export const preparando = (): boolean => emCurso !== null;

export async function estadoView(): Promise<EstadoWslView> {
  const alias = aliasWsl();
  if (alias === null) throw new Error("este recurso não existe neste computador");
  // Durante o preparo não sonda o wsl.exe de novo (o import segura a distro): diz só que está preparando.
  if (emCurso !== null) return { alias, estado: "sem-sshd", texto: "preparando este Windows…", acao: false, preparando: true };
  const estado = await estadoAtual();
  if (estado === "pronto") manterDePe();
  return { alias, estado, ...textoDoEstadoWsl(estado), preparando: false };
}

/** "Preparar este Windows": um preparo por vez; quem chama durante um em curso recebe o mesmo. */
export function prepararWsl(aoLer?: (linha: string) => void): Promise<ResultadoWsl> {
  if (aoLer !== undefined) ouvintes.add(aoLer);
  // Os ouvintes do fim rodam depois de `emCurso` voltar a null: quem lê o estado nessa hora (o diagnóstico) já não
  // vê "preparando", e sim o estado em que o preparo parou.
  if (emCurso === null) emCurso = executar().finally(() => { emCurso = null; for (const cb of aoFim) { try { cb(); } catch { /* ouvinte que caiu */ } } });
  const p = emCurso;
  if (aoLer !== undefined) void p.finally(() => ouvintes.delete(aoLer));
  return p;
}

async function executar(): Promise<ResultadoWsl> {
  const inicio = Date.now();
  const linhas: string[] = [];
  const diz = (l: string): void => { linhas.push(l); if (linhas.length > 200) linhas.shift(); log(`[wsl] ${l}`); for (const cb of ouvintes) { try { cb(l); } catch { /* ouvinte que caiu */ } } };
  const n = nomes();
  const fim = (estado: EstadoWsl, erro: string | null): ResultadoWsl => {
    if (erro !== null) diz(`✗ ${erro}`);
    if (estado === "pronto") gravarMarca({ retomar: false });
    const r: ResultadoWsl = { ok: erro === null && estado === "pronto", estado, alias: n.alias, erro, log: linhas.slice(-40), ms: Date.now() - inicio };
    gravarMarca({ ultimoPreparo: { ok: r.ok, estado: r.estado, erro: r.erro, em: new Date().toISOString(), log: r.log } });
    return r;
  };
  gravarMarca({ retomar: true });
  try {
    let estado = await estadoAtual();
    diz(`este Windows: ${estado}`);
    if (estado === "sem-suporte") return fim(estado, "este Windows não é x64 nem ARM64");
    if (estado === "precisa-reiniciar") return fim(estado, "reinicie o Windows para terminar a instalação do WSL; o preparo continua sozinho na próxima abertura do app");
    if (estado === "sem-wsl") {
      const r = await instalarWsl(diz);
      if (r !== null) return fim("sem-wsl", r);
      estado = await estadoAtual();
      if (estado === "sem-wsl" || estado === "precisa-reiniciar") return fim("precisa-reiniciar", "o WSL foi instalado: reinicie o Windows; ao abrir o app de novo, o preparo continua sozinho");
    }
    if (estado === "sem-distro") {
      const r = await importarDistro(n, diz);
      if (r !== null) {
        // Logo depois de instalar o WSL, antes do reinício, o import cai por falta do componente: é o reinício que falta.
        const m = lerMarca();
        if (m.instalacaoPedidaEm !== null && m.instalacaoPedidaEm >= Date.now() - os.uptime() * 1000) return fim("precisa-reiniciar", `${r}. Reinicie o Windows: ao abrir o app de novo, o preparo continua`);
        return fim("sem-distro", r);
      }
    }
    let r = await prepararDentro(n, diz);
    if (r !== null && formatoErrado(r)) {
      // Distro de outra arquitetura (um preparo de versão anterior baixou o Ubuntu amd64 num Windows ARM): não roda
      // nada. Apaga só a distro do app e importa a certa.
      diz("o Linux importado é de outra arquitetura: importando de novo o certo para este Windows…");
      await desregistrarSeExiste(n.distro);
      const i = await importarDistro(n, diz);
      if (i !== null) return fim("sem-distro", i);
      r = await prepararDentro(n, diz);
    }
    if (r !== null) return fim("sem-sshd", r);
    manterDePe();
    // A prova: o mesmo ssh que o app usa para tudo (BatchMode, a chave e o known_hosts do alias).
    diz(`conferindo ssh ${n.alias}…`);
    let ultimo = "";
    for (let i = 0; i < 10; i++) {
      const t = await runSsh(n.alias, "echo meu-bot-wsl-ok\n", 30_000);
      if (t.code === 0 && t.stdout.includes("meu-bot-wsl-ok")) { diz(`✓ ${n.alias} responde por SSH`); return fim(await estadoAtual(), null); }
      ultimo = (t.stderr || t.stdout).trim().split("\n").slice(-2).join(" ");
      await new Promise((res) => setTimeout(res, 2000));
    }
    return fim("sem-sshd", `o sshd da distro não respondeu em 127.0.0.1:${n.porta}: ${ultimo || "sem detalhes"}`);
  } catch (e) {
    return fim(await estadoAtual().catch(() => "sem-sshd" as const), e instanceof Error ? e.message : String(e));
  }
}

/**
 * Instala o WSL (sem distro) com elevação: o Windows mostra o UAC. null = ok; senão, o porquê. `--enable-wsl1` junto:
 * sem ele o `--install` liga só a Plataforma de Máquina Virtual, e num PC sem virtualização (uma VM, BIOS com ela
 * desligada) o recuo para WSL1 do import cairia por falta do componente (provado na VM meu-bot-win, 22 nov 2026).
 */
async function instalarWsl(diz: (l: string) => void): Promise<string | null> {
  diz("instalando o WSL: o Windows vai pedir permissão de administrador…");
  const ps = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const comando = "$ErrorActionPreference='Stop'; try { $p = Start-Process -FilePath 'wsl.exe' -ArgumentList '--install','--no-distribution','--enable-wsl1' -Verb RunAs -Wait -PassThru; exit $p.ExitCode } catch { Write-Output $_.Exception.Message; exit 1223 }";
  const r = await new Promise<{ rc: number | null; texto: string }>((resolve) => {
    const c = spawn(ps, ["-NoProfile", "-NonInteractive", "-Command", comando], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let t = "";
    c.stdout.on("data", (d: Buffer) => { t += d.toString("utf8"); });
    c.stderr.on("data", (d: Buffer) => { t += d.toString("utf8"); });
    c.on("error", (e) => resolve({ rc: null, texto: e.message }));
    c.on("close", (code) => resolve({ rc: code, texto: t.trim() }));
  });
  if (r.rc === 1223) return `a instalação do WSL não foi autorizada (${r.texto || "o pedido de administrador foi recusado"})`;
  if (r.rc !== 0) return `a instalação do WSL falhou (código ${r.rc ?? "?"}): ${r.texto.split("\n").slice(-2).join(" ") || "sem detalhes"}`;
  gravarMarca({ instalacaoPedidaEm: Date.now(), retomar: true });
  diz("✓ WSL instalado");
  return null;
}





/** Pacotes, usuário, sshd, chave, known_hosts e alias. null = ok; senão, o porquê. */
async function prepararDentro(n: NomesWsl, diz: (l: string) => void): Promise<string | null> {
  diz("instalando openssh-server, python3 e curl na distro…");
  const p = await comoRoot(scriptPacotes(), 20 * 60_000, (l) => { if (!/^(Get|Hit|Ign|Reading|Building|Selecting|Preparing|Unpacking|Setting up|Processing)\b/.test(l)) diz(l); });
  if (p.rc !== 0 || !p.texto.includes("pacotes-ok")) return `os pacotes da distro não instalaram: ${p.texto.trim().split("\n").slice(-3).join(" ")}`;
  fs.mkdirSync(sshDir(), { recursive: true, mode: 0o700 });
  const chave = naSsh(n.chave);
  if (!fs.existsSync(chave) || !fs.existsSync(`${chave}.pub`)) {
    diz(`gerando a chave ~/.ssh/${n.chave}…`);
    fs.rmSync(chave, { force: true }); fs.rmSync(`${chave}.pub`, { force: true });
    const k = await new Promise<number | null>((resolve) => {
      const c = spawn("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", n.alias, "-f", chave], { windowsHide: true, stdio: "ignore" });
      c.on("error", () => resolve(null)); c.on("close", (code) => resolve(code));
    });
    if (k !== 0) return `o ssh-keygen do Windows não gerou a chave (código ${k ?? "não achei o ssh-keygen: o OpenSSH Client do Windows está instalado?"})`;
  }
  const pub = chavePublicaLimpa(fs.readFileSync(`${chave}.pub`, "utf8"), n.alias);
  if (pub === null) return `~/.ssh/${n.chave}.pub não é uma chave ed25519`;
  diz(`ligando o sshd em 127.0.0.1:${n.porta} (usuário meubot)…`);
  const s = await comoRoot(scriptPreparo(n.porta, pub), 120_000);
  if (s.rc !== 0 || !s.texto.includes("preparo-ok")) return `o sshd da distro não ficou pronto: ${s.texto.trim().split("\n").slice(-3).join(" ")}`;
  const hk = await rodarWsl(["-d", n.distro, "-u", "root", "-e", "cat", "/etc/ssh/ssh_host_ed25519_key.pub"], { prazoMs: 60_000 });
  const chaveHost = chaveDoHost(hk.texto);
  if (chaveHost === null) return "não consegui ler a chave do sshd da distro";
  fs.writeFileSync(naSsh(n.knownHosts), knownHostsDoAlias(n, chaveHost), { mode: 0o600 });
  fs.writeFileSync(naSsh(n.conf), confDoAlias(n), { mode: 0o600 });
  const cfg = naSsh("config");
  let atual = "";
  try { atual = fs.readFileSync(cfg, "utf8"); } catch { /* sem config ainda */ }
  const novo = configComInclude(atual, n);
  if (novo !== null) {
    if (atual !== "") fs.copyFileSync(cfg, `${cfg}.antes-do-${n.alias}`);
    fs.writeFileSync(cfg, novo, { mode: 0o600 });
    diz(`✓ ~/.ssh/config inclui ${linhaInclude(n).replace("Include ", "")}`);
  }
  return null;
}

/* ---------- A distro de pé enquanto o app está aberto ---------- */
let guardiao: ChildProcess | null = null;
/** Sobe o sshd e mantém um wsl.exe filho aberto (sem ele o WSL desliga a distro em segundos). Idempotente. */
export function manterDePe(): void {
  if (guardiao !== null || aliasWsl() === null) return;
  try {
    const c = spawn(wslExe(), ["-d", nomes().distro, "-u", "root", "-e", "bash", "-s"], { env: { ...process.env, WSL_UTF8: "1" }, windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
    guardiao = c;
    c.on("error", (e) => { log(`[wsl] não consegui manter a distro de pé: ${e.message}`); if (guardiao === c) guardiao = null; });
    c.on("exit", (code) => { if (guardiao === c) { guardiao = null; log(`[wsl] o wsl.exe que mantinha ${nomes().distro} de pé saiu (${code ?? "?"})`); } });
    c.stdin?.on("error", () => { /* saiu antes de ler */ });
    c.stdin?.end(`${scriptManterDePe()}\n`);
    log(`[wsl] ${nomes().distro} de pé (sshd em 127.0.0.1:${nomes().porta})`);
  } catch (e) { log(`[wsl] não consegui manter a distro de pé: ${e instanceof Error ? e.message : String(e)}`); }
}
/** Na saída do app: o wsl.exe filho sai, e a distro dorme quando nada mais a usa. */
export function pararWsl(): void {
  const c = guardiao; guardiao = null;
  if (c !== null && c.exitCode === null) { try { c.kill(); } catch { /* já saiu */ } }
}

let inicio: Promise<void> | null = null;
/**
 * Na abertura do app: pronto, sobe a distro e o sshd antes da primeira sondagem; com um preparo pela metade (o
 * Windows reiniciou depois de instalar o WSL, ou o app fechou no meio), retoma em segundo plano.
 */
export function iniciarWsl(): Promise<void> {
  if (aliasWsl() === null) return Promise.resolve();
  inicio ??= (async () => {
    try {
      const e = await estadoAtual();
      if (e === "pronto") { manterDePe(); return; }
      if (lerMarca().retomar && (e === "sem-distro" || e === "sem-sshd")) {
        log(`[wsl] retomando o preparo de ${nomes().distro} (${e})`);
        void prepararWsl();
      }
    } catch (err) { log(`[wsl] na abertura: ${err instanceof Error ? err.message : String(err)}`); }
  })();
  return inicio;
}
