/**
 * Freio de conversas de ponta a ponta: sobe o server.js num HOME descartável com um `claude` de mentira e uma box de
 * mentira (MEU_BOT_BOX_DIR: os arquivos do cgroup numa pasta do teste). Com folga o turno responde na hora; sem folga
 * e com outra conversa em andamento ele espera na fila com o aviso `tipo: espera`, e começa quando a memória volta ou a
 * outra termina. Quem fecha a conversa sai da fila. Com nenhuma em andamento, ninguém espera.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const MB = 1048576;
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function subir() {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-freio-")));
  const root = path.join(home, "backend"); cpSync(BACKEND, root, { recursive: true });
  const fake = path.join(AQUI, "fixtures", "claude-falso.sh"); chmodSync(fake, 0o755);
  const fakeDir = path.join(home, "fake"); mkdirSync(fakeDir);
  writeFileSync(path.join(fakeDir, "roteiro"), ""); // toda chamada responde normal (sem o limite de uso do roteiro padrão)
  mkdirSync(path.join(home, ".claude", "projects"), { recursive: true });
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  const boxDir = path.join(home, "box"); mkdirSync(boxDir);
  /** A box de mentira: memória própria (MB) contra um aperto de 10000 MB (grande, para as largadas recentes, 350 MB cada, não segurarem os turnos do teste). */
  const box = (propria) => {
    writeFileSync(path.join(boxDir, "memory.current"), `${(propria + 50) * MB}\n`); writeFileSync(path.join(boxDir, "memory.stat"), `anon ${propria * MB}\nfile ${50 * MB}\n`);
    writeFileSync(path.join(boxDir, "memory.high"), `${10000 * MB}\n`); writeFileSync(path.join(boxDir, "memory.max"), `${11000 * MB}\n`);
    writeFileSync(path.join(boxDir, "memory.pressure"), "some avg10=0.00 avg60=0.00 avg300=0.00 total=0\n");
  };
  box(100);
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${fake}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "ws-agente")}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, env: { ...process.env, HOME: home, PYTHONDONTWRITEBYTECODE: "1", FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(root, "data", "sessions.json"), MEU_BOT_BOX_DIR: boxDir, MEU_BOT_FREIO_CONFERIR_MS: "100" }, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let saida = "";
  child.stdout.on("data", (d) => { saida += d.toString(); }); child.stderr.on("data", (d) => { saida += d.toString(); });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`backend não subiu:\n${saida}`)), 15_000);
    const tick = () => { if (/ouvindo em/.test(saida)) { clearTimeout(t); resolve(); } else if (child.exitCode !== null) { clearTimeout(t); reject(new Error(`backend saiu:\n${saida}`)); } else setTimeout(tick, 50); };
    tick();
  });
  const base = `http://127.0.0.1:${port}`;
  const esperando = async () => (await (await fetch(`${base}/health`, { headers: { Authorization: "Bearer k" } })).json()).esperando;
  const ate = async (n, ms = 5000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if ((await esperando()) === n) return true; await pausa(50); } return false; };
  const turno = async (conv, { signal, modelo = "claudecode" } = {}) => {
    const r = await fetch(`${base}/v1/chat/completions`, { method: "POST", signal, headers: { Authorization: "Bearer k", "Content-Type": "application/json", "X-Stream-Mode": "live", "X-Conversation-Id": conv, "X-Conversation-Seen": "0" }, body: JSON.stringify({ model: modelo, stream: true, messages: [{ role: "user", content: "oi" }] }) });
    const linhas = (await r.text()).split("\n").filter((l) => l.startsWith("data: ") && l !== "data: [DONE]").map((l) => JSON.parse(l.slice(6)));
    return { status: r.status, texto: linhas.map((c) => c.choices?.[0]?.delta?.content ?? "").join(""), avisos: linhas.filter((c) => c.x_meu_bot?.fallback).map((c) => c.x_meu_bot.fallback) };
  };
  const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* o grupo já saiu */ } };
  const saiu = (ms) => new Promise((resolve) => { if (child.exitCode !== null || child.signalCode !== null) return resolve(true); child.once("exit", () => resolve(true)); setTimeout(() => resolve(false), ms).unref(); });
  const parar = async () => {
    sinal("SIGTERM");
    if (!(await saiu(6000))) { sinal("SIGKILL"); await saiu(3000); }
    sinal("SIGKILL");
    for (let i = 0; i < 60; i++) { try { process.kill(-child.pid, 0); } catch { break; } await pausa(50); }
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  /** Segura a chamada N do agente de mentira (um turno em andamento) até `soltar(N)`; `chamadas()` = quantas o agente já recebeu. */
  const segurar = (n) => writeFileSync(path.join(fakeDir, `segura-${n}`), "");
  const soltar = (n) => rmSync(path.join(fakeDir, `segura-${n}`), { force: true });
  const chamadas = () => (existsSync(path.join(fakeDir, "log")) ? readFileSync(path.join(fakeDir, "log"), "utf8").split("\n").filter(Boolean).length : 0);
  const ateChamadas = async (n, ms = 5000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (chamadas() >= n) return true; await pausa(50); } return false; };
  return { box, turno, esperando, ate, segurar, soltar, chamadas, ateChamadas, parar, saida: () => saida };
}

const ESPERA = [{ from: "Sua box", to: "a fila de espera", reason: "limite de memória: esta conversa começa quando outra terminar", tipo: "espera" }];

test("freio: com folga responde na hora; sem folga e com outra em andamento espera com aviso; começa quando a memória volta ou a outra termina", { timeout: 60_000 }, async () => {
  const s = await subir();
  try {
    // Com folga (100 de 10000 MB): responde direto, sem aviso de espera, e ninguém na fila.
    const t1 = await s.turno("conv1");
    assert.equal(t1.status, 200); assert.match(t1.texto, /olá da chamada 1/); assert.deepEqual(t1.avisos, []);
    assert.equal(await s.esperando(), 0);

    // Uma conversa em andamento (a chamada 2 do agente fica presa) e a box sem folga (9000 de 10000 MB):
    // o turno seguinte fica na fila, com o SSE aberto e o aviso na conversa, e o agente não é chamado.
    s.segurar(2);
    const pA = s.turno("convA");
    assert.equal(await s.ateChamadas(2), true, `a conversa A devia estar em andamento:\n${s.saida()}`);
    s.box(9000);
    const p2 = s.turno("conv2");
    assert.equal(await s.ate(1), true, `o turno devia estar esperando:\n${s.saida()}`);
    await pausa(400); assert.equal(await s.esperando(), 1, "sem folga, continua na fila"); assert.equal(s.chamadas(), 2);
    // A memória volta: ele começa e responde, e a resposta traz o aviso que foi mostrado na espera.
    s.box(100);
    const t2 = await p2;
    assert.equal(t2.status, 200); assert.match(t2.texto, /olá da chamada 3/); assert.deepEqual(t2.avisos, ESPERA);
    assert.equal(await s.esperando(), 0);
    assert.match(s.saida(), /freio: conversa na fila \(1 esperando memória na box\)/); assert.match(s.saida(), /freio: conversa liberada depois de \d+ s na fila/);

    // Quem fecha a conversa enquanto espera sai da fila, e o agente nem chega a ser chamado.
    s.box(9000);
    const ctl = new AbortController();
    const p3 = s.turno("conv3", { signal: ctl.signal }).catch((e) => e);
    assert.equal(await s.ate(1), true);
    ctl.abort(); await p3;
    assert.equal(await s.ate(0), true, "a conversa fechada devia ter saído da fila");

    // A box continua cheia: a seguinte espera até a que estava em andamento terminar.
    const p4 = s.turno("conv4");
    assert.equal(await s.ate(1), true);
    s.soltar(2);
    const tA = await pA; assert.match(tA.texto, /olá da chamada 2/); assert.deepEqual(tA.avisos, []);
    const t4 = await p4;
    assert.match(t4.texto, /olá da chamada 4/, "a conversa fechada na fila não chamou o agente"); assert.deepEqual(t4.avisos, ESPERA);

    // Box cheia e nenhuma conversa em andamento: a única não espera (não haveria outra para terminar).
    assert.equal(await s.esperando(), 0);
    const t5 = await s.turno("conv5");
    assert.match(t5.texto, /olá da chamada 5/); assert.deepEqual(t5.avisos, []);
  } finally { await s.parar(); }
});
