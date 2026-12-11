// "Permitir suporte": o app conta por onde o suporte chega ao controle dele (POST/DELETE
// /conta/devices/:id/suporte-remoto) e só o admin lê (GET /admin/contas/:id/devices/:device/suporte-remoto), no
// handler do Worker contra um D1 local com as migrações.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);

test("suporte remoto: a pessoa liga e desliga, só o admin lê, o vencido não sai, e some com o device", async () => {
  const persist = mkdtempSync(join(tmpdir(), "conta-d1-"));
  const { getPlatformProxy } = req("wrangler");
  const px = await getPlatformProxy({ configPath: api + "/wrangler.toml", environment: "staging", persist: { path: persist } });
  try {
    const DB = px.env.DB;
    for (const f of readdirSync(api + "/migrations").sort()) {
      const sql = readFileSync(api + "/migrations/" + f, "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
      for (const st of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(st).run();
    }
    const worker = (await import("../dist/index.js")).default;
    const { assinarJwt } = await import("../dist/sessao-core.js");
    const HMAC = Buffer.from("k".repeat(32)).toString("base64");
    const env = { ...px.env, DB, GA_ID: "", SESSAO_HMAC_KEY: HMAC };
    const agora = new Date().toISOString(), antes = new Date(Date.now() - 9 * 86400000).toISOString();
    const J = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11", B = "1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22", ADM = "2d2f8e3f-8f3f-4d9f-9e77-2f8c5f3e4f33";
    for (const [id, email] of [[J, "jack@exemplo.com"], [B, "bia@exemplo.com"], [ADM, "adm@exemplo.com"]]) await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4)").bind(id, "uid-" + id, email, agora).run();
    await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('adm@exemplo.com', 'admin', ?1)").bind(agora).run();
    const PC = "a1b2c3d4e5f6", FILA = "c1b2c3d4e5f6", DA_BIA = "d1b2c3d4e5f6";
    for (const [conta, id, nome, plat, st] of [[J, PC, "DESKTOP-F4H90AI", "win32", "active"], [J, FILA, "outro", "win32", "pending"], [B, DA_BIA, "da-bia", "darwin", "active"]])
      await DB.prepare("INSERT INTO devices (conta_id, id, name, platform, status, first_seen, last_seen, apps) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7)").bind(conta, id, nome, plat, st, antes, JSON.stringify({ "meu-bot-staging": { version: "1.3.0-staging.8", lastSeen: antes } })).run();
    const s = Math.floor(Date.now() / 1000);
    const token = (sub, adm = null) => assinarJwt({ sub, sid: "s", dev: null, adm, iat: s, exp: s + 3600 }, HMAC);
    const tj = await token(J), tb = await token(B), ta = await token(ADM, "admin");
    const chamar = async (metodo, caminho, t, corpo) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { authorization: "Bearer " + t, ...(corpo === undefined ? {} : { "content-type": "application/json" }) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), env, { waitUntil() {} }); return { status: r.status, corpo: await r.json().catch(() => null) }; };
    const { SUPORTE_MAX_MS, validaSuporte } = await import("../dist/suporte-remoto-core.js");
    const daqui = (ms) => new Date(Date.now() + ms).toISOString();
    const tok = "T".repeat(43);
    const pedido = { app: "meu-bot-compartilhado", maquina: "box-c1", porta: 47123, token: tok, expiraEm: daqui(SUPORTE_MAX_MS) };
    const ler = async (t = ta, dev = PC, conta = J) => chamar("GET", `/admin/contas/${conta}/devices/${dev}/suporte-remoto`, t);

    // Formato: o que foge é recusado antes de tocar no banco.
    for (const [mudanca, erro] of [[{ porta: 22 }, "porta fora do formato"], [{ token: "curto" }, "token fora do formato"], [{ maquina: "a b" }, "máquina fora do formato"], [{ expiraEm: daqui(-1000) }, "prazo fora do formato"], [{ expiraEm: daqui(SUPORTE_MAX_MS + 3_600_000) }, "o suporte fica ligado no máximo 2 h"]])
      assert.deepEqual(validaSuporte({ ...pedido, ...mudanca }), { erro }, JSON.stringify(mudanca));
    assert.equal((await chamar("POST", `/conta/devices/${PC}/suporte-remoto`, tj, { ...pedido, porta: 80 })).status, 400);

    // Ninguém ligou: o admin lê vazio.
    assert.deepEqual((await ler()).corpo, { acessos: [] });
    // Device de outra conta e device na fila: recusados.
    assert.equal((await chamar("POST", `/conta/devices/${DA_BIA}/suporte-remoto`, tj, pedido)).status, 404);
    assert.equal((await chamar("POST", `/conta/devices/${FILA}/suporte-remoto`, tj, pedido)).status, 403);
    // Liga (mesmo com os dados de uso desligados: é um pedido da pessoa).
    assert.equal((await chamar("POST", `/conta/devices/${PC}/suporte-remoto`, tj, pedido)).status, 200);
    // Só o admin lê; a própria pessoa e outra conta não.
    assert.equal((await ler(tj)).status, 403);
    assert.equal((await ler(tb)).status, 403);
    const lido = (await ler()).corpo.acessos;
    assert.equal(lido.length, 1);
    assert.deepEqual({ ...lido[0], abertoEm: "x" }, { app: "meu-bot-compartilhado", maquina: "box-c1", porta: 47123, token: tok, abertoEm: "x", expiraEm: pedido.expiraEm });
    // A leitura fica na auditoria, com o ligar.
    const acoes = (await DB.prepare("SELECT acao FROM auditoria ORDER BY rowid").all()).results.map((r) => r.acao);
    assert.ok(acoes.includes("suporte-remoto.ligado") && acoes.includes("suporte-remoto.lido"), acoes.join(","));
    assert.equal(JSON.stringify(acoes).includes(tok), false);
    const auditTexto = JSON.stringify((await DB.prepare("SELECT * FROM auditoria").all()).results);
    assert.equal(auditTexto.includes(tok), false, "o token nunca vai para a auditoria");

    // Ligar de novo troca (um por app). Vencido não sai.
    await DB.prepare("UPDATE devices_suporte_remoto SET expira_em = ?1").bind(daqui(-1000)).run();
    assert.deepEqual((await ler()).corpo, { acessos: [] });
    assert.equal((await chamar("POST", `/conta/devices/${PC}/suporte-remoto`, tj, { ...pedido, porta: 47124 })).status, 200);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM devices_suporte_remoto").first()).n, 1);
    assert.equal((await ler()).corpo.acessos[0].porta, 47124);

    // Desligar: de outro app não mexe; do app, sai.
    assert.deepEqual((await chamar("DELETE", `/conta/devices/${PC}/suporte-remoto?app=meu-bot`, tj)).corpo, { ok: true, desligados: 0 });
    assert.deepEqual((await chamar("DELETE", `/conta/devices/${PC}/suporte-remoto?app=meu-bot-compartilhado`, tj)).corpo, { ok: true, desligados: 1 });
    assert.deepEqual((await ler()).corpo, { acessos: [] });

    // Some com o device.
    assert.equal((await chamar("POST", `/conta/devices/${PC}/suporte-remoto`, tj, pedido)).status, 200);
    assert.equal((await chamar("DELETE", `/conta/devices/${PC}`, tj)).status, 200);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM devices_suporte_remoto").first()).n, 0);
  } finally { await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
