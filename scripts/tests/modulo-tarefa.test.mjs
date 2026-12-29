/** A tarefa agendada de um módulo do Pro: o pedido, e com o server.js de pé quem pode pedir e com que ferramentas o turno sai. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const mt = createRequire(import.meta.url)(path.join(BACKEND, "modulo-tarefa.js"));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

test("o pedido: recusa o incompleto e o grande demais; sem o Pro o motor nem é chamado; uma por vez, e a falha solta a vez", async () => {
  const code = (c) => (e) => e.code === c;
  for (const c of ["{", "null", "{}", '{"produto":"p"}', '{"produto":"p","texto":" "}', '{"produto":"p","texto":5}']) assert.throws(() => mt.lerPedido(c), code("pedido_invalido"), c);
  assert.throws(() => mt.lerPedido(JSON.stringify({ produto: "p", texto: "x".repeat(mt.MAX_TEXTO + 1) })), code("grande_demais"));
  assert.deepEqual(mt.lerPedido('{"produto":"p","texto":"x","tarefa":"a\\n b"}'), { produto: "p", tarefa: "a b", texto: "x" });
  let chamadas = 0, solta; const log = [];
  const pedir = mt.criar({ liberado: (p) => p === "ok", log: (l) => log.push(l), gerar: () => { chamadas++; return new Promise((s, r) => { solta = { s, r }; }); } }), corpo = (produto) => JSON.stringify({ produto, texto: "segredo" });
  await assert.rejects(pedir(corpo("outro")), code("sem_pro")); assert.equal(chamadas, 0);
  const a = pedir(corpo("ok")); await assert.rejects(pedir(corpo("ok")), code("ocupado")); solta.r(new Error("caiu")); await assert.rejects(a, /caiu/);
  const b = pedir(corpo("ok")); solta.s(" feito "); assert.deepEqual(await b, { texto: "feito" });
  const c = pedir(corpo("ok")); solta.s(" "); await assert.rejects(c, code("sem_texto"));
  assert.ok(!log.join().includes("segredo") && !log.join().includes("feito"), "o conteúdo não vai para o log");
});

test("com o backend de pé: só produto do Pro com o Pro valendo, com os poderes do agente e sem o MCP da própria agenda", { timeout: 90_000 }, async () => {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-tarefa-"))), root = path.join(home, "backend"), fakeDir = path.join(home, "fake"), dados = path.join(home, ".local", "share", "meu-bot");
  cpSync(BACKEND, root, { recursive: true });
  // O `claude` de mentira do rodízio, com uma cópia do --mcp-config: o backend apaga o arquivo no fim do turno.
  const falso = path.join(home, "claude.sh");
  writeFileSync(falso, `#!/usr/bin/env bash\nn=$(( $(cat "$FAKE_DIR/n" 2>/dev/null || echo 0) + 1 ))\nwhile [ $# -gt 0 ] && [ "$1" != "--version" ]; do R+=("$1"); [ "$1" = "--mcp-config" ] && cp "$2" "$FAKE_DIR/mcp-$n"; shift; done\nexec "${path.join(AQUI, "fixtures", "claude-falso.sh")}" "$@" "\${R[@]}"\n`);
  chmodSync(falso, 0o755); chmodSync(path.join(AQUI, "fixtures", "claude-falso.sh"), 0o755);
  for (const d of [fakeDir, path.join(home, ".claude", "projects")]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(fakeDir, "roteiro"), ""); writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  for (const [id, nome] of [["mcp", "notas"], ["agenda", "agenda"]]) {
    const d = path.join(dados, "modulos", id); mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, "ligado"), "");
    writeFileSync(path.join(d, "turno.json"), JSON.stringify({ produto: `meu-bot-${id}`, perfis: ["agente"], mcpPorPerfil: { agente: { [nome]: { type: "http", url: `https://${nome}.exemplo/mcp` } } } }));
  }
  const licenca = (x) => writeFileSync(path.join(dados, "licenca.json"), JSON.stringify({ plan: "pro", status: "active", interval: "monthly", expiresAt: null, deviceLimit: 3, produtos: [], ...x }));
  licenca({ plan: "free", status: "free" });
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nMODULOS_KEY=km\nCRM_AGENT_KEY=ka\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "wa")}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "sessoes.json") } });
  let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  try {
    for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(`backend não subiu:\n${saida}`); await pausa(50); }
    const pedir = async (rota, corpo, chave = "km") => { const r = await fetch(`http://127.0.0.1:${port}${rota}`, { method: corpo ? "POST" : "GET", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) }); return { status: r.status, ...(await r.json()) }; };
    const tarefa = (x = {}, chave) => pedir("/v1/meu-bot/tarefa", { produto: "meu-bot-agenda", tarefa: "Notícias", texto: "resuma as notícias", ...x }, chave);
    const chamadas = () => (existsSync(path.join(fakeDir, "n")) ? Number(readFileSync(path.join(fakeDir, "n"), "utf8")) : 0), mcps = (n) => Object.keys(JSON.parse(readFileSync(path.join(fakeDir, `mcp-${n}`), "utf8")).mcpServers).sort();

    const semPro = await tarefa(); assert.deepEqual([semPro.status, semPro.error.code, chamadas()], [403, "sem_pro", 0]);
    licenca({ status: "trialing", expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    assert.deepEqual([(await tarefa({}, "ka")).status, (await tarefa({}, "errada")).status, (await tarefa({ produto: "meu-bot-diego" })).status, (await tarefa({ produto: "meu-bot-mcp" })).status, chamadas()], [404, 401, 403, 403, 0], "a chave do agente não roda tarefa; outro módulo, mesmo do Pro, também não");
    const ok = await tarefa(); assert.equal(ok.status, 200, JSON.stringify(ok) + saida); assert.ok(ok.texto.length > 0);
    const linha = readFileSync(path.join(fakeDir, "log"), "utf8"); assert.ok(linha.includes("--dangerously-skip-permissions") && linha.includes("tarefa agendada") && !linha.includes("resuma as notícias"), "age, sabe que está só, e o pedido vai pelo stdin");
    assert.match(readFileSync(path.join(fakeDir, "prompt-1"), "utf8"), /Notícias[\s\S]*resuma as notícias/);
    assert.deepEqual(mcps(1), ["notas"], "os módulos do agente, menos a agenda");
    await pedir("/v1/chat/completions", { model: "agente", messages: [{ role: "user", content: "oi" }] }, "k"); assert.deepEqual(mcps(2), ["agenda", "notas"], "no chat a agenda entra");
    assert.ok(!(await pedir("/v1/models", null, "k")).data.some((m) => m.id === "tarefa"), "não aparece no menu de modos");
    writeFileSync(path.join(fakeDir, "segura-3"), ""); const longa = tarefa(); for (let i = 0; i < 100 && chamadas() < 3; i++) await pausa(50);
    assert.equal((await tarefa()).error.code, "ocupado"); rmSync(path.join(fakeDir, "segura-3")); assert.equal((await longa).status, 200);
    licenca({ status: "trialing", expiresAt: "2020-01-01T00:00:00.000Z" }); assert.equal((await tarefa()).error.code, "sem_pro", "o teste acabou");
  } finally {
    const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } };
    sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
