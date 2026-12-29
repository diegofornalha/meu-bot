// "Acesso pela web": o passe, quem pode usar e a sala (Durable Object) de verdade, no workerd
// local, com o wrangler.toml do staging (createTestHarness): a configuração da sala é provada junto.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ADDON_ACESSO_WEB, Contador, PROTOCOLO, claimsDoPasse, doComputador, doNavegador, lerPasse, passeDoCabecalho, podeUsar, validaPedidoPasse } from "../dist/remoto/remoto-core.js";
import { assinarJwt, verificarJwt } from "../dist/sessao-core.js";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const { createTestHarness, unstable_readConfig } = req("wrangler");
const HMAC = Buffer.from("k".repeat(32)).toString("base64"), CONSOLE = "https://console-staging.agentesgrok.com", API = "https://conta-staging.agentesgrok.com";
const ANA = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11", BIA = "1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22", PRO = "2d2f8e3f-8f3f-4d9f-9e77-2f8c5f3e4f33", SUP = "3e3f9f4f-9f4f-4eaf-8f88-3f9d6f4f5f44";
const PC = { [ANA]: "a1b2c3d4e5f6", [BIA]: "b1b2c3d4e5f6", [PRO]: "c1b2c3d4e5f6", [SUP]: "d1b2c3d4e5f6" };
const FILA = "e1b2c3d4e5f6", APP = "meu-bot-staging";
let mf, DB, worker;
const s = () => Math.floor(Date.now() / 1000);
const token = (sub, dev = null) => assinarJwt({ sub, sid: "s", dev, adm: null, iat: s(), exp: s() + 3600 }, HMAC);
const chamar = async (metodo, caminho, t, corpo) => { const r = await mf.fetch(API + caminho, { method: metodo, headers: { authorization: "Bearer " + t, "content-type": "application/json" }, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }); return { status: r.status, corpo: await r.json() }; };
const pedir = async (quem, papel, device = PC[quem], app = APP) => chamar("POST", "/conta/remoto/passe", await token(quem, papel === "computador" ? device : null), { device, app, papel });
const abrir = async (passe, origin = CONSOLE) => mf.fetch(API + "/remoto/ws", { headers: { upgrade: "websocket", "sec-websocket-protocol": `${PROTOCOLO}, passe.${passe}`, ...(origin === null ? {} : { origin }) } });
/** Uma ponta conectada, com o que chegou nela e a espera pela próxima mensagem que casa. */
async function ponta(quem, papel, app = APP) {
  const p = await pedir(quem, papel, PC[quem], app); assert.equal(p.status, 200, JSON.stringify(p.corpo));
  const r = await abrir(p.corpo.passe, papel === "computador" ? null : CONSOLE); assert.equal(r.status, 101);
  const ws = r.webSocket, lidas = []; let fim = null; const olhos = new Set();
  ws.addEventListener("message", (e) => { lidas.push(e.data === "pong" ? "pong" : JSON.parse(e.data)); for (const o of [...olhos]) o(); });
  ws.addEventListener("close", (e) => { fim = e.code; for (const o of [...olhos]) o(); });
  ws.accept();
  const ate = (f) => new Promise((ok, nao) => { const t = setTimeout(() => { olhos.delete(ver); nao(new Error("não chegou; lidas: " + JSON.stringify(lidas) + " fim: " + fim)); }, 5000); const ver = () => { const v = f(); if (v !== undefined && v !== false && v !== null) { clearTimeout(t); olhos.delete(ver); ok(v); } }; olhos.add(ver); ver(); });
  return { ws, lidas, quando: (f) => ate(() => lidas.find(f)), fechou: () => ate(() => fim ?? lidas.find((m) => m.t === "fim")?.codigo), manda: (x) => ws.send(typeof x === "string" ? x : JSON.stringify(x)) };
}

before(async () => {
  // O simulador entrega tudo como http, e o Worker mandaria para https: daí o upstream_protocol.
  const c = unstable_readConfig({ config: join(api, "wrangler.toml"), env: "staging" });
  mf = createTestHarness({ workers: [{ config: { name: c.name, main: join(api, "dist", "index.js"), compatibility_date: c.compatibility_date, compatibility_flags: c.compatibility_flags, durable_objects: c.durable_objects, migrations: c.migrations, dev: { upstream_protocol: "https" },
    d1_databases: c.d1_databases.map((d) => ({ ...d, migrations_dir: join(api, "migrations") })), vars: { ...c.vars, ADMIN_BOOTSTRAP_EMAIL: "sup@exemplo.com", SESSAO_HMAC_KEY: HMAC } } }] });
  await mf.listen();
  worker = mf.getWorker();
  await worker.applyD1Migrations("DB");
  ({ DB } = await worker.getEnv());
  const agora = new Date().toISOString(), depois = new Date(Date.now() + 9 * 86400000).toISOString();
  for (const [id, email] of [[ANA, "ana@exemplo.com"], [BIA, "bia@exemplo.com"], [PRO, "pro@exemplo.com"], [SUP, "sup@exemplo.com"]]) {
    await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?1, ?2, 1, ?3, ?3)").bind(id, email, agora).run();
    await DB.prepare("INSERT INTO devices (conta_id, id, name, platform, status, first_seen, last_seen) VALUES (?1, ?2, 'mac', 'darwin', 'active', ?3, ?3)").bind(id, PC[id], agora).run();
  }
  await DB.prepare("INSERT INTO devices (conta_id, id, name, platform, status, first_seen, last_seen) VALUES (?1, ?2, 'mac', 'darwin', 'pending', ?3, ?3)").bind(ANA, FILA, agora).run();
  await DB.prepare("INSERT INTO licencas (conta_id, plan, status, member_since, expires_at, updated_at) VALUES (?1, 'pro', 'active', ?2, ?3, ?2)").bind(PRO, agora, depois).run();
  await DB.prepare("INSERT INTO addons_pagos (conta_id, produto, expires_at, assinatura_id, atualizado_em) VALUES (?1, ?2, ?3, 'subs_1', ?4)").bind(ANA, ADDON_ACESSO_WEB, depois, agora).run();
});
after(async () => { await mf?.close(); });

test("quem pode: super admin e o adicional em dia; o Pro sozinho, o vencido e os outros adicionais não", () => {
  const agora = Date.parse("2026-12-29T12:00:00Z"), l = (x) => ({ status: "active", expiresAt: null, produtos: [], ...x });
  assert.equal(podeUsar(l({}), true, agora), true);
  assert.equal(podeUsar(l({ produtos: [ADDON_ACESSO_WEB] }), false, agora), true);
  assert.equal(podeUsar(l({}), false, agora), false, "Pro sem o adicional");
  assert.equal(podeUsar(l({ produtos: ["meu-bot-statusline"] }), false, agora), false);
  assert.equal(podeUsar(l({ produtos: [ADDON_ACESSO_WEB], status: "expired" }), false, agora), false);
  assert.equal(podeUsar(l({ produtos: [ADDON_ACESSO_WEB], expiresAt: "2026-12-28T12:00:00Z" }), false, agora), false);
});
test("o passe e o token de acesso não se trocam, e os pacotes fora do formato são recusados", async () => {
  const jwt = await assinarJwt(claimsDoPasse({ conta: ANA, device: PC[ANA], app: APP, papel: "navegador", jti: "j" }, s()), HMAC);
  assert.equal(lerPasse(await verificarJwt(jwt, HMAC)).device, PC[ANA]);
  assert.equal(lerPasse(await verificarJwt(await token(ANA), HMAC)), null, "token de acesso não é passe");
  assert.equal((await chamar("GET", "/conta", jwt)).status, 401, "passe não é token de acesso");
  assert.equal(await verificarJwt(jwt, HMAC, s() + 61), null, "vence em 60 s");
  assert.equal(passeDoCabecalho(`${PROTOCOLO}, passe.${jwt}`), jwt);
  assert.equal(passeDoCabecalho(`passe.${jwt}`), null);
  assert.ok("erro" in validaPedidoPasse({ device: "../x", app: APP, papel: "navegador" }));
  assert.ok("erro" in validaPedidoPasse({ device: PC[ANA], app: APP, papel: "dono" }));
  assert.equal(doNavegador('{"d":"oi com espaço"}'), null);
  assert.deepEqual(doNavegador('{"d":"abc","para":"outro"}'), { d: "abc" }, "o navegador não escolhe destinatário");
  assert.equal(doComputador('{"para":"x","d":"abc"}'), null);
  const c = new Contador(2); assert.deepEqual([c.cabe(0), c.cabe(1), c.cabe(2), c.cabe(60_000)], [true, true, false, true]);
});
test("a rota do passe: só o próprio computador, da própria conta, liberado e com o adicional", async () => {
  assert.equal((await pedir(ANA, "navegador")).status, 200);
  assert.equal((await pedir(SUP, "navegador")).status, 200, "super admin sem o adicional");
  assert.equal((await pedir(PRO, "navegador")).status, 403, "o Pro não inclui");
  assert.equal((await pedir(BIA, "navegador")).status, 403, "sem o adicional");
  assert.equal((await pedir(ANA, "navegador", PC[BIA])).status, 403, "computador de outra conta");
  assert.equal((await pedir(ANA, "navegador", FILA)).status, 403, "computador ainda pendente");
  assert.equal((await chamar("POST", "/conta/remoto/passe", await token(ANA), { device: PC[ANA], app: APP, papel: "computador" })).status, 403, "sessão do console não vira computador");
});
test("a conexão: passe de uso único, origem conferida, e sem passe não entra", async () => {
  const { passe } = (await pedir(ANA, "navegador")).corpo;
  assert.equal((await abrir(passe, "https://outro.site")).status, 403);
  assert.equal((await abrir(passe, null)).status, 403);
  assert.equal((await abrir("a.b.cccccccccccccccccccccccc")).status, 401);
  assert.equal((await mf.fetch(API + "/remoto/ws")).status, 426);
  const r = await abrir(passe); assert.equal(r.status, 101); assert.equal(r.headers.get("sec-websocket-protocol"), PROTOCOLO);
  r.webSocket.accept(); r.webSocket.close();
  assert.equal((await abrir(passe)).status, 401, "o mesmo passe não abre duas vezes");
});
test("a sala repassa entre o navegador e o computador, separa os apps e avisa quem entra e sai", async () => {
  const nav = await ponta(ANA, "navegador");
  assert.equal((await nav.quando((m) => m.t === "estado")).computador, false);
  const pc = await ponta(ANA, "computador"), outroApp = await ponta(ANA, "computador", "meu-bot");
  await nav.quando((m) => m.t === "estado" && m.computador);
  const { de } = await pc.quando((m) => m.t === "entrou");
  nav.manda({ d: "ida" }); assert.deepEqual(await pc.quando((m) => m.t === "m"), { t: "m", de, d: "ida" });
  pc.manda({ para: de, d: "volta" }); assert.deepEqual(await nav.quando((m) => m.t === "m"), { t: "m", d: "volta" });
  outroApp.manda({ para: de, d: "intruso" }); outroApp.manda("ping"); await outroApp.quando((m) => m === "pong");
  assert.equal(nav.lidas.some((m) => m.d === "intruso"), false, "outro app não alcança este navegador");
  assert.equal(outroApp.lidas.some((m) => m.t === "m" || m.t === "entrou"), false);
  // Com a sala dormindo (hibernação), as conexões ficam e a mensagem seguinte chega do mesmo jeito.
  const sala = { name: `${ANA}:${PC[ANA]}` };
  await worker.evictDurableObject("REMOTO", { ...sala, webSockets: "hibernate" });
  nav.manda({ d: "segredo-da-conversa" }); assert.equal((await pc.quando((m) => m.d === "segredo-da-conversa")).de, de);
  const guardado = JSON.stringify(await (await worker.getDurableObjectStorage("REMOTO", sala)).exec("SELECT key, CAST(value AS TEXT) AS v FROM _cf_KV").catch((e) => String(e)));
  assert.ok(!guardado.includes("segredo-da-conversa") && !JSON.stringify(mf.getLogs()).includes("segredo-da-conversa"), "nada da conversa fica guardado nem no log");
  // A conexão nova do mesmo app toma o lugar da antiga, sem o navegador ver o computador cair.
  const pc2 = await ponta(ANA, "computador"); assert.equal(await pc.fechou(), 4000);
  await pc2.quando((m) => m.t === "entrou" && m.de === de);
  pc2.manda({ fechar: de }); assert.equal(await nav.fechou(), 4003, "remover o acesso derruba o navegador na hora");
  await pc2.quando((m) => m.t === "saiu" && m.de === de);
  const nav2 = await ponta(ANA, "navegador"); pc2.ws.close(1000, "");
  assert.equal(typeof (await nav2.quando((m) => m.t === "estado" && !m.computador)).vistoEm, "number");
  nav2.ws.close(); outroApp.ws.close();
});
test("pacote fora do formato, grande demais ou em excesso derruba só quem mandou", async () => {
  const pc = await ponta(SUP, "computador");
  const torto = await ponta(SUP, "navegador"); torto.manda("isto não é json"); assert.equal(await torto.fechou(), 4009);
  const gordo = await ponta(SUP, "navegador"); gordo.manda({ d: "a".repeat(70_000) }); assert.equal(await gordo.fechou(), 4009);
  const afoito = await ponta(SUP, "navegador"); for (let i = 0; i < 121; i++) afoito.manda({ d: "a" }); assert.equal(await afoito.fechou(), 4008);
  pc.manda("ping"); await pc.quando((m) => m === "pong"); pc.ws.close();
});
test("a lista de computadores: só os que já ligaram o acesso, com o estado; sem o adicional, nada", async () => {
  const lista = async (q) => chamar("GET", "/conta/remoto/computadores", await token(q));
  assert.deepEqual((await lista(PRO)).corpo, { liberado: false, computadores: [] }); assert.equal((await chamar("GET", "/conta/remoto/computadores", "x")).status, 401);
  const c0 = (await lista(ANA)).corpo.computadores; assert.deepEqual(c0.map((c) => [c.device, c.nome, c.apps.map((a) => a.app), c.apps.some((a) => a.noAr)]), [[PC[ANA], "mac", ["meu-bot", APP], false]]); assert.equal(typeof c0[0].apps[1].vistoEm, "number");
  const pc = await ponta(ANA, "computador"); assert.deepEqual((await lista(ANA)).corpo.computadores[0].apps[1], { app: APP, noAr: true, vistoEm: null }); pc.ws.close(1000, "");
});
test("a auditoria: só o próprio computador conta, só ações da lista e sem conversa", async () => {
  const manda = async (dev, x) => (await chamar("POST", "/conta/remoto/registro", await token(ANA, dev), { device: PC[ANA], app: APP, acao: "navegador-aprovado", navegador: "Safari no iPhone", ...x })).status;
  assert.equal(await manda(PC[ANA], {}), 200); assert.equal(await manda(null, {}), 403); assert.equal(await manda(PC[ANA], { acao: "mensagem" }), 400); assert.equal(await manda(PC[ANA], { navegador: "<script>" }), 400);
  const r = await DB.prepare("SELECT * FROM auditoria WHERE conta_id = ?1").bind(ANA).all(); const linha = r.results.map((x) => JSON.stringify(x)).filter((x) => x.includes("acesso-web.")); assert.equal(linha.length, 1); assert.match(linha[0], /navegador-aprovado.*Safari no iPhone/);
});
test("a página /remoto tem regra própria: sem Analytics, sem imagem de fora, e fala só com a nossa API", async () => {
  const { default: w } = await import("../dist/index.js"), pedidos = [];
  const env = { API_ORIGIN: API, AUTH_ORIGIN: "https://auth-staging.agentesgrok.com", CONSOLE_ORIGIN: CONSOLE, SITE_ORIGIN: "https://site-staging.agentesgrok.com", CANAL: "staging", GA_ID: "G-ABCDEF1234", ASSETS: { fetch: async (r) => { pedidos.push(new URL(r.url).pathname); return new Response("ok"); } } };
  const csp = async (c) => (await w.fetch(new Request(CONSOLE + c), env, { waitUntil() {} })).headers.get("content-security-policy");
  const r = await csp("/remoto"); assert.match(r, /default-src 'none'/); assert.ok(r.includes(`connect-src ${API} wss://conta-staging.agentesgrok.com;`)); assert.match(r, /img-src 'self' data:;/); assert.doesNotMatch(r, /google/);
  assert.equal(await csp("/remoto/remoto.js"), r); assert.match(await csp("/account/overview"), /google/); await csp("/remotos"); assert.equal(await csp("/remoto/0b1c2d3e-aaaa-4bbb-8ccc-1234567890ab"), r, "o link de uma conversa abre a mesma página");
  assert.deepEqual(pedidos, ["/remoto/index.html", "/remoto/remoto.js", "/console/index.html", "/console/index.html", "/remoto/index.html"]);
});
test("no máximo cinco navegadores; tirar o computador da conta derruba todos", async () => {
  const pc = await ponta(ANA, "computador"), navs = []; for (let i = 0; i < 5; i++) navs.push(await ponta(ANA, "navegador"));
  const { passe } = (await pedir(ANA, "navegador")).corpo; assert.equal((await abrir(passe)).status, 429);
  navs.pop().ws.close(1000, ""); await pc.quando((m) => m.t === "saiu"); const r = await abrir(passe); assert.equal(r.status, 101, "sala cheia não gasta o passe"); r.webSocket.accept();
  assert.equal((await chamar("DELETE", `/conta/devices/${PC[ANA]}`, await token(ANA))).status, 200);
  assert.equal(await pc.fechou(), 4003); for (const n of navs) assert.equal(await n.fechou(), 4003);
  assert.equal((await pedir(ANA, "navegador")).status, 403);
});
test("a conferência de tempos em tempos: assinatura vencida fecha tudo; em dia, só os passes velhos saem", async () => {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const { SalaRemota } = await import("../dist/remoto/sala.js");
  const montar = () => {
    const fechadas = [], guardado = new Map([["passe:velho", 1], ["passe:novo", s() + 60]]); let alarme = null;
    const p = { id: "1", papel: "computador", app: APP, conta: BIA, device: PC[BIA], desde: Date.now() };
    const ws = { readyState: WebSocket.OPEN, deserializeAttachment: () => p, send() {}, close: (c) => fechadas.push(c) };
    const storage = { list: async () => new Map(guardado), delete: async (ks) => { for (const k of ks) guardado.delete(k); }, setAlarm: async (t) => { alarme = t; } };
    return { fechadas, guardado, alarme: () => alarme, sala: new SalaRemota({ setWebSocketAutoResponse() {}, getWebSockets: () => [ws], storage }, { DB, ADMIN_BOOTSTRAP_EMAIL: "sup@exemplo.com", ABACATEPAY_ADDONS: "" }) };
  };
  const gravar = (ate) => DB.prepare("INSERT INTO addons_pagos (conta_id, produto, expires_at, assinatura_id, atualizado_em) VALUES (?1, ?2, ?3, 'subs_2', ?3) ON CONFLICT(conta_id, produto) DO UPDATE SET expires_at = ?3").bind(BIA, ADDON_ACESSO_WEB, new Date(Date.now() + ate).toISOString()).run();
  await gravar(3_600_000); const bom = montar(); await bom.sala.alarm();
  assert.deepEqual([bom.fechadas, [...bom.guardado.keys()], bom.alarme() > Date.now()], [[], ["passe:novo"], true]);
  await gravar(-1000); const mau = montar(); await mau.sala.alarm();
  assert.deepEqual([mau.fechadas, mau.alarme()], [[4003], null]);
});
