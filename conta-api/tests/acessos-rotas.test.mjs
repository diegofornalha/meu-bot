// O acesso à máquina compartilhada, de ponta a ponta: o handler do Worker chamado direto, contra um D1 local
// (miniflare) com as migrações do repositório. A pessoa pede pelo app, o provisionador lê o que fazer e devolve o
// resultado, e o app recebe os dados para conectar. Nos dois ambientes: o super admin, ou quem tem o add-on (pago ou cortesia).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const M = "meu-box-compartilhado", CCC = "meu-bot-compartilhado", TOKEN = "p".repeat(40);
const corpo = (n) => Buffer.concat([Buffer.from([0, 0, 0, 11]), Buffer.from("ssh-ed25519"), Buffer.from([0, 0, 0, 32]), Buffer.alloc(32, n)]).toString("base64");
const chave = (n) => `ssh-ed25519 ${corpo(n)}`;
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;
const dev = (n) => `${String(n).repeat(8)}-2222-4222-8222-${String(n).repeat(12)}`;

test("acesso à máquina compartilhada: pedido, provisionador, pronto, segundo computador, suspensão e reativação", async () => {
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
    const { CARENCIA_MS } = await import("../dist/acesso-core.js");
    const HMAC = Buffer.from("k".repeat(32)).toString("base64");
    const staging = { ...px.env, DB, SESSAO_HMAC_KEY: HMAC, ADMIN_BOOTSTRAP_EMAIL: "ninguem@exemplo.com", PROVISIONADOR_TOKEN: TOKEN };
    assert.equal(staging.CANAL, "staging");
    const producao = { ...staging, CANAL: "producao" };
    const agora = new Date().toISOString(), futuro = "2099-01-01T00:00:00.000Z";
    // 1: super admin · 2: cliente que pagou · 3: cliente sem o add-on · 4: admin comum
    for (const [n, email] of [[1, "super@exemplo.com"], [2, "pagou@exemplo.com"], [3, "semaddon@exemplo.com"], [4, "admin@exemplo.com"]]) {
      await DB.prepare("INSERT INTO contas (id, firebase_uid, email, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, 1, ?4, ?4)").bind(id(n), "uid-" + n, email, agora).run();
      await DB.prepare("INSERT INTO licencas (conta_id, plan, status, interval, member_since, expires_at, device_limit, produtos, updated_at, updated_by) VALUES (?1, 'free', 'free', NULL, ?2, NULL, 2, '[]', ?2, 'system')").bind(id(n), agora).run();
      await DB.prepare("INSERT INTO devices (conta_id, id, name, platform, status, first_seen, last_seen) VALUES (?1, ?2, 'Mac', 'darwin', 'active', ?3, ?3)").bind(id(n), dev(n), agora).run();
    }
    await DB.prepare("INSERT INTO devices (conta_id, id, name, platform, status, first_seen, last_seen) VALUES (?1, ?2, 'Mac 2', 'darwin', 'active', ?3, ?3)").bind(id(2), dev(9), agora).run();
    await DB.prepare("INSERT INTO devices (conta_id, id, name, platform, status, first_seen, last_seen) VALUES (?1, ?2, 'Mac pendente', 'darwin', 'pending', ?3, ?3)").bind(id(2), dev(8), agora).run();
    await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('super@exemplo.com', 'super', ?1), ('admin@exemplo.com', 'admin', ?1)").bind(agora).run();
    await DB.prepare("INSERT INTO addons_pagos (conta_id, produto, assinatura_id, expires_at, atualizado_em) VALUES (?1, ?2, 'subs_2', ?3, ?4)").bind(id(2), CCC, futuro, agora).run();

    const s = Math.floor(Date.now() / 1000);
    const tok = async (n, d = dev(n), adm = null) => assinarJwt({ sub: id(n), sid: "s", dev: d, adm, iat: s, exp: s + 3600 }, HMAC);
    const chamar = async (env, metodo, caminho, corpoJson, bearer) => { const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { ...(bearer ? { authorization: "Bearer " + bearer } : {}), "content-type": "application/json" }, body: corpoJson === undefined ? undefined : JSON.stringify(corpoJson) }), env, { waitUntil() {} }); return { status: r.status, corpo: await r.json().catch(() => null) }; };
    const pedir = async (env, n, k, d = dev(n)) => chamar(env, "POST", "/conta/acesso", { maquina: M, chave: `${chave(k)} comentario`, app: "meu-bot-compartilhado-staging" }, await tok(n, d));
    const ler = async (env, n, d = dev(n)) => (await chamar(env, "GET", `/conta/acesso?maquina=${M}`, undefined, await tok(n, d))).corpo;
    const pendentes = async (env) => (await chamar(env, "GET", `/provisionador/pendentes?maquina=${M}`, undefined, TOKEN)).corpo.tarefas;
    const avisar = async (env, acesso, corpoJson) => chamar(env, "POST", `/provisionador/acessos/${acesso}`, corpoJson, TOKEN);
    const pronto = (usuario, chaves) => ({ resultado: "pronto", usuario, endereco: "vps.exemplo.com", porta: 22, portaBackend: 8087, chaveHost: chave(99 % 250), chaves });

    // ---- quem entra na porta
    assert.equal((await chamar(staging, "GET", `/conta/acesso?maquina=${M}`)).status, 401, "sem login");
    assert.equal((await chamar(staging, "GET", `/conta/acesso?maquina=${M}`, undefined, await tok(1, null))).status, 400, "token do console (sem device) não pede acesso");
    assert.equal((await chamar(staging, "GET", "/conta/acesso?maquina=outra", undefined, await tok(1))).status, 400);
    assert.equal((await chamar(staging, "POST", "/conta/acesso", { maquina: M, chave: "ssh-rsa AAAA" }, await tok(1))).status, 400, "só ed25519");
    assert.equal((await pedir(staging, 2, 21, dev(8))).status, 403, "computador pendente não pede");
    assert.equal((await pedir(staging, 2, 21, dev(7))).status, 404, "computador que não é da conta");
    for (const env of [staging, { ...staging, PROVISIONADOR_TOKEN: undefined }]) {
      const r = await chamar(env, "GET", `/provisionador/pendentes?maquina=${M}`, undefined, "x".repeat(40));
      assert.equal(r.status, env.PROVISIONADOR_TOKEN ? 401 : 503);
    }
    assert.equal((await chamar(staging, "GET", `/provisionador/pendentes?maquina=${M}`, undefined, await tok(1, dev(1), "super"))).status, 401, "o token de uma conta, mesmo de super admin, não é o do provisionador");
    assert.equal((await chamar(staging, "GET", "/provisionador/outra", undefined, TOKEN)).status, 404);

    // ---- staging: a mesma regra da produção (super admin, ou o add-on)
    assert.deepEqual(await ler(staging, 3), { estado: "sem-addon" }, "sem o add-on, no staging também");
    assert.deepEqual((await pedir(staging, 3, 31)).corpo, { estado: "sem-addon" });
    assert.deepEqual((await pedir(staging, 4, 41)).corpo, { estado: "sem-addon" }, "admin comum sem o add-on também não");
    assert.deepEqual(await pendentes(staging), [], "ninguém com direito: nada a fazer");
    assert.deepEqual(await ler(staging, 1), { estado: "sem-pedido" });
    assert.deepEqual((await pedir(staging, 1, 11)).corpo, { estado: "aguardando" });
    let t = await pendentes(staging);
    assert.equal(t.length, 1);
    assert.deepEqual([t[0].acao, t[0].conta, t[0].usuario, t[0].chaves], ["criar", id(1).slice(0, 8), null, [{ device: dev(1), chave: chave(11) }]], "a chave vai sem o comentário, e a conta só pelo começo do id");
    const A1 = t[0].id;
    // Máquina cheia: fica na fila e tenta de novo.
    assert.equal((await avisar(staging, A1, { resultado: "sem-vaga" })).status, 200);
    assert.deepEqual(await ler(staging, 1), { estado: "sem-vaga" });
    assert.equal((await pendentes(staging))[0].acao, "criar");
    // Formato ruim e id desconhecido não mudam nada.
    assert.equal((await avisar(staging, A1, { resultado: "pronto", usuario: "root" })).status, 400);
    assert.equal((await avisar(staging, id(5), { resultado: "sem-vaga" })).status, 404);
    assert.equal((await avisar(staging, A1, pronto("box-1", [{ device: dev(1), chave: chave(11) }]))).status, 200);
    assert.deepEqual(await ler(staging, 1), { estado: "pronto", endereco: "vps.exemplo.com", porta: 22, usuario: "box-1", chaveHost: chave(99), portaBackend: 8087 });
    assert.deepEqual(await pendentes(staging), [], "feito: sai da fila");
    assert.equal((await avisar(staging, A1, pronto("box-1", [{ device: dev(1), chave: chave(11) }]))).status, 200, "repetir o aviso não quebra");
    assert.equal((await avisar(staging, A1, pronto("box-2", []))).status, 409, "o usuário de um acesso não troca");

    // ---- produção: só quem pagou
    assert.deepEqual((await pedir(producao, 3, 31)).corpo, { estado: "sem-addon" }, "sem o add-on, o pedido fica guardado e não anda");
    assert.deepEqual((await pedir(producao, 2, 22)).corpo, { estado: "aguardando" });
    t = await pendentes(producao);
    assert.deepEqual(t.map((x) => [x.acao, x.conta]), [["criar", id(2).slice(0, 8)]], "o super já está pronto; a conta sem add-on não entra; o admin comum, sem add-on, também não");
    const A2 = t[0].id;
    assert.equal((await avisar(producao, A2, pronto("box-1", []))).status, 409, "o usuário de outra conta é recusado");
    assert.equal((await avisar(producao, A2, pronto("box-2", [{ device: dev(2), chave: chave(22) }]))).status, 200);
    assert.equal((await ler(producao, 2)).usuario, "box-2");
    // Segundo computador da mesma conta: mesma box, chave nova; só conecta depois de gravada.
    assert.deepEqual(await ler(producao, 2, dev(9)), { estado: "sem-pedido" });
    assert.deepEqual((await pedir(producao, 2, 29, dev(9))).corpo, { estado: "aguardando" });
    t = await pendentes(producao);
    assert.deepEqual([t[0].acao, t[0].usuario, t[0].chaves.map((c) => c.device).sort()], ["chaves", "box-2", [dev(2), dev(9)].sort()]);
    // A pessoa troca a chave no meio do caminho: o aviso com a chave velha não libera a nova.
    assert.deepEqual((await pedir(producao, 2, 30, dev(9))).corpo, { estado: "aguardando" });
    assert.equal((await avisar(producao, A2, { resultado: "chaves", chaves: [{ device: dev(9), chave: chave(29) }] })).status, 200);
    assert.deepEqual(await ler(producao, 2, dev(9)), { estado: "aguardando" }, "a chave gravada era a velha");
    assert.equal((await avisar(producao, A2, { resultado: "chaves", chaves: [{ device: dev(9), chave: chave(30) }] })).status, 200);
    assert.equal((await ler(producao, 2, dev(9))).estado, "pronto");
    assert.equal((await ler(producao, 2)).estado, "pronto", "o primeiro computador segue pronto");
    assert.deepEqual(await pendentes(producao), []);
    // Pedir de novo com a mesma chave não muda nada.
    assert.equal((await pedir(producao, 2, 22)).corpo.estado, "pronto");
    assert.deepEqual(await pendentes(producao), []);

    // ---- perdeu o direito: carência, suspensão, e a volta
    await DB.prepare("UPDATE addons_pagos SET expires_at = '2020-01-01T00:00:00.000Z' WHERE conta_id = ?1").bind(id(2)).run();
    assert.deepEqual(await pendentes(producao), [], "a carência começa a contar; nada acontece ainda");
    assert.equal((await ler(producao, 2)).estado, "pronto", "dentro da carência a pessoa ainda entra");
    assert.ok((await DB.prepare("SELECT sem_direito_desde AS d FROM acessos WHERE id = ?1").bind(A2).first()).d !== null);
    await DB.prepare("UPDATE acessos SET sem_direito_desde = ?2 WHERE id = ?1").bind(A2, new Date(Date.now() - CARENCIA_MS - 1000).toISOString()).run();
    t = await pendentes(producao);
    assert.deepEqual([t[0].acao, t[0].usuario, t[0].chaves], ["suspender", "box-2", []]);
    assert.equal((await avisar(producao, A2, { resultado: "suspenso" })).status, 200);
    assert.deepEqual(await ler(producao, 2), { estado: "suspenso" });
    assert.deepEqual(await pendentes(producao), []);
    await DB.prepare("UPDATE addons_pagos SET expires_at = ?2 WHERE conta_id = ?1").bind(id(2), futuro).run();
    assert.deepEqual(await ler(producao, 2), { estado: "aguardando" }, "pagou de novo: espera reativar");
    t = await pendentes(producao);
    assert.deepEqual([t[0].acao, t[0].usuario, t[0].chaves.length], ["reativar", "box-2", 2]);
    assert.equal((await avisar(producao, A2, pronto("box-2", t[0].chaves))).status, 200);
    assert.equal((await ler(producao, 2)).estado, "pronto");
    assert.equal((await ler(producao, 2, dev(9))).estado, "pronto");

    // ---- regras do rodízio: quem precisa ter uma conta do Claude própria (pagante exige; cortesia válida dispensa)
    const regras = async (env) => (await chamar(env, "GET", `/provisionador/regras?maquina=${M}`, undefined, TOKEN));
    assert.equal((await chamar(producao, "GET", `/provisionador/regras?maquina=${M}`)).status, 401, "sem o token do provisionador");
    assert.equal((await chamar(producao, "GET", `/provisionador/regras?maquina=${M}`, undefined, await tok(1, dev(1), "super"))).status, 401);
    assert.equal((await chamar(producao, "GET", "/provisionador/regras?maquina=outra", undefined, TOKEN)).status, 400);
    let rg = await regras(producao);
    assert.equal(rg.status, 200);
    assert.deepEqual(rg.corpo, { maquina: M, usuarios: { "box-1": { exige: false, cortesiaAte: null, tiraContas: true }, "box-2": { exige: true, cortesiaAte: null } } }, "o super admin nunca é exigido e tira contas do rodízio; quem pagou é exigido e não tira; quem não tem box não aparece");
    assert.doesNotMatch(JSON.stringify(rg.corpo), /@|exemplo|1111-4111/, "nenhum e-mail nem id de conta vai para a máquina");
    const cortesia = (n, produto, fim, encerrada = null) => DB.prepare("INSERT INTO cortesias (id, conta_id, tipo, produto, quantidade, inicio, fim, motivo, por, encerrada_em) VALUES (?1, ?2, 'addon', ?3, 1, ?4, ?5, 'teste', 'super@exemplo.com', ?6)").bind(id(n), id(2), produto, agora, fim, encerrada).run();
    // Cortesia de outro produto, vencida ou encerrada não dispensa.
    await cortesia(6, "outro-addon", futuro); await cortesia(7, CCC, "2020-01-01T00:00:00.000Z"); await cortesia(8, CCC, futuro, agora);
    assert.deepEqual((await regras(producao)).corpo.usuarios["box-2"], { exige: true, cortesiaAte: null });
    // Cortesia do add-on valendo: dispensa, com o prazo mais longo entre as que valem.
    await cortesia(5, CCC, "2098-06-01T00:00:00.000Z"); await cortesia(9, CCC, futuro);
    assert.deepEqual((await regras(producao)).corpo.usuarios["box-2"], { exige: false, cortesiaAte: futuro });
    await DB.prepare("UPDATE cortesias SET encerrada_em = ?1 WHERE produto = ?2").bind(agora, CCC).run();
    assert.deepEqual((await regras(producao)).corpo.usuarios["box-2"], { exige: true, cortesiaAte: null }, "acabou a cortesia: valem os dois pré-requisitos");

    // ---- o admin vê quem pediu, e a conta apagada é suspensa sem carência
    const lista = (await chamar(producao, "GET", "/admin/acessos", undefined, await tok(4, dev(4), "admin"))).corpo.acessos;
    assert.deepEqual(lista.map((a) => [a.conta.email, a.estado, a.usuario, a.direito, a.chaves]).sort(), [["admin@exemplo.com", "pedido", null, false, 1], ["pagou@exemplo.com", "pronto", "box-2", true, 2], ["semaddon@exemplo.com", "pedido", null, false, 1], ["super@exemplo.com", "pronto", "box-1", true, 1]].sort(), "na produção o super admin tem o Compartilhado (catálogo com os só de cortesia), e quem não pagou nem ganhou cortesia não");
    assert.equal((await chamar(producao, "GET", "/admin/acessos", undefined, await tok(3))).status, 403);
    await DB.prepare("UPDATE contas SET apagada_em = ?2 WHERE id = ?1").bind(id(2), agora).run();
    await pendentes(producao); // marca o começo
    t = await pendentes(producao);
    assert.deepEqual(t.filter((x) => x.usuario === "box-2").map((x) => x.acao), ["suspender"], "conta apagada: suspende na leitura seguinte");
    assert.deepEqual(Object.keys((await regras(producao)).corpo.usuarios), ["box-1"], "conta apagada sai das regras");
    const registro = (await DB.prepare("SELECT acao FROM auditoria WHERE acao LIKE 'acesso.%' ORDER BY id").all()).results.map((r) => r.acao);
    for (const a of ["acesso.pedido", "acesso.sem-vaga", "acesso.pronto", "acesso.chave-trocada", "acesso.suspenso", "acesso.reativado"]) assert.ok(registro.includes(a), a);
  } finally { await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
