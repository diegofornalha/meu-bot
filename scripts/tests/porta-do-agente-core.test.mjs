// A porta dos serviços do agente no Windows: quem entra, a senha da sessão e os scripts que a levam à máquina.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, statSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import http from "node:http";
import { once } from "node:events";
const require = createRequire(import.meta.url);
const { CABECALHO_DA_SENHA, ROTA_VIVO, apagarSenhaSh, arquivoDaSenha, entradaDoServico, gravarSenhaSh, novaSenha } = require("../../dist/main/navegador/porta-do-agente-core.js");
const { pedidoReverso, sondaReversa } = require("../../dist/main/maquina/tunel-reverso-core.js");
const RAIZ = new URL("../../", import.meta.url).pathname;

const SENHA = "s".repeat(43);
const ped = (h = {}, method = "POST", url = "/abas") => ({ method, url, headers: { host: "127.0.0.1:19123", ...h } });

test("socket Unix (sem senha): entra como sempre, com ou sem cabeçalho, e a rota de vida não é especial", () => {
  assert.deepEqual(entradaDoServico(ped(), null), { tipo: "entra" });
  assert.deepEqual(entradaDoServico(ped({ origin: "https://exemplo.com", host: "qualquer" }), null), { tipo: "entra" });
  assert.deepEqual(entradaDoServico(ped({}, "GET", ROTA_VIVO), null), { tipo: "entra" });
});

test("porta local: só entra com a senha da sessão; sem ela, com outra ou com a de tamanho diferente é 401", () => {
  assert.deepEqual(entradaDoServico(ped({ [CABECALHO_DA_SENHA]: SENHA }), SENHA), { tipo: "entra" });
  for (const h of [{}, { [CABECALHO_DA_SENHA]: "" }, { [CABECALHO_DA_SENHA]: "x".repeat(43) }, { [CABECALHO_DA_SENHA]: SENHA + "s" }, { [CABECALHO_DA_SENHA]: SENHA.slice(1) }, { authorization: `Bearer ${SENHA}` }]) {
    const e = entradaDoServico(ped(h), SENHA);
    assert.equal(e.tipo, "recusa"); assert.equal(e.status, 401, JSON.stringify(h));
  }
  // Senha vazia no servidor nunca abre (nem para quem manda o cabeçalho vazio).
  assert.equal(entradaDoServico(ped({ [CABECALHO_DA_SENHA]: "" }), "").tipo, "recusa");
});

test("porta local: pedido de página (Origin) é 403 mesmo com a senha, e Host fora do loopback é 421", () => {
  for (const origin of ["https://exemplo.com", "http://127.0.0.1:19123", "null"]) {
    const e = entradaDoServico(ped({ origin, [CABECALHO_DA_SENHA]: SENHA }), SENHA);
    assert.equal(e.status, 403, origin);
  }
  for (const host of ["exemplo.com", "exemplo.com:19123", "127.0.0.1.exemplo.com:80", "192.168.0.10:19123", ""]) {
    const e = entradaDoServico(ped({ host, [CABECALHO_DA_SENHA]: SENHA }), SENHA);
    assert.equal(e.status, 421, host);
  }
  // O pedido chega pelo -R: a porta do Host é a da máquina, qualquer uma; localhost também vale.
  for (const host of ["127.0.0.1:19123", "127.0.0.1:40001", "localhost:19555", "127.0.0.1"]) assert.equal(entradaDoServico(ped({ host, [CABECALHO_DA_SENHA]: SENHA }), SENHA).tipo, "entra", host);
});

test("porta local: a rota de vida responde sem senha, só por GET, e não deixa passar página nem host de fora", () => {
  assert.deepEqual(entradaDoServico(ped({}, "GET", ROTA_VIVO), SENHA), { tipo: "vivo" });
  assert.deepEqual(entradaDoServico(ped({}, "GET", `${ROTA_VIVO}?x=1`), SENHA), { tipo: "vivo" });
  assert.equal(entradaDoServico(ped({}, "POST", ROTA_VIVO), SENHA).status, 401);
  assert.equal(entradaDoServico(ped({ origin: "https://exemplo.com" }, "GET", ROTA_VIVO), SENHA).status, 403);
  assert.equal(entradaDoServico(ped({ host: "exemplo.com" }, "GET", ROTA_VIVO), SENHA).status, 421);
  // É a rota que o túnel de volta sonda numa porta local (cabe na regra de rotas do comando da máquina).
  const p = pedidoReverso({ porta: 51000 }, { tipo: "http", rota: ROTA_VIVO });
  assert.equal(p.destino, "127.0.0.1:51000");
  assert.match(sondaReversa(19123, p.sonda).comando, /http:\/\/127\.0\.0\.1:19123\/vivo/);
});

test("novaSenha: sorteada a cada vez, só com caracteres que cabem num script de shell e num cabeçalho", () => {
  const a = novaSenha(); const b = novaSenha();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
});

test("gravarSenhaSh e apagarSenhaSh: arquivo 0600 por porta ao lado do arquivo da porta, troca atômica, e recusam porta ou senha estranhas", () => {
  assert.equal(arquivoDaSenha("navegador", 19123), ".local/share/meu-bot/navegador-senha-19123");
  assert.equal(arquivoDaSenha("gmail", 19124), ".local/share/meu-bot/gmail-senha-19124");
  const home = mkdtempSync(join(tmpdir(), "senha-agente-"));
  try {
    const senha = novaSenha();
    const r = spawnSync("bash", ["-s"], { input: gravarSenhaSh("navegador", 19123, senha), env: { ...process.env, HOME: home }, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /gravada=1/);
    const f = join(home, arquivoDaSenha("navegador", 19123));
    assert.equal(readFileSync(f, "utf8"), senha);
    assert.equal(statSync(f).mode & 0o777, 0o600);
    assert.equal(existsSync(`${f}.tmp`), false);
    // Regravar (o túnel religou na mesma porta) troca o conteúdo.
    const outra = novaSenha();
    spawnSync("bash", ["-s"], { input: gravarSenhaSh("navegador", 19123, outra), env: { ...process.env, HOME: home }, encoding: "utf8" });
    assert.equal(readFileSync(f, "utf8"), outra);
    spawnSync("bash", ["-s"], { input: apagarSenhaSh("navegador", 19123), env: { ...process.env, HOME: home }, encoding: "utf8" });
    assert.equal(existsSync(f), false);
  } finally { rmSync(home, { recursive: true, force: true }); }
  assert.throws(() => gravarSenhaSh("navegador", 80, SENHA), /porta inválida/);
  assert.throws(() => gravarSenhaSh("navegador", 19123, "a'; rm -rf ~; '"), /formato inesperado/);
  assert.throws(() => gravarSenhaSh("navegador", 19123, "curta"), /formato inesperado/);
  assert.throws(() => apagarSenhaSh("gmail", 70000), /porta inválida/);
});

// Os servidores MCP da máquina (um arquivo cada): leem a senha da porta a cada pedido e a mandam no cabeçalho.
async function comServidor(fn) {
  const vistos = [];
  const s = http.createServer((req, res) => { vistos.push({ url: req.url, senha: req.headers[CABECALHO_DA_SENHA] ?? null }); req.resume(); const b = JSON.stringify(req.url === "/abas" ? { abas: [] } : { email: "", mensagens: [] }); res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(b) }); res.end(b); });
  s.listen(0, "127.0.0.1"); await once(s, "listening");
  try { await fn(s.address().port, vistos); } finally { s.close(); }
}
async function chamar(arquivo, args, home, ferramenta) {
  const p = spawn(process.execPath, [join(RAIZ, "backend-colima", arquivo), ...args], { env: { ...process.env, HOME: home, USERPROFILE: home }, stdio: ["pipe", "pipe", "inherit"] });
  let out = ""; p.stdout.setEncoding("utf8"); p.stdout.on("data", (c) => { out += c; });
  p.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: ferramenta, arguments: {} } })}\n`);
  while (!out.includes("\n")) await new Promise((r) => setTimeout(r, 20));
  p.stdin.end(); await once(p, "exit");
  return JSON.parse(out.split("\n")[0]).result;
}

for (const [arquivo, servico, ferramenta, rota] of [["navegador-mcp.mjs", "navegador", "abas", "/abas"], ["gmail-mcp.mjs", "gmail", "listar", "/listar"]]) {
  test(`${arquivo}: sem arquivo de senha não manda cabeçalho (app no Mac); com ele, manda a senha da porta, relida a cada pedido`, async () => {
    const fonte = readFileSync(join(RAIZ, "backend-colima", arquivo), "utf8");
    if (!fonte.includes(`name: '${ferramenta}'`)) { assert.fail(`${arquivo} não tem a ferramenta ${ferramenta} usada neste teste`); }
    const home = mkdtempSync(join(tmpdir(), "mcp-senha-"));
    try {
      await comServidor(async (porta, vistos) => {
        const args = ["--port", String(porta)];
        assert.equal((await chamar(arquivo, args, home, ferramenta)).isError, undefined);
        assert.deepEqual(vistos.at(-1), { url: rota, senha: null });
        const pasta = join(home, ".local/share/meu-bot"); mkdirSync(pasta, { recursive: true });
        const senha = novaSenha();
        writeFileSync(join(pasta, `${servico}-senha-${porta}`), `${senha}\n`, { mode: 0o600 });
        // A senha de outra porta e a do outro serviço não servem a esta.
        writeFileSync(join(pasta, `${servico}-senha-${porta + 1}`), novaSenha());
        await chamar(arquivo, args, home, ferramenta);
        assert.deepEqual(vistos.at(-1), { url: rota, senha });
        // Conteúdo que não parece senha (arquivo truncado, lixo) não vai para o cabeçalho.
        writeFileSync(join(pasta, `${servico}-senha-${porta}`), "linha um\nlinha dois");
        await chamar(arquivo, args, home, ferramenta);
        assert.equal(vistos.at(-1).senha, null);
      });
    } finally { rmSync(home, { recursive: true, force: true }); }
  });
}

test("navegador-mcp.mjs --port-file: a senha é procurada ao lado do arquivo da porta (o agente do WhatsApp)", async () => {
  const home = mkdtempSync(join(tmpdir(), "mcp-senha-"));
  const pasta = mkdtempSync(join(tmpdir(), "mcp-porta-"));
  try {
    await comServidor(async (porta, vistos) => {
      const senha = novaSenha();
      writeFileSync(join(pasta, "navegador-porta"), String(porta));
      writeFileSync(join(pasta, `navegador-senha-${porta}`), senha, { mode: 0o600 });
      await chamar("navegador-mcp.mjs", ["--port-file", join(pasta, "navegador-porta")], home, "abas");
      assert.deepEqual(vistos.at(-1), { url: "/abas", senha });
    });
  } finally { rmSync(home, { recursive: true, force: true }); rmSync(pasta, { recursive: true, force: true }); }
});

test("os marcadores de versão dos servidores da máquina: o novo, e o anterior para o app antigo não reinstalar por cima", () => {
  const { NAV_MCP_VERSAO } = require("../../dist/main/navegador/navegador-whatsapp-core.js");
  const { GMAIL_MCP_VERSAO } = require("../../dist/main/google/gmail-core.js");
  assert.equal(NAV_MCP_VERSAO, "meu-bot-navegador v6"); assert.equal(GMAIL_MCP_VERSAO, "meu-bot-gmail v2");
  const nav = readFileSync(join(RAIZ, "backend-colima/navegador-mcp.mjs"), "utf8");
  const gm = readFileSync(join(RAIZ, "backend-colima/gmail-mcp.mjs"), "utf8");
  for (const m of ["meu-bot-navegador v6", "meu-bot-navegador v5"]) assert.ok(nav.includes(m), m);
  for (const m of ["meu-bot-gmail v2", "meu-bot-gmail v1"]) assert.ok(gm.includes(m), m);
});
