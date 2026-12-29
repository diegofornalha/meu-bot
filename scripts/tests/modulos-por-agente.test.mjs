/** Um módulo por agente: a chave de API da pessoa no Claude, e o motor (Codex, Muse) que um módulo livre traz, com o server.js de pé. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const AQUI = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const lic = require("../../backend-colima/licenca.js"), contasClaude = require("../../backend-colima/contas-claude.js"), { ADDONS } = require("../../dist/main/app/variant-core.js");
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const HELPER = "sh '/casa/.local/share/meu-bot/modulos/claude/app/chave.sh' '/casa/x.env'";
const por = (f, o) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, typeof o === "string" ? o : JSON.stringify(o)); };

test("os módulos de agente valem na conta grátis e não estão à venda", () => {
  assert.deepEqual(lic.MODULOS_LIVRES, ["meu-bot-claude", "meu-bot-codex", "meu-bot-muse"]);
  for (const l of [{ plan: "free", status: "free", produtos: [] }, { plan: "pro", status: "expired", produtos: [] }]) for (const m of lic.MODULOS_LIVRES) assert.equal(lic.moduloOk(l, m), true, m);
  assert.equal(lic.moduloOk({ plan: "free", status: "free", produtos: [] }, "meu-bot-outro"), false);
  assert.ok(!ADDONS.some((a) => lic.MODULOS_LIVRES.includes(a.nome)));
});

test("a chave de API: só a do módulo, sempre na conta padrão, sem o limite da assinatura e nunca no Global", (t) => {
  const h = mkdtempSync(path.join(tmpdir(), "meu-bot-chave-")); t.after(() => rmSync(h, { recursive: true, force: true }));
  const S = path.join(h, ".claude", "settings.json"), base = path.join(h, "base"), abrir = () => contasClaude.abrir({ base, claudeHome: path.join(h, ".claude"), claudeJson: path.join(h, ".claude.json"), temCredencial: () => false });
  const c = abrir(), pega = (o = {}) => c.escolher({ permitirAviso: true, ...o })?.id ?? null;
  por(S, { model: "opus" }); assert.deepEqual([c.porChave(), pega()], [false, null]);
  por(S, { apiKeyHelper: "/da/pessoa.sh" }); assert.deepEqual([c.porChave(), pega(), c.ambiente(c.conta("padrao"))], [false, null, {}], "a de outra origem segue como sempre");
  por(S, { apiKeyHelper: HELPER }); assert.deepEqual([c.porChave(), pega()], [true, "padrao"]);
  assert.deepEqual(c.ambiente(c.conta("padrao")), { ANTHROPIC_API_KEY: "", ANTHROPIC_AUTH_TOKEN: "" });
  assert.equal(pega({ excluir: ["padrao"] }), null, "a chave falhou: nenhuma outra conta assume");
  // Uma conta extra com folga não entra no lugar da chave, e o limite da assinatura não para a chave.
  por(S, {}); por(path.join(h, ".claude.json"), { oauthAccount: { emailAddress: "a@b.c" } });
  const extra = c.criar("Outra"); por(path.join(extra.home, ".claude.json"), { oauthAccount: { emailAddress: "d@e.f" } });
  c.marcar("padrao", "esgotada", "limite"); assert.equal(pega(), extra.id);
  por(S, { apiKeyHelper: HELPER }); assert.deepEqual([pega(), pega({ preferir: extra.id }), c.proximaDisponivelEm()], ["padrao", "padrao", null]);
  c.marcar("padrao", "bloqueada", "chave recusada"); c.registrarUso("padrao", { sessao: { pct: 1, resets: null } });
  por(S, {}); assert.equal(c.usoEfetivo("padrao").estado, "esgotada", "o que acontece com a chave não mexe na conta"); assert.equal(pega(), extra.id);
  por(S, { apiKeyHelper: HELPER }); por(path.join(base, "claude-global.json"), { url: "http://127.0.0.1:9999", chave: "a".repeat(40) });
  assert.deepEqual([c.porChave(), pega()], [false, "global"]);
});

test("com o backend de pé: só a chave conversa, e o motor de um módulo entra e sai sem reiniciar nem cortar resposta", { timeout: 90_000 }, async () => {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-agentes-"))), root = path.join(home, "backend"), fakeDir = path.join(home, "fake"), dados = path.join(home, ".local", "share", "meu-bot"), mod = path.join(dados, "modulos", "codex");
  cpSync(BACKEND, root, { recursive: true }); const falso = path.join(AQUI, "fixtures", "claude-falso.sh"); chmodSync(falso, 0o755);
  mkdirSync(fakeDir, { recursive: true }); por(path.join(fakeDir, "roteiro"), ""); por(path.join(home, ".claude", "settings.json"), { apiKeyHelper: HELPER });
  por(path.join(dados, "licenca.json"), { plan: "free", status: "free", interval: "monthly", expiresAt: null, deviceLimit: 1, produtos: [] });
  // O motor do módulo: a resposta fica aberta até `soltar`.
  const pedidos = []; let soltar = () => {};
  const motor = http.createServer(async (q, r) => { let b = ""; for await (const c of q) b += c; pedidos.push({ conversa: q.headers["x-meu-bot-conversa"], auth: q.headers.authorization, ...JSON.parse(b) }); r.writeHead(200, { "content-type": "text/event-stream" }); const d = (x) => r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: x } }] })}\n\n`); d("come"); await new Promise((ok) => { soltar = ok; }); d("çou"); r.end("data: [DONE]\n\n"); }).listen(0, "127.0.0.1");
  await new Promise((ok) => motor.once("listening", ok));
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nMODULOS_KEY=km\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "wa")}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "sessoes.json") } });
  let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  const espera = async (f, m) => { for (let i = 0; !(await f()); i++) { if (i > 300 || child.exitCode !== null) throw new Error(`${m}\n${saida}`); await pausa(50); } };
  try {
    await espera(() => /ouvindo em/.test(saida), "backend não subiu");
    const pedir = (rota, corpo) => fetch(`http://127.0.0.1:${port}${rota}`, { method: corpo ? "POST" : "GET", headers: { Authorization: "Bearer k", "Content-Type": "application/json", "X-Conversation-Id": "conv-1" }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
    const status = async () => (await pedir("/v1/meu-bot/status")).json(), chat = (model) => pedir("/v1/chat/completions", { model, messages: [{ role: "user", content: "oi" }] });
    const r = await chat("agente"); assert.equal(r.status, 200, await r.text());
    const st = await status(); assert.deepEqual([st.claude.assento, st.claude.email, st.claude.sessionPct], ["chave", null, null]);
    assert.equal((await chat("codex-a")).status, 404);

    por(path.join(home, ".config", "meu-bot", "modulos", "codex.env"), "PONTE=segredo-da-ponte\n"); por(path.join(mod, "turno.json"), { produto: "meu-bot-codex", perfis: [] });
    por(path.join(mod, "provedores.json"), [{ name: "codex-a", type: "openai", base_url: `http://127.0.0.1:${motor.address().port}/v1`, model: "gpt-a", rotulo: "GPT A", key_env: "PONTE" }]); por(path.join(mod, "ligado"), "");
    assert.deepEqual((await status()).providers.find((p) => p.name === "codex-a"), { name: "codex-a", type: "openai", available: true, reserva: false, rotulo: "GPT A", modulo: "codex" }, "ligou sem reiniciar");
    const indo = chat("codex-a"); await espera(() => pedidos.length === 1, "o motor não foi chamado");
    assert.deepEqual([pedidos[0].conversa, pedidos[0].auth, pedidos[0].model], ["conv-1", "Bearer segredo-da-ponte", "gpt-a"]);
    rmSync(path.join(mod, "ligado")); assert.ok(!(await status()).providers.some((p) => p.name === "codex-a"), "desligou sem reiniciar");
    soltar(); assert.equal((await (await indo).json()).choices[0].message.content, "começou", "a resposta em andamento termina");
    assert.equal(existsSync(path.join(root, "backend.log")) && readFileSync(path.join(root, "backend.log"), "utf8").includes("segredo-da-ponte"), false); assert.ok(!saida.includes("segredo-da-ponte"));
  } finally {
    motor.closeAllConnections(); motor.close();
    const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } };
    sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
