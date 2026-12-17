/**
 * Seletor de modelo do Claude de ponta a ponta: sobe o server.js num HOME descartável com um `claude` de mentira
 * (fixtures/claude-falso-modelo.sh) que diz qual modelo recebeu e bate o limite nas famílias de FAKE_DIR/limitados.
 * A conta fixa o Fable (settings.json): o pedido do app vira `--model`, o degrau da conta sai sem `--model`, e no
 * limite o mesmo turno desce a escada (Fable → Opus → Sonnet → Haiku) e fica no degrau de baixo.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

async function subir({ modeloDaConta = "claude-fable-5-2[1m]", env = "" } = {}) {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-modelo-")));
  const root = path.join(home, "backend"); cpSync(BACKEND, root, { recursive: true });
  const fake = path.join(AQUI, "fixtures", "claude-falso-modelo.sh"); chmodSync(fake, 0o755);
  const fakeDir = path.join(home, "fake"); mkdirSync(fakeDir);
  mkdirSync(path.join(home, ".claude", "projects"), { recursive: true });
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  if (modeloDaConta !== null) writeFileSync(path.join(home, ".claude", "settings.json"), JSON.stringify({ model: modeloDaConta }));
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${fake}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${path.join(home, "ws-agente")}\n${env}`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(root, "data", "sessions.json") }, stdio: ["ignore", "pipe", "pipe"] });
  let saida = "";
  child.stdout.on("data", (d) => { saida += d.toString(); }); child.stderr.on("data", (d) => { saida += d.toString(); });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`backend não subiu:\n${saida}`)), 15_000);
    const tick = () => { if (/ouvindo em/.test(saida)) { clearTimeout(t); resolve(); } else if (child.exitCode !== null) { clearTimeout(t); reject(new Error(`backend saiu:\n${saida}`)); } else setTimeout(tick, 50); };
    tick();
  });
  const base = `http://127.0.0.1:${port}`;
  const pedido = (modelo) => (modelo ? { "X-Meu-Bot-Claude-Model": modelo } : {});
  const status = async (modelo) => (await (await fetch(`${base}/v1/meu-bot/status`, { headers: { Authorization: "Bearer k", ...pedido(modelo) } })).json());
  let n = 0;
  /** Um turno numa conversa nova (sem --resume no caminho), com o modelo que o app pediria. */
  const turno = async (modelo) => {
    const r = await fetch(`${base}/v1/chat/completions`, { method: "POST", headers: { Authorization: "Bearer k", "Content-Type": "application/json", "X-Stream-Mode": "live", "X-Conversation-Id": `conv-${++n}`, "X-Conversation-Seen": "0", ...pedido(modelo) }, body: JSON.stringify({ model: "claudecode", stream: true, messages: [{ role: "user", content: "oi" }] }) });
    const corpo = await r.text();
    if (r.status !== 200) return { status: r.status, erro: JSON.parse(corpo).error, texto: "", avisos: [] };
    const linhas = corpo.split("\n").filter((l) => l.startsWith("data: ") && l !== "data: [DONE]").map((l) => JSON.parse(l.slice(6)));
    return { status: r.status, texto: linhas.map((c) => c.choices?.[0]?.delta?.content ?? "").join(""), avisos: linhas.filter((c) => c.x_meu_bot?.fallback).map((c) => [c.x_meu_bot.fallback.from, c.x_meu_bot.fallback.to]) };
  };
  const limitar = (familias) => writeFileSync(path.join(fakeDir, "limitados"), familias);
  /** As chamadas à CLI desde a última leitura: a família que respondeu e o `--model` que recebeu ("" = nenhum). */
  let lidas = 0;
  const chamadas = () => {
    const todas = readFileSync(path.join(fakeDir, "log"), "utf8").trim().split("\n");
    const novas = todas.slice(lidas); lidas = todas.length;
    return novas.map((l) => l.split("|"));
  };
  const parar = async () => {
    const saiu = new Promise((resolve) => { child.once("exit", resolve); setTimeout(resolve, 6000).unref(); });
    child.kill("SIGTERM"); await saiu;
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  return { status, turno, limitar, chamadas, parar, saida: () => saida };
}
const comSaida = async (s, f) => { try { await f(); } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; throw e; } finally { await s.parar(); } };

test("escolha do app: o degrau da conta sai sem --model, os outros com o nome do modelo, e o /status acompanha", { timeout: 60_000 }, async () => {
  const s = await subir();
  await comSaida(s, async () => {
    const st = await s.status();
    assert.equal(st.model, "Fable 5.2", "o nome sai do settings.json da conta, sem o sufixo [1m]");
    assert.deepEqual(st.modelos, { lista: [{ chave: "fable", rotulo: "Fable 5.2" }, { chave: "opus", rotulo: "Opus 5.5" }, { chave: "sonnet", rotulo: "Sonnet 5.5" }, { chave: "haiku", rotulo: "Haiku 5.5" }], padrao: "fable", emUso: "fable", limitados: [] });

    const semEscolha = await s.turno();
    assert.equal(semEscolha.texto, "resposta do conta"); assert.deepEqual(semEscolha.avisos, []);
    assert.deepEqual(s.chamadas(), [["conta", ""]]);

    // Escolher o degrau da própria conta é o mesmo que não escolher: vale o settings.json, com o [1m] dele.
    assert.equal((await s.turno("fable")).texto, "resposta do conta");
    assert.deepEqual(s.chamadas(), [["conta", ""]]);

    const sonnet = await s.turno("sonnet");
    assert.equal(sonnet.texto, "resposta do sonnet"); assert.deepEqual(sonnet.avisos, []);
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-5"]]);
    const stSonnet = await s.status("sonnet");
    assert.equal(stSonnet.model, "Sonnet 5.5"); assert.equal(stSonnet.modelos.emUso, "sonnet"); assert.equal(stSonnet.modelos.padrao, "fable");

    // Pedido que não é da escada (lixo, ou um app de outra versão) vale como "sem pedido".
    assert.equal((await s.turno("gpt-9; rm -rf")).texto, "resposta do conta");
    assert.deepEqual(s.chamadas(), [["conta", ""]]);
  });
});

test("limite: o mesmo turno desce Fable → Opus → Sonnet, avisa cada troca e fica no degrau de baixo", { timeout: 60_000 }, async () => {
  const s = await subir();
  await comSaida(s, async () => {
    s.limitar("conta opus");
    const t = await s.turno();
    assert.equal(t.status, 200); assert.equal(t.texto, "resposta do sonnet");
    assert.deepEqual(t.avisos, [["Fable 5.2", "Opus 5.5"], ["Opus 5.5", "Sonnet 5.5"]]);
    assert.deepEqual(s.chamadas(), [["conta", ""], ["opus", "claude-opus-5-5"], ["sonnet", "claude-sonnet-5-5"]]);

    // O turno seguinte não bate de novo nos dois limites: vai direto ao Sonnet, sem aviso.
    const t2 = await s.turno();
    assert.equal(t2.texto, "resposta do sonnet"); assert.deepEqual(t2.avisos, []);
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-5"]]);
    const st = await s.status();
    assert.equal(st.model, "Sonnet 5.5");
    assert.equal(st.modelos.emUso, "sonnet"); assert.deepEqual(st.modelos.limitados, ["fable", "opus"]); assert.equal(st.modelos.padrao, "fable");

    // Quem pede o Opus (no limite) também cai no Sonnet; quem pede o Haiku fica no Haiku, que é mais baixo.
    assert.equal((await s.turno("opus")).texto, "resposta do sonnet");
    assert.equal((await s.turno("haiku")).texto, "resposta do haiku");
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-5"], ["haiku", "claude-haiku-5-5"]]);
    assert.equal((await s.status("haiku")).modelos.emUso, "haiku");
  });
});

test("limite no modelo escolhido: desce a partir dele, e com a escada inteira no limite o erro é do limite", { timeout: 60_000 }, async () => {
  const s = await subir();
  await comSaida(s, async () => {
    s.limitar("sonnet");
    const t = await s.turno("sonnet");
    assert.equal(t.texto, "resposta do haiku"); assert.deepEqual(t.avisos, [["Sonnet 5.5", "Haiku 5.5"]]);
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-5"], ["haiku", "claude-haiku-5-5"]]);
    // O limite do Sonnet não mexe em quem está acima dele: sem escolha, o Fable da conta responde.
    assert.equal((await s.turno()).texto, "resposta do conta");
    assert.deepEqual(s.chamadas(), [["conta", ""]]);

    s.limitar("conta opus sonnet haiku");
    const fim = await s.turno();
    assert.equal(fim.status, 503); assert.equal(fim.erro.code, "model_limit");
    // Fable e Opus batem agora; o Sonnet já estava marcado e é pulado; o Haiku bate e não há mais para onde descer.
    assert.deepEqual(s.chamadas(), [["conta", ""], ["opus", "claude-opus-5-5"], ["haiku", "claude-haiku-5-5"]]);
  });
});

test("conta sem modelo fixo e MODEL_FALLBACK do .env: o padrão desce para o Opus com o nome que o .env fixou", { timeout: 60_000 }, async () => {
  const s = await subir({ modeloDaConta: null, env: "MODEL_FALLBACK=claude-opus-4-8\n" });
  await comSaida(s, async () => {
    const st = await s.status();
    assert.equal(st.model, null); assert.equal(st.modelos.padrao, null); assert.equal(st.modelos.emUso, "padrao");
    assert.deepEqual(st.modelos.lista.map((d) => d.rotulo), ["Fable 5.2", "Opus 4.8", "Sonnet 5.5", "Haiku 5.5"]);
    s.limitar("conta");
    const t = await s.turno();
    assert.equal(t.texto, "resposta do opus"); assert.deepEqual(t.avisos, [["conta", "Opus 4.8"]]);
    assert.deepEqual(s.chamadas(), [["conta", ""], ["opus", "claude-opus-4-8"]]);
    assert.equal((await s.status()).modelos.emUso, "opus");
  });
});
