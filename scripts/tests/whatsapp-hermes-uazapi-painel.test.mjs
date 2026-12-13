import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

// Tutorial 21 (WhatsApp pela UAZAPI): o que o app lê e muda na UAZAPI de uma máquina cujo Hermes a usa. Os scripts
// rodam aqui num HOME de mentira, com um servidor local no papel da UAZAPI (status, connect, disconnect, webhook).
const req = createRequire(import.meta.url);
const { uazapiPainel, uazapiPainelSh, parseUazapiPainel, UAZAPI_SO_NESTA } = req("../../dist/main/whatsapp/whatsapp-hermes-uazapi-painel.js");

const TOKEN = "token-de-teste-0123456789";
const OUTRO_TOKEN = "outro-token-abcdefgh-9876";
const SEGREDO = "segredo-da-ponte-123";
const NUMERO = "5516999990000";
const QR = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";

/** Uma UAZAPI de mentira, com estado: anota cada pedido (método, caminho, header `token` e corpo). */
async function uazapi({ estado = "connected", webhooks = null } = {}) {
  const pedidos = [];
  const s = { estado, telefone: null, webhooks: webhooks ?? [{ id: "w1", enabled: true, url: `https://tunel.exemplo.com/uazapi/${SEGREDO}`, events: ["messages", "connection"], excludeMessages: ["wasSentByApi"], addUrlEvents: false, health: { status: "ok", failCount: 0, lastSuccessAt: "2026-12-12T10:00:00Z" } }] };
  const instancia = () => ({ status: s.estado, name: "atendimento", profileName: "Loja", owner: s.estado === "connected" ? NUMERO : "",
    ...(s.estado === "connecting" ? (s.telefone === null ? { qrcode: QR } : { paircode: "1234-5678" }) : {}), lastDisconnect: "2026-11-25 00:02:43Z", lastDisconnectReason: "401: logged out" });
  const srv = http.createServer((q, r) => {
    let corpo = "";
    q.on("data", (d) => { corpo += d; });
    q.on("end", () => {
      let dados = null; try { dados = corpo === "" ? null : JSON.parse(corpo); } catch { dados = "inválido"; }
      pedidos.push({ metodo: q.method, url: q.url, token: q.headers.token ?? null, corpo: dados });
      const json = (code, o) => { r.writeHead(code, { "Content-Type": "application/json" }); r.end(JSON.stringify(o)); };
      if (q.headers.token !== TOKEN && q.headers.token !== OUTRO_TOKEN) return json(401, { error: "instance info not found" });
      if (q.method === "GET" && q.url === "/instance/status") return json(200, { instance: instancia(), status: { connected: s.estado === "connected", loggedIn: s.estado === "connected", jid: s.estado === "connected" ? `${NUMERO}:3@s.whatsapp.net` : null } });
      if (q.method === "POST" && q.url === "/instance/connect") { s.estado = "connecting"; s.telefone = dados?.phone ?? null; return json(200, { instance: instancia(), connected: false }); }
      if (q.method === "POST" && q.url === "/instance/disconnect") { s.estado = "disconnected"; return json(200, { instance: instancia(), response: "Disconnected" }); }
      if (q.method === "GET" && q.url === "/webhook") return json(200, s.webhooks);
      if (q.method === "POST" && q.url === "/webhook") { s.webhooks = [{ id: "w1", ...dados, health: { status: "ok", failCount: 0 } }]; return json(200, s.webhooks); }
      return json(404, { error: "rota desconhecida" });
    });
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  return { porta: srv.address().port, pedidos, estado: s, fechar: () => new Promise((ok) => srv.close(ok)) };
}

function maquina({ porta, comUazapi = true, segredo = SEGREDO }) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "wa-uazapi-painel-"));
  const bin = path.join(home, "bin-falso"); fs.mkdirSync(bin);
  const w = (p, txt, mode) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt); if (mode) fs.chmodSync(p, mode); };
  const anota = (nome) => w(path.join(bin, nome), `#!/bin/bash\necho "${nome} $*" >> "$HOME/chamadas.log"\nexit 0\n`, 0o755);
  w(path.join(bin, "hermes"), `#!/bin/bash\necho "hermes $*" >> "$HOME/chamadas.log"\nexit 0\n`, 0o755);
  anota("systemctl"); anota("pm2");
  w(path.join(home, ".hermes/config.yaml"), comUazapi
    ? `platforms:\n  whatsapp:\n    enabled: false\n    extra:\n      bridge_script: ${home}/uazapi-bridge/bridge.js\n      bridge_port: 3000\n`
    : "platforms:\n  whatsapp:\n    enabled: true\n");
  const env = path.join(home, ".hermes/uazapi.env");
  w(env, `# ponte da UAZAPI\nUAZAPI_URL="http://127.0.0.1:${porta}/"\nUAZAPI_INSTANCE_TOKEN=${TOKEN}\n${segredo === null ? "" : `UAZAPI_WEBHOOK_SECRET=${segredo}\n`}UAZAPI_WEBHOOK_PORT=3001\n`, 0o600);
  w(path.join(home, ".cache/meu-bot/uazapi-me"), `${NUMERO}:3@s.whatsapp.net\n`);
  return { home, bin, env };
}
/** Roda a ação na "máquina" sem travar o laço de eventos (a UAZAPI de mentira responde neste mesmo processo). */
function rodar(m, acao, entrada) {
  return new Promise((ok) => {
    execFile("bash", ["-c", uazapiPainelSh(acao, entrada)], { env: { HOME: m.home, PATH: `${m.bin}:/usr/bin:/bin` }, encoding: "utf8" }, (err, stdout, stderr) => {
      let chamadas = [];
      try { chamadas = fs.readFileSync(path.join(m.home, "chamadas.log"), "utf8").trim().split("\n").filter(Boolean); } catch { /* nenhuma */ }
      let info = null; let erro = null;
      try { info = parseUazapiPainel(stdout); } catch (e) { erro = e.message; }
      ok({ code: err === null ? 0 : err.code, stdout, stderr, chamadas, info, erro });
    });
  });
}
const reinicios = (chamadas) => chamadas.filter((c) => /\brestart\b/.test(c));
const mudancas = (pedidos) => pedidos.filter((p) => p.metodo !== "GET");

test("info: servidor, fim do token, instância e webhook; o token e o segredo da ponte não saem da máquina", async () => {
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta });
    const r = await rodar(m, "info");
    assert.equal(r.erro, null, r.stdout + r.stderr);
    assert.equal(r.info.url, `http://127.0.0.1:${u.porta}`);
    assert.deepEqual([r.info.temToken, r.info.tokenFim, r.info.temSegredo, r.info.erro], [true, TOKEN.slice(-4), true, null]);
    assert.deepEqual(r.info.instancia, { estado: "connected", nome: "atendimento", perfil: "Loja", numero: NUMERO, qr: null, codigo: null, ultimaQueda: "2026-11-25 00:02:43Z", motivoDaQueda: "401: logged out" });
    assert.deepEqual(r.info.webhooks, [{ ativo: true, endereco: "https://tunel.exemplo.com", eventos: ["messages", "connection"], saude: "ok", ultimoErro: null, falhas: 0, ultimaEntrega: "2026-12-12T10:00:00Z" }]);
    assert.ok(!r.stdout.includes(TOKEN) && !r.stdout.includes(SEGREDO), "nem o token nem o segredo aparecem no que volta ao app");
    assert.deepEqual(u.pedidos.map((p) => [p.metodo, p.url, p.token]), [["GET", "/instance/status", TOKEN], ["GET", "/webhook", TOKEN]]);
    assert.deepEqual(reinicios(r.chamadas), [], "ler não reinicia nada");
    assert.equal(r.info.reinicio, undefined);
  } finally { await u.fechar(); }
});

test("info: o erro de entrega do webhook vem sem o endereço (que leva o segredo); webhook desligado e falhando aparecem como são", async () => {
  const u = await uazapi({ webhooks: [
    { id: "a", enabled: true, url: `https://tunel.exemplo.com/uazapi/${SEGREDO}`, events: ["messages"], health: { status: "failing", failCount: 14, lastError: `Post "https://tunel.exemplo.com/uazapi/${SEGREDO}": 502 Bad Gateway` } },
    { id: "b", enabled: false, url: "ftp://nada", events: "x", health: null },
  ] });
  try {
    const r = await rodar(maquina({ porta: u.porta }), "info");
    assert.equal(r.erro, null, r.stdout + r.stderr);
    assert.deepEqual(r.info.webhooks[0], { ativo: true, endereco: "https://tunel.exemplo.com", eventos: ["messages"], saude: "failing", ultimoErro: "Post \"https://tunel.exemplo.com/…\": 502 Bad Gateway", falhas: 14, ultimaEntrega: null });
    assert.deepEqual(r.info.webhooks[1], { ativo: false, endereco: "", eventos: [], saude: null, ultimoErro: null, falhas: 0, ultimaEntrega: null });
    assert.ok(!r.stdout.includes(SEGREDO));
  } finally { await u.fechar(); }
});

test("info: token recusado e UAZAPI fora do ar viram `erro`, sem derrubar a leitura", async () => {
  const u = await uazapi();
  const m = maquina({ porta: u.porta });
  try {
    fs.writeFileSync(m.env, `UAZAPI_URL=http://127.0.0.1:${u.porta}\nUAZAPI_INSTANCE_TOKEN=token-que-nao-existe-000\n`);
    const r = await rodar(m, "info");
    assert.equal(r.erro, null);
    assert.deepEqual([r.info.instancia, r.info.webhooks, r.info.temSegredo], [null, null, false]);
    assert.match(r.info.erro, /recusou o token/);
  } finally { await u.fechar(); }
  const fora = await rodar(m, "info");
  assert.equal(fora.info.instancia, null);
  assert.match(fora.info.erro, /não respondeu/);
  fs.writeFileSync(m.env, "UAZAPI_URL=file:///etc/passwd\nUAZAPI_INSTANCE_TOKEN=token-que-nao-existe-000\n");
  assert.match((await rodar(m, "info")).info.erro, /não é um https:\/\/ válido/, "o Python não abre file: nem http de fora");
});

test("salvar: token que a UAZAPI recusa não é gravado, e nada reinicia", async () => {
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta });
    const antes = fs.readFileSync(m.env, "utf8");
    const r = await rodar(m, "salvar", { url: `http://127.0.0.1:${u.porta}`, token: "token-errado-00000000" });
    assert.match(r.erro, /recusou o token da instância; nada foi gravado/);
    assert.equal(fs.readFileSync(m.env, "utf8"), antes);
    assert.ok(!fs.existsSync(`${m.env}.bak`));
    assert.deepEqual(reinicios(r.chamadas), []);
    assert.ok(!r.stdout.includes("token-errado"), "o token digitado não volta na resposta");
  } finally { await u.fechar(); }
});

test("salvar: endereço que não é https (nem a própria máquina) e token com espaço são recusados sem falar com ninguém", async () => {
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta });
    for (const url of ["http://uazapi.exemplo.com", "https://a b.com", "file:///etc/passwd", "", "https://ok.com/x?y=1"]) {
      const r = await rodar(m, "salvar", { url, token: TOKEN });
      assert.match(r.erro, /precisa ser https:\/\//, url);
    }
    assert.match((await rodar(m, "salvar", { url: `http://127.0.0.1:${u.porta}`, token: "com espaço no meio 123" })).erro, /o token tem espaço/);
    assert.deepEqual(u.pedidos, []);
    assert.throws(() => uazapiPainelSh("salvar", { url: "https://x.com\nrm -rf ~" }), /pedido inválido/);
    assert.throws(() => uazapiPainelSh("salvar", { token: "a".repeat(401) }), /pedido inválido/);
  } finally { await u.fechar(); }
});

test("salvar: token novo aceito grava o uazapi.env (600, com cópia), mantém as outras chaves, esquece o número e reinicia o gateway", async () => {
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta });
    const antes = fs.readFileSync(m.env, "utf8");
    const r = await rodar(m, "salvar", { url: `http://127.0.0.1:${u.porta}/`, token: OUTRO_TOKEN });
    assert.equal(r.erro, null, r.stdout + r.stderr);
    const depois = fs.readFileSync(m.env, "utf8");
    assert.equal(depois, `# ponte da UAZAPI\nUAZAPI_URL=http://127.0.0.1:${u.porta}\nUAZAPI_INSTANCE_TOKEN=${OUTRO_TOKEN}\nUAZAPI_WEBHOOK_SECRET=${SEGREDO}\nUAZAPI_WEBHOOK_PORT=3001\n`);
    assert.equal(fs.statSync(m.env).mode & 0o777, 0o600);
    assert.equal(fs.readFileSync(`${m.env}.bak`, "utf8"), antes);
    assert.equal(fs.statSync(`${m.env}.bak`).mode & 0o777, 0o600);
    assert.ok(!fs.existsSync(path.join(m.home, ".cache/meu-bot/uazapi-me")), "o número guardado era da instância de antes");
    assert.equal(reinicios(r.chamadas).length, 1, r.chamadas.join("\n"));
    assert.match(r.info.reinicio, /^(systemd|pm2:|hermes)/);
    assert.equal(r.info.tokenFim, OUTRO_TOKEN.slice(-4));
    assert.equal(r.info.instancia.estado, "connected");
    assert.ok(!r.stdout.includes(OUTRO_TOKEN));
    // O primeiro pedido confere o token novo antes de gravar; a releitura depois já usa o gravado.
    assert.deepEqual(u.pedidos.map((p) => p.token), [OUTRO_TOKEN, OUTRO_TOKEN, OUTRO_TOKEN]);
  } finally { await u.fechar(); }
});

test("salvar: sem token digitado vale o guardado; com tudo igual não regrava nem reinicia", async () => {
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta });
    const antes = fs.readFileSync(m.env, "utf8");
    const r = await rodar(m, "salvar", { url: `http://127.0.0.1:${u.porta}` });
    assert.equal(r.erro, null, r.stdout + r.stderr);
    assert.equal(fs.readFileSync(m.env, "utf8"), antes);
    assert.deepEqual(reinicios(r.chamadas), []);
    assert.equal(r.info.reinicio, undefined);
    assert.equal(r.info.instancia.numero, NUMERO);
  } finally { await u.fechar(); }
});

test("conectar: pede o QR à UAZAPI e devolve o estado esperando; com telefone, vem o código", async () => {
  const u = await uazapi({ estado: "disconnected" });
  try {
    const m = maquina({ porta: u.porta });
    const r = await rodar(m, "conectar");
    assert.equal(r.erro, null, r.stdout + r.stderr);
    assert.deepEqual([r.info.instancia.estado, r.info.instancia.qr, r.info.instancia.codigo, r.info.instancia.numero], ["connecting", QR, null, null]);
    assert.deepEqual(mudancas(u.pedidos).map((p) => [p.url, p.corpo]), [["/instance/connect", {}]]);
    assert.ok(!fs.existsSync(path.join(m.home, ".cache/meu-bot/uazapi-me")));
    // Pareamento em andamento: o QR já está no status, e o app não repete o pedido (a UAZAPI pede isso).
    const de_novo = await rodar(m, "conectar");
    assert.equal(de_novo.info.instancia.qr, QR);
    assert.equal(mudancas(u.pedidos).length, 1);
    // Com o telefone, é outro pedido: a pessoa quer o código no lugar do QR.
    const cod = await rodar(m, "conectar", { telefone: "+55 (16) 99999-0000" });
    assert.deepEqual([cod.info.instancia.estado, cod.info.instancia.codigo, cod.info.instancia.qr], ["connecting", "1234-5678", null]);
    assert.deepEqual(mudancas(u.pedidos).at(-1).corpo, { phone: NUMERO });
    assert.match((await rodar(m, "conectar", { telefone: "123" })).erro, /DDI e DDD/);
  } finally { await u.fechar(); }
});

test("conectar com o número já conectado é recusado; desconectar encerra a sessão na UAZAPI e esquece o número", async () => {
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta });
    assert.match((await rodar(m, "conectar")).erro, /já está conectado/);
    assert.deepEqual(mudancas(u.pedidos), []);
    const r = await rodar(m, "desconectar");
    assert.equal(r.erro, null, r.stdout + r.stderr);
    assert.deepEqual([r.info.instancia.estado, r.info.instancia.numero], ["disconnected", null]);
    assert.deepEqual(mudancas(u.pedidos).map((p) => [p.metodo, p.url, p.token]), [["POST", "/instance/disconnect", TOKEN]]);
    assert.ok(!fs.existsSync(path.join(m.home, ".cache/meu-bot/uazapi-me")));
    assert.deepEqual(reinicios(r.chamadas), [], "desconectar o número não mexe no gateway");
  } finally { await u.fechar(); }
});

test("webhook: religar regrava o mesmo endereço e os mesmos eventos, ligado", async () => {
  const u = await uazapi({ webhooks: [{ id: "w1", enabled: false, url: `https://tunel.exemplo.com/uazapi/${SEGREDO}`, events: ["messages", "groups"], excludeMessages: [], addUrlEvents: true, health: { status: "disabled", failCount: 12 } }] });
  try {
    const r = await rodar(maquina({ porta: u.porta }), "webhook");
    assert.equal(r.erro, null, r.stdout + r.stderr);
    assert.deepEqual(mudancas(u.pedidos).map((p) => p.corpo), [{ url: `https://tunel.exemplo.com/uazapi/${SEGREDO}`, enabled: true, events: ["messages", "groups"], excludeMessages: [], addUrlEvents: true }]);
    assert.deepEqual([r.info.webhooks[0].ativo, r.info.webhooks[0].endereco, r.info.webhooks[0].saude], [true, "https://tunel.exemplo.com", "ok"]);
    assert.ok(!r.stdout.includes(SEGREDO));
  } finally { await u.fechar(); }
});

test("webhook: endereço novo vira <endereço>/uazapi/<segredo da máquina>; sem webhook antes, entra com os eventos padrão", async () => {
  const u = await uazapi({ webhooks: [] });
  try {
    const m = maquina({ porta: u.porta });
    assert.match((await rodar(m, "webhook")).erro, /ainda não tem webhook/);
    for (const ruim of ["http://bot.exemplo.com", "https://bot.exemplo.com/caminho", "https://bot.exemplo.com?x=1"]) assert.match((await rodar(m, "webhook", { endereco: ruim })).erro, /só https:\/\/ e o domínio/, ruim);
    assert.deepEqual(mudancas(u.pedidos), []);
    const r = await rodar(m, "webhook", { endereco: "https://bot.exemplo.com/" });
    assert.equal(r.erro, null, r.stdout + r.stderr);
    assert.deepEqual(mudancas(u.pedidos).map((p) => p.corpo), [{ url: `https://bot.exemplo.com/uazapi/${SEGREDO}`, enabled: true, events: ["messages"], excludeMessages: ["wasSentByApi"] }]);
    assert.equal(r.info.webhooks[0].endereco, "https://bot.exemplo.com");
  } finally { await u.fechar(); }
});

test("webhook: mais de um webhook na instância, ou máquina sem o segredo da ponte, e o app não mexe", async () => {
  const dois = await uazapi({ webhooks: [{ id: "a", enabled: true, url: "https://a.exemplo.com/x", events: ["messages"] }, { id: "b", enabled: true, url: "https://b.exemplo.com/y", events: ["connection"] }] });
  try {
    const m = maquina({ porta: dois.porta });
    assert.match((await rodar(m, "webhook")).erro, /mais de um webhook/);
    assert.match((await rodar(m, "webhook", { endereco: "https://bot.exemplo.com" })).erro, /mais de um webhook/);
    assert.deepEqual(mudancas(dois.pedidos), []);
  } finally { await dois.fechar(); }
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta, segredo: null });
    assert.match((await rodar(m, "webhook", { endereco: "https://bot.exemplo.com" })).erro, /não tem o segredo do webhook/);
    assert.deepEqual(mudancas(u.pedidos), []);
  } finally { await u.fechar(); }
});

test("máquina no bridge nativo: toda ação é recusada antes de ler o uazapi.env ou falar com a UAZAPI", async () => {
  const u = await uazapi();
  try {
    const m = maquina({ porta: u.porta, comUazapi: false });
    const antes = fs.readFileSync(m.env, "utf8");
    for (const [acao, entrada] of [["info"], ["salvar", { url: `http://127.0.0.1:${u.porta}`, token: OUTRO_TOKEN }], ["conectar"], ["desconectar"], ["webhook", { endereco: "https://bot.exemplo.com" }]]) {
      const r = await rodar(m, acao, entrada);
      assert.equal(r.erro, UAZAPI_SO_NESTA, acao);
      assert.deepEqual(reinicios(r.chamadas), []);
    }
    assert.deepEqual(u.pedidos, []);
    assert.equal(fs.readFileSync(m.env, "utf8"), antes);
  } finally { await u.fechar(); }
});

test("parseUazapiPainel: só entra na tela QR que é PNG em data:, estado que a UAZAPI conhece e número só de dígitos", () => {
  const base = { url: "https://x.uazapi.com", temToken: true, tokenFim: "abcdefgh", erro: null, webhooks: null, temSegredo: true };
  const de = (instancia, extra = "") => parseUazapiPainel(`provedor\nuazapi=${JSON.stringify({ ...base, instancia })}\n${extra}`);
  assert.equal(de({ estado: "connecting", qr: "javascript:alert(1)", codigo: null }).instancia.qr, null);
  assert.equal(de({ estado: "connecting", qr: "data:image/svg+xml;base64,AAAA" }).instancia.qr, null);
  assert.equal(de({ estado: "connecting", qr: null }, `par=${JSON.stringify({ qr: QR, codigo: "1111-2222" })}`).instancia.qr, QR, "o QR que o conectar recebeu vale quando o status ainda não o repetiu");
  assert.equal(de({ estado: "connected", qr: QR, numero: "55 16" }).instancia.qr, null, "conectado não mostra QR");
  assert.equal(de({ estado: "connected", numero: "55 16" }).instancia.numero, null);
  assert.equal(de({ estado: "explodiu" }).instancia, null);
  assert.equal(de(null).tokenFim, "efgh", "nunca mais que 4 caracteres do token");
  assert.equal(de(null, "restart=systemd").reinicio, "systemd");
  assert.throws(() => parseUazapiPainel("falha=a UAZAPI recusou o token da instância\n"), /recusou o token/);
  assert.throws(() => parseUazapiPainel(""), /não devolveu o estado/);
});

test("ssh que não chega a rodar o script (255 ou tempo esgotado): o erro traz o motivo do stderr", async () => {
  const falha = (code, stderr) => uazapiPainel(async () => ({ code, stdout: "", stderr }), "maquina", "info");
  await assert.rejects(falha(255, "aviso qualquer\nssh: connect to host maquina port 22: Connection refused\n"), { message: "a máquina não respondeu: ssh: connect to host maquina port 22: Connection refused" });
  await assert.rejects(falha(null, "Connection timed out\n"), { message: "a máquina não respondeu a tempo: Connection timed out" });
  await assert.rejects(falha(255, ""), { message: "a máquina não respondeu: ssh sem resposta" });
});
