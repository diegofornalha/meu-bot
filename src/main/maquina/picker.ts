/**
 * Seletor de máquinas: a janela que abre o app ("abrir o meu-bot em…"). Sonda todos os hosts em paralelo
 * (com cache curto para reabrir instantâneo) e abre a janela principal do escolhido. O que muda por variante
 * vem de uma PickerSource: no meu-bot normal (clientPickerSource, aqui) a lista é `local` + hosts do
 * ~/.ssh/config, com instalar o backend, sincronizar o ~/.ssh/config, renomear e remover; no meu-bot-admin
 * (admin/picker-source.ts) a lista são as pessoas do suporte. Os handlers comuns ficam em initPicker.
 */
import { molduraDoApp, registrarMoldura } from "../app/moldura";
import { caps } from "../app/variant";
import { anunciaTesteDoPro } from "../app/variant-core";
import { modoGratisLocal } from "../agente/ollamaLocal";
import type { MainEventChannel, MainEvents } from "../../shared/ipc";
import { atualizarConta, contaEntrada, contaView, papelConfirmado } from "../conta/conta";
import { assinarProduto } from "../modulos/modulos-assinar";
import { pararAcessoFixa, vigiarAcessoFixa } from "./acesso-fixa";
import { ofertaDoAcesso, recusaReabrirPagamento, type OfertaNaTela, acessoDoApp, avisoDoAcesso, pagamentoNaoAbriu, papelParaGestao, passoDoPagamento, type ContaParaAcesso } from "../conta/conta-core";
import { readPlanoEmVigorSsh } from "../licenca/licenca-maquina";
import { deveAtualizar, precisaAtualizarBackend } from "../atualizacao/updater-core";
import { app, BrowserWindow, screen, shell } from "electron";
import path from "node:path";
import type { HostProbe, InstallBackendResult, PickerInit, PlanName } from "../../shared/ipc";
import { approveTailscaleCheck, bundledBackendVersion, bundledCrmVersion, bundledGuardaVersion, bundledHermesPausaVersion, installAudio, installHermesPausa, installBackend, installClaudeCode, installCrm, installGuarda, installStatusLine, probeHost } from "./hostProbe";
import { portaParaInstalar } from "./porta-backend-core";
import { isSupportAlias } from "../suporte/support-code";
import { LOCAL_HOST } from "./localBackend";
import { hostPadrao } from "./host-padrao-core";
import { aberturaSoEsteMac, hostsDoSeletor as hostsSoEsteMac, type AberturaSoEsteMac } from "./so-este-mac-core";
import { aberturaDireta, sondagemPermiteAbrir, ESPERA_DA_SONDAGEM_MS } from "./abertura-direta-core";
import { runSsh } from "../whatsapp/whatsapp";
import { showRelief } from "../app/relief";
import { openGrokbotReset } from "../app/grokbot";
import { clearTailscaleCredential, saveTailscaleCredential, tailscaleCredentialState } from "../app/secrets";
import { disableSshCheck } from "./tailscale";
import { exigeCap, handleClient, handleShared, onShared } from "../ipc/registry";
import { instalarPrerequisitosMac } from "./prerequisitos-mac";
import { SEM_CAPACIDADE_MSG } from "../ipc/ipc-policy";
import { log } from "./backend";
import { resumoDoInstalador } from "./backend-bundle-core";
import { evento } from "../app/depuracao";
import { atualizarModulos, temModulos } from "../modulos/modulos";
import { settingsView, getBackendPort, getHostNames, getLastHost, getInstagramavel, getOpenDirect, isOnboardingDone, isPodHost, isValidHost, setBackendPortForHost, setHostName, setLastHost, setInstagramavel, setOnboardingDone, setOpenDirect, setPodHost, setApelidoMaquina } from "../app/settings";
import { isPort } from "../app/settings-normalize";
import { closeTunnel } from "./tunnel";
import { listSshHosts, sshEnderecos } from "./sshConfig";
import { fumacaLigada } from "../app/fumaca";
import { removeHostFromSshConfig, syncSshConfig } from "./sshSync";
import {
  createReliefShortcut, createShortcut, hasReliefShortcut, hasShortcut, removeReliefShortcut, removeShortcut, shortcutEmoji,
} from "../app/shortcuts";
import { backgroundColor, broadcast, LARGURA_PADRAO_JANELA, openMainWindow, sendWhenLoaded, windowForHost, type OpenOrigin } from "../app/windows";
import { posicaoNoCanto } from "../app/janela-core";
import { seletorPodeAbrir, seletorRecemAberto, suprimirSeletorAte } from "./seletor-notificacao-core";
import { hostIsLocalAddr } from "../app/net";
import { aliasWsl, aoProgressoWsl, ehHostWsl, estadoView as wslEstadoView, iniciarWsl, prepararWsl } from "./wsl";

/** URLs que o seletor pode pedir para abrir: lista fechada, nunca URL livre do renderer. */
const KNOWN_URLS: Record<string, string> = { "tailscale-keys": "https://login.tailscale.com/admin/settings/keys" };

/** O que o seletor usa de dentro, oferecido aos handlers de cada variante. */
export interface PickerIpcContext {
  /** O pedido veio da janela do seletor? */
  fromPicker(event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent): boolean;
  /** `payload.host` validado. */
  hostArg(payload: unknown): string;
  /** A próxima sondagem desse host precisa ser nova. */
  forgetProbe(host: string): void;
  /** Linha de progresso de uma instalação, para a lista do seletor. */
  progress(host: string, line: string): void;
  /** Linha de progresso de um job sem host na lista ainda ("Nova VPS" do admin), para a janela do seletor. */
  progressoLivre(line: string): void;
  closePicker(): void;
}

/** O que muda no seletor por variante. */
export interface PickerSource {
  title: string;
  /** Os hosts da lista. */
  hosts(): string[];
  /** meu-bot-admin: as pessoas; null no meu-bot normal. */
  support(): PickerInit["support"];
  /** O host que "Abrir" abre de fato (o admin troca "local" pelo alias de suporte deste Mac); sem isso, o próprio. */
  abrirComo?(host: string): Promise<string>;
  /** Handlers só desta variante (os comuns ficam em initPicker). */
  registerIpc(ctx: PickerIpcContext): void;
}

let source: PickerSource | null = null;
let pickerWin: BrowserWindow | null = null;
let lastError: string | null = null;
/** A instalação automática da máquina fixa em andamento (prepararMaquinaFixa): vai no payload para a barra de progresso. */
let instalandoAuto: PickerInit["instalando"] = null;
let preselectOverride: string | null = null;
/** Quando o seletor foi mostrado pela última vez e até quando o `activate` não deve abri-lo (clique em notificação). */
let pickerMostradoEm = 0;
let seletorSuprimidoAte = 0;

/**
 * Clique numa notificação: no macOS ele também "reabre" o app e dispara `activate`, que abriria o seletor por cima da
 * conversa. Por 1,5 s o `activate` é ignorado, e se o seletor acabou de abrir por isso (a ordem dos eventos não é
 * garantida), ele é fechado. Um seletor que a pessoa abriu antes fica.
 */
export function notificacaoClicada(): void {
  const agora = Date.now();
  seletorSuprimidoAte = suprimirSeletorAte(agora);
  if (pickerWin !== null && !pickerWin.isDestroyed() && seletorRecemAberto(pickerMostradoEm, agora)) pickerWin.close();
}
/** O `activate` (Dock, Finder) pode abrir o seletor agora? Não logo depois de um clique em notificação. */
export const seletorPodeAbrirAgora = (): boolean => seletorPodeAbrir(seletorSuprimidoAte, Date.now());

/** Última sondagem por host; serve `window:info` (modelos) e reabre o seletor sem esperar o ssh. */
const probes = new Map<string, { probe: HostProbe; at: number }>();
const PROBE_TTL_MS = 60_000;
const inflight = new Map<string, Promise<HostProbe>>();
/** Sobe a cada descarte pedido de fora (resondarNoSeletor): a sondagem que já estava em voo não grava o resultado velho. */
const descartes = new Map<string, number>();

export const knownModels = (host: string): string[] => probes.get(host)?.probe.models ?? [];

function probeCached(host: string): Promise<HostProbe> {
  const hit = probes.get(host);
  if (hit !== undefined && Date.now() - hit.at < PROBE_TTL_MS) return Promise.resolve(hit.probe);
  const running = inflight.get(host);
  if (running !== undefined) return running;
  const descarte = descartes.get(host) ?? 0;
  // "Este Windows": a distro e o sshd sobem na abertura do app (iniciarWsl); a sondagem espera por eles.
  const antes = ehHostWsl(host) ? iniciarWsl() : Promise.resolve();
  const p = antes.then(() => probeHost(host, getBackendPort(host))).then((probe) => {
    if ((descartes.get(host) ?? 0) === descarte) probes.set(host, { probe, at: Date.now() });
    // Só uma sondagem que entrou sabe dizer; inacessível não apaga o que já se sabia.
    if (probe.reachable) { setPodHost(host, probe.grokPod); if (setApelidoMaquina(host, probe.apelido)) broadcast("settings:changed", settingsView()); }
    // No modo de fumaça o app abre, grava o relatório e sai em segundos: não começa instalação em máquina nenhuma.
    if (fumacaLigada()) return probe;
    // Backend antes dos plugins: o plugin do CRM e os módulos chamam a API dele.
    void ensureBackendAtual(host, probe).finally(() => {
      ensureGuarda(host, probe);
      ensureHermesPausa(host, probe);
      ensureCrmAtual(host, probe);
      ensureModulosAtuais(host, probe);
    });
    return probe;
  }).finally(() => inflight.delete(host));
  inflight.set(host, p);
  return p;
}

/**
 * Anti-loop é padrão da conta: toda máquina com OpenClaw recebe a guarda do WhatsApp sozinha (notas técnicas
 * não vão ao contato; despedidas bot-com-bot em 3 ciclos pausam a conversa). Uma tentativa por máquina por
 * sessão do app, em segundo plano; o tutorial 8 só confere e explica. Uma máquina sem SSH ou cujo agente não aceita a guarda fica fora.
 */
/**
 * Padrão do app: máquina com Hermes ganha a pausa por contato com prazo (plugin meu-bot-pausa) sozinha, como a guarda
 * no OpenClaw. Uma tentativa por máquina por sessão, em segundo plano; só sobe de versão. Com pausa nativa, nada.
 */
/**
 * Este Mac por SSH (o "este Mac" do admin: 127.0.0.1): os instaladores automáticos (pausa, guarda, CRM) são das máquinas
 * Linux; aqui falhavam a cada abertura (zsh, sem systemd). O Mac fica fora deles, como o host local. No Windows o
 * 127.0.0.1 é o "Este Windows" (a distro WSL, um Linux): esse recebe os instaladores como qualquer máquina.
 */
const ehEsteMacPorSsh = (p: HostProbe): boolean => process.platform !== "win32" && (p.hostName === "127.0.0.1" || p.hostName === "localhost");
const pausaTried = new Set<string>();
function ensureHermesPausa(host: string, probe: HostProbe): void {
  if (!probe.reachable || probe.gateway !== "hermes" || probe.hermesPausa === null || probe.hermesPausa === undefined || host === LOCAL_HOST || ehEsteMacPorSsh(probe) || pausaTried.has(host)) return;
  const want = bundledHermesPausaVersion();
  if (want === null) return;
  const missing = probe.hermesPausa === false;
  const outdated = probe.hermesPausa === true && deveAtualizar(probe.hermesPausaVersion ?? null, want);
  if (!missing && !outdated) return;
  pausaTried.add(host);
  log(`[pausa] ${host}: ${missing ? "Hermes sem o plugin de pausa" : `plugin ${probe.hermesPausaVersion ?? "sem versão"} → ${want}`}; instalando em segundo plano`);
  void installHermesPausa(host).then((r) => {
    log(`[pausa] ${host}: ${r.ok ? "plugin instalado sozinho" : `instalação automática falhou: ${resumoDoInstalador(r.log)}`}`);
    const hit = probes.get(host); if (r.ok && hit !== undefined) probes.set(host, { probe: { ...hit.probe, hermesPausa: true, hermesPausaVersion: want }, at: hit.at });
  }).catch((e: unknown) => { log(`[pausa] ${host}: instalação automática falhou: ${e instanceof Error ? e.message : String(e)}`); });
}

const guardaTried = new Set<string>();
function ensureGuarda(host: string, probe: HostProbe): void {
  // `guarda === null` = a sondagem não encontrou agente que aceite a guarda (hostProbe.ts só a preenche onde ela cabe).
  if (!probe.reachable || probe.guarda === null || host === LOCAL_HOST || ehEsteMacPorSsh(probe) || guardaTried.has(host)) return;
  const want = bundledGuardaVersion();
  const missing = probe.guarda === false;
  // Só sobe de versão (o estável e o staging dividem a máquina: um não rebaixa a guarda do outro).
  const outdated = probe.guarda === true && deveAtualizar(probe.guardaVersion ?? null, want);
  if (!missing && !outdated) return;
  guardaTried.add(host);
  log(`[guarda] ${host}: ${missing ? "máquina com OpenClaw sem a guarda" : `guarda ${probe.guardaVersion ?? "sem versão"} → ${want}`}; instalando em segundo plano`);
  void installGuarda(host).then((r) => {
    log(`[guarda] ${host}: ${r.ok ? "instalada sozinha" : `instalação automática falhou: ${resumoDoInstalador(r.log)}`}`);
    const hit = probes.get(host); if (r.ok && hit !== undefined) probes.set(host, { probe: { ...hit.probe, guarda: true, guardaVersion: bundledGuardaVersion() }, at: hit.at });
  }).catch((e: unknown) => { log(`[guarda] ${host}: instalação automática falhou: ${e instanceof Error ? e.message : String(e)}`); });
}

/**
 * Plugin do CRM numa versão anterior à deste app: atualiza em segundo plano (só sobe de versão, e só onde o CRM já está
 * instalado; nunca instala do zero). Uma tentativa por máquina por sessão do app.
 */
const crmTried = new Set<string>();
function ensureCrmAtual(host: string, probe: HostProbe): void {
  if (!probe.reachable || probe.crm !== true || host === LOCAL_HOST || ehEsteMacPorSsh(probe) || crmTried.has(host)) return;
  const want = bundledCrmVersion();
  if (!deveAtualizar(probe.crmVersion ?? null, want)) return;
  crmTried.add(host);
  log(`[crm] ${host}: plugin do CRM ${probe.crmVersion ?? "sem versão"} → ${want}; atualizando em segundo plano`);
  void installCrm(host).then((r) => { log(`[crm] ${host}: ${r.ok ? "atualizado sozinho" : `atualização automática falhou: ${resumoDoInstalador(r.log)}`}`); })
    .catch((e: unknown) => { log(`[crm] ${host}: atualização automática falhou: ${e instanceof Error ? e.message : String(e)}`); });
}

/**
 * Backend da máquina numa versão anterior à deste app (a API do CRM, a licença): reinstala em segundo
 * plano, só para cima e só ocioso (o install.sh reinicia o serviço). Ocupado = tenta na próxima sondagem; instalação
 * feita ou falha = uma tentativa por máquina por sessão do app. A porta é a do backend instalado (o .env fica).
 */
const backendTried = new Set<string>();
async function ensureBackendAtual(host: string, probe: HostProbe): Promise<void> {
  if (!probe.reachable || host === LOCAL_HOST || ehEsteMacPorSsh(probe) || backendTried.has(host)) return;
  const want = bundledBackendVersion();
  const decisao = precisaAtualizarBackend(probe, want);
  if (decisao === "nao") return;
  if (decisao === "ocupado") { log(`[backend] ${host}: ${probe.backendVersion ?? "sem versão"} → ${want ?? "?"}, mas há ${probe.backendBusy} chat(s) em andamento; tenta na próxima sondagem`); return; }
  backendTried.add(host);
  log(`[backend] ${host}: backend ${probe.backendVersion ?? "sem versão"} → ${want ?? "?"}; atualizando em segundo plano`);
  try {
    const r = await installBackend(host, portaParaInstalar(probe, getBackendPort(host)));
    log(`[backend] ${host}: ${r.ok ? "atualizado sozinho" : `atualização automática falhou: ${resumoDoInstalador(r.log)}`}`);
    // A faixa de depuração mostra o erro de verdade (um "cp: cannot stat" do instalador, por exemplo), não só "código 1".
    if (!r.ok) evento({ origem: "main", dono: null, rota: `backend/atualizar ${host}`, ok: false, ms: null, resumo: resumoDoInstalador(r.log).slice(0, 200), detalhe: { host, versao: want, log: r.log.slice(-15) } });
    const hit = probes.get(host); if (r.ok && hit !== undefined) probes.set(host, { probe: { ...hit.probe, backendVersion: want }, at: hit.at });
  } catch (e) { log(`[backend] ${host}: atualização automática falhou: ${e instanceof Error ? e.message : String(e)}`); }
}

/** Módulos de produto (o fixo do app e os add-ons com módulos na licença): os ligados numa versão anterior à do repositório sobem sozinhos. */
const modulosTried = new Set<string>();
function ensureModulosAtuais(host: string, probe: HostProbe): void {
  if (!temModulos() || !probe.reachable || host === LOCAL_HOST || modulosTried.has(host)) return;
  modulosTried.add(host);
  void atualizarModulos(host, log).catch((e: unknown) => { log(`[modulos] ${host}: atualização automática falhou: ${e instanceof Error ? e.message : String(e)}`); });
}

/**
 * O meu-bot-admin-gestao só mostra as pessoas e abre máquina para conta com papel de admin ou super admin, e o app de
 * máquina fixa (Claude Code Compartilhado), só super admin ou quem tem o add-on, no de teste e no de produção (acessoDoApp).
 * Os outros não têm portão.
 */
const acessoDoAppAtual = (conta: ContaParaAcesso | null = contaView().conta) => acessoDoApp(caps(), conta);
/**
 * Conta sem o add-on do app de máquina fixa ("sem-addon"): quando o seletor aparece, abre o pagamento no navegador (o
 * mesmo checkout do "Assinar" da página Módulos) e relê a conta a cada 15 s. Quando o add-on chega (o webhook da
 * AbacatePay o grava na conta), a máquina abre sozinha. A decisão é `passoDoPagamento` (conta-core, testada).
 */
let checkoutAberto = false;
let esperaDoPagamento: ReturnType<typeof setInterval> | null = null;
const ESPERA_DO_PAGAMENTO_MS = 15_000;
function vigiarPagamento(podeAbrirCheckout: boolean): void {
  const addon = caps().addon;
  const p = passoDoPagamento(acessoDoAppAtual(), addon !== null, { checkoutAberto, esperando: esperaDoPagamento !== null }, podeAbrirCheckout);
  if (p.parar) { if (esperaDoPagamento !== null) clearInterval(esperaDoPagamento); esperaDoPagamento = null; checkoutAberto = false; }
  if (p.abrirMaquina) { log(`[conta] ${addon} chegou à conta: abrindo a máquina`); lastError = null; mostrarSeletorOuEsteMac(); return; }
  if (p.abrirCheckout && addon !== null) {
    checkoutAberto = true;
    // Falhou: o aviso diz o motivo (não "abriu no navegador"), e a próxima vez que o seletor aparecer tenta de novo.
    const falhou = (erro: string): void => { log(`[conta] o pagamento de ${addon} não abriu: ${erro}`); checkoutAberto = false; lastError = pagamentoNaoAbriu(erro); refreshPickerIfOpen(); };
    void assinarProduto(addon).then((r) => { if (!r.ok) falhou(r.erro); }, (e: unknown) => falhou(e instanceof Error ? e.message : String(e)));
  }
  if (p.esperar) esperaDoPagamento = setInterval(() => { void atualizarConta().then(() => vigiarPagamento(false), () => undefined); }, ESPERA_DO_PAGAMENTO_MS);
}
/** O cartão de assinatura do seletor (ofertaDoAcesso, conta-core): só com a conta sem o add-on do app. */
const ofertaAtual = (): OfertaNaTela | null => ofertaDoAcesso(caps().addon, acessoDoAppAtual());
/** A lista fica vazia com o portão fechado; sem conta, só na gestão (nos outros o seletor é o do login, como sempre). */
const listaFechada = (): boolean => { const a = acessoDoAppAtual(); return a !== "ok" && (a !== "sem-conta" || caps().supportAdmin); };
/**
 * A fonte do seletor. Com a gestão fechada para a conta atual, a lista sai vazia: sem pessoas na tela, o seletor não
 * sonda máquina nenhuma (nada de SSH nem túnel) até entrar um admin.
 */
const current = (): PickerSource => {
  if (source === null) throw new Error("seletor sem fonte: initPicker não rodou");
  if (!listaFechada()) return source;
  const fonte = source;
  return { ...fonte, hosts: () => [], support: () => { const s = fonte.support(); return s === null ? null : { ...s, people: [] }; } };
};

/** A chegada animada do seletor toca uma vez por sessão do app; depois a lista aparece seca. */
let arrivalShown = false;

/** A lista de máquinas do último init enviado: o foco só reenvia (e o seletor só sonda de novo) se ela mudou. */
let lastHostsKey = "";
/**
 * As máquinas que o seletor conhece. Num app sem lista (caps.soEsteMac), só Este Mac: o seletor desse app só existe
 * para o login, e não pode sondar nem instalar nada (guarda, CRM, pausa) nas máquinas do ~/.ssh/config enquanto isso.
 */
const hostsDoSeletor = (): string[] => hostsSoEsteMac(current().hosts(), { soEsteMac: caps().soEsteMac, hostLocal: caps().hostLocal, hostLocalNome: LOCAL_HOST, maquinaFixa: caps().maquinaFixa });
/** Para onde vai uma abertura neste app (so-este-mac-core.ts), com o que só o processo principal sabe. */
export function aberturaDoApp(host: string | null): AberturaSoEsteMac {
  const fixa = caps().maquinaFixa;
  return aberturaSoEsteMac({ soEsteMac: caps().soEsteMac, hostLocal: caps().hostLocal, contaEntrada: podeAbrirMaquina(), host, hostLocalNome: LOCAL_HOST, maquinaFixa: fixa, maquinaFixaExiste: fixa !== null && listSshHosts().includes(fixa) });
}
/** Máquina de quem não escolheu nenhuma: "local" onde ele é oferecido; senão a primeira da lista; null = lista vazia. */
export const hostPadraoAtual = (): string | null => hostPadrao(caps().hostLocal ? LOCAL_HOST : null, hostsDoSeletor());
function initPayload(): PickerInit {
  const arrival = !arrivalShown; arrivalShown = true;
  const hosts = hostsDoSeletor();
  lastHostsKey = JSON.stringify(hosts);
  const padrao = hostPadrao(caps().hostLocal ? LOCAL_HOST : null, hosts);
  const wanted = preselectOverride ?? getLastHost() ?? padrao;
  return {
    hosts,
    enderecos: sshEnderecos(),
    support: current().support(),
    preselect: wanted !== null && hosts.includes(wanted) ? wanted : (hosts[0] ?? padrao),
    open: hosts.filter((h) => windowForHost(h) !== undefined),
    shortcuts: caps().atalhosMesa ? hosts.filter(hasShortcut).map((h) => ({ host: h, emoji: shortcutEmoji(h) })) : [],
    pods: hosts.filter(isPodHost),
    reliefShortcuts: caps().atalhosMesa ? hosts.filter(hasReliefShortcut) : [],
    caps: { atalhosMesa: caps().atalhosMesa, semaforoNaBarra: caps().semaforoNaBarra, botoesNaBarra: caps().botoesNaBarra },
    testeDoPro: anunciaTesteDoPro(caps()),
    wsl: aliasWsl(),
    openDirect: getOpenDirect(),
    simples: current().support() === null && !settingsView().recursosAvancados,
    instagramavel: getInstagramavel(),
    names: getHostNames(),
    onboardingDone: isOnboardingDone(),
    // Com o cartão de assinatura, o aviso em texto sai; um erro de verdade (o pagamento não abriu) continua aparecendo.
    error: lastError ?? (ofertaAtual() !== null ? null : avisoDoAcesso(acessoDoAppAtual())),
    instalando: instalandoAuto,
    oferta: ofertaAtual(),
    semLista: caps().maquinaFixa !== null,
    arrival,
    version: app.getVersion(),
  };
}

/**
 * Instala (ou reinstala) o backend do meu-bot na máquina, do seletor ou da própria janela dela. A porta é a que a
 * sondagem decidiu: a do backend já instalado (reinstalar não muda o .env), a primeira livre quando a do app está
 * tomada nesta máquina, senão a do app. Instalou em outra: fica gravada só para ela. No fim o túnel recomeça do zero
 * (um "sem backend" anterior é erro fatal e não se refaz sozinho).
 */
export async function instalarBackendDaMaquina(host: string, onLine: (line: string) => void): Promise<InstallBackendResult> {
  const probe = await probeCached(host);
  const configured = getBackendPort(host);
  const port = portaParaInstalar(probe, configured);
  if (port !== configured) onLine(`porta ${configured} ${probe.backendInstalled ? "não é a do backend desta máquina" : "já ocupada nesta máquina"}: usando ${port} para ${host}`);
  const r = await installBackend(host, port, onLine);
  if (r.ok && port !== configured) { setBackendPortForHost(host, port); broadcast("settings:changed", settingsView()); }
  if (r.ok) closeTunnel(host);
  probes.delete(host);
  return r;
}

/**
 * O backend do meu-bot está instalado na máquina? (sondagem do seletor, com cache curto). `null` quando a máquina
 * não respondeu (desligada, Tailscale fora): a sonda devolve `backendInstalled=false` nesse caso, e isso não é
 * "sem backend" — a janela fica com o que sabia em vez de oferecer o instalar.
 */
export async function backendPresente(host: string): Promise<boolean | null> {
  const p = await probeCached(host);
  return p.reachable ? p.backendInstalled : null;
}

const ctx: PickerIpcContext = {
  fromPicker: (event) => pickerWin !== null && !pickerWin.isDestroyed() && event.sender === pickerWin.webContents,
  hostArg: (payload) => {
    const host = String((payload as { host?: unknown } | null)?.host ?? "").trim();
    if (!isValidHost(host)) throw new Error(`Host SSH inválido: ${JSON.stringify(host)}`);
    return host;
  },
  forgetProbe: (host) => { probes.delete(host); },
  progress: (host, line) => { if (pickerWin !== null && !pickerWin.isDestroyed()) pickerWin.webContents.send("picker:install-progress", { host, line }); },
  progressoLivre: (line) => { if (pickerWin !== null && !pickerWin.isDestroyed()) pickerWin.webContents.send("picker:vps-nova-progresso", { line }); },
  closePicker: () => { pickerWin?.close(); },
};
const { fromPicker, hostArg } = ctx;

/**
 * Variante: cliente. `local` + hosts do ~/.ssh/config, menos os aliases `suporte-*` (do meu-bot-admin, via
 * Include no ~/.ssh/config): são as máquinas das pessoas que o admin atende, não máquinas desta pessoa.
 */
export const clientPickerSource: PickerSource = {
  // Nome do app (meu-bot-staging inclusive, com a versão): diz qual build está aberto.
  get title() { return `${caps().titulo} · escolher o bot`; },
  // "Este Windows" no topo (antes do preparo ele ainda não está no ~/.ssh/config, e não sai da lista).
  hosts: () => { const wsl = aliasWsl(); return [...(wsl !== null ? [wsl] : []), ...(caps().hostLocal ? [LOCAL_HOST] : []), ...listSshHosts().filter((h) => !isSupportAlias(h) && h !== wsl)]; },
  support: () => null,
  registerIpc: ({ fromPicker, hostArg, forgetProbe, progress, closePicker }) => {
    // O progresso do preparo vai para o seletor, inclusive o do preparo retomado sozinho na abertura.
    aoProgressoWsl((linha) => { const wsl = aliasWsl(); if (wsl !== null) progress(wsl, linha); });
    handleClient("picker:wsl-estado", exigeCap("hostWsl", (event) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      return wslEstadoView();
    }));
    handleClient("picker:wsl-preparar", exigeCap("hostWsl", async (event) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const r = await prepararWsl();
      forgetProbe(r.alias);
      return r;
    }));
    handleClient("picker:install", async (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      return instalarBackendDaMaquina(host, (line) => progress(host, line));
    });
    handleClient("picker:install-statusline", async (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      const r = await installStatusLine(host, (line) => progress(host, line));
      forgetProbe(host);
      return r;
    });
    handleClient("picker:install-claude", async (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      const r = await installClaudeCode(host, (line) => progress(host, line));
      forgetProbe(host);
      return r;
    });
    // "Instalar o que falta" em este Mac: o Node e o Claude Code, sem Terminal nem senha de administrador.
    handleClient("picker:instalar-prerequisitos-mac", exigeCap("hostLocal", async (event) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const r = await instalarPrerequisitosMac((line) => progress(LOCAL_HOST, line));
      forgetProbe(LOCAL_HOST);
      return r;
    }));
    handleClient("picker:install-guarda", async (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      const r = await installGuarda(host, (line) => progress(host, line));
      forgetProbe(host);
      return r;
    });
    handleClient("picker:install-transcricao", async (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      const r = await installAudio(host, { kind: "in" }, (line) => progress(host, line));
      forgetProbe(host);
      return r;
    });
    // "Remover do seletor": sai do ~/.ssh/config (com backup) e os atalhos da mesa dela vão junto.
    handleClient("picker:remove-host", (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      if (host === LOCAL_HOST) throw new Error("este Mac não sai da lista");
      if (ehHostWsl(host)) throw new Error("este Windows não sai da lista");
      if (windowForHost(host) !== undefined) throw new Error(`feche a janela de ${host} antes de remover`);
      const r = removeHostFromSshConfig(host);
      if (hasShortcut(host)) removeShortcut(host);
      if (hasReliefShortcut(host)) removeReliefShortcut(host);
      forgetProbe(host);
      if (getLastHost() === host) setLastHost(hostPadraoAtual());
      return { backup: r.backup };
    });
    handleClient("picker:rename-host", (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      setHostName(host, String((payload as { name?: unknown } | null)?.name ?? ""));
      // As janelas abertas trocam o título na hora (settings:changed já leva hostNames).
      broadcast("settings:changed", settingsView());
    });
    handleClient("picker:open-direct", (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      setOpenDirect((payload as { value?: unknown } | null)?.value === true);
    });
    handleClient("picker:instagramavel", (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      setInstagramavel((payload as { value?: unknown } | null)?.value === true);
      // As janelas abertas ligam ou desligam o show na hora.
      broadcast("settings:changed", settingsView());
    });
    handleClient("picker:onboarding-done", (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      setOnboardingDone((payload as { value?: unknown } | null)?.value === true);
    });
    handleClient("picker:approve-tailscale", async (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      const r = await approveTailscaleCheck(host);
      forgetProbe(host);
      return r;
    });
    handleClient("picker:tailscale-credential-save", (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const p = payload as { clientId?: unknown; clientSecret?: unknown } | null;
      return saveTailscaleCredential(String(p?.clientId ?? ""), String(p?.clientSecret ?? ""));
    });
    handleClient("picker:tailscale-credential-forget", (event) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      return clearTailscaleCredential();
    });
    handleClient("picker:tailscale-disable-check", async (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const host = hostArg(payload);
      const r = await disableSshCheck();
      forgetProbe(host);
      return r;
    });
    handleClient("picker:claude-login", (event, payload: unknown) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      const raw = String((payload as { host?: unknown } | null)?.host ?? "").trim();
      const host = raw === LOCAL_HOST ? LOCAL_HOST : hostArg(payload);
      if (host === LOCAL_HOST && !caps().hostLocal) throw new Error(SEM_CAPACIDADE_MSG);
      setLastHost(host);
      const win = openMainWindow(host, "picker");
      sendWhenLoaded(win, "ui:claude-login", {});
      forgetProbe(host);
      closePicker();
    });
    // "Usar o modo grátis": este Mac sem o Claude Code. A janela abre no tutorial 16 (o backend local só sobe sem o
    // Claude depois que o Ollama entra no providers.json).
    handleClient("picker:modo-gratis", (event) => {
      if (!fromPicker(event)) throw new Error("origem inválida");
      if (!caps().hostLocal) throw new Error(SEM_CAPACIDADE_MSG);
      if (modoGratisLocal() === null) throw new Error("o modo grátis não é oferecido neste Mac");
      setLastHost(LOCAL_HOST);
      const win = openMainWindow(LOCAL_HOST, "picker");
      sendWhenLoaded(win, "ui:modo-gratis", {});
      forgetProbe(LOCAL_HOST);
      closePicker();
    });
  },
};

export function initPicker(src: PickerSource): void {
  source = src;
  handleShared("picker:list", (event) => { if (!fromPicker(event)) throw new Error("origem inválida"); return initPayload(); });
  // ⇅ "sincronizar ssh": mexe só no ~/.ssh/config deste Mac, por isso é de todas as variantes. Registrado aqui, e não
  // no registerIpc do seletor de cliente: o admin não roda aquele bloco, e o clique dava "No handler registered" (3 nov).
  handleShared("picker:sync-ssh", (event) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    return syncSshConfig();
  });
  // Plano em vigor de cada host (por SSH, melhor esforço) para o selo "PRO"; local e máquinas fora do ar ficam de fora.
  // Um pod do Grok Bot demora até 90 s para aceitar o ssh: com 10 s a grokbot-1 nunca ganhava o selo.
  // Quais máquinas são este próprio Mac por SSH (Colima): `ssh -G` local, sem rede, cacheado por alias.
  handleShared("picker:locais", async (event) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const hosts = hostsDoSeletor().filter((h) => h !== LOCAL_HOST && isValidHost(h));
    const sim = await Promise.all(hosts.map(async (h) => ((await hostIsLocalAddr(h)) ? h : null)));
    return sim.filter((h): h is string => h !== null);
  });
  handleShared("picker:plans", async (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const so = (payload as { host?: unknown } | null)?.host;
    const hosts = hostsDoSeletor().filter((h) => h !== LOCAL_HOST && isValidHost(h) && (typeof so !== "string" || h === so));
    const out: Record<string, PlanName> = {};
    await Promise.all(hosts.map(async (h) => {
      // A licença em vigor (admin + conta da pessoa), não só o licenca.json: o Pro assinado pelo site também acende o selo.
      const plan = await readPlanoEmVigorSsh(h, 90_000).catch(() => null);
      if (plan !== null) out[h] = plan;
    }));
    return out;
  });
  handleShared("picker:probe", (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    return probeCached(hostArg(payload));
  });
  // "Usar porta N": o backend da máquina está em outra porta; o app passa a usar essa só para ela. É configuração
  // deste Mac (nada escrito na máquina), então o meu-bot-admin também ajusta a sua.
  handleShared("picker:use-port", (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const host = hostArg(payload);
    const port = (payload as { port?: unknown } | null)?.port;
    if (!isPort(port)) throw new Error("Porta do backend inválida (1 a 65535).");
    setBackendPortForHost(host, port);
    closeTunnel(host);
    broadcast("settings:changed", settingsView());
    probes.delete(host);
  });
  handleShared("picker:choose", async (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    if (!contaEntrada() && !caps().usuariosMac) throw new Error("entre com sua conta meu-bot para abrir uma máquina");
    // Gestão: o papel é conferido no servidor na hora de abrir (rebaixado no console perde o acesso aqui); sem
    // resposta, vale o último confirmado (papelParaGestao).
    // O app de máquina fixa faz a mesma conferência (acessoDoApp): o papel vem do servidor; a licença, da conta.
    if (acessoDoAppAtual() !== "ok" || caps().supportAdmin || caps().maquinaFixa !== null) {
      const papel = papelParaGestao(await papelConfirmado(), contaView().conta), licenca = contaView().conta?.licenca;
      const a = acessoDoAppAtual(papel === null ? null : { admin: papel.admin, ...(licenca === undefined ? {} : { licenca }) });
      if (a !== "ok") { refreshPickerIfOpen(); throw new Error(avisoDoAcesso(a) ?? "entre com sua conta meu-bot para abrir uma máquina"); }
    }
    if (!podeAbrirMaquina()) throw new Error("entre com sua conta meu-bot para abrir uma máquina");
    const escolhido = hostArg(payload);
    if (escolhido === LOCAL_HOST && !caps().hostLocal) throw new Error(SEM_CAPACIDADE_MSG);
    const abrirComo = current().abrirComo;
    const host = abrirComo === undefined ? escolhido : await abrirComo(escolhido);
    setLastHost(host);
    lastError = null;
    preselectOverride = null;
    openMainWindow(host, "picker");
    // Abrir antes de fechar: fora do macOS, fechar a última janela encerraria o app.
    pickerWin?.close();
  });
  handleShared("picker:shortcut", exigeCap("atalhosMesa", async (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const host = hostArg(payload);
    const create = (payload as { create?: unknown } | null)?.create === true;
    if (create) await createShortcut(host); else removeShortcut(host);
    return { has: hasShortcut(host), emoji: shortcutEmoji(host) };
  }));
  handleShared("picker:relieve", (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const host = hostArg(payload);
    if (!isPodHost(host)) throw new Error(`${host} não foi reconhecida como computador do Grok Bot.`);
    showRelief(host);
    pickerWin?.close();
  });
  handleShared("picker:relief-shortcut", exigeCap("atalhosMesa", async (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const host = hostArg(payload);
    const create = (payload as { create?: unknown } | null)?.create === true;
    if (create) await createReliefShortcut(host); else removeReliefShortcut(host);
    return { has: hasReliefShortcut(host) };
  }));
  handleShared("picker:tailscale-credential", (event) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    return tailscaleCredentialState();
  });
  handleShared("picker:open-url", async (event, payload: unknown) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const which = String((payload as { which?: unknown } | null)?.which ?? "");
    const url = KNOWN_URLS[which];
    if (url === undefined) throw new Error("página desconhecida");
    await shell.openExternal(url);
  });
  // Reabre o pagamento do add-on (a pessoa fechou a página sem querer). Só com a conta sem o add-on; a espera continua.
  handleShared("picker:abrir-pagamento", async (event) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    const addon = caps().addon;
    const recusa = recusaReabrirPagamento(addon, acessoDoAppAtual());
    if (recusa !== null || addon === null) throw new Error(recusa ?? "sem add-on");
    const r = await assinarProduto(addon);
    if (!r.ok) throw new Error(r.erro);
    log(`[conta] pagamento de ${addon} reaberto pelo botão`);
    checkoutAberto = true;
    vigiarPagamento(false);
  });
  handleShared("picker:open-grokbot-reset", (event) => {
    if (!fromPicker(event)) throw new Error("origem inválida");
    return openGrokbotReset();
  });
  onShared("picker:cancel", (event) => { if (fromPicker(event)) pickerWin?.close(); });
  src.registerIpc(ctx);
}

/** Mostra o seletor (foca se já existe). `error` aparece no topo; `preselect` vence a última máquina. */
export function showPicker(opts: { error?: string; preselect?: string } = {}): void {
  if (opts.error !== undefined) lastError = opts.error;
  if (opts.preselect !== undefined) preselectOverride = opts.preselect;
  pickerMostradoEm = Date.now();
  vigiarPagamento(true);
  if (pickerWin !== null && !pickerWin.isDestroyed()) {
    pickerWin.show();
    pickerWin.focus();
    if (!pickerWin.webContents.isLoading()) pickerWin.webContents.send("picker:init", initPayload());
    return;
  }
  // Colado à direita da área útil da tela onde está o cursor, de cima até o Dock, na largura mínima da janela de
  // uma máquina: o seletor e a janela que ele abre têm a mesma largura.
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const win = new BrowserWindow({
    ...posicaoNoCanto(area, LARGURA_PADRAO_JANELA),
    minWidth: 460, minHeight: 420, resizable: true,
    title: current().title,
    ...molduraDoApp(),
    backgroundColor: backgroundColor(),
    webPreferences: {
      preload: path.join(__dirname, "..", "..", "preload", "picker-preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false,
    },
  });
  registrarMoldura(win);
  // Zoom isolado em 100%: o zoom da janela principal (Cmd+=) não vaza para esta janela de tamanho fixo.
  win.webContents.setZoomMode("isolated"); win.webContents.setZoomLevel(0);
  pickerWin = win;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  // O título é o do main (nome do app, staging com a versão), não o <title> fixo do picker.html.
  win.on("page-title-updated", (e) => e.preventDefault());
  win.webContents.once("did-finish-load", () => { if (!win.isDestroyed()) win.webContents.send("picker:init", initPayload()); });
  // Ao voltar o foco, se a lista mudou (~/.ssh/config, pessoas: outro app gravou enquanto isso), reenvia; igual, nada.
  win.on("focus", () => { if (JSON.stringify(hostsDoSeletor()) !== lastHostsKey) refreshPickerIfOpen(); });
  win.on("closed", () => { if (pickerWin === win) pickerWin = null; });
  void win.loadFile(path.join(__dirname, "..", "..", "renderer", "picker.html"));
}

/**
 * App sem lista de máquinas (caps.soEsteMac ou caps.maquinaFixa): abre (ou foca) a janela da máquina dele e fecha o
 * seletor, que nesse app só existe para o login. Abrir antes de fechar: fora do macOS, fechar a última janela
 * encerraria o app. `abrirEsteMac` é o atalho para a máquina local.
 */
export function abrirEsteMac(origem: OpenOrigin = "picker"): void { abrirMaquinaUnica(LOCAL_HOST, origem); }
export function abrirMaquinaUnica(host: string, origem: OpenOrigin = "picker"): void {
  setLastHost(host);
  lastError = null;
  preselectOverride = null;
  openMainWindow(host, origem);
  pickerWin?.close();
}
/**
 * Abertura sem máquina escolhida (Dock, menu, segunda instância, o "seletor" pedido pela janela): o seletor de
 * sempre; num app de uma máquina só (soEsteMac ou maquinaFixa), direto a janela dela com a conta entrada, ou o
 * seletor, que sem sessão só mostra o cartão de login (a lista nunca aparece: quando o login conclui, o main volta
 * aqui). No computador sem o acesso à máquina fixa, o seletor abre só com o aviso.
 */
export function mostrarSeletorOuEsteMac(opts: { error?: string; preselect?: string } = {}): void {
  const a = aberturaDoApp(null);
  if (a.destino === "este-mac") { abrirEsteMac(); return; }
  if (a.destino === "maquina-fixa") { abrirMaquinaUnica(a.host); return; }
  if (a.destino === "sem-maquina-fixa") { showPicker({ ...opts, error: prepararMaquinaFixa(a.host) }); return; }
  pararAcessoFixa();
  showPicker(opts);
}
/**
 * Computador sem o alias da máquina fixa, com o portão aberto: pede o acesso à conta e espera o provisionador
 * (acesso-fixa.ts); o seletor mostra o andamento e, com a máquina pronta e o meu-bot instalado nela, abre sozinho.
 * Devolve o primeiro texto do seletor.
 */
export function prepararMaquinaFixa(host: string): string {
  vigiarAcessoFixa(host, caps().nome, {
    aoMudar: (texto) => { lastError = texto; refreshPickerIfOpen(); },
    aoReavaliar: () => { lastError = null; mostrarSeletorOuEsteMac(); },
    // A fase muda antes do texto (que é quem repinta); só o fim repinta por conta própria, para a barra sair.
    aoInstalar: (fase) => {
      const agora = Date.now();
      instalandoAuto = fase === null ? null : { host, fase, desde: instalandoAuto?.desde ?? agora, faseDesde: agora };
      if (fase === null) refreshPickerIfOpen();
    },
    aoLinha: (linha) => { ctx.progress(host, linha); },
  });
  return lastError ?? "Preparando a sua máquina… Em até 2 minutos o app abre sozinho.";
}

/**
 * Abertura do app sem máquina escolhida (partida, clique no Dock, segunda instância): quem tem sessão e um bot só vai
 * direto para a conversa (abertura-direta-core.ts); o resto vê o seletor de sempre. O menu Arquivo não passa por aqui:
 * ele abre o seletor mesmo com um bot só.
 */
export function abrirAppOuSeletor(origem: OpenOrigin = "startup"): void {
  const unica = aberturaDireta({ podeAbrir: podeAbrirMaquina(), admin: caps().usuariosMac || current().support() !== null, hosts: hostsDoSeletor(), wsl: aliasWsl() });
  if (unica === null || (unica !== LOCAL_HOST && !isValidHost(unica))) { mostrarSeletorOuEsteMac(); return; }
  const abrir = (): void => {
    log(`[abertura] um bot só (${unica}): abre direto, sem o seletor`);
    setLastHost(unica);
    lastError = null;
    preselectOverride = null;
    openMainWindow(unica, origem);
  };
  // A sondagem é quem mantém backend, CRM e módulos em dia (probeCached): ela roda mesmo sem o seletor na tela.
  const sondagem = probeCached(unica).catch(() => null);
  // Este computador: a janela abre já; se faltar algo (Node, Claude Code), ela mesma diz e oferece instalar.
  if (unica === LOCAL_HOST) { abrir(); return; }
  // Bot remoto: só abre direto com a sondagem dizendo que a janela vai funcionar; senão o seletor mostra o estado.
  const prazo = new Promise<null>((r) => setTimeout(() => r(null), ESPERA_DA_SONDAGEM_MS));
  void Promise.race([sondagem, prazo]).then((p) => {
    if (sondagemPermiteAbrir(p)) { abrir(); return; }
    log(`[abertura] um bot só (${unica}), mas ${p === null ? "a sondagem não voltou a tempo" : "ele não está pronto"}: seletor`);
    mostrarSeletorOuEsteMac({ preselect: unica });
  });
}

/**
 * Portão da conta: só abre máquina quem entrou (o admin-mac não tem conta: é a janela das contas deste Mac); no
 * meu-bot-admin-gestao, só quem entrou com papel de admin ou super admin; no app de teste de máquina fixa, só super admin.
 */
export const podeAbrirMaquina = (): boolean => caps().usuariosMac || (contaEntrada() && acessoDoAppAtual() === "ok");
export const isPickerOpen = (): boolean => pickerWin !== null && !pickerWin.isDestroyed();
/** Um evento do main para o seletor (a conta mudou); nada se ele não está aberto. */
export function sendToPicker<K extends MainEventChannel>(channel: K, payload: MainEvents[K]): void {
  if (pickerWin !== null && !pickerWin.isDestroyed() && !pickerWin.webContents.isLoading()) pickerWin.webContents.send(channel, payload);
}

/** Reenvia a lista ao seletor aberto (sem focar nem trazer para a frente); fechado, não faz nada. */
export function refreshPickerIfOpen(): void {
  if (pickerWin !== null && !pickerWin.isDestroyed() && !pickerWin.webContents.isLoading()) pickerWin.webContents.send("picker:init", { ...initPayload(), manterSelecao: true });
}
/**
 * A conta acabou de ser preparada (Claude Code, backend, login pelo global): a sondagem que o seletor guardou dela é
 * de antes e dizia "sem backend, sem login" até a janela fechar. Descarta a daqui e manda o seletor aberto sondar de novo.
 */
export function resondarNoSeletor(hosts: readonly string[]): void {
  for (const h of hosts) { probes.delete(h); descartes.set(h, (descartes.get(h) ?? 0) + 1); }
  if (pickerWin !== null && !pickerWin.isDestroyed() && !pickerWin.webContents.isLoading()) pickerWin.webContents.send("picker:init", { ...initPayload(), manterSelecao: true, resondar: [...hosts] });
}
/** Onde o seletor está agora (null = fechado): a janela Produtos do admin se cola à esquerda dele. */
export const pickerBounds = (): Electron.Rectangle | null => (pickerWin !== null && !pickerWin.isDestroyed() ? pickerWin.getBounds() : null);
