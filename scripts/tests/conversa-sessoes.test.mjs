// Excluir a conversa apaga todas as transcrições dela na máquina, mesmo as que o backend já esqueceu (o mapa dura horas), e o
// link antigo do Acesso pela web continua achando a conversa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import Module, { createRequire } from "node:module";
import { SESSOES_MAX, comSessaoNova, lerPendentes, sessoesGuardadas, todasAsSessoes } from "../../dist/main/conversa/sessoes-core.js";
import { resumoDaConversa } from "../../dist/main/controle-remoto/estado-core.js";
import { acharConversa } from "../../conta-api/public/remoto/remoto-core.js";
const S = ["aaaaaaaa-1", "bbbbbbbb-2", "cccccccc-3"], pausa = (ms) => new Promise((r) => setTimeout(r, ms));

test("a conversa lembra as sessões anteriores, sem repetir, sem id estranho e com teto", () => {
  assert.deepEqual(comSessaoNova(undefined, undefined, S[0]), []); assert.deepEqual(comSessaoNova(undefined, S[0], S[1]), [S[0]]); assert.deepEqual(comSessaoNova([S[0]], S[1], S[2]), [S[0], S[1]]);
  assert.deepEqual(comSessaoNova([S[0]], S[1], S[0]), [S[1]], "voltou para uma antiga");
  assert.deepEqual(sessoesGuardadas([S[0], S[0], "../../etc/passwd", 3, null, "a,b"]), [S[0]]); assert.deepEqual(sessoesGuardadas("x"), []); assert.equal(sessoesGuardadas(Array.from({ length: 300 }, (_, i) => `sessao-${i}`)).length, SESSOES_MAX);
  assert.deepEqual(todasAsSessoes({ claude: { sessionId: S[2] }, claudeAntigas: [S[0]] }), [S[0], S[2]]); assert.deepEqual(todasAsSessoes({}), []);
});
test("o link com o id antigo acha a conversa", () => {
  const c = resumoDaConversa({ id: "c1", host: "local", model: "claude", messages: [], updatedAt: "2026-12-29T10:00:00Z", archived: false, openAsTab: true, claude: { sessionId: S[1] }, claudeAntigas: [S[0]] }, false);
  assert.equal(c.sessao, S[1]); assert.equal(acharConversa([c], S[0]), c); assert.equal(acharConversa([c], S[2]), null);
});
test("máquina fora do ar: a exclusão fica anotada e sai quando ela volta; a de outra máquina espera a dela", async (t) => {
  const require = createRequire(import.meta.url), alvo = path.resolve("dist/main/conversa/excluir.js"), dir = mkdtempSync(path.join(tmpdir(), "meu-bot-excluir-")), arq = path.join(dir, "exclusoes-pendentes.json"), pedidos = [], fora = new Set(["m1", "m2"]), convs = new Map(["a", "b"].map((id) => [id, { id, claude: { sessionId: S[1] }, claudeAntigas: [S[0]] }]));
  const falsos = { electron: { app: { getPath: () => dir } }, "../google/comum": { gravar: (f, x) => writeFileSync(f, x) }, "../maquina/tunnel": { log() {} }, "../maquina/backend": { deleteBackendSession: async (h, id, ss) => { pedidos.push([h, id, ss]); return fora.has(h) ? null : 2; } }, "./conversation": { getConversation: (id) => convs.get(id), dropConversation: (id) => convs.delete(id) } }, carregar = Module._load;
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  t.after(() => { Module._load = carregar; delete require.cache[alvo]; rmSync(dir, { recursive: true, force: true }); }); delete require.cache[alvo];
  const { excluirConversa, retomarExclusoes } = require(alvo), faltam = () => JSON.parse(readFileSync(arq, "utf8")).map((x) => x.id);
  excluirConversa("m1", "a"); excluirConversa("m2", "b"); assert.equal(convs.size, 0); assert.deepEqual(faltam(), ["a", "b"], "anotada antes da resposta"); await pausa(20); assert.deepEqual(faltam(), ["a", "b"]);
  fora.delete("m1"); await retomarExclusoes("m1"); assert.deepEqual(pedidos.at(-1), ["m1", "a", [S[0], S[1]]]); assert.deepEqual(faltam(), ["b"]);
  assert.deepEqual(lerPendentes([{ host: "h", id: "x", sessoes: [], em: "2020-01-01T00:00:00Z" }, null, { id: 1 }]), []);
});
test("com o server.js de pé: apaga as sessões pedidas que o mapa já esqueceu, e só elas", { timeout: 60_000 }, async (t) => {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-sessoes-"))), root = path.join(home, "backend"), ws = path.join(home, "wa"), base = path.join(home, "projetos"), pasta = path.join(base, ws.replace(/[/.]/g, "-")), outra = path.join(base, "-outro-projeto");
  cpSync("backend-colima", root, { recursive: true }); for (const d of [ws, pasta, outra]) mkdirSync(d, { recursive: true });
  const arq = (d, id) => path.join(d, `${id}.jsonl`); for (const id of S) writeFileSync(arq(pasta, id), "{}\n"); writeFileSync(arq(outra, S[0]), "{}\n"); writeFileSync(arq(base, "fora-daqui"), "{}\n");
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nAGENT_KEY=ag\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=/usr/bin/false\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${ws}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, CLAUDE_PROJECTS_DIR: base, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "s.json") } }); let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  t.after(async () => { const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } }; sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100); sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
  for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(saida); await pausa(50); }
  const apagar = async (q, chave = "k") => { const r = await fetch(`http://127.0.0.1:${port}/v1/meu-bot/session?conv=c1${q}`, { method: "DELETE", headers: { Authorization: `Bearer ${chave}` } }); return { status: r.status, ...(await r.json()) }; };
  assert.equal((await apagar("")).removed, 0, "sem os ids, o mapa vazio não acha nada");
  assert.equal((await apagar(`&sessoes=${S[0]},${S[1]},..%2Ffora-daqui`)).removed, 2); assert.equal((await apagar(`&sessoes=${S[0]}`)).pedidas, 1, "o app sabe que este backend entende os ids");
  assert.deepEqual([S[0], S[1], S[2]].map((id) => existsSync(arq(pasta, id))), [false, false, true]); assert.ok(existsSync(arq(outra, S[0])), "outro projeto não é tocado"); assert.ok(existsSync(arq(base, "fora-daqui")));
});
