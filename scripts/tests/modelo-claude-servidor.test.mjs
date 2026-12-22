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
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });

/** `casa`: o HOME de um backend que já rodou (parado com `parar(true)`), para ver o que fica de uma subida para outra. */
async function subir({ modeloDaConta = "claude-fable-5-2[1m]", env = "", global = null, loginProprio = global === null, casa = null } = {}) {
  const home = casa ?? realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-modelo-")));
  const root = path.join(home, "backend"); cpSync(BACKEND, root, { recursive: true });
  const fake = path.join(AQUI, "fixtures", "claude-falso-modelo.sh"); chmodSync(fake, 0o755);
  const fakeDir = path.join(home, "fake"); mkdirSync(fakeDir, { recursive: true });
  mkdirSync(path.join(home, ".claude", "projects"), { recursive: true });
  // No Compartilhado a pessoa não tem login próprio na box (`loginProprio: false`): só a conta global responde.
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ ...(loginProprio ? { oauthAccount: { emailAddress: "padrao@x.y" } } : {}), hasCompletedOnboarding: true }));
  if (modeloDaConta !== null) writeFileSync(path.join(home, ".claude", "settings.json"), JSON.stringify({ model: modeloDaConta }));
  // Com o Claude Code Global ligado para este usuário (o Compartilhado), a conta que responde é a do rodízio do root.
  if (global !== null) { mkdirSync(path.join(home, ".local", "share", "meu-bot"), { recursive: true }); writeFileSync(path.join(home, ".local", "share", "meu-bot", "claude-global.json"), JSON.stringify(global)); }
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
    return { status: r.status, texto: linhas.map((c) => c.choices?.[0]?.delta?.content ?? "").join(""), avisos: linhas.filter((c) => c.x_meu_bot?.fallback).map((c) => [c.x_meu_bot.fallback.from, c.x_meu_bot.fallback.to]), motivos: linhas.filter((c) => c.x_meu_bot?.fallback).map((c) => c.x_meu_bot.fallback.reason) };
  };
  const limitar = (familias) => writeFileSync(path.join(fakeDir, "limitados"), familias);
  /** As famílias que o Claude Code Global recusa (o modelo mais avançado, a quem não tem o adicional). */
  const recusar = (familias) => writeFileSync(path.join(fakeDir, "recusados"), familias);
  /** As chamadas à CLI desde a última leitura: a família que respondeu e o `--model` que recebeu ("" = nenhum). */
  let lidas = 0;
  const chamadas = () => {
    const todas = readFileSync(path.join(fakeDir, "log"), "utf8").trim().split("\n");
    const novas = todas.slice(lidas); lidas = todas.length;
    return novas.map((l) => l.split("|"));
  };
  /** O nome de modelo que a "Anthropic" devolve nas respostas daqui em diante ("" = o próprio --model recebido). */
  const responder = (nome) => writeFileSync(path.join(fakeDir, "real"), nome);
  const parar = async (manter = false) => {
    const saiu = new Promise((resolve) => { child.once("exit", resolve); setTimeout(resolve, 6000).unref(); });
    child.kill("SIGTERM"); await saiu;
    if (!manter) rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  return { status, turno, limitar, recusar, responder, chamadas, parar, home, saida: () => saida };
}
const comSaida = async (s, f, depois = () => {}) => { try { await f(); } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; throw e; } finally { await s.parar(); depois(); } };

test("escolha do app: o degrau da conta sai sem --model, os outros com o nome do modelo, e o /status acompanha", { timeout: 60_000 }, async () => {
  const s = await subir();
  await comSaida(s, async () => {
    const st = await s.status();
    assert.equal(st.model, "Fable 5.2", "o nome sai do settings.json da conta, sem o sufixo [1m]");
    assert.deepEqual(st.modelos, { lista: [{ chave: "fable", rotulo: "Fable 5.2" }, { chave: "opus", rotulo: "Opus 5.6" }, { chave: "sonnet", rotulo: "Sonnet 5.6" }, { chave: "haiku", rotulo: "Haiku 5.5" }], padrao: "fable", emUso: "fable", limitados: [], bloqueados: [] });

    const semEscolha = await s.turno();
    assert.equal(semEscolha.texto, "resposta do conta"); assert.deepEqual(semEscolha.avisos, []);
    assert.deepEqual(s.chamadas(), [["conta", ""]]);

    // Escolher o degrau da própria conta é o mesmo que não escolher: vale o settings.json, com o [1m] dele.
    assert.equal((await s.turno("fable")).texto, "resposta do conta");
    assert.deepEqual(s.chamadas(), [["conta", ""]]);

    const sonnet = await s.turno("sonnet");
    assert.equal(sonnet.texto, "resposta do sonnet"); assert.deepEqual(sonnet.avisos, []);
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-6"]]);
    const stSonnet = await s.status("sonnet");
    assert.equal(stSonnet.model, "Sonnet 5.6"); assert.equal(stSonnet.modelos.emUso, "sonnet"); assert.equal(stSonnet.modelos.padrao, "fable");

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
    assert.deepEqual(t.avisos, [["Fable 5.2", "Opus 5.6"], ["Opus 5.6", "Sonnet 5.6"]]);
    assert.deepEqual(s.chamadas(), [["conta", ""], ["opus", "claude-opus-5-6"], ["sonnet", "claude-sonnet-5-6"]]);

    // O turno seguinte não bate de novo nos dois limites: vai direto ao Sonnet, sem aviso.
    const t2 = await s.turno();
    assert.equal(t2.texto, "resposta do sonnet"); assert.deepEqual(t2.avisos, []);
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-6"]]);
    const st = await s.status();
    assert.equal(st.model, "Sonnet 5.6");
    assert.equal(st.modelos.emUso, "sonnet"); assert.deepEqual(st.modelos.limitados, ["fable", "opus"]); assert.equal(st.modelos.padrao, "fable");

    // Quem pede o Opus (no limite) também cai no Sonnet; quem pede o Haiku fica no Haiku, que é mais baixo.
    assert.equal((await s.turno("opus")).texto, "resposta do sonnet");
    assert.equal((await s.turno("haiku")).texto, "resposta do haiku");
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-6"], ["haiku", "claude-haiku-5-5"]]);
    assert.equal((await s.status("haiku")).modelos.emUso, "haiku");
  });
});

test("limite no modelo escolhido: desce a partir dele, e com a escada inteira no limite o erro é do limite", { timeout: 60_000 }, async () => {
  const s = await subir();
  await comSaida(s, async () => {
    s.limitar("sonnet");
    const t = await s.turno("sonnet");
    assert.equal(t.texto, "resposta do haiku"); assert.deepEqual(t.avisos, [["Sonnet 5.6", "Haiku 5.5"]]);
    assert.deepEqual(s.chamadas(), [["sonnet", "claude-sonnet-5-6"], ["haiku", "claude-haiku-5-5"]]);
    // O limite do Sonnet não mexe em quem está acima dele: sem escolha, o Fable da conta responde.
    assert.equal((await s.turno()).texto, "resposta do conta");
    assert.deepEqual(s.chamadas(), [["conta", ""]]);

    s.limitar("conta opus sonnet haiku");
    const fim = await s.turno();
    assert.equal(fim.status, 503); assert.equal(fim.erro.code, "model_limit");
    // Fable e Opus batem agora; o Sonnet já estava marcado e é pulado; o Haiku bate e não há mais para onde descer.
    assert.deepEqual(s.chamadas(), [["conta", ""], ["opus", "claude-opus-5-6"], ["haiku", "claude-haiku-5-5"]]);
  });
});

test("conta sem modelo fixo e MODEL_FALLBACK do .env: o padrão desce para o Opus com o nome que o .env fixou", { timeout: 60_000 }, async () => {
  const s = await subir({ modeloDaConta: null, env: "MODEL_FALLBACK=claude-opus-4-8\n" });
  await comSaida(s, async () => {
    const st = await s.status();
    assert.equal(st.model, null); assert.equal(st.modelos.padrao, null); assert.equal(st.modelos.emUso, "padrao");
    assert.deepEqual(st.modelos.lista.map((d) => d.rotulo), ["Fable 5.2", "Opus 4.8", "Sonnet 5.6", "Haiku 5.5"]);
    s.limitar("conta");
    const t = await s.turno();
    assert.equal(t.texto, "resposta do opus"); assert.deepEqual(t.avisos, [["conta", "Opus 4.8"]]);
    assert.deepEqual(s.chamadas(), [["conta", ""], ["opus", "claude-opus-4-8"]]);
    assert.equal((await s.status()).modelos.emUso, "opus");
  });
});

test("conta só com o apelido (o Compartilhado): o turno leva a versão da escada, e o menu mostra quem respondeu de fato", { timeout: 90_000 }, async () => {
  const s = await subir({ modeloDaConta: "opus" });
  let parado = false;
  try {
    const st = await s.status();
    assert.equal(st.model, "Opus 5.6", "a versão sai da escada do backend, não do Claude Code da máquina");
    assert.deepEqual(st.modelos, { lista: [{ chave: "fable", rotulo: "Fable 5.2" }, { chave: "opus", rotulo: "Opus 5.6" }, { chave: "sonnet", rotulo: "Sonnet 5.6" }, { chave: "haiku", rotulo: "Haiku 5.5" }], padrao: "opus", emUso: "opus", limitados: [], bloqueados: [] });
    assert.equal((await s.turno()).texto, "resposta do opus");
    assert.equal((await s.turno("opus")).texto, "resposta do opus");
    assert.deepEqual(s.chamadas(), [["opus", "claude-opus-5-6"], ["opus", "claude-opus-5-6"]], "sem escolha ou escolhendo o da conta, vai o --model da escada");
    assert.equal((await s.status()).model, "Opus 5.6");
    assert.doesNotMatch(s.saida(), /modelo: pedi/);

    // A máquina responde com outra versão (algo nela troca o modelo): o menu e o rodapé dizem a verdade, e o log avisa.
    s.responder("claude-opus-5-5");
    await s.turno();
    const troca = await s.status();
    assert.equal(troca.model, "Opus 5.5");
    assert.deepEqual(troca.modelos.lista.map((d) => d.rotulo), ["Fable 5.2", "Opus 5.5", "Sonnet 5.6", "Haiku 5.5"]);
    assert.match(s.saida(), /modelo: pedi claude-opus-5-6, respondeu claude-opus-5-5/);
    // No limite, desce para o Sonnet da escada e o aviso usa o nome de quem respondia.
    s.responder(""); s.limitar("opus");
    const desce = await s.turno();
    assert.equal(desce.texto, "resposta do sonnet"); assert.deepEqual(desce.avisos, [["Opus 5.5", "Sonnet 5.6"]]);
    s.limitar(""); s.responder("claude-opus-5-5");
    await s.parar(true); parado = true;

    // Reiniciado, o nome de quem respondeu continua valendo antes de qualquer conversa.
    const outra = await subir({ modeloDaConta: "opus", casa: s.home });
    await comSaida(outra, async () => {
      const st2 = await outra.status();
      assert.equal(st2.modelos.lista[1].rotulo, "Opus 5.5");
      assert.equal(st2.modelos.lista[2].rotulo, "Sonnet 5.6");
    });
  } catch (e) { e.message += `\n--- saída do backend ---\n${s.saida().slice(-3000)}`; if (!parado) await s.parar(); throw e; }
});

test("conta que deixa a versão com a CLI (apelido com sufixo): sai sem --model, e o nome passa a ser o de quem respondeu", { timeout: 60_000 }, async () => {
  const s = await subir({ modeloDaConta: "opus[1m]" });
  await comSaida(s, async () => {
    assert.equal((await s.status()).model, "Opus", "ninguém respondeu ainda: só o que a conta diz");
    s.responder("claude-opus-5-5");
    assert.equal((await s.turno()).texto, "resposta do conta");
    assert.deepEqual(s.chamadas(), [["conta", ""]]);
    const st = await s.status();
    assert.equal(st.model, "Opus 5.5"); assert.equal(st.modelos.lista[1].rotulo, "Opus 5.5");
    assert.doesNotMatch(s.saida(), /modelo: pedi/, "sem --model não há o que comparar");
  });
});

// ---- O modelo mais avançado como adicional do Claude Code Compartilhado (17 dez 2026)

/** O Claude Code Global de mentira: responde o rodízio com a regra do adicional que o teste escolher (`estado.modeloAvancado`). */
async function globalFalso(estado) {
  let leituras = 0;
  const srv = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      if (req.method !== "GET" || req.url !== "/meu-bot/rodizio") { res.writeHead(403, { "content-type": "application/json" }); return res.end("{}"); }
      leituras++;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ contas: [{ n: 1, estado: "ok" }], aceitaContas: false, exige: false, emDia: true, suas: 0, cortesiaAte: null, ...(typeof estado.modeloAvancado === "boolean" ? { modeloAvancado: estado.modeloAvancado } : {}) }));
    });
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  return { global: { url: `http://127.0.0.1:${srv.address().port}`, chave: "g".repeat(48) }, leituras: () => leituras, fechar: () => { srv.close(); srv.closeAllConnections?.(); } };
}
const MOTIVO = "o modelo mais avançado é um adicional do Claude Code Compartilhado, contratado no Marketplace";

test("Compartilhado sem o adicional: o turno parte do Opus com --model, o /status tranca o Fable e o limite segue descendo", { timeout: 60_000 }, async () => {
  const falso = await globalFalso({ modeloAvancado: false });
  const s = await subir({ global: falso.global });
  await comSaida(s, async () => {
    const st = await s.status();
    assert.equal(st.model, "Opus 5.6", "o nome do que responde, não o do settings.json da conta");
    assert.deepEqual(st.modelos, { lista: [{ chave: "fable", rotulo: "Fable 5.2" }, { chave: "opus", rotulo: "Opus 5.6" }, { chave: "sonnet", rotulo: "Sonnet 5.6" }, { chave: "haiku", rotulo: "Haiku 5.5" }], padrao: "fable", emUso: "opus", limitados: [], bloqueados: ["fable"] });

    // A conta fixa o Fable no settings.json: sem --model a CLI iria nele. O turno sai com o Opus e a conversa diz por quê.
    const t = await s.turno();
    assert.equal(t.status, 200); assert.equal(t.texto, "resposta do opus");
    assert.deepEqual(t.avisos, [["Fable 5.2", "Opus 5.6"]]); assert.deepEqual(t.motivos, [MOTIVO]);
    assert.deepEqual(s.chamadas(), [["opus", "claude-opus-5-6"]]);

    // App de antes (ou escolha antiga) pedindo o Fable: mesmo caminho, e o aviso não se repete a cada mensagem.
    const pedeTopo = await s.turno("fable");
    assert.equal(pedeTopo.texto, "resposta do opus"); assert.deepEqual(pedeTopo.avisos, []);
    assert.equal((await s.status("fable")).modelos.emUso, "opus");
    // Os degraus de baixo seguem à escolha.
    assert.equal((await s.turno("haiku")).texto, "resposta do haiku");
    assert.deepEqual(s.chamadas(), [["opus", "claude-opus-5-6"], ["haiku", "claude-haiku-5-5"]]);

    // O limite continua descendo a partir do Opus, e nunca sobe para o Fable.
    s.limitar("opus");
    const desce = await s.turno();
    assert.equal(desce.texto, "resposta do sonnet"); assert.deepEqual(desce.avisos, [["Opus 5.6", "Sonnet 5.6"]]);
    assert.deepEqual(s.chamadas(), [["opus", "claude-opus-5-6"], ["sonnet", "claude-sonnet-5-6"]]);
    const depois = await s.status();
    assert.deepEqual([depois.modelos.emUso, depois.modelos.limitados, depois.modelos.bloqueados], ["sonnet", ["opus"], ["fable"]]);
  }, falso.fechar);
});

test("Compartilhado com o adicional, ou sem a regra (adicional fora do catálogo): o Fable da conta responde como antes", { timeout: 60_000 }, async () => {
  for (const modeloAvancado of [true, undefined]) {
    const falso = await globalFalso({ modeloAvancado });
    const s = await subir({ global: falso.global });
    await comSaida(s, async () => {
      const st = await s.status();
      assert.equal(st.model, "Fable 5.2"); assert.deepEqual([st.modelos.emUso, st.modelos.bloqueados], ["fable", []]);
      const t = await s.turno();
      assert.equal(t.texto, "resposta do conta"); assert.deepEqual(t.avisos, []);
      assert.equal((await s.turno("fable")).texto, "resposta do conta");
      assert.deepEqual(s.chamadas(), [["conta", ""], ["conta", ""]]);
    }, falso.fechar);
  }
});

test("regra atrasada: o Claude Code Global recusa o Fable no meio do turno, que recomeça no Opus sem marcar limite", { timeout: 60_000 }, async () => {
  // A box leu o rodízio quando a pessoa ainda tinha o adicional; ele venceu, e o intermediário já recusa.
  const estado = { modeloAvancado: true };
  const falso = await globalFalso(estado);
  const s = await subir({ global: falso.global });
  await comSaida(s, async () => {
    assert.deepEqual((await s.status()).modelos.bloqueados, []);
    estado.modeloAvancado = false; s.recusar("conta fable");
    const t = await s.turno();
    assert.equal(t.status, 200); assert.equal(t.texto, "resposta do opus");
    assert.deepEqual(t.avisos, [["Fable 5.2", "Opus 5.6"]]); assert.deepEqual(t.motivos, [MOTIVO]);
    assert.deepEqual(s.chamadas(), [["conta", ""], ["opus", "claude-opus-5-6"]]);
    // A recusa fez a box reler as regras: o botão já mostra o cadeado, e nenhum degrau ficou "no limite".
    const st = await s.status();
    assert.deepEqual([st.modelos.emUso, st.modelos.limitados, st.modelos.bloqueados], ["opus", [], ["fable"]]);
    // O turno seguinte nem tenta o Fable.
    assert.equal((await s.turno()).texto, "resposta do opus");
    assert.deepEqual(s.chamadas(), [["opus", "claude-opus-5-6"]]);
  }, falso.fechar);
});

test("a conta do Claude da própria pessoa não é trancada: fora do Compartilhado, e na box dele quando a global bate o limite", { timeout: 60_000 }, async () => {
  const s = await subir();
  await comSaida(s, async () => {
    assert.deepEqual((await s.status()).modelos.bloqueados, []);
    assert.equal((await s.turno("fable")).texto, "resposta do conta");
    assert.deepEqual(s.chamadas(), [["conta", ""]]);
  });
  // No Compartilhado, com login próprio na box: a global sem o adicional parte do Opus; no limite dele, a conversa
  // continua na conta da pessoa, que não passa pelo Claude Code Global e usa o modelo dela (o Fable do settings.json).
  const falso = await globalFalso({ modeloAvancado: false });
  const c = await subir({ global: falso.global, loginProprio: true });
  await comSaida(c, async () => {
    assert.deepEqual((await c.status()).modelos.bloqueados, ["fable"]);
    c.limitar("opus");
    const t = await c.turno();
    assert.equal(t.texto, "resposta do conta");
    assert.deepEqual(c.chamadas(), [["opus", "claude-opus-5-6"], ["conta", ""]]);
    const st = await c.status();
    assert.deepEqual([st.model, st.modelos.bloqueados], ["Fable 5.2", []], "o /status passa a descrever a conta que respondeu");
  }, falso.fechar);
});
