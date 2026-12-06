import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { decideFechar, lerUso, NOME_RE, padraoDoApp, padraoDoBundle, recusaInstalar, socketDoApp } from "../app-fechar-core.mjs";
import { destinosDe, processoAberto } from "../app-aberto.mjs";

// Fechar um app para reinstalar só com a resposta "parado" do próprio app (rota /uso). Em 5 dez 2026 uma sessão fechou
// duas vezes o app que o dono usava; daqui em diante a dúvida conta como "em uso".
const USO = (emUso, motivos = []) => ({ tipo: "uso", uso: { emUso, motivos } });

test("decideFechar: fechado → nada; parado → fecha; em uso → recusa com os motivos e código 2", () => {
  assert.deepEqual(decideFechar({ app: "meu-bot", aberto: false, resposta: null }), { acao: "nada", codigo: 0, linhas: ["meu-bot não está aberto: nada a fechar"] });
  const p = decideFechar({ app: "meu-bot", aberto: true, resposta: USO(false) });
  assert.equal(p.acao, "fechar"); assert.equal(p.codigo, 0);
  const u = decideFechar({ app: "meu-bot", aberto: true, resposta: USO(true, ["conversa respondendo", "você mexeu há 40 s"]) });
  assert.equal(u.acao, "recusar"); assert.equal(u.codigo, 2);
  assert.match(u.linhas[0], /meu-bot está em uso: NÃO foi fechado/);
  assert.ok(u.linhas.includes("  - conversa respondendo") && u.linhas.includes("  - você mexeu há 40 s"));
  assert.match(u.linhas.at(-1), /--forcar/);
  assert.match(decideFechar({ app: "meu-bot", aberto: true, resposta: USO(true, []) }).linhas[1], /sem dizer o motivo/);
});

test("decideFechar: sem socket, sem a rota (versão antiga) ou sem resposta = em uso; só --forcar fecha", () => {
  for (const [resposta, texto] of [[{ tipo: "sem-rota" }, /versão aberta é antiga/], [{ tipo: "sem-socket" }, /sem o socket de controle/], [{ tipo: "erro", erro: "não respondeu em 5 s" }, /não respondeu se está em uso \(não respondeu em 5 s\)/], [null, /sem resposta/], [{ tipo: "uso", uso: null }, /sem resposta/]]) {
    const d = decideFechar({ app: "meu-bot-staging", aberto: true, resposta });
    assert.equal(d.acao, "recusar", JSON.stringify(resposta)); assert.equal(d.codigo, 2); assert.match(d.linhas[1], texto);
    const f = decideFechar({ app: "meu-bot-staging", aberto: true, resposta, forcar: true });
    assert.equal(f.acao, "fechar"); assert.equal(f.codigo, 0); assert.match(f.linhas[0], /--forcar/);
  }
  assert.equal(decideFechar({ app: "meu-bot", aberto: true, resposta: USO(true, ["2 terminais abertos"]), forcar: true }).acao, "fechar");
  assert.equal(decideFechar({ app: "meu-bot", aberto: false, resposta: null, forcar: true }).acao, "nada");
});

test("lerUso só aceita emUso booleano; padrões do pgrep e o caminho do socket", () => {
  assert.deepEqual(lerUso({ emUso: true, motivos: ["a", 3, "", " b "], terminais: 2 }), { emUso: true, motivos: ["a", "b"] });
  assert.deepEqual(lerUso({ emUso: false }), { emUso: false, motivos: [] });
  for (const ruim of [null, "x", {}, { emUso: "false" }, { erro: "rota desconhecida" }]) assert.equal(lerUso(ruim), null);
  assert.equal(padraoDoApp("meu-bot"), "/meu-bot\\.app/Contents/MacOS/");
  assert.ok(new RegExp(padraoDoApp("meu-bot")).test("/Users/x/Applications/meu-bot.app/Contents/MacOS/meu-bot"));
  assert.ok(!new RegExp(padraoDoApp("meu-bot")).test("/Users/x/Applications/meu-bot-staging.app/Contents/MacOS/meu-bot-staging"), "meu-bot não casa com meu-bot-staging");
  assert.ok(new RegExp(padraoDoBundle("/Users/a (b)/Applications/meu-bot.app/")).test("/Users/a (b)/Applications/meu-bot.app/Contents/MacOS/meu-bot"));
  assert.ok(!new RegExp(padraoDoBundle("/Users/x/Applications/meu-bot.app")).test("/Users/x/Desktop/wt/out/meu-bot-darwin-arm64/meu-bot.app/Contents/MacOS/meu-bot"), "o build em out/ não é o instalado");
  assert.equal(socketDoApp("meu-bot-staging", 501), "/tmp/meu-bot-staging-501/term.sock");
  assert.ok(NOME_RE.test("meu-bot-admin-gestao") && !NOME_RE.test("Finder") && !NOME_RE.test('meu-bot"; rm -rf'));
  assert.deepEqual(destinosDe("meu-bot", "/Users/x"), ["/Users/x/Applications/meu-bot.app", "/Users/x/Desktop/meu-bot.app"]);
});

test("recusaInstalar: com um dos destinos aberto, a instalação é recusada e manda usar o app-fechar", () => {
  const bundles = destinosDe("meu-bot-admin-gestao", "/Users/x");
  assert.equal(recusaInstalar({ app: "meu-bot-admin-gestao", bundles, aberto: () => false }), null);
  const r = recusaInstalar({ app: "meu-bot-admin-gestao", bundles, aberto: (b) => b.includes("/Desktop/") });
  assert.match(r, /meu-bot-admin-gestao está aberto \(\/Users\/x\/Desktop\/meu-bot-admin-gestao\.app\)/);
  assert.match(r, /node scripts\/app-fechar\.mjs meu-bot-admin-gestao/);
});

/* ---------- com processos e socket de verdade (falsos só o pgrep/osascript/pkill, que apontam para um arquivo) ---------- */

const SCRIPT = resolve("scripts/app-fechar.mjs");
const FALSO = resolve("scripts/tests/fixtures/uso-falso.mjs");
const posix = { skip: process.platform === "win32" };

/** Um Mac de mentira: o app "está aberto" enquanto existe o arquivo `aberto`; o osascript (quit) e o pkill o apagam e anotam. */
function mac(app, { quitFunciona = true } = {}) {
  // Em /tmp: um socket Unix não passa de ~100 caracteres de caminho, e o tmpdir do Mac já gasta 50.
  const d = mkdtempSync("/tmp/mbf-");
  const bin = join(d, "bin"); mkdirSync(bin);
  const sh = (nome, corpo) => { writeFileSync(join(bin, nome), `#!/bin/sh\n${corpo}\n`); chmodSync(join(bin, nome), 0o755); };
  sh("pgrep", `[ -f "${d}/aberto" ] && exit 0\nexit 1`);
  sh("osascript", `echo "osascript $*" >> "${d}/calls"\n${quitFunciona ? `rm -f "${d}/aberto"` : ""}\nexit 0`);
  sh("pkill", `echo "pkill $*" >> "${d}/calls"\nrm -f "${d}/aberto"\nexit 0`);
  const env = { ...process.env, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, MEU_BOT_CONTROLE_DIR: d };
  const sock = socketDoApp(app, process.getuid(), d);
  const abrir = () => writeFileSync(join(d, "aberto"), "");
  const rodar = (...args) => new Promise((r) => execFile(process.execPath, [SCRIPT, app, ...args], { env, encoding: "utf8" }, (e, stdout, stderr) => r({ status: e ? e.code : 0, stdout, stderr })));
  const filhos = [];
  const responder = async (status, json) => {
    const f = spawn(process.execPath, [FALSO, sock, String(status), JSON.stringify(json)], { stdio: ["ignore", "pipe", "inherit"] });
    filhos.push(f); await new Promise((r, x) => { f.stdout.once("data", r); f.once("exit", (c) => x(new Error(`o app de mentira saiu (${c})`))); });
  };
  const chamadas = () => (existsSync(join(d, "calls")) ? readFileSync(join(d, "calls"), "utf8").trim().split("\n") : []);
  return { d, sock, abrir, rodar, responder, chamadas, aberto: () => existsSync(join(d, "aberto")), fim: () => filhos.forEach((f) => f.kill()) };
}

test("app-fechar.mjs: app em uso → não fecha, sai 2 e imprime os motivos; --forcar fecha", posix, async () => {
  const m = mac("meu-bot-teste");
  try {
    m.abrir(); await m.responder(200, { emUso: true, motivos: ["conversa respondendo", "você mexeu há 40 s"], ociosoHaSeg: 40, conversaOcupada: true, terminais: 0, janelaEmFoco: true });
    const r = await m.rodar();
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /meu-bot-teste está em uso: NÃO foi fechado/); assert.match(r.stderr, /- conversa respondendo/); assert.match(r.stderr, /- você mexeu há 40 s/);
    assert.equal(m.aberto(), true); assert.deepEqual(m.chamadas(), [], "nem osascript nem pkill");
    assert.equal((await m.rodar("--conferir")).status, 2);
    const f = await m.rodar("--forcar");
    assert.equal(f.status, 0, f.stderr); assert.match(f.stdout, /--forcar/); assert.equal(m.aberto(), false);
    assert.deepEqual(m.chamadas(), ['osascript -e quit app "meu-bot-teste"']);
  } finally { m.fim(); }
});

test("app-fechar.mjs: app parado → pede para sair e, se não sai, mata; --conferir não fecha; app fechado → sai 0 sem tocar em nada", posix, async () => {
  const m = mac("meu-bot-teste", { quitFunciona: false });
  try {
    const fechado = await m.rodar();
    assert.equal(fechado.status, 0); assert.match(fechado.stdout, /não está aberto/); assert.deepEqual(m.chamadas(), []);
    m.abrir(); await m.responder(200, { emUso: false, motivos: [], ociosoHaSeg: 1200, conversaOcupada: false, terminais: 0, janelaEmFoco: false });
    const c = await m.rodar("--conferir");
    assert.equal(c.status, 0); assert.match(c.stdout, /pode fechar/); assert.equal(m.aberto(), true); assert.deepEqual(m.chamadas(), []);
    const r = await m.rodar();
    assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /meu-bot-teste fechado/); assert.equal(m.aberto(), false);
    assert.deepEqual(m.chamadas(), ['osascript -e quit app "meu-bot-teste"', "pkill -f /meu-bot-teste\\.app/Contents/MacOS/"], "o quit não bastou: pkill");
  } finally { m.fim(); }
});

test("app-fechar.mjs: versão antiga (404 no /uso), socket mudo ou sem socket → tratado como em uso (sai 2)", posix, async () => {
  const antigo = mac("meu-bot-teste");
  try {
    antigo.abrir(); await antigo.responder(404, {});
    const r = await antigo.rodar();
    assert.equal(r.status, 2); assert.match(r.stderr, /versão aberta é antiga/); assert.equal(antigo.aberto(), true);
  } finally { antigo.fim(); }
  const semSocket = mac("meu-bot-teste"); semSocket.abrir();
  const s = await semSocket.rodar();
  assert.equal(s.status, 2); assert.match(s.stderr, /sem o socket de controle/);
  const mudo = mac("meu-bot-teste"); mudo.abrir();
  mkdirSync(dirname(mudo.sock), { recursive: true }); writeFileSync(mudo.sock, ""); // arquivo no lugar do socket: ninguém atende
  const x = await mudo.rodar();
  assert.equal(x.status, 2); assert.match(x.stderr, /não respondeu se está em uso/); assert.equal(mudo.aberto(), true);
  const lixo = mac("meu-bot-teste");
  try {
    lixo.abrir(); await lixo.responder(200, { ok: true });
    const l = await lixo.rodar();
    assert.equal(l.status, 2); assert.match(l.stderr, /não deu para ler/);
  } finally { lixo.fim(); }
  const nome = await new Promise((r) => execFile(process.execPath, [SCRIPT, "Finder"], (e) => r(e?.code)));
  assert.equal(nome, 64, "só apps meu-bot");
});

test("instalar por cima: um processo vivo dentro do .app de destino é visto pelo pgrep de verdade e a instalação é recusada", posix, async () => {
  const home = mkdtempSync(join(tmpdir(), "mbh-"));
  const [instalado, mesa] = destinosDe("meu-bot-teste-vivo", home);
  const aberto = (b) => processoAberto(padraoDoBundle(b));
  assert.equal(recusaInstalar({ app: "meu-bot-teste-vivo", bundles: [instalado, mesa], aberto }), null, "ninguém aberto: instala");
  // O "app": um processo cuja linha de comando traz <destino>/Contents/MacOS/<nome>, como o binário de um .app aberto.
  const exe = join(instalado, "Contents", "MacOS", "meu-bot-teste-vivo");
  mkdirSync(dirname(exe), { recursive: true }); writeFileSync(exe, "process.stdout.write('vivo\\n'); setTimeout(() => {}, 60000);\n");
  const vivo = spawn(process.execPath, [exe], { stdio: ["ignore", "pipe", "inherit"] });
  try {
    await new Promise((r) => vivo.stdout.once("data", r));
    const r = recusaInstalar({ app: "meu-bot-teste-vivo", bundles: [instalado, mesa], aberto });
    assert.match(r, /meu-bot-teste-vivo está aberto/); assert.ok(r.includes(instalado) && !r.includes(mesa)); assert.match(r, /node scripts\/app-fechar\.mjs meu-bot-teste-vivo/);
  } finally { vivo.kill(); }
  await new Promise((r) => vivo.once("exit", r));
  assert.equal(recusaInstalar({ app: "meu-bot-teste-vivo", bundles: [instalado, mesa], aberto }), null, "fechou: volta a instalar");
});

test("fuses.mjs e dist.mjs conferem que o app está fechado antes de instalar por cima", () => {
  const fuses = readFileSync(resolve("scripts/fuses.mjs"), "utf8");
  assert.ok(fuses.indexOf("exigirFechado(name);\nconst installed") > 0 && fuses.indexOf("exigirFechado(name);\nconst installed") < fuses.indexOf("rmSync(installed"), "a conferência vem logo antes de apagar o instalado");
  assert.match(fuses, /const instala = !win && !process\.argv\.includes\("--no-install"\);\nif \(instala\) exigirFechado\(name\);/);
  assert.match(readFileSync(resolve("scripts/dist.mjs"), "utf8"), /exigirFechado\(produto\.nome\)/);
});
