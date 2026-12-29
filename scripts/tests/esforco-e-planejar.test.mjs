/**
 * Esforço do Claude e modo Planejar: a parte pura do app e, com o server.js de pé e um `claude` de mentira, o que vai na
 * linha de comando. O que não pode acontecer: o Planejar sair com a permissão total do agente, ou cair num modo que executa.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { botaoDoEsforco, ehEsforcoClaude, lerEsforcos, menuDeEsforco } from "../../dist/shared/esforco-claude.js";
import { modeloDeRecuo, perfilNoMenu, recuoDoTurno, trocaPendente } from "../../dist/shared/modelos.js";
import { planoPronto } from "../../dist/renderer/lib/planejar-core.js";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const b = createRequire(import.meta.url)(path.join(BACKEND, "esforco-claude.js"));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

test("esforço: níveis, menu e barrinhas; o app e o backend têm a mesma lista", () => {
  assert.deepEqual(lerEsforcos(b.NIVEIS), b.NIVEIS); assert.deepEqual(lerEsforcos(["max", "turbo", 3, "low"]), ["low", "max"]); assert.deepEqual(lerEsforcos(undefined), []);
  assert.equal(b.lerPedido("xhigh"), "xhigh"); for (const v of ["turbo", "", undefined, ["low"], "--resume"]) { assert.equal(b.lerPedido(v), null); assert.equal(ehEsforcoClaude(v), false); }
  assert.deepEqual(menuDeEsforco(["low", "high"], "high").map((i) => [i.rotulo, i.atual]), [["Padrão", false], ["Baixo", false], ["Alto", true]]);
  assert.equal(menuDeEsforco(["low"], "max")[0].atual, true, "nível que a máquina não aceita conta como Padrão");
  assert.deepEqual([botaoDoEsforco(b.NIVEIS, null).barras, botaoDoEsforco(b.NIVEIS, "high").barras, botaoDoEsforco(["low"], "max").barras], [0, 3, 0]);
  const provs = createRequire(import.meta.url)(path.join(BACKEND, "providers.js"));
  assert.deepEqual(provs.chain([{ name: "agente", type: "claude", available: true }, { name: "motor-x", type: "openai", available: true }], "planejar"), [], "fora da corrente, roda sozinho: o Planejar não cai na reserva, que poderia agir");
  assert.deepEqual(["2.1.110", "2.1.111 (Claude Code)", "2.2.0", "3.0.0", "", null].map(b.cliTemEsforco), [false, true, true, true, false, false]);
});
test("Planejar: só onde a máquina anuncia, nunca recua para quem executa, e não conta como troca de quem responde", () => {
  assert.deepEqual(perfilNoMenu("planejar", ["claudecode", "agente"]), { mostrar: false, disponivel: false });
  assert.deepEqual(perfilNoMenu("planejar", []), { mostrar: false, disponivel: false });
  assert.deepEqual(perfilNoMenu("planejar", ["agente", "planejar"]), { mostrar: true, disponivel: true });
  assert.equal(modeloDeRecuo("planejar", "agente"), "agente");
  assert.equal(recuoDoTurno({ codigo: "model_not_found", modelo: "planejar", padraoDaMaquina: "agente", parcial: "", cancelado: false, jaRecuou: false }), null);
  assert.equal(trocaPendente("agente", "planejar", undefined, true), undefined); assert.equal(trocaPendente("planejar", "agente", undefined, true), undefined);
  assert.deepEqual(trocaPendente("claudecode", "planejar", undefined, true), { from: "claudecode", to: "planejar" });
});
test("a faixa do plano só aparece com a resposta do Planejar pronta", () => {
  const plano = { role: "assistant", provider: "planejar", content: "1. Faço isto" }, c = { modelo: "planejar", ocupada: false, mensagens: [{ role: "user", content: "x" }, plano] };
  assert.equal(planoPronto(c), true);
  assert.equal(planoPronto({ ...c, ocupada: true }), false); assert.equal(planoPronto({ ...c, modelo: "agente" }), false); assert.equal(planoPronto({ ...c, mensagens: [] }), false);
  assert.equal(planoPronto({ ...c, mensagens: [plano, { role: "user", content: "e isto?" }] }), false);
  assert.equal(planoPronto({ ...c, mensagens: [{ ...plano, provider: "agente" }] }), false, "resposta de antes, do agente");
  assert.equal(planoPronto({ ...c, mensagens: [{ ...plano, content: "1. Fa\n\n[interrompido]" }] }), false);
});
test("na linha de comando: Planejar só lê, o Agente continua a mesma sessão, o esforço não chega ao WhatsApp", { timeout: 60_000 }, async () => {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-planejar-"))), root = path.join(home, "backend"), fakeDir = path.join(home, "fake"), falso = path.join(AQUI, "fixtures", "claude-falso.sh");
  cpSync(BACKEND, root, { recursive: true }); chmodSync(falso, 0o755);
  for (const d of [fakeDir, path.join(home, ".claude", "projects")]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(fakeDir, "roteiro"), ""); writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "wa")}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "sessoes.json") } });
  let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  try {
    for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(`backend não subiu:\n${saida}`); await pausa(50); }
    const pedir = (rota, corpo, h = {}) => fetch(`http://127.0.0.1:${port}${rota}`, { method: corpo ? "POST" : "GET", headers: { Authorization: "Bearer k", "Content-Type": "application/json", ...h }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
    const args = async (model, messages, h) => { const r = await pedir("/v1/chat/completions", { model, messages }, h); assert.equal(r.status, 200, `${await r.text()}\n${saida}`); return readFileSync(path.join(fakeDir, "log"), "utf8").split(/^(?=\d+\|)/m).at(-1); };
    const u = (content) => ({ role: "user", content }), conv = { "X-Conversation-Id": "c1", "X-Conversation-Seen": "0" };
    assert.ok((await (await pedir("/v1/models")).json()).data.some((m) => m.id === "planejar"), "a máquina anuncia o modo");
    let esforcos = []; for (let i = 0; i < 100 && esforcos.length === 0; i++) { esforcos = (await (await pedir("/v1/meu-bot/status")).json()).esforcos; if (esforcos.length === 0) await pausa(50); } // a versão da CLI chega logo depois de subir
    assert.deepEqual(esforcos, b.NIVEIS);
    // As pontes do app vão pedidas de propósito: nada que aja entra no turno.
    const plano = await args("planejar", [u("faça x")], { ...conv, "X-Meu-Bot-Browser-Port": "9999", "X-Meu-Bot-Claude-Effort": "high" });
    assert.ok(!plano.includes("--dangerously-skip-permissions"), plano); assert.ok(plano.includes(`--tools ${b.SO_LEITURA} `) && plano.includes("--strict-mcp-config") && plano.includes("--permission-mode default"), plano);
    assert.ok(plano.includes("--effort high") && !plano.includes("--mcp-config ") && !plano.includes("--resume"), plano);
    const executar = await args("agente", [u("faça x"), { role: "assistant", content: "plano" }, u("Pode executar o plano.")], { ...conv, "X-Conversation-Seen": "2" });
    assert.ok(executar.includes("--dangerously-skip-permissions") && executar.includes("--resume sess-0001-aaaa"), executar); assert.ok(!executar.includes("--tools") && !executar.includes("--effort"), executar);
    assert.ok(!(await args("whatsapp", [u("oi")], { "X-Meu-Bot-Claude-Effort": "max" })).includes("--effort"), "o WhatsApp segue o padrão da conta");
    assert.ok(!(await args("agente", [u("oi")], { "X-Meu-Bot-Claude-Effort": "--resume" })).includes("--effort"), "valor desconhecido não vai");
  } finally {
    const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } };
    sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
