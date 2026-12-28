/** O módulo do Pro com o server.js de pé e um `claude` de mentira: a rota de acesso e que MCP entra em cada turno. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

test("sem o Pro nada entra; no teste grátis e no Pro cada MCP entra só no lugar dele; vencido, sai", { timeout: 90_000 }, async () => {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-mcp-"))), root = path.join(home, "backend"), fakeDir = path.join(home, "fake"), dados = path.join(home, ".local", "share", "meu-bot");
  cpSync(BACKEND, root, { recursive: true });
  // O `claude` de mentira do rodízio, com uma cópia do --mcp-config: o backend apaga o arquivo no fim do turno.
  const falso = path.join(home, "claude.sh");
  writeFileSync(falso, `#!/usr/bin/env bash\nn=$(( $(cat "$FAKE_DIR/n" 2>/dev/null || echo 0) + 1 ))\nwhile [ $# -gt 0 ] && [ "$1" != "--version" ]; do R+=("$1"); [ "$1" = "--mcp-config" ] && cp "$2" "$FAKE_DIR/mcp-$n"; shift; done\nexec "${path.join(AQUI, "fixtures", "claude-falso.sh")}" "$@" "\${R[@]}"\n`);
  chmodSync(falso, 0o755); chmodSync(path.join(AQUI, "fixtures", "claude-falso.sh"), 0o755);
  for (const d of [fakeDir, path.join(home, ".claude", "projects"), path.join(dados, "modulos", "mcp"), path.join(home, ".config", "meu-bot", "modulos")]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(fakeDir, "roteiro"), "");
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  writeFileSync(path.join(dados, "modulos", "mcp", "ligado"), "");
  writeFileSync(path.join(home, ".config", "meu-bot", "modulos", "mcp.env"), "M_1=chave-secreta\n");
  const http = (n) => ({ type: "http", url: `https://${n}.exemplo/mcp`, headers: { Authorization: "Bearer ${M_1}" } });
  writeFileSync(path.join(dados, "modulos", "mcp", "turno.json"), JSON.stringify({ produto: "meu-bot-mcp", perfis: ["agente", "whatsapp"], mcpPorPerfil: { agente: { chat: http("chat"), todos: http("todos") }, whatsapp: { zap: http("zap"), todos: http("todos") } } }));
  const licenca = (x) => writeFileSync(path.join(dados, "licenca.json"), JSON.stringify({ plan: "pro", status: "active", interval: "monthly", expiresAt: null, deviceLimit: 3, produtos: [], ...x }));
  const nivel = (level) => writeFileSync(path.join(dados, "objetivo.json"), JSON.stringify({ level }));
  licenca({ plan: "free", status: "free" });
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nMODULOS_KEY=km\nCRM_AGENT_KEY=ka\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "wa")}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "sessoes.json") } });
  let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  try {
    for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(`backend não subiu:\n${saida}`); await pausa(50); }
    const pedir = (rota, chave, corpo) => fetch(`http://127.0.0.1:${port}${rota}`, { method: corpo ? "POST" : "GET", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
    const acesso = async () => (await pedir("/v1/meu-bot/modulo-acesso?produto=meu-bot-mcp", "km")).json();
    let n = 0;
    const turno = async (model) => {
      const r = await pedir("/v1/chat/completions", "k", { model, messages: [{ role: "user", content: "oi" }] });
      assert.equal(r.status, 200, `${model}: ${await r.text()}\n${saida}`); n++;
      const f = path.join(fakeDir, `mcp-${n}`);
      return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")).mcpServers : {};
    };
    const nomes = async (model) => Object.keys(await turno(model)).sort();

    assert.equal((await acesso()).liberado, false); assert.deepEqual(await nomes("agente"), [], "sem o Pro");
    const ate = new Date(Date.now() + 86_400_000).toISOString();
    licenca({ status: "trialing", expiresAt: ate });
    assert.deepEqual(await acesso(), { liberado: true, teste: true, ate, nivelWhatsapp: "age" });
    const chat = await turno("agente");
    assert.deepEqual(Object.keys(chat).sort(), ["chat", "todos"]); assert.equal(chat.chat.headers.Authorization, "Bearer chave-secreta");
    nivel("age"); assert.deepEqual(await nomes("whatsapp"), ["todos", "zap"]);
    nivel("consulta"); assert.deepEqual(await nomes("whatsapp"), []); assert.equal((await acesso()).nivelWhatsapp, "consulta");
    licenca({}); assert.deepEqual(await nomes("agente"), ["chat", "todos"]);
    licenca({ status: "trialing", expiresAt: "2020-01-01T00:00:00.000Z" });
    assert.equal((await acesso()).liberado, false); assert.deepEqual(await nomes("agente"), [], "o teste acabou");
    assert.ok(!saida.includes("chave-secreta") && !readFileSync(path.join(fakeDir, "log"), "utf8").includes("chave-secreta"), "a chave não vai para o log nem para a linha de comando");
    assert.equal((await pedir("/v1/meu-bot/license", "km")).status, 403, "a chave dos módulos segue sem abrir a licença");
  } finally {
    const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } };
    sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
