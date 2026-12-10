/**
 * O acesso deste computador à máquina fixa do app, com os efeitos: a chave, a conta e os arquivos do ~/.ssh. As
 * regras estão em acesso-fixa-core.ts. Começa quando o app abre com o portão aberto e sem o alias (o destino
 * "sem-maquina-fixa"): pede o acesso, consulta a cada 15 s e, com a máquina pronta, grava o alias, instala o meu-bot
 * na box nova e abre. Uma vigilância só por vez.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { lerAcessoMaquina, pedirAcessoMaquina } from "../conta/conta";
import { setBackendPortForHost } from "../app/settings";
import { log } from "./backend";
import { runSsh } from "../whatsapp/whatsapp-ssh";
import { installBackend, installClaudeCode } from "./hostProbe";
import { listSshHosts } from "./sshConfig";
import { chaveParaAConta, confDoAcesso, configComIncludeDoAcesso, knownHostsDoAcesso, lerEstadoDoAcesso, nomesDoAcesso, passoDoAcesso, textoDoAcesso, type ConexaoDoAcesso, type NomesDoAcesso } from "./acesso-fixa-core";

const INTERVALO_MS = 15_000;
const sshDir = (): string => path.join(os.homedir(), ".ssh");
const naSsh = (nome: string): string => path.join(sshDir(), nome);

/** A chave do app em ~/.ssh (gera se falta); a pública, só tipo e base64. null = o ssh-keygen falhou. */
async function garantirChave(n: NomesDoAcesso): Promise<string | null> {
  fs.mkdirSync(sshDir(), { recursive: true, mode: 0o700 });
  const chave = naSsh(n.chave);
  if (!fs.existsSync(chave) || !fs.existsSync(`${chave}.pub`)) {
    fs.rmSync(chave, { force: true }); fs.rmSync(`${chave}.pub`, { force: true });
    const k = await new Promise<number | null>((resolve) => {
      const c = spawn("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", n.alias, "-f", chave], { windowsHide: true, stdio: "ignore" });
      c.on("error", () => resolve(null)); c.on("close", (code) => resolve(code));
    });
    if (k !== 0) return null;
  }
  return chaveParaAConta(fs.readFileSync(`${chave}.pub`, "utf8"));
}

/** O alias, o known_hosts com a chave do host e o Include no topo do ~/.ssh/config (com cópia do anterior). */
function gravarAlias(n: NomesDoAcesso, c: ConexaoDoAcesso, nomeDoApp: string): void {
  fs.mkdirSync(sshDir(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(naSsh(n.knownHosts), knownHostsDoAcesso(n, c), { mode: 0o600 });
  fs.writeFileSync(naSsh(n.conf), confDoAcesso(n, c, nomeDoApp), { mode: 0o600 });
  const cfg = naSsh("config");
  let atual = "";
  try { atual = fs.readFileSync(cfg, "utf8"); } catch { /* sem config ainda */ }
  const novo = configComIncludeDoAcesso(atual, n);
  if (novo !== null) {
    if (atual !== "") fs.copyFileSync(cfg, `${cfg}.antes-do-${n.alias}`);
    fs.writeFileSync(cfg, novo, { mode: 0o600 });
  }
}

/** `aoMudar`: o texto do seletor. `aoReavaliar`: refazer a abertura do app (a máquina ficou pronta, ou a conta saiu). */
export interface Vigia { aoMudar: (texto: string) => void; aoReavaliar: () => void }
let timer: ReturnType<typeof setTimeout> | null = null;
let ocupado = false;

/** Para a vigilância (o portão fechou, a conta saiu, o app fecha). */
export function pararAcessoFixa(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}
/** Começa (ou continua) a vigilância do acesso deste computador a `alias`. Idempotente. */
export function vigiarAcessoFixa(alias: string, nomeDoApp: string, v: Vigia): void {
  if (timer !== null || ocupado) return;
  const n = nomesDoAcesso(nomeDoApp, alias);
  const de_novo = (): void => { timer = setTimeout(() => { timer = null; void rodada(); }, INTERVALO_MS); };
  const rodada = async (): Promise<void> => {
    if (ocupado) return;
    ocupado = true;
    try {
      // Alguém gravou o alias por fora (o dono, à mão): nada a pedir.
      if (listSshHosts().includes(alias)) { v.aoReavaliar(); return; }
      let r = await lerAcessoMaquina(alias);
      // Sem sessão (a pessoa saiu da conta no meio da espera): para de consultar e volta à abertura, que leva ao login.
      if (r === null) { log(`[acesso] ${alias}: sem sessão; parando a espera`); v.aoReavaliar(); return; }
      let e = r.status === 200 ? lerEstadoDoAcesso(r.corpo) : null;
      if (e === null) { v.aoMudar(textoDoAcesso("erro", `a conta respondeu ${r.status}`)); de_novo(); return; }
      if (passoDoAcesso(e) === "pedir") {
        const pub = await garantirChave(n);
        if (pub === null) { v.aoMudar(textoDoAcesso("erro", "o ssh-keygen não gerou a chave deste computador")); de_novo(); return; }
        r = await pedirAcessoMaquina(alias, pub, nomeDoApp);
        e = r !== null && r.status === 200 ? lerEstadoDoAcesso(r.corpo) : null;
        if (e === null) { v.aoMudar(textoDoAcesso("erro", r === null ? "sem sessão" : `a conta respondeu ${r.status}`)); de_novo(); return; }
        log(`[acesso] ${alias}: pedido enviado (${e.estado})`);
      }
      const passo = passoDoAcesso(e);
      if (passo === "parar") { v.aoMudar(textoDoAcesso(e)); return; }
      if (passo !== "gravar" || e.estado !== "pronto") { v.aoMudar(textoDoAcesso(e)); de_novo(); return; }
      gravarAlias(n, e, nomeDoApp);
      setBackendPortForHost(alias, e.portaBackend);
      const id = await runSsh(alias, "id -u", 30_000);
      if (id.code !== 0) { v.aoMudar(textoDoAcesso("erro", "a máquina ainda não aceitou a chave deste computador")); de_novo(); return; }
      log(`[acesso] ${alias}: pronto como ${e.usuario}; instalando o meu-bot na box`);
      v.aoMudar(textoDoAcesso("instalando", "Claude Code"));
      const cc = await installClaudeCode(alias);
      if (!cc.ok) log(`[acesso] ${alias}: o Claude Code não instalou (${cc.log.slice(-1)[0] ?? "?"}); segue para o backend`);
      v.aoMudar(textoDoAcesso("instalando", "backend"));
      const be = await installBackend(alias, e.portaBackend);
      if (!be.ok) { v.aoMudar(textoDoAcesso("erro", `o backend não instalou: ${be.log.slice(-1)[0] ?? "?"}`)); de_novo(); return; }
      log(`[acesso] ${alias}: backend instalado na porta ${e.portaBackend}; abrindo`);
      v.aoReavaliar();
    } catch (err) {
      v.aoMudar(textoDoAcesso("erro", err instanceof Error ? err.message : String(err)));
      de_novo();
    } finally { ocupado = false; }
  };
  void rodada();
}
