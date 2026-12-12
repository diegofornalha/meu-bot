import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

// Hermes com o WhatsApp pela UAZAPI (rota-hermes-lucas, 12 dez 2026): o gateway sobe a ponte da UAZAPI, não há
// ~/.hermes/whatsapp/session/creds.json e a tela dizia "conectado · sem número". Os scripts rodam aqui num HOME de
// mentira, com um servidor local no papel da ponte (/health) e da UAZAPI (/instance/status).
const req = createRequire(import.meta.url);
const { STATUS_SCRIPT } = req("../../dist/main/whatsapp/whatsapp.js");
const { MOTORES } = req("../../dist/main/whatsapp/whatsapp-motor.js");
const { capacidadesDe } = req("../../dist/main/whatsapp/whatsapp-capacidades.js");
const { HERMES_SELF_SH } = req("../../dist/main/whatsapp/whatsapp-hermes-core.js");
const { HERMES_GRUPOS_LISTAR_SH, lerListagemHermes } = req("../../dist/main/whatsapp/hermes-grupos-listar.js");
const { provedorHermes, uazapiDetalhe, UAZAPI_SEM_QR, UAZAPI_SEM_LISTAGEM } = req("../../dist/main/whatsapp/whatsapp-hermes-uazapi.js");

const TOKEN = "token-de-teste-0123456789";
const NUMERO = "5516999990000";

/** Servidor que faz de ponte e de UAZAPI; anota cada pedido (caminho e o header `token`). */
async function servidor({ provider = "uazapi", status = "connected", jid = `${NUMERO}:3@s.whatsapp.net`, owner = NUMERO, uazapiNoAr = true } = {}) {
  const pedidos = [];
  const s = http.createServer((q, r) => {
    pedidos.push({ url: q.url, token: q.headers.token ?? null });
    const json = (code, o) => { r.writeHead(code, { "Content-Type": "application/json" }); r.end(JSON.stringify(o)); };
    if (q.url === "/health") return json(200, { status, queueLength: 0, ...(provider === null ? {} : { provider }) });
    if (q.url === "/instance/status") {
      if (!uazapiNoAr) return json(500, { error: "fora do ar" });
      if (q.headers.token !== TOKEN) return json(401, { error: "instance info not found" });
      return json(200, { instance: { status, owner }, status: { connected: status === "connected", loggedIn: true, jid } });
    }
    return json(404, {});
  });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  return { porta: s.address().port, pedidos, fechar: () => new Promise((ok) => s.close(ok)) };
}

function maquina({ porta, uazapi = true, creds = null }) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "wa-uazapi-"));
  const bin = path.join(home, "bin-falso"); fs.mkdirSync(bin);
  const w = (p, txt, mode) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt); if (mode) fs.chmodSync(p, mode); };
  const anota = (nome) => w(path.join(bin, nome), `#!/bin/bash\necho "${nome} $*" >> "$HOME/chamadas.log"\nexit 0\n`, 0o755);
  // `timeout` não existe no macOS: o falso só roda o comando. O gateway (pm2/systemctl) só anota: nada pode pará-lo aqui.
  w(path.join(bin, "timeout"), "#!/bin/bash\nshift; exec \"$@\"\n", 0o755);
  w(path.join(bin, "hermes"), `#!/bin/bash\necho "hermes $*" >> "$HOME/chamadas.log"\n[ "$1" = "--version" ] && { echo "Hermes Agent v0.20.6 (2026.8.27)"; echo "Install directory: $HOME/hermes-agent"; }\nexit 0\n`, 0o755);
  anota("systemctl"); anota("pm2"); anota("journalctl");
  w(path.join(home, "hermes-agent/scripts/whatsapp-bridge/bridge.js"), "// bridge nativo\n");
  w(path.join(home, ".local/share/meu-bot/whatsapp-agente"), "hermes\n");
  // A porta também no registro do Hermes: sem PyYAML nem ruamel no Python da vez, é de lá que o status a lê.
  w(path.join(home, ".hermes/platforms/whatsapp/bridge_port"), `${porta}\n`);
  w(path.join(home, ".hermes/.env"), "WHATSAPP_ENABLED=true\nWHATSAPP_MODE=bot\nWHATSAPP_DM_POLICY=open\nWHATSAPP_ALLOWED_USERS=*\n");
  w(path.join(home, ".hermes/config.yaml"), uazapi
    ? `platforms:\n  whatsapp:\n    enabled: false\n    extra:\n      bridge_script: ${home}/uazapi-bridge/bridge.js\n      session_path: ${home}/.hermes/platforms/whatsapp-uazapi/session\n      bridge_port: ${porta}\n    typing_indicator: true\n`
    : `platforms:\n  whatsapp:\n    enabled: true\n    extra:\n      bridge_port: ${porta}\n`);
  if (uazapi) w(path.join(home, ".hermes/uazapi.env"), `UAZAPI_URL="http://127.0.0.1:${porta}/"\nUAZAPI_INSTANCE_TOKEN=${TOKEN}\nUAZAPI_WEBHOOK_SECRET=s\n`, 0o600);
  // O que a ponte da UAZAPI deixa na pasta da sessão nativa: só o mapa número↔LID (o gateway autoriza contatos por ele).
  w(path.join(home, ".hermes/whatsapp/session/lid-mapping-5511888887777.json"), "\"123\"");
  if (creds !== null) w(path.join(home, ".hermes/whatsapp/session/creds.json"), JSON.stringify({ me: { id: creds } }));
  return { home, bin };
}
/** Roda um script na "máquina" sem travar o laço de eventos (o servidor falso responde neste mesmo processo). */
function rodar(m, script) {
  return new Promise((ok) => {
    execFile("bash", ["-c", script], { env: { HOME: m.home, PATH: `${m.bin}:${path.dirname(process.execPath)}:/usr/bin:/bin` }, encoding: "utf8" }, (err, stdout, stderr) => {
      const kv = new Map();
      for (const line of stdout.split("\n")) { const i = line.indexOf("="); if (i > 0) kv.set(line.slice(0, i), line.slice(i + 1).trim()); }
      let chamadas = [];
      try { chamadas = fs.readFileSync(path.join(m.home, "chamadas.log"), "utf8").trim().split("\n").filter(Boolean); } catch { /* nenhuma */ }
      ok({ code: err === null ? 0 : err.code, stdout, stderr, kv, chamadas });
    });
  });
}
const paradas = (chamadas) => chamadas.filter((c) => /\b(stop|restart|start)\b/.test(c));
const ramo = (sh) => `export PATH=$HOME/.local/bin:$PATH\n${sh}\n`;

test("status: com a ponte da UAZAPI o número vem da instância (token só no header, da máquina) e fica em cache", async () => {
  const s = await servidor();
  try {
    const m = maquina({ porta: s.porta });
    const a = await rodar(m, STATUS_SCRIPT);
    assert.equal(a.kv.get("gateway"), "hermes", a.stdout + a.stderr);
    assert.equal(a.kv.get("provedor"), "uazapi");
    assert.equal(a.kv.get("me"), `${NUMERO}:3@s.whatsapp.net`);
    assert.ok(!a.stdout.includes(TOKEN), "o token não aparece na saída");
    const st = MOTORES.hermes.parseStatus("maquina", a.kv);
    assert.equal(st.number, NUMERO);
    assert.equal(st.provedor, "uazapi");
    assert.ok(st.connected && st.ready && !st.loggedOut);
    assert.match(st.agent, /UAZAPI/);
    const pedidosUazapi = () => s.pedidos.filter((p) => p.url === "/instance/status");
    assert.deepEqual(pedidosUazapi().map((p) => p.token), [TOKEN]);
    // Segunda consulta dentro dos 10 min: o número sai do cache, sem ir à UAZAPI de novo.
    const b = await rodar(m, STATUS_SCRIPT);
    assert.equal(b.kv.get("me"), `${NUMERO}:3@s.whatsapp.net`);
    assert.equal(pedidosUazapi().length, 1);
    // "Quem sou eu" (lista de conversas, dono) lê o que o status guardou, sem rede.
    const eu = await rodar(m, `echo "self=$(${HERMES_SELF_SH})"`);
    assert.equal(eu.kv.get("self"), `${NUMERO}:3@s.whatsapp.net`);
    // O uazapi.env mudou (outra instância): o cache cai e o status pergunta de novo.
    const futuro = new Date(Date.now() + 5000);
    fs.utimesSync(path.join(m.home, ".hermes/uazapi.env"), futuro, futuro);
    await rodar(m, STATUS_SCRIPT);
    assert.equal(pedidosUazapi().length, 2);
    assert.deepEqual(paradas(a.chamadas), [], "consultar o status não mexe no gateway");
  } finally { await s.fechar(); }
});

test("status: o jid como objeto (o formato da documentação) e, sem jid, o `owner` da instância", async () => {
  const s = await servidor({ jid: { user: NUMERO, agent: 0, device: 0, server: "s.whatsapp.net" } });
  try { assert.equal((await rodar(maquina({ porta: s.porta }), STATUS_SCRIPT)).kv.get("me"), `${NUMERO}@s.whatsapp.net`); } finally { await s.fechar(); }
  const d = await servidor({ status: "disconnected", jid: null });
  try {
    const r = await rodar(maquina({ porta: d.porta }), STATUS_SCRIPT);
    assert.equal(r.kv.get("me"), `${NUMERO}@s.whatsapp.net`);
    const st = MOTORES.hermes.parseStatus("maquina", r.kv);
    assert.ok(!st.connected && st.number === NUMERO);
    assert.match(st.detail, /desconectado na UAZAPI/);
  } finally { await d.fechar(); }
});

test("status: a UAZAPI fora do ar não derruba a consulta; vale o último número visto, ou nenhum", async () => {
  const s = await servidor({ uazapiNoAr: false });
  try {
    const m = maquina({ porta: s.porta });
    const a = await rodar(m, STATUS_SCRIPT);
    assert.equal(a.kv.get("provedor"), "uazapi");
    assert.equal(a.kv.get("me"), "");
    assert.equal(MOTORES.hermes.parseStatus("maquina", a.kv).number, null);
    // Um número visto antes, com o cache já vencido (mais de 10 min): a UAZAPI não responde e ele continua valendo.
    const cache = path.join(m.home, ".cache/meu-bot/uazapi-me");
    fs.mkdirSync(path.dirname(cache), { recursive: true }); fs.writeFileSync(cache, `${NUMERO}@s.whatsapp.net\n`);
    const velho = new Date(Date.now() - 3600_000); fs.utimesSync(cache, velho, velho);
    assert.equal((await rodar(m, STATUS_SCRIPT)).kv.get("me"), `${NUMERO}@s.whatsapp.net`);
  } finally { await s.fechar(); }
});

test("status: bridge nativo no ar não vira UAZAPI (nem com cache de antes), e o número é o do creds.json", async () => {
  const s = await servidor({ provider: null });
  try {
    const m = maquina({ porta: s.porta, uazapi: false, creds: "5521911112222:8@s.whatsapp.net" });
    const cache = path.join(m.home, ".cache/meu-bot/uazapi-me");
    fs.mkdirSync(path.dirname(cache), { recursive: true }); fs.writeFileSync(cache, `${NUMERO}@s.whatsapp.net\n`);
    const r = await rodar(m, STATUS_SCRIPT);
    assert.equal(r.kv.get("provedor"), "");
    assert.equal(r.kv.get("me"), "5521911112222:8@s.whatsapp.net");
    assert.ok(!fs.existsSync(cache), "o cache do número da UAZAPI não sobrevive numa máquina no bridge nativo");
    const st = MOTORES.hermes.parseStatus("maquina", r.kv);
    assert.equal(st.provedor, undefined);
    assert.equal(st.number, "5521911112222");
    assert.equal(s.pedidos.filter((p) => p.url === "/instance/status").length, 0);
    assert.equal((await rodar(m, `echo "self=$(${HERMES_SELF_SH})"`)).kv.get("self"), "5521911112222:8@s.whatsapp.net");
  } finally { await s.fechar(); }
});

test("status: com a ponte fora do ar o provedor vem do config.yaml, e o estado diz que a ponte não respondeu", async () => {
  const s = await servidor();
  const porta = s.porta; await s.fechar();
  const r = await rodar(maquina({ porta }), STATUS_SCRIPT);
  assert.equal(r.kv.get("provedor"), "uazapi");
  const st = MOTORES.hermes.parseStatus("maquina", r.kv);
  assert.ok(!st.connected && st.provedor === "uazapi");
  assert.match(st.detail, /ponte da UAZAPI não respondeu/);
});

test("parseStatus: a ponte da UAZAPI basta para `ready`, e o \"Logged out\" do log do bridge antigo não conta", () => {
  const kv = new Map(Object.entries({ bin: "/home/x/.local/bin/hermes", ver: "Hermes Agent v0.20.6", bridge: "0", health: JSON.stringify({ status: "connected", provider: "uazapi" }), provedor: "uazapi", me: `${NUMERO}@s.whatsapp.net`, loggedout: "3" }));
  const st = MOTORES.hermes.parseStatus("maquina", kv);
  assert.ok(st.ready && st.connected && !st.loggedOut);
  assert.equal(provedorHermes(new Map([["provedor", ""]])), null);
  assert.match(uazapiDetalhe("connecting"), /QR/);
  assert.match(uazapiDetalhe("hibernated"), /pausada/);
});

test("capacidades: pela UAZAPI o app não oferece QR nem \"Atualizar lista\"; o resto do Hermes vale igual", () => {
  const nativo = capacidadesDe("hermes", true, true, { pausaModo: "plugin" });
  const uazapi = capacidadesDe("hermes", true, true, { pausaModo: "plugin", provedor: "uazapi" });
  assert.ok(nativo.parear && nativo.gruposAtualizar);
  assert.ok(!uazapi.parear && !uazapi.gruposAtualizar);
  const { parear: _a, gruposAtualizar: _b, ...restoNativo } = nativo;
  const { parear: _c, gruposAtualizar: _d, ...restoUazapi } = uazapi;
  assert.deepEqual(restoUazapi, restoNativo);
  assert.ok(capacidadesDe("openclaw", true, true, { pausaModo: "plugin", provedor: "uazapi" }).parear, "o provedor é do Hermes e não vaza para o OpenClaw");
});

test("parear, desconectar e atualizar a lista de grupos recusam cedo numa máquina com UAZAPI, sem parar o gateway nem mexer na pasta da sessão", async () => {
  const s = await servidor();
  try {
    const m = maquina({ porta: s.porta });
    const sessao = path.join(m.home, ".hermes/whatsapp/session");
    const antes = fs.readdirSync(sessao);

    const par = await rodar(m, ramo(`RESET=1\n${MOTORES.hermes.pairSh}`));
    assert.equal(par.code, 2, par.stdout + par.stderr);
    assert.deepEqual(JSON.parse(par.stdout.trim().split("\n").pop()), { event: "error", error: UAZAPI_SEM_QR });

    const sair = await rodar(m, ramo(MOTORES.hermes.logoutSh));
    assert.match(sair.stdout, /^OUT=uazapi$/m);

    const grupos = await rodar(m, HERMES_GRUPOS_LISTAR_SH);
    assert.deepEqual(lerListagemHermes(grupos.stdout), { ok: false, erro: UAZAPI_SEM_LISTAGEM });

    assert.deepEqual(paradas(grupos.chamadas), [], "nenhum dos três parou ou religou o gateway");
    assert.deepEqual(fs.readdirSync(sessao), antes, "a pasta com o mapa número↔LID continua no lugar");
    assert.deepEqual(fs.readdirSync(path.dirname(sessao)).filter((n) => n.startsWith("session.loggedout-")), []);
  } finally { await s.fechar(); }
});

test("no bridge nativo o \"Desconectar\" continua guardando a sessão com o gateway parado", async () => {
  const s = await servidor({ provider: null });
  try {
    const m = maquina({ porta: s.porta, uazapi: false, creds: "5521911112222:8@s.whatsapp.net" });
    const sair = await rodar(m, ramo(MOTORES.hermes.logoutSh));
    assert.match(sair.stdout, /^OUT=hermes$/m);
    const pasta = path.join(m.home, ".hermes/whatsapp");
    assert.equal(fs.readdirSync(pasta).filter((n) => n.startsWith("session.loggedout-")).length, 1);
    assert.ok(paradas(sair.chamadas).length >= 2, "parou e religou o gateway");
  } finally { await s.fechar(); }
});
