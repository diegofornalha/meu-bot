// O app conta como o computador está (POST /conta/devices/:id/diagnostico) e o admin lê (visão e
// GET /admin/contas/:id/devices/:device/diagnostico), no handler do Worker contra um D1 local com as migrações.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);

test("diagnóstico do device: grava o último de cada app, marca o device como visto, respeita os dados de uso e some com o device", async () => {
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
    const diag = { v: 1, app: "meu-bot-staging", versao: "1.3.0-staging.10", commit: "abc1234", origem: "release", plataforma: "win32", arch: "x64", so: "10.0.26100", empacotado: true, wsl: { estado: "sem-sshd", texto: "Falta preparar o Ubuntu", preparo: { ok: false, estado: "sem-sshd", erro: "apt-get falhou", em: agora, log: ["baixando", "apt-get falhou"] } }, atualizacao: null, erros: ["erro um", "erro dois"] };
    const doJack = async () => (await chamar("GET", "/admin/visao", ta)).corpo.contas.find((c) => c.id === J).devices.find((d) => d.id === PC);

    assert.equal((await doJack()).diagnostico, null, "antes de qualquer envio");
    assert.equal((await chamar("POST", `/conta/devices/${PC}/diagnostico`, tj, { v: 1 })).status, 400, "corpo fora do formato");
    assert.equal((await chamar("POST", `/conta/devices/${DA_BIA}/diagnostico`, tj, diag)).status, 404, "o computador da Bia não recebe pelo login do Jack");
    assert.equal((await chamar("POST", `/conta/devices/${FILA}/diagnostico`, tj, diag)).status, 403, "device ainda pendente");
    assert.deepEqual(await chamar("POST", `/conta/devices/${PC}/diagnostico`, tj, diag), { status: 200, corpo: { ok: true } });

    const d = await doJack();
    assert.deepEqual({ ...d.diagnostico, em: "x" }, { em: "x", app: "meu-bot-staging", versao: "1.3.0-staging.10", wsl: "sem-sshd", preparoOk: false, erros: 2 });
    assert.equal(d.apps["meu-bot-staging"].version, "1.3.0-staging.10", "a versão do app acompanha o diagnóstico");
    assert.ok(d.lastSeen > antes, "visto agora, não na data do login");
    assert.equal((await chamar("GET", "/admin/visao", ta)).corpo.contas.find((c) => c.id === B).devices[0].diagnostico, null);

    // O corpo inteiro: só admin; um por app, e o segundo envio do mesmo app troca o primeiro.
    assert.equal((await chamar("GET", `/admin/contas/${J}/devices/${PC}/diagnostico`, tj)).status, 403);
    await chamar("POST", `/conta/devices/${PC}/diagnostico`, tj, { ...diag, wsl: { estado: "pronto", texto: "", preparo: { ok: true, estado: "pronto", erro: null, em: agora, log: [] } }, erros: [] });
    const lido = await chamar("GET", `/admin/contas/${J}/devices/${PC}/diagnostico`, ta);
    assert.equal(lido.status, 200);
    assert.equal(lido.corpo.diagnosticos.length, 1);
    assert.deepEqual([lido.corpo.diagnosticos[0].app, lido.corpo.diagnosticos[0].corpo.wsl.estado, lido.corpo.diagnosticos[0].corpo.erros], ["meu-bot-staging", "pronto", []]);
    assert.deepEqual({ ...(await doJack()).diagnostico, em: "x" }, { em: "x", app: "meu-bot-staging", versao: "1.3.0-staging.10", wsl: "pronto", preparoOk: true, erros: 0 });

    // Dados de uso desligados: 204 e nada gravado; desligar apaga o que havia.
    await DB.prepare("UPDATE contas SET dados_uso = 0 WHERE id = ?1").bind(B).run();
    const r = await worker.fetch(new Request(`https://api.local/conta/devices/${DA_BIA}/diagnostico`, { method: "POST", headers: { authorization: "Bearer " + tb, "content-type": "application/json" }, body: JSON.stringify({ ...diag, plataforma: "darwin", wsl: null }) }), env, { waitUntil() {} });
    assert.equal(r.status, 204);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM devices_diagnostico WHERE conta_id = ?1").bind(B).first()).n, 0);
    assert.equal((await chamar("PATCH", "/conta", tj, { dadosUso: false })).status, 200);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM devices_diagnostico").first()).n, 0, "desligar os dados de uso leva o diagnóstico");

    // Remover o device leva o diagnóstico dele.
    assert.equal((await chamar("PATCH", "/conta", tj, { dadosUso: true })).status, 200);
    assert.equal((await chamar("POST", `/conta/devices/${PC}/diagnostico`, tj, diag)).status, 200);
    assert.equal((await chamar("DELETE", `/conta/devices/${PC}`, tj)).status, 200);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM devices_diagnostico").first()).n, 0);

    // Limite por minuto: 6 por conta. A janela é o minuto do relógio: se as chamadas atravessam a virada, o contador
    // recomeça no meio (o teste falhava assim, com 404 no lugar de 429). Por isso chama até dar 429, com folga para
    // duas janelas, e confere que ele veio.
    const vistos = []; for (let i = 0; i < 16 && !vistos.includes(429); i++) vistos.push((await chamar("POST", `/conta/devices/${PC}/diagnostico`, tj, diag)).status);
    assert.ok(vistos.includes(429), `sem 429 em ${vistos.length} chamadas: ${vistos.join(",")}`);
  } finally { await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
