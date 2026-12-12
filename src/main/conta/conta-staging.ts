/**
 * Variante: admin. A segunda sessão do meu-bot-admin-gestao, só de leitura, na API de **staging** da conta. O app tem
 * uma sessão só, a do canal do build (conta.ts: o gestão admin é estável e lê a produção); as contas de quem usa um
 * app de staging (hoje, todo o Windows) vivem no ambiente de teste, que tem banco, chave e lista de admins próprios.
 * Para a janela Contas mostrar essas pessoas, o admin entra também no staging, pelo mesmo fluxo (navegador, PKCE,
 * retorno pelo esquema do app), e a sessão fica em userData/conta-staging.bin.
 *
 * De propósito este módulo não toca no singleton de conta.ts: não emite `conta:changed`, não libera nem fecha a
 * gestão, não guarda preferências nem foto. Só serve para ler a visão do admin e o diagnóstico de um device. "Só de
 * leitura" vale para as contas dos outros: o login em si registra este Mac como device na conta de staging do admin.
 */
import { app, safeStorage, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { DiagnosticosDoDevice, StagingDoAdmin, UsoCompartilhadoLido, VisaoContasAdmin } from "../../shared/ipc";
import { produto } from "../app/variant";
import { esquemaDe } from "../app/variant-core";
import { gravar } from "../google/comum";
import { log } from "../maquina/tunnel";
import { URLS, caminhoDaFicha, destinoDoRetorno, deveRenovar, erroDaApi, novoLogin, parseDiagnosticosDoAdmin, parseSessao, parseUsoCompartilhado, parseVisaoAdmin, rotaDoDiagnostico, rotaDoUsoCompartilhado, sessaoAcabou, urlDeLogin, type LoginPendente, type SessaoGuardada } from "./conta-core";
import { devicePedido } from "./device";

const ARQ = (): string => path.join(app.getPath("userData"), "conta-staging.bin");
const TEMPO_API_MS = 20_000;
/** O login pendente vale 10 min, como o da conta; fica só na memória (reabrir o app no meio: clique em Entrar de novo). */
const PENDENTE_MS = 10 * 60_000;

let sessao: SessaoGuardada | null | undefined; // undefined = ainda não lida neste processo
let pendente: LoginPendente | null = null;
let erro: string | null = null;
let renovando: Promise<SessaoGuardada | null> | null = null;
let aoMudar: (voltouDoNavegador: boolean) => void = () => { /* a janela Contas liga o dela */ };
/**
 * A janela Contas quer saber quando a sessão de staging muda (entrou, saiu, o login falhou) para reler a lista.
 * `voltouDoNavegador` diz que a mudança é o retorno do login: só aí a janela vem para a frente (sessão que vence em
 * segundo plano não rouba o foco de quem está em outra coisa).
 */
export const aoMudarStaging = (cb: (voltouDoNavegador: boolean) => void): void => { aoMudar = cb; };

function lerSessao(): SessaoGuardada | null {
  if (sessao !== undefined) return sessao;
  const f = ARQ();
  if (!fs.existsSync(f)) { sessao = null; return null; }
  try { sessao = parseSessao(JSON.parse(safeStorage.decryptString(fs.readFileSync(f)))); }
  // Arquivo que não decifra (chaveiro trocado, corrompido) não serve mais: apaga, para não reler e repetir o log a cada
  // releitura da janela, e diz na tela por que o login é pedido de novo.
  catch (e) { log(`[conta-staging] não decifrou conta-staging.bin: ${e instanceof Error ? e.message : String(e)}`); apagarSessao(); erro = "a sessão de staging guardada não pôde ser lida: entre de novo"; return null; }
  return sessao;
}
function gravarSessao(s: SessaoGuardada): void { sessao = { ...s, fotoLocal: null }; gravar(ARQ(), safeStorage.encryptString(JSON.stringify(sessao))); }
function apagarSessao(): void { sessao = null; try { fs.rmSync(ARQ(), { force: true }); } catch { /* ok */ } }
const pendenteValido = (): LoginPendente | null => (pendente !== null && Date.now() - Date.parse(pendente.em) < PENDENTE_MS ? pendente : null);

async function api(metodo: "GET" | "POST", rota: string, corpo: unknown = null, bearer: string | null = null): Promise<{ status: number; corpo: unknown }> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (corpo !== null) headers["content-type"] = "application/json";
  if (bearer !== null) headers.authorization = `Bearer ${bearer}`;
  try {
    const r = await fetch(`${URLS.staging.api}${rota}`, { method: metodo, headers, ...(corpo === null ? {} : { body: JSON.stringify(corpo) }), signal: AbortSignal.timeout(TEMPO_API_MS) });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  } catch (e) { return { status: 0, corpo: { erro: `sem resposta da API de staging (${e instanceof Error ? e.name === "TimeoutError" ? "tempo esgotado" : e.message : String(e)})` } }; }
}

/** Como a janela Contas mostra o staging: quem entrou, se há um login em curso, e o que deu errado. */
export function stagingDoAdmin(): StagingDoAdmin {
  const s = lerSessao();
  return { situacao: s !== null ? "dentro" : pendenteValido() !== null ? "entrando" : "fora", email: s?.conta.email ?? null, admin: s?.conta.admin != null, erro };
}

/** "Entrar no staging": abre a página de login do ambiente de teste no navegador e espera o retorno pelo esquema do app. */
export async function entrarNoStaging(): Promise<StagingDoAdmin> {
  erro = null;
  pendente = pendenteValido() ?? novoLogin();
  const url = urlDeLogin(URLS.staging.auth, { esquema: esquemaDe(produto()), state: pendente.state, challenge: pendente.challenge, app: produto().nome, versao: app.getVersion() });
  log(`[conta-staging] login: abrindo ${URLS.staging.auth} no navegador (state ${pendente.state.slice(0, 6)}…)`);
  try { await shell.openExternal(url); } catch (e) { pendente = null; erro = `não abriu o navegador: ${e instanceof Error ? e.message : String(e)}`; }
  return stagingDoAdmin();
}
export function sairDoStaging(): StagingDoAdmin { apagarSessao(); pendente = null; erro = null; aoMudar(false); return stagingDoAdmin(); }

/** O retorno do login que chegou pelo esquema do app é o do staging? (O `state` é o do login pendente daqui.) */
export const retornoEhDoStaging = (state: string): boolean => destinoDoRetorno(state, pendenteValido()) === "staging";
/** Troca o code do retorno pela sessão de staging. Chamado por conta.ts quando `retornoEhDoStaging`. */
export async function trocarRetornoDoStaging(code: string): Promise<void> {
  const p = pendenteValido();
  if (p === null) return;
  pendente = null;
  // O `POST /token` do app exige o device. Vai o mesmo deste Mac (device.json é um só para todos os apps), que passa a
  // constar na conta de staging do admin: é a única coisa que este módulo grava lá. Super admin não tem limite de
  // devices; num admin comum ele ocupa uma vaga da conta de teste dele (sem vaga fica pendente, e a leitura do admin
  // funciona do mesmo jeito, porque as rotas /admin só olham o papel).
  const resp = await api("POST", "/token", { grant: "code", code, verifier: p.verifier, device: devicePedido(true) });
  const s = resp.status === 200 ? parseSessao(resp.corpo) : null;
  if (s === null) { erro = resp.status === 200 ? "a API de staging devolveu uma sessão fora do formato" : erroDaApi(resp.status, resp.corpo); log(`[conta-staging] POST /token falhou (${resp.status}): ${erro}`); aoMudar(true); return; }
  gravarSessao(s); erro = null;
  log(`[conta-staging] entrou: ${s.conta.email}${s.conta.admin == null ? " (sem papel de admin no staging)" : ""}`);
  aoMudar(true);
}

async function token(): Promise<string | null> {
  const s = lerSessao();
  if (s === null) return null;
  if (!deveRenovar(s.expiraEm)) return s.acesso;
  if (renovando === null) renovando = renovar(s).finally(() => { renovando = null; });
  return (await renovando)?.acesso ?? null;
}
async function renovar(s: SessaoGuardada): Promise<SessaoGuardada | null> {
  const resp = await api("POST", "/token", { grant: "refresh", refresh: s.refresh });
  const novo = resp.status === 200 ? parseSessao(resp.corpo) : null;
  if (novo !== null) { gravarSessao(novo); return novo; }
  if (sessaoAcabou(resp.status)) { apagarSessao(); erro = "a sessão de staging acabou: entre de novo"; log(`[conta-staging] sessão acabou: ${erroDaApi(resp.status, resp.corpo)}`); aoMudar(false); return null; }
  return s; // rede ou API fora: o acesso guardado ainda pode valer
}

const SEM_SESSAO = "entre no staging para ver as contas de teste";
/** As contas do ambiente de teste (GET /admin/visao de staging). Nunca lança: o que deu errado vai no `estado`. */
export async function lerVisaoDoStaging(): Promise<VisaoContasAdmin> {
  const t = await token();
  if (t === null) return { estado: "sem-resposta", motivo: SEM_SESSAO };
  const r = await api("GET", "/admin/visao", null, t);
  return parseVisaoAdmin(r.status, r.corpo, "staging");
}
/** O diagnóstico de um device de uma conta de teste. */
export async function lerDiagnosticoDoStaging(contaId: unknown, deviceId: unknown): Promise<DiagnosticosDoDevice> {
  const rota = rotaDoDiagnostico(contaId, deviceId);
  if (rota === null) return { estado: "sem-resposta", motivo: "conta ou device fora do formato" };
  const t = await token();
  if (t === null) return { estado: "sem-resposta", motivo: SEM_SESSAO };
  const r = await api("GET", rota, null, t);
  return parseDiagnosticosDoAdmin(r.status, r.corpo);
}
/** O uso do compartilhado como a conta de teste o guarda (a máquina de produção manda para a conta de produção). */
export async function lerUsoCompartilhadoDoStaging(dias: unknown): Promise<UsoCompartilhadoLido> {
  const t = await token();
  if (t === null) return { estado: "sem-resposta", motivo: SEM_SESSAO };
  const r = await api("GET", rotaDoUsoCompartilhado(dias), null, t);
  return parseUsoCompartilhado(r.status, r.corpo);
}
/** A ficha de uma conta de teste no console de staging, no navegador (quem entra lá é a pessoa). */
export async function abrirFichaNoStaging(contaId: unknown): Promise<void> {
  const caminho = caminhoDaFicha(contaId);
  if (caminho === null) throw new Error("conta fora do formato");
  await shell.openExternal(`${URLS.staging.console}${caminho}`);
}
