import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const require = createRequire(import.meta.url);
const cu = require("../../backend-colima/claude-global-contas.js");
const contasClaude = require("../../backend-colima/contas-claude.js");

const TOKEN = (letra) => `sk-ant-${letra.repeat(40)}`;
const UUID = (letra) => `${letra.repeat(8)}-${letra.repeat(4)}-${letra.repeat(4)}-${letra.repeat(4)}-${letra.repeat(12)}`;
const login = (letra = "a") => ({ accessToken: TOKEN(letra), refreshToken: TOKEN(letra.toUpperCase()), expiresAt: Date.now() + 3600_000, scopes: ["user:inference", "user:profile"], subscriptionType: "max", rateLimitTier: "default_claude_max_5x" });
const perfilDe = (letra, email, tipo = "claude_max") => ({ account: { uuid: UUID(letra), email, full_name: "Fulano de Tal", has_claude_max: tipo === "claude_max", has_claude_pro: tipo === "claude_pro" }, organization: { uuid: UUID("9"), organization_type: tipo, name: "Org do Fulano" } });

/** O registro do root numa pasta descartável e as dependências da entrega encenadas (sem rede). */
function ambiente({ perfis = {} } = {}) {
  const home = mkdtempSync(path.join(tmpdir(), "cg-contas-"));
  const base = path.join(home, ".local", "share", "meu-bot");
  const cs = contasClaude.abrir({ base, claudeHome: path.join(home, ".claude"), claudeJson: path.join(home, ".claude.json"), maxContas: 40 });
  const chamadas = { perfil: [], renovar: [], gravar: [] };
  const dep = {
    perfil: async (t) => { chamadas.perfil.push(t); const p = perfis[t]; if (p instanceof Error) throw p; if (p === undefined) throw Object.assign(new Error("recusado"), { login: true }); return p; },
    renovar: async (c) => { chamadas.renovar.push(c.refreshToken); return { ...c, accessToken: `${c.accessToken}-novo`, refreshToken: `${c.refreshToken}-novo`, expiresAt: Date.now() + 7200_000 }; },
    gravar: (pasta, cred, perfil) => {
      chamadas.gravar.push(pasta);
      mkdirSync(pasta, { recursive: true });
      writeFileSync(path.join(pasta, ".credentials.json"), JSON.stringify({ claudeAiOauth: cred }));
      writeFileSync(path.join(pasta, ".claude.json"), JSON.stringify({ oauthAccount: { emailAddress: perfil.email, accountUuid: perfil.uuid } }));
    },
  };
  const receber = (usuario, corpo, config = { contribuicao: true, exigirConta: false }) => cu.receber({ usuario, corpo, cs, config, dep });
  return { home, cs, dep, chamadas, receber, fim: () => rmSync(home, { recursive: true, force: true }) };
}

test("lerCredenciais: só o login no formato do Claude Code entra, e só os campos conhecidos", () => {
  assert.equal(cu.lerCredenciais(null), null);
  assert.equal(cu.lerCredenciais({ accessToken: "curto", refreshToken: TOKEN("b") }), null);
  assert.equal(cu.lerCredenciais({ accessToken: TOKEN("a") }), null, "sem refreshToken não dá para o intermediário renovar");
  assert.equal(cu.lerCredenciais({ accessToken: `${TOKEN("a")}\n; rm -rf /`, refreshToken: TOKEN("b") }), null);
  const c = cu.lerCredenciais({ ...login(), scopes: ["user:inference", 7, "com espaço"], caminho: "/etc/shadow", subscriptionType: "max; ls" });
  assert.deepEqual(Object.keys(c).sort(), ["accessToken", "expiresAt", "rateLimitTier", "refreshToken", "scopes"]);
  assert.deepEqual(c.scopes, ["user:inference"]);
});

test("lerPerfil: de quem é a conta e se o plano é pago; conta sem identidade não entra", () => {
  assert.equal(cu.lerPerfil(null), null);
  assert.equal(cu.lerPerfil({ account: { uuid: "não é uuid" } }), null);
  const max = cu.lerPerfil(perfilDe("a", "Fulano@Empresa.com"));
  assert.deepEqual(max, { uuid: UUID("a"), email: "fulano@empresa.com", plano: "claude_max", pago: true, organizacao: UUID("9") });
  for (const tipo of ["claude_pro", "claude_team", "claude_enterprise"]) assert.equal(cu.lerPerfil(perfilDe("a", "a@b.co", tipo)).pago, true, tipo);
  assert.equal(cu.lerPerfil(perfilDe("a", "a@b.co", "claude_free")).pago, false);
  assert.equal(cu.lerPerfil({ account: { uuid: UUID("a") } }).pago, false, "sem organização não há plano");
  // Nome de plano que a lista ainda não conhece não barra quem a Anthropic marca como assinante.
  assert.equal(cu.lerPerfil({ account: { uuid: UUID("a"), has_claude_max: true }, organization: { organization_type: "claude_plano_novo" } }).pago, true);
  assert.equal(cu.lerPerfil({ account: { uuid: UUID("a"), has_claude_max: "true" }, organization: { organization_type: "claude_free" } }).pago, false, "só o `true` de verdade vale");
});

test("interruptores e exigência: só `true` liga; entrada fora do formato cai fora", () => {
  assert.deepEqual(cu.lerConfig(null), { contribuicao: false, exigirConta: false, tiramContas: [] });
  assert.deepEqual(cu.lerConfig({ porta: 18780, contribuicao: true, exigirConta: "sim" }), { contribuicao: true, exigirConta: false, tiramContas: [] });
  // Quem o admin marcou na máquina para tirar contas pelo app: só nomes de usuário, sem repetir, até o teto.
  assert.deepEqual(cu.lerConfig({ tiramContas: ["box-compartilhado", "Nome Ruim", "box-compartilhado", 7, null, "box-1", "../etc"] }).tiramContas, ["box-compartilhado", "box-1"]);
  assert.deepEqual(cu.lerConfig({ tiramContas: "box-1" }).tiramContas, [], "só lista vale");
  assert.equal(cu.lerConfig({ tiramContas: Array.from({ length: 40 }, (_, i) => `box-${i}`) }).tiramContas.length, cu.MAX_TIRAM_CONTAS);
  const e = cu.lerExigencia({ usuarios: { "box-c3": { exige: true }, "box-c1": { exige: false, cortesiaAte: "2026-12-18" }, "Nome Ruim": { exige: true }, "box-c9": "sim", "box-c5": { exige: 1, cortesiaAte: "amanhã" } } });
  assert.deepEqual([...e.keys()].sort(), ["box-c1", "box-c3", "box-c5"]);
  assert.deepEqual(e.get("box-c1"), { exige: false, cortesiaAte: "2026-12-18" });
  assert.deepEqual(e.get("box-c5"), { exige: false, cortesiaAte: null });
  assert.equal(cu.lerExigencia(null).size, 0);
});

test("situação do usuário: só é exigido quem tem regra, com a exigência ligada na máquina", () => {
  const exigencia = cu.lerExigencia({ usuarios: { "box-c3": { exige: true }, "box-c1": { exige: false, cortesiaAte: "2026-12-18" } } });
  const ligada = { contribuicao: true, exigirConta: true };
  const conta = (dono, extra = {}) => ({ id: "c-11111111", dono, ativa: true, logada: true, uso: { estado: "ok" }, ...extra });
  // Pagante sem conta: exigido e fora.
  assert.deepEqual(cu.situacaoDe("box-c3", [conta("box-c1")], ligada, exigencia), { aceitaContas: true, exige: true, emDia: false, suas: 0, validas: 0, cortesiaAte: null });
  // Pagante com conta dele: em dia. No limite de uso continua valendo (outra conta responde).
  assert.equal(cu.situacaoDe("box-c3", [conta("box-c3")], ligada, exigencia).emDia, true);
  assert.equal(cu.situacaoDe("box-c3", [conta("box-c3", { uso: { estado: "esgotada" } })], ligada, exigencia).emDia, true);
  // A conta dele caiu (login recusado), ou o admin desligou: não vale, e ele volta ao login.
  assert.deepEqual(cu.situacaoDe("box-c3", [conta("box-c3", { uso: { estado: "bloqueada" } })], ligada, exigencia), { aceitaContas: true, exige: true, emDia: false, suas: 1, validas: 0, cortesiaAte: null });
  assert.equal(cu.situacaoDe("box-c3", [conta("box-c3", { logada: false })], ligada, exigencia).emDia, false);
  assert.equal(cu.situacaoDe("box-c3", [conta("box-c3", { ativa: false })], ligada, exigencia).emDia, false);
  // Cortesia: dispensado, com a data até quando vale.
  assert.deepEqual(cu.situacaoDe("box-c1", [], ligada, exigencia), { aceitaContas: true, exige: false, emDia: true, suas: 0, validas: 0, cortesiaAte: "2026-12-18" });
  // Quem não está nas regras (as boxes do dono, ou uma regra que não chegou) nunca é barrado.
  assert.equal(cu.situacaoDe("box-1", [], ligada, exigencia).emDia, true);
  assert.equal(cu.situacaoDe("box-c3", [], ligada, new Map()).emDia, true);
  // Exigência desligada na máquina: ninguém é barrado, mesmo com regra.
  assert.deepEqual(cu.situacaoDe("box-c3", [], { contribuicao: false, exigirConta: false }, exigencia), { aceitaContas: false, exige: false, emDia: true, suas: 0, validas: 0, cortesiaAte: null });
});

test("entrega: a conta entra no registro do root com o dono, o login renovado e o número dela", async () => {
  const a = ambiente({ perfis: { [TOKEN("a")]: perfilDe("a", "cliente@exemplo.com") } });
  try {
    const r = await a.receber("box-c3", { claudeAiOauth: login("a") });
    assert.deepEqual(r, { status: 200, corpo: { n: 2, de_novo: false } }, "a Conta 1 é o login do root");
    const nova = a.cs.listar().contas.find((c) => c.dono === "box-c3");
    assert.equal(nova.contaUuid, UUID("a")); assert.equal(nova.numero, 2); assert.equal(nova.logada, true); assert.equal(nova.email, "cliente@exemplo.com");
    // O refreshToken girou antes de gravar: a cópia que ficou com o usuário não vale mais.
    assert.deepEqual(a.chamadas.renovar, [TOKEN("A")]);
    assert.equal(JSON.parse(readFileSync(path.join(nova.home, ".credentials.json"), "utf8")).claudeAiOauth.refreshToken, `${TOKEN("A")}-novo`);
    // O dono e a conta sobrevivem à releitura do registro.
    const relido = contasClaude.abrir({ base: path.join(a.home, ".local", "share", "meu-bot"), claudeHome: path.join(a.home, ".claude"), claudeJson: path.join(a.home, ".claude.json"), maxContas: 40 }).listar().contas.find((c) => c.id === nova.id);
    assert.equal(relido.dono, "box-c3"); assert.equal(relido.contaUuid, UUID("a"));
  } finally { a.fim(); }
});

test("entrega recusada: interruptor desligado, formato, plano gratuito e login que a Anthropic não aceita; nada é criado", async () => {
  const a = ambiente({ perfis: { [TOKEN("a")]: perfilDe("a", "gratis@exemplo.com", "claude_free"), [TOKEN("c")]: { account: {} }, [TOKEN("d")]: new Error("ETIMEDOUT") } });
  try {
    const codigo = async (...args) => { const r = await a.receber(...args); return [r.status, r.corpo.erro.codigo]; };
    assert.deepEqual(await codigo("box-c3", { claudeAiOauth: login("a") }, { contribuicao: false, exigirConta: true }), [403, "desligado"]);
    assert.deepEqual(a.chamadas.perfil, [], "desligada, a máquina nem pergunta à Anthropic");
    assert.deepEqual(await codigo("box-c3", { claudeAiOauth: { accessToken: "x" } }), [400, "formato"]);
    assert.deepEqual(await codigo("box-c3", null), [400, "formato"]);
    assert.deepEqual(await codigo("box-c3", { claudeAiOauth: login("a") }), [422, "plano"]);
    assert.deepEqual(await codigo("box-c3", { claudeAiOauth: login("c") }), [502, "perfil"]);
    assert.deepEqual(await codigo("box-c3", { claudeAiOauth: login("d") }), [502, "rede"]);
    // Token que a Anthropic recusa: renova uma vez e pergunta de novo; recusado outra vez, é o login.
    assert.deepEqual(await codigo("box-c3", { claudeAiOauth: login("b") }), [422, "login"]);
    assert.deepEqual(a.cs.listar().contas.map((c) => c.id), ["padrao"], "nenhuma conta ficou pela metade");
    assert.deepEqual(a.chamadas.gravar, []);
  } finally { a.fim(); }
});

test("entrega: token vencido é renovado uma vez para ler o perfil, e o login que fica é o mais novo", async () => {
  const a = ambiente({ perfis: { [`${TOKEN("a")}-novo`]: perfilDe("a", "cliente@exemplo.com", "claude_pro") } });
  try {
    const r = await a.receber("box-c3", { claudeAiOauth: login("a") });
    assert.equal(r.status, 200);
    assert.deepEqual(a.chamadas.perfil, [TOKEN("a"), `${TOKEN("a")}-novo`]);
    const nova = a.cs.listar().contas.find((c) => c.dono === "box-c3");
    assert.equal(JSON.parse(readFileSync(path.join(nova.home, ".credentials.json"), "utf8")).claudeAiOauth.accessToken, `${TOKEN("a")}-novo-novo`);
  } finally { a.fim(); }
});

test("entrega: a mesma conta de outro dono é recusada; do mesmo dono, troca o login e desbloqueia", async () => {
  const a = ambiente({ perfis: { [TOKEN("a")]: perfilDe("a", "cliente@exemplo.com"), [TOKEN("b")]: perfilDe("a", "cliente@exemplo.com"), [TOKEN("c")]: perfilDe("c", "CLIENTE@exemplo.com") } });
  try {
    assert.equal((await a.receber("box-c3", { claudeAiOauth: login("a") })).status, 200);
    const conta = a.cs.listar().contas.find((c) => c.dono === "box-c3");
    // Outro usuário com a mesma conta (pelo uuid ou pelo e-mail): recusa, sem dizer de quem ela é.
    for (const letra of ["b", "c"]) {
      const r = await a.receber("box-c1", { claudeAiOauth: login(letra) });
      assert.deepEqual([r.status, r.corpo.erro.codigo], [409, "repetida"]);
      assert.doesNotMatch(JSON.stringify(r.corpo), /box-c3|exemplo/);
    }
    // A conta caiu (o login foi recusado na renovação) e o dono entra de novo: mesma Conta, login novo, de volta ao rodízio.
    a.cs.marcar(conta.id, "bloqueada", "login");
    assert.equal(a.cs.listar().contas.find((c) => c.id === conta.id).uso.estado, "bloqueada");
    const r = await a.receber("box-c3", { claudeAiOauth: login("b") });
    assert.deepEqual(r, { status: 200, corpo: { n: conta.numero, de_novo: true } });
    const depois = a.cs.listar().contas.filter((c) => c.dono === "box-c3");
    assert.equal(depois.length, 1); assert.notEqual(depois[0].uso.estado, "bloqueada");
    assert.equal(JSON.parse(readFileSync(path.join(conta.home, ".credentials.json"), "utf8")).claudeAiOauth.refreshToken, `${TOKEN("B")}-novo`);
  } finally { a.fim(); }
});

test("entrega: sem limite de contas por usuário; outro usuário também entra com a dele", async () => {
  const letras = ["a", "b", "c", "d", "e"];
  const a = ambiente({ perfis: Object.fromEntries(letras.map((l) => [TOKEN(l), perfilDe(l, `${l}@exemplo.com`)])) });
  try {
    for (const l of letras.slice(0, 4)) assert.equal((await a.receber("box-c3", { claudeAiOauth: login(l) })).status, 200);
    assert.equal(a.cs.listar().contas.filter((c) => c.dono === "box-c3").length, 4);
    assert.equal((await a.receber("box-c1", { claudeAiOauth: login("e") })).status, 200);
  } finally { a.fim(); }
});

test("entrega: dois usuários com a mesma conta ao mesmo tempo, só um entra", async () => {
  const a = ambiente({ perfis: { [TOKEN("a")]: perfilDe("a", "cliente@exemplo.com"), [TOKEN("b")]: perfilDe("a", "cliente@exemplo.com") } });
  try {
    const [r1, r2] = await Promise.all([a.receber("box-c3", { claudeAiOauth: login("a") }), a.receber("box-c1", { claudeAiOauth: login("b") })]);
    assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);
    assert.equal(a.chamadas.renovar.length, 1, "quem chegou depois é recusado antes de o login dele girar");
    assert.equal(a.cs.listar().contas.filter((c) => c.contaUuid === UUID("a")).length, 1);
  } finally { a.fim(); }
});

test("entrega: falha ao guardar depois de girar o login devolve erro que diz que o login deixou de valer", async () => {
  const a = ambiente({ perfis: { [TOKEN("a")]: perfilDe("a", "cliente@exemplo.com") } });
  try {
    a.dep.gravar = () => { throw new Error("disco cheio"); };
    const r = await a.receber("box-c3", { claudeAiOauth: login("a") });
    assert.deepEqual([r.status, r.corpo.erro.codigo], [500, "registro"]);
    assert.match(r.corpo.erro.mensagem, /disco cheio.*o login que você fez deixou de valer: entre de novo/);
    assert.deepEqual(a.chamadas.renovar, [TOKEN("A")]);
    assert.deepEqual(a.cs.listar().contas.map((c) => c.id), ["padrao"], "a conta que não deu para guardar não fica pela metade no rodízio");
  } finally { a.fim(); }
});

test("entrega: sem lugar no registro, a recusa vem antes de girar o login, que continua valendo", async () => {
  const a = ambiente({ perfis: { [TOKEN("a")]: perfilDe("a", "cliente@exemplo.com") } });
  try {
    a.cs.criar = () => { throw new Error("no máximo 40 contas por máquina"); };
    const r = await a.receber("box-c3", { claudeAiOauth: login("a") });
    assert.deepEqual([r.status, r.corpo.erro.codigo], [500, "registro"]);
    assert.match(r.corpo.erro.mensagem, /no máximo 40 contas.*o seu login continua valendo/);
    assert.deepEqual(a.chamadas.renovar, [], "o refreshToken não girou");
  } finally { a.fim(); }
});

test("entrega: a renovação falha e a conta nova não fica reservada; a de quem entrou de novo fica como estava", async () => {
  const a = ambiente({ perfis: { [TOKEN("a")]: perfilDe("a", "cliente@exemplo.com"), [TOKEN("b")]: perfilDe("a", "cliente@exemplo.com") } });
  try {
    const renovar = a.dep.renovar;
    a.dep.renovar = async () => { throw new Error("ETIMEDOUT"); };
    let r = await a.receber("box-c3", { claudeAiOauth: login("a") });
    assert.deepEqual([r.status, r.corpo.erro.codigo], [502, "rede"]);
    assert.deepEqual(a.cs.listar().contas.map((c) => c.id), ["padrao"]);
    a.dep.renovar = renovar;
    assert.equal((await a.receber("box-c3", { claudeAiOauth: login("a") })).status, 200);
    const conta = a.cs.listar().contas.find((c) => c.dono === "box-c3");
    a.dep.renovar = async () => { throw Object.assign(new Error("recusado"), { login: true }); };
    r = await a.receber("box-c3", { claudeAiOauth: login("b") });
    assert.deepEqual([r.status, r.corpo.erro.codigo], [422, "login"]);
    assert.equal(JSON.parse(readFileSync(path.join(conta.home, ".credentials.json"), "utf8")).claudeAiOauth.refreshToken, `${TOKEN("A")}-novo`, "o login que já estava lá não é trocado por um que não renovou");
  } finally { a.fim(); }
});

test("tirar do rodízio: quem o admin marcou na máquina (box feita à mão) tira como o super admin; os demais continuam recusados", () => {
  const exigencia = cu.lerExigencia({ usuarios: { "box-c3": { exige: true }, "box-c4": { exige: false, tiraContas: true } } });
  const config = cu.lerConfig({ contribuicao: true, tiramContas: ["box-compartilhado"] });
  assert.deepEqual(["box-compartilhado", "box-c4", "box-c3", "box-1", "root"].map((u) => cu.podeTirar(u, exigencia, config)), [true, true, false, false, false]);
  // Sem a lista (app de antes chamando com dois argumentos, ou config sem a marca), só a marca da conta vale.
  assert.equal(cu.podeTirar("box-compartilhado", exigencia), false);
  assert.equal(cu.podeTirar("box-compartilhado", exigencia, cu.lerConfig({ contribuicao: true })), false);
  assert.equal(cu.podeTirar("box-compartilhado", exigencia, { tiramContas: "box-compartilhado" }), false, "só lista vale");
  const contas = [{ id: "padrao", numero: 1, ativa: true }, { id: "c-aaaaaaaa", numero: 3, ativa: true, dono: "box-c3" }];
  const cs = { listar: () => ({ contas: [...contas] }), remover: (id) => { const i = contas.findIndex((c) => c.id === id); if (i < 0) return false; contas.splice(i, 1); return true; } };
  assert.equal(cu.tirar({ usuario: "box-c3", n: 3, cs, exigencia, config }).status, 403, "o dono da conta, sem marca, não tira");
  assert.equal(cu.tirar({ usuario: "box-compartilhado", n: 3, cs, exigencia }).status, 403, "sem o config, a box feita à mão não tira");
  assert.equal(cu.tirar({ usuario: "box-compartilhado", n: 1, cs, exigencia, config }).corpo.erro.codigo, "fixa", "a do login do root continua sem sair");
  assert.deepEqual(cu.tirar({ usuario: "box-compartilhado", n: 3, cs, exigencia, config }), { status: 200, corpo: { n: 3 }, id: "c-aaaaaaaa", dono: "box-c3" });
  assert.deepEqual(contas.map((c) => c.id), ["padrao"]);
});

test("tirar do rodízio: só quem a conta-api marcou (o super admin), pelo número da tela; a do login do root não sai", () => {
  const exigencia = cu.lerExigencia({ usuarios: { "box-1": { exige: false, tiraContas: true }, "box-c3": { exige: true }, "box-c5": { exige: false, tiraContas: "sim" }, "box-c7": { exige: false, tiraContas: 1 } } });
  assert.deepEqual(exigencia.get("box-1"), { exige: false, cortesiaAte: null, tiraContas: true });
  assert.deepEqual(exigencia.get("box-c3"), { exige: true, cortesiaAte: null }, "nos demais o campo nem existe");
  assert.deepEqual([cu.podeTirar("box-1", exigencia), cu.podeTirar("box-c3", exigencia), cu.podeTirar("box-c5", exigencia), cu.podeTirar("box-c7", exigencia), cu.podeTirar("box-c9", exigencia)], [true, false, false, false, false], "só `true` vale; usuário sem regra não tira");

  const registro = () => {
    const contas = [
      { id: "global", global: true },
      { id: "padrao", numero: 1, ativa: true },
      { id: "c-aaaaaaaa", numero: 2, ativa: true, dono: "box-c3" },
      { id: "c-bbbbbbbb", numero: 5, ativa: false },
      { id: "c-cccccccc", ativa: true },
    ];
    const removidas = [];
    return { contas, removidas, listar: () => ({ contas: [...contas] }), remover: (id) => { if (id === "c-quebrada") throw new Error("disco cheio"); const i = contas.findIndex((c) => c.id === id); if (i < 0) return false; contas.splice(i, 1); removidas.push(id); return true; } };
  };
  const cs = registro();
  assert.deepEqual(cu.numeradas(cs.listar().contas).map((x) => [x.c.id, x.n, x.fixo]), [["padrao", 1, true], ["c-aaaaaaaa", 2, true], ["c-bbbbbbbb", 5, true], ["c-cccccccc", 4, false]], "o número gravado; sem ele, a posição (a global não conta)");
  assert.deepEqual(cu.numeradas(cs.listar().contas).map((x) => cu.saiPeloApp(x)), [false, true, true, false], "a do login do root e a de número pela posição não saem pelo app");
  assert.deepEqual(cu.numeradas(null), []);
  const tirar = (usuario, n, reg = cs) => cu.tirar({ usuario, n, cs: reg, exigencia });
  const codigo = (r) => (r.status === 200 ? "ok" : `${r.status} ${r.corpo.erro.codigo}`);
  // Quem não é super admin não tira nem a própria conta; nada sai.
  assert.equal(codigo(tirar("box-c3", 2)), "403 so_super");
  assert.equal(codigo(tirar("box-c9", 2)), "403 so_super");
  assert.equal(codigo(tirar("root", 2)), "403 so_super");
  assert.deepEqual(cs.removidas, []);
  // O super admin: número que não existe, número fora da régua e a conta do login do root.
  assert.equal(codigo(tirar("box-1", 3)), "404 conta");
  for (const ruim of [0, -1, 1.5, NaN, "2", null]) assert.equal(codigo(tirar("box-1", ruim)), "400 conta");
  const fixa = tirar("box-1", 1);
  assert.equal(codigo(fixa), "409 fixa"); assert.match(fixa.corpo.erro.mensagem, /login do root/);
  assert.deepEqual(cs.removidas, []);
  // Sai a conta de um participante (o log sabe de quem era) e uma desligada do rodízio.
  assert.deepEqual(tirar("box-1", 2), { status: 200, corpo: { n: 2 }, id: "c-aaaaaaaa", dono: "box-c3" });
  assert.deepEqual(tirar("box-1", 5), { status: 200, corpo: { n: 5 }, id: "c-bbbbbbbb", dono: null });
  assert.deepEqual(cs.removidas, ["c-aaaaaaaa", "c-bbbbbbbb"]);
  assert.equal(codigo(tirar("box-1", 5)), "404 conta", "de novo: já saiu");
  // A conta sem número gravado (registro de antes) passou a ocupar a posição 2: pelo número da posição ninguém tira.
  assert.equal(codigo(tirar("box-1", 2)), "409 sem_numero");
  assert.deepEqual(cs.removidas, ["c-aaaaaaaa", "c-bbbbbbbb"]);
  // O registro falhou ou não achou a conta: a recusa diz, e nada lança.
  const quebrado = registro(); quebrado.contas.push({ id: "c-quebrada", numero: 9, ativa: true });
  const falha = tirar("box-1", 9, quebrado);
  assert.equal(codigo(falha), "500 registro"); assert.match(falha.corpo.erro.mensagem, /disco cheio/);
  assert.equal(codigo(tirar("box-1", 2, { listar: () => { throw new Error("registro ilegível"); }, remover: () => true })), "500 registro");
  assert.equal(codigo(tirar("box-1", 2, { listar: () => ({ contas: [{ id: "c-sumiu", numero: 2 }] }), remover: () => false })), "404 conta");
  // A rota: só um número de 1 a 999 depois de /contas/.
  for (const [url, n] of [["/meu-bot/rodizio/contas/3", "3"], ["/meu-bot/rodizio/contas/999", "999"]]) assert.equal(cu.ROTA_TIRAR_RE.exec(url)[1], n);
  for (const url of ["/meu-bot/rodizio/contas", "/meu-bot/rodizio/contas/", "/meu-bot/rodizio/contas/0", "/meu-bot/rodizio/contas/03", "/meu-bot/rodizio/contas/1000", "/meu-bot/rodizio/contas/3/x", "/meu-bot/rodizio/contas/c-aaaaaaaa", "/meu-bot/rodizio/contas/3?x=1", "/meu-bot/rodizio/contas/padrao"]) assert.equal(cu.ROTA_TIRAR_RE.test(url), false, url);
});

// ---- O modelo mais avançado como adicional (17 dez 2026)

test("exigência: o direito ao modelo mais avançado só entra como true ou false; sem o campo, a regra fica como era", () => {
  const e = cu.lerExigencia({ usuarios: { "box-c1": { exige: false, modeloAvancado: false }, "box-c2": { exige: true, modeloAvancado: true }, "box-c3": { exige: true }, "box-c4": { exige: false, modeloAvancado: "não" }, "box-c5": { exige: false, modeloAvancado: 0 }, "box-c6": { exige: false, modeloAvancado: null } } });
  assert.deepEqual(e.get("box-c1"), { exige: false, cortesiaAte: null, modeloAvancado: false });
  assert.deepEqual(e.get("box-c2"), { exige: true, cortesiaAte: null, modeloAvancado: true });
  for (const u of ["box-c3", "box-c4", "box-c5", "box-c6"]) assert.equal("modeloAvancado" in e.get(u), false, `${u}: valor torto não barra ninguém`);
  assert.deepEqual(["box-c1", "box-c2", "box-c3", "box-c9"].map((u) => cu.modeloAvancadoDe(u, e)), [false, true, null, null]);
});

test("modelo barrado: só o degrau do topo, e só para quem a regra diz que não tem o adicional", () => {
  const sem = { exige: false, cortesiaAte: null, modeloAvancado: false };
  const corpo = (model, extra = {}) => Buffer.from(JSON.stringify({ model, max_tokens: 10, messages: [{ role: "user", content: "oi" }], ...extra }));
  // O topo, pelo nome inteiro, com sufixo, com data, pelo apelido, e o irmão dele.
  for (const m of ["claude-fable-5-2", "claude-fable-5-2[1m]", "claude-fable-5-2-20261101", "fable", "Claude-Fable-5-2", "claude-mythos-5-2"]) assert.deepEqual(cu.modeloBarrado(sem, corpo(m)), { modelo: m }, m);
  // Os degraus de baixo, modelo de outra família e pedido sem modelo seguem (a Anthropic responde o que for).
  for (const m of ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-3-5-haiku-20241022", "modelo-novo-x", ""]) assert.equal(cu.modeloBarrado(sem, corpo(m)), null, m);
  assert.equal(cu.modeloBarrado(sem, Buffer.from(JSON.stringify({ messages: [] }))), null);
  assert.equal(cu.modeloBarrado(sem, Buffer.from(JSON.stringify({ model: 7 }))), null);
  // O nome do topo dentro da conversa (texto, ferramenta, subagente pedido) não é o modelo do pedido.
  const conversa = { messages: [{ role: "user", content: "use o claude-fable-5-2" }, { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "Agent", input: { model: "fable", prompt: "x" } }] }], metadata: { model: "claude-fable-5-2" } };
  assert.equal(cu.modeloBarrado(sem, corpo("claude-opus-5-5", conversa)), null);
  // Chave repetida: vale a última, como para quem lê o JSON depois.
  assert.deepEqual(cu.modeloBarrado(sem, Buffer.from('{"model":"claude-opus-5-5","model":"claude-fable-5-2"}')), { modelo: "claude-fable-5-2" });
  assert.equal(cu.modeloBarrado(sem, Buffer.from('{"model":"claude-fable-5-2","model":"claude-opus-5-5"}')), null);
  assert.equal(cu.modeloBarrado(sem, corpo(`claude-fable-${"x".repeat(200)}`)).modelo.length, 80, "o nome que vai para o log tem teto");
  // Quem tem o adicional, quem não tem regra e regra sem o campo: o corpo nem é lido.
  for (const regra of [{ ...sem, modeloAvancado: true }, { exige: true, cortesiaAte: null }, undefined, null]) {
    assert.equal(cu.modeloBarrado(regra, corpo("claude-fable-5-2")), null);
    assert.equal(cu.modeloBarrado(regra, Buffer.from("isto não é JSON")), null);
  }
});

test("modelo barrado: corpo comprimido é aberto; o que não se lê não segue para quem não tem o adicional", () => {
  const sem = { exige: false, cortesiaAte: null, modeloAvancado: false };
  const j = Buffer.from(JSON.stringify({ model: "claude-fable-5-2", messages: [] }));
  const opus = Buffer.from(JSON.stringify({ model: "claude-opus-5-5", messages: [] }));
  for (const [enc, f] of [["gzip", zlib.gzipSync], ["br", zlib.brotliCompressSync], ["deflate", zlib.deflateSync], ["GZIP", zlib.gzipSync]]) {
    assert.deepEqual(cu.modeloBarrado(sem, f(j), enc), { modelo: "claude-fable-5-2" }, enc);
    assert.equal(cu.modeloBarrado(sem, f(opus), enc), null, enc);
  }
  assert.equal(cu.modeloBarrado(sem, opus, "identity"), null);
  // O `content-encoding` segue para a Anthropic: o que este arquivo não abre passaria com o modelo que fosse.
  for (const [b, enc] of [[j, "zstd"], [j, "gzip, br"], [j, "gzip"], [Buffer.from("texto"), ""], [Buffer.from(""), ""], [Buffer.from("[1,2]"), ""], [Buffer.from('"claude-fable-5-2"'), ""], [Buffer.from("null"), ""]]) assert.deepEqual(cu.modeloBarrado(sem, b, enc), { ilegivel: true }, `${enc}: ${b.toString().slice(0, 12)}`);
  // Corpo que abre além do teto não derruba o intermediário: é tratado como ilegível.
  const bomba = zlib.gzipSync(Buffer.alloc(70 * 1024 * 1024, 32));
  assert.ok(bomba.length < 1024 * 1024);
  assert.deepEqual(cu.modeloBarrado(sem, bomba, "gzip"), { ilegivel: true });
  assert.match(cu.MSG_SEM_MODELO, /adicional do Claude Code Compartilhado/);
});

test("conferir tudo: só quem tira contas; lê as contas ligadas e com login, grava as janelas e não mexe na que falhou", async () => {
  const exigencia = cu.lerExigencia({ usuarios: { "box-1": { exige: false, tiraContas: true }, "box-c3": { exige: true } } });
  const contas = [
    { id: "global", global: true, ativa: true, logada: true },
    { id: "padrao", numero: 1, ativa: true, logada: true },
    { id: "c-aaaaaaaa", numero: 2, ativa: true, logada: true, dono: "box-c3" },
    { id: "c-bbbbbbbb", numero: 3, ativa: false, logada: true },
    { id: "c-cccccccc", numero: 4, ativa: true, logada: false },
    { id: "c-dddddddd", numero: 5, ativa: true, logada: true },
    { id: "c-eeeeeeee", numero: 6, ativa: true, logada: true },
  ];
  const gravadas = []; const lidas = []; const falhas = []; const marcadas = [];
  const cs = { listar: () => ({ contas }), registrarUso: (id, j) => gravadas.push([id, j]), marcar: (...a) => marcadas.push(a) };
  let relogio = 1_800_000_000_000;
  const dep = {
    token: async (c) => { if (c.id === "c-dddddddd") throw Object.assign(new Error("renovação recusada (400)"), { login: true }); return `tok-${c.id}`; },
    uso: async (t) => {
      lidas.push(t);
      if (t === "tok-c-eeeeeeee") return null;
      return t === "tok-padrao" ? { sessao: { pct: 100, resets: 1_800_005_400 }, semanal: { pct: 65, resets: 1_800_500_000 } } : { sessao: { pct: null, resets: null }, semanal: { pct: 29, resets: 1_800_600_000 } };
    },
    falhou: (c, e) => falhas.push([c.id, e.message]),
    agoraMs: () => relogio,
  };
  const estado = { em: 0, rodando: false };
  const conferir = (usuario, e = estado, d = dep, reg = cs) => cu.conferirTudo({ usuario, cs: reg, exigencia, config: cu.lerConfig({}), dep: d, estado: e });
  assert.equal(cu.ROTA_CONFERIR, "/meu-bot/rodizio/conferir");

  // Participante (mesmo dono de uma conta) e usuário sem regra: recusados antes de qualquer leitura.
  for (const u of ["box-c3", "box-c9", "root"]) assert.deepEqual(await conferir(u), { status: 403, corpo: { erro: { codigo: "so_super", mensagem: "só um super admin confere as contas do rodízio desta máquina" } } });
  assert.deepEqual([lidas, gravadas, estado], [[], [], { em: 0, rodando: false }], "a recusa não lê nada nem gasta o intervalo");

  // O super admin: as quatro ligadas e com login são tentadas; a desligada, a sem login e a global ficam de fora.
  assert.deepEqual(await conferir("box-1"), { status: 200, corpo: { conferidas: 2, falhas: 2 } });
  assert.deepEqual(lidas.slice().sort(), ["tok-c-aaaaaaaa", "tok-c-eeeeeeee", "tok-padrao"]);
  assert.deepEqual(gravadas.slice().sort((a, b) => a[0].localeCompare(b[0])), [
    ["c-aaaaaaaa", { sessao: undefined, semanal: { pct: 29, resets: 1_800_600_000 } }],
    ["padrao", { sessao: { pct: 100, resets: 1_800_005_400 }, semanal: { pct: 65, resets: 1_800_500_000 } }],
  ], "janela sem percentual não é gravada");
  assert.deepEqual(falhas.slice().sort((a, b) => a[0].localeCompare(b[0])), [["c-dddddddd", "renovação recusada (400)"], ["c-eeeeeeee", "a resposta veio sem as janelas de uso"]]);
  assert.deepEqual(marcadas, [], "nem o login recusado tira a conta do rodízio por aqui");
  assert.deepEqual(estado, { em: relogio, rodando: false });

  // Um pedido a cada 30 s na máquina: antes disso, a recusa diz quanto falta e nada é lido.
  lidas.length = 0;
  assert.deepEqual((await conferir("box-1")).corpo.erro, { codigo: "cedo", mensagem: "as contas acabaram de ser conferidas; tente de novo em 30 s" });
  relogio += 29_001;
  assert.deepEqual((await conferir("box-1")).corpo.erro, { codigo: "cedo", mensagem: "as contas acabaram de ser conferidas; tente de novo em 1 s" });
  assert.deepEqual(lidas, []);
  relogio += 999;
  assert.equal((await conferir("box-1")).status, 200);
  assert.equal(lidas.length, 3);

  // Um por vez; registro que não se lê; e a resposta não leva nada que identifique conta.
  assert.deepEqual(await conferir("box-1", { em: 0, rodando: true }), { status: 429, corpo: { erro: { codigo: "ocupado", mensagem: "as contas já estão sendo conferidas; aguarde" } } });
  const quebrado = await conferir("box-1", { em: 0, rodando: false }, dep, { listar: () => { throw new Error("disco"); } });
  assert.deepEqual([quebrado.status, quebrado.corpo.erro.codigo], [500, "registro"]);
  assert.doesNotMatch(JSON.stringify(await conferir("box-1", { em: 0, rodando: false })), /padrao|c-[a-f]{8}|box-|tok-/);
});

test("conferir tudo: conta que não responde no prazo não segura as outras, e o prazo do pedido deixa o resto como estava", async () => {
  const exigencia = cu.lerExigencia({ usuarios: { "box-1": { exige: false, tiraContas: true } } });
  const contas = ["padrao", "c-aaaaaaaa", "c-bbbbbbbb"].map((id, i) => ({ id, numero: i + 1, ativa: true, logada: true }));
  const gravadas = [];
  const cs = { listar: () => ({ contas }), registrarUso: (id) => gravadas.push(id) };
  const janelas = { sessao: { pct: 10, resets: null }, semanal: { pct: 20, resets: null } };
  // A segunda conta nunca responde: passa do prazo dela, conta como falha, e o pedido termina.
  const e1 = { em: 0, rodando: false };
  const lenta = { token: async (c) => c.id, uso: (t) => (t === "c-aaaaaaaa" ? new Promise(() => {}) : Promise.resolve(janelas)), prazoDaContaMs: 30 };
  assert.deepEqual(await cu.conferirTudo({ usuario: "box-1", cs, exigencia, dep: lenta, estado: e1 }), { status: 200, corpo: { conferidas: 2, falhas: 1 } });
  assert.deepEqual([gravadas.slice().sort(), e1.rodando], [["c-bbbbbbbb", "padrao"], false]);
  // Prazo do pedido estourado: as que ainda não foram lidas nem são tentadas.
  gravadas.length = 0;
  let t = 0; const tentadas = [];
  const tarde = { token: async (c) => { tentadas.push(c.id); return c.id; }, uso: async () => janelas, agoraMs: () => (t += 100), prazoMs: 150 };
  assert.deepEqual(await cu.conferirTudo({ usuario: "box-1", cs, exigencia, dep: tarde, estado: { em: 0, rodando: false } }), { status: 200, corpo: { conferidas: 1, falhas: 2 } });
  assert.deepEqual([tentadas, gravadas], [["padrao"], ["padrao"]]);
});
