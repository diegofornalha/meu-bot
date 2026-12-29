/**
 * Inspector (módulo do app, shared/inspector-modulo.ts): sobe sob demanda a interface oficial do MCP Inspector pelo `npx`, já apontada
 * para o controle externo (MCP) deste app, e a encerra quando o app fecha. Um processo por app, dividido pelas
 * janelas. O que é decisão (versão, linha de comando, ambiente, leitura da saída, mensagens) está em
 * inspector-core.ts; aqui só o processo, a porta e os arquivos.
 *
 * O controle externo precisa estar de pé para o Inspector ter com quem falar: abrir a página o sobe, sem gravar
 * "ligado" nem mexer no `pedidoOk` (loopback e Bearer continuam exigidos). A interface fala com ele por uma chave só
 * dela (controle-remoto.ts › abrirParaOInspector), que vai no arquivo de sessão: ela só entra com o módulo valendo
 * (ligado no app e com o adicional Controle externo na conta, lido a cada pedido) e deixa de existir quando a
 * interface para. Parar é sempre o conjunto: o processo, o arquivo e a chave (`pararInspector`).
 */
import { app } from "electron";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import type { InspectorAbrir } from "../../shared/ipc";
import { abrirParaOInspector, fecharParaOInspector } from "../controle-remoto/controle-remoto";
import { findNode } from "../maquina/localBackend";
import { log } from "../maquina/backend";
import { ERRO_MODULO_DESLIGADO, ERRO_PAROU_SUBINDO, INSPECTOR_VERSAO, PARTICAO_INSPECTOR, PRAZO_SUBIDA_MS, acharNpx, ambienteNpx, argsNpx, erroDaSubida, erroNodeAntigo, lerSaida, nodeServe, sessaoJson, urlPagina } from "./inspector-core";
import { inspectorLigadoAgora } from "./ligado";

interface Vivo { child: ChildProcess; porta: number; tokenApi: string; portaMcp: number; tokenMcp: string }
let vivo: Vivo | null = null;
let subindo: Promise<InspectorAbrir> | null = null;
/** O processo que está subindo agora, ainda sem a interface no ar: parar no meio da subida o encerra também. */
let nascendo: ChildProcess | null = null;
/** Sobe a cada parada: a subida que começou antes de uma parada não deixa processo, arquivo nem chave para trás. */
let paradas = 0;

const pasta = (): string => path.join(app.getPath("userData"), "inspector");
const arquivoSessao = (): string => path.join(pasta(), "sessao.json");

/** Uma porta livre em 127.0.0.1 (o Inspector recusa a porta 0: pedimos uma ao sistema e a soltamos). */
function portaLivre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => { const a = s.address(); const p = typeof a === "object" && a !== null ? a.port : 0; s.close(() => { if (p > 0) resolve(p); else reject(new Error("o sistema não deu uma porta livre")); }); });
  });
}

const versaoDoNode = (node: string): Promise<string> => new Promise((resolve) => { execFile(node, ["--version"], { timeout: 10_000 }, (_err, stdout) => resolve(String(stdout))); });

/** O npx sobe o node do Inspector como filho: o processo nasce líder de grupo e o grupo inteiro é encerrado. */
function matar(child: ChildProcess): void {
  const pid = child.pid;
  if (pid === undefined) return;
  try { process.kill(-pid, "SIGTERM"); } catch { try { child.kill("SIGTERM"); } catch { /* já saiu */ } }
}

/**
 * O controle do app de pé, pela chave do Inspector (controle-remoto.ts › abrirParaOInspector): não liga o controle
 * externo da pessoa nem entrega a chave dela. Devolve a porta e a chave, ou o erro em pt-BR (porta ocupada…).
 */
async function garantirControle(): Promise<{ porta: number; token: string } | { erro: string }> {
  try { return await abrirParaOInspector(pararInspector); }
  catch (e) { return { erro: `O controle externo (MCP) deste app não subiu: ${e instanceof Error ? e.message : String(e)}. Veja em Configurações › Controle externo (MCP).` }; }
}

async function subir(): Promise<InspectorAbrir> {
  // Módulo desligado, ou a conta sem o adicional: a interface não sobe, peça quem pedir (o IPC também confere antes).
  if (!inspectorLigadoAgora()) return { ok: false, erro: ERRO_MODULO_DESLIGADO };
  const vez = paradas;
  const controle = await garantirControle();
  // O módulo foi desligado (ou a conta perdeu o adicional) enquanto isto subia: a chave já não existe, nada sobe.
  if (vez !== paradas) return { ok: false, erro: ERRO_PAROU_SUBINDO };
  if ("erro" in controle) return { ok: false, erro: controle.erro };
  const portaMcp = controle.porta; const tokenMcp = controle.token;
  // Já de pé e apontado para a porta e a chave de agora: a mesma interface serve a todas as janelas.
  if (vivo !== null && vivo.portaMcp === portaMcp && vivo.tokenMcp === tokenMcp) return { ok: true, url: urlPagina(vivo.porta, portaMcp, vivo.tokenApi), particao: PARTICAO_INSPECTOR, versao: INSPECTOR_VERSAO };
  derrubar(); // a porta mudou em Configurações: sobe de novo com o arquivo de sessão novo (a chave é a mesma, e segue valendo)

  const node = findNode();
  const achado = acharNpx(node, (p) => { try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; } }, process.env["MEU_BOT_INSPECTOR_NPX"]);
  if ("erro" in achado) { log(`[inspector] sem npx (node=${node ?? "não achado"})`); return { ok: false, erro: achado.erro }; }
  if (node !== null) { const v = await versaoDoNode(node); if (!nodeServe(v)) { log(`[inspector] node antigo: ${v.trim()}`); return { ok: false, erro: erroNodeAntigo(v) }; } }

  const porta = await portaLivre();
  if (vez !== paradas) return { ok: false, erro: ERRO_PAROU_SUBINDO };
  const tokenApi = randomBytes(32).toString("hex");
  fs.mkdirSync(pasta(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(arquivoSessao(), sessaoJson(portaMcp, tokenMcp), { mode: 0o600 });
  fs.chmodSync(arquivoSessao(), 0o600); // o `mode` do writeFile só vale ao criar
  const PATH = [achado.pasta, "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", process.env["PATH"] ?? ""].join(":");
  const child = spawn(achado.npx, argsNpx(arquivoSessao()), { cwd: pasta(), detached: true, stdio: ["ignore", "pipe", "pipe"], env: ambienteNpx(process.env, { porta, tokenApi, pastaDados: pasta(), path: PATH }) });
  nascendo = child;
  log(`[inspector] subindo o MCP Inspector ${INSPECTOR_VERSAO} em 127.0.0.1:${porta} (npx=${achado.npx}, pid ${child.pid ?? "?"})`);

  return new Promise<InspectorAbrir>((resolve) => {
    let saida = ""; let decidido = false;
    const fim = (r: InspectorAbrir): void => { if (decidido) return; decidido = true; clearTimeout(prazo); if (nascendo === child) nascendo = null; resolve(r); };
    // Subida que falhou não deixa o arquivo de sessão no disco até o app fechar (a chave dele cai em abrirInspector).
    const falhou = (codigo: number | null): void => {
      if (decidido) return;
      const erro = vez !== paradas ? ERRO_PAROU_SUBINDO : erroDaSubida(saida, codigo); log(`[inspector] não subiu: ${erro}`);
      if (vivo?.child !== child) apagarSessao();
      fim({ ok: false, erro });
    };
    const prazo = setTimeout(() => { matar(child); falhou(null); }, PRAZO_SUBIDA_MS);
    const ler = (ch: Buffer): void => {
      if (decidido || vez !== paradas) return; // parado no meio da subida: o processo já recebeu o sinal, não vira "no ar"
      saida = (saida + ch.toString("utf8")).slice(-16_000);
      if (lerSaida(saida) === null) return;
      vivo = { child, porta, tokenApi, portaMcp, tokenMcp };
      log(`[inspector] no ar em 127.0.0.1:${porta}, ligado a 127.0.0.1:${portaMcp}/mcp`);
      fim({ ok: true, url: urlPagina(porta, portaMcp, tokenApi), particao: PARTICAO_INSPECTOR, versao: INSPECTOR_VERSAO });
    };
    child.stdout?.on("data", ler); child.stderr?.on("data", ler);
    child.on("error", (e) => { saida += `\n${e.message}`; falhou(null); });
    child.on("exit", (code) => {
      // Saiu sozinho com a interface no ar: o arquivo e a chave dela não ficam para trás.
      if (vivo?.child === child) { vivo = null; apagarSessao(); fecharParaOInspector(); log(`[inspector] o processo saiu (${code ?? "sinal"})`); }
      falhou(code ?? 1);
    });
  });
}

/**
 * Sobe (ou reaproveita) o Inspector e devolve o endereço da interface, ou o que falta, em pt-BR. Chamadas juntas dividem
 * a mesma subida. Não subiu (módulo desligado, falta o Node, a porta, o prazo…): nada fica para trás, nem o processo,
 * nem o arquivo de sessão, nem a chave da interface no controle externo.
 */
export function abrirInspector(): Promise<InspectorAbrir> {
  if (subindo !== null) return subindo;
  const p = subir()
    .catch((e: unknown): InspectorAbrir => ({ ok: false, erro: `O Inspector não subiu: ${e instanceof Error ? e.message : String(e)}` }))
    .then((r) => { if (!r.ok) pararInspector(); return r; })
    .finally(() => { if (subindo === p) subindo = null; });
  subindo = p;
  return p;
}

/** O processo (no ar ou ainda subindo) e o arquivo de sessão; a chave fica, para a subida que troca só a porta. */
function derrubar(): void {
  if (nascendo !== null) { matar(nascendo); nascendo = null; }
  if (vivo !== null) { matar(vivo.child); vivo = null; log("[inspector] encerrado"); }
  apagarSessao();
}

/**
 * Encerra a interface por inteiro: o processo, o arquivo de sessão e a chave dela no controle externo (quem a copiou
 * do arquivo não entra mais). Chamado ao desligar o módulo, quando ele deixa de valer e ao sair do app.
 */
export function pararInspector(): void { paradas++; derrubar(); fecharParaOInspector(); }

/**
 * A conta mudou (saiu, a licença foi relida): se o módulo deixou de valer com a interface de pé ou subindo, ela é
 * encerrada agora, sem esperar o próximo pedido bater no portão do controle externo.
 */
export function pararInspectorSemAcesso(): void {
  if ((vivo !== null || nascendo !== null || subindo !== null) && !inspectorLigadoAgora()) pararInspector();
}

function apagarSessao(): void { try { fs.rmSync(arquivoSessao(), { force: true }); } catch { /* sem o arquivo */ } }

/**
 * Na abertura do app: se a execução anterior caiu sem passar pelo `will-quit`, o arquivo de sessão ficou no disco. A
 * chave dele era só daquela execução e já não entra, mas o arquivo não fica: apaga antes de qualquer coisa. O
 * Inspector velho, se ainda vivo, fica sem dono e é substituído na próxima subida (porta e chave novas).
 */
export function limparSessaoAntiga(): void { if (vivo === null) apagarSessao(); }
