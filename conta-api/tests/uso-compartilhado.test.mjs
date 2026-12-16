// Uso do compartilhado, de ponta a ponta: o provisionador manda os totais do dia, a conta guarda, e o super admin lê o
// ranking. O handler do Worker chamado direto, contra um D1 local (miniflare) com as migrações do repositório.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(import.meta.url);
const core = await import("../dist/uso-core.js");
const M = "meu-box-compartilhado", TOKEN = "p".repeat(40);
const id = (n) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;
const hoje = core.diaDe(Date.now()), ontem = core.diaMais(hoje, -1);
const linha = (dia, usuario, p = {}) => ({ dia, usuario, conta: "padrao", modelo: "claude-opus-5-5", pedidos: 2, entrada: 100, cacheEscrita: 2000, cacheLeitura: 90000, saida: 700, peso: 42400, ...p });
const doDia = (dia, usuario, p = {}) => ({ dia, usuario, limites: 0, semLeitura: 0, ultima: Math.floor(Date.now() / 1000), ...p });

test("régua do envio: só entra dia da janela, usuário e modelo no formato, contador inteiro, nada repetido", () => {
  const ok = { maquina: M, dias: [hoje], linhas: [linha(hoje, "box-c1")], usuarios: [doDia(hoje, "box-c1")], contas: [{ id: "padrao", rotulo: "Login padrão", sessaoPct: 12.4, semanalPct: 40, estado: "ok" }] };
  const v = core.validaEnvioDeUso(ok, hoje);
  assert.equal(v.erro, undefined);
  assert.deepEqual(v.linhas[0], { dia: hoje, usuario: "box-c1", contaClaude: "padrao", modelo: "claude-opus-5-5", pedidos: 2, entrada: 100, cacheEscrita: 2000, cacheLeitura: 90000, saida: 700, peso: 42400 });
  assert.match(v.usuarios[0].ultimaEm, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(v.contas, [{ id: "padrao", rotulo: "Login padrão", sessaoPct: 12, semanalPct: 40, estado: "ok", numero: null, email: null, ativa: null }]);
  const com = (p) => core.validaEnvioDeUso({ ...ok, ...p }, hoje);
  assert.match(com({ maquina: "outra" }).erro, /máquina/);
  assert.match(com({ dias: [] }).erro, /dias/);
  assert.match(com({ dias: [core.diaMais(hoje, -40)], linhas: [], usuarios: [] }).erro, /janela/);
  assert.match(com({ dias: [core.diaMais(hoje, 3)], linhas: [], usuarios: [] }).erro, /janela/);
  assert.match(com({ dias: ["2026-02-31"], linhas: [], usuarios: [] }).erro, /janela/, "dia que não existe");
  assert.match(com({ dias: [hoje, hoje] }).erro, /repetido/);
  assert.match(com({ linhas: [linha(ontem, "box-c1")] }).erro, /não está em dias/);
  assert.match(com({ linhas: [linha(hoje, "Box C1; rm")] }).erro, /usuário/);
  assert.match(com({ linhas: [linha(hoje, "box-c1", { conta: "root@x" })] }).erro, /conta do Claude/);
  assert.match(com({ linhas: [linha(hoje, "box-c1", { modelo: "claude opus" })] }).erro, /modelo/);
  for (const ruim of [-1, 1.5, "7", null, 1e15]) assert.match(com({ linhas: [linha(hoje, "box-c1", { saida: ruim })] }).erro, /contador/, String(ruim));
  assert.match(com({ linhas: [linha(hoje, "box-c1"), linha(hoje, "box-c1")] }).erro, /repetida/);
  assert.match(com({ usuarios: [doDia(hoje, "box-c1"), doDia(hoje, "box-c1")] }).erro, /repetido/);
  assert.match(com({ linhas: Array.from({ length: core.USO_LINHAS_MAX + 1 }, (_, i) => linha(hoje, `u${i}`)) }).erro, /no máximo/);
  assert.match(core.validaEnvioDeUso(null, hoje).erro, /formato/);
  // Sem `contas`, o que havia fica; rótulo com cara de e-mail não entra; estado desconhecido vira nulo.
  assert.equal(com({ contas: null }).contas, null);
  assert.deepEqual(com({ contas: [{ id: "c-1a2b3c4d", rotulo: "root@exemplo.com", sessaoPct: "x", estado: "novo" }] }).contas, [{ id: "c-1a2b3c4d", rotulo: null, sessaoPct: null, semanalPct: null, estado: null, numero: null, email: null, ativa: null }]);
  // O número fixo, o e-mail da conta e se está ligada: cada um só no formato dele; número repetido não vale duas vezes.
  assert.deepEqual(com({ contas: [
    { id: "padrao", numero: 2, email: "root@exemplo.com", ativa: true },
    { id: "c-1a2b3c4d", numero: 2, email: "Claude · root@exemplo.com", ativa: "sim" },
    { id: "c-0a0b0c0d", numero: 1000, email: "duas\nlinhas@exemplo.com", ativa: false },
  ] }).contas.map((k) => [k.id, k.numero, k.email, k.ativa]), [["padrao", 2, "root@exemplo.com", true], ["c-1a2b3c4d", null, null, null], ["c-0a0b0c0d", null, null, false]]);
  assert.equal(com({ contas: Array.from({ length: 40 }, (_, i) => ({ id: `c-${String(i).padStart(8, "0")}` })) }).contas.length, 40, "o rodízio do root tem até 40 contas");
  assert.match(com({ contas: Array.from({ length: 41 }, (_, i) => ({ id: `c-${String(i).padStart(8, "0")}` })) }).erro, /até 40/);
  assert.equal(core.periodoDoUso("30"), 30); assert.equal(core.periodoDoUso("2"), 7); assert.equal(core.periodoDoUso(null), 7);
});

test("as duas pontas não se afastam: o que o provisionador monta do arquivo da máquina passa na régua daqui", async () => {
  // O provisionador de verdade (backend-colima/provisionador.js) com um uso-diario.json como o intermediário grava.
  const P = req("../../backend-colima/provisionador.js");
  const balde = (peso) => ({ pedidos: 2, entrada: 100, cacheEscrita: 2000, cacheLeitura: 90000, saida: 700, peso });
  const doc = { v: 1, dias: { [hoje]: { "box-c1": { limites: 2, semLeitura: 1, ultima: Math.floor(Date.now() / 1000), contas: { padrao: { "claude-opus-5-5": balde(42400), "claude-fable-5-2[1m]": balde(9) }, "c-1a2b3c4d": { desconhecido: balde(1) } } }, "box-2": { limites: 0, semLeitura: 0, ultima: null, contas: { "sem-conta": { outros: balde(3) } } } } } };
  const postados = [];
  const frase = await P.enviarUso({ agoraMs: Date.now(), maquina: M, enviado: P.lerEnviado(null), lerUso: () => doc, gravarEnviado: async () => {}, postar: async (c) => { postados.push(JSON.parse(JSON.stringify(c))); return 200; }, contas: () => P.contasDoRoot(() => ({ contas: [{ id: "padrao", rotulo: "Login padrão", uso: { sessao: { pct: 31 }, semanal: { pct: 62 }, estado: "desconhecida" } }] })) });
  assert.match(frase, /1 dia\(s\), 4 linha\(s\)/);
  const v = core.validaEnvioDeUso(postados[0], hoje);
  assert.equal(v.erro, undefined);
  assert.equal(v.linhas.length, 4); assert.equal(v.usuarios.length, 2);
  assert.deepEqual(v.contas, [{ id: "padrao", rotulo: "Login padrão", sessaoPct: 31, semanalPct: 62, estado: "desconhecida", numero: null, email: null, ativa: true }]);
});

test("ranking: clientes por peso, com a fatia sobre o total da máquina; os outros usuários só somados", () => {
  const L = (dia, usuario, peso, p = {}) => ({ dia, usuario, contaClaude: "padrao", modelo: "claude-opus-5-5", pedidos: 1, entrada: 10, cacheEscrita: 20, cacheLeitura: 30, saida: 40, peso, ...p });
  const d = (n) => core.diaMais("2026-12-11", -n);
  const cliente = (usuario, n, estado = "pronto") => ({ usuario, estado, conta: { id: id(n), nome: `Cliente ${n}`, email: `c${n}@exemplo.com` } });
  const r = core.montarRanking({
    desde: d(6), ate: d(0),
    clientes: [cliente("box-c1", 1), cliente("box-c2", 2), cliente("box-c3", 3, "suspenso")],
    linhas: [L(d(0), "box-c1", 100), L(d(2), "box-c1", 100, { modelo: "claude-fable-5-2" }), L(d(0), "box-c2", 300), L(d(0), "box-2", 400), L(d(1), "box-1", 100), L(d(7), "box-c1", 9999), L(d(-1), "box-c1", 9999)],
    usuarios: [
      { dia: d(0), usuario: "box-c1", limites: 2, semLeitura: 1, ultimaEm: "2026-12-11T15:00:00.000Z" }, { dia: d(2), usuario: "box-c1", limites: 0, semLeitura: 0, ultimaEm: "2026-12-09T15:00:00.000Z" },
      { dia: d(0), usuario: "box-2", limites: 5, semLeitura: 0, ultimaEm: "2026-12-11T16:00:00.000Z" }, { dia: d(3), usuario: "box-4", limites: 1, semLeitura: 0, ultimaEm: null },
    ],
  });
  assert.equal(r.total.peso, 1000); assert.equal(r.total.limites, 8);
  assert.deepEqual(r.clientes.map((c) => [c.usuario, c.peso, c.fatia]), [["box-c2", 300, 0.3], ["box-c1", 200, 0.2], ["box-c3", 0, 0]]);
  const c1 = r.clientes[1];
  assert.deepEqual(c1.conta, { id: id(1), nome: "Cliente 1", email: "c1@exemplo.com" });
  assert.equal(c1.limites, 2); assert.equal(c1.semLeitura, 1); assert.equal(c1.ultimaEm, "2026-12-11T15:00:00.000Z");
  assert.equal(c1.porDia.length, 7); assert.deepEqual(c1.porDia.at(-1), { dia: d(0), peso: 100, pedidos: 1 }); assert.deepEqual(c1.porDia.at(-3), { dia: d(2), peso: 100, pedidos: 1 }); assert.equal(c1.porDia[0].peso, 0);
  assert.deepEqual(c1.detalhe.map((x) => [x.dia, x.modelo]), [[d(0), "claude-opus-5-5"], [d(2), "claude-fable-5-2"]]);
  assert.equal(r.clientes[2].estado, "suspenso", "quem tem acesso e não usou aparece com zero");
  assert.deepEqual({ usuarios: r.outros.usuarios, peso: r.outros.peso, fatia: r.outros.fatia, limites: r.outros.limites, ultimaEm: r.outros.ultimaEm }, { usuarios: 3, peso: 500, fatia: 0.5, limites: 6, ultimaEm: "2026-12-11T16:00:00.000Z" });
  assert.equal(JSON.stringify(r).includes("box-2"), false, "o nome de quem não é cliente não sai");
  // Sem uso nenhum: tudo zero, sem divisão por zero.
  const vazio = core.montarRanking({ desde: d(0), ate: d(0), clientes: [cliente("box-c1", 1)], linhas: [], usuarios: [] });
  assert.equal(vazio.clientes[0].fatia, 0); assert.equal(vazio.outros.fatia, 0);
});

test("rotas: o provisionador manda, repetir não duplica, e só o super admin lê", async () => {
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
    const env = { ...px.env, DB, SESSAO_HMAC_KEY: HMAC, ADMIN_BOOTSTRAP_EMAIL: "ninguem@exemplo.com", PROVISIONADOR_TOKEN: TOKEN };
    const agora = new Date().toISOString();
    // 1: super admin · 2 e 3: clientes com acesso (box-c1, box-c2) · 4: admin comum
    for (const [n, email, nome] of [[1, "super@exemplo.com", "Dono"], [2, "francisco@exemplo.com", "Francisco"], [3, "maria@exemplo.com", null], [4, "admin@exemplo.com", null]]) {
      await DB.prepare("INSERT INTO contas (id, firebase_uid, email, nome, email_verificado, criada_em, atualizada_em) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)").bind(id(n), "uid-" + n, email, nome, agora).run();
    }
    await DB.prepare("INSERT INTO admins (email, papel, criado_em) VALUES ('super@exemplo.com', 'super', ?1), ('admin@exemplo.com', 'admin', ?1)").bind(agora).run();
    for (const [n, usuario] of [[2, "box-c1"], [3, "box-c2"]]) await DB.prepare("INSERT INTO acessos (id, conta_id, maquina, estado, usuario, criado_em, atualizado_em) VALUES (?1, ?2, ?3, 'pronto', ?4, ?5, ?5)").bind(id(n + 4), id(n), M, usuario, agora).run();
    // Um pedido que ainda não tem usuário na máquina não é cliente de ninguém.
    await DB.prepare("INSERT INTO acessos (id, conta_id, maquina, estado, criado_em, atualizado_em) VALUES (?1, ?2, ?3, 'pedido', ?4, ?4)").bind(id(9), id(4), M, agora).run();

    const s = Math.floor(Date.now() / 1000);
    const tok = async (n, adm = null) => assinarJwt({ sub: id(n), sid: "s", dev: null, adm, iat: s, exp: s + 3600 }, HMAC);
    const chamar = async (metodo, caminho, corpoJson, bearer) => {
      const r = await worker.fetch(new Request("https://api.local" + caminho, { method: metodo, headers: { ...(bearer ? { authorization: "Bearer " + bearer } : {}), "content-type": "application/json" }, ...(corpoJson === undefined ? {} : { body: JSON.stringify(corpoJson) }) }), env, { waitUntil() {}, passThroughOnException() {} });
      return { status: r.status, corpo: await r.json().catch(() => null) };
    };
    const envio = (p = {}) => ({
      maquina: M, dias: [hoje, ontem],
      linhas: [linha(hoje, "box-c1"), linha(hoje, "box-c1", { conta: "c-1a2b3c4d", modelo: "claude-fable-5-2", peso: 10000, pedidos: 1 }), linha(ontem, "box-c2", { peso: 20000 }), linha(hoje, "box-2", { peso: 127600 })],
      usuarios: [doDia(hoje, "box-c1", { limites: 3 }), doDia(ontem, "box-c2"), doDia(hoje, "box-2", { semLeitura: 2 })],
      contas: [{ id: "padrao", rotulo: "Login padrão", sessaoPct: 31, semanalPct: 62, estado: "ok" }, { id: "c-1a2b3c4d", rotulo: "Conta 2", sessaoPct: 5, semanalPct: 9, estado: "aviso" }],
      ...p,
    });

    // ---- quem manda
    assert.equal((await chamar("POST", "/provisionador/uso", envio())).status, 401, "sem token");
    assert.equal((await chamar("POST", "/provisionador/uso", envio(), "x".repeat(40))).status, 401, "token errado");
    assert.equal((await chamar("POST", "/provisionador/uso", envio(), await tok(1, "super"))).status, 401, "o token de um admin não é o do provisionador");
    assert.equal((await chamar("POST", "/provisionador/uso", envio({ maquina: "outra" }), TOKEN)).status, 400);
    assert.equal((await chamar("POST", "/provisionador/uso", envio({ linhas: [linha(hoje, "box-c1", { saida: -5 })] }), TOKEN)).status, 400);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM uso_compartilhado").first()).n, 0, "o que foi recusado não gravou nada");

    // ---- quem lê
    assert.equal((await chamar("GET", "/admin/uso-compartilhado")).status, 401);
    assert.equal((await chamar("GET", "/admin/uso-compartilhado", undefined, await tok(2))).status, 403, "cliente");
    assert.equal((await chamar("GET", "/admin/uso-compartilhado", undefined, await tok(4, "admin"))).status, 403, "admin comum");
    const superTok = await tok(1, "super");
    const vazio = (await chamar("GET", "/admin/uso-compartilhado?dias=7", undefined, superTok)).corpo;
    assert.equal(vazio.recebidoEm, null, "a máquina ainda não mandou nada");
    assert.deepEqual(vazio.clientes.map((c) => [c.usuario, c.peso]), [["box-c1", 0], ["box-c2", 0]]);

    // ---- o envio e o ranking
    const r1 = await chamar("POST", "/provisionador/uso", envio(), TOKEN);
    assert.deepEqual([r1.status, r1.corpo], [200, { ok: true, dias: 2, linhas: 4 }]);
    const v = (await chamar("GET", "/admin/uso-compartilhado?dias=7", undefined, superTok)).corpo;
    assert.equal(v.maquina, M); assert.equal(v.dias, 7); assert.equal(v.ate, hoje); assert.equal(v.desde, core.diaMais(hoje, -6));
    assert.match(v.recebidoEm, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(v.total.peso, 200000);
    assert.deepEqual(v.clientes.map((c) => [c.usuario, c.conta.email, c.conta.nome, c.peso, c.pedidos, c.limites]), [["box-c1", "francisco@exemplo.com", "Francisco", 52400, 3, 3], ["box-c2", "maria@exemplo.com", null, 20000, 2, 0]]);
    assert.equal(v.clientes[0].fatia, 0.262);
    assert.equal(v.clientes[0].detalhe.length, 2); assert.equal(v.clientes[0].porDia.length, 7);
    assert.deepEqual({ usuarios: v.outros.usuarios, peso: v.outros.peso, semLeitura: v.outros.semLeitura }, { usuarios: 1, peso: 127600, semLeitura: 2 });
    assert.equal(JSON.stringify(v).includes("box-2"), false);
    assert.deepEqual(v.contas.map((c) => [c.id, c.rotulo, c.sessaoPct, c.semanalPct, c.estado]), [["padrao", "Login padrão", 31, 62, "ok"], ["c-1a2b3c4d", "Conta 2", 5, 9, "aviso"]], "o login padrão primeiro");
    assert.deepEqual(v.contas.map((c) => [c.numero, c.email, c.ativa]), [[null, null, null], [null, null, null]], "máquina de antes: sem número, e-mail nem ligada");
    // Hoje só: o que é de ontem não entra.
    const h = (await chamar("GET", "/admin/uso-compartilhado?dias=1", undefined, superTok)).corpo;
    assert.deepEqual(h.clientes.map((c) => [c.usuario, c.peso]), [["box-c1", 52400], ["box-c2", 0]]);
    assert.equal((await chamar("GET", "/admin/uso-compartilhado?maquina=outra", undefined, superTok)).status, 400);

    // ---- repetir o mesmo envio não duplica; o dia mandado de novo substitui o que havia dele, e só dele
    await chamar("POST", "/provisionador/uso", envio(), TOKEN);
    assert.equal((await chamar("GET", "/admin/uso-compartilhado?dias=7", undefined, superTok)).corpo.total.peso, 200000);
    const r2 = await chamar("POST", "/provisionador/uso", { maquina: M, dias: [hoje], linhas: [linha(hoje, "box-c1", { peso: 60000, pedidos: 5 })], usuarios: [doDia(hoje, "box-c1", { limites: 4 })], contas: null }, TOKEN);
    assert.equal(r2.status, 200);
    const d = (await chamar("GET", "/admin/uso-compartilhado?dias=7", undefined, superTok)).corpo;
    assert.deepEqual(d.clientes.map((c) => [c.usuario, c.peso, c.limites]), [["box-c1", 60000, 4], ["box-c2", 20000, 0]], "ontem ficou como estava");
    assert.equal(d.outros.peso, 0, "o box-2 de hoje saiu com o dia regravado");
    assert.equal(d.contas.length, 2, "sem `contas` no envio, as que havia ficam");

    // ---- a máquina nova manda o número fixo, o e-mail e se a conta está ligada: o super admin os lê, pela ordem do número
    await chamar("POST", "/provisionador/uso", envio({ contas: [
      { id: "padrao", rotulo: "Login padrão", sessaoPct: 31, semanalPct: 62, estado: "ok", numero: 2, email: "root@exemplo.com", ativa: true },
      { id: "c-1a2b3c4d", rotulo: "Conta 2", sessaoPct: 5, semanalPct: 9, estado: "aviso", numero: 1, email: "antiga@exemplo.com", ativa: false },
    ] }), TOKEN);
    const comEmail = (await chamar("GET", "/admin/uso-compartilhado?dias=7", undefined, superTok)).corpo;
    assert.deepEqual(comEmail.contas.map((c) => [c.id, c.numero, c.email, c.ativa]), [["c-1a2b3c4d", 1, "antiga@exemplo.com", false], ["padrao", 2, "root@exemplo.com", true]]);

    // ---- o que passou do prazo de guarda sai no envio seguinte
    const velho = core.diaMais(hoje, -(core.USO_GUARDA_DIAS + 5));
    await DB.prepare("INSERT INTO uso_compartilhado (maquina, dia, usuario, conta_claude, modelo, pedidos, entrada, cache_escrita, cache_leitura, saida, peso) VALUES (?1, ?2, 'box-c1', 'padrao', 'm', 1, 1, 1, 1, 1, 1)").bind(M, velho).run();
    await DB.prepare("INSERT INTO uso_compartilhado_dia (maquina, dia, usuario, limites, sem_leitura, ultima_em, recebido_em) VALUES (?1, ?2, 'box-c1', 0, 0, NULL, ?3)").bind(M, velho, agora).run();
    await chamar("POST", "/provisionador/uso", envio(), TOKEN);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM uso_compartilhado WHERE dia = ?1").bind(velho).first()).n, 0);
    assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM uso_compartilhado_dia WHERE dia = ?1").bind(velho).first()).n, 0);
    // Os números chegam ao banco como números (somar funciona).
    assert.equal((await DB.prepare("SELECT SUM(peso) AS p, typeof(peso) AS t FROM uso_compartilhado WHERE usuario = 'box-c1' AND dia = ?1").bind(hoje).first()).t, "integer");
  } finally { await px.dispose(); rmSync(persist, { recursive: true, force: true }); }
});
