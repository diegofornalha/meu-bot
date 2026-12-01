import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
// O intermediário lê a pasta do root na carga: aponta para uma descartável antes.
const etc = mkdtempSync(path.join(tmpdir(), "cg-etc-"));
process.env.MEU_BOT_CLAUDE_GLOBAL_ETC = etc;
const relay = require("../../backend-colima/claude-global.js");
const core = require("../../dist/main/admin/claude-global-core.js");
const { TUTORIAIS, emptyContext, emptyFlags, guideView } = await import("../../dist/renderer/lib/tutoriais.js");

test("intermediário: só passam os caminhos de conversa; a API OAuth do root (criar chave, uso, perfil) não", () => {
  const passa = (u) => relay.PERMITIDO.some((re) => re.test(u));
  for (const u of ["/v1/messages", "/v1/messages?beta=true", "/v1/messages/count_tokens?beta=true", "/v1/models"]) assert.ok(passa(u), u);
  for (const u of ["/api/oauth/claude_cli/create_api_key", "/api/oauth/usage", "/api/oauth/profile", "/v1/organizations", "/v1/messages/../../api/oauth/usage", "/v1/messagesx"]) assert.ok(!passa(u), u);
});

test("intermediário: a chave do usuário vira o token do root; nada do usuário segue para fora", () => {
  const h = relay.cabecalhos({ headers: { authorization: "Bearer CHAVE", "x-api-key": "k", cookie: "c=1", host: "127.0.0.1", "anthropic-beta": "a-1,b-2", "anthropic-version": "2023-06-01" } }, "TOKEN-DO-ROOT", 10);
  assert.equal(h.authorization, "Bearer TOKEN-DO-ROOT");
  assert.equal(h["x-api-key"], undefined); assert.equal(h.cookie, undefined); assert.equal(h.host, undefined);
  assert.deepEqual(h["anthropic-beta"].split(","), ["a-1", "b-2", "oauth-2025-04-20"]);
  assert.equal(h["anthropic-version"], "2023-06-01"); assert.equal(h["content-length"], "10");
});

test("intermediário: a chave abre só para o dono dela; chave errada ou fora do formato não abre", () => {
  mkdirSync(path.join(etc, "chaves"), { recursive: true });
  const k = "a".repeat(48); writeFileSync(path.join(etc, "chaves", "box-2"), k);
  writeFileSync(path.join(etc, "chaves", "Nome Ruim"), "b".repeat(48));
  assert.equal(relay.usuarioDaChave({ headers: { authorization: `Bearer ${k}` } }), "box-2");
  assert.equal(relay.usuarioDaChave({ headers: { "x-api-key": k } }), "box-2");
  assert.equal(relay.usuarioDaChave({ headers: { authorization: `Bearer ${"b".repeat(48)}` } }), null, "nome de usuário inválido não vale");
  assert.equal(relay.usuarioDaChave({ headers: { authorization: "Bearer curta" } }), null);
  assert.equal(relay.usuarioDaChave({ headers: {} }), null);
});

test("scripts do root: a chave fica em /etc (600) e na pasta do usuário (gravada por ele, 600), nunca na saída", () => {
  const sh = core.cgLigarSh("box-3");
  assert.match(sh, /chmod 600 \/etc\/meu-bot\/claude-global\/chaves\/box-3/);
  // Dentro do home só o usuário escreve (symlink plantado não leva o root a lugar nenhum); umask 077 dá o 0600.
  assert.match(sh, /runuser -u box-3 -- sh -c 'umask 077; .*cat > "\$1\.tmp" && mv -f "\$1\.tmp" "\$1"'/, "quem grava no home é o usuário");
  assert.doesNotMatch(sh, /chown/, "o root não dá chown dentro do home");
  assert.doesNotMatch(sh, /os\.environ\["A"\]/, "o python do root nunca recebe o caminho do home");
  assert.doesNotMatch(sh, /echo [^\n]*\$K/, "a chave nunca vai para a saída");
  assert.match(sh, /^echo "GLOBAL=ok"$/m);
  assert.throws(() => core.cgLigarSh("box-3; rm -rf /"), /inválido/);
  assert.match(core.cgDesligarSh("box-3"), /rm -f \/etc\/meu-bot\/claude-global\/chaves\/box-3/);
  assert.match(core.cgDesligarSh("box-3"), /runuser -u box-3 -- rm -f "\$H\/\.local\/share\/meu-bot\/claude-global\.json"/, "no home, o rm também é do usuário");
  assert.throws(() => core.cgContaRemoverSh("padrao"), /inválida/, "o login do root não sai do rodízio");
});

test("estado: lê a linha ESTADO= e descarta usuário com nome inválido", () => {
  const e = core.lerEstado(`x\nESTADO=${JSON.stringify({ instalado: true, ativo: true, porta: 18780, login: true, email: "a@b.c", plano: "team", contas: [], usuarios: [{ nome: "box-1", ligado: true, chamadas: 3, ultima: 1, limites: 0 }, { nome: "x;y", ligado: true }] })}\n`);
  assert.equal(e.porta, 18780); assert.equal(e.usuarios.length, 1);
  assert.equal(core.lerEstado("NAOROOT\n"), null);
});

test("tutorial 1 só confirma a sessão: com o global do admin, já vem concluído", () => {
  const t1 = TUTORIAIS.find((x) => x.id === "claude-login");
  const ctx = (claude) => ({ ...emptyContext(), claude: { ...emptyContext().claude, ...claude } });
  assert.equal(guideView(t1, null, emptyFlags(), ctx({ loggedIn: true, email: "admin@x.com", global: true })).finished, true);
  assert.equal(guideView(t1, null, emptyFlags(), ctx({ loggedIn: true, email: "eu@x.com", global: false })).finished, false, "conta própria: falta a primeira resposta");
  assert.equal(guideView(t1, null, emptyFlags(), ctx({ loggedIn: false, global: false })).current, 0);
});

test("intermediário: o uso da conta do root vem dos cabeçalhos da resposta (vale o limiar do rodízio)", () => {
  const orig = relay.anotarUsoDaConta;
  // A função usa o registro do root; aqui só confere a leitura dos cabeçalhos por um registro falso.
  const fake = { headers: { "anthropic-ratelimit-unified-5h-utilization": "0.16", "anthropic-ratelimit-unified-5h-reset": "1793312400", "anthropic-ratelimit-unified-7d-utilization": "0.91", "anthropic-ratelimit-unified-7d-reset": "1793757600" } };
  assert.equal(typeof orig, "function");
  assert.doesNotThrow(() => orig({ id: "padrao" }, fake), "sem registro gravável, não derruba a resposta");
  assert.doesNotThrow(() => orig({ id: "padrao" }, { headers: {} }));
});

test("limiares do rodízio do root: só números de 50 a 100 e as duas estratégias", () => {
  assert.match(core.cgLimiaresSh({ sessao: 85 }), /definirLimiares\(\{"sessao":85\}\)/);
  assert.match(core.cgLimiaresSh({ estrategia: "folga" }), /"estrategia":"folga"/);
  assert.throws(() => core.cgLimiaresSh({ sessao: 20 }), /50 a 100/);
  assert.throws(() => core.cgLimiaresSh({ estrategia: "x" }), /inválida/);
});

test("rodízio do root: ordem, ligar/desligar e conferir, como o tutorial 2 (o login do root não entra na ordem)", () => {
  assert.match(core.cgContaEditarSh({ ordem: ["c-aaaaaaaa", "c-bbbbbbbb"] }), /r\.reordenar\(\["c-aaaaaaaa","c-bbbbbbbb"\]\)/);
  assert.throws(() => core.cgContaEditarSh({ ordem: ["padrao", "c-aaaaaaaa"] }), /ordem inválida/);
  assert.match(core.cgContaEditarSh({ id: "c-aaaaaaaa", ativa: false }), /r\.atualizar\("c-aaaaaaaa", \{ ativa: false \}\)/);
  assert.match(core.cgContaEditarSh({ id: "padrao", conferir: true }), /r\.conferir\("padrao"\)/);
  assert.throws(() => core.cgContaEditarSh({ id: "c-aaaaaaaa'); process.exit(); ('", ativa: true }), /inválido/);
  assert.throws(() => core.cgContaEditarSh({}), /inválido/);
});

test("intermediário: todas as contas no limite → 429 com os cabeçalhos de limite da Anthropic (status rejected, reset) e a hora na mensagem", () => {
  const cab = {}; let corpo = "";
  const res = { writeHead: (st, h) => { cab.status = st; Object.assign(cab, h); }, end: (b) => { corpo = b; } };
  const ate = Math.floor(Date.now() / 1000) + 1800;
  const reset = relay.respostaEsgotado(res, ate);
  assert.equal(reset, ate);
  assert.equal(cab.status, 429);
  assert.equal(cab["anthropic-ratelimit-unified-status"], "rejected", "é isto que faz o Claude Code emitir o rate_limit_event rejeitado em vez de tentar de novo");
  assert.equal(cab["anthropic-ratelimit-unified-reset"], String(ate));
  assert.equal(cab["anthropic-ratelimit-unified-representative-window"], "five_hour");
  assert.ok(Number(cab["retry-after"]) > 1700 && Number(cab["retry-after"]) <= 1800);
  const j = JSON.parse(corpo);
  assert.equal(j.error.type, "rate_limit_error");
  assert.match(j.error.message, /no limite até \d{2}:\d{2}/);
  // Sem `ate` conhecido: o padrão do rodízio (60 min), nunca um reset no passado.
  const r2 = relay.respostaEsgotado(res, null);
  assert.ok(r2 > Math.floor(Date.now() / 1000) + 3000);
  const r3 = relay.respostaEsgotado(res, Math.floor(Date.now() / 1000) - 10);
  assert.ok(r3 > Math.floor(Date.now() / 1000));
});

test("intermediário: só o 429 de limite da assinatura tira a conta do rodízio; o passageiro da Anthropic não", () => {
  const r = (headers) => ({ statusCode: 429, headers });
  assert.equal(relay.limiteDaAssinatura(r({ "anthropic-ratelimit-unified-status": "rejected", "anthropic-ratelimit-unified-reset": "1795404193" })), true);
  assert.equal(relay.limiteDaAssinatura(r({ "anthropic-ratelimit-unified-status": "allowed", "anthropic-ratelimit-unified-7d-status": "rejected" })), true, "a janela semanal rejeitada também é limite");
  assert.equal(relay.limiteDaAssinatura(r({ "anthropic-ratelimit-unified-5h-status": "Rejected" })), true);
  // "Server is temporarily limiting requests (not your usage limit)": sem status rejeitado, com ou sem os cabeçalhos de uso.
  assert.equal(relay.limiteDaAssinatura(r({ "retry-after": "5" })), false);
  assert.equal(relay.limiteDaAssinatura(r({ "anthropic-ratelimit-unified-status": "allowed", "anthropic-ratelimit-unified-5h-utilization": "0.13" })), false);
  assert.equal(relay.limiteDaAssinatura(r({})), false);
  assert.equal(relay.limiteDaAssinatura(null), false);
});

test("intermediário: só o erro do login bloqueia a conta; queda de rede e 5xx na renovação não", () => {
  assert.equal(relay.erroDeLogin("conta do root sem login").login, true);
  for (const st of [400, 401, 403]) assert.equal(relay.recusaDeLogin(st), true, String(st));
  for (const st of [408, 429, 500, 502, 503, 529]) assert.equal(relay.recusaDeLogin(st), false, String(st));
  // Um erro comum (o `read ECONNRESET` do https) não traz a marca.
  assert.equal(Boolean(Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }).login), false);
});

/** O laço das contas com o registro, o envio e o token encenados; devolve o que a pessoa recebeu e o que foi marcado. */
async function encenar({ ids, enviar, tokenDe = async () => "TOKEN" }) {
  const marcadas = [];
  const contas = {
    escolher: ({ excluir }) => { const id = ids.find((i) => !excluir.includes(i) && !marcadas.some((m) => m.id === i)); return id === undefined ? null : { id }; },
    marcar: (id, estado, motivo) => { marcadas.push({ id, estado, motivo }); },
    proximaDisponivelEm: () => null,
  };
  const res = { status: null, headers: null, corpo: "", writeHead(st, h) { this.status = st; this.headers = h; }, end(t) { this.corpo += t ?? ""; } };
  await relay.atender({ headers: {}, url: "/v1/messages", method: "POST" }, res, Buffer.from("{}"), "box-1", { contas, enviar, tokenDe });
  return { res, marcadas };
}
const resposta = (statusCode, headers = {}) => ({ statusCode, headers, resume() {}, pipe(res) { res.end("da Anthropic"); } });
const quedaDeRede = () => Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" });

test("laço das contas: queda de rede não bloqueia a conta, tenta a seguinte e, sem nenhuma resposta, devolve 502", async () => {
  // A primeira conta cai na rede, a segunda responde: a pessoa recebe a resposta e nenhuma conta é marcada.
  let n = 0;
  const umaCai = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; if (n === 1) throw quedaDeRede(); return resposta(200); } });
  assert.equal(umaCai.res.status, 200); assert.deepEqual(umaCai.marcadas, []);
  // Todas caem na rede (o caso de 23 nov 2026): 502 api_error, que o Claude Code repete, e não "no limite".
  const todasCaem = await encenar({ ids: ["a", "b"], enviar: async () => { throw quedaDeRede(); } });
  assert.equal(todasCaem.res.status, 502); assert.equal(JSON.parse(todasCaem.res.corpo).error.type, "api_error");
  assert.deepEqual(todasCaem.marcadas, []);
  // Renovação que falhou com 5xx também é passageira.
  const renova5xx = await encenar({ ids: ["a"], enviar: async () => resposta(200), tokenDe: async () => { throw Object.assign(new Error("renovação recusada (503)"), { login: relay.recusaDeLogin(503) }); } });
  assert.equal(renova5xx.res.status, 502); assert.deepEqual(renova5xx.marcadas, []);
});

test("laço das contas: o erro do login bloqueia a conta; o 429 de verdade vence a falha de rede", async () => {
  const semLogin = await encenar({ ids: ["a"], enviar: async () => resposta(200), tokenDe: async () => { throw relay.erroDeLogin("conta do root sem login"); } });
  assert.deepEqual(semLogin.marcadas, [{ id: "a", estado: "bloqueada", motivo: "login do root: conta do root sem login" }]);
  assert.equal(semLogin.res.status, 429, "sem conta e sem falha de rede, a resposta é a de limite");
  assert.equal(semLogin.res.headers["anthropic-ratelimit-unified-status"], "rejected");
  // Sem login não é limite (28 nov a 1 dez 2026: 62 h dizendo "no limite até <agora + 1 h>"): a mensagem diz o que houve.
  const msg = JSON.parse(semLogin.res.corpo).error.message;
  assert.match(msg, /está sem login: o admin precisa entrar de novo/);
  assert.doesNotMatch(msg, /no limite/);
  const reset = Number(semLogin.res.headers["anthropic-ratelimit-unified-reset"]) - Math.floor(Date.now() / 1000);
  assert.ok(reset > 500 && reset <= 600, "reset curto: o global é tentado de novo logo depois de o admin entrar");
  // Uma conta no limite da assinatura e a outra com a rede caída: passa o 429 da Anthropic, intacto.
  let n = 0;
  const limiteERede = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; if (n === 1) return resposta(429, { "anthropic-ratelimit-unified-status": "rejected" }); throw quedaDeRede(); } });
  assert.equal(limiteERede.res.status, 429); assert.equal(limiteERede.res.corpo, "da Anthropic");
  assert.deepEqual(limiteERede.marcadas.map((m) => [m.id, m.estado]), [["a", "esgotada"]]);
});

test("laço das contas: conta do root esgotada com hora para voltar → \"no limite até\", com a hora dela", async () => {
  const ate = Math.floor(Date.now() / 1000) + 1800;
  const contas = { escolher: () => null, marcar: () => {}, proximaDisponivelEm: () => ate };
  const res = { status: null, headers: null, corpo: "", writeHead(st, h) { this.status = st; this.headers = h; }, end(t) { this.corpo += t ?? ""; } };
  await relay.atender({ headers: {}, url: "/v1/messages", method: "POST" }, res, Buffer.from("{}"), "box-1", { contas });
  assert.equal(res.status, 429);
  assert.equal(res.headers["anthropic-ratelimit-unified-reset"], String(ate));
  assert.match(JSON.parse(res.corpo).error.message, /no limite até \d{2}:\d{2}/);
});

test("backend do usuário: reconhece a recusa do global no erro da CLI (sem login ou limite) e nada além dela", () => {
  const cc = require("../../backend-colima/contas-claude.js");
  const agora = new Date(2026, 11, 1, 12, 34, 20).getTime();
  const corpoDe = (fn, ...a) => { let c = ""; fn({ writeHead() {}, end(b) { c = b; } }, ...a); return JSON.parse(c).error.message; };
  // O que a pessoa viu em 1 dez 2026, com o prefixo do Claude Code 2.1.312.
  const cli = (m) => `API Error: Server is temporarily limiting requests (not your usage limit) · ${m}`;
  const semLogin = cc.analisarErroGlobal(cli(corpoDe(relay.respostaSemLogin)), agora);
  assert.deepEqual(semLogin, { tipo: "sem_login", resets: Math.floor(agora / 1000) + cc.GLOBAL_SEM_LOGIN_ESPERA_S });
  // "até 13:34" é hoje; uma hora que já passou é a de amanhã; o minuto corrente ainda vale.
  const as = (h, m, s, dia = 1) => Math.floor(new Date(2026, 11, dia, h, m, s).getTime() / 1000);
  assert.deepEqual(cc.analisarErroGlobal(cli("o Claude Code Global está no limite até 13:34; quem tem conta própria segue por ela"), agora), { tipo: "limite", resets: as(13, 34, 59) });
  assert.deepEqual(cc.analisarErroGlobal("o Claude Code Global está no limite até 02:00", agora), { tipo: "limite", resets: as(2, 0, 59, 2) });
  assert.deepEqual(cc.analisarErroGlobal("o Claude Code Global está no limite até 12:34", agora), { tipo: "limite", resets: as(12, 34, 59) });
  // A mensagem que o intermediário escreve hoje é lida pelo backend (as duas pontas não se afastam).
  const limite = cc.analisarErroGlobal(corpoDe(relay.respostaEsgotado, Math.floor(Date.now() / 1000) + 1800));
  assert.equal(limite.tipo, "limite"); assert.ok(limite.resets > Math.floor(Date.now() / 1000));
  // O passageiro da Anthropic sozinho e os outros erros não são do global.
  for (const t of ["API Error: Server is temporarily limiting requests (not your usage limit)", "Not logged in · Please run /login", "", null]) assert.equal(cc.analisarErroGlobal(t, agora), null);
});
