// A tela Auditoria em páginas e a limpeza do registro, de ponta a ponta: o handler do Worker chamado direto, contra um
// D1 local (miniflare) com as migrações do repositório. O registro de ações vem em páginas de 25, o filtro procura no
// registro inteiro, e o super admin limpa o registro nos dois ambientes sem mexer em conta, assinatura ou pagamento.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const S = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11", A = "1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22", C = "2d2f8e3f-8f3f-4d9f-9e77-2f8c5f3e4f33", X = "4f4f0a5f-0b5f-4f1f-9a99-4b0e7f5a6b55";
const DIA = 24 * 60 * 60 * 1000;

async function ambiente(t) {
  const persist = mkdtempSync(join(tmpdir(), "conta-d1-"));
  const { getPlatformProxy } = req("wrangler");
  const px = await getPlatformProxy({ configPath: api + "/wrangler.toml", environment: "staging", persist: { path: persist } });
  t.after(async () => { await px.dispose(); rmSync(persist, { recursive: true, force: true }); });
  const DB = px.env.DB;
  for (const f of readdirSync(api + "/migrations").sort()) {
    const sql = readFileSync(api + "/migrations/" + f, "utf8").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
    for (const st of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(st).run();
  }
  const worker = (await import("../dist/index.js")).default;
  const { assinarJwt } = await import("../dist/sessao-core.js");
  const HMAC = Buffer.from("k".repeat(32)).toString("base64");
  const env = { ...px.env, DB, CANAL: "staging", SESSAO_HMAC_KEY: HMAC, ADMIN_BOOTSTRAP_EMAIL: "ninguem@exemplo.com" };
  const agora = new Date().toISOString();
  for (const [id, email] of [[S, "super@exemplo.com"], [A, "admin@exemplo.com"], [C, "cliente@exemplo.com"], [X, "apagada:" + X + ":foi@exemplo.com"]]) {
    await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em, apagada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4, ?5)").bind(id, "uid-" + id, email, agora, id === X ? agora : null).run();
  }
  await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('super@exemplo.com', 'super', ?1), ('admin@exemplo.com', 'admin', ?1)").bind(agora).run();
  const s = Math.floor(Date.now() / 1000);
  const tok = async (sub, adm = null) => assinarJwt({ sub, sid: "s", dev: null, adm, iat: s, exp: s + 3600 }, HMAC);
  const chamar = async (metodo, caminho, corpo, t2, e = env) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { authorization: "Bearer " + t2, "content-type": "application/json" }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), e, { waitUntil() {} }); return { status: r.status, corpo: await r.json().catch(() => null) }; };
  const acao = (quando, quem, nome, conta, detalhe) => DB.prepare("INSERT INTO auditoria (quando, quem, acao, conta_id, detalhe) VALUES (?1, ?2, ?3, ?4, ?5)").bind(quando, quem, nome, conta, detalhe).run();
  return { DB, env, chamar, acao, ts: await tok(S, "super"), ta: await tok(A, "admin") };
}

test("o registro de ações vem em páginas de 25, das mais novas para as antigas, e o filtro procura no registro inteiro", async (t) => {
  const { chamar, acao, ts, ta } = await ambiente(t);
  // 60 ações: "login.entrou" do cliente, com três diferentes espalhadas lá atrás (fora da primeira página).
  for (let i = 1; i <= 60; i++) {
    const quando = new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString();
    if (i === 3) await acao(quando, "foi@exemplo.com", "conta.apagada", X, null);
    else if (i === 7) await acao(quando, "super@exemplo.com", "licenca.alterada", C, "Cortesia 100% · {\"plan\":\"pro\"}");
    else if (i === 9) await acao(quando, "abacatepay", "assinatura.paga", C, "subs_a_b · 9700 centavos");
    else await acao(quando, "cliente@exemplo.com", "login.entrou", C, `vez ${i}`);
  }
  const ler = async (consulta = "") => (await chamar("GET", "/admin/auditoria" + consulta, undefined, ts)).corpo;
  const resumo = (a) => [a.registro.length, a.registroTotal, a.pagina, a.porPagina];

  assert.equal((await chamar("GET", "/admin/auditoria", undefined, ta)).status, 403, "só o super admin");
  const p1 = await ler();
  assert.deepEqual(resumo(p1), [25, 60, 1, 25]);
  assert.deepEqual([p1.registro[0].detalhe, p1.registro[24].detalhe], ["vez 60", "vez 36"], "a mais nova primeiro");
  assert.deepEqual([p1.apagadas.map((c) => c.email), p1.ocultas], [["foi@exemplo.com"], []], "as outras listas vêm inteiras, como antes");
  const p2 = await ler("?pagina=2");
  assert.deepEqual([...resumo(p2), p2.registro[0].detalhe, p2.registro[24].detalhe], [25, 60, 2, 25, "vez 35", "vez 11"]);
  const p3 = await ler("?pagina=3");
  assert.deepEqual([...resumo(p3), p3.registro[0].detalhe, p3.registro[9].detalhe], [10, 60, 3, 25, "vez 10", "vez 1"]);
  // Nenhuma ação se repete nem se perde entre as páginas.
  assert.equal(new Set([...p1.registro, ...p2.registro, ...p3.registro].map((a) => a.id)).size, 60);
  // Página que não existe: além da última vira a última; zero, negativa ou lixo, a primeira.
  assert.deepEqual(resumo(await ler("?pagina=99")), [10, 60, 3, 25]);
  for (const lixo of ["0", "-4", "abc", "", "1e999"]) assert.equal((await ler("?pagina=" + lixo)).pagina, 1, `pagina=${lixo}`);
  assert.equal((await ler("?pagina=2.9")).pagina, 2);

  // O filtro acha o que está fora da página aberta: pela ação, por quem fez, pelo detalhe e pela conta.
  const achou = async (q) => { const a = await ler("?q=" + encodeURIComponent(q)); return [a.registroTotal, a.registro.map((x) => x.acao)]; };
  assert.deepEqual(await achou("conta.apagada"), [1, ["conta.apagada"]]);
  assert.deepEqual(await achou("ABACATEPAY"), [1, ["assinatura.paga"]], "sem diferenciar maiúsculas");
  assert.deepEqual(await achou("  cortesia 100%  "), [1, ["licenca.alterada"]], "o % é texto, não curinga");
  assert.deepEqual(await achou("subs_a_b"), [1, ["assinatura.paga"]]);
  assert.deepEqual(await achou("subs_a%"), [0, []], "% e _ não casam com qualquer coisa");
  assert.deepEqual(await achou("vez_1"), [0, []]);
  assert.deepEqual(await achou("foi@exemplo.com"), [1, ["conta.apagada"]], "o e-mail que a conta apagada tinha");
  assert.deepEqual(await achou(C), [59, Array(25).fill("login.entrou")], "pelo id da conta");
  assert.deepEqual(await achou("2026-11-01T00:07"), [1, ["licenca.alterada"]], "pela data");
  assert.deepEqual(await achou("nada disso existe"), [0, []]);
  // Filtro e página juntos: 57 logins em três páginas, e o total é o do filtro.
  const f3 = await ler("?q=login.entrou&pagina=3");
  assert.deepEqual([...resumo(f3), f3.registro.at(-1).detalhe], [7, 57, 3, 25, "vez 1"]);
  assert.deepEqual(resumo(await ler("?q=login.entrou&pagina=9")), [7, 57, 3, 25]);
  assert.deepEqual(resumo(await ler("?q=" + "x".repeat(400))), [0, 0, 1, 25], "filtro enorme não quebra a leitura");
});

test("limpar o registro: o super admin apaga o registro inteiro em produção e no staging, e nada mais muda", async (t) => {
  const { DB, env, chamar, acao, ts, ta } = await ambiente(t);
  const agoraMs = Date.now(), em = (ms) => new Date(agoraMs - ms).toISOString();
  const MAQ = "5a5a1b6a-1c6a-4a2a-8b00-5c1f8a6b7c66";
  await DB.prepare("INSERT INTO assinaturas (id, conta_id, ref, status, metodo, valor_centavos, criada_em, atualizada_em, oculta_em, oculta_por) VALUES ('subs_oculta', ?1, 'ref-o', 'ACTIVE', 'PIX', 9700, ?2, ?2, ?2, 'super@exemplo.com')").bind(C, em(0)).run();
  await DB.prepare("INSERT INTO pagamentos (id, conta_id, assinatura_id, valor_centavos, evento, pago_em, oculta_em, oculta_por) VALUES ('char_oculto', ?1, 'subs_oculta', 9700, 'subscription.completed', ?2, ?2, 'super@exemplo.com')").bind(C, em(0)).run();
  const semear = async () => {
    for (let i = 0; i < 30; i++) await acao(em(i * 1000), "cliente@exemplo.com", "login.entrou", C, null);
    await acao(em(0), "foi@exemplo.com", "conta.apagada", X, null);
    // Três vagas de máquina: aberta na hora há 2 dias (ainda conta para o limite de trocas), aberta na hora há 40
    // dias (já não conta) e uma que só abre quando a emissão vencer (nunca contou).
    await acao(em(2 * DIA), "cliente@exemplo.com", "maquina.desvinculada", C, "na hora · " + MAQ);
    await acao(em(40 * DIA), "cliente@exemplo.com", "maquina.desvinculada", C, "na hora · " + MAQ);
    await acao(em(DIA), "cliente@exemplo.com", "maquina.desvinculada", C, "a vaga abre quando a emissão vencer · " + MAQ);
  };
  const registro = async () => (await DB.prepare("SELECT acao, quem, detalhe FROM auditoria ORDER BY id").all()).results;
  const contar = async (tabela) => (await DB.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).first()).n;
  const { trocasDeMaquina } = await import("../dist/db.js");

  for (const canal of ["producao", "staging"]) {
    await DB.prepare("DELETE FROM auditoria").run();
    await semear();
    const e = { ...env, CANAL: canal };
    assert.equal((await chamar("POST", "/admin/auditoria/registro/limpar", {}, ta, e)).status, 403, `${canal}: só o super admin`);
    assert.equal(await contar("auditoria"), 34);
    assert.equal(await trocasDeMaquina(DB, C, em(30 * DIA)), 1);

    const r = await chamar("POST", "/admin/auditoria/registro/limpar", {}, ts, e);
    assert.deepEqual([r.status, r.corpo], [200, { ok: true, registro: 33, ficaram: 1 }], canal);
    // Fica a troca de máquina que ainda é regra e a linha de quem limpou.
    assert.deepEqual(await registro(), [
      { acao: "maquina.desvinculada", quem: "cliente@exemplo.com", detalhe: "na hora · " + MAQ },
      { acao: "auditoria.registro-limpo", quem: "super@exemplo.com", detalhe: "33 ação(ões) saíram; 1 ficaram: contam para o limite de troca de máquina" },
    ]);
    assert.equal(await trocasDeMaquina(DB, C, em(30 * DIA)), 1, "quem já gastou a troca não a ganha de volta");
    // Conta, conta apagada, assinatura oculta e pagamento oculto seguem onde estavam; a apagada perde só o "por quem".
    assert.deepEqual([await contar("contas"), await contar("assinaturas"), await contar("pagamentos")], [4, 1, 1]);
    const tela = (await chamar("GET", "/admin/auditoria?pagina=4", undefined, ts, e)).corpo;
    assert.deepEqual([tela.registroTotal, tela.pagina, tela.registro.map((a) => a.acao)], [2, 1, ["auditoria.registro-limpo", "maquina.desvinculada"]], "a página que não existe mais volta para a primeira");
    assert.deepEqual([tela.apagadas.map((c) => [c.email, c.apagadaPor]), tela.ocultas.map((v) => v.id).sort()], [[["foi@exemplo.com", null]], ["char_oculto", "subs_oculta"]]);

    // Limpar de novo: sai a linha da limpeza anterior, e a de agora não fala em "ficaram" quando nada mais segura.
    await DB.prepare("DELETE FROM auditoria WHERE acao = 'maquina.desvinculada'").run();
    const de_novo = await chamar("POST", "/admin/auditoria/registro/limpar", {}, ts, e);
    assert.deepEqual(de_novo.corpo, { ok: true, registro: 1, ficaram: 0 });
    assert.deepEqual(await registro(), [{ acao: "auditoria.registro-limpo", quem: "super@exemplo.com", detalhe: "1 ação(ões) saíram" }]);
  }
});
