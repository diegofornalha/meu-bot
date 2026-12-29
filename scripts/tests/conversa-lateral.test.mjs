/**
 * Pergunta ao lado: as partes puras e, com o server.js de pé e um `claude` de mentira, a pergunta no meio de um turno. O que não
 * pode acontecer: ela esperar o turno, agir, ou mexer na sessão da conversa.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CABECALHO_LATERAL, MARCA_LATERAL, conversaEmTexto, lerFalas, mensagensDaLateral } from "../../dist/shared/lateral.js";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.join(AQUI, "..", "..", "backend-colima");
const lat = createRequire(import.meta.url)(path.join(BACKEND, "lateral.js"));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const portaLivre = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const u = (content) => ({ role: "user", content }), a = (content) => ({ role: "assistant", content });

test("o pedido: o fim da conversa cabe no limite, as falas são conferidas e a marca é a mesma nos dois lados", () => {
  assert.equal(MARCA_LATERAL, lat.MARCA); assert.equal(CABECALHO_LATERAL, "X-Meu-Bot-Lateral-De");
  assert.equal(conversaEmTexto([u("oi"), a("olá")]), "Pessoa: oi\n\nAssistente: olá"); assert.equal(conversaEmTexto([]), "");
  const cortada = conversaEmTexto([u("a".repeat(50)), a("fim")], 30); assert.equal(cortada, "(o começo ficou de fora)\n\nAssistente: fim"); assert.ok(conversaEmTexto([u("a".repeat(500))], 30).length <= 31);
  assert.deepEqual(lerFalas([u("a"), a("b")]), [u("a"), a("b")]); assert.deepEqual(lerFalas([]), []);
  for (const v of [null, "x", [u("a")], [a("b"), u("a")], [u("a"), a("")], [u("a"), { role: "system", content: "x" }], [null, null]]) assert.equal(lerFalas(v), null, JSON.stringify(v));
  const m = mensagensDaLateral([u("oi")], [u("p1"), a("r1")], "p2"); assert.deepEqual(m.map((x) => x.role), ["system", "user", "assistant", "user"]);
  assert.deepEqual(lat.preparar(m, true), m.slice(1)); assert.match(lat.preparar(m, false)[0].content, /^A conversa até aqui, em texto:\n\nPessoa: oi$/);
});

test("com a conversa no meio de um turno: responde na hora, só lendo, numa cópia que some, e a sessão dela segue intacta", { timeout: 60_000 }, async () => {
  const home = realpathSync(mkdtempSync(path.join(tmpdir(), "meu-bot-lateral-"))), root = path.join(home, "backend"), fakeDir = path.join(home, "fake"), falso = path.join(home, "claude.sh"), wa = path.join(home, "wa");
  cpSync(BACKEND, root, { recursive: true }); for (const d of [fakeDir, path.join(home, ".claude", "projects")]) mkdirSync(d, { recursive: true });
  // Como a CLI: diz o id da sessão ao abrir e grava o .jsonl; com --fork-session, a sessão é outra. "segura-N" prende a chamada N aberta.
  writeFileSync(falso, `#!/usr/bin/env bash
if [ "$1" = "--version" ]; then echo "2.1.310 (Claude Code)"; exit 0; fi
n=$(( $(cat "$FAKE_DIR/n" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$FAKE_DIR/n"; printf '%s\\n' "$*" > "$FAKE_DIR/args-$n"; cat > "$FAKE_DIR/prompt-$n"
S="nova-000$n-cccc"; case " $* " in *" --fork-session "*) S="copia-000$n-bbbb";; *" --resume "*) S="sess-0001-aaaa";; esac; [ "$n" = 1 ] && S="sess-0001-aaaa"
[ -f "$FAKE_DIR/falha-$n" ] && { echo "No conversation found" >&2; exit 1; }
proj="$HOME/.claude/projects/$(printf '%s' "$PWD" | sed 's/[\\/.]/-/g')"; mkdir -p "$proj"; echo "{\\"n\\":$n}" >> "$proj/$S.jsonl";
echo "{\\"type\\":\\"system\\",\\"subtype\\":\\"init\\",\\"session_id\\":\\"$S\\"}"
while [ -f "$FAKE_DIR/segura-$n" ]; do sleep 0.05; done
echo "{\\"type\\":\\"result\\",\\"subtype\\":\\"success\\",\\"is_error\\":false,\\"result\\":\\"resposta $n\\",\\"session_id\\":\\"$S\\"}"
`); chmodSync(falso, 0o755);
  writeFileSync(path.join(home, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: "padrao@x.y" }, hasCompletedOnboarding: true }));
  const port = await portaLivre();
  writeFileSync(path.join(root, ".env"), `OPENAI_COMPAT_KEY=k\nPORT=${port}\nHOST=127.0.0.1\nCLAUDE_BIN=${falso}\nWORKSPACE=${path.join(home, "ws")}\nAGENT_WORKSPACE=${wa}\n`);
  const child = spawn(process.execPath, [path.join(root, "server.js")], { cwd: root, detached: true, env: { ...process.env, HOME: home, FAKE_DIR: fakeDir, OPENAI_COMPAT_SESSIONS_PATH: path.join(home, "sessoes.json") } });
  let saida = ""; for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { saida += d; });
  try {
    for (let i = 0; !/ouvindo em/.test(saida); i++) { if (i > 300 || child.exitCode !== null) throw new Error(`backend não subiu:\n${saida}`); await pausa(50); }
    const pedir = async (model, messages, h = {}) => { const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: "POST", headers: { Authorization: "Bearer k", "Content-Type": "application/json", ...h }, body: JSON.stringify({ model, messages }) }), j = await r.json(); assert.equal(r.status, 200, JSON.stringify(j) + saida); return j.choices[0].message.content; };
    const ler = (f) => readFileSync(path.join(fakeDir, f), "utf8"), chamadas = () => (existsSync(path.join(fakeDir, "n")) ? Number(ler("n")) : 0), proj = path.join(home, ".claude", "projects", wa.replace(/[/.]/g, "-")), sessao = () => readFileSync(path.join(proj, "sess-0001-aaaa.jsonl"), "utf8");
    const lado = (de, pergunta = "o que você está fazendo?") => pedir("lateral", mensagensDaLateral([u("texto da conversa")], [], pergunta), { [CABECALHO_LATERAL]: de, "X-Conversation-Id": "do-lado" });

    writeFileSync(path.join(fakeDir, "segura-1"), ""); let acabou = false;
    const principal = pedir("agente", [u("trabalho longo")], { "X-Conversation-Id": "c1", "X-Conversation-Seen": "0" }).then((t) => { acabou = true; return t; });
    for (let i = 0; i < 100 && !existsSync(path.join(proj, "sess-0001-aaaa.jsonl")); i++) await pausa(30); await pausa(150);
    const antes = sessao(); assert.equal(await lado("c1"), "resposta 2"); assert.equal(acabou, false, "não esperou o turno");
    const args = ler("args-2"); assert.ok(args.includes("--resume sess-0001-aaaa --fork-session") && args.includes("--tools Read,Grep,Glob,WebSearch,WebFetch ") && args.includes("--strict-mcp-config") && !args.includes("--dangerously"), args);
    assert.ok(!args.includes("texto da conversa") && !ler("prompt-2").includes("texto da conversa"), "com a sessão, a conversa em texto não vai");
    assert.match(ler("prompt-2"), /está trabalhando neste momento/, "ela sabe que o trabalho segue");
    assert.equal(sessao(), antes); assert.deepEqual(readdirSync(proj), ["sess-0001-aaaa.jsonl"], "a cópia sumiu e a de origem ficou");
    rmSync(path.join(fakeDir, "segura-1")); assert.equal(await principal, "resposta 1");
    await pedir("agente", [u("trabalho longo"), a("resposta 1"), u("e agora?")], { "X-Conversation-Id": "c1", "X-Conversation-Seen": "2" }); assert.ok(ler("args-3").includes("--resume sess-0001-aaaa") && !ler("args-3").includes("--fork-session"), "a conversa segue na sessão dela");

    await lado("outra"); assert.ok(!ler("args-4").includes("--resume") && ler("args-4").includes("texto da conversa"), "sem sessão, vale o texto");
    await lado("../../etc"); assert.ok(!ler("args-5").includes("--resume"));
    assert.match(ler("prompt-4"), /não está trabalhando agora/); assert.ok(!ler("prompt-5").includes("Aviso do meu-bot"));
    writeFileSync(path.join(fakeDir, "falha-6"), ""); assert.equal(await lado("c1"), "resposta 7"); assert.ok(ler("args-7").includes("texto da conversa") && !ler("args-7").includes("--resume"), "a sessão não abriu: refaz com o texto");
    assert.equal(sessao().split("\n").length, 3, "só os dois turnos da conversa"); assert.deepEqual(readdirSync(proj), ["sess-0001-aaaa.jsonl"], "nenhuma pergunta deixou arquivo"); assert.equal(chamadas(), 7);
    assert.ok(!readFileSync(path.join(home, "sessoes.json"), "utf8").includes("do-lado"), "a cópia não vai ao session-map");
    const h = { headers: { Authorization: "Bearer k" } }; assert.equal((await (await fetch(`http://127.0.0.1:${port}/v1/meu-bot/status`, h)).json()).lateral, true); assert.ok(!(await (await fetch(`http://127.0.0.1:${port}/v1/models`, h)).json()).data.some((m) => m.id === "lateral"));
  } finally {
    const sinal = (s) => { try { process.kill(-child.pid, s); } catch { /* já saiu */ } };
    sinal("SIGTERM"); for (let i = 0; i < 60 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    sinal("SIGKILL"); await pausa(100); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
