// Os avisos do fim da cortesia paga (src/cortesia-paga-aviso-core.ts): as regras puras e, de ponta a ponta, o recado
// que nasce em GET /conta/recados (D1 local com as migrações e o handler do Worker), na véspera e depois do fim.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AVISO_FIM_DIAS, AVISO_POR, momentoDoAviso, precoNoBotao, quandoEmBrasilia, recadoDoAviso } from "../dist/cortesia-paga-aviso-core.js";
import { RECADO_ROTULO_MAX, RECADO_TEXTO_MAX, urlDoBotaoValida } from "../dist/recados-core.js";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const HORA = 3600000, DIA = 24 * HORA, CCC = "meu-bot-compartilhado";

test("momentoDoAviso: véspera nas últimas 24 h, 'acabou' por 7 dias, e o mesmo fim não avisa duas vezes", () => {
  const fim = "2026-12-26T23:52:19.112Z", t = Date.parse(fim);
  const m = (agoraMs, avisadaVespera = null, avisadaFim = null) => momentoDoAviso({ fim, agoraMs, avisadaVespera, avisadaFim });
  assert.equal(m(t - 3 * DIA), null, "no começo da cortesia, nada");
  assert.equal(m(t - DIA - 1), null);
  assert.equal(m(t - DIA), "vespera");
  assert.equal(m(t - 1), "vespera");
  assert.equal(m(t - HORA, fim), null, "a véspera deste fim já foi avisada");
  assert.equal(m(t - HORA, "2026-12-25T23:52:19.112Z"), "vespera", "o admin esticou a cortesia: a véspera do prazo novo avisa");
  assert.equal(m(t), "fim");
  assert.equal(m(t + AVISO_FIM_DIAS * DIA), "fim");
  assert.equal(m(t + AVISO_FIM_DIAS * DIA + 1), null, "quem some por mais de uma semana não recebe aviso velho");
  assert.equal(m(t + HORA, fim, fim), null);
  assert.equal(m(t + HORA, fim, null), "fim", "avisar a véspera não dispensa o 'acabou'");
  assert.equal(momentoDoAviso({ fim: "lixo", agoraMs: t, avisadaVespera: null, avisadaFim: null }), null);
});

test("recadoDoAviso: o texto, o botão de assinar pelo preço do catálogo e até quando fica no app", () => {
  const p = { addon: CCC, fim: "2026-12-26T23:52:19.112Z", centavos: 24900, consoleOrigin: "https://console.exemplo.com" };
  assert.equal(quandoEmBrasilia(p.fim), "26/12, às 20:52");
  assert.equal(quandoEmBrasilia("2026-12-27T02:05:00.000Z"), "26/12, às 23:05", "a data é a de Brasília, não a UTC");
  assert.equal(precoNoBotao(24900), "R$ 249"); assert.equal(precoNoBotao(9750), "R$ 97,50");
  const v = recadoDoAviso("vespera", p), f = recadoDoAviso("fim", p);
  assert.equal(v.texto, "Sua cortesia do Claude Code Compartilhado acaba em 26/12, às 20:52 (horário de Brasília). Assine para continuar com a sua máquina e os seus arquivos.");
  assert.equal(f.texto, "Sua cortesia do Claude Code Compartilhado acabou. Assine para voltar à sua máquina, de onde parou.");
  for (const r of [v, f]) {
    assert.equal(r.botaoRotulo, "Assinar por R$ 249/mês"); assert.equal(r.botaoUrl, "https://console.exemplo.com/account/marketplace/claude-code-compartilhado");
    assert.ok(r.texto.length <= RECADO_TEXTO_MAX && r.botaoRotulo.length <= RECADO_ROTULO_MAX && urlDoBotaoValida(r.botaoUrl), "cabe nos limites de um recado");
  }
  assert.equal(v.expiraEm, p.fim, "a véspera some quando a cortesia acaba");
  assert.equal(f.expiraEm, "2027-01-02T23:52:19.112Z");
  const deVideo = { ...p, addon: "meu-bot-video", centavos: 99700 };
  assert.deepEqual([recadoDoAviso("vespera", deVideo).texto, recadoDoAviso("fim", deVideo).texto], ["Sua cortesia do Vídeos acaba em 26/12, às 20:52 (horário de Brasília). Assine para continuar criando os seus vídeos.", "Sua cortesia do Vídeos acabou. Assine para voltar a criar os seus vídeos."]);
  assert.deepEqual([recadoDoAviso("fim", deVideo).botaoRotulo, recadoDoAviso("fim", deVideo).botaoUrl], ["Assinar por R$ 997/mês", "https://console.exemplo.com/account/marketplace/videos"]);
  assert.equal(recadoDoAviso("fim", { ...p, addon: "meu-bot-inexistente" }), null, "add-on sem página no Marketplace: não há onde assinar");
});

test("avisos do fim da cortesia paga: nascem na busca do app, um por momento, e somem para quem assina", async () => {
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
    const ADDONS = JSON.stringify({ [CCC]: { produto: "prod_compartilhado1", centavos: 24900, rotulo: "Claude Code Compartilhado" } });
    const env = { ...px.env, DB, GA_ID: "", SESSAO_HMAC_KEY: HMAC, ABACATEPAY_KEY: "abc_dev_x", ABACATEPAY_WEBHOOK_SECRET: "s".repeat(40), ABACATEPAY_ADDONS: ADDONS };
    const agora = new Date().toISOString(), em = (ms) => new Date(Date.now() + ms).toISOString();
    const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;
    // 1: a Ana, que comprou os 3 dias · 2: o Beto, que comprou e desligou os recados de oferta · 3: a Cris, que só abre o app
    // uma semana depois do fim · 4: a Dani, com a cortesia encerrada depois de vencida · 5: o Edu, com o banco falhando
    for (const [n, email, ofertas] of [[1, "ana@exemplo.com", 1], [2, "beto@exemplo.com", 0], [3, "cris@exemplo.com", 1], [4, "dani@exemplo.com", 1], [5, "edu@exemplo.com", 1]]) {
      await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em, recados_ofertas) VALUES (?1, ?2, ?3, 1, ?4, ?4, ?5)").bind(id(n), "uid-" + n, email, agora, ofertas).run();
      await DB.prepare("INSERT INTO licencas (conta_id, plan, status, interval, member_since, expires_at, device_limit, produtos, updated_at, updated_by) VALUES (?1, 'free', 'free', NULL, ?2, NULL, 2, '[]', ?2, 'system')").bind(id(n), agora).run();
    }
    const comprar = async (n, fim) => {
      const cortesia = id(n).replace("1111", "2222");
      await DB.prepare("INSERT INTO cortesias (id, conta_id, tipo, produto, org_id, quantidade, inicio, fim, motivo, por) VALUES (?1, ?2, 'addon', ?3, NULL, 1, ?4, ?5, 'paga na página de vendas: 3 dias por R$ 2,97', 'sistema')").bind(cortesia, id(n), CCC, agora, fim).run();
      await DB.prepare("INSERT INTO cortesias_pagas (id, email, produto, dias, valor_centavos, checkout_id, cliente, paga_em, estado, conta_id, cortesia_id, resolvida_em) VALUES (?1, ?2, ?3, 3, 297, 'bill_x', NULL, ?4, 'aplicada', ?5, ?6, ?4)").bind("log_" + n, `c${n}@exemplo.com`, CCC, agora, id(n), cortesia).run();
      return cortesia;
    };
    const s = Math.floor(Date.now() / 1000);
    const tok = (n) => assinarJwt({ sub: id(n), sid: "s", dev: null, adm: null, iat: s, exp: s + 3600 }, HMAC);
    const recados = async (n, e = env) => { const r = await worker.fetch(new Request("https://api.local/conta/recados", { headers: { authorization: "Bearer " + await tok(n) } }), e, { waitUntil() {} }); assert.equal(r.status, 200); return (await r.json()).recados; };
    const doSistema = async (n) => (await DB.prepare("SELECT texto, expira_em, cancelado_em FROM recados WHERE criado_por = ?1 AND alvo = ?2 ORDER BY criado_em, rowid").bind(AVISO_POR, id(n)).all()).results;
    const mudarFim = (cortesia, fim) => DB.prepare("UPDATE cortesias SET fim = ?2 WHERE id = ?1").bind(cortesia, fim).run();

    // ---- no começo dos 3 dias, nada; quem nunca comprou, nunca
    const daAna = await comprar(1, em(2 * DIA + HORA));
    assert.deepEqual(await recados(1), []);
    assert.deepEqual(await recados(3), []);
    // ---- véspera: o recado nasce na busca, com o botão de assinar, e a segunda busca não cria outro
    const fimV = em(10 * HORA);
    await mudarFim(daAna, fimV);
    let r = await recados(1);
    assert.equal(r.length, 1);
    assert.match(r[0].texto, /^Sua cortesia do Claude Code Compartilhado acaba em \d\d\/\d\d, às \d\d:\d\d \(horário de Brasília\)\. Assine para continuar/);
    assert.deepEqual(r[0].botao, { rotulo: "Assinar por R$ 249/mês", url: `${env.CONSOLE_ORIGIN}/account/marketplace/claude-code-compartilhado` });
    assert.equal(r[0].expiraEm, fimV);
    assert.deepEqual((await recados(1)).map((x) => x.id), [r[0].id], "a mesma véspera não avisa duas vezes");
    assert.equal((await doSistema(1)).length, 1);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'recado.enviado' AND quem = ?1 AND conta_id = ?2").bind(AVISO_POR, id(1)).first()).n, 1);
    // Dispensado, não volta.
    const dispensar = async (n, recado) => (await worker.fetch(new Request(`https://api.local/conta/recados/${recado}/dispensado`, { method: "POST", headers: { authorization: "Bearer " + await tok(n) } }), env, { waitUntil() {} })).status;
    assert.equal(await dispensar(1, r[0].id), 200);
    assert.deepEqual(await recados(1), []);
    // ---- o admin esticou a cortesia para longe: o "acaba em…" antigo sai; na véspera do prazo novo, avisa de novo
    await DB.prepare("UPDATE recados_entrega SET dispensado_em = NULL WHERE conta_id = ?1").bind(id(1)).run();
    await mudarFim(daAna, em(5 * DIA));
    assert.deepEqual(await recados(1), [], "o aviso do prazo antigo foi cancelado");
    await mudarFim(daAna, em(20 * HORA));
    r = await recados(1);
    assert.equal(r.length, 1, "a véspera do prazo novo");
    // ---- acabou: o "acabou" substitui a véspera e fica 7 dias
    const fimF = em(-HORA);
    await mudarFim(daAna, fimF);
    r = await recados(1);
    assert.deepEqual(r.map((x) => x.texto), ["Sua cortesia do Claude Code Compartilhado acabou. Assine para voltar à sua máquina, de onde parou."]);
    assert.equal(r[0].expiraEm, new Date(Date.parse(fimF) + 7 * DIA).toISOString());
    assert.equal((await recados(1)).length, 1, "nem o 'acabou' se repete");
    assert.deepEqual((await doSistema(1)).map((x) => x.cancelado_em !== null), [true, true, false], "as duas vésperas saíram (a do prazo antigo e a que deu lugar ao 'acabou'); só o 'acabou' vale");
    // ---- assinou: o aviso some do app, e não nasce outro
    await DB.prepare("INSERT INTO addons_pagos (conta_id, produto, assinatura_id, expires_at, atualizado_em) VALUES (?1, ?2, 'subs_1', ?3, ?4)").bind(id(1), CCC, em(30 * DIA), agora).run();
    assert.deepEqual(await recados(1), [], "quem assinou não vê mais 'assine'");
    assert.equal((await doSistema(1)).filter((x) => x.cancelado_em === null).length, 0, "nenhum aviso da cortesia continua valendo");
    assert.equal((await doSistema(1)).length, 3, "e assinar não cria aviso novo");
    // ---- quem desligou os recados de oferta não recebe; add-on fora do catálogo não tem o que oferecer
    const doBeto = await comprar(2, em(5 * HORA));
    assert.deepEqual(await recados(2), []);
    await DB.prepare("UPDATE contas SET recados_ofertas = 1 WHERE id = ?1").bind(id(2)).run();
    assert.deepEqual(await recados(2, { ...env, ABACATEPAY_ADDONS: "" }), [], "sem o add-on à venda no ambiente");
    assert.equal((await recados(2)).length, 1);
    // ---- cortesia encerrada pelo admin antes do prazo: vale a hora do encerramento
    await DB.prepare("UPDATE cortesias SET fim = ?2, encerrada_em = ?3 WHERE id = ?1").bind(doBeto, em(2 * DIA), em(-2 * HORA)).run();
    assert.match((await recados(2))[0].texto, /acabou\. Assine para voltar/);
    // ---- encerrada depois de vencida (o admin fecha uma que já acabou): o "acabou" não sai de novo
    const daDani = await comprar(4, em(-3 * HORA));
    assert.equal((await recados(4)).length, 1);
    await DB.prepare("UPDATE cortesias SET encerrada_em = ?2 WHERE id = ?1").bind(daDani, em(-1 * HORA)).run();
    assert.equal((await recados(4)).length, 1);
    assert.equal((await doSistema(4)).length, 1, "um 'acabou' só");
    // ---- o banco falha no meio da gravação: nada fica pela metade, a marca não anda e a busca seguinte avisa
    await comprar(5, em(5 * HORA));
    await DB.prepare("CREATE TRIGGER quebra_entrega BEFORE INSERT ON recados_entrega BEGIN SELECT RAISE(ABORT, 'banco fora'); END").run();
    assert.deepEqual(await recados(5), [], "a falha do aviso não derruba a busca dos recados");
    assert.equal((await doSistema(5)).length, 0, "nenhum recado sem entrega");
    assert.equal((await DB.prepare("SELECT avisada_vespera FROM cortesias_pagas WHERE id = 'log_5'").first()).avisada_vespera, null, "a marca não andou");
    await DB.prepare("DROP TRIGGER quebra_entrega").run();
    // ---- e duas buscas ao mesmo tempo criam um aviso só
    const juntas = await Promise.all([recados(5), recados(5), recados(5)]);
    assert.equal((await doSistema(5)).length, 1, "um recado, não três");
    assert.equal((await recados(5)).length, 1);
    assert.ok(juntas.every((r) => r.length <= 1));
    // ---- duas ofertas na mesma conta: o aviso de uma não apaga o da outra, e assinar uma só tira o aviso dela
    const VID = "meu-bot-video", comVideo = { ...env, ABACATEPAY_ADDONS: JSON.stringify({ ...JSON.parse(ADDONS), [VID]: { produto: "prod_video1", centavos: 99700, rotulo: "Vídeos" } }) };
    await DB.prepare("INSERT INTO cortesias (id, conta_id, tipo, produto, org_id, quantidade, inicio, fim, motivo, por) VALUES ('c-video', ?1, 'addon', ?2, NULL, 1, ?3, ?4, 'paga', 'sistema')").bind(id(5), VID, agora, em(6 * HORA)).run();
    await DB.prepare("INSERT INTO cortesias_pagas (id, email, produto, dias, valor_centavos, checkout_id, cliente, paga_em, estado, conta_id, cortesia_id, resolvida_em) VALUES ('log_v5', 'edu@exemplo.com', ?1, 7, 9603, 'bill_v', NULL, ?2, 'aplicada', ?3, 'c-video', ?2)").bind(VID, agora, id(5)).run();
    r = await recados(5, comVideo);
    assert.deepEqual(r.map((x) => x.botao.rotulo).sort(), ["Assinar por R$ 249/mês", "Assinar por R$ 997/mês"]);
    await DB.prepare("INSERT INTO addons_pagos (conta_id, produto, assinatura_id, expires_at, atualizado_em) VALUES (?1, ?2, 'subs_5', ?3, ?4)").bind(id(5), CCC, em(30 * DIA), agora).run();
    assert.deepEqual((await recados(5, comVideo)).map((x) => x.botao.rotulo), ["Assinar por R$ 997/mês"]);
    // ---- acabou há mais de uma semana e a pessoa só abre o app agora: nenhum aviso velho
    await comprar(3, em(-8 * DIA));
    assert.deepEqual(await recados(3), []);
    assert.equal((await doSistema(3)).length, 0);
  } finally { await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
