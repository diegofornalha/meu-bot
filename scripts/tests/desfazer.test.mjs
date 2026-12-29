/** Desfazer o que o agente mexeu. O que não pode acontecer: perder algo que a pessoa fez depois, ou tocar no git dela. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

const { criar } = createRequire(import.meta.url)("../../backend-colima/desfazer.js");
function casa(t, limites) {
  const base = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-desfazer-"))), raiz = path.join(base, "ws"), dir = path.join(base, "fotos"), logs = []; mkdirSync(raiz);
  t.after(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const d = criar({ raiz, casa: dir, log: (l) => logs.push(l), limites }), em = (p) => path.join(raiz, p);
  return { d, raiz, dir, logs, em, por: (p, c) => { mkdirSync(path.dirname(em(p)), { recursive: true }); writeFileSync(em(p), c); }, ler: (p) => readFileSync(em(p), "utf8"), tem: (p) => existsSync(em(p)), turno: async (id, f) => { const fim = await d.comecar(id); await f(); fim(); return d.ver(id); } };
}

test("desfaz criar, mudar e apagar; refaz; e o que a pessoa mexeu depois fica", async (t) => {
  const c = casa(t); c.por("a.txt", "um\r\n"); c.por("pasta/b com espaço.txt", "bê"); c.por("vai.txt", "some"); c.por(".gitattributes", "* text=auto\n*.txt filter=x\n"); symlinkSync("a.txt", c.em("atalho")); c.por("roda.sh", "#!/bin/sh\n"); chmodSync(c.em("roda.sh"), 0o755);
  const v = await c.turno("turno-0001", () => { c.por("a.txt", "dois"); c.por("pasta/b com espaço.txt", "mudou"); rmSync(c.em("vai.txt")); c.por("nova/x/y.txt", "novo"); rmSync(c.em("atalho")); rmSync(c.em("roda.sh")); });
  assert.deepEqual(c.logs, []); assert.equal(v.estado, "pronto"); assert.equal(v.total, 6);
  assert.deepEqual(Object.fromEntries(v.arquivos.map((a) => [a.caminho, a.tipo])), { "a.txt": "mudado", atalho: "apagado", "nova/x/y.txt": "criado", "pasta/b com espaço.txt": "mudado", "roda.sh": "apagado", "vai.txt": "apagado" });
  assert.match((await c.d.diferenca("turno-0001", "a.txt")).texto, /^@@[^\n]*\n-um\r?\n\+dois/); await assert.rejects(c.d.diferenca("turno-0001", "../fora"), /não mudou/);
  c.por("pasta/b com espaço.txt", "a pessoa mexeu"); c.por("nova/dela.txt", "da pessoa");
  const r = await c.d.aplicar("turno-0001"); assert.deepEqual(r.ficaram, [{ caminho: "pasta/b com espaço.txt", motivo: "mudou" }]); assert.equal(r.feitos.length, 5); assert.equal(r.desfeito, true);
  assert.deepEqual([c.ler("a.txt"), c.ler("vai.txt"), c.ler("pasta/b com espaço.txt"), c.tem("nova/x"), c.ler("nova/dela.txt"), readlinkSync(c.em("atalho"))], ["um\r\n", "some", "a pessoa mexeu", false, "da pessoa", "a.txt"], "bytes iguais, sem conversão de fim de linha");
  assert.ok(statSync(c.em("roda.sh")).mode & 0o100, "continua executável"); assert.deepEqual((await c.d.aplicar("turno-0001")).feitos, [], "desfazer duas vezes não faz nada");
  const z = await c.d.aplicar("turno-0001", true); assert.equal(z.desfeito, false); assert.deepEqual([c.ler("a.txt"), c.tem("vai.txt"), c.ler("nova/x/y.txt"), c.ler("pasta/b com espaço.txt")], ["dois", false, "novo", "a pessoa mexeu"]);
  assert.equal(statSync(c.dir).mode & 0o777, 0o700);
});

test("repositório da pessoa: os arquivos voltam e o git dela não é tocado, nem por gancho ou configuração", async (t) => {
  const c = casa(t); mkdirSync(c.em("site")); const g = (...a) => execFileSync("git", ["-C", c.em("site"), "-c", "user.name=a", "-c", "user.email=a@b", ...a], { encoding: "utf8" });
  g("init", "-q"); c.por("site/index.html", "<p>antes</p>"); g("add", "."); g("commit", "-qm", "x"); const retrato = () => [g("rev-parse", "HEAD"), readdirSync(c.em("site/.git")).join(), readFileSync(c.em("site/.git/index")).toString("hex")]; const antes = retrato();
  const v = await c.turno("turno-0002", () => c.por("site/index.html", "<p>depois</p>")); assert.deepEqual(v.arquivos, [{ caminho: "site/index.html", tipo: "mudado" }]);
  await c.d.aplicar("turno-0002"); assert.equal(c.ler("site/index.html"), "<p>antes</p>"); assert.deepEqual(retrato(), antes); assert.equal(c.tem(".git"), false);
});

test("fora da foto nunca é tocado: grande, node_modules, e um link no lugar da pasta", async (t) => {
  const c = casa(t, { maxPorArquivo: 100 }), grande = "g".repeat(200); c.por("cresce.txt", "p"); c.por("encolhe.txt", grande); c.por("p/q.txt", "1"); c.por("depois.txt", "1");
  const v = await c.turno("turno-0003", () => { c.por("cresce.txt", grande); c.por("encolhe.txt", "p"); c.por("node_modules/a.js", "1"); c.por("p/q.txt", "2"); rmSync(c.em("depois.txt")); }); assert.deepEqual(v.arquivos.map((a) => a.caminho), ["depois.txt", "p/q.txt"]);
  c.por("depois.txt", grande); const fora = path.join(c.dir, "..", "fora"); mkdirSync(fora); writeFileSync(path.join(fora, "q.txt"), "2"); rmSync(c.em("p"), { recursive: true }); symlinkSync(fora, c.em("p"));
  const r = await c.d.aplicar("turno-0003"); assert.deepEqual(r.feitos, []); assert.equal(r.ficaram.length, 2); assert.equal(r.desfeito, false);
  assert.deepEqual([c.ler("cresce.txt"), c.ler("encolhe.txt"), c.ler("depois.txt"), readFileSync(path.join(fora, "q.txt"), "utf8"), lstatSync(c.em("p")).isSymbolicLink()], [grande, "p", grande, "2", true]);
});

test("dois turnos juntos, turno em andamento, pasta grande, sem git, sem mudança e pedido torto: nada é oferecido nem quebra", async (t) => {
  const c = casa(t); const f1 = await c.d.comecar("turno-aaaa"), f2 = await c.d.comecar(null); c.por("x", "1"); await assert.rejects(c.d.aplicar("turno-aaaa"), { code: "ocupado" }); assert.equal((await c.d.ver("turno-aaaa")).estado, "aguarde");
  f2(); f1(); f1(); assert.equal((await c.d.ver("turno-aaaa")).estado, "junto"); await assert.rejects(c.d.aplicar("turno-aaaa"), { code: "sumiu" });
  { const f3 = await c.d.comecar("turno-eeee"), f4 = await c.d.comecar("turno-ffff"); f3(); f4(); assert.deepEqual([(await c.d.ver("turno-eeee")).estado, (await c.d.ver("turno-ffff")).estado], ["nada", "nada"], "juntos, mas nada mudou: sem aviso"); }
  assert.equal((await c.turno("turno-bbbb", () => {})).estado, "nada"); assert.equal((await c.d.ver("turno-zzzz")).estado, "nada"); await assert.rejects(c.d.ver("../x"), { code: "pedido" });
  const g = casa(t, { maxArquivos: 1 }); g.por("a", "1"); g.por("b", "1"); assert.equal((await g.turno("turno-cccc", () => g.por("a", "2"))).estado, "nada"); assert.deepEqual(g.logs, []);
  const s = criar({ raiz: c.raiz, casa: path.join(c.dir, "sem"), git: "/nao/existe/git" }); const fim = await s.comecar("turno-dddd"); c.por("x", "2"); fim(); assert.equal((await s.ver("turno-dddd")).estado, "nada");
});

test("a limpeza leva o que passou de 7 dias, guarda o resto e respeita o teto de espaço", async (t) => {
  const c = casa(t); c.por("a", "1"); await c.turno("turno-velho", () => c.por("a", "2")); const reg = path.join(c.dir, "turnos.json"), j = JSON.parse(readFileSync(reg, "utf8")); j["turno-velho"].em -= 8 * 24 * 3600_000; writeFileSync(reg, JSON.stringify(j));
  await c.turno("turno-novo1", () => c.por("a", "3")); assert.match(await c.d.limpar(), /1 respostas/); assert.equal((await c.d.ver("turno-velho")).estado, "nada"); assert.equal((await c.d.ver("turno-novo1")).total, 1);
  await c.d.aplicar("turno-novo1"); assert.equal(c.ler("a"), "2"); const apertado = criar({ raiz: c.raiz, casa: c.dir, limites: { maxRepo: 10 } }); assert.match(await apertado.limpar(), /teto/); assert.equal(c.ler("a"), "2");
  assert.equal((await apertado.ver("turno-novo1")).estado, "nada"); const fim = await apertado.comecar("turno-novo2"); c.por("a", "9"); fim(); assert.equal((await apertado.ver("turno-novo2")).total, 1, "depois do teto, volta a fotografar");
});

test("o app só aceita o que tem forma: resposta da máquina, mensagem do disco e prazo", async () => {
  const { aindaVale, lerArquivosDoTurno, lerDesfeito, lerMexeu, quantos } = await import("../../dist/shared/desfazer.js");
  assert.equal(lerArquivosDoTurno({ erro: "x" }), null); assert.equal(lerArquivosDoTurno(null), null); assert.deepEqual(lerArquivosDoTurno({ estado: "pronto", arquivos: [{ caminho: "a", tipo: "criado" }, { caminho: "", tipo: "criado" }, { caminho: "b", tipo: "x" }, null], total: 1.5 }), { estado: "pronto", arquivos: [{ caminho: "a", tipo: "criado" }], total: 1, desfeito: false });
  assert.equal(lerDesfeito({ estado: "pronto" }), null); assert.deepEqual(lerDesfeito({ estado: "pronto", total: 2, desfeito: true, feitos: ["a"], ficaram: [{ caminho: "b", motivo: "z" }] }), { estado: "pronto", arquivos: [], total: 2, desfeito: true, feitos: 1, ficaram: [{ caminho: "b", motivo: "mudou" }] });
  const m = { turno: "turno-0001", total: 2, em: 1000 }; assert.deepEqual(lerMexeu({ ...m, desfeito: true, x: 1 }), { ...m, desfeito: true }); for (const v of [null, { ...m, turno: "../x" }, { ...m, total: 0 }, { ...m, em: "1" }]) assert.equal(lerMexeu(v), null);
  assert.equal(aindaVale(m, 1000 + 6 * 24 * 3600_000), true); assert.equal(aindaVale(m, 1000 + 8 * 24 * 3600_000), false); assert.equal(quantos(1, "a", "b"), "1 a");
});

test("com o server.js de pé: o turno do agente entrega o que mudou, só ao app; o turno interrompido também", { timeout: 60_000 }, async (t) => {
  const { cpSync } = await import("node:fs"), { spawn } = await import("node:child_process"), net = await import("node:net"), pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-desfazer-srv-"))), root = path.join(home, "backend"), ws = path.join(home, "wa"), falso = path.join(home, "claude.sh"); cpSync("backend-colima", root, { recursive: true }); mkdirSync(ws); writeFileSync(path.join(ws, "a.txt"), "antes\n");
  writeFileSync(falso, `#!/usr/bin/env bash\nif [ "$1" = "--version" ]; then echo "2.1.310 (Claude Code)"; exit 0; fi\nP=$(cat); echo depois > a.txt; echo novo > b.txt\ncase "$P" in *demore*) echo '{"type":"system","subtype":"init","session_id":"s1"}'; sleep 20;; esac\necho '{"type":"result","subtype":"success","is_error":false,"result":"pronto","session_id":"s1"}'\n`); chmodSync(falso, 0o755);
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nAGENT_KEY=ag\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${ws}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "s.json") } }); let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  t.after(async () => { const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } }; sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100); sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
  for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(saida); await pausa(50); }
  const url = `http://127.0.0.1:${port}/v1/`, H = { Authorization: "Bearer k", "Content-Type": "application/json" }, arq = (f) => readFileSync(path.join(ws, f), "utf8");
  const pedir = (texto, turno, signal) => fetch(`${url}chat/completions`, { method: "POST", signal, headers: { ...H, ...(turno ? { "X-Meu-Bot-Desfazer": turno } : {}) }, body: JSON.stringify({ model: "agente", messages: [{ role: "user", content: texto }] }) });
  const ver = async (turno, h = H) => { const r = await fetch(`${url}meu-bot/desfazer?turno=${turno}`, { headers: h }); return { status: r.status, ...(await r.json()) }; }, agir = async (corpo) => (await fetch(`${url}meu-bot/desfazer`, { method: "POST", headers: H, body: JSON.stringify(corpo) })).json();
  assert.equal((await pedir("oi", "turno-srv-1")).status, 200); const v = await ver("turno-srv-1"); assert.deepEqual([v.estado, v.total], ["pronto", 2], saida);
  assert.notEqual((await ver("turno-srv-1", { Authorization: "Bearer ag" })).status, 200, "o agente não usa a rota");
  assert.deepEqual((await agir({ turno: "turno-srv-1" })).feitos.sort(), ["a.txt", "b.txt"]); assert.equal(arq("a.txt"), "antes\n"); assert.equal(existsSync(path.join(ws, "b.txt")), false); assert.match((await agir({ turno: "turno-nada" })).erro, /não dá mais/); assert.match((await agir({ turno: "/" })).erro, /inválido/);
  const para = new AbortController(), p = pedir("demore", "turno-srv-2", para.signal).catch(() => null); for (let i = 0; i < 100 && !existsSync(path.join(ws, "b.txt")); i++) await pausa(50);
  assert.match((await agir({ turno: "turno-srv-1", refazer: true })).erro, /trabalhando/); para.abort(); await p; let w; for (let i = 0; i < 10; i++) { w = await ver("turno-srv-2"); if (w.estado !== "aguarde") break; await pausa(500); }
  assert.deepEqual([w.estado, w.total], ["pronto", 2], "parado no meio, o que mudou ainda volta"); await agir({ turno: "turno-srv-2" }); assert.equal(arq("a.txt"), "antes\n");
  await pedir("sem cabeçalho", null); assert.equal(arq("a.txt"), "depois\n");
});
