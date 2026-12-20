/**
 * "Permitir suporte" (suporte remoto): a pessoa deixa quem dá suporte mexer neste app, sem instalar nada, até ela
 * desligar (Configurações › Suporte) ou fechar o app. Não há prazo.
 * O caminho é todo do próprio app:
 * 1. O controle do app (controle-remoto.ts, MCP em 127.0.0.1) fica de pé e aceita um token novo, só desta sessão.
 * 2. O túnel que o app já tem até a máquina da janela abre um `-R` para ele (chave "suporte", sonda HTTP): na máquina,
 *    127.0.0.1:<porta> chega ao controle do app.
 * 3. Máquina, porta e token vão para a conta (POST /conta/devices/:id/suporte-remoto). Só o admin lê, e cada leitura
 *    fica na auditoria. O token nunca fica na máquina: lá o agente do Claude da própria pessoa o leria. O registro
 *    vale 30 min e o app o renova a cada 10: se o app morre sem avisar, o registro some sozinho.
 * Desliga pelo botão ou ao fechar o app. Tudo no log com "[suporte-remoto]".
 */
import { dialog, type BrowserWindow } from "electron";
import http from "node:http";
import { broadcast } from "../app/windows";
import { getControleRemoto, setControleRemoto } from "../app/settings";
import { caps, produto } from "../app/variant";
import { log, onReverseState, setReverseWanted } from "../maquina/tunnel";
import { abrirParaSuporte, estadoControleRemoto, fecharParaSuporte, reiniciarControleRemoto } from "../controle-remoto/controle-remoto";
import { ROTA_SUPORTE_VIVO, gerarToken } from "../controle-remoto/controle-remoto-core";
import { controleExternoLiberado } from "../controle-remoto/controle-externo-adicional";
import { suporteRemotoNaConta } from "../conta/conta";
import { marcarSuporte } from "./suporte-estado";
import { AVISO_PERMITIR_SUPORTE, SUPORTE_DESLIGADO, SUPORTE_REGISTRO_MS, SUPORTE_RENOVA_MS, SUPORTE_TENTA_MS, TITULO_PERMITIR_SUPORTE, aposRenovar, type SuporteRemotoEstado } from "../../shared/suporte-remoto";

const CHAVE = "suporte";
/** Quanto esperar o `-R` ficar de pé (a sonda da máquina passar) antes de desistir. */
const PRAZO_TUNEL_MS = 60_000;
const registro = (linha: string): void => log(`[suporte-remoto] ${linha}`);

interface Sessao { host: string; token: string; desde: number; porta: number | null; renovar: NodeJS.Timeout | null; falhas: number }
let sessao: Sessao | null = null;
let estado: SuporteRemotoEstado = SUPORTE_DESLIGADO;
let tirarOuvinte: (() => void) | null = null;

function mudar(e: SuporteRemotoEstado): void {
  estado = e;
  marcarSuporte(e.fase === "ligado");
  broadcast("suporte-remoto:estado", e);
}
export const suporteRemotoEstado = (): SuporteRemotoEstado => estado;

/** Conta à conta a porta de agora: no ligar, quando o túnel volta com outra porta, e a cada renovação do registro. */
async function contarNaConta(s: Sessao, porta: number): Promise<string | null> {
  const r = await suporteRemotoNaConta({ app: produto().nome, maquina: s.host, porta, token: s.token, expiraEm: new Date(Date.now() + SUPORTE_REGISTRO_MS).toISOString() }).catch((e: unknown) => ({ status: 0, corpo: { erro: e instanceof Error ? e.message : String(e) } }));
  if (r === null) return "Entre na sua conta no app para ligar o suporte.";
  if (r.status === 200) return null;
  const erro = (r.corpo as { erro?: unknown } | null)?.erro;
  return `A conta não aceitou ligar o suporte${typeof erro === "string" ? `: ${erro}` : ` (HTTP ${r.status})`}.`;
}

/** Pede a confirmação e liga. A janela é a da máquina pela qual o suporte vai chegar. */
export async function ligarSuporteRemoto(win: BrowserWindow | null, host: string): Promise<SuporteRemotoEstado> {
  if (sessao !== null || estado.fase === "ligando") return estado;
  const opcoes = { type: "warning" as const, buttons: ["Permitir suporte", "Cancelar"], defaultId: 1, cancelId: 1, message: TITULO_PERMITIR_SUPORTE, detail: AVISO_PERMITIR_SUPORTE };
  const ok = win === null ? await dialog.showMessageBox(opcoes) : await dialog.showMessageBox(win, opcoes);
  if (ok.response !== 0) return estado;
  mudar({ fase: "ligando", desde: null, erro: null });
  const token = gerarToken();
  let portaLocal: number;
  try { portaLocal = await abrirParaSuporte(token); } catch (e) { return falhar(`O controle do app não subiu: ${e instanceof Error ? e.message : String(e)}`); }
  const s: Sessao = { host, token, desde: Date.now(), porta: null, renovar: null, falhas: 0 };
  sessao = s;
  registro(`ligando: controle do app em 127.0.0.1:${portaLocal}, túnel de volta pela máquina ${host}`);

  // O -R: a primeira vez que fica de pé liga de verdade; se o túnel volta com outra porta, a conta fica sabendo.
  const primeiro = new Promise<number | null>((resolve) => {
    const prazo = setTimeout(() => resolve(null), PRAZO_TUNEL_MS);
    tirarOuvinte = onReverseState((h, chave, st, porta) => {
      if (h !== host || chave !== CHAVE || sessao !== s) return;
      if (st === "up" && porta !== null) {
        if (s.porta === null) { clearTimeout(prazo); s.porta = porta; resolve(porta); return; }
        if (porta !== s.porta) { s.porta = porta; registro(`o túnel voltou pela porta ${porta} da máquina`); void contarNaConta(s, porta).then((erro) => { if (erro !== null) registro(`não atualizei a conta: ${erro}`); }); }
      }
    });
  });
  setReverseWanted(host, { porta: portaLocal }, { chave: CHAVE, sonda: { tipo: "http", rota: ROTA_SUPORTE_VIVO } });
  const porta = await primeiro;
  if (sessao !== s) return estado; // desligaram no meio
  if (porta === null) return falhar("A conexão com a máquina não ficou de pé. Confira se a conversa responde e tente de novo.");
  const erro = await contarNaConta(s, porta);
  if (sessao !== s) return estado;
  if (erro !== null) return falhar(erro);
  // Sem prazo: o registro da conta é que vence (30 min), e o app o renova enquanto o suporte está ligado.
  agendarRenovacao(s, SUPORTE_RENOVA_MS);
  registro(`ligado: a máquina ${host} chega ao controle do app pela porta ${porta}`);
  mudar({ fase: "ligado", desde: new Date(s.desde).toISOString(), erro: null });
  return estado;
}

function falhar(motivo: string): SuporteRemotoEstado {
  registro(`não ligou: ${motivo}`);
  derrubar();
  mudar({ fase: "erro", desde: null, erro: `O suporte não ligou: ${motivo}` });
  return estado;
}

/**
 * A renovação do registro na conta. Falhou: tenta de novo a cada minuto, e a pessoa não fica com um "Suporte
 * conectado" que quem dá suporte já não encontra: depois de 30 falhas seguidas (o registro venceu), o suporte desliga
 * e o estado diz por quê (Configurações › Suporte e o aviso na conversa).
 */
function agendarRenovacao(s: Sessao, ms: number): void {
  s.renovar = setTimeout(() => { void renovar(s); }, ms);
  s.renovar.unref?.();
}
async function renovar(s: Sessao): Promise<void> {
  if (sessao !== s) return;
  const e = s.porta === null ? "sem a conexão com a máquina" : await contarNaConta(s, s.porta);
  if (sessao !== s) return;
  if (e === null) {
    if (s.falhas > 0) registro(`registro na conta renovado de novo, depois de ${s.falhas} falha(s)`);
    s.falhas = 0;
    agendarRenovacao(s, SUPORTE_RENOVA_MS);
    return;
  }
  s.falhas += 1;
  if (s.falhas === 1) registro(`não renovei o registro na conta: ${e}`);
  if (aposRenovar(false, s.falhas) === "tentar-logo") { agendarRenovacao(s, SUPORTE_TENTA_MS); return; }
  registro(`desligado (a conta não aceitou o registro ${s.falhas} vezes seguidas: ${e})`);
  derrubar();
  mudar({ fase: "erro", desde: null, erro: `O suporte foi desligado: a conta parou de aceitar o registro dele. ${e} Ligue de novo quando precisar.` });
  void suporteRemotoNaConta({ desligarApp: produto().nome }).catch(() => null);
}

/** Tira tudo o que é local (o -R, o token, o servidor se subiu só por isso). Não fala com a conta. */
function derrubar(): void {
  const s = sessao;
  sessao = null;
  tirarOuvinte?.(); tirarOuvinte = null;
  if (s !== null) { if (s.renovar !== null) clearTimeout(s.renovar); setReverseWanted(s.host, null, { chave: CHAVE }); }
  fecharParaSuporte();
}

/** Desliga (botão, fechar o app): o acesso cai na hora, e a conta apaga o registro. */
export async function desligarSuporteRemoto(porque: string): Promise<SuporteRemotoEstado> {
  if (sessao === null && estado.fase !== "ligando") { if (estado.fase === "erro") mudar(SUPORTE_DESLIGADO); return estado; }
  registro(`desligado (${porque})`);
  derrubar();
  mudar(SUPORTE_DESLIGADO);
  const r = await suporteRemotoNaConta({ desligarApp: produto().nome }).catch(() => null);
  if (r !== null && r.status !== 200) registro(`a conta não apagou o registro (HTTP ${r.status}); ele vence sozinho em até 30 min`);
  return estado;
}

/** Ao fechar o app: desliga sem esperar a conta (o -R e o token caem já; o registro, se o pedido não sair a tempo, vence sozinho em até 30 min). */
export function encerrarSuporteRemoto(): void {
  if (sessao === null) return;
  registro("desligado (o app fechou)");
  derrubar();
  marcarSuporte(false);
  void suporteRemotoNaConta({ desligarApp: produto().nome }).catch(() => null);
}

/**
 * A outra entrada do mesmo servidor, a da pessoa (Configurações › Controle externo), provada na mesma rodada: onde o
 * app tem o controle externo, ligado ele atende a chave dela (com o Host desta porta) e desligado a recusa. O que
 * estava gravado volta ao fim. Onde o app não o tem, nada a provar.
 */
async function provaDoControleDaPessoa(passo: (l: string) => void): Promise<void> {
  if (!caps().controleRemoto) { passo("controle externo da pessoa: este app não tem"); return; }
  const antes = getControleRemoto();
  const pedir = (porta: number, bearer: string): Promise<{ status: number; nomes: string[] }> => new Promise((resolve) => {
    const dados = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    const r = http.request({ host: "127.0.0.1", port: porta, path: "/mcp", method: "POST", agent: false, timeout: 30_000, headers: { host: `127.0.0.1:${porta}`, "content-type": "application/json", "content-length": Buffer.byteLength(dados), authorization: `Bearer ${bearer}` } }, (res) => {
      const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c));
      res.on("end", () => { let nomes: string[] = []; try { nomes = ((JSON.parse(Buffer.concat(cs).toString("utf8")) as { result?: { tools?: { name: string }[] } }).result?.tools ?? []).map((t) => t.name); } catch { nomes = []; } resolve({ status: res.statusCode ?? 0, nomes }); });
    });
    r.on("error", () => resolve({ status: 0, nomes: [] }));
    r.on("timeout", () => r.destroy(new Error("sem resposta em 30 s")));
    r.end(dados);
  });
  try {
    setControleRemoto({ ligado: true });
    await reiniciarControleRemoto();
    const estado = estadoControleRemoto();
    if (!estado.rodando) throw new Error(`controle externo da pessoa não subiu: ${estado.erro ?? "sem motivo"}`);
    const ligado = await pedir(estado.porta, estado.token);
    // Sem o adicional Controle externo (MCP) nem o Pro, a chave certa da pessoa recebe a recusa do adicional (403): o
    // canal chegou ao app e respondeu, que é o que a prova quer saber.
    if (!controleExternoLiberado()) {
      if (ligado.status !== 403) throw new Error(`controle externo da pessoa, sem o adicional: HTTP ${ligado.status}, esperava a recusa do adicional (403)`);
      passo(`controle externo da pessoa, sem o adicional: recusado como devia (HTTP 403) em 127.0.0.1:${estado.porta}`);
    } else {
      if (ligado.status !== 200 || !ligado.nomes.includes("app")) throw new Error(`controle externo da pessoa, ligado: HTTP ${ligado.status}, ${ligado.nomes.length} ferramentas`);
      passo(`controle externo da pessoa, ligado: ${ligado.nomes.length} ferramentas em 127.0.0.1:${estado.porta}`);
    }
    setControleRemoto({ ligado: false });
    await reiniciarControleRemoto();
    const desligado = await pedir(estado.porta, estado.token);
    if (desligado.status === 200) throw new Error("controle externo da pessoa, desligado: ainda atende a chave");
    passo(`controle externo da pessoa, desligado: ${desligado.status === 0 ? "a porta fechou" : `recusado (HTTP ${desligado.status})`}`);
  } finally {
    setControleRemoto({ ligado: antes.ligado });
    await reiniciarControleRemoto().catch(() => undefined);
  }
}

/**
 * A prova da fumaça (MEU_BOT_FUMACA_SUPORTE=1), no app instalado: abre o controle do app para um token de suporte e
 * fala com ele como quem dá suporte falaria do outro lado do `-R` (Host com outra porta). Confere: as ferramentas do
 * suporte aparecem (as de execução também); log, diagnóstico e ponte respondem pelas rotas no próprio processo (no
 * Windows não há socket Unix); a tela inteira vem como imagem; sem o token, e com o token da pessoa sem ela ter ligado
 * o controle, é 401; ao desligar, a porta fecha. O túnel em si é o mesmo `-R` TCP da ponte, que a prova dela cobre.
 */
export async function provaDoSuporte(): Promise<{ ok: boolean; estado: string; alias: string; erro: string | null; log: string[]; ms: number }> {
  const t0 = Date.now();
  const log: string[] = [];
  const passo = (l: string): void => { log.push(l); registro(`prova: ${l}`); };
  const token = gerarToken();
  let porta = 0;
  const pedir = (corpo: unknown, bearer: string | null): Promise<{ status: number; json: unknown }> => new Promise((resolve) => {
    const dados = JSON.stringify(corpo);
    const r = http.request({ host: "127.0.0.1", port: porta, path: "/mcp", method: "POST", agent: false, timeout: 60_000, headers: { host: "127.0.0.1:59999", "content-type": "application/json", "content-length": Buffer.byteLength(dados), ...(bearer === null ? {} : { authorization: `Bearer ${bearer}` }) } }, (res) => {
      const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c));
      res.on("end", () => { let json: unknown = null; try { json = JSON.parse(Buffer.concat(cs).toString("utf8")); } catch { json = null; } resolve({ status: res.statusCode ?? 0, json }); });
    });
    r.on("error", (e) => resolve({ status: 0, json: { erro: e.message } }));
    r.on("timeout", () => r.destroy(new Error("sem resposta em 60 s")));
    r.end(dados);
  });
  const ferramenta = async (nome: string, args: Record<string, unknown> = {}): Promise<{ texto: string; imagem: boolean }> => {
    const r = await pedir({ jsonrpc: "2.0", id: nome, method: "tools/call", params: { name: nome, arguments: args } }, token);
    const res = (r.json as { result?: { isError?: boolean; content?: { type: string; text?: string; data?: string }[] } } | null)?.result;
    if (r.status !== 200 || res === undefined) throw new Error(`${nome}: HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`);
    const texto = (res.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
    if (res.isError === true) throw new Error(`${nome}: ${texto.slice(0, 300)}`);
    return { texto, imagem: (res.content ?? []).some((c) => c.type === "image" && (c.data ?? "").length > 1000) };
  };
  try {
    porta = await abrirParaSuporte(token);
    marcarSuporte(true);
    passo(`controle do app em 127.0.0.1:${porta}`);
    // A sonda que a máquina faz pelo -R (GET, sem token): 200 enquanto o suporte está ligado.
    const vivo = await new Promise<number>((resolve) => { const r = http.request({ host: "127.0.0.1", port: porta, path: ROTA_SUPORTE_VIVO, method: "GET", agent: false, timeout: 10_000, headers: { host: "127.0.0.1:59999" } }, (res) => { res.resume(); resolve(res.statusCode ?? 0); }); r.on("error", () => resolve(0)); r.end(); });
    if (vivo !== 200) throw new Error(`sonda ${ROTA_SUPORTE_VIVO}: HTTP ${vivo} (esperava 200)`);
    passo("sonda do túnel: 200");
    const ini = await pedir({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "prova", version: "1" } } }, token);
    if (ini.status !== 200) throw new Error(`initialize: HTTP ${ini.status}`);
    const lista = await pedir({ jsonrpc: "2.0", id: 2, method: "tools/list" }, token);
    const nomes = ((lista.json as { result?: { tools?: { name: string }[] } } | null)?.result?.tools ?? []).map((t) => t.name);
    // O "Este computador" só entra na lista do app que o tem (a lista segue a ficha: controle-remoto-core.ts › motivoDaFalta).
    const temPonte = caps().ponteLocal;
    for (const n of ["tela_print", "diagnostico", "log_ler", "ui_clicar", ...(temPonte ? ["ponte_estado"] : [])]) if (!nomes.includes(n)) throw new Error(`tools/list sem ${n}`);
    if (!temPonte && nomes.includes("ponte_estado")) throw new Error("tools/list com ponte_estado num app sem o Este computador");
    if (nomes.some((n) => n.startsWith("nav_")) !== (caps().agenteNavegador && caps().navegador)) throw new Error("tools/list: as nav_* não seguem o Navegador do agente deste app");
    passo(`${nomes.length} ferramentas, com as de execução`);
    const lg = await ferramenta("log_ler", { linhas: 5 });
    passo(`log_ler: ${lg.texto.length} caracteres`);
    const dg = await ferramenta("diagnostico");
    if (!/"plataforma"/.test(dg.texto)) throw new Error(`diagnostico sem a plataforma: ${dg.texto.slice(0, 200)}`);
    passo("diagnostico: ok");
    if (temPonte) { const pt = await ferramenta("ponte_estado"); passo(`ponte_estado: ${pt.texto.slice(0, 120).replace(/\s+/g, " ")}`); }
    else {
      // Ferramenta que o app não tem: responde na hora, com o motivo.
      const r = await pedir({ jsonrpc: "2.0", id: "falta", method: "tools/call", params: { name: "ponte_estado", arguments: {} } }, token);
      const txt = JSON.stringify(r.json);
      if (!/não está disponível/.test(txt)) throw new Error(`ponte_estado num app sem o Este computador: ${txt.slice(0, 200)}`);
      passo("ponte_estado: este app não tem (recusada na hora)");
    }
    const tela = await ferramenta("tela_print");
    if (!tela.imagem) throw new Error("tela_print não trouxe imagem");
    passo("tela_print: imagem da tela inteira");
    // Recusa: 401 (sem token, ou o controle da pessoa desligado) ou 421 (o controle dela ligado, mas o Host é o de lá).
    const recusa = (st: number): boolean => st === 401 || st === 421;
    const sem = await pedir({ jsonrpc: "2.0", id: 3, method: "tools/list" }, null);
    if (!recusa(sem.status)) throw new Error(`sem token: HTTP ${sem.status} (esperava recusa)`);
    const outro = await pedir({ jsonrpc: "2.0", id: 4, method: "tools/list" }, "0".repeat(64));
    if (!recusa(outro.status)) throw new Error(`outro token: HTTP ${outro.status} (esperava recusa)`);
    passo(`sem o token do suporte: recusado (HTTP ${sem.status}, ${outro.status})`);
    marcarSuporte(false);
    fecharParaSuporte();
    await new Promise((r) => setTimeout(r, 300));
    const depois = await pedir({ jsonrpc: "2.0", id: 5, method: "tools/list" }, token);
    if (depois.status !== 0 && !recusa(depois.status)) throw new Error(`depois de desligar: HTTP ${depois.status}`);
    passo(`desligado: ${depois.status === 0 ? "a porta fechou" : "o token não vale mais"}`);
    await provaDoControleDaPessoa(passo);
    return { ok: true, estado: "pronto", alias: "suporte", erro: null, log, ms: Date.now() - t0 };
  } catch (e) {
    marcarSuporte(false); fecharParaSuporte();
    const erro = e instanceof Error ? e.message : String(e);
    passo(`falhou: ${erro}`);
    return { ok: false, estado: "falhou", alias: "suporte", erro, log, ms: Date.now() - t0 };
  }
}
