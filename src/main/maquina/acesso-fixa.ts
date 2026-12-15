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
/** `aoInstalar`: a fase da instalação que começou (null = acabou, bem ou mal). `aoLinha`: o que o instalador escreve. */
export interface Vigia { aoMudar: (texto: string) => void; aoReavaliar: () => void; aoInstalar: (fase: "claude" | "backend" | null) => void; aoLinha: (linha: string) => void }
let timer: ReturnType<typeof setTimeout> | null = null;
let ocupado = false;
/** Ligado por `pararAcessoFixa`: a rodada em andamento termina sem agendar outra e sem mexer no seletor. */
let parado = false;

/** Para a vigilância (o portão fechou, a conta saiu, o app fecha), inclusive a rodada que estiver em andamento. */
export function pararAcessoFixa(): void {
  parado = true;
  if (timer !== null) clearTimeout(timer);
  timer = null;
}
/** Começa (ou continua) a vigilância do acesso deste computador a `alias`. Idempotente. */
export function vigiarAcessoFixa(alias: string, nomeDoApp: string, v: Vigia): void {
  if (timer !== null || ocupado) return;
  parado = false;
  const n = nomesDoAcesso(nomeDoApp, alias);
  const de_novo = (): void => { if (!parado) timer = setTimeout(() => { timer = null; void rodada(); }, INTERVALO_MS); };
  // O seletor só é mexido enquanto a vigilância vale; a reavaliação da abertura roda depois de a rodada soltar o
  // `ocupado`, para uma vigilância nova poder começar dela (senão a espera morreria em silêncio).
  const diz = (t: string): void => { if (!parado) v.aoMudar(t); };
  const linha = (l: string): void => { if (!parado) v.aoLinha(l); };
  let reavaliar = false;
  let instalando = false;
  const rodada = async (): Promise<void> => {
    if (ocupado) return;
    ocupado = true;
    reavaliar = false;
    try {
      // Alguém gravou o alias por fora (o dono, à mão): nada a pedir.
      if (listSshHosts().includes(alias)) { reavaliar = true; return; }
      let r = await lerAcessoMaquina(alias);
      // Sem sessão (a pessoa saiu da conta no meio da espera): para de consultar e volta à abertura, que leva ao login.
      if (r === null) { log(`[acesso] ${alias}: sem sessão; parando a espera`); reavaliar = true; return; }
      let e = r.status === 200 ? lerEstadoDoAcesso(r.corpo) : null;
      if (e === null) { diz(textoDoAcesso("erro", `a conta respondeu ${r.status}`)); de_novo(); return; }
      if (passoDoAcesso(e) === "pedir") {
        const pub = await garantirChave(n);
        if (pub === null) { diz(textoDoAcesso("erro", "o ssh-keygen não gerou a chave deste computador")); de_novo(); return; }
        r = await pedirAcessoMaquina(alias, pub, nomeDoApp);
        e = r !== null && r.status === 200 ? lerEstadoDoAcesso(r.corpo) : null;
        if (e === null) { diz(textoDoAcesso("erro", r === null ? "sem sessão" : `a conta respondeu ${r.status}`)); de_novo(); return; }
        log(`[acesso] ${alias}: pedido enviado (${e.estado})`);
      }
      const passo = passoDoAcesso(e);
      if (passo === "parar") { diz(textoDoAcesso(e)); return; }
      if (passo !== "gravar" || e.estado !== "pronto") { diz(textoDoAcesso(e)); de_novo(); return; }
      gravarAlias(n, e, nomeDoApp);
      setBackendPortForHost(alias, e.portaBackend);
      const id = await runSsh(alias, "id -u", 30_000);
      if (id.code !== 0) { diz(textoDoAcesso("erro", "a máquina ainda não aceitou a chave deste computador")); de_novo(); return; }
      log(`[acesso] ${alias}: pronto como ${e.usuario}; instalando o meu-bot na box`);
      instalando = true;
      if (!parado) v.aoInstalar("claude");
      diz(textoDoAcesso("instalando", "Claude Code"));
      const cc = await installClaudeCode(alias, linha);
      if (!cc.ok) log(`[acesso] ${alias}: o Claude Code não instalou (${cc.log.slice(-1)[0] ?? "?"}); segue para o backend`);
      if (!parado) v.aoInstalar("backend");
      diz(textoDoAcesso("instalando", "backend"));
      const be = await installBackend(alias, e.portaBackend, linha);
      if (!be.ok) { diz(textoDoAcesso("erro", `o backend não instalou: ${be.log.slice(-1)[0] ?? "?"}`)); de_novo(); return; }
      log(`[acesso] ${alias}: backend instalado na porta ${e.portaBackend}; abrindo`);
      reavaliar = true;
    } catch (err) {
      diz(textoDoAcesso("erro", err instanceof Error ? err.message : String(err)));
      de_novo();
    } finally {
      ocupado = false;
      // Sempre, mesmo com a vigilância parada: senão a barra ficaria presa na tela.
      if (instalando) { instalando = false; v.aoInstalar(null); }
    }
    if (reavaliar && !parado) v.aoReavaliar();
  };
  void rodada();
}
