import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const { FERRAMENTAS, FERRAMENTAS_EXECUCAO, PAGINAS_APP, VERSAO_PROTOCOLO, ferramenta, ferramentasDoApp, motivoDaFalta, paginasDoControle, paginasDeDividir, partesDoEstado, negociarVersao, roteador, donoDe, pedidoOk, responderJsonRpc, gerarToken, isToken, isPortaMcp, configClaudeCode, configCursor, urlMcp, erroRpc, entradaMcp, deeplinkCursor, estadoCliente, estadoClaudeCode, isClienteMcp } = req("../../dist/main/controle-remoto/controle-remoto-core.js");
const { PRODUTOS, capsFor } = req("../../dist/main/app/variant-core.js");
const { normalizeSettings, defaultSettings } = req("../../dist/main/app/settings-normalize.js");

const TOKEN = "a".repeat(64);
const okReq = (extra = {}) => ({ method: "POST", url: "/mcp", headers: { host: "127.0.0.1:7830", authorization: `Bearer ${TOKEN}`, "content-type": "application/json", ...extra } });
// O app com tudo: o meu-bot-staging do Mac com o "Este computador", numa sessão de suporte (a tela inteira só existe nela).
const CAPS_TUDO = { ...capsFor("client-staging", "1.0.0", "darwin"), ponteLocal: true };
const APP = (extra = {}) => ({ caps: CAPS_TUDO, execucao: true, suporte: true, windows: false, ...extra });
const ferramentasVisiveis = (execucao) => ferramentasDoApp(APP({ execucao }));
const INFO = { nome: "meu-bot", versao: "1.2.3", app: APP() };
// O app enxuto de máquina fixa no Windows, com a ficha do Compartilhado (as páginas que ela tira, a máquina, a ponte).
const CAPS_ENXUTO = { ...capsFor("client-staging", "1.0.0", "win32"), maquinaFixa: "maquina-do-app", ponteLocal: true, semPaginas: ["computador", "gmail", "conta-google", "acervo", "whatsapp", "navegador", "modo-gratis"] };
// Só o meu-bot-admin fala como Suporte Claude: no app da pessoa estas não aparecem.
const SO_ADMIN = ["suporte_enviar", "suporte_mensagens"];
const ENXUTO = (extra = {}) => ({ caps: CAPS_ENXUTO, execucao: true, suporte: false, windows: true, ...extra });

test("catálogo: as ferramentas do app-mcp (menos apps/app_abrir) mais as do app; cada uma com schema e anotações", () => {
  const nomes = FERRAMENTAS.map((f) => f.name);
  for (const n of ["terminais", "terminal_abrir", "terminal_ler", "terminal_digitar", "terminal_fechar", "tela_dividir", "tela_juntar", "nav_abas", "nav_abrir", "nav_ler", "nav_clicar", "nav_digitar", "nav_tecla", "nav_print", "nav_recarregar", "nav_voltar", "nav_js", "nav_fechar", "nota", "depuracao", "app", "uso", "janela_abrir", "pagina_abrir", "tema", "print_janela", "ui_ler", "ui_clicar", "ui_digitar", "ui_tecla", "ui_gravacao", "erros_ler", "log_ler", "comando_listar", "comando_rodar", "conversa_enviar", "estado", "conversas_listar", "conversa_ler", "menu_ler", "menu_escolher", "conversa_exportar"]) assert.ok(nomes.includes(n), `falta ${n}`);
  assert.ok(!nomes.includes("apps") && !nomes.includes("app_abrir"), "de dentro do app não se abre outro app");
  assert.equal(new Set(nomes).size, nomes.length, "nome repetido");
  for (const f of FERRAMENTAS) { assert.equal(f.inputSchema.type, "object"); assert.equal(typeof f.annotations.readOnlyHint, "boolean"); assert.ok(f.description.length > 10); assert.equal("outputSchema" in f, false, "sem outputSchema o resultado vai só como texto"); }
  assert.equal(ferramenta("nav_fechar").annotations.destructiveHint, true);
  assert.equal(ferramenta("terminal_digitar").annotations.destructiveHint, true, "rodar um comando no shell da pessoa é destrutivo para o cliente pedir confirmação");
  assert.equal(ferramenta("nav_js").annotations.destructiveHint, true);
  assert.equal(ferramenta("nav_clicar").annotations.destructiveHint, false);
  assert.equal(ferramenta("terminais").annotations.readOnlyHint, true);
  assert.deepEqual(ferramenta("pagina_abrir").inputSchema.properties.pagina.enum, [...PAGINAS_APP]);
});

test("execução (terminal_digitar, nav_js e agir na interface do app) só aparece com o interruptor ligado", () => {
  assert.deepEqual([...FERRAMENTAS_EXECUCAO], ["terminal_digitar", "nav_js", "ui_clicar", "ui_digitar", "ui_tecla", "comando_rodar", "conversa_enviar", "menu_escolher", "suporte_enviar"]);
  const sem = ferramentasVisiveis(false).map((f) => f.name);
  assert.ok(!sem.includes("terminal_digitar") && !sem.includes("nav_js"));
  // Um clique na interface do app desconecta o WhatsApp ou sai da conta: agir nela é execução; ler, não.
  assert.ok(!sem.includes("ui_clicar") && !sem.includes("ui_digitar") && !sem.includes("ui_tecla"));
  assert.ok(sem.includes("ui_ler") && sem.includes("print_janela"));
  for (const n of ["ui_clicar", "ui_digitar", "ui_tecla"]) assert.equal(ferramenta(n).annotations.destructiveHint, true, n);
  assert.equal(ferramenta("ui_ler").annotations.readOnlyHint, true);
  assert.ok(sem.includes("terminal_ler") && sem.includes("nav_clicar") && sem.includes("nav_digitar"), "ler, clicar e digitar em campos continuam");
  assert.equal(ferramentasVisiveis(true).length, FERRAMENTAS.length - SO_ADMIN.length);
});

test("roteador: tudo vai para um socket do app (terminal, com as rotas do app, ou Navegador); desconhecida lança", () => {
  assert.deepEqual(roteador("terminais", {}), { alvo: "terminal", rota: "terminais" });
  assert.deepEqual(roteador("terminal_abrir", { maquina: "colima" }), { alvo: "terminal", rota: "abrir", corpo: { maquina: "colima" } });
  assert.deepEqual(roteador("terminal_abrir", {}), { alvo: "terminal", rota: "abrir", corpo: {} });
  assert.deepEqual(roteador("terminal_ler", { id: "t1", linhas: 20 }), { alvo: "terminal", rota: "ler", corpo: { id: "t1", linhas: 20 } });
  assert.deepEqual(roteador("terminal_fechar", { id: "t1", maquina: "x" }), { alvo: "terminal", rota: "fechar", corpo: { id: "t1" } });
  assert.equal(ferramenta("terminal_fechar").annotations.destructiveHint, true);
  assert.deepEqual(roteador("tela_dividir", { pagina: "navegador", maquina: "colima" }), { alvo: "terminal", rota: "dividir", corpo: { pagina: "navegador", maquina: "colima" } });
  assert.deepEqual(roteador("nota", { texto: "oi", maquina: "x" }), { alvo: "terminal", rota: "nota", corpo: { texto: "oi" } });
  assert.deepEqual(roteador("depuracao", { on: null }), { alvo: "terminal", rota: "depuracao", corpo: { on: null } });
  assert.deepEqual(roteador("depuracao", {}), { alvo: "terminal", rota: "depuracao", corpo: {} });
  // as do app: rotas /app, /janela, /pagina, /tema, /print do term.sock (as mesmas do scripts/app-mcp.mjs)
  assert.deepEqual(roteador("app", {}), { alvo: "terminal", rota: "app", corpo: {} });
  assert.deepEqual(roteador("uso", {}), { alvo: "terminal", rota: "uso", corpo: {} });
  assert.equal(ferramenta("uso").annotations.readOnlyHint, true, "perguntar se o app está em uso é só leitura");
  assert.deepEqual(roteador("janela_abrir", { maquina: "colima" }), { alvo: "terminal", rota: "janela", corpo: { maquina: "colima" } });
  assert.deepEqual(roteador("pagina_abrir", { pagina: "gmail", maquina: "colima" }), { alvo: "terminal", rota: "pagina", corpo: { pagina: "gmail", maquina: "colima" } });
  assert.deepEqual(roteador("tema", { tema: "dark" }), { alvo: "terminal", rota: "tema", corpo: { tema: "dark" } });
  assert.deepEqual(roteador("print_janela", {}), { alvo: "terminal", rota: "print", corpo: {} });
  // A interface do app vai pelo term.sock (só neste Mac), nunca pelo socket do Navegador, que chega às máquinas.
  assert.deepEqual(roteador("ui_ler", { maquina: "local" }), { alvo: "terminal", rota: "ui/ler", corpo: { maquina: "local" } });
  assert.deepEqual(roteador("ui_clicar", { texto: "Conta Google" }), { alvo: "terminal", rota: "ui/clicar", corpo: { texto: "Conta Google" } });
  assert.deepEqual(roteador("ui_digitar", { n: 3, texto: "oi", enter: true }), { alvo: "terminal", rota: "ui/digitar", corpo: { n: 3, texto: "oi", enter: true } });
  assert.deepEqual(roteador("ui_tecla", { tecla: "esc" }), { alvo: "terminal", rota: "ui/tecla", corpo: { tecla: "esc" } });
  assert.deepEqual(roteador("ui_gravacao", { on: true, maquina: "local" }), { alvo: "terminal", rota: "ui/gravacao", corpo: { on: true, maquina: "local" } });
  assert.deepEqual(roteador("erros_ler", { maquina: "local", limite: 5 }), { alvo: "terminal", rota: "erros", corpo: { limite: 5, maquina: "local" } });
  assert.deepEqual(roteador("log_ler", { filtro: "atualização" }), { alvo: "terminal", rota: "log", corpo: { filtro: "atualização" } });
  assert.deepEqual(roteador("comando_listar", {}), { alvo: "terminal", rota: "comandos", corpo: {} });
  assert.deepEqual(roteador("comando_rodar", { id: "a:settings" }), { alvo: "terminal", rota: "comando", corpo: { id: "a:settings" } });
  assert.deepEqual(roteador("conversa_enviar", { texto: "oi", maquina: "local" }), { alvo: "terminal", rota: "conversa/enviar", corpo: { texto: "oi", maquina: "local" } });
  // Com id, a mensagem vai àquela conversa sem trazê-la para a frente; o id segue no corpo.
  assert.deepEqual(roteador("conversa_enviar", { texto: "oi", id: "c1" }), { alvo: "terminal", rota: "conversa/enviar", corpo: { texto: "oi", id: "c1" } });
  assert.deepEqual(Object.keys(FERRAMENTAS.find((f) => f.name === "conversa_enviar").inputSchema.properties).sort(), ["id", "maquina", "texto"]);
  assert.deepEqual(FERRAMENTAS.find((f) => f.name === "conversa_enviar").inputSchema.required, ["texto"]);
  assert.deepEqual(roteador("estado", { maquina: "local" }), { alvo: "terminal", rota: "estado", corpo: { maquina: "local" } });
  assert.deepEqual(roteador("conversas_listar", {}), { alvo: "terminal", rota: "conversas", corpo: {} });
  assert.deepEqual(roteador("conversa_ler", { id: "c1", ultimas: 5 }), { alvo: "terminal", rota: "conversa/ler", corpo: { id: "c1", ultimas: 5 } });
  for (const n of ["estado", "conversas_listar", "conversa_ler"]) assert.ok(ferramentasVisiveis(false).some((f) => f.name === n) && ferramenta(n).annotations.readOnlyHint, n);
  assert.deepEqual(roteador("menu_ler", {}), { alvo: "terminal", rota: "menu", corpo: {} });
  assert.deepEqual(roteador("menu_escolher", { rotulo: "Arquivar" }), { alvo: "terminal", rota: "menu/escolher", corpo: { rotulo: "Arquivar" } });
  assert.deepEqual(roteador("conversa_exportar", { id: "c1", formato: "json" }), { alvo: "terminal", rota: "conversa/exportar", corpo: { id: "c1", formato: "json" } });
  assert.deepEqual(roteador("ui_clicar", { n: 2, direito: true, alvo: "pagina" }), { alvo: "terminal", rota: "ui/clicar", corpo: { n: 2, direito: true, alvo: "pagina" } });
  // Listar os comandos é leitura; rodar um e mandar mensagem ao agente são execução.
  assert.ok(ferramentasVisiveis(false).some((f) => f.name === "comando_listar"));
  assert.ok(!ferramentasVisiveis(false).some((f) => f.name === "comando_rodar" || f.name === "conversa_enviar"));
  // Ler erros e log é leitura: continua com a execução desligada.
  for (const n of ["erros_ler", "log_ler"]) { assert.equal(ferramenta(n).annotations.readOnlyHint, true, n); assert.ok(ferramentasVisiveis(false).some((f) => f.name === n), n); }
  assert.deepEqual(roteador("nav_abas", {}), { alvo: "navegador", rota: "abas" });
  assert.deepEqual(roteador("nav_abas", { maquina: "colima" }), { alvo: "navegador", rota: "abas", maquina: "colima" });
  assert.deepEqual(roteador("nav_abrir", { url: "https://x", nova: true, maquina: "colima" }), { alvo: "navegador", rota: "abrir", corpo: { url: "https://x", nova: true }, maquina: "colima" });
  assert.deepEqual(roteador("nav_print", { aba: 5 }), { alvo: "navegador", rota: "print", corpo: { aba: 5 } });
  assert.throws(() => roteador("inexistente", {}), /desconhecida/);
});

test("donoDe: sem nome vira Cliente MCP; com nome, o nome limpo vira selo", () => {
  assert.deepEqual(donoDe(undefined), { id: "mcp:cliente", rotulo: "Cliente MCP (este computador)", origem: "claude-code" });
  assert.deepEqual(donoDe("Cursor"), { id: "mcp:cursor", rotulo: "Cursor (MCP)", origem: "claude-code" });
  assert.deepEqual(donoDe(["Claude Code", "x"]), { id: "mcp:claude-code", rotulo: "Claude Code (MCP)", origem: "claude-code" });
  assert.equal(donoDe("<script>alert(1)</script>").rotulo, "scriptalert1script (MCP)");
  assert.equal(donoDe("a".repeat(80)).rotulo.length, 30 + " (MCP)".length);
});

test("pedidoOk: só POST /mcp do loopback com Bearer e JSON; cada recusa com o status certo; OPTIONS (CORS) nunca passa", () => {
  assert.deepEqual(pedidoOk(okReq(), 7830, TOKEN), { ok: true });
  assert.deepEqual(pedidoOk(okReq({ origin: "http://127.0.0.1:7830" }), 7830, TOKEN), { ok: true });
  assert.deepEqual(pedidoOk(okReq({ origin: "http://localhost:7830" }), 7830, TOKEN), { ok: true });
  assert.deepEqual(pedidoOk(okReq({ host: "localhost:7830", "content-type": "application/json; charset=utf-8" }), 7830, TOKEN), { ok: true });
  assert.equal(pedidoOk({ ...okReq(), url: "/x" }, 7830, TOKEN).status, 404);
  assert.equal(pedidoOk({ ...okReq(), url: "/mcp?x=1" }, 7830, TOKEN).ok, true, "query não atrapalha");
  assert.equal(pedidoOk({ ...okReq(), method: "GET" }, 7830, TOKEN).status, 405, "sem SSE: GET recusa");
  assert.equal(pedidoOk({ ...okReq(), method: "DELETE" }, 7830, TOKEN).status, 405, "sem sessão: nada para encerrar");
  assert.equal(pedidoOk({ ...okReq(), method: "OPTIONS" }, 7830, TOKEN).status, 405, "preflight de CORS não existe aqui");
  assert.equal(pedidoOk(okReq({ host: "evil.com:7830" }), 7830, TOKEN).status, 421, "DNS rebinding");
  assert.equal(pedidoOk(okReq({ host: "127.0.0.1:7831" }), 7830, TOKEN).status, 421, "porta errada");
  assert.equal(pedidoOk(okReq({ origin: "https://evil.com" }), 7830, TOKEN).status, 403, "página de fora");
  assert.equal(pedidoOk(okReq({ origin: "http://127.0.0.1:9999" }), 7830, TOKEN).status, 403);
  assert.equal(pedidoOk(okReq({ authorization: "Bearer " + "b".repeat(64) }), 7830, TOKEN).status, 401);
  assert.equal(pedidoOk(okReq({ authorization: undefined }), 7830, TOKEN).status, 401);
  assert.equal(pedidoOk(okReq(), 7830, "").status, 401, "sem token gravado ninguém entra");
  assert.equal(pedidoOk(okReq({ "content-type": "text/plain" }), 7830, TOKEN).status, 415);
});

test("versão do protocolo: anuncia 2025-06-18; ecoa a do cliente só se a conhece", () => {
  assert.equal(VERSAO_PROTOCOLO, "2025-06-18");
  assert.equal(negociarVersao("2024-11-05"), "2024-11-05");
  assert.equal(negociarVersao("2025-03-26"), "2025-03-26");
  assert.equal(negociarVersao("2026-01-01"), "2025-06-18", "revisão que não conhecemos: a nossa mais nova");
  assert.equal(negociarVersao(undefined), "2025-06-18");
});

test("JSON-RPC: initialize, ping, tools/list, tools/call (texto, imagem, erro), notificação sem resposta, lote recusado, método desconhecido", async () => {
  const chamadas = [];
  const chamar = async (nome, args) => {
    chamadas.push([nome, args]);
    if (nome === "nav_print") return { png_base64: "AAAA" };
    if (nome === "nota") throw new Error("falta texto");
    if (nome === "terminais") return { terminais: [] };
    return undefined;
  };
  const init = await responderJsonRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } }, chamar, INFO);
  assert.equal(init.result.protocolVersion, "2024-11-05"); assert.deepEqual(init.result.serverInfo, { name: "meu-bot", version: "1.2.3" }); assert.deepEqual(init.result.capabilities, { tools: {} }); assert.match(init.result.instructions, /nota/);
  const semVersao = await responderJsonRpc({ jsonrpc: "2.0", id: 2, method: "initialize", params: {} }, chamar, INFO);
  assert.equal(semVersao.result.protocolVersion, "2025-06-18");
  assert.deepEqual(await responderJsonRpc({ jsonrpc: "2.0", id: 3, method: "ping" }, chamar, INFO), { jsonrpc: "2.0", id: 3, result: {} });
  const lista = await responderJsonRpc({ jsonrpc: "2.0", id: 4, method: "tools/list" }, chamar, INFO);
  assert.equal(lista.result.tools.length, FERRAMENTAS.length - SO_ADMIN.length);
  assert.equal(await responderJsonRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, chamar, INFO), null);
  const t = await responderJsonRpc({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "terminais", arguments: {} } }, chamar, INFO);
  assert.deepEqual(t.result, { content: [{ type: "text", text: JSON.stringify({ terminais: [] }) }], isError: false }, "só texto: sem structuredContent (não há outputSchema)");
  const ok = await responderJsonRpc({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "tema", arguments: { tema: "dark" } } }, chamar, INFO);
  assert.equal(ok.result.content[0].text, JSON.stringify({ ok: true }), "sem retorno vira {ok:true}");
  const img = await responderJsonRpc({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "nav_print", arguments: {} } }, chamar, INFO);
  assert.deepEqual(img.result, { content: [{ type: "image", data: "AAAA", mimeType: "image/png" }], isError: false });
  const erro = await responderJsonRpc({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "nota", arguments: {} } }, chamar, INFO);
  assert.deepEqual(erro.result, { content: [{ type: "text", text: "Erro: falta texto" }], isError: true });
  const desconhecida = await responderJsonRpc({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "sumir", arguments: {} } }, chamar, INFO);
  assert.equal(desconhecida.error.code, -32602);
  const metodo = await responderJsonRpc({ jsonrpc: "2.0", id: 10, method: "resources/list" }, chamar, INFO);
  assert.equal(metodo.error.code, -32601);
  assert.equal((await responderJsonRpc("texto", chamar, INFO)).error.code, -32600);
  assert.equal((await responderJsonRpc({ jsonrpc: "2.0", id: 11 }, chamar, INFO)).error.code, -32600);
  const lote = await responderJsonRpc([{ jsonrpc: "2.0", id: 12, method: "ping" }], chamar, INFO);
  assert.equal(lote.error.code, -32600, "lote saiu do MCP em 2025-06-18"); assert.match(lote.error.message, /lote/);
  assert.deepEqual(chamadas.map((c) => c[0]), ["terminais", "tema", "nav_print", "nota"], "a desconhecida nunca chega ao app");
  assert.deepEqual(erroRpc(null, -32000, "x"), { jsonrpc: "2.0", id: null, error: { code: -32000, message: "x" } });
});

test("execução desligada: tools/list esconde terminal_digitar e nav_js, e chamar dá isError sem tocar o app", async () => {
  const chamadas = [];
  const chamar = async (nome) => { chamadas.push(nome); return { ok: true }; };
  const info = { ...INFO, app: APP({ execucao: false }) };
  const lista = await responderJsonRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }, chamar, info);
  assert.equal(lista.result.tools.length, FERRAMENTAS.length - new Set([...FERRAMENTAS_EXECUCAO, ...SO_ADMIN]).size);
  const clique = await responderJsonRpc({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "ui_clicar", arguments: { texto: "Desconectar" } } }, chamar, info);
  assert.equal(clique.result.isError, true, "agir na interface do app é execução");
  const r = await responderJsonRpc({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "terminal_digitar", arguments: { id: "t1", texto: "rm -rf /", enter: true } } }, chamar, info);
  assert.equal(r.result.isError, true); assert.match(r.result.content[0].text, /desligada/);
  const js = await responderJsonRpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "nav_js", arguments: { codigo: "1" } } }, chamar, info);
  assert.equal(js.result.isError, true);
  const ler = await responderJsonRpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "terminal_ler", arguments: { id: "t1" } } }, chamar, info);
  assert.equal(ler.result.isError, false);
  assert.deepEqual(chamadas, ["terminal_ler"]);
});

test("token e porta: 64 hex; porta 1024–65535; a configuração pronta leva nome, porta e token", () => {
  const t = gerarToken();
  assert.ok(isToken(t)); assert.notEqual(t, gerarToken());
  assert.equal(isToken("abc"), false); assert.equal(isToken("G".repeat(64)), false);
  assert.equal(isPortaMcp(1024), true); assert.equal(isPortaMcp(1023), false); assert.equal(isPortaMcp(65535), true); assert.equal(isPortaMcp(65536), false); assert.equal(isPortaMcp("7830"), false); assert.equal(isPortaMcp(7830.5), false);
  assert.equal(urlMcp(7830), "http://127.0.0.1:7830/mcp");
  // O comando copiado substitui o registro que já existe: sem o remove na frente, o `claude mcp add` recusa com "already exists".
  const add = `claude mcp add --scope user --transport http meu-bot-staging http://127.0.0.1:7831/mcp --header "Authorization: Bearer ${TOKEN}" --header "X-Meu-Bot-Cliente: Claude Code"`;
  assert.equal(configClaudeCode("meu-bot-staging", 7831, TOKEN), `claude mcp remove --scope user meu-bot-staging >/dev/null 2>&1; ${add}`);
  assert.equal(configClaudeCode("meu-bot-staging", 7831, TOKEN, true), `claude mcp remove --scope user meu-bot-staging; ${add}`, "Windows: sem /dev/null");
  // A chave só aparece no add: o remove (a parte antes do `;`) não leva token.
  for (const windows of [false, true]) assert.equal(configClaudeCode("meu-bot-staging", 7831, TOKEN, windows).split("; ")[0].includes(TOKEN), false);
  assert.deepEqual(JSON.parse(configCursor("meu-bot", 7830, TOKEN)), { mcpServers: { "meu-bot": { url: "http://127.0.0.1:7830/mcp", headers: { Authorization: `Bearer ${TOKEN}`, "X-Meu-Bot-Cliente": "Cursor" } } } });
});

test("instalar: a entrada de cada cliente leva url, chave e o nome do cliente (o selo do app)", () => {
  assert.deepEqual(entradaMcp(7830, TOKEN, "claude-code"), { type: "http", url: "http://127.0.0.1:7830/mcp", headers: { Authorization: `Bearer ${TOKEN}`, "X-Meu-Bot-Cliente": "Claude Code" } });
  assert.deepEqual(entradaMcp(7830, TOKEN, "cursor"), { url: "http://127.0.0.1:7830/mcp", headers: { Authorization: `Bearer ${TOKEN}`, "X-Meu-Bot-Cliente": "Cursor" } });
  assert.equal(donoDe(entradaMcp(7830, TOKEN, "claude-code").headers["X-Meu-Bot-Cliente"]).rotulo, "Claude Code (MCP)");
  assert.equal(isClienteMcp("cursor"), true); assert.equal(isClienteMcp("claude"), false); assert.equal(isClienteMcp(undefined), false);
});

test("instalar: o deeplink do Cursor traz o nome e a config em base64", () => {
  const u = new URL(deeplinkCursor("meu-bot-staging", 7831, TOKEN));
  assert.equal(`${u.protocol}//${u.host}${u.pathname}`, "cursor://anysphere.cursor-deeplink/mcp/install");
  assert.equal(u.searchParams.get("name"), "meu-bot-staging");
  assert.deepEqual(JSON.parse(Buffer.from(u.searchParams.get("config"), "base64").toString("utf8")), entradaMcp(7831, TOKEN, "cursor"));
});

test("instalar: o estado do cliente compara url e chave, não só o nome", () => {
  const cfg = (servidores) => JSON.stringify({ outra: 1, mcpServers: servidores });
  const certo = { type: "http", url: "http://127.0.0.1:7830/mcp", headers: { Authorization: `Bearer ${TOKEN}`, "X-Meu-Bot-Cliente": "Cursor" } };
  assert.equal(estadoCliente(null, "meu-bot", 7830, TOKEN, "cursor"), "ausente");
  assert.equal(estadoCliente("{}", "meu-bot", 7830, TOKEN, "cursor"), "ausente");
  assert.equal(estadoCliente(cfg({ outro: certo }), "meu-bot", 7830, TOKEN, "cursor"), "ausente");
  assert.equal(estadoCliente(cfg({ "meu-bot": certo }), "meu-bot", 7830, TOKEN, "cursor"), "instalado");
  assert.equal(estadoCliente(cfg({ "meu-bot": certo }), "meu-bot", 7830, "b".repeat(64, "cursor")), "desatualizado", "chave nova");
  assert.equal(estadoCliente(cfg({ "meu-bot": certo }), "meu-bot", 7840, TOKEN, "cursor"), "desatualizado", "porta nova");
  assert.equal(estadoCliente(cfg({ "meu-bot": certo }), "meu-bot", 7830, "", "cursor"), "desatualizado", "sem chave nunca é instalado");
  assert.equal(estadoCliente(cfg({ "meu-bot": { command: "node", args: ["app-mcp.mjs"] } }), "meu-bot", 7830, TOKEN, "cursor"), "desatualizado", "outra forma de servidor com o mesmo nome");
  assert.equal(estadoCliente("{ quebrado", "meu-bot", 7830, TOKEN, "cursor"), "ilegivel");
  assert.equal(estadoCliente("[]", "meu-bot", 7830, TOKEN, "cursor"), "ilegivel");
  assert.equal(estadoCliente(JSON.stringify({ mcpServers: [] }), "meu-bot", 7830, TOKEN, "cursor"), "ilegivel");
});

test("produtos: cada app tem a própria porta do MCP, nenhuma é a 7822 do Rambox nem colide com a porta local", () => {
  const portas = PRODUTOS.map((p) => p.portaMcp);
  assert.equal(new Set(portas).size, portas.length, "porta do MCP repetida entre apps");
  for (const p of PRODUTOS) { assert.ok(isPortaMcp(p.portaMcp), p.nome); assert.notEqual(p.portaMcp, 7822, "o Rambox pode estar aberto no mesmo Mac"); assert.notEqual(p.portaMcp, p.portaLocal); }
  assert.equal(PRODUTOS.find((p) => p.variant === "client").portaMcp, 7830);
  assert.equal(PRODUTOS.find((p) => p.variant === "client-staging").portaMcp, 7831);
});

test("settings: desligado, sem execução e sem token por padrão; token inválido cai para vazio; porta fora da faixa vira padrão (null)", () => {
  const d = defaultSettings();
  assert.deepEqual([d.mcpLigado, d.mcpExecucao, d.mcpPorta, d.mcpToken], [false, true, null, ""], "execução vem ligada por padrão (7 nov); o controle externo em si vem desligado");
  const s = normalizeSettings({ mcpLigado: true, mcpExecucao: true, mcpPorta: 7900, mcpToken: TOKEN });
  assert.deepEqual([s.mcpLigado, s.mcpExecucao, s.mcpPorta, s.mcpToken], [true, true, 7900, TOKEN]);
  const ruim = normalizeSettings({ mcpLigado: "sim", mcpExecucao: 1, mcpPorta: 80, mcpToken: "curto" });
  assert.deepEqual([ruim.mcpLigado, ruim.mcpExecucao, ruim.mcpPorta, ruim.mcpToken], [false, true, null, ""], "execução fora do formato cai no padrão (ligada); só `false` explícito desliga");
  assert.equal(normalizeSettings({ mcpExecucao: false }).mcpExecucao, false);
});

test("decidirNavegador: socket quando a aba está aberta; abrir quando só a janela está; erro quando nem a janela, ou quando há várias e ninguém disse qual", () => {
  const { decidirNavegador } = createRequire(import.meta.url)("../../dist/main/controle-remoto/controle-remoto-core.js");
  assert.deepEqual(decidirNavegador(undefined, ["box-2"], ["box-2"]), { acao: "socket", host: "box-2" });
  assert.deepEqual(decidirNavegador(undefined, [], ["box-2"]), { acao: "abrir", host: "box-2" }, "aba fechada, janela aberta: o app abre a aba");
  assert.deepEqual(decidirNavegador("box-2", [], ["box-2", "vps"]), { acao: "abrir", host: "box-2" });
  assert.deepEqual(decidirNavegador("vps", ["box-2"], ["box-2", "vps"]), { acao: "abrir", host: "vps" });
  assert.equal(decidirNavegador(undefined, [], []).acao, "erro");
  assert.match(decidirNavegador(undefined, [], []).erro, /nenhuma janela de máquina/);
  assert.match(decidirNavegador(undefined, ["a", "b"], ["a", "b"]).erro, /várias máquinas.*maquina/);
  assert.match(decidirNavegador(undefined, [], ["a", "b"]).erro, /várias máquinas abertas/);
  assert.match(decidirNavegador("outra", ["a"], ["a"]).erro, /"outra" não está aberta.*abertas: a/);
});

test("Claude Code: entrada local velha (do comando antigo, sem --scope) vence a user e deixa desatualizado", () => {
  const atual = { type: "http", url: "http://127.0.0.1:7830/mcp", headers: { Authorization: `Bearer ${TOKEN}`, "X-Meu-Bot-Cliente": "Claude Code" } };
  const velha = { ...atual, headers: { Authorization: `Bearer ${"b".repeat(64)}` } };
  const cfg = (user, projetos) => JSON.stringify({ mcpServers: user, projects: projetos });
  // O caso deste Mac: user e local com a chave de hoje → instalado, e a local é listada como atual.
  assert.deepEqual(estadoClaudeCode(cfg({ "meu-bot": atual }, { "/p/meu-bot": { mcpServers: { "meu-bot": atual } } }), "meu-bot", 7830, TOKEN),
    { estado: "instalado", user: "instalado", locais: [{ pasta: "/p/meu-bot", atual: true }] });
  // Depois de "Gerar outra": a user foi atualizada, a local não → desatualizado (o Claude daquela pasta levaria 401).
  assert.deepEqual(estadoClaudeCode(cfg({ "meu-bot": atual }, { "/p/meu-bot": { mcpServers: { "meu-bot": velha } }, "/p/outra": { mcpServers: {} } }), "meu-bot", 7830, TOKEN),
    { estado: "desatualizado", user: "instalado", locais: [{ pasta: "/p/meu-bot", atual: false }] });
  // Só a local (quem colou o comando antigo): a user está ausente, então o botão instala.
  assert.equal(estadoClaudeCode(cfg(undefined, { "/p": { mcpServers: { "meu-bot": atual } } }), "meu-bot", 7830, TOKEN).estado, "ausente");
  // Pasta apagada não conta: o claude não a tira de lá, e ninguém mais abre o Claude nela.
  assert.deepEqual(estadoClaudeCode(cfg({ "meu-bot": atual }, { "/sumiu": { mcpServers: { "meu-bot": velha } } }), "meu-bot", 7830, TOKEN, (p) => p !== "/sumiu"),
    { estado: "instalado", user: "instalado", locais: [] });
  // Outros servidores e projetos sem mcpServers não atrapalham; JSON quebrado não é lido.
  assert.deepEqual(estadoClaudeCode(cfg({ outro: atual }, { "/p": { allowedTools: [] }, "/q": { mcpServers: { "meu-bot-staging": velha } } }), "meu-bot", 7830, TOKEN),
    { estado: "ausente", user: "ausente", locais: [] });
  assert.equal(estadoClaudeCode("{ quebrado", "meu-bot", 7830, TOKEN).estado, "ilegivel");
  assert.equal(estadoClaudeCode(null, "meu-bot", 7830, TOKEN).estado, "ausente");
});

test("instalar: entrada do comando antigo, sem X-Meu-Bot-Cliente, conta como desatualizada (o selo saía \"Cliente MCP (Mac)\")", () => {
  const antiga = { type: "http", url: "http://127.0.0.1:7830/mcp", headers: { Authorization: `Bearer ${TOKEN}` } };
  const cfg = JSON.stringify({ mcpServers: { "meu-bot": antiga }, projects: { "/p/meu-bot": { mcpServers: { "meu-bot": antiga } } } });
  assert.deepEqual(estadoClaudeCode(cfg, "meu-bot", 7830, TOKEN), { estado: "desatualizado", user: "desatualizado", locais: [{ pasta: "/p/meu-bot", atual: false }] });
  assert.equal(estadoCliente(JSON.stringify({ mcpServers: { "meu-bot": antiga } }), "meu-bot", 7830, TOKEN, "cursor"), "desatualizado");
  // A que o botão grava fica instalada; o rótulo do outro cliente não serve.
  assert.equal(estadoClaudeCode(JSON.stringify({ mcpServers: { "meu-bot": entradaMcp(7830, TOKEN, "claude-code") } }), "meu-bot", 7830, TOKEN).estado, "instalado");
  assert.equal(estadoCliente(JSON.stringify({ mcpServers: { "meu-bot": entradaMcp(7830, TOKEN, "claude-code") } }), "meu-bot", 7830, TOKEN, "cursor"), "desatualizado");
});

test("a lista segue o app: no app enxuto de máquina fixa saem o Navegador e a tela inteira, e o que fica fala só do que ele tem", () => {
  const lista = ferramentasDoApp(ENXUTO()), nomes = lista.map((f) => f.name), de = (n) => lista.find((f) => f.name === n);
  assert.deepEqual(nomes.filter((n) => n.startsWith("nav_")), [], "a ficha tirou o Navegador: nenhuma nav_*");
  assert.ok(!nomes.includes("tela_print"), "a tela inteira só aparece na sessão de suporte");
  assert.equal(lista.length, FERRAMENTAS.length - 11 - 1 - SO_ADMIN.length);
  for (const n of ["app", "uso", "estado", "ui_ler", "print_janela", "conversa_enviar", "terminal_abrir", "ponte_estado", "diagnostico", "log_ler", "janela_abrir"]) assert.ok(nomes.includes(n), n);
  // Uma máquina só: abrir a janela não pede (nem aceita) o nome dela.
  assert.deepEqual(de("janela_abrir").inputSchema, { type: "object", properties: {} });
  assert.doesNotMatch(de("janela_abrir").description, /Mac|ssh/);
  // Só as páginas que o app tem.
  assert.deepEqual(paginasDoControle(CAPS_ENXUTO), ["tutoriais", "modulos"]);
  assert.deepEqual(de("pagina_abrir").inputSchema.properties.pagina.enum, ["tutoriais", "modulos"]);
  assert.match(de("pagina_abrir").description, /: tutoriais, modulos\.$/);
  assert.deepEqual(paginasDeDividir(CAPS_ENXUTO), ["tutoriais"]);
  assert.deepEqual(de("tela_dividir").inputSchema.properties.pagina.enum, ["tutoriais", "vazia"]);
  assert.deepEqual(de("tela_juntar").inputSchema.properties.pagina.enum, ["tutoriais"]);
  // As descrições não citam o que saiu, e a tecla é a do Windows.
  assert.doesNotMatch(de("estado").description, /WhatsApp|Ollama|Conta Google|backup/);
  assert.match(de("estado").description, /configurações, Claude Code, licença e módulos\./);
  assert.doesNotMatch(de("ui_ler").description, /Navegador|Computador/);
  assert.match(de("ui_ler").description, /terminal_ler/);
  assert.match(de("comando_listar").description, /Ctrl\+K/);
  // Na sessão de suporte a tela inteira entra.
  assert.ok(ferramentasDoApp(ENXUTO({ suporte: true })).some((f) => f.name === "tela_print"));
  // O catálogo em si não muda: a lista do app é uma vista dele.
  assert.deepEqual(ferramenta("pagina_abrir").inputSchema.properties.pagina.enum, [...PAGINAS_APP]);
  assert.match(ferramenta("comando_listar").description, /Cmd\+K/);
});

test("ferramenta que o app não tem: a chamada responde na hora com o motivo, sem tocar o app", async () => {
  const chamadas = []; const chamar = async (nome) => { chamadas.push(nome); return { ok: true }; };
  const info = { nome: "app-enxuto", versao: "1.0.0", app: ENXUTO() };
  const pedir = (name) => responderJsonRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: {} } }, chamar, info);
  const nav = await pedir("nav_abrir");
  assert.deepEqual(nav.result, { content: [{ type: "text", text: "Erro: nav_abrir não está disponível: este app não tem o Navegador." }], isError: true });
  const tela = await pedir("tela_print");
  assert.deepEqual(tela.result.content, [{ type: "text", text: "Erro: tela_print não está disponível: a tela inteira só existe com o \"Permitir suporte\" ligado pela pessoa." }]);
  assert.equal(tela.result.isError, true);
  assert.match(ferramenta("tela_print").description, /Só aparece com o "Permitir suporte" ligado pela pessoa\.$/);
  assert.equal((await pedir("estado")).result.isError, false);
  assert.deepEqual(chamadas, ["estado"]);
  const lista = await responderJsonRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, chamar, info);
  assert.deepEqual(lista.result.tools.map((t) => t.name), ferramentasDoApp(ENXUTO()).map((f) => f.name));
});

test("motivoDaFalta: Navegador, página única, conversas, ponte e suporte; o app com tudo não perde nada", () => {
  assert.equal(ferramentasDoApp(APP()).length, FERRAMENTAS.length - SO_ADMIN.length);
  for (const f of FERRAMENTAS) if (!SO_ADMIN.includes(f.name)) assert.equal(motivoDaFalta(f.name, APP()), null, f.name);
  for (const n of SO_ADMIN) assert.match(motivoDaFalta(n, APP()), /Suporte Claude/, n);
  // O meu-bot no Windows tem o Navegador, e o controle externo chega a ele como no Mac (no próprio processo).
  const win = { caps: capsFor("client-staging", "1.0.0", "win32"), execucao: true, suporte: false, windows: true };
  assert.equal(motivoDaFalta("nav_ler", win), null);
  assert.ok(ferramentasDoApp(win).some((f) => f.name === "nav_abrir"));
  assert.match(motivoDaFalta("nav_ler", { ...win, caps: { ...win.caps, agenteNavegador: false } }), /não está aberto ao agente neste computador/);
  assert.match(motivoDaFalta("ponte_estado", win), /Este computador/);
  assert.doesNotMatch(ferramentasDoApp(win).find((f) => f.name === "janela_abrir").description, /este Mac/);
  assert.deepEqual(ferramentasDoApp(win).find((f) => f.name === "janela_abrir").inputSchema.required, ["maquina"]);
  // App de uma página só: sem terminal, tela dividida, Navegador nem conversa nova; a única página é a dele.
  const unica = { caps: { ...CAPS_TUDO, paginaUnica: "modulos" }, execucao: true, suporte: true, windows: false };
  for (const n of ["terminais", "terminal_abrir", "terminal_ler", "terminal_digitar", "terminal_fechar", "tela_dividir", "tela_juntar"]) assert.match(motivoDaFalta(n, unica), /página só/, n);
  assert.match(motivoDaFalta("nav_abas", unica), /não tem o Navegador/);
  assert.match(motivoDaFalta("conversa_enviar", unica), /não abre conversa/);
  assert.equal(motivoDaFalta("conversa_ler", unica), null);
  assert.deepEqual(paginasDoControle(unica.caps), ["modulos"]);
  assert.deepEqual(paginasDeDividir(unica.caps), []);
  // App sem conversas (o admin).
  const admin = { caps: capsFor("admin", "1.0.0", "darwin"), execucao: true, suporte: false, windows: false };
  for (const n of ["conversa_enviar", "conversas_listar", "conversa_ler", "conversa_exportar"]) assert.match(motivoDaFalta(n, admin), /não tem conversas/, n);
  // O admin responde na conversa da pessoa como Suporte Claude; mandar é execução (o cliente MCP pede confirmação).
  for (const n of SO_ADMIN) assert.equal(motivoDaFalta(n, admin), null, n);
  assert.equal(ferramenta("suporte_enviar").annotations.destructiveHint, true);
  assert.equal(ferramenta("suporte_mensagens").annotations.readOnlyHint, true);
  assert.deepEqual(roteador("suporte_enviar", { maquina: "suporte-x", conversa: "abc", texto: "Oi" }), { alvo: "terminal", rota: "suporte/enviar", corpo: { conversa: "abc", texto: "Oi", maquina: "suporte-x" } });
  // Páginas que só existem quando o app as pede.
  assert.ok(!paginasDoControle(CAPS_TUDO).includes("inspector") && !paginasDoControle(CAPS_TUDO).includes("extensao"));
  assert.ok(paginasDoControle({ ...CAPS_TUDO, inspector: true }).includes("inspector"));
  assert.ok(paginasDoControle({ ...CAPS_TUDO, extensao: { titulo: "x" } }).includes("extensao"));
  assert.ok(!paginasDoControle({ ...CAPS_TUDO, telaComputador: false }).includes("computador"));
});

test("estado: o retrato deixa de fora o que a ficha tirou do app", () => {
  assert.deepEqual(partesDoEstado([]), { whatsapp: true, ollama: true, google: true });
  assert.deepEqual(partesDoEstado(CAPS_ENXUTO.semPaginas), { whatsapp: false, ollama: false, google: false });
  assert.deepEqual(partesDoEstado(["whatsapp"]), { whatsapp: false, ollama: true, google: true });
});

test("a ficha tira o Navegador e a licença o devolve: as nav_* voltam, o resto do app enxuto não muda", async () => {
  const { semPaginasComAddons, ADDON_NAVEGADOR } = await import("../../dist/shared/sem-paginas.js");
  const com = { ...CAPS_ENXUTO, semPaginas: semPaginasComAddons(CAPS_ENXUTO.semPaginas, (a) => a === ADDON_NAVEGADOR) };
  assert.equal(motivoDaFalta("nav_ler", ENXUTO()), "este app não tem o Navegador");
  assert.equal(motivoDaFalta("nav_ler", ENXUTO({ caps: com, windows: false })), null);
  assert.equal(motivoDaFalta("nav_ler", ENXUTO({ caps: com, grupos: ["conversas"] }))?.includes("está desligado"), true, "o grupo desligado pela pessoa continua valendo");
  assert.deepEqual([...paginasDoControle(com)].sort(), ["modulos", "navegador", "tutoriais"]);
  assert.deepEqual(partesDoEstado(com.semPaginas), { whatsapp: false, ollama: false, google: false });
});
