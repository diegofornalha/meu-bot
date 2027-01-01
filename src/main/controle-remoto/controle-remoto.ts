/**
 * Controle externo (MCP): o servidor que deixa um cliente MCP deste computador (Claude Code, Cursor…) controlar o app, no
 * molde do Remote Control do Rambox. HTTP em 127.0.0.1:<porta>, só `POST /mcp`, `Authorization: Bearer <token>`,
 * sem sessão (cada pedido é um JSON-RPC completo com resposta JSON), sem CORS. Toda ferramenta é repassada aos
 * sockets que o app já publica (term-api.ts, com as rotas do terminal e do app; nav-api.ts), exatamente como o
 * scripts/app-mcp.mjs faz de fora: o selo de quem mexeu, a posse das abas e o registro de depuração são os mesmos.
 * Desligado até a pessoa ligar em Configurações; o token fica gravado ao desligar (religar não obriga a reconfigurar
 * os clientes; "Gerar outro" é o que invalida). O cliente da pessoa é o adicional Controle externo (MCP): sem ele (nem
 * o Pro), a chave dela é recusada com o aviso de onde assinar, e o que ela vê segue os grupos que escolheu. O "Permitir
 * suporte" e as chaves internas (a da página própria dos derivados e a do Inspector, que só vale com o módulo dele
 * ligado) usam o mesmo servidor e não passam por isso.
 */
import { app, type BrowserWindow } from "electron";
import http from "node:http";
import type { ControleRemotoView } from "../../shared/ipc";
import { registrarAcao } from "../app/depuracao";
import { getControleRemoto, setControleRemoto } from "../app/settings";
import { appTitle, caps, produto } from "../app/variant";
import { inspectorLigadoAgora } from "../inspector/ligado";
import { allMainWindows, broadcast, hostOfWindow, sendWhenLoaded } from "../app/windows";
import { log } from "../maquina/backend";
import { navAberto, navAtender } from "../navegador/nav-api";
import { termSocketPath } from "../terminal/term-api";
import { estadoClientes } from "./clientes-mcp";
import { controleExternoLiberado, pedeModulo, semPaginasDoControle } from "./controle-externo-adicional";
import { DONO_SUPORTE, MAX_CORPO, configClaudeCode, ficaDepoisDoInspector, ficaDepoisDoSuporte, configCursor, decidirNavegador, donoDe, entradaDoControle, erroRpc, gerarToken, responderJsonRpc, roteador, urlMcp } from "./controle-remoto-core";
import { atenderNoApp } from "../terminal/term-api";

let servidor: http.Server | null = null;
let portaAtiva = 0;
let erroAtual: string | null = null;
/** Token do "Permitir suporte", só da sessão dele (nunca gravado); "" = suporte desligado. */
let tokenSuporte = "";
/** O servidor subiu só por causa do suporte (a pessoa não ligou o controle externo): desce quando o suporte desliga. */
let soParaSuporte = false;
/**
 * Chave interna, só desta sessão do app (nunca gravada, nem em arquivo): a página própria dos derivados fala com o
 * controle por ela, sem ligar o controle da pessoa nem depender do adicional. "" = ninguém pediu ainda.
 */
let tokenInterno = "";
/**
 * Chave só do Inspector, desta sessão. É a única que vai para o disco (o arquivo de sessão da interface, 0600 na pasta
 * de dados), e por isso tem vida curta: só entra com o módulo dele valendo (lido a cada pedido, em `handle`) e deixa
 * de existir quando a interface para (`fecharParaOInspector`). "" = a interface não está de pé.
 */
let tokenInspector = "";
/** O que encerra a interface do Inspector (inspector.ts › pararInspector), para o portão chamar quando o módulo deixa de valer. */
let aoPerderInspector: (() => void) | null = null;
/** O servidor está de pé (ou deve ficar) por uma chave interna: a da página própria de um derivado ou a do Inspector. */
const usoInterno = (): boolean => tokenInterno !== "" || tokenInspector !== "";

/**
 * A página própria de um derivado (garantir.ts) precisa do controle de pé: sobe o servidor se não está (sem gravar
 * "ligado" nas configurações da pessoa) e devolve a porta e a chave interna. Lança se o servidor não subiu. Depois de
 * aberto por ela, o servidor fica de pé até o app fechar.
 */
export async function abrirParaUsoInterno(): Promise<{ porta: number; token: string }> {
  if (tokenInterno === "") tokenInterno = gerarToken();
  if (servidor === null) await startControleRemoto();
  if (servidor === null) throw new Error(erroAtual ?? "o controle do app não subiu");
  return { porta: portaAtiva, token: tokenInterno };
}

/**
 * O Inspector vai subir (inspector.ts): o controle de pé e a chave dele, criada agora se a interface não estava no ar.
 * `aoPerder` encerra a interface; o portão o chama no pedido em que vê o módulo desligado ou a conta sem o adicional.
 * Lança se o servidor não subiu, ou se a interface foi parada enquanto ele subia.
 */
export async function abrirParaOInspector(aoPerder: () => void): Promise<{ porta: number; token: string }> {
  if (tokenInspector === "") tokenInspector = gerarToken();
  aoPerderInspector = aoPerder;
  if (servidor === null) await startControleRemoto();
  if (servidor === null) { fecharParaOInspector(); throw new Error(erroAtual ?? "o controle do app não subiu"); }
  // Parado enquanto o servidor subia: a chave já foi embora, e o servidor que subiu só para ela não fica de pé.
  if (tokenInspector === "") { descerSemInspector(); throw new Error("o Inspector foi desligado enquanto subia"); }
  return { porta: portaAtiva, token: tokenInspector };
}
/**
 * A interface do Inspector parou: a chave dela deixa de existir (quem a copiou do arquivo de sessão não entra mais) e
 * o servidor desce se só ela o segurava.
 */
export function fecharParaOInspector(): void {
  if (tokenInspector === "") return;
  tokenInspector = ""; aoPerderInspector = null;
  descerSemInspector();
}
/** Sem a chave do Inspector, o servidor só fica de pé se outro o segura (controle-remoto-core.ts › ficaDepoisDoInspector). */
function descerSemInspector(): void {
  if (!ficaDepoisDoInspector(getControleRemoto().ligado, caps().controleRemoto, tokenSuporte !== "", tokenInterno !== "")) stopControleRemoto();
}

/**
 * "Permitir suporte" (suporte-remoto.ts): o servidor fica de pé (sobe se a pessoa não o ligou) e aceita também o
 * token desta sessão, de qualquer porta do loopback (chega pelo `-R` da máquina). Devolve a porta local, ou lança
 * se o servidor não subiu.
 */
export async function abrirParaSuporte(token: string): Promise<number> {
  tokenSuporte = token;
  if (servidor === null) { await startControleRemoto(); soParaSuporte = servidor !== null; }
  if (servidor === null) { tokenSuporte = ""; throw new Error(erroAtual ?? "o controle do app não subiu"); }
  return portaAtiva;
}
/**
 * Desliga o acesso do suporte; o servidor só desce se subiu por causa dele. Fica de pé só onde subiria sozinho: a
 * pessoa ligou o controle externo e este app o tem (sem a capacidade, a chave gravada não pode manter a porta aberta).
 */
export function fecharParaSuporte(): void {
  tokenSuporte = "";
  if (soParaSuporte) { soParaSuporte = false; if (!ficaDepoisDoSuporte(getControleRemoto().ligado, caps().controleRemoto) && !usoInterno()) stopControleRemoto(); }
}
/** A pessoa desligou em Configurações: grava e derruba o servidor, menos se o Inspector ou um derivado o usam. */
export function desligarPelaPessoa(): void {
  if (!usoInterno()) stopControleRemoto();
  setControleRemoto({ ligado: false });
}
/**
 * O módulo do Controle externo saiu da última máquina deste app (a pessoa o desligou ou removeu): o controle dela
 * desliga, como se ela o desligasse em Configurações (a chave fica guardada), e as janelas ficam sabendo. É o que o
 * "Desligar" do cartão quer dizer. No app que não pede o módulo, nada muda.
 */
export function desligarSemModulo(): void {
  if (!pedeModulo() || !getControleRemoto().ligado) return;
  log("[mcp] o módulo saiu de todas as máquinas: desligando o controle externo");
  desligarPelaPessoa();
  broadcast("controle-remoto:changed", estadoControleRemoto());
}

/** Porta em uso (ou a que vai ser usada): a gravada, senão a padrão da variante. */
export const portaControleRemoto = (): number => getControleRemoto().porta ?? produto().portaMcp;

export function estadoControleRemoto(): ControleRemotoView {
  const c = getControleRemoto();
  const porta = portaControleRemoto();
  const nome = appTitle().replace(/\s.*$/, ""); // "meu-bot-staging 0.80.0" → "meu-bot-staging"
  return {
    ligado: c.ligado, execucao: c.execucao, grupos: c.grupos, porta, portaPadrao: produto().portaMcp, token: c.token, rodando: servidor !== null, erro: erroAtual, url: urlMcp(porta), nome,
    configClaudeCode: c.token === "" ? "" : configClaudeCode(nome, porta, c.token, process.platform === "win32"),
    configCursor: c.token === "" ? "" : configCursor(nome, porta, c.token),
    clientes: estadoClientes(nome, porta, c.token),
  };
}

/** Sobe o servidor com o que está gravado (gera o token se ainda não há). Porta ocupada vira `erro` no estado, não exceção. */
export async function startControleRemoto(): Promise<void> {
  if (servidor !== null) return;
  const c = getControleRemoto();
  if (c.token === "") setControleRemoto({ token: gerarToken() });
  const porta = portaControleRemoto();
  const s = http.createServer((req, res) => { void handle(req, res); });
  s.on("clientError", (err: NodeJS.ErrnoException, socket) => {
    const body = JSON.stringify(erroRpc(null, -32000, `pedido malformado (${err.code ?? "erro"})`));
    if (socket.writable) socket.end(`HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`);
  });
  try {
    await new Promise<void>((resolve, reject) => { s.once("error", reject); s.listen(porta, "127.0.0.1", () => { s.off("error", reject); resolve(); }); });
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    erroAtual = code === "EADDRINUSE" ? `a porta ${porta} já está em uso neste computador; escolha outra` : `não subiu: ${e instanceof Error ? e.message : String(e)}`;
    log(`[mcp] controle externo não subiu em 127.0.0.1:${porta}: ${erroAtual}`);
    return;
  }
  servidor = s; portaAtiva = porta; erroAtual = null;
  log(`[mcp] controle externo em ${urlMcp(porta)}`);
}
export function stopControleRemoto(): void {
  const s = servidor; if (s === null) return;
  servidor = null; portaAtiva = 0;
  s.close();
  log("[mcp] controle externo desligado");
}
/** Porta ou token novos: derruba e sobe de novo (só se está ligado, ou se o Inspector ou um derivado o usam). */
export async function reiniciarControleRemoto(): Promise<void> {
  stopControleRemoto();
  erroAtual = null;
  if (getControleRemoto().ligado || usoInterno()) await startControleRemoto();
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  // Só estes cabeçalhos: nada de CORS. Uma página no navegador não deve conseguir falar com o servidor.
  const send = (code: number, body: unknown): void => { const s = JSON.stringify(body); res.writeHead(code, { "Content-Type": "application/json; charset=UTF-8", "Content-Length": Buffer.byteLength(s) }); res.end(s); };
  // Sem a capacidade neste app, a chave gravada da pessoa não abre nada (o servidor só está de pé pelo suporte).
  // O portão do adicional (Pro, o adicional ou super admin, pela licença guardada da conta) é lido a cada pedido:
  // sem ele, a chave certa recebe o aviso de onde assinar (ERRO_SEM_ADICIONAL), e nada do que está gravado muda.
  const gravado = getControleRemoto();
  const c = { ...gravado, ligado: gravado.ligado && caps().controleRemoto, liberado: controleExternoLiberado() };
  // A chave do Inspector só entra com o módulo dele valendo agora. Com a interface de pé e o módulo sem valer (a pessoa
  // desligou, ou a conta perdeu o adicional: a licença também vence pelo relógio, sem evento nenhum), este pedido, de
  // quem for, encerra a interface, e a chave que está no arquivo de sessão deixa de existir.
  const inspector = { token: tokenInspector, ligado: inspectorLigadoAgora() };
  const entrada = entradaDoControle(req, portaAtiva, c, tokenSuporte, tokenInterno, inspector);
  if (inspector.token !== "" && !inspector.ligado) { try { aoPerderInspector?.(); } catch (e) { log(`[mcp] não encerrei o Inspector: ${e instanceof Error ? e.message : String(e)}`); } }
  // A sonda da máquina (o -R do suporte chegou ao app): 200 vazio, sem registro.
  if (entrada.tipo === "vivo") { send(200, { ok: true }); return; }
  const suporte = entrada.tipo === "suporte";
  // O suporte e a chave interna veem todas as ferramentas do app; só o cliente da pessoa segue os grupos dela.
  const todas = suporte || entrada.tipo === "interno";
  const ok = entrada.tipo === "recusa" ? { ok: false as const, status: entrada.status, erro: entrada.erro } : { ok: true as const };
  if (!ok.ok) {
    if (ok.status === 405) res.setHeader("Allow", "POST");
    send(ok.status, erroRpc(null, -32000, ok.erro));
    // Um programa de fora com o token errado (ou de outra origem): o app recusou, como devia. No log é "negado", não ERRO.
    if (ok.status === 401 || ok.status === 403 || ok.status === 421) registrarAcao({ origem: "mcp", dono: null, rota: req.url ?? "/", corpo: {}, t0: Date.now(), erro: `${ok.status}: ${ok.erro}`, negado: true });
    return;
  }
  const chunks: Buffer[] = []; let tamanho = 0;
  for await (const ch of req) { tamanho += (ch as Buffer).length; if (tamanho > MAX_CORPO) { send(413, erroRpc(null, -32000, "pedido grande demais")); req.destroy(); return; } chunks.push(ch as Buffer); }
  let msg: unknown;
  try { msg = JSON.parse(Buffer.concat(chunks).toString("utf8") || "null"); } catch { send(400, erroRpc(null, -32700, "JSON inválido")); return; }
  // O suporte age na interface (a pessoa confirmou isso ao ligar): as ferramentas de execução valem para ele.
  const dono = suporte ? DONO_SUPORTE : donoDe(req.headers["x-meu-bot-cliente"]);
  const r = await responderJsonRpc(msg, (nome, args) => chamar(nome, args, dono), { nome: estadoControleRemoto().nome, versao: app.getVersion(), app: { caps: { ...caps(), semPaginas: semPaginasDoControle(), inspector: inspector.ligado }, execucao: suporte || c.execucao, suporte, windows: process.platform === "win32", grupos: todas ? null : c.grupos } });
  if (r === null) { res.writeHead(202); res.end(); return; }
  send(200, r);
}

/* ---------- As ferramentas: tudo pelos sockets do próprio app ---------- */
type Dono = ReturnType<typeof donoDe>;
async function chamar(nome: string, args: Record<string, unknown>, dono: Dono): Promise<unknown> {
  const d = roteador(nome, args);
  // As rotas do app e do terminal: no próprio processo (o mesmo registro do socket; no Windows não há socket Unix).
  if (d.alvo === "terminal") {
    const r = await atenderNoApp(`/${d.rota}`, d.corpo ?? {}, dono);
    if (r.status !== 200) throw new Error((r.corpo as { erro?: string } | null)?.erro ?? `HTTP ${r.status}`);
    return r.corpo;
  }
  // Só chega aqui o app que tem o Navegador do agente (controle-remoto-core.ts › motivoDaFalta responde antes pelos outros).
  // O Navegador é do mesmo processo: a ação roda aqui, com a identidade de quem pede (o selo "✳️ Cursor (MCP) · digitou").
  const host = await navegadorAberto(d.maquina);
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, reject) => { relogio = setTimeout(() => reject(new Error("o app não respondeu em 90 s")), NAV_ACAO_PRAZO_MS); });
  try {
    const r = await Promise.race([navAtender(host, d.rota, d.corpo, dono), prazo]);
    if (r.status !== 200) throw new Error((r.corpo as { erro?: string } | null)?.erro ?? `HTTP ${r.status}`);
    return r.corpo;
  } finally { clearTimeout(relogio); }
}

/** Quanto tempo esperar o serviço do Navegador subir depois de pedir à janela que abra a aba. */
const NAV_ABRIR_PRAZO_MS = 15_000;
/** Quanto uma ação do Navegador pode levar antes de o controle externo desistir dela. */
const NAV_ACAO_PRAZO_MS = 90_000;
/**
 * O Navegador da máquina pedida (ou da única aberta). O serviço só existe com a aba Navegador aberta e o 🤖 ligado;
 * com a aba fechada mas a janela da máquina aberta, pede ao renderer que abra a aba (em segundo plano) e espera o
 * serviço. Sem ele no prazo, o 🤖 "agente pode usar" está desligado nessa máquina: só a pessoa religa.
 */
async function navegadorAberto(maquina: string | undefined): Promise<string> {
  const janelas = allMainWindows().map((w) => ({ win: w, host: hostOfWindow(w) })).filter((x): x is { win: BrowserWindow; host: string } => x.host !== undefined);
  const abertos = janelas.map((x) => x.host).filter((h) => navAberto(h));
  const d = decidirNavegador(maquina, abertos, janelas.map((x) => x.host));
  if (d.acao === "erro") throw new Error(d.erro);
  if (d.acao === "socket") return d.host;
  const win = janelas.find((x) => x.host === d.host)!.win;
  log(`[controle remoto] Navegador de ${d.host} fechado: pedindo à janela que abra a aba`);
  sendWhenLoaded(win, "browser:ask", { kind: "open" });
  const fim = Date.now() + NAV_ABRIR_PRAZO_MS;
  while (Date.now() < fim) {
    await new Promise((r) => setTimeout(r, 300));
    if (navAberto(d.host)) return d.host;
  }
  throw new Error(`o Navegador de "${d.host}" não subiu em ${NAV_ABRIR_PRAZO_MS / 1000} s: o 🤖 "agente pode usar" deve estar desligado nessa máquina; ligue na aba Navegador`);
}
