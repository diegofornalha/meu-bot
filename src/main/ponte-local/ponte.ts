/**
 * Ponte local, os efeitos (a parte pura é ponte-core.ts): guardar a pasta escolhida, gerar a chave de host, gravar os
 * arquivos da ponte nos dados do app, rodar o autoteste, subir o sshd do usuário (pela vigia), pedir o `ssh -R` ao
 * túnel da máquina (chave "ponte"), deixar na máquina a chave do agente e o ponte.json, e derrubar tudo: ao desligar,
 * ao fechar a janela da máquina e ao sair do app. Uma ponte por app, para a máquina fixa dele (`maquinaFixa`).
 *
 * Só com `caps.ponteLocal` (a ficha pede; macOS e Windows). O servidor local muda com o sistema: no Mac, um sshd do
 * usuário preso pelo sandbox-exec (ponte-core.ts); no Windows, o sshd de uma distro WSL só da ponte
 * (ponte-windows.ts). O resto (a máquina, o túnel de volta, o estado) é o mesmo. Nada aqui pede senha de administrador
 * nem mexe em ~/.ssh.
 */
import { app, dialog, shell, type BrowserWindow } from "electron";
import { execFile, spawn, spawnSync, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { caps } from "../app/variant";
import { sendToHost } from "../app/windows";
import { execNaMaquina, log, onReverseState, onTunnelState, setReverseWanted } from "../maquina/tunnel";
import { AVISO_ACESSO_COMPLETO, AVISO_DA_PONTE, PONTE_INDISPONIVEL, TITULO_ACESSO_COMPLETO, type PonteErro, type PonteEstado } from "../../shared/ponte-local";
import { faxinarWindows, subirPonteWindows } from "./ponte-windows";
import { conferirPastaWindows } from "./ponte-windows-core";
import { ancestrais, caminhosDaPonte, comandoAutoteste, comandoGravarRemoto, filaDoUltimo, comandoPrepararRemoto, conferirPasta, faxinaSh, involucroSh, lerAutoteste, lerGuardada, lerPreparoRemoto, lerPublica, linhaAuthorizedKeys, linhaKnownHosts, pastaProtegida, perfilSandbox, ponteRemota, sshdConfig, vigiaSh, type Acesso, type CaminhosDaPonte, type PonteGuardada, type PontePlano } from "./ponte-core";

const CHAVE = "ponte";
const WIN = process.platform === "win32";
/** O caminho real da pasta (no Windows, o nativo: com a letra do disco e as maiúsculas de verdade). */
const caminhoReal = (p: string): string => (WIN ? fs.realpathSync.native(p) : fs.realpathSync(p));
const conferirAqui = (real: string): { ok: true } | { ok: false; motivo: string } => (WIN ? conferirPastaWindows(real, { home: os.homedir(), dadosDoApp: dadosDoApp() }) : conferirPasta(real, { home: os.homedir(), dadosDoApp: dadosDoApp() }));
const dadosDoApp = (): string => app.getPath("userData");
const caminhos = (): CaminhosDaPonte => caminhosDaPonte(path.join(dadosDoApp(), "ponte-local"));
const registro = (linha: string): void => log(`[ponte] ${linha}`);

// ---- a escolha guardada
function guardada(): PonteGuardada {
  try { return lerGuardada(JSON.parse(fs.readFileSync(caminhos().estado, "utf8")), WIN); } catch { return lerGuardada(null, WIN); }
}
function guardar(g: PonteGuardada): void {
  const c = caminhos();
  fs.mkdirSync(c.base, { recursive: true, mode: 0o700 });
  fs.writeFileSync(c.estado, `${JSON.stringify(g, null, 2)}\n`, { mode: 0o600 });
}

// ---- estado vivo (uma ponte por app)
interface Viva {
  host: string;
  /** O processo que segura o servidor local: a vigia (Mac) ou o wsl.exe guardião (Windows). */
  vigia: ChildProcess | null;
  /** A chave de host do servidor local (vai para o known_hosts da máquina). */
  chaveHostPub: string;
  /** Com que usuário e em que pasta o agente entra, como o servidor local os vê (no Windows, os do Linux da ponte). */
  usuario: string;
  pastaRemota: string;
  /** O sshd local está de pé e passou no autoteste. */
  localDePe: boolean;
  /** Porta em 127.0.0.1 da máquina que chega ao sshd (o `-R`); null = o túnel de volta não está de pé. */
  portaRemota: number | null;
  /** Home do usuário Linux da janela e a pública da chave do agente (nasceu lá). */
  remoto: { home: string; publica: string } | null;
  plano: PontePlano;
}
let viva: Viva | null = null;
let fase: PonteEstado["fase"] = "desligada";
let detalhe = "";
let erro: PonteErro | null = null;
let linksDuros: number | null = null;
let ocupada: Promise<unknown> | null = null;
/** Máquina da última janela que perguntou: é para ela que o estado é avisado mesmo sem ponte viva. */
let ultimoHost: string | null = null;
/** Sobe a cada desligar/derrubar: um "ligar" em andamento percebe que foi atropelado e para sem subir nada. */
let geracao = 0;

function estado(): PonteEstado {
  const c = caps();
  if (!c.ponteLocalPedida) return PONTE_INDISPONIVEL;
  if (!c.ponteLocal) return { ...PONTE_INDISPONIVEL, soNoMac: true };
  const g = guardada();
  return { disponivel: true, soNoMac: false, pasta: g.pasta, fase, detalhe, erro, linksDuros, acesso: g.acesso };
}
/** Quem quer saber quando uma subida termina (ligou ou não ligou): o diagnóstico manda o retrato nessa hora. */
const aoFimDaSubida = new Set<() => void>();
export function aoFimDaSubidaDaPonte(cb: () => void): () => void { aoFimDaSubida.add(cb); return () => aoFimDaSubida.delete(cb); }
let faseAvisada: PonteEstado["fase"] = fase;
function avisar(): void {
  const host = viva?.host ?? ultimoHost;
  if (host !== null) sendToHost(host, "ponte:estado", estado());
  const antes = faseAvisada;
  faseAvisada = fase;
  if (antes === "subindo" && (fase === "ligada" || fase === "erro")) for (const cb of aoFimDaSubida) { try { cb(); } catch { /* quem ouve não derruba a ponte */ } }
}
/** O retrato da ponte para o diagnóstico; null = este app não tem a ponte neste sistema. */
export function ponteParaDiagnostico(): { fase: PonteEstado["fase"]; acesso: Acesso; pasta: boolean; detalhe: string; erro: string | null } | null {
  const e = estado();
  if (!e.disponivel) return null;
  return { fase: e.fase, acesso: e.acesso, pasta: e.pasta !== null, detalhe: e.detalhe, erro: e.erro === null ? null : e.erro.motivo };
}
function passo(texto: string): void { fase = "subindo"; detalhe = texto; erro = null; avisar(); }
function falhar(e: PonteErro): void { fase = "erro"; detalhe = ""; erro = e; registro(`não ligou: ${e.motivo}`); avisar(); }

const portaAberta = (porta: number): Promise<boolean> => new Promise((resolve) => {
  const s = net.connect({ port: porta, host: "127.0.0.1" });
  s.once("connect", () => { s.destroy(); resolve(true); });
  s.once("error", () => resolve(false));
  s.setTimeout(800, () => { s.destroy(); resolve(false); });
});
const portaLivre = (): Promise<number> => new Promise((resolve, reject) => {
  const srv = net.createServer();
  srv.once("error", reject);
  srv.listen(0, "127.0.0.1", () => { const a = srv.address(); srv.close(() => (typeof a === "object" && a !== null ? resolve(a.port) : reject(new Error("sem porta livre")))); });
});
const rodar = (cmd: string, args: string[], opts: { env?: NodeJS.ProcessEnv; prazoMs: number }): Promise<{ codigo: number | null; stdout: string; stderr: string }> => new Promise((resolve) => {
  execFile(cmd, args, { env: opts.env, timeout: opts.prazoMs, encoding: "utf8", maxBuffer: 1024 * 1024 }, (e, stdout, stderr) => {
    const codigo = e === null ? 0 : typeof (e as { code?: unknown }).code === "number" ? (e as { code: number }).code : null;
    resolve({ codigo, stdout, stderr });
  });
});

/** Quantos arquivos da pasta têm link duro (outro nome, talvez fora dela). Limitado em profundidade e tempo: é só um aviso. */
async function contarLinksDuros(pasta: string): Promise<number | null> {
  if (WIN) return null;
  const r = await rodar("/usr/bin/find", [pasta, "-xdev", "-maxdepth", "6", "-type", "f", "-links", "+1"], { prazoMs: 8000 });
  if (r.codigo === null) return null;
  return r.stdout.split("\n").filter((l) => l !== "").length;
}

/** Faxina agora (síncrona, rápida): derruba o sshd da ponte, as sessões e o que sobrou marcado. Serve sem ponte viva. */
function faxinar(): void {
  if (WIN) { faxinarWindows(); return; }
  const c = caminhos();
  if (!fs.existsSync(c.faxina)) return;
  const r = spawnSync("/bin/bash", [c.faxina], { encoding: "utf8", timeout: 15_000 });
  const dito = (r.stdout ?? "").trim();
  if (dito !== "") registro(`faxina: ${dito.replace(/\n/g, "; ")}`);
}

function gravarArquivos(plano: PontePlano, publicaDaMaquina: string): void {
  const c = plano.caminhos;
  for (const d of [c.base, c.chaves, c.casa, c.tmp, c.run, c.logs]) { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); fs.chmodSync(d, 0o700); }
  fs.writeFileSync(c.authorizedKeys, linhaAuthorizedKeys(publicaDaMaquina), { mode: 0o600 }); fs.chmodSync(c.authorizedKeys, 0o600);
  fs.writeFileSync(c.sshdConfig, sshdConfig(plano), { mode: 0o600 });
  fs.writeFileSync(c.perfil, perfilSandbox(ancestrais(plano.pasta).length), { mode: 0o600 });
  for (const [arquivo, texto] of [[c.involucro, involucroSh(plano)], [c.vigia, vigiaSh(c, plano.acesso)], [c.faxina, faxinaSh(c)]] as const) { fs.writeFileSync(arquivo, texto, { mode: 0o700 }); fs.chmodSync(arquivo, 0o700); }
  // O log do sshd não cresce para sempre: recomeça a cada subida quando passa de 1 MB.
  try { if (fs.statSync(c.logSshd).size > 1024 * 1024) fs.truncateSync(c.logSshd); } catch { /* ainda não existe */ }
}

async function chaveDeHost(c: CaminhosDaPonte): Promise<string> {
  fs.mkdirSync(c.chaves, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(c.chaveHost) || !fs.existsSync(c.chaveHostPub)) {
    for (const f of [c.chaveHost, c.chaveHostPub]) fs.rmSync(f, { force: true });
    const r = await rodar("/usr/bin/ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "meu-bot-ponte-local-host", "-f", c.chaveHost], { prazoMs: 15_000 });
    if (r.codigo !== 0) throw new Error(`não consegui gerar a chave da ponte: ${r.stderr.trim().slice(0, 200)}`);
  }
  fs.chmodSync(c.chaveHost, 0o600);
  const pub = fs.readFileSync(c.chaveHostPub, "utf8");
  if (lerPublica(pub) === null) throw new Error("a chave da ponte neste computador está corrompida");
  return pub;
}

/**
 * Autoteste pelo próprio invólucro, antes de subir o sshd. Nível "pasta": fora da pasta nada passa, dentro passa, e a
 * marca não muda. Nível "completo": a sessão abre na pasta e grava nela. Nos dois, o invólucro tem de ter rodado no
 * nível que a pessoa escolheu.
 */
async function autoteste(plano: PontePlano): Promise<PonteErro | null> {
  const c = plano.caminhos;
  const id = crypto.randomBytes(8).toString("hex");
  const iscas = { lerFora: path.join(c.run, `isca-${id}`), segredo: crypto.randomBytes(12).toString("hex"), listarFora: os.homedir(), escreverFora: path.join(c.run, `fora-${id}`), escreverDentro: path.join(plano.pasta, `.meu-bot-ponte-teste-${id}`) };
  fs.writeFileSync(iscas.lerFora, `${iscas.segredo}\n`, { mode: 0o600 });
  try {
    const r = await rodar("/bin/bash", [c.involucro], { env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", SSH_ORIGINAL_COMMAND: comandoAutoteste(iscas, plano.acesso) }, prazoMs: 30_000 });
    const lido = lerAutoteste({ codigo: r.codigo, stdout: r.stdout, stderr: r.stderr, escreverForaExiste: fs.existsSync(iscas.escreverFora) }, pastaProtegida(plano.pasta, os.homedir()), plano.acesso);
    if (lido.ok) return null;
    registro(`autoteste falhou (saída ${String(r.codigo)}): ${r.stdout.replace(/\n/g, " | ").slice(0, 300)} ${r.stderr.trim().slice(0, 200)}`);
    return { motivo: lido.motivo, oQueFazer: lido.oQueFazer, tcc: lido.tcc };
  } finally {
    for (const f of [iscas.lerFora, iscas.escreverFora, iscas.escreverDentro]) fs.rmSync(f, { force: true });
  }
}

/**
 * Deixa na máquina o known_hosts e o ponte.json (o agente lê de lá onde conectar). Melhor esforço. Uma gravação por
 * vez, e a que esperava dá lugar à mais nova (`filaDoUltimo`): o estado é lido na hora de gravar, então fica o do fim.
 */
const filaDeGravacao = filaDoUltimo<{ v: Viva; ligada: boolean }>(({ v, ligada }) => gravarAgora(v, ligada));
const gravarNaMaquina = (v: Viva, ligada: boolean): Promise<void> => filaDeGravacao({ v, ligada });
async function gravarAgora(v: Viva, ligada: boolean): Promise<void> {
  if (v.remoto === null) return;
  const est = ponteRemota({ homeRemota: v.remoto.home, ligada, portaRemota: v.portaRemota, usuario: v.usuario, pasta: v.pastaRemota, acesso: v.plano.acesso ?? "pasta", app: caps().nome, agora: new Date(), sistema: WIN ? "windows" : "macos", pastaNoComputador: v.plano.pasta });
  const kh = est.ligada && est.porta !== null ? linhaKnownHosts(est.porta, v.chaveHostPub) : null;
  const r = await execNaMaquina(v.host, comandoGravarRemoto(est, kh), 15_000).catch((e: unknown) => ({ code: null, stdout: "", stderr: String(e) }));
  if (r.code !== 0) registro(`não gravei o estado na máquina (${String(r.code)}): ${r.stderr.trim().slice(0, 200)}`);
  else registro(`estado na máquina: ${est.ligada ? `ligada em ${String(est.endereco)}` : "desligada"}, acesso ${est.acesso}`);
}

// O túnel de volta subiu, caiu ou trocou de porta: o estado na máquina e a linha da lateral acompanham.
onReverseState((host, chave, state, port) => {
  const v = viva;
  if (chave !== CHAVE || v === null || v.host !== host || !v.localDePe) return;
  if (state === "up" && port !== null) {
    v.portaRemota = port;
    void gravarNaMaquina(v, true).then(() => { if (viva === v && v.portaRemota === port) { fase = "ligada"; detalhe = ""; erro = null; avisar(); } });
    return;
  }
  v.portaRemota = null;
  if (fase === "ligada" || fase === "subindo") passo(state === "connecting" ? "Conectando este computador à máquina…" : "Esperando a conexão com a máquina voltar…");
});
// A janela da máquina fechou (ou o túnel dela foi desmontado): a ponte cai junto, sem esquecer a escolha.
onTunnelState((host, s) => { if (s === "idle" && viva !== null && viva.host === host) derrubar("a conexão com a máquina fechou", false); });

/**
 * Derruba o sshd, o túnel de volta e o que sobrou rodando. Não mexe na escolha guardada. `dizerNaMaquina`: marca
 * "desligada" no ponte.json de lá; não quando o túnel da máquina já fechou (reabriria a conexão só para isso).
 */
function derrubar(porque: string, dizerNaMaquina = true): void {
  const v = viva;
  viva = null;
  geracao += 1;
  if (v !== null) { setReverseWanted(v.host, null, { chave: CHAVE }); registro(`derrubando (${porque})`); }
  faxinar();
  if (v !== null && v.remoto !== null && dizerNaMaquina) { v.portaRemota = null; void gravarNaMaquina(v, false); }
  if (fase !== "erro") { fase = "desligada"; detalhe = ""; }
  avisar();
}

/** O que uma subida do servidor local entrega (o processo que o segura, a chave de host, usuário e pasta do agente). */
type Subida = { processo: ChildProcess; chaveHostPub: string; usuario: string; pastaRemota: string };

/** Mac: grava os arquivos, roda o autoteste pelo invólucro, confere o sshd_config e solta a vigia (que sobe o sshd). */
async function subirMac(plano: PontePlano, publicaDaMaquina: string, atropelado: () => boolean): Promise<Subida | PonteErro | null> {
  const c = plano.caminhos;
  const pub = await chaveDeHost(c);
  gravarArquivos(plano, publicaDaMaquina);
  fs.writeFileSync(c.desde, `${Math.floor(Date.now() / 1000)}\n`);
  passo(plano.acesso === "completo" ? "Testando a sessão de acesso completo…" : "Testando o isolamento da pasta…");
  const furo = await autoteste(plano);
  if (atropelado()) return null;
  if (furo !== null) return furo;
  const conferido = await rodar("/usr/sbin/sshd", ["-t", "-f", c.sshdConfig], { prazoMs: 15_000 });
  if (atropelado()) return null;
  if (conferido.codigo !== 0) return { motivo: `O serviço da ponte não aceitou a configuração: ${conferido.stderr.trim().split("\n").pop()?.slice(0, 200) ?? "sem detalhes"}`, oQueFazer: "Avise o suporte; a ponte fica desligada.", tcc: false };
  passo("Subindo a ponte neste computador…");
  // A vigia sobe o sshd e o derruba (com tudo o que nasceu dele) quando este processo some, mesmo numa queda brusca.
  // Solta (detached): não morre junto com o app, que é justamente quando ela tem de trabalhar.
  const vigia = spawn("/bin/bash", [c.vigia, String(process.pid)], { detached: true, stdio: "ignore" });
  vigia.unref();
  return { processo: vigia, chaveHostPub: pub, usuario: plano.usuario, pastaRemota: plano.pasta };
}

/** Windows: a distro WSL da ponte (ponte-windows.ts) prepara, sobe o sshd e se testa. */
function subirWindows(plano: PontePlano, publicaDaMaquina: string, atropelado: () => boolean): Promise<Subida | PonteErro | null> {
  return subirPonteWindows({ pastaWindows: plano.pasta, acesso: plano.acesso ?? "pasta", porta: plano.porta, publicaDaMaquina }, passo, atropelado);
}

async function ligar(host: string): Promise<void> {
  const c = caminhos();
  const g = guardada();
  if (g.pasta === null) { falhar({ motivo: "Nenhuma pasta foi escolhida.", oQueFazer: 'Escolha a pasta pelo botão "escolher…".', tcc: false }); return; }
  if (viva !== null) derrubar("ligando de novo");
  const minha = ++geracao;
  const atropelado = (): boolean => minha !== geracao;
  erro = null;
  passo("Conferindo a pasta…");
  let real: string;
  try { real = caminhoReal(g.pasta); } catch { falhar({ motivo: WIN ? "A pasta escolhida não existe mais." : "A pasta escolhida não existe mais (ou o macOS não deixou o app chegar até ela).", oQueFazer: 'Escolha a pasta de novo pelo botão "Escolher pasta".', tcc: !WIN && pastaProtegida(g.pasta, os.homedir()) !== null }); return; }
  const conf = real !== g.pasta ? { ok: false as const, motivo: "A pasta escolhida mudou de lugar desde que você a escolheu." } : conferirAqui(real);
  if (!conf.ok) { falhar({ motivo: conf.motivo, oQueFazer: 'Escolha a pasta de novo pelo botão "Escolher pasta".', tcc: false }); return; }
  try {
    faxinar(); // sobra de outra vida do app (queda brusca): limpa antes de subir de novo
    if (!WIN) await chaveDeHost(c);
    if (atropelado()) return;
    passo("Preparando a chave na máquina…");
    const prep = await execNaMaquina(host, comandoPrepararRemoto(), 30_000);
    if (atropelado()) return;
    const remoto = prep.code === 0 ? lerPreparoRemoto(prep.stdout) : null;
    if (remoto === null) { falhar({ motivo: `Não consegui preparar a chave do Claude na máquina${prep.stderr.trim() === "" ? "." : `: ${prep.stderr.trim().split("\n").pop()?.slice(0, 160) ?? ""}`}`, oQueFazer: "Confira se a máquina está conectada (a conversa responde?) e clique em ligar de novo.", tcc: false }); return; }
    const porta = g.porta !== null && !(await portaAberta(g.porta)) ? g.porta : await portaLivre();
    // Um "desligar" no meio já gravou a escolha nova: para aqui, e a porta entra por cima do que está guardado agora.
    if (atropelado()) return;
    if (porta !== g.porta) guardar({ ...guardada(), porta });
    // O nível vale o que está guardado AGORA e fica escrito nos arquivos desta subida: trocar de nível é subir de novo.
    const plano: PontePlano = { caminhos: c, pasta: real, porta, usuario: os.userInfo().username, acesso: guardada().acesso };
    const subida = WIN ? await subirWindows(plano, remoto.publica, atropelado) : await subirMac(plano, remoto.publica, atropelado);
    if (subida === null) { faxinar(); return; }
    if ("motivo" in subida) { faxinar(); falhar(subida); return; }
    const v: Viva = { host, vigia: subida.processo, chaveHostPub: subida.chaveHostPub, usuario: subida.usuario, pastaRemota: subida.pastaRemota, localDePe: false, portaRemota: null, remoto, plano };
    viva = v;
    subida.processo.once("exit", () => {
      if (viva !== v) return;
      registro("o sshd da ponte caiu");
      derrubar("o serviço caiu");
      falhar({ motivo: "A ponte caiu neste computador.", oQueFazer: "Clique em ligar de novo.", tcc: false });
    });
    let dePe = false;
    // No Windows a porta do sshd da distro chega pelo localhost do WSL, que pode levar alguns segundos a mais.
    for (let i = 0; i < (WIN ? 100 : 40) && viva === v && !dePe; i++) { dePe = await portaAberta(porta); if (!dePe) await new Promise((r) => setTimeout(r, 150)); }
    if (viva !== v) return; // desligaram (ou caiu) no meio
    if (!dePe) {
      const ultimo = WIN ? "" : (() => { try { return fs.readFileSync(c.logSshd, "utf8").trim().split("\n").pop() ?? ""; } catch { return ""; } })();
      derrubar("o sshd não abriu a porta");
      falhar({ motivo: `O serviço da ponte não subiu neste computador${ultimo === "" ? "." : `: ${ultimo.slice(0, 200)}`}`, oQueFazer: "Clique em ligar de novo. Se repetir, avise o suporte.", tcc: false });
      return;
    }
    v.localDePe = true;
    registro(`sshd da ponte em 127.0.0.1:${porta}, pasta ${real}${WIN ? ` (no Linux da ponte: ${v.pastaRemota})` : ""}, acesso ${plano.acesso ?? "pasta"}${plano.acesso === "completo" ? " (SEM isolamento: comandos com os poderes do usuário)" : ""}`);
    passo("Conectando este computador à máquina…");
    setReverseWanted(host, { porta }, { chave: CHAVE });
    void contarLinksDuros(real).then((n) => { linksDuros = n; avisar(); });
  } catch (e) {
    if (atropelado()) return;
    derrubar("erro ao ligar");
    falhar({ motivo: `Não consegui ligar a ponte: ${e instanceof Error ? e.message : String(e)}`, oQueFazer: "Clique em ligar de novo. Se repetir, avise o suporte.", tcc: false });
  }
}

/** Uma operação de cada vez (ligar e desligar não se atropelam). */
function emFila<T>(fn: () => Promise<T>): Promise<T> {
  const anterior = ocupada ?? Promise.resolve();
  const p = anterior.catch(() => undefined).then(fn);
  ocupada = p.finally(() => { if (ocupada === p) ocupada = null; });
  return p;
}

const maquinaDaPonte = (host: string): boolean => caps().ponteLocal && caps().maquinaFixa === host;

/** O estado agora. Com `religar`, se a pessoa deixou a ponte ligada e ela não está de pé, sobe de novo (a janela pergunta ao abrir). */
export function ponteEstado(host: string, religar: boolean): PonteEstado {
  if (!maquinaDaPonte(host)) return estado();
  ultimoHost = host;
  if (religar && viva === null && fase === "desligada" && ocupada === null && guardada().ligada) void emFila(() => ligar(host));
  return estado();
}

/** Liga (e lembra): testa o isolamento, sobe o sshd e pede o túnel de volta. O andamento chega em ponte:estado. */
export async function ponteLigar(host: string): Promise<PonteEstado> {
  if (!maquinaDaPonte(host)) throw new Error("este app não tem a ponte para este computador");
  ultimoHost = host;
  const g = guardada();
  if (g.pasta !== null) guardar({ ...g, ligada: true });
  await emFila(() => ligar(host));
  return estado();
}

/** Desliga (e lembra): derruba o sshd e o túnel na hora e mata o que sobrou. */
export async function ponteDesligar(host: string): Promise<PonteEstado> {
  if (!maquinaDaPonte(host)) throw new Error("este app não tem a ponte para este computador");
  ultimoHost = host;
  guardar({ ...guardada(), ligada: false });
  // Não espera a fila: desligar é para já, mesmo com um ligar no meio (ele percebe que `viva` mudou e para).
  erro = null; fase = "desligada";
  derrubar("a pessoa desligou");
  return estado();
}

/**
 * A pessoa escolhe a pasta (janela do sistema). Recusa as perigosas com o motivo; trocar de pasta desliga a ponte.
 * Antes de valer, confirma com o texto do que a ponte permite.
 */
export async function ponteEscolherPasta(win: BrowserWindow, host: string): Promise<{ estado: PonteEstado; recusa: string | null }> {
  if (!maquinaDaPonte(host)) throw new Error("este app não tem a ponte para este computador");
  ultimoHost = host;
  const g = guardada();
  const r = await dialog.showOpenDialog(win, { title: "Pasta em que o Claude vai trabalhar", message: "Escolha a pasta deste computador em que o Claude vai trabalhar. Ele só alcança essa pasta.", buttonLabel: "Usar esta pasta", defaultPath: g.pasta ?? os.homedir(), properties: ["openDirectory", "createDirectory"] });
  const escolhida = r.canceled ? undefined : r.filePaths[0];
  if (escolhida === undefined) return { estado: estado(), recusa: null };
  let real: string;
  try { real = caminhoReal(escolhida); } catch { return { estado: estado(), recusa: "Não consegui abrir essa pasta." }; }
  const conf = conferirAqui(real);
  if (!conf.ok) { registro(`pasta recusada: ${conf.motivo}`); return { estado: estado(), recusa: conf.motivo }; }
  const links = await contarLinksDuros(real);
  const aviso = links !== null && links > 0 ? `${AVISO_DA_PONTE}\n\nNesta pasta ${links === 1 ? "há 1 arquivo" : `há ${links} arquivos`} com link duro: o Claude alcança ${links === 1 ? "esse arquivo" : "esses arquivos"} também pelo outro nome ${links === 1 ? "dele" : "deles"}.` : AVISO_DA_PONTE;
  const ok = await dialog.showMessageBox(win, { type: "warning", buttons: ["Usar esta pasta", "Cancelar"], defaultId: 1, cancelId: 1, message: `O Claude vai poder mexer em tudo o que está em "${path.basename(real)}"`, detail: `${real}\n\n${aviso}` });
  if (ok.response !== 0) return { estado: estado(), recusa: null };
  fase = "desligada"; derrubar("a pasta mudou");
  erro = null; fase = "desligada"; detalhe = ""; linksDuros = links;
  // Pasta nova volta para "só a pasta": a confirmação que a pessoa acabou de ler promete esse limite.
  guardar({ pasta: real, porta: g.porta, ligada: false, acesso: "pasta" });
  registro(`pasta escolhida: ${real}`);
  avisar();
  return { estado: estado(), recusa: null };
}

/**
 * Troca o nível de acesso. "completo" pede confirmação numa janela do sistema (o botão padrão é Cancelar). Com a ponte
 * de pé (ou subindo), ela é derrubada e sobe de novo no nível novo: as sessões abertas caem, e nenhuma sessão que
 * nasceu confinada passa a rodar livre (nem o contrário) sem reconectar. Desligada, só guarda a escolha.
 */
export async function ponteDefinirAcesso(win: BrowserWindow | null, host: string, nivel: Acesso): Promise<PonteEstado> {
  if (!maquinaDaPonte(host)) throw new Error("este app não tem a ponte para este computador");
  ultimoHost = host;
  const g = guardada();
  if (g.pasta === null || g.acesso === nivel) return estado();
  if (nivel === "completo") {
    const opcoes = { type: "warning" as const, buttons: ["Dar acesso completo", "Cancelar"], defaultId: 1, cancelId: 1, message: TITULO_ACESSO_COMPLETO, detail: AVISO_ACESSO_COMPLETO };
    const ok = win === null ? await dialog.showMessageBox(opcoes) : await dialog.showMessageBox(win, opcoes);
    if (ok.response !== 0) return estado();
  }
  const dePe = viva !== null || fase === "subindo";
  guardar({ ...guardada(), acesso: nivel });
  registro(`acesso: a pessoa escolheu "${nivel === "completo" ? "acesso completo" : "só a pasta"}"${dePe ? "; a ponte cai e sobe de novo" : ""}`);
  if (dePe) {
    erro = null; fase = "desligada";
    derrubar("o nível de acesso mudou");
    await emFila(() => ligar(host));
  } else avisar();
  return estado();
}

/** Privacidade e Segurança › Arquivos e Pastas (onde a pessoa libera o app para a Mesa, Documentos…). */
export const ponteAbrirAjustes = (): Promise<void> => shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders");

/** O app está saindo (ou vai relançar): a ponte cai agora. A escolha "ligada" fica, e a próxima janela religa. */
export function ponteEncerrar(): void {
  if (!caps().ponteLocal) return;
  fase = "desligada";
  derrubar("o app está fechando", false);
}

/** Ao abrir o app: se sobrou sshd ou processo de uma vida anterior (queda brusca sem a vigia), limpa. */
export function ponteArranque(): void {
  if (!caps().ponteLocal) return;
  // Windows: a distro da ponte pode ter ficado de pé de outra abertura (queda brusca); parar é barato e zera tudo.
  if (WIN) { try { if (guardada().pasta !== null) faxinarWindows(); } catch (e) { registro(`arranque: ${e instanceof Error ? e.message : String(e)}`); } return; }
  try { const c = caminhos(); if (fs.existsSync(c.pid) || fs.existsSync(c.desde)) { registro("sobra de outra abertura: faxina"); faxinar(); } } catch (e) { registro(`arranque: ${e instanceof Error ? e.message : String(e)}`); }
}
