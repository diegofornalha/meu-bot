// Recados do meu-bot pelas rotas (src/rotas/recados.ts), no handler do Worker contra um D1 local com as migrações:
// o admin manda para uma conta, o super para um segmento, o app busca, dispensa e clica, e o admin vê as contagens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);

test("recados: conta, segmento, busca do app, dispensar, clicar, cancelar e a trava do segmento", async () => {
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
    const agora = new Date().toISOString(), ontem = new Date(Date.now() - 86400000).toISOString();
    const RAPHA = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11", BIA = "1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22", ADM = "2d2f8e3f-8f3f-4d9f-9e77-2f8c5f3e4f33", SUP = "3e3f9f4f-9f4f-4eaf-af88-3f9d6f4f5f44";
    for (const [id, email] of [[RAPHA, "rapha@exemplo.com"], [BIA, "bia@exemplo.com"], [ADM, "adm@exemplo.com"], [SUP, "sup@exemplo.com"]]) await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4)").bind(id, "uid-" + id, email, agora).run();
    // Rapha e Bia: teste vencido ontem, sem Pro. Os admins têm Pro.
    for (const id of [RAPHA, BIA]) await DB.prepare("INSERT INTO licencas (conta_id, plan, status, member_since, trial_end, updated_at) VALUES (?1, 'pro', 'trialing', ?2, ?3, ?2)").bind(id, agora, ontem).run();
    for (const id of [ADM, SUP]) await DB.prepare("INSERT INTO licencas (conta_id, plan, status, member_since, updated_at) VALUES (?1, 'pro', 'active', ?2, ?2)").bind(id, agora).run();
    await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('adm@exemplo.com', 'admin', ?1), ('sup@exemplo.com', 'super', ?1)").bind(agora).run();
    // O Rapha tem um computador cujo diagnóstico tem o erro do backend ausente.
    await DB.prepare("INSERT INTO devices (conta_id, id, name, platform, status, first_seen, last_seen, apps) VALUES (?1, 'a1b2c3d4e5f6', 'mac', 'darwin', 'active', ?2, ?2, ?3)").bind(RAPHA, agora, JSON.stringify({ "meu-bot": { version: "1.14.0", lastSeen: agora } })).run();
    await DB.prepare("INSERT INTO devices_diagnostico (conta_id, device_id, app, recebido_em, versao, erros, corpo) VALUES (?1, 'a1b2c3d4e5f6', 'meu-bot', ?2, '1.14.0', 2, ?3)").bind(RAPHA, agora, JSON.stringify({ erros: ["[servidor-renato] túnel sem resposta (1ª vez): VM inacessível pelo SSH após 3 tentativas. Falha ao ler a chave do backend (2): ; nova tentativa"] })).run();

    const s = Math.floor(Date.now() / 1000);
    const token = (sub, adm = null) => assinarJwt({ sub, sid: "s", dev: null, adm, iat: s, exp: s + 3600 }, HMAC);
    const tr = await token(RAPHA), tb = await token(BIA), ta = await token(ADM, "admin"), ts = await token(SUP, "super");
    const chamar = async (metodo, caminho, t, corpo) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { authorization: "Bearer " + t, ...(corpo === undefined ? {} : { "content-type": "application/json" }) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), env, { waitUntil() {} }); return { status: r.status, corpo: await r.json().catch(() => null) }; };

    // Para uma conta: admin pode; pessoa comum não.
    const corpo = { texto: "Oi, Raphael! Sua máquina está sem o backend.", botao: { rotulo: "Falar no WhatsApp", url: "https://wa.me/5521923670743" }, alvo: { tipo: "conta", conta: RAPHA } };
    assert.equal((await chamar("POST", "/admin/recados", tb, corpo)).status, 403);
    assert.equal((await chamar("POST", "/admin/recados", ta, { ...corpo, botao: { rotulo: "x", url: "http://inseguro.com" } })).status, 400);
    const enviado = await chamar("POST", "/admin/recados", ta, corpo);
    assert.equal(enviado.status, 200);
    assert.equal(enviado.corpo.contas, 1);
    const id = enviado.corpo.id;

    // O app do Rapha busca; o da Bia não vê nada.
    const lidos = await chamar("GET", "/conta/recados", tr);
    assert.equal(lidos.status, 200);
    assert.deepEqual(lidos.corpo.recados.map((r) => [r.id, r.texto, r.botao.url]), [[id, corpo.texto, "https://wa.me/5521923670743"]]);
    assert.deepEqual((await chamar("GET", "/conta/recados", tb)).corpo.recados, []);
    assert.equal((await chamar("POST", `/conta/recados/${id}/clicado`, tb)).status, 404, "a Bia não marca o recado do Rapha");
    assert.equal((await chamar("POST", `/conta/recados/${id}/clicado`, tr)).status, 200);
    assert.equal((await chamar("POST", `/conta/recados/${id}/dispensado`, tr)).status, 200);
    assert.deepEqual((await chamar("GET", "/conta/recados", tr)).corpo.recados, [], "dispensado não volta");

    const lista = await chamar("GET", "/admin/recados", ta);
    const r1 = lista.corpo.recados.find((r) => r.id === id);
    assert.deepEqual([r1.contas, r1.entregues, r1.clicados, r1.dispensados, r1.alvo.email], [1, 1, 1, 1, "rapha@exemplo.com"]);
    assert.equal((await chamar("GET", `/admin/recados?conta=${BIA}`, ta)).corpo.recados.length, 0, "filtrado pela conta");

    // Segmento: só super. A Bia recusou ofertas.
    assert.equal((await chamar("PATCH", "/conta", tb, { recadosOfertas: false })).corpo.recadosOfertas, false);
    const seg = { texto: "Seu teste acabou: que tal uma call de demonstração?", alvo: { tipo: "segmento", segmento: "teste-vencido-sem-pro" } };
    assert.equal((await chamar("POST", "/admin/recados", ta, seg)).status, 403, "admin não manda para segmento");
    assert.equal((await chamar("GET", "/admin/recados/previa?segmento=teste-vencido-sem-pro", ta)).status, 403);
    const previa = await chamar("GET", "/admin/recados/previa?segmento=teste-vencido-sem-pro", ts);
    assert.deepEqual([previa.corpo.recebem, previa.corpo.noSegmento, previa.corpo.recusaram, previa.corpo.travadas], [1, 2, 1, 0]);
    assert.equal((await chamar("GET", "/admin/recados/previa?segmento=sem-backend", ts)).corpo.recebem, 1, "o diagnóstico do Rapha tem o erro do backend");
    assert.equal((await chamar("GET", "/admin/recados/previa?segmento=app-antigo&versao=1.15.0", ts)).corpo.recebem, 1);
    const segEnviado = await chamar("POST", "/admin/recados", ts, seg);
    assert.equal(segEnviado.corpo.contas, 1);
    assert.equal((await chamar("GET", "/conta/recados", tr)).corpo.recados.length, 1);
    assert.deepEqual((await chamar("GET", "/conta/recados", tb)).corpo.recados, [], "quem recusou não recebe");

    // A trava de 7 dias: o segundo segmento não pega o Rapha.
    assert.equal((await chamar("GET", "/admin/recados/previa?segmento=teste-vencido-sem-pro", ts)).corpo.travadas, 1);
    assert.equal((await chamar("POST", "/admin/recados", ts, seg)).status, 409);

    // Cancelar: admin não cancela o de segmento; o super cancela e ele some do app.
    assert.equal((await chamar("POST", `/admin/recados/${segEnviado.corpo.id}/cancelar`, ta)).status, 403);
    assert.equal((await chamar("POST", `/admin/recados/${segEnviado.corpo.id}/cancelar`, ts)).status, 200);
    assert.deepEqual((await chamar("GET", "/conta/recados", tr)).corpo.recados, []);

    // Erro e depois um diagnóstico limpo do mesmo app: o novo substitui o antigo (um por device e app) e a conta sai
    // do sem-backend.
    assert.equal((await chamar("GET", "/admin/recados/previa?segmento=sem-backend", ts)).corpo.noSegmento, 1);
    const limpo = { v: 1, app: "meu-bot", versao: "1.14.0", commit: "abc1234", origem: "release", plataforma: "darwin", arch: "arm64", so: "22.5.0", empacotado: true, wsl: null, atualizacao: null, erros: [] };
    assert.equal((await chamar("POST", "/conta/devices/a1b2c3d4e5f6/diagnostico", tr, limpo)).status, 200);
    assert.equal((await chamar("GET", "/admin/recados/previa?segmento=sem-backend", ts)).corpo.noSegmento, 0, "instalou o backend: sai do segmento");
  } finally {
    await px.dispose();
    rmSync(persist, { recursive: true, force: true });
  }
});
