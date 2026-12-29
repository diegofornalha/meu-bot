/**
 * Rodízio de contas de ponta a ponta: sobe o server.js num HOME descartável com um `claude` de mentira
 * (fixtures/claude-falso.sh) que bate o limite na 2ª chamada. A conversa começa na conta isolada (ordem 1),
 * o 2º turno é rejeitado nela e segue na padrão com o mesmo --resume; o cliente recebe o aviso `tipo: conta`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

/** `provedores`: o providers.json da máquina (sem ele vale o do backend, só com o agente). */
async function subir({ provedores = null } = {}) {
  // realpath: no macOS /var/folders é link de /private/var; o `claude` falso usa $PWD (resolvido) para achar projects/.
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-rod-")));
  const root = path.join(home, "backend"); cpSync(BACKEND, root, { recursive: true });
  const fake = path.join(AQUI, "fixtures", "claude-falso.sh"); chmodSync(fake, 0o755);
  const fakeDir = path.join(home, "fake"); mkdirSync(fakeDir);
  mkdirSync(path.join(home, ".claude", "projects"), { recursive: true });
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${fake}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "ws-agente")}\n`);
  if (provedores !== null) writeFileSync(path.join(root, "providers.json"), JSON.stringify(provedores));
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, env: { ...process.env, HOME: home, PYTHONDONTWRITEBYTECODE: "1", FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(root, "data", "sessions.json") }, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let saida = "";
  child.stdout.on("data", (d) => { saida += d.toString(); }); child.stderr.on("data", (d) => { saida += d.toString(); });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`backend não subiu:\n${saida}`)), 15_000);
    const tick = () => { if (/ouvindo em/.test(saida)) { clearTimeout(t); resolve(); } else if (child.exitCode !== null) { clearTimeout(t); reject(new Error(`backend saiu:\n${saida}`)); } else setTimeout(tick, 50); };
    tick();
  });
  const base = `http://127.0.0.1:${port}`;
  const api = async (method, p, body) => { const r = await fetch(`${base}${p}`, { method, headers: { Authorization: "Bearer k", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json() }; };
  const turno = async (conv, texto, seen, model = "claudecode") => {
    const r = await fetch(`${base}/v1/chat/completions`, { method: "POST", headers: { Authorization: "Bearer k", "Content-Type": "application/json", "X-Stream-Mode": "live", "X-Conversation-Id": conv, "X-Conversation-Seen": String(seen) }, body: JSON.stringify({ model, stream: true, messages: texto }) });
    const linhas = (await r.text()).split("\n").filter((l) => l.startsWith("data: ") && l !== "data: [DONE]").map((l) => JSON.parse(l.slice(6)));
    // O que chegou e em que ordem (trechos seguidos do mesmo tipo contam uma vez).
    const ordem = linhas.map((c) => (c.x_meu_bot?.fallback ? "aviso" : c.x_meu_bot?.mcps ? "mcps" : c.choices?.[0]?.delta?.content ? "texto" : null)).filter((x) => x !== null).filter((x, i, l) => x !== l[i - 1]);
    return { status: r.status, ordem, mcps: linhas.filter((c) => c.x_meu_bot?.mcps).map((c) => c.x_meu_bot.mcps), resumed: r.headers.get("x-session-resumed"), texto: linhas.map((c) => c.choices?.[0]?.delta?.content ?? "").join(""), avisos: linhas.filter((c) => c.x_meu_bot?.fallback).map((c) => c.x_meu_bot.fallback), erro: linhas.map((c) => c.x_meu_bot?.erro).find(Boolean) ?? null };
  };
  // Espera o processo sair antes de apagar a pasta: ele ainda grava (sessões, auditoria) ao receber o SIGTERM. O backend
  // roda no próprio grupo de processos (detached), e o sinal vai para o grupo inteiro: o `claude` falso que ele lançou
  // não fica órfão gravando no HOME. Se o grupo não sai em 6 s (a suíte inteira deixa a máquina lenta), vai o SIGKILL.
  // Sem isso o rmSync dava ENOTEMPTY no hook de rebuild e o origin/main não era reinstalado. O PYTHONDONTWRITEBYTECODE,
  // no spawn, faz o mesmo pelo python3 que o backend lança: ele gravava o cache em $HOME/Library/Caches/com.apple.python
  // no meio da remoção (era o que sobrava nas pastas que o rmSync não conseguia apagar).
  const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* o grupo já saiu */ } };
  const saiu = (ms) => new Promise((resolve) => { if (child.exitCode !== null || child.signalCode !== null) return resolve(true); child.once("exit", () => resolve(true)); setTimeout(() => resolve(false), ms).unref(); });
  const parar = async () => {
    sinal("SIGTERM");
    if (!(await saiu(6000))) { sinal("SIGKILL"); await saiu(3000); }
    sinal("SIGKILL"); // o que sobrou do grupo (o python3 da auditoria, um filho que ignorou o SIGTERM)
    // O kill só entrega o sinal: espera o grupo sumir de verdade (ESRCH) antes de apagar, até 3 s.
    for (let i = 0; i < 60; i++) { try { process.kill(-child.pid, 0); } catch { break; } await new Promise((r) => setTimeout(r, 50)); }
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  return { home, fakeDir, api, turno, parar, saida: () => saida };
}

/** A lista de MCPs que o `claude` falso põe no init da chamada n. */
const mcpsDaChamada = (n) => [{ nome: `mcp-da-chamada-${n}`, estado: "connected" }];

test("limite na conta isolada: o mesmo turno continua na padrão com --resume e o cliente recebe o aviso tipo conta", { timeout: 60_000 }, async () => {
  const s = await subir();
  try {
    const criada = await s.api("POST", "/v1/meu-bot/contas-claude", { rotulo: "Segunda" });
    assert.equal(criada.status, 200);
    const c = criada.json.conta;
    assert.equal(c.logada, false);
    // "Login" na conta isolada: o oauthAccount na pasta dela (o que o `claude auth login` deixa).
    const f = path.join(c.home, ".claude.json");
    writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), oauthAccount: { emailAddress: "segunda@x.y" } }));
    const conferida = await s.api("POST", `/v1/meu-bot/contas-claude/${c.id}/conferir`);
    assert.deepEqual(conferida.json.contas.map((x) => [x.id, x.logada, x.email]), [[c.id, true, "segunda@x.y"], ["padrao", true, "padrao@x.y"]]);
    assert.equal(conferida.json.atual, c.id, "a isolada vem antes da padrão");

    // Turno 1: normal, na conta isolada; registra o uso (42%) e abre a sessão.
    const msgs = [{ role: "user", content: "oi" }];
    const t1 = await s.turno("conv1", msgs, 0);
    assert.equal(t1.status, 200); assert.equal(t1.resumed, "false"); assert.deepEqual(t1.avisos, []);
    assert.match(t1.texto, new RegExp(`chamada 1 em ${c.home.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.deepEqual(t1.mcps, [mcpsDaChamada(1)]); assert.deepEqual(t1.ordem, ["mcps", "texto"], "a lista chega antes do texto");
    const depois1 = (await s.api("GET", "/v1/meu-bot/contas-claude")).json;
    assert.equal(depois1.contas[0].uso.sessao.pct, 42);
    const status1 = (await s.api("GET", "/v1/meu-bot/status")).json;
    assert.equal(status1.claude.email, "segunda@x.y"); assert.equal(status1.contas.atual, c.id); assert.equal(status1.contas.total, 2);

    // Turno 2: a isolada é rejeitada → esgotada até o reset; o turno segue na padrão com --resume da mesma sessão.
    msgs.push({ role: "assistant", content: t1.texto }, { role: "user", content: "e aí?" });
    const t2 = await s.turno("conv1", msgs, 2);
    assert.equal(t2.status, 200);
    assert.match(t2.texto, /chamada 3 em padrao/);
    assert.deepEqual(t2.avisos.map((a) => [a.from, a.to, a.tipo]), [["Segunda", "Login padrão", "conta"]]);
    // A 2ª chamada disse os MCPs dela e bateu o limite sem responder: a lista que chega é a da 3ª, que respondeu.
    assert.deepEqual(t2.mcps, [mcpsDaChamada(3)]); assert.deepEqual(t2.ordem, ["aviso", "mcps", "texto"]);
    const log = readFileSync(path.join(s.fakeDir, "log"), "utf8").trim().split("\n");
    assert.equal(log.length, 3);
    assert.match(log[1], new RegExp(`^2\\|${c.home.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\|.*--resume sess-0001-aaaa`), "a 2ª chamada já retomava a sessão na isolada");
    assert.match(log[2], /^3\|\|.*--resume sess-0001-aaaa/, "a 3ª chamada retoma a mesma sessão sem CLAUDE_CONFIG_DIR (padrão)");
    const depois2 = (await s.api("GET", "/v1/meu-bot/contas-claude")).json;
    const isolada = depois2.contas.find((x) => x.id === c.id);
    assert.equal(isolada.uso.estado, "esgotada"); assert.ok(isolada.uso.ate > Math.floor(Date.now() / 1000) + 3000, "ate vem do resetsAt do evento");
    assert.equal(depois2.atual, "padrao");
    const status2 = (await s.api("GET", "/v1/meu-bot/status")).json;
    assert.equal(status2.claude.email, null, "a padrão sem profile.json não tem e-mail"); assert.equal(status2.contas.atual, "padrao"); assert.equal(status2.contas.esgotadas, 1);

    // Usar agora: sai de esgotada, mas o evento registrou 100% da sessão até o reset → fica em aviso, e a padrão segue na frente.
    const volta = (await s.api("POST", `/v1/meu-bot/contas-claude/${c.id}/usar-agora`)).json;
    assert.equal(volta.contas.find((x) => x.id === c.id).uso.estado, "aviso");
    assert.equal(volta.atual, "padrao");
    // Limiares: gravados e devolvidos (clamp 50..100; estratégia inválida vira a padrão).
    assert.deepEqual((await s.api("PUT", "/v1/meu-bot/contas-claude/limiares", { sessao: 80, semanal: 30, estrategia: "x" })).json.limiares, { sessao: 80, semanal: 50 });
    // Remover: a pasta some; a padrão fica.
    const removida = (await s.api("DELETE", `/v1/meu-bot/contas-claude/${c.id}`)).json;
    assert.deepEqual(removida.contas.map((x) => x.id), ["padrao"]);
    assert.equal((await s.api("DELETE", "/v1/meu-bot/contas-claude/padrao")).status, 400);
    assert.equal((await s.api("PATCH", "/v1/meu-bot/contas-claude/c-00000000", { rotulo: "x" })).status, 404);
  } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; throw e; }
  finally { await s.parar(); }
});

/** Um intermediário de mentira (o Claude Code Global do admin): responde o rodízio e recebe as contas entregues. */
async function intermediarioFalso(estado) {
  const pedidos = [];
  const srv = http.createServer((req, res) => {
    const partes = [];
    req.on("data", (d) => partes.push(d));
    req.on("end", () => {
      const corpo = Buffer.concat(partes).toString("utf8");
      pedidos.push({ method: req.method, url: req.url, auth: req.headers.authorization, corpo });
      const responder = (status, j) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(j)); };
      if (req.method === "GET" && req.url === "/meu-bot/rodizio") return responder(200, estado.rodizio);
      if (req.method === "POST" && req.url === "/meu-bot/rodizio/contas") return responder(estado.entrega.status, estado.entrega.corpo);
      if (req.method === "DELETE" && /^\/meu-bot\/rodizio\/contas\/\d+$/.test(req.url) && estado.tirar) return responder(estado.tirar.status, estado.tirar.corpo);
      if (req.method === "POST" && req.url === "/meu-bot/rodizio/conferir" && estado.conferir) return responder(estado.conferir.status, estado.conferir.corpo);
      return responder(403, { type: "error", error: { type: "permission_error", message: "o Claude Code Global só atende conversas" } });
    });
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${srv.address().port}`, pedidos, fechar: () => { srv.close(); srv.closeAllConnections?.(); } };
}

/** Cria a conta isolada "Segunda" já logada (o oauthAccount na pasta dela) e devolve o registro. */
async function contaSegunda(s) {
  const c = (await s.api("POST", "/v1/meu-bot/contas-claude", { rotulo: "Segunda" })).json.conta;
  const f = path.join(c.home, ".claude.json");
  writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), oauthAccount: { emailAddress: "segunda@x.y" } }));
  await s.api("POST", `/v1/meu-bot/contas-claude/${c.id}/conferir`);
  return c;
}
const lerLog = (s) => readFileSync(path.join(s.fakeDir, "log"), "utf8").trim().split("\n");
const lerPrompt = (s, n) => readFileSync(path.join(s.fakeDir, `prompt-${n}`), "utf8");

test("limite no meio da resposta, com outra conta livre: o mesmo turno segue nela, retomando a sessão com o pedido de continuar", { timeout: 60_000 }, async () => {
  const s = await subir();
  try {
    const c = await contaSegunda(s);
    writeFileSync(path.join(s.fakeDir, "roteiro"), "1:meio\n");
    const msgs = [{ role: "user", content: "faça o trabalho longo" }];
    const t1 = await s.turno("meio1", msgs, 0);
    assert.equal(t1.status, 200);
    // O trecho da 1ª conta e a continuação da 2ª chegam na mesma resposta, em parágrafos separados e sem "[erro …]".
    assert.match(t1.texto, /começo da chamada 1 em .*ficou por escrever\n\nolá da chamada 2 em padrao$/s);
    assert.doesNotMatch(t1.texto, /\[erro/);
    assert.equal(t1.erro, null);
    assert.deepEqual(t1.avisos.map((a) => [a.from, a.to, a.tipo]), [["Segunda", "Login padrão", "conta"]]);
    // As duas contas responderam: vem uma lista de cada, e o app fica com a última.
    assert.deepEqual(t1.mcps, [mcpsDaChamada(1), mcpsDaChamada(2)]);
    const log = lerLog(s);
    assert.equal(log.length, 2);
    assert.doesNotMatch(log[0], /--resume/, "a 1ª chamada abre a sessão");
    assert.match(log[1], /^2\|\|.*--resume sess-0001-aaaa/, "a 2ª retoma a sessão que a 1ª deixou, na conta padrão");
    // O pedido da pessoa não é repetido: a 2ª chamada recebe só o pedido fixo de continuar.
    assert.match(lerPrompt(s, 1), /faça o trabalho longo/);
    assert.match(lerPrompt(s, 2), /^A resposta anterior parou no meio/);
    assert.doesNotMatch(lerPrompt(s, 2), /trabalho longo/);
    const isolada = (await s.api("GET", "/v1/meu-bot/contas-claude")).json.contas.find((x) => x.id === c.id);
    assert.equal(isolada.uso.estado, "esgotada"); assert.ok(isolada.uso.ate > Math.floor(Date.now() / 1000) + 3000, "ate vem do resetsAt do evento");

    // O turno seguinte retoma a mesma sessão, na conta que terminou a resposta.
    msgs.push({ role: "assistant", content: t1.texto }, { role: "user", content: "e depois?" });
    const t2 = await s.turno("meio1", msgs, 2);
    assert.equal(t2.resumed, "true"); assert.match(t2.texto, /chamada 3 em padrao/);
    assert.equal(lerPrompt(s, 3), "e depois?");
  } finally { await s.parar(); }
});

test("limite no meio da resposta, sem outra conta: o fim do turno diz o código e a hora da volta, e a sessão fica guardada", { timeout: 60_000 }, async () => {
  const s = await subir();
  try {
    writeFileSync(path.join(s.fakeDir, "roteiro"), "1:meio\n");
    const msgs = [{ role: "user", content: "faça o trabalho longo" }];
    const antes = Math.floor(Date.now() / 1000);
    const t1 = await s.turno("meio2", msgs, 0);
    assert.equal(t1.status, 200);
    assert.match(t1.texto, /começo da chamada 1 em padrao.*\n\n\[erro claudecode: limite de uso da conta \(five_hour\)\]$/s);
    assert.equal(t1.erro.code, "conta_limite");
    assert.ok(t1.erro.resets >= antes + 3590 && t1.erro.resets <= antes + 3700, `resets vem do resetsAt do evento (${t1.erro.resets})`);
    assert.deepEqual(t1.avisos, []);
    assert.equal(lerLog(s).length, 1, "sem outra conta, nada é refeito por conta própria");

    // O contrato com o app: o que o backend escreveu é o que a janela lê para marcar a retomada (src/shared/retomada.ts).
    const { lerErroDoTurno, planoDeRetomada, MARGEM_MS } = await import("../../dist/shared/retomada.js");
    const lido = lerErroDoTurno(t1.erro);
    assert.deepEqual(lido, { code: "conta_limite", resets: t1.erro.resets });
    assert.equal(planoDeRetomada({ agora: Date.now(), resets: lido.resets, seguidas: 1 }), lido.resets * 1000 + MARGEM_MS, "a retomada sai na hora do reset que o backend informou");

    // A pessoa (ou o app, na hora da volta) escreve "continue": a sessão do turno que parou é retomada, e só a
    // mensagem nova vai para a CLI. Antes, um 1º turno parado assim perdia a sessão e recomeçava de um resumo.
    msgs.push({ role: "assistant", content: t1.texto }, { role: "user", content: "continue" });
    const t2 = await s.turno("meio2", msgs, 2);
    assert.equal(t2.status, 200); assert.equal(t2.resumed, "true");
    assert.match(lerLog(s)[1], /^2\|\|.*--resume sess-0001-aaaa/);
    assert.equal(lerPrompt(s, 2), "continue");
    assert.equal(t2.erro, null);
  } finally { await s.parar(); }
});

test("Claude no limite, com outro provedor na reserva: a resposta dele não leva a lista de MCPs da tentativa do Claude", { timeout: 60_000 }, async () => {
  const outro = http.createServer((req, res) => { req.resume(); res.writeHead(200, { "content-type": "text/event-stream" }); res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "olá do outro" } }] })}\n\ndata: [DONE]\n\n`); });
  await new Promise((ok) => outro.listen(0, "127.0.0.1", ok));
  const s = await subir({ provedores: [{ name: "agente", type: "claude", priority: 0 }, { name: "outro", type: "openai", priority: 10, base_url: `http://127.0.0.1:${outro.address().port}/v1`, model: "m" }] });
  try {
    // O limite pega a conta em todos os modelos da escada, e só então vem o outro provedor.
    writeFileSync(path.join(s.fakeDir, "roteiro"), Array.from({ length: 9 }, (_, i) => `${i + 1}:antes\n`).join(""));
    const t = await s.turno("reserva1", [{ role: "user", content: "oi" }], 0, "agente");
    assert.equal(t.status, 200); assert.equal(t.texto, "olá do outro");
    assert.ok(lerLog(s).length > 0, "o Claude foi tentado antes, e o init dele trouxe a lista");
    assert.deepEqual(t.mcps, []); assert.deepEqual(t.ordem, ["aviso", "texto"]);
  } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; throw e; }
  finally { await s.parar(); outro.closeAllConnections(); outro.close(); }
});

test("Compartilhado: sem a conta própria no rodízio o turno para em conta_exigida; entregue a conta, ela sai daqui", { timeout: 60_000 }, async () => {
  const estado = {
    rodizio: { contas: [{ n: 1, estado: "ok" }], aceitaContas: true, exige: true, emDia: false, suas: 0, cortesiaAte: null },
    entrega: { status: 422, corpo: { erro: { codigo: "plano", mensagem: "esta conta não tem um plano pago do Claude" } } },
  };
  const falso = await intermediarioFalso(estado);
  const s = await subir();
  try {
    const chave = "g".repeat(48);
    mkdirSync(path.join(s.home, ".local", "share", "meu-bot"), { recursive: true });
    writeFileSync(path.join(s.home, ".local", "share", "meu-bot", "claude-global.json"), JSON.stringify({ url: falso.url, chave }));
    // Precisa de conta e não tem: a conversa não começa, nem na conta padrão logada nem em outro provedor.
    const r = await s.api("POST", "/v1/chat/completions", { model: "claudecode", messages: [{ role: "user", content: "oi" }] });
    assert.equal(r.status, 503);
    assert.equal(r.json.error.code, "conta_exigida"); assert.match(r.json.error.message, /falta a sua conta do Claude no rodízio/);
    const lista = (await s.api("GET", "/v1/meu-bot/contas-claude")).json;
    assert.deepEqual(lista.contas[0].regras, { aceitaContas: true, exige: true, emDia: false, suas: 0, cortesiaAte: null }, "a tela recebe a situação junto da conta global");

    // A pessoa cria a conta e entra nela; a entrega recusada devolve o motivo e deixa a conta como estava.
    const c = (await s.api("POST", "/v1/meu-bot/contas-claude", { rotulo: "A minha" })).json.conta;
    const semLogin = await s.api("POST", `/v1/meu-bot/contas-claude/${c.id}/compartilhar`);
    assert.equal(semLogin.status, 409); assert.equal(semLogin.json.error.code, "sem_login");
    const cred = { accessToken: `sk-ant-${"a".repeat(40)}`, refreshToken: `sk-ant-${"r".repeat(40)}`, expiresAt: Date.now() + 3600_000, scopes: ["user:inference"] };
    writeFileSync(path.join(c.home, ".credentials.json"), JSON.stringify({ claudeAiOauth: cred }));
    const recusada = await s.api("POST", `/v1/meu-bot/contas-claude/${c.id}/compartilhar`);
    assert.equal(recusada.status, 422); assert.deepEqual(recusada.json.error, { message: "esta conta não tem um plano pago do Claude", type: "invalid_request_error", code: "plano" });
    assert.ok((await s.api("GET", "/v1/meu-bot/contas-claude")).json.contas.some((x) => x.id === c.id));
    assert.equal((await s.api("POST", "/v1/meu-bot/contas-claude/padrao/compartilhar")).status, 404, "o login da máquina não vai para o rodízio por aqui");

    // Aceita: o login viajou com a chave do usuário, a conta saiu daqui e a pessoa já está em dia.
    estado.entrega = { status: 200, corpo: { n: 2, de_novo: false } };
    estado.rodizio = { contas: [{ n: 1, estado: "ok" }, { n: 2, estado: "ok", sua: true }], aceitaContas: true, exige: true, emDia: true, suas: 1, cortesiaAte: null };
    const aceita = await s.api("POST", `/v1/meu-bot/contas-claude/${c.id}/compartilhar`);
    assert.equal(aceita.status, 200); assert.deepEqual(aceita.json.entregue, { n: 2 });
    assert.deepEqual(aceita.json.contas.map((x) => x.id), ["global", "padrao"]);
    assert.deepEqual(aceita.json.contas[0].rodizio.map((x) => [x.rotulo, x.sua]), [["Conta 1", false], ["Conta 2", true]]);
    assert.equal(aceita.json.contas[0].regras.emDia, true);
    assert.equal(existsSync(path.join(c.home, ".credentials.json")), false, "o login não fica na pasta do usuário");
    const entregas = falso.pedidos.filter((p) => p.url === "/meu-bot/rodizio/contas");
    assert.deepEqual(entregas.map((p) => [p.method, p.auth]), [["POST", `Bearer ${chave}`], ["POST", `Bearer ${chave}`]]);
    assert.deepEqual(JSON.parse(entregas[1].corpo), { claudeAiOauth: cred }, "só o login viaja: nenhum caminho da pasta do usuário");
    // Em dia: a exigência não segura mais a conversa (o turno sai da trava e segue para o Claude).
    const depois = await s.api("POST", "/v1/chat/completions", { model: "claudecode", messages: [{ role: "user", content: "oi" }] });
    assert.notEqual(depois.json.error?.code, "conta_exigida");

    // A conta criada pelo app só para entrar no rodízio (`descartar`) e recusada de vez não fica como conta só da pessoa.
    estado.entrega = { status: 409, corpo: { erro: { codigo: "repetida", mensagem: "esta conta já está no rodízio, posta por outro participante" } } };
    const d = (await s.api("POST", "/v1/meu-bot/contas-claude", { rotulo: "Outra" })).json.conta;
    writeFileSync(path.join(d.home, ".credentials.json"), JSON.stringify({ claudeAiOauth: cred }));
    const descartada = await s.api("POST", `/v1/meu-bot/contas-claude/${d.id}/compartilhar`, { descartar: true });
    assert.equal(descartada.status, 409);
    assert.deepEqual(descartada.json.error, { message: "esta conta já está no rodízio, posta por outro participante", type: "invalid_request_error", code: "repetida", descartada: true });
    assert.deepEqual((await s.api("GET", "/v1/meu-bot/contas-claude")).json.contas.map((x) => x.id), ["global", "padrao"]);
    assert.equal(existsSync(path.join(d.home, ".credentials.json")), false);
  } finally { await s.parar(); falso.fechar(); }
});

test("Linha de uso no Global: os limites são os da conta do rodízio que respondeu, relidos a cada resposta", { timeout: 60_000 }, async () => {
  const t = Math.floor(Date.now() / 1000);
  const conta = (n, sessao, semanal, vistoEm, atual) => ({ n, estado: "ok", sessao: { pct: sessao, resets: t + 3600 }, semanal: { pct: semanal, resets: t + 86_400 }, vistoEm, atual });
  const estado = { rodizio: { contas: [conta(7, 60, 87, t - 400, false), conta(19, 8, 42, t - 9000, true)] }, entrega: { status: 500, corpo: {} } };
  const falso = await intermediarioFalso(estado);
  const s = await subir();
  try {
    const base = path.join(s.home, ".local", "share", "meu-bot"); mkdirSync(base, { recursive: true });
    writeFileSync(path.join(base, "claude-global.json"), JSON.stringify({ url: falso.url, chave: "g".repeat(48) }));
    writeFileSync(path.join(s.fakeDir, "roteiro"), ""); // nenhuma chamada bate o limite
    // O registro local como estava na máquina em 29 dez 2026: parado no último aviso da CLI, seis dias antes.
    writeFileSync(path.join(base, "contas-claude-uso.json"), JSON.stringify({ global: { estado: "ok", sessao: { pct: 97, resets: t - 500_000 }, semanal: { pct: 36, resets: t - 30_000 }, vistoEm: t - 520_000 } }));
    const linha = async () => { const { claude: c } = (await s.api("GET", "/v1/meu-bot/status")).json; return [c.assento, c.conta, c.sessionPct, c.weeklyPct, c.updated, c.email]; };
    const leituras = () => falso.pedidos.filter((p) => p.url === "/meu-bot/rodizio").length;
    assert.deepEqual(await linha(), ["global", "Conta 19", 8, 42, t - 9000, null], "ao abrir, os números de quem respondeu, e não os 97% e 36% de antes");
    assert.equal(leituras(), 1);

    // A resposta sai de outra conta. A lista foi lida há menos de um minuto, e a linha relê assim mesmo.
    estado.rodizio = { contas: [conta(7, 61, 88, t, true), conta(19, 8, 42, t - 9000, false)] };
    assert.equal((await linha())[1], "Conta 19"); assert.equal(leituras(), 1, "antes da resposta vale a lista guardada");
    const r = await s.turno("limites1", [{ role: "user", content: "oi" }], 0);
    assert.equal(r.status, 200); assert.match(r.texto, /olá da chamada 1/);
    assert.deepEqual(await linha(), ["global", "Conta 7", 61, 88, t, null]);
    assert.equal(leituras(), 2);
    // A CLI anotou 42% da sessão no registro local durante o turno: ele não volta a valer por cima da lista.
    assert.equal(JSON.parse(readFileSync(path.join(base, "contas-claude-uso.json"), "utf8")).global.sessao.pct, 42);

    // O intermediário reiniciou e ainda não sabe quem respondeu: sem conta e sem número, até a próxima resposta.
    estado.rodizio = { contas: [conta(7, 61, 88, t, false), conta(19, 8, 42, t - 9000, false)] };
    await s.turno("limites1", [{ role: "user", content: "oi" }, { role: "assistant", content: r.texto }, { role: "user", content: "e aí?" }], 2);
    assert.deepEqual(await linha(), ["global", null, null, null, null, null]);
  } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; throw e; }
  finally { await s.parar(); falso.fechar(); }
});

test("Super admin: tirar uma conta do rodízio pelo backend passa o pedido ao intermediário e devolve a lista relida", { timeout: 60_000 }, async () => {
  const estado = { rodizio: { contas: [{ n: 1, estado: "ok" }, { n: 3, estado: "bloqueada", tira: true }], aceitaContas: true, exige: false, emDia: true, suas: 0, cortesiaAte: null }, entrega: { status: 500, corpo: {} }, tirar: null };
  const falso = await intermediarioFalso(estado);
  const s = await subir();
  try {
    const chave = "g".repeat(48);
    // Sem o global ligado para este usuário, não há a quem pedir.
    const semGlobal = await s.api("DELETE", "/v1/meu-bot/contas-claude/rodizio/3");
    assert.equal(semGlobal.status, 409); assert.equal(semGlobal.json.error.code, "sem_global");
    mkdirSync(path.join(s.home, ".local", "share", "meu-bot"), { recursive: true });
    writeFileSync(path.join(s.home, ".local", "share", "meu-bot", "claude-global.json"), JSON.stringify({ url: falso.url, chave }));
    // A tela recebe a marca de cada conta que o super admin pode tirar.
    const lista = (await s.api("GET", "/v1/meu-bot/contas-claude")).json;
    assert.deepEqual(lista.contas[0].rodizio.map((x) => [x.rotulo, x.tira === true]), [["Conta 1", false], ["Conta 3", true]]);
    // Intermediário de antes desta rota (403 "só atende conversas"): a recusa explica.
    const antigo = await s.api("DELETE", "/v1/meu-bot/contas-claude/rodizio/3");
    assert.equal(antigo.status, 403); assert.equal(antigo.json.error.code, "antigo");
    // Quem não é super admin: a recusa do intermediário chega inteira.
    estado.tirar = { status: 403, corpo: { erro: { codigo: "so_super", mensagem: "só um super admin tira uma conta do rodízio desta máquina" } } };
    const recusa = await s.api("DELETE", "/v1/meu-bot/contas-claude/rodizio/3");
    assert.equal(recusa.status, 403); assert.deepEqual(recusa.json.error, { message: "só um super admin tira uma conta do rodízio desta máquina", type: "invalid_request_error", code: "so_super" });
    // Aceita: o DELETE viajou com a chave do usuário e só o número; a lista volta relida, sem a conta.
    estado.tirar = { status: 200, corpo: { n: 3 } };
    estado.rodizio = { ...estado.rodizio, contas: [{ n: 1, estado: "ok" }] };
    const ok = await s.api("DELETE", "/v1/meu-bot/contas-claude/rodizio/3");
    assert.equal(ok.status, 200); assert.deepEqual(ok.json.tirada, { n: 3 });
    assert.deepEqual(ok.json.contas[0].rodizio.map((x) => x.rotulo), ["Conta 1"]);
    const pedidos = falso.pedidos.filter((p) => p.method === "DELETE");
    assert.deepEqual(pedidos.map((p) => [p.url, p.auth, p.corpo]), Array(3).fill(["/meu-bot/rodizio/contas/3", `Bearer ${chave}`, ""]));
    // Fora da régua não vira pedido ao intermediário: cai na rota das contas desta máquina, que não a conhece.
    for (const fora of ["0", "1000", "abc", "3/x"]) assert.equal((await s.api("DELETE", `/v1/meu-bot/contas-claude/rodizio/${fora}`)).status, 404, fora);
    assert.equal(falso.pedidos.filter((p) => p.method === "DELETE").length, 3);
    // As outras rotas das contas seguem como eram: "rodizio" não é id de conta.
    assert.equal((await s.api("PATCH", "/v1/meu-bot/contas-claude/rodizio/3", { ativa: false })).status, 404);
  } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; throw e; }
  finally { await s.parar(); falso.fechar(); }
});

test("Super admin: conferir tudo pelo backend passa o pedido ao intermediário e devolve a lista com os números novos", { timeout: 60_000 }, async () => {
  const estado = { rodizio: { contas: [{ n: 1, estado: "ok", sessao: { pct: 0, resets: null } }, { n: 3, estado: "ok", tira: true }], aceitaContas: true, exige: false, emDia: true, suas: 0, cortesiaAte: null, confere: true }, entrega: { status: 500, corpo: {} }, tirar: null, conferir: null };
  const falso = await intermediarioFalso(estado);
  const s = await subir();
  try {
    const chave = "g".repeat(48);
    const conferir = () => s.api("POST", "/v1/meu-bot/contas-claude/rodizio/conferir", {});
    // Como no Compartilhado, o login desta máquina não tem conta: só as do rodízio entram na contagem.
    writeFileSync(path.join(s.home, ".claude.json"), JSON.stringify({ hasCompletedOnboarding: true }));
    // Sem o global ligado para este usuário, não há a quem pedir.
    const semGlobal = await conferir();
    assert.equal(semGlobal.status, 409); assert.equal(semGlobal.json.error.code, "sem_global");
    mkdirSync(path.join(s.home, ".local", "share", "meu-bot"), { recursive: true });
    writeFileSync(path.join(s.home, ".local", "share", "meu-bot", "claude-global.json"), JSON.stringify({ url: falso.url, chave }));
    // A tela recebe a marca que mostra o botão ao super admin.
    assert.equal((await s.api("GET", "/v1/meu-bot/contas-claude")).json.contas[0].regras.confere, true);
    // Intermediário de antes desta rota (403 "só atende conversas"): a recusa explica.
    const antigo = await conferir();
    assert.equal(antigo.status, 403); assert.equal(antigo.json.error.code, "antigo");
    // Quem não é super admin, e o pedido cedo demais: a recusa do intermediário chega inteira.
    estado.conferir = { status: 403, corpo: { erro: { codigo: "so_super", mensagem: "só um super admin confere as contas do rodízio desta máquina" } } };
    const recusa = await conferir();
    assert.equal(recusa.status, 403); assert.deepEqual(recusa.json.error, { message: "só um super admin confere as contas do rodízio desta máquina", type: "invalid_request_error", code: "so_super" });
    estado.conferir = { status: 429, corpo: { erro: { codigo: "cedo", mensagem: "as contas acabaram de ser conferidas; tente de novo em 12 s" } } };
    const cedo = await conferir();
    assert.equal(cedo.status, 429); assert.equal(cedo.json.error.code, "cedo");
    // Aceito: o POST viajou com a chave do usuário e sem corpo; a lista volta relida, com o que o intermediário leu.
    estado.conferir = { status: 200, corpo: { conferidas: 2, falhas: 0 } };
    estado.rodizio = { ...estado.rodizio, contas: [{ n: 1, estado: "ok", sessao: { pct: 26, resets: null } }, { n: 3, estado: "esgotada", sessao: { pct: 100, resets: null }, tira: true }] };
    const ok = await conferir();
    assert.equal(ok.status, 200); assert.deepEqual(ok.json.conferido, { conferidas: 2, falhas: 0 }, "a contagem é a do intermediário; o login desta máquina, sem conta, não entra");
    assert.deepEqual(ok.json.contas[0].rodizio.map((x) => [x.rotulo, x.estado, x.sessao.pct]), [["Conta 1", "ok", 26], ["Conta 3", "esgotada", 100]]);
    const pedidos = falso.pedidos.filter((p) => p.method === "POST" && p.url === "/meu-bot/rodizio/conferir");
    assert.deepEqual(pedidos.map((p) => [p.auth, p.corpo]), Array(4).fill([`Bearer ${chave}`, ""]));
    // As outras rotas seguem como eram: o caminho só vale no POST exato.
    assert.equal((await s.api("PATCH", "/v1/meu-bot/contas-claude/rodizio/conferir", { ativa: false })).status, 404);
    assert.equal((await s.api("POST", "/v1/meu-bot/contas-claude/rodizio/conferir/x", {})).status, 404);
  } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; throw e; }
  finally { await s.parar(); falso.fechar(); }
});
