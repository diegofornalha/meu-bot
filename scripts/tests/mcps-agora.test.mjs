/**
 * A lista dos MCPs, do lado da máquina (mcps-agora.js e a rota /v1/meu-bot/mcps): as regras puras e, com o server.js de pé
 * e uma CLI de mentira que fala o canal de controle, o caminho inteiro. O que não pode acontecer: a consulta mandar uma
 * mensagem ao modelo, listar servidores que o turno do agente não teria (ou esconder um), levar uma chave no motivo de
 * uma falha, ou deixar a CLI de pé depois de responder.
 */
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const require = createRequire(import.meta.url);
const ma = require(path.join(BACKEND, "mcps-agora.js"));
const mb = require(path.join(BACKEND, "modulos.js"));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

test("o motivo da falha chega numa linha e sem as chaves que o servidor repete", () => {
  for (const comum of ["Connection closed", "ENOENT: no such file or directory, posix_spawn 'stdio'", "Invalid token: expired", "HTTP 401: password required", "getaddrinfo ENOTFOUND mcp.exemplo.com"]) assert.equal(ma.motivoLimpo(comum), comum, "o motivo que ajuda fica inteiro");
  assert.equal(ma.motivoLimpo("falhou\n  na  segunda linha\n"), "falhou na segunda linha");
  const casos = [["GET https://x.com/mcp?api_key=abc123def&v=2 → 401", "abc123def"], ["GET https://x.com/sse?v=2&k=9f8e7d6c → 401", "9f8e7d6c"], ["https://ana:s3nh4@x.com/mcp", "s3nh4"], ["Authorization: Bearer eyJhbGciOi.J9.x", "eyJhbGciOi"], ['{"token":"9f8e7d6c5b4a"}', "9f8e7d6c5b4a"], ["faltou api_key=ABCDEFGHIJKLMNOPQRST", "ABCDEFGHIJKLMNOPQRST"], ["chave sk-ant-api03-abcdefghijkl recusada", "abcdefghijkl"], ["github_pat_11ABCDEFGHIJKL sem acesso", "11ABCDEFGHIJKL"], ["ntn_abcdefghij1234 inválido", "abcdefghij1234"]];
  for (const [cru, segredo] of casos) { const limpo = ma.motivoLimpo(cru); assert.ok(!limpo.includes(segredo), `${cru} → ${limpo}`); assert.ok(limpo.includes("…"), limpo); }
  assert.equal(ma.motivoLimpo("x".repeat(900)).length, 300);
  for (const nada of [undefined, null, 3, "", "  \n "]) assert.equal(ma.motivoLimpo(nada), null);
});

test("de onde cada MCP vem: o módulo que o trouxe, o próprio app, plugin, conta, pasta ou a máquina", () => {
  const de = (name, scope) => ma.origemDe({ name, scope }, { modulos: { computador: "claude-code", imagem: "claude-code" }, pontes: ["navegador"] });
  assert.deepEqual([de("computador", "dynamic"), de("navegador", "dynamic"), de("plugin:ssh-mcp:ssh"), de("claude.ai Notion"), de("Linear", "claudeai"), de("crm", "project"), de("github", "user"), de("local", "local"), de("gmail", "dynamic")],
    ["modulo:claude-code", "app", "plugin", "conta", "conta", "pasta", "maquina", "maquina", "maquina"]);
  assert.equal(ma.origemDe({ name: "toString", scope: "user" }), "maquina", "nome que existe em todo objeto não vira módulo");
});

test("a resposta da CLI no formato do app: ferramentas só de quem ligou, motivo só de quem não ligou, tudo com teto", () => {
  const muitas = Array.from({ length: ma.MAX_FERRAMENTAS + 5 }, (_, i) => ({ name: `f${i}` }));
  const v = ma.montar([
    { name: "imagem", status: "connected", scope: "user", tools: [{ name: "gerar_imagem", description: "Gera uma imagem.\n\nMais texto" }, { name: "sem" }, { name: "" }, null], error: "de antes" },
    { name: "grande", status: "connected", tools: muitas }, { name: "crm", status: "failed", error: "Connection closed", tools: [{ name: "x" }] }, { name: "notion", status: "needs-auth" }, { name: "vazio", status: "connected" },
    null, { name: "", status: "connected" }, { name: "sem estado" }, { name: 7, status: "connected" },
  ], {});
  assert.deepEqual(v[0], { nome: "imagem", estado: "connected", origem: "maquina", total: 2, ferramentas: [{ nome: "gerar_imagem", descricao: "Gera uma imagem. Mais texto" }, { nome: "sem" }] });
  assert.deepEqual([v[1].total, v[1].ferramentas.length], [ma.MAX_FERRAMENTAS + 5, ma.MAX_FERRAMENTAS]);
  assert.deepEqual(v.slice(2), [{ nome: "crm", estado: "failed", origem: "maquina", erro: "Connection closed" }, { nome: "notion", estado: "needs-auth", origem: "maquina" }, { nome: "vazio", estado: "connected", origem: "maquina", total: 0, ferramentas: [] }]);
  assert.equal(ma.montar(Array.from({ length: 80 }, (_, i) => ({ name: `s${i}`, status: "failed" })), {}).length, ma.MAX_MCPS);
  const longa = ma.montar([{ name: "a", status: "connected", tools: [{ name: "b", description: "d".repeat(500) }] }], {})[0].ferramentas[0].descricao;
  assert.equal(longa.length, 160); assert.ok(longa.endsWith("…"));
});

test("uma consulta por vez; a mesma pergunta ao mesmo tempo é uma só, e uma que falha não prende as outras", async () => {
  const fila = ma.criarFila(); const ordem = []; let abertas = 0, maximo = 0;
  const rodar = (nome, falhar = false) => async () => { abertas += 1; maximo = Math.max(maximo, abertas); ordem.push(nome); await pausa(20); abertas -= 1; if (falhar) throw new Error(nome); return nome; };
  const a = fila("a", rodar("a", true)), a2 = fila("a", rodar("a de novo")), b = fila("b", rodar("b"));
  assert.equal(a, a2, "divide a resposta de quem já perguntou");
  await assert.rejects(a, /^Error: a$/); assert.equal(await b, "b"); assert.equal(maximo, 1);
  assert.equal(await fila("a", rodar("a depois")), "a depois", "terminou: a próxima pergunta é uma consulta nova");
  assert.deepEqual(ordem, ["a", "b", "a depois"]);
});

test("o turno sabe qual módulo trouxe cada MCP", () => {
  const base = mkdtempSync(path.join(tmpdir(), "meu-bot-mcps-mod-"));
  try {
    const gravar = (id, t) => { mkdirSync(path.join(base, id)); writeFileSync(path.join(base, id, "turno.json"), JSON.stringify(t)); writeFileSync(path.join(base, id, "ligado"), ""); };
    gravar("claude-code", { produto: "p", perfis: ["agente"], mcp: { computador: { command: "x" }, "nome ruim": { command: "x" } }, mcpPorPerfil: { agente: { imagem: { command: "x" } }, planejar: { outro: { command: "x" } } } });
    gravar("zelo", { produto: "p", perfis: ["agente"], mcp: { imagem: { command: "do zelo" } } });
    const v = mb.paraPerfil("agente", () => true, { base, conf: base });
    assert.deepEqual(v.origens, { computador: "claude-code", imagem: "zelo" }, "o último a declarar o nome é o que o turno usa");
    assert.equal(v.mcp.imagem.command, "do zelo"); assert.deepEqual(Object.keys(v.origens), Object.keys(v.mcp));
    assert.deepEqual(mb.paraPerfil("agente", () => false, { base, conf: base }).origens, {});
  } finally { rmSync(base, { recursive: true, force: true }); }
});

/** Sobe a consulta direto, sem o servidor, com os tempos curtos do teste. */
const comCena = (cena) => {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-mcps-"))); writeFileSync(path.join(dir, "cena.json"), JSON.stringify(cena));
  const falso = path.join(dir, "claude"); writeFileSync(falso, `#!/bin/sh\nexec "${process.execPath}" "${path.join(AQUI, "fixtures", "claude-falso-mcps.mjs")}" "$@"\n`, { mode: 0o755 });
  const ler = (f) => (existsSync(path.join(dir, f)) ? readFileSync(path.join(dir, f), "utf8") : null);
  return { dir, ler, limpar: () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }), perguntar: (o = {}) => ma.perguntar({ bin: falso, args: [], cwd: dir, env: { ...process.env, FAKE_DIR: dir }, passoMs: 30, prazoMs: 8000, ...o }) };
};
const esperar = async (f, ms = 8000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { const v = f(); if (v) return v; await pausa(25); } return f(); };

test("pergunta de novo enquanto um servidor ainda liga; no prazo, vai com o que há e diz que falta", async () => {
  const c = comCena({ mcps: { lento: {}, rapido: {} }, pendentes: { lento: 3 } });
  try {
    const r = await c.perguntar();
    assert.deepEqual([r.parcial, r.mcps.map((m) => [m.nome, m.estado])], [false, [["lento", "connected"], ["rapido", "connected"]]]);
    assert.deepEqual(c.ler("entrada-1").trim().split("\n").map((l) => JSON.parse(l)).map((l) => [l.type, l.request.subtype]), [["control_request", "initialize"], ...Array(4).fill(["control_request", "mcp_status"])]);
    assert.equal(await esperar(() => c.ler("fim-1")), "ok", "o stdin fecha e a CLI sai sozinha");
    writeFileSync(path.join(c.dir, "cena.json"), JSON.stringify({ mcps: { lento: {}, rapido: {} }, pendentes: { lento: 9999 } }));
    const p = await c.perguntar({ prazoMs: 2500 });
    assert.deepEqual([p.parcial, p.mcps.map((m) => [m.nome, m.estado])], [true, [["lento", "pending"], ["rapido", "connected"]]]);
  } finally { c.limpar(); }
});

test("sem resposta que sirva, a consulta falha com o código certo e a CLI não fica de pé", async () => {
  const c = comCena({ modo: "recusa" }); const cena = (o) => writeFileSync(path.join(c.dir, "cena.json"), JSON.stringify(o));
  try {
    await assert.rejects(c.perguntar(), { code: "sem_suporte", message: "Unsupported control request subtype: mcp_status" });
    assert.equal(await esperar(() => c.ler("fim-1")), "ok");
    cena({ modo: "sem-lista" }); await assert.rejects(c.perguntar(), { code: "sem_suporte" });
    cena({ modo: "cai" });
    await assert.rejects(c.perguntar(), (e) => { assert.equal(e.code, "cli"); assert.match(e.message, /saiu com código 2: Error: faltou token=…/); assert.ok(!e.message.includes("abc123456789")); return true; });
    await assert.rejects(c.perguntar({ bin: path.join(c.dir, "nao-existe") }), { code: "cli" });
    // Não sai com o stdin fechado nem com o SIGTERM: o SIGKILL a leva (o arquivo de fim nem chega a ser escrito).
    cena({ modo: "teimosa" });
    await assert.rejects(c.perguntar({ prazoMs: 1200 }), { code: "prazo" });
    const n = c.ler("n"), { pid } = JSON.parse(c.ler(`chamada-${n}.json`)), sinal = (s) => { try { return process.kill(pid, s); } catch { return false; } };
    try { assert.equal(sinal(0), true, "ainda de pé"); assert.equal(await esperar(() => !sinal(0)), true, "sem o SIGKILL ela ficaria"); } finally { sinal("SIGKILL"); }
    assert.equal(c.ler(`fim-${n}`), null);
  } finally { c.limpar(); }
});

describe("com o server.js de pé", { timeout: 120_000 }, () => {
  let home, fakeDir, port, child, saida = "";
  const modulos = () => path.join(home, ".local", "share", "meu-bot", "modulos"), arq = (f) => path.join(fakeDir, f);
  // O backend apaga o arquivo do turno depois de responder, sem esperar o disco (fs.rm com callback): quem olha a pasta
  // logo depois da resposta pode ainda vê-lo. Com o runner carregado, isso derrubava o teste de vez em quando.
  const semTurnos = async () => { const ver = () => readdirSync(path.join(modulos(), ".turnos")); await esperar(() => ver().length === 0); return ver(); };
  const cena = (o) => writeFileSync(arq("cena.json"), JSON.stringify(o)), n = () => (existsSync(arq("n")) ? Number(readFileSync(arq("n"), "utf8")) : 0);
  const chamada = (i = n()) => JSON.parse(readFileSync(arq(`chamada-${i}.json`), "utf8"));
  const pedir = (rota = "/v1/meu-bot/mcps?perfil=agente", h = {}, corpo) => fetch(`http://127.0.0.1:${port}${rota}`, { method: corpo ? "POST" : "GET", headers: { Authorization: "Bearer k", "Content-Type": "application/json", ...h }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  const perguntar = async (...a) => { const r = await pedir(...a); assert.equal(r.status, 200, saida); return r.json(); };
  /** O que decide os MCPs numa chamada: os servidores de cada `--mcp-config`, a permissão, a trava e a pasta. */
  const doTurno = (c) => ({ configs: c.configs, permissao: c.args.filter((a) => ["--dangerously-skip-permissions", "--permission-mode", "--strict-mcp-config"].includes(a)), liberadas: c.args.flatMap((a, i) => (a === "--allowedTools" && c.args[i + 1].startsWith("mcp__") ? [c.args[i + 1]] : [])), cwd: c.cwd, porteiro: c.porteiro, casa: c.casa });

  before(async () => {
    home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-mcps-"))); fakeDir = path.join(home, "fake");
    const root = path.join(home, "backend"); cpSync(BACKEND, root, { recursive: true });
    for (const d of [fakeDir, path.join(home, ".claude", "projects"), path.join(modulos(), "claude-code"), path.join(modulos(), "sem-licenca")]) mkdirSync(d, { recursive: true });
    const falso = arq("claude"); writeFileSync(falso, `#!/bin/sh\nexec "${process.execPath}" "${path.join(AQUI, "fixtures", "claude-falso-mcps.mjs")}" "$@"\n`, { mode: 0o755 });
    writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
    writeFileSync(path.join(modulos(), "claude-code", "turno.json"), JSON.stringify({ produto: "meu-bot-claude", perfis: ["agente", "planejar"], mcp: { computador: { command: "node", args: ["c.mjs"], env: { CHAVE: "${CHAVE}" } } } }));
    writeFileSync(path.join(modulos(), "claude-code", "ligado"), "");
    writeFileSync(path.join(modulos(), "sem-licenca", "turno.json"), JSON.stringify({ produto: "meu-bot-conexoes", perfis: ["agente"], mcp: { notion: { command: "x" } } }));
    writeFileSync(path.join(modulos(), "sem-licenca", "ligado"), "");
    mkdirSync(path.join(home, ".config", "meu-bot", "modulos"), { recursive: true }); writeFileSync(path.join(home, ".config", "meu-bot", "modulos", "claude-code.env"), "CHAVE=segredo-do-modulo\n");
    cena({}); port = await portaLivre();
    writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nMODULOS_KEY=m\nCRM_AGENT_KEY=a\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "wa")}\n`);
    child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "sessoes.json") } });
    for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
    for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(`backend não subiu:\n${saida}`); await pausa(50); }
  });
  after(async () => {
    const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } };
    sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  beforeEach(() => cena({ mcps: { computador: { tools: [{ name: "bash", description: "Roda um comando" }, { name: "ler" }] }, github: { status: "needs-auth" }, crm: { status: "failed", error: "GET https://crm.x/mcp?token=abc123def 500" } } }));

  test("a lista de um turno, com a origem, as ferramentas e o motivo, sem mandar mensagem nenhuma", async () => {
    const r = await perguntar(); const i = n();
    assert.deepEqual(r, { mcps: [
      { nome: "computador", estado: "connected", origem: "modulo:claude-code", total: 2, ferramentas: [{ nome: "bash", descricao: "Roda um comando" }, { nome: "ler" }] },
      { nome: "github", estado: "needs-auth", origem: "maquina" },
      { nome: "crm", estado: "failed", origem: "maquina", erro: "GET https://crm.x/mcp?token=… 500" },
    ], parcial: false });
    assert.equal(await esperar(() => existsSync(arq(`fim-${i}`)) && readFileSync(arq(`fim-${i}`), "utf8")), "ok");
    const entrada = readFileSync(arq(`entrada-${i}`), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.ok(entrada.length >= 2 && entrada.every((l) => l.type === "control_request"), "só o canal de controle: sem mensagem não há turno, e o limite da conta não anda");
    assert.ok(chamada(i).args.includes("--no-session-persistence"), "não deixa sessão na máquina");
    assert.ok(!JSON.stringify(r).includes("segredo-do-modulo"));
    assert.deepEqual(await semTurnos(), [], "o arquivo com as credenciais do módulo sai junto");
    assert.match(saida, /mcps do agente: 1 de 3 ligados em \d+ ms/); assert.ok(!saida.includes("abc123def"));
  });

  for (const perfil of ["agente", "planejar", "claudecode"]) test(`os MCPs do ${perfil} são os mesmos do turno dele`, async () => {
    const turno = await pedir("/v1/chat/completions", {}, { model: perfil, messages: [{ role: "user", content: "oi" }] }); assert.equal(turno.status, 200, saida);
    const doChat = doTurno(chamada()), i = n();
    await perguntar(`/v1/meu-bot/mcps?perfil=${perfil}`); assert.equal(n(), i + 1);
    const daLista = doTurno(chamada());
    assert.deepEqual(daLista, doChat);
    assert.deepEqual(daLista.configs.map((c) => Object.keys(c.servidores)), perfil === "claudecode" ? [] : [["computador"]], "o módulo sem licença nesta máquina não entra");
    if (perfil !== "claudecode") assert.equal(daLista.configs[0].servidores.computador.env.CHAVE, "segredo-do-modulo");
    assert.equal(daLista.permissao.includes("--strict-mcp-config"), perfil === "planejar");
  });

  test("a ponte que o app manda segue a mesma regra do turno: sem licença, ela não entra", async () => {
    const pontes = { "X-Meu-Bot-Browser-Port": "45001", "X-Meu-Bot-Ferramentas-Port": "45002" };
    await perguntar(undefined, pontes);
    assert.deepEqual(chamada().configs.map((c) => Object.keys(c.servidores)), [["computador"]]);
    assert.match(saida, /navegador pedido sem Pro nem o adicional/);
  });

  test("abrir a lista duas vezes seguidas é uma consulta só; quem não é o app e perfil que não é de conversa ficam de fora", async () => {
    const i = n(), [a, b] = await Promise.all([perguntar(), perguntar()]);
    assert.deepEqual(a, b); assert.equal(n(), i + 1);
    for (const [chave, status] of [["Bearer m", 403], ["Bearer a", 403], ["Bearer errada", 401]]) assert.equal((await pedir(undefined, { Authorization: chave })).status, status, chave);
    for (const perfil of ["tarefa", "lateral", "escritor", "whatsapp", "toString", "ollama"]) assert.equal((await pedir(`/v1/meu-bot/mcps?perfil=${perfil}`)).status, 404, perfil);
    assert.equal(n(), i + 1, "nenhum deles subiu a CLI");
  });

  test("a CLI que não responde o pedido vira um código, e o app segue com a lista que tem", async () => {
    cena({ modo: "recusa" }); assert.deepEqual(await perguntar(), { erro: "sem_suporte" });
    cena({ modo: "cai" }); assert.deepEqual(await perguntar(), { erro: "cli" });
    assert.match(saida, /mcps do agente: cli a CLI saiu com código 2: Error: faltou token=… no arquivo/); assert.ok(!saida.includes("abc123456789"));
    assert.deepEqual(await semTurnos(), []);
  });
});
