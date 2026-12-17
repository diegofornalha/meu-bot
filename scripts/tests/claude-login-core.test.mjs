// Os comandos do `claude auth login` na máquina: rodam de verdade num shell, com um `claude` de mentira que fica
// esperando como o de verdade (não sai quando a entrada fecha).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const { CONFIG_DIR_RE, LOGIN_TETO_S, MARCA_RE, comandoEncerrarLogin, comandoLogin, idDoLogin } = createRequire(import.meta.url)("../../dist/main/agente/claude-login-core.js");

const A = "a".repeat(16), B = "b".repeat(16);
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
// Prazo folgado: na suíte inteira dezenas de arquivos de teste rodam juntos e um shell pode demorar a começar.
const espera = async (cond, ms = 30_000) => { const t0 = Date.now(); while (!cond() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 50)); return cond(); };

/** Uma "máquina": HOME próprio e um PATH com o `claude` de mentira (e, se pedido, um `timeout` de mentira). */
function maquina({ comTimeout }) {
  const casa = mkdtempSync(join(tmpdir(), "claude-login-"));
  const bin = join(casa, "bin"); mkdirSync(bin);
  writeFileSync(join(bin, "claude"), `#!/bin/sh\necho "Paste code here"\nwhile :; do sleep 1; done\n`); chmodSync(join(bin, "claude"), 0o755);
  // O `timeout` de mentira anota que foi chamado e roda o comando (os três primeiros argumentos são -k 5 <teto>).
  if (comTimeout) { writeFileSync(join(bin, "timeout"), `#!/bin/sh\necho "$*" > "${casa}/timeout-chamado"\nshift 3\nexec "$@"\n`); chmodSync(join(bin, "timeout"), 0o755); }
  // Sem o `timeout` do sistema no caminho quando o teste quer a máquina sem ele: só o essencial.
  const env = { HOME: casa, PATH: comTimeout ? `${bin}:/usr/bin:/bin` : `${bin}:${semTimeout(casa)}` };
  const abertos = [];
  const sh = (cmd) => { const f = spawn("/bin/sh", ["-c", cmd], { env, stdio: ["pipe", "pipe", "pipe"] }); f.erros = ""; f.stderr.on("data", (d) => { f.erros += String(d); }); abertos.push(f); return f; };
  const pids = () => (existsSync(join(casa, ".local/share/meu-bot")) ? readdirSync(join(casa, ".local/share/meu-bot")).filter((f) => f.endsWith(".pid")) : []);
  const pidDe = (nome) => Number(readFileSync(join(casa, ".local/share/meu-bot", nome), "utf8").trim());
  const fim = () => { for (const f of abertos) { try { f.kill("SIGKILL"); } catch { /* já saiu */ } } spawnSync("pkill", ["-f", join(bin, "claude")]); rmSync(casa, { recursive: true, force: true }); };
  return { casa, env, sh, pids, pidDe, fim };
}
/** Uma pasta com os programas que os comandos usam, menos o `timeout` (este Mac não tem; o CI, Linux, tem). */
function semTimeout(casa) {
  const d = join(casa, "sem-timeout"); mkdirSync(d);
  for (const p of ["ls", "grep", "cat", "ps", "rm", "mkdir", "sleep", "kill", "sh", "echo"]) {
    const onde = spawnSync("/bin/sh", ["-c", `command -v ${p}`], { env: { PATH: "/usr/bin:/bin" } }).stdout.toString().trim();
    if (onde.startsWith("/")) symlinkSync(onde, join(d, p));
  }
  return d;
}

test("idDoLogin: a conta padrão e cada pasta isolada têm o seu nome; pasta fora do formato é recusada", () => {
  assert.equal(idDoLogin(), "padrao");
  assert.match(idDoLogin("/home/box/.local/share/meu-bot/contas-claude/c-1/home"), /^[a-f0-9]{16}$/);
  assert.notEqual(idDoLogin("/home/box/contas/c-1"), idDoLogin("/home/box/contas/c-2"));
  assert.throws(() => idDoLogin("/home/box/x'; rm -rf ~; '"), /inválida/);
  assert.equal(CONFIG_DIR_RE.test("relativa/pasta"), false);
  assert.throws(() => comandoLogin("x; rm -rf ~"), /marca/);
  assert.throws(() => comandoEncerrarLogin("AAAA"), /marca/);
  assert.equal(MARCA_RE.test(A), true);
  assert.equal(comandoLogin(A, "/home/box/contas/c-1").includes("/home/box/contas"), false, "a pasta da conta não vai ao comando: só o resumo dela");
  assert.equal(LOGIN_TETO_S > 600, true, "o app desiste em 10 min; a máquina, depois");
});

for (const comTimeout of [true, false]) {
  test(`login ${comTimeout ? "com" : "sem"} timeout na máquina: anota o pid, cancelar encerra o processo de lá e apaga a anotação`, async () => {
    const m = maquina({ comTimeout });
    try {
      const login = m.sh(comandoLogin(A));
      assert.equal(await espera(() => m.pids().length === 1), true, "o pid foi anotado");
      assert.deepEqual(m.pids(), [`claude-login-padrao-${A}.pid`]);
      const pid = m.pidDe(m.pids()[0]);
      assert.equal(pid, login.pid, "o exec mantém o pid: o anotado é o do próprio login");
      // O pid é anotado antes do exec: o `timeout` de mentira ainda pode estar começando.
      if (comTimeout) assert.equal(await espera(() => existsSync(join(m.casa, "timeout-chamado"))), true, "o login roda sob o timeout");
      else { await new Promise((r) => setTimeout(r, 200)); assert.equal(existsSync(join(m.casa, "timeout-chamado")), false); }
      if (comTimeout) assert.equal(readFileSync(join(m.casa, "timeout-chamado"), "utf8").trim(), `-k 5 ${LOGIN_TETO_S} claude auth login`);
      // O ssh daqui morrer (a entrada fecha) não encerra o login: é o defeito que o cancelamento cobre.
      login.stdin.end();
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(vivo(pid), true);
      assert.equal(spawnSync("/bin/sh", ["-c", comandoEncerrarLogin(A)], { env: m.env }).status, 0);
      assert.equal(await espera(() => !vivo(pid)), true, "o login foi encerrado na máquina");
      assert.deepEqual(m.pids(), []);
      // Cancelar de novo, ou cancelar o que nunca existiu, não é erro.
      assert.equal(spawnSync("/bin/sh", ["-c", comandoEncerrarLogin(A)], { env: m.env }).status, 0);
    } finally { m.fim(); }
  });
}

test("cancelar e abrir outro login em seguida: o cancelamento atrasado não derruba o login novo", async () => {
  const m = maquina({ comTimeout: false });
  try {
    const velho = m.sh(comandoLogin(A));
    await espera(() => m.pids().length === 1);
    const novo = m.sh(comandoLogin(B));
    assert.equal(await espera(() => !vivo(velho.pid)), true, "o login novo da mesma conta encerra a sobra do anterior");
    assert.equal(await espera(() => m.pids().join() === `claude-login-padrao-${B}.pid`), true);
    spawnSync("/bin/sh", ["-c", comandoEncerrarLogin(A)], { env: m.env });
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(vivo(novo.pid), true, "o cancelamento da tentativa A não toca na B");
    spawnSync("/bin/sh", ["-c", comandoEncerrarLogin(B)], { env: m.env });
    assert.equal(await espera(() => !vivo(novo.pid)), true);
  } finally { m.fim(); }
});

test("contas diferentes não se encerram; pid anotado que virou outro programa fica em paz", async () => {
  const m = maquina({ comTimeout: false });
  const outro = spawn("/bin/sh", ["-c", "sleep 30"], { stdio: "ignore" });
  try {
    const padrao = m.sh(comandoLogin(A));
    const isolada = m.sh(comandoLogin(A, "/home/box/contas/c-1"));
    assert.equal(await espera(() => m.pids().length === 2), true);
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(vivo(padrao.pid) && vivo(isolada.pid), true, "o login de uma conta não encerra o de outra");
    // Uma anotação velha cujo pid hoje é de outro programa: o login novo apaga a anotação e não mata ninguém.
    const dir = join(m.casa, ".local/share/meu-bot");
    writeFileSync(join(dir, `claude-login-${idDoLogin("/home/box/contas/c-2")}-${B}.pid`), `${outro.pid}\n`);
    const c2 = m.sh(comandoLogin(A, "/home/box/contas/c-2"));
    assert.equal(await espera(() => m.pids().includes(`claude-login-${idDoLogin("/home/box/contas/c-2")}-${A}.pid`)), true, `o login novo anotou o pid (stderr: ${c2.erros})`);
    assert.equal(m.pids().includes(`claude-login-${idDoLogin("/home/box/contas/c-2")}-${B}.pid`), false, "a anotação velha saiu");
    assert.equal(vivo(outro.pid), true, "o programa que herdou o pid não foi morto");
    assert.equal(vivo(c2.pid), true);
  } finally { outro.kill("SIGKILL"); m.fim(); }
});
