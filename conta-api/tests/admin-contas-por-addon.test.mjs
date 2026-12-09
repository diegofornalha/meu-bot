// A contagem "quantas contas têm o Compartilhado" dos totais do admin, de ponta a ponta: o handler do Worker chamado
// direto, contra um D1 local (miniflare) com as migrações do repositório. Conta quem tem por pagamento em dia, por
// cortesia válida ou por concessão do admin; o super admin fica de fora; a busca não muda o total; e o config.js do
// console entrega os nomes e os selos de que a tela depende.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const CCC = "meu-bot-compartilhado";

test("totais do admin: contas com o Compartilhado (pago, cortesia ou concessão), sem o super admin e sem depender da busca", async () => {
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
    // O Compartilhado à venda neste ambiente de teste, como vai ficar depois de entrar no catálogo.
    const ADDONS = `{"${CCC}":{"produto":"prod_ccc1","centavos":24900,"rotulo":"Claude Code Compartilhado"}}`;
    const env = { ...px.env, DB, SESSAO_HMAC_KEY: HMAC, ADMIN_BOOTSTRAP_EMAIL: "ninguem@exemplo.com", ABACATEPAY_KEY: "abc_dev_x", ABACATEPAY_WEBHOOK_SECRET: "s".repeat(40), ABACATEPAY_ADDONS: ADDONS };
    const agora = new Date().toISOString(), futuro = "2099-01-01T00:00:00.000Z", passado = "2020-01-01T00:00:00.000Z";
    const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;
    // conta, plano, status, concedidos (produtos gravados pelo admin)
    const contas = [
      ["super", "pro", "active", [CCC]],    // 0: super admin, com o add-on na própria licença: fora da contagem
      ["admin", "pro", "active", []],       // 1: admin comum, sem o add-on
      ["pagou", "free", "free", []],        // 2: Free + Compartilhado pago em dia
      ["propagou", "pro", "active", []],    // 3: Pro + Compartilhado pago em dia
      ["cortesia", "free", "free", []],     // 4: cortesia válida
      ["concedido", "pro", "active", [CCC]], // 5: o admin concedeu na licença
      ["venceu", "free", "free", []],       // 6: pagou, e o prazo passou
      ["encerrada", "free", "free", []],    // 7: cortesia encerrada
      ["nada", "pro", "active", []],        // 8: Pro sem o add-on
    ];
    for (const [i, [nome, plan, status, produtos]] of contas.entries()) {
      await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4)").bind(id(i), "uid-" + i, `${nome}@exemplo.com`, agora).run();
      await DB.prepare("INSERT INTO licencas (conta_id, plan, status, interval, member_since, expires_at, device_limit, produtos, updated_at, updated_by) VALUES (?1, ?2, ?3, NULL, ?4, ?5, 2, ?6, ?4, 'system')").bind(id(i), plan, status, agora, plan === "pro" ? futuro : null, JSON.stringify(produtos)).run();
    }
    await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('super@exemplo.com', 'super', ?1), ('admin@exemplo.com', 'admin', ?1)").bind(agora).run();
    for (const [i, ate] of [[2, futuro], [3, futuro], [6, passado]]) await DB.prepare("INSERT INTO addons_pagos (conta_id, produto, assinatura_id, expires_at, atualizado_em) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id(i), CCC, "subs_" + i, ate, agora).run();
    for (const [i, encerrada] of [[4, null], [7, agora]]) await DB.prepare("INSERT INTO cortesias (id, conta_id, tipo, produto, org_id, quantidade, inicio, fim, motivo, por, encerrada_em) VALUES (?1, ?2, 'addon', ?3, NULL, 1, ?4, ?5, 'teste', 'super@exemplo.com', ?6)").bind("cort-" + i, id(i), CCC, agora, futuro, encerrada).run();

    const s = Math.floor(Date.now() / 1000);
    const tok = async (sub, adm = null) => assinarJwt({ sub, sid: "s", dev: null, adm, iat: s, exp: s + 3600 }, HMAC);
    const visao = async (t, busca = "") => { const r = await worker.fetch(new Request("https://api.local/admin/visao" + (busca ? `?busca=${busca}` : ""), { headers: { authorization: "Bearer " + t } }), env, { waitUntil() {} }); return { status: r.status, corpo: await r.json() }; };

    const doSuper = await visao(await tok(id(0), "super"));
    assert.equal(doSuper.status, 200);
    assert.equal(doSuper.corpo.totais.contas, 9);
    assert.deepEqual(doSuper.corpo.totais.porAddon, { [CCC]: 4 }, "pagou, propagou, cortesia e concedido; o super e os vencidos ficam de fora");
    assert.ok(doSuper.corpo.contas.find((c) => c.email === "super@exemplo.com").licencaGravada.produtos.includes(CCC), "o super tem o add-on na licença, e mesmo assim não entra na contagem");
    // O admin comum também vê a contagem (os cartões de receita é que são só do super).
    const doAdmin = await visao(await tok(id(1), "admin"));
    assert.deepEqual(doAdmin.corpo.totais.porAddon, { [CCC]: 4 });
    assert.equal(doAdmin.corpo.vendas, null);
    // Com a busca, a lista encolhe e o total continua sendo de todas as contas.
    const buscado = await visao(await tok(id(0), "super"), "nada");
    assert.equal(buscado.corpo.contas.length, 1);
    assert.deepEqual(buscado.corpo.totais.porAddon, { [CCC]: 4 });
    // Conta comum não lê a visão do admin.
    assert.equal((await visao(await tok(id(8)))).status, 403);

    // O config.js do console: o nome de cada app (mesmo o que não está à venda aqui) e os selos de plano.
    const PREFIXO = "window.MEU_BOT_CONTA = ";
    const cfgDe = async (e) => { const t = (await (await worker.fetch(new Request(`${e.CONSOLE_ORIGIN}/config.js`), e, { waitUntil() {} })).text()).trim(); assert.ok(t.startsWith(PREFIXO), t.slice(0, 40)); return JSON.parse(t.slice(PREFIXO.length).replace(/;\s*$/, "")); };
    for (const e of [env, { ...env, ABACATEPAY_ADDONS: "" }]) {
      const cfg = await cfgDe(e);
      assert.deepEqual(JSON.parse(cfg.selosDePlano), { [CCC]: "Compartilhado" });
      assert.equal(JSON.parse(cfg.nomesDosApps)[CCC], "Claude Code Compartilhado", "vale mesmo sem o add-on no catálogo do ambiente");
    }
  } finally { await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
