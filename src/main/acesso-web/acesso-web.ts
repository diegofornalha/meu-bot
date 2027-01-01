/**
 * "Acesso pela web" (add-on `meu-bot-acesso-web`) neste app: a chave de ligar, a chave deste computador, os navegadores
 * aprovados e a pergunta "Permitir este navegador?". A conexão em si é da `PontaDoComputador` (ponta.ts).
 * A pergunta é uma caixa do sistema de propósito: o controle externo (MCP) clica no que é da janela, e um agente não pode
 * aprovar um navegador no lugar da pessoa.
 */
import { app, dialog, type BrowserWindow, Notification, powerMonitor, powerSaveBlocker, safeStorage } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { AcessoWebEstado, AoEncerrar, ModuloAssinarResultado } from "../../shared/ipc";
import { exportarIdentidade, importarIdentidade, novaIdentidade, type Identidade } from "../../shared/acesso-web-cripto";
import { ADDON_ACESSO_WEB, temAcessoWeb } from "../../shared/acesso-web";
import { MODULO_ACESSO_WEB, moduloDoAppEmAlguma } from "../../shared/modulos-do-app";
import { getLastHost, getModulosDoAppHosts } from "../app/settings";
import { caps, produto } from "../app/variant";
import { broadcast, getLastFocusedHost, lastFocusedWindow, openMainWindow, ouvirHost } from "../app/windows";
import { aoEntrar, aoSair, atualizarConta, contaView, enderecoDoAcessoWeb, passeDoAcessoWeb, registrarAcessoWeb } from "../conta/conta";
import { deviceIdentidade } from "../conta/device";
import { gravar } from "../google/comum";
import { acessoAddonNaLicenca } from "../licenca/licenca";
import { licencaDaConta } from "../licenca/licenca-maquina";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log as logGeral } from "../maquina/tunnel";
import { assinarProduto, ofertaDoProduto } from "../modulos/modulos-assinar";
import { GUARDADO_VAZIO, codigoLegivel, deveFicarAcordado, lerAoEncerrar, lerGuardado, sinalAoVivo, type Guardado } from "./acesso-web-core";
import { atenderPedido } from "./atender";
import { PontaDoComputador, type PedidoDeAprovacao, type Soquete } from "./ponta";

const ARQ = (): string => path.join(app.getPath("userData"), "acesso-web.json");
const ARQ_CHAVE = (): string => path.join(app.getPath("userData"), "acesso-web.bin");
const log = (t: string): void => { logGeral(`[acesso-web] ${t}`); };
const cabe = (): boolean => temAcessoWeb(caps());

let guardado: Guardado | null = null;
let ponta: PontaDoComputador | null = null;
/** Cada ligar ou desligar tem a sua vez: preparar a chave demora, e um "desligar" no meio precisa valer. */
let vez = 0;

function ler(): Guardado {
  if (guardado === null) { try { guardado = lerGuardado(JSON.parse(fs.readFileSync(ARQ(), "utf8"))); } catch { guardado = GUARDADO_VAZIO; } }
  return guardado;
}
function escrever(g: Guardado): void { gravar(ARQ(), JSON.stringify(g)); guardado = g; }
/** Esquece tudo. A memória vem antes do disco: se a gravação falhar, a conexão cai do mesmo jeito. */
function esquecer(): void { guardado = GUARDADO_VAZIO; try { escrever(GUARDADO_VAZIO); } catch (e) { log(`não apagou o que estava guardado: ${e instanceof Error ? e.message : String(e)}`); } }
/** O que está guardado é de quem está na conta agora? De outra pessoa, nada vale. */
function conferirDono(): void { const conta = contaView().conta; if (conta !== null && ler().conta !== null && ler().conta !== conta.id) esquecer(); }

/**
 * A chave fixa deste computador, cifrada pelo sistema. Uma que não abre pode ser só o Chaveiro ocupado ou negado agora:
 * sozinho, o app tenta de novo depois. Só o clique em ligar (`trocar`) faz outra, e com ela saem os navegadores aprovados.
 */
async function identidade(trocar: boolean): Promise<Identidade> {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("este computador não tem onde guardar a chave com segurança");
  if (fs.existsSync(ARQ_CHAVE())) {
    try { return await importarIdentidade(safeStorage.decryptString(fs.readFileSync(ARQ_CHAVE()))); }
    catch (e) { if (!trocar) throw e; log(`a chave guardada não abriu, fiz outra: ${e instanceof Error ? e.message : String(e)}`); escrever({ ...ler(), navegadores: [] }); }
  }
  const nova = await novaIdentidade(true);
  gravar(ARQ_CHAVE(), safeStorage.encryptString(await exportarIdentidade(nova)));
  return nova;
}

/** A caixa do sistema, presa a uma janela do app: sem janela, abre uma. */
async function perguntar(p: PedidoDeAprovacao): Promise<boolean> {
  const win = lastFocusedWindow() ?? openMainWindow(getLastFocusedHost() ?? getLastHost() ?? LOCAL_HOST, "notify");
  if (win.isMinimized()) win.restore();
  win.show();
  app.focus({ steal: true });
  if (Notification.isSupported()) new Notification({ title: "Permitir este navegador?", body: `${p.nome} quer usar o seu meu-bot. Confira o código no computador.` }).show();
  const r = await dialog.showMessageBox(win, {
    type: "question", buttons: ["Permitir", "Não permitir"], defaultId: 1, cancelId: 1, noLink: true, signal: p.cancelado,
    message: "Permitir este navegador?",
    detail: `Código: ${codigoLegivel(p.codigo)}\n\n${p.nome}\n\nPermita só se o mesmo código aparece agora no seu celular. Este navegador vai ler e apagar as suas conversas e dar ordens ao agente neste computador.`,
  });
  const sim = r.response === 0 && !p.cancelado.aborted;
  if (sim) void registrarAcessoWeb("navegador-aprovado", p.nome);
  return sim;
}

/** Ligado e com direito. Sem conexão agora ainda conta: a rede volta. */
const noAr = (): boolean => ponta !== null && !ponta.negada;
/** O bloqueio de sono do sistema, ligado e desligado conforme a tomada, a escolha da pessoa e a chave do acesso. A tela pode apagar. */
let bloqueio: number | null = null;
const naTomada = (): boolean => !powerMonitor.isOnBatteryPower();
function ajustarSono(): void {
  const deve = deveFicarAcordado({ noAr: noAr(), acordado: ler().acordado, naTomada: naTomada() });
  if (deve === (bloqueio !== null)) return;
  if (bloqueio === null) bloqueio = powerSaveBlocker.start("prevent-app-suspension");
  else { powerSaveBlocker.stop(bloqueio); bloqueio = null; }
  log(bloqueio === null ? "o computador pode dormir" : "segurando o sono do computador (na tomada)");
}

async function ajustar(trocarChave = false): Promise<void> {
  clearTimeout(novaTentativa);
  conferirDono();
  const minha = ++vez, deve = cabe() && ler().ligado && contaView().conta !== null;
  if (!deve) { ponta?.desligar(); ponta = null; ouvirHost(null); avisar(); return; }
  if (ponta !== null) { ponta.acordar(); return; }
  const eu = await identidade(trocarChave);
  if (minha !== vez) return;
  const nova = new PontaDoComputador({
    lugar: `${deviceIdentidade().id}:${produto().nome}`, identidade: eu,
    pedirPasse: passeDoAcessoWeb,
    abrir: (passe) => new WebSocket(enderecoDoAcessoWeb().ws, ["meu-bot-remoto.v1", `passe.${passe}`]) as unknown as Soquete,
    aprovados: { ler: () => ler().navegadores, gravar: (navegadores) => { escrever({ ...ler(), navegadores }); } },
    perguntar, atender: atenderPedido, mudou: avisar, log,
  });
  ponta = nova;
  ouvirHost((_host, canal, dados) => { const s = sinalAoVivo(canal, dados); if (s !== null) nova.aoVivo(s); });
  nova.ligar();
  avisar();
}
let novaTentativa: ReturnType<typeof setTimeout> | undefined;
const ajustarSemEsperar = (): void => { void ajustar().catch((e: unknown) => { log(`não ligou, tento de novo em 1 min: ${e instanceof Error ? e.message : String(e)}`); novaTentativa = setTimeout(ajustarSemEsperar, 60_000); }); };

export async function estadoDoAcessoWeb(): Promise<AcessoWebEstado> {
  conferirDono();
  const conta = contaView().conta, incluido = conta?.licenca.semPrazo === true;
  const liberado = cabe() && conta !== null && (incluido || acessoAddonNaLicenca(licencaDaConta(), ADDON_ACESSO_WEB) === "ok");
  const dentro = ponta?.dentro ?? [];
  return {
    liberado, incluido, logado: conta !== null, ligado: liberado && ler().ligado,
    aVenda: liberado || !cabe() ? null : (await ofertaDoProduto(LOCAL_HOST, ADDON_ACESSO_WEB).catch(() => null))?.aVenda ?? null,
    conectado: ponta?.conectada ?? false, endereco: enderecoDoAcessoWeb().pagina,
    acordado: ler().acordado, naTomada: naTomada(), aoEncerrar: ler().encerrar,
    navegadores: ler().navegadores.map((n) => ({ chave: n.chave, nome: n.nome, vistoEm: n.vistoEm, dentro: dentro.includes(n.chave) })),
  };
}
let avisando = false;
/** Junta os avisos seguidos num só. */
function avisar(): void {
  ajustarSono();
  if (avisando) return;
  avisando = true;
  setTimeout(() => { avisando = false; void estadoDoAcessoWeb().then((e) => { broadcast("acesso-web:mudou", e); }).catch(() => { /* a janela relê ao abrir Módulos */ }); }, 50);
}

export const assinarAcessoWeb = (): Promise<ModuloAssinarResultado> => assinarProduto(ADDON_ACESSO_WEB);
export async function conferirAcessoWeb(): Promise<AcessoWebEstado> {
  await atualizarConta().catch((e: unknown) => { log(`não reli a conta: ${e instanceof Error ? e.message : String(e)}`); });
  ponta?.acordar();
  return estadoDoAcessoWeb();
}
/**
 * O módulo do Acesso pela web (o que o cartão da página Módulos instala, shared/modulos-do-app.ts) está ligado em
 * alguma máquina deste app? Sem ele não se liga o acesso; o que já estava ligado antes de o módulo existir continua.
 */
const temModulo = (): boolean => moduloDoAppEmAlguma(getModulosDoAppHosts(), MODULO_ACESSO_WEB);
export const ERRO_SEM_MODULO = "falta instalar o módulo dele: na página Módulos, clique em Instalar no cartão Acesso pela web";
/** O módulo saiu da última máquina (removido ou desligado): o acesso desliga, e as janelas ficam sabendo (o `ajustar` avisa). */
export async function acessoWebSemModulo(): Promise<void> {
  if (!ler().ligado) return;
  log("o módulo saiu de todas as máquinas: desligando o acesso");
  await mudarAcessoWeb(false);
}
export async function mudarAcessoWeb(ligar: boolean): Promise<AcessoWebEstado> {
  if (ligar && !(await estadoDoAcessoWeb()).liberado) throw new Error("o Acesso pela web não está liberado para esta conta");
  if (ligar && !temModulo()) throw new Error(ERRO_SEM_MODULO);
  escrever({ ...ler(), conta: contaView().conta?.id ?? null, ligado: ligar });
  try { await ajustar(ligar); } catch (e) { escrever({ ...ler(), ligado: false }); throw e; }
  void registrarAcessoWeb(ligar ? "ligado" : "desligado", null);
  return estadoDoAcessoWeb();
}
/** "Permitir acesso remoto" escrito na conversa: a confirmação é uma caixa do sistema, fora do alcance do controle externo (MCP). */
let confirmando = false;
export async function permitirAcessoWeb(win: BrowserWindow): Promise<AcessoWebEstado> {
  const e = await estadoDoAcessoWeb();
  if (!e.liberado) throw new Error("ele não está liberado para esta conta");
  if (e.ligado) return e;
  if (!temModulo()) throw new Error(ERRO_SEM_MODULO);
  if (confirmando) throw new Error("a confirmação já está aberta");
  confirmando = true;
  try {
    const r = await dialog.showMessageBox(win, {
      type: "warning", buttons: ["Permitir acesso pela web", "Cancelar"], defaultId: 1, cancelId: 1, noLink: true,
      message: "Permitir acesso pela web?",
      detail: "Com ele ligado, um celular ou outro navegador com a sua conta, aprovado por você neste computador, lê e apaga as conversas e dá ordens ao agente.\n\nFica permitido até você bloquear em Módulos › Acesso pela web, ou escrevendo \"bloquear acesso remoto\" na conversa.",
    });
    return r.response === 0 ? await mudarAcessoWeb(true) : await estadoDoAcessoWeb();
  } finally { confirmando = false; }
}
export async function removerNavegador(chave: unknown): Promise<AcessoWebEstado> {
  const n = ler().navegadores.find((x) => x.chave === chave);
  if (n === undefined) return estadoDoAcessoWeb();
  if (ponta !== null) ponta.remover(n.chave); else escrever({ ...ler(), navegadores: ler().navegadores.filter((x) => x !== n) });
  void registrarAcessoWeb("navegador-removido", n.nome);
  return estadoDoAcessoWeb();
}

/** "Manter este computador acordado" e "Ao encerrar o app". Só o que veio no formato muda. */
export async function preferirNoAcessoWeb(p: unknown): Promise<AcessoWebEstado> {
  const j = (p ?? {}) as { acordado?: unknown; aoEncerrar?: unknown };
  escrever({ ...ler(), ...(typeof j.acordado === "boolean" ? { acordado: j.acordado } : {}), ...(typeof j.aoEncerrar === "string" ? { encerrar: lerAoEncerrar(j.aoEncerrar) } : {}) });
  avisar();
  return estadoDoAcessoWeb();
}
/** Para quem decide a saída do app (segundo-plano.ts): há acesso ligado, está conectado, e o que a pessoa escolheu. */
export const situacaoDoAcessoWeb = (): { noAr: boolean; conectado: boolean; aoEncerrar: AoEncerrar } => ({ noAr: noAr(), conectado: ponta?.conectada ?? false, aoEncerrar: ler().encerrar });

/** O computador acordou ou a rede voltou: liga de novo sem esperar. */
export const acordarAcessoWeb = (): void => { if (ponta !== null) ponta.acordar(); else if (ler().ligado) ajustarSemEsperar(); };
export function encerrarAcessoWeb(): void { vez++; clearTimeout(novaTentativa); ponta?.desligar(); ponta = null; ouvirHost(null); if (bloqueio !== null) { powerSaveBlocker.stop(bloqueio); bloqueio = null; } }
export function iniciarAcessoWeb(): void {
  if (!cabe()) return;
  // Saiu da conta: quem entrar depois não herda nem a chave de ligar nem os navegadores aprovados.
  aoSair(() => { esquecer(); ajustarSemEsperar(); });
  aoEntrar(ajustarSemEsperar);
  powerMonitor.on("on-ac", avisar);
  powerMonitor.on("on-battery", avisar);
  ajustarSemEsperar();
}
