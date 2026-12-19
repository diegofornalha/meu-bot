import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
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
  // A conta do root é do admin: o e-mail dela não vai para o arquivo do usuário (ele vê "Conta 1", "Conta 2").
  assert.doesNotMatch(sh, /email|oauthAccount|\/root\/\.claude\.json/, "o e-mail do root não sai da pasta do root");
  assert.match(sh, /json\.dumps\(\{"url": "http:\/\/127\.0\.0\.1:%s" % os\.environ\["P"\], "chave": os\.environ\["K"\]\}\)/);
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

test("estado: o uso dos 7 dias vem só como números; intermediário de antes da medição vem sem ele", () => {
  const semana = { peso: 1200, pedidos: 3, entrada: 10, cacheEscrita: 20, cacheLeitura: 30, saida: 40, limites: 1, semLeitura: 0, ultima: 1797000000 };
  const e = core.lerEstado(`ESTADO=${JSON.stringify({ instalado: true, medindo: true, pesoSemana: 1500, usuarios: [{ nome: "box-c1", ligado: true, chamadas: 9, ultima: 1, limites: 0, semana }, { nome: "box-c2", ligado: true, semana: { peso: "muito", pedidos: -4, saida: null } }, { nome: "box-c3", ligado: false }] })}`);
  assert.equal(e.medindo, true); assert.equal(e.pesoSemana, 1500);
  assert.deepEqual(e.usuarios[0].semana, semana);
  assert.deepEqual(e.usuarios[1].semana, { peso: 0, pedidos: 0, entrada: 0, cacheEscrita: 0, cacheLeitura: 0, saida: 0, limites: 0, semLeitura: 0, ultima: null }, "o que não é número vira zero");
  assert.equal(e.usuarios[2].semana, null);
  const antigo = core.lerEstado(`ESTADO=${JSON.stringify({ instalado: true, usuarios: [{ nome: "box-1", ligado: true, chamadas: 3 }] })}`);
  assert.equal(antigo.medindo, false); assert.equal(antigo.pesoSemana, 0); assert.equal(antigo.usuarios[0].semana, null);
  // O resumo sai do mesmo módulo que soma, lido de onde o intermediário grava; o instalador leva o módulo.
  assert.match(core.CG_ESTADO_SH, /require\("\/opt\/meu-bot-claude-global\/claude-global-uso\.js"\)/);
  assert.match(core.CG_ESTADO_SH, /\/etc\/meu-bot\/claude-global\/uso-diario\.json/);
  assert.match(core.CG_ESTADO_SH, /timeout 40 "\$NODE" -e '[^']*claude-global-uso[^']*' 2>\/dev\/null\)/, "o trecho do node vai entre aspas simples no shell: nenhuma dentro dele");
});

test("tabela de uso: quem pesa mais vem primeiro, com a fatia sobre o total da máquina e os tokens de relance", async () => {
  const v = await import("../../dist/renderer/lib/cg-uso-view.js");
  const s = (peso, p = {}) => ({ peso, pedidos: 4, entrada: 3000, cacheEscrita: 200000, cacheLeitura: 1000000, saida: 12000, limites: 0, semLeitura: 0, ultima: 1797000000, ...p });
  const u = (nome, semana, p = {}) => ({ nome, ligado: true, chamadas: 0, ultima: null, limites: 0, semana, ...p });
  // Um usuário que já saiu da máquina gastou 100: entra no total, não na lista.
  const linhas = v.linhasDeUso({ pesoSemana: 1000, usuarios: [u("box-a", s(4)), u("box-b", s(600, { limites: 2, semLeitura: 1 })), u("box-c", null, { ultima: 5 }), u("box-d", s(296)), u("box-e", s(0, { pedidos: 0 }))] });
  assert.deepEqual(linhas.map((l) => [l.usuario.nome, l.fatia]), [["box-b", "60%"], ["box-d", "30%"], ["box-a", "menos de 1%"], ["box-c", "—"], ["box-e", "—"]]);
  assert.equal(linhas[0].tokens, "saída 12 mil · entrada 3 mil · cache 1,2 mi");
  assert.match(linhas[0].detalhe, /12\.000 de saída.*1 conversa passou sem dar para ler/);
  assert.equal(linhas[0].limites, 2); assert.equal(linhas[0].pedidos, 4);
  assert.equal(linhas[3].tokens, "—"); assert.equal(linhas[3].ultima, 5, "sem medição, vale a última chamada do acumulado");
  // Total da máquina menor que a soma da lista (arquivo relido no meio): a fatia nunca passa de 100%.
  assert.equal(v.linhasDeUso({ pesoSemana: 10, usuarios: [u("box-a", s(50)), u("box-b", s(50))] })[0].fatia, "50%");
  assert.equal(v.tokensCurto(950), "950");
  assert.match(v.legendaDoUso({ medindo: false, pesoSemana: 0 }), /Atualize o intermediário.*corta as conversas em andamento/);
  assert.match(v.legendaDoUso({ medindo: true, pesoSemana: 0 }), /Ainda não há uso medido/);
  assert.match(v.legendaDoUso({ medindo: true, pesoSemana: 9 }), /estimativa/);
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
  // A escolha de estratégia acabou (responde sempre a conta com mais folga): o que vier não vai para o registro.
  assert.doesNotMatch(core.cgLimiaresSh({ sessao: 85, estrategia: "ordem" }), /estrategia/);
  assert.throws(() => core.cgLimiaresSh({ sessao: 20 }), /50 a 100/);
});

test("rodízio do root: ordem, ligar/desligar e conferir, como o tutorial 2 (o login do root não entra na ordem)", () => {
  // A ordem manual acabou: o pedido de antes é recusado, não vira script.
  assert.throws(() => core.cgContaEditarSh({ ordem: ["c-aaaaaaaa", "c-bbbbbbbb"] }), /inválido/);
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

test("laço das contas: conta recusada com 403 numa conversa é pulada; sai do rodízio quando outra conta não é recusada", async () => {
  const recusa = (msg = "Your organization has disabled Claude subscription access for Claude Code") =>
    ({ ...resposta(403, { "content-type": "application/json" }), corpo: JSON.stringify({ type: "error", error: { type: "permission_error", message: msg } }) });
  // O caso de 16 dez 2026: a primeira conta é de uma organização que desligou o Claude Code; a segunda responde. A
  // pessoa recebe a resposta, e a recusada sai do rodízio com o motivo que a Anthropic deu (sem "login" no texto:
  // não é caso de entrar de novo).
  let n = 0;
  const umaRecusa = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; return n === 1 ? recusa() : resposta(200); } });
  assert.equal(umaRecusa.res.status, 200); assert.equal(umaRecusa.res.corpo, "da Anthropic");
  assert.deepEqual(umaRecusa.marcadas.map((m) => [m.id, m.estado]), [["a", "bloqueada"]]);
  assert.match(umaRecusa.marcadas[0].motivo, /^recusada pela Anthropic \(403\): Your organization has disabled/);
  assert.doesNotMatch(umaRecusa.marcadas[0].motivo, /login/i);
  // Todas recusam: pode ser o pedido, não a conta. A recusa volta como veio (status e corpo) e ninguém é marcado.
  const todasRecusam = await encenar({ ids: ["a", "b"], enviar: async () => recusa("Request not allowed") });
  assert.equal(todasRecusam.res.status, 403); assert.equal(JSON.parse(todasRecusam.res.corpo).error.message, "Request not allowed");
  assert.equal(todasRecusam.res.headers["content-length"], String(Buffer.byteLength(todasRecusam.res.corpo)));
  assert.deepEqual(todasRecusam.marcadas, []);
  // Uma conta só: sem outra para comparar, a recusa passa e a conta fica.
  const umaSo = await encenar({ ids: ["a"], enviar: async () => recusa() });
  assert.equal(umaSo.res.status, 403); assert.deepEqual(umaSo.marcadas, []);
  // Recusada e depois o limite da assinatura na outra: o 429 chega à pessoa, e a recusada sai (a outra não foi recusada).
  n = 0;
  const recusaELimite = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; return n === 1 ? recusa() : resposta(429, { "anthropic-ratelimit-unified-status": "rejected" }); } });
  assert.equal(recusaELimite.res.status, 429);
  assert.deepEqual(recusaELimite.marcadas.map((m) => [m.id, m.estado]).sort(), [["a", "bloqueada"], ["b", "esgotada"]]);
  // Recusada e a outra cai na rede: ninguém respondeu de verdade, então a recusa volta e a conta fica.
  n = 0;
  const recusaERede = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; if (n === 1) return recusa(); throw quedaDeRede(); } });
  assert.equal(recusaERede.res.status, 403); assert.deepEqual(recusaERede.marcadas, []);
  // O motivo nunca leva e-mail, cabe numa linha e, com corpo que não se lê, fica só o status.
  n = 0;
  const comEmail = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; return n === 1 ? recusa("conta fulano@exemplo.com\nsuspensa") : resposta(200); } });
  assert.equal(comEmail.marcadas[0].motivo, "recusada pela Anthropic (403): conta <e-mail> suspensa");
  n = 0;
  const semCorpo = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; return n === 1 ? resposta(403) : resposta(200); } });
  assert.equal(semCorpo.marcadas[0].motivo, "recusada pela Anthropic (403)");
});

test("laço das contas: 4xx de permissão é recusa da conta; 4xx do pedido chega à pessoa como veio, sem trocar de conta", async () => {
  const erro4xx = (status, tipo, msg) => ({ ...resposta(status, { "content-type": "application/json", "transfer-encoding": "chunked" }), corpo: JSON.stringify({ type: "error", error: { type: tipo, message: msg } }) });
  // 400 com `permission_error`: tratado como o 403.
  let n = 0;
  const permissao = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; return n === 1 ? erro4xx(400, "permission_error", "OAuth não permitido para esta organização") : resposta(200); } });
  assert.equal(permissao.res.status, 200);
  assert.deepEqual(permissao.marcadas.map((m) => [m.id, m.estado, m.motivo]), [["a", "bloqueada", "recusada pela Anthropic (400): OAuth não permitido para esta organização"]]);
  // 400 do pedido (modelo que não existe, corpo inválido): uma tentativa só, a resposta inteira chega, ninguém é marcado.
  n = 0;
  const pedido = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; return erro4xx(400, "invalid_request_error", "model: campo obrigatório"); } });
  assert.equal(n, 1); assert.equal(pedido.res.status, 400);
  assert.equal(JSON.parse(pedido.res.corpo).error.message, "model: campo obrigatório");
  assert.equal(pedido.res.headers["transfer-encoding"], undefined);
  assert.equal(pedido.res.headers["content-length"], String(Buffer.byteLength(pedido.res.corpo)));
  assert.deepEqual(pedido.marcadas, []);
  // Recusada e depois um erro do pedido na outra conta: a outra não foi recusada, então a primeira sai.
  n = 0;
  const recusaEPedido = await encenar({ ids: ["a", "b"], enviar: async () => { n += 1; return n === 1 ? erro4xx(403, "permission_error", "desligado") : erro4xx(404, "not_found_error", "modelo"); } });
  assert.equal(recusaEPedido.res.status, 404);
  assert.deepEqual(recusaEPedido.marcadas.map((m) => [m.id, m.estado]), [["a", "bloqueada"]]);
});

test("recusa da Anthropic: o corpo é lido do fluxo de verdade (até o teto) e o erro sai dele, comprimido ou não", async () => {
  const { PassThrough } = await import("node:stream");
  const zlib = await import("node:zlib");
  const json = JSON.stringify({ type: "error", error: { type: "permission_error", message: "Your organization has disabled Claude subscription access" } });
  const fluxo = (buf) => { const p = new PassThrough(); setImmediate(() => { p.write(buf.subarray(0, 5)); p.end(buf.subarray(5)); }); return p; };
  const puro = await relay.lerCorpo(fluxo(Buffer.from(json)));
  assert.equal(puro.toString(), json);
  assert.deepEqual(relay.erroDaAnthropic(puro, {}), { tipo: "permission_error", mensagem: "Your organization has disabled Claude subscription access" });
  for (const [enc, fn] of [["gzip", zlib.gzipSync], ["br", zlib.brotliCompressSync], ["deflate", zlib.deflateSync]]) {
    const lido = await relay.lerCorpo(fluxo(fn(Buffer.from(json))));
    assert.equal(relay.erroDaAnthropic(lido, { "content-encoding": enc }).tipo, "permission_error", enc);
  }
  // Corpo que não é o JSON de erro (HTML de um proxy, compressão quebrada): nada a dizer, e nada quebra.
  assert.deepEqual(relay.erroDaAnthropic(Buffer.from("<html>"), {}), { tipo: "", mensagem: "" });
  assert.deepEqual(relay.erroDaAnthropic(Buffer.from("xx"), { "content-encoding": "gzip" }), { tipo: "", mensagem: "" });
  assert.equal((await relay.lerCorpo(fluxo(Buffer.alloc(100, 97)), 10)).length, 10);
  // O que conta como recusa da conta: o 403 sempre; outro 4xx só com tipo de permissão ou autenticação.
  assert.equal(relay.ehRecusaDaConta(403, ""), true);
  assert.equal(relay.ehRecusaDaConta(400, "permission_error"), true);
  assert.equal(relay.ehRecusaDaConta(400, "invalid_request_error"), false);
  assert.equal(relay.ehRecusaDaConta(500, "permission_error"), false);
});

test("laço das contas: 403 fora de conversa passa direto, sem pular nem marcar conta", async () => {
  const marcadas = []; let pedidos = 0;
  const contas = { escolher: ({ excluir }) => (excluir.length === 0 ? { id: "a" } : { id: "b" }), marcar: (id, estado) => { marcadas.push([id, estado]); }, proximaDisponivelEm: () => null };
  const res = { status: null, headers: null, corpo: "", writeHead(st, h) { this.status = st; this.headers = h; }, end(t) { this.corpo += t ?? ""; } };
  await relay.atender({ headers: {}, url: "/v1/models", method: "GET" }, res, Buffer.from(""), "box-1", { contas, enviar: async () => { pedidos += 1; return resposta(403); }, tokenDe: async () => "TOKEN" });
  assert.equal(res.status, 403); assert.equal(res.corpo, "da Anthropic"); assert.equal(pedidos, 1); assert.deepEqual(marcadas, []);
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

// ---- uso por dia: a resposta segue igual para o usuário e uma cópia dela é contada ----
const { Readable, Writable } = await import("node:stream");
const medicao = require("../../backend-colima/claude-global-uso.js");
const eventos = (modelo, saida) => [
  `event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { model: modelo, usage: { input_tokens: 10, cache_creation_input_tokens: 200, cache_read_input_tokens: 3000, output_tokens: 1 } } })}\n\n`,
  `event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"olá"}}\n\n`,
  `event: message_delta\ndata: ${JSON.stringify({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: saida } })}\n\n`,
];
/** Uma resposta de verdade (um fluxo), como a do https: é ela que o `pipe` e o leitor do uso dividem. */
const fluxo = (statusCode, headers, pedacos) => Object.assign(Readable.from(pedacos.map((p) => Buffer.from(p))), { statusCode, headers });
/** Pede pelo laço das contas como `usuario` e devolve o que chegou a ele, byte a byte. */
async function pedir({ usuario, url = "/v1/messages?beta=true", method = "POST", conta = "padrao", r }) {
  const recebido = [];
  const res = Object.assign(new Writable({ write(c, _e, cb) { recebido.push(c); cb(); } }), { status: null, writeHead(st, h) { this.status = st; this.cab = h; } });
  const contas = { escolher: ({ excluir }) => (excluir.includes(conta) ? null : { id: conta }), marcar() {}, proximaDisponivelEm: () => null };
  const fim = new Promise((ok) => res.on("close", ok));
  await relay.atender({ headers: {}, url, method }, res, Buffer.from("{}"), usuario, { contas, enviar: async () => r, tokenDe: async () => "TOKEN" });
  await fim; await new Promise((ok) => setImmediate(ok));
  return { status: res.status, corpo: Buffer.concat(recebido).toString("utf8") };
}
const hojeDoUso = (usuario) => relay.usoDiario().dias[medicao.diaDe(Date.now())]?.[usuario];

test("uso por dia: a conversa é somada no usuário, na conta do root e no modelo, e chega intacta a quem pediu", async () => {
  const ev = eventos("claude-opus-5-5", 40);
  const a = await pedir({ usuario: "box-c1", r: fluxo(200, { "content-type": "text/event-stream" }, ev) });
  assert.equal(a.status, 200); assert.equal(a.corpo, ev.join(""), "nenhum byte a mais nem a menos");
  await pedir({ usuario: "box-c1", conta: "c-aaaaaaaa", r: fluxo(200, { "content-type": "text/event-stream" }, eventos("claude-fable-5-2", 7)) });
  await pedir({ usuario: "box-c2", r: fluxo(200, { "content-type": "text/event-stream" }, eventos("claude-opus-5-5", 5)) });
  const c1 = hojeDoUso("box-c1");
  const lido = { entrada: 10, cacheEscrita: 200, cacheEscrita1h: 0, cacheLeitura: 3000, saida: 40 };
  assert.deepEqual(c1.contas.padrao["claude-opus-5-5"], { pedidos: 1, entrada: 10, cacheEscrita: 200, cacheLeitura: 3000, saida: 40, peso: medicao.pesoDe(lido, "claude-opus-5-5") });
  assert.equal(c1.contas["c-aaaaaaaa"]["claude-fable-5-2"].saida, 7);
  assert.equal(hojeDoUso("box-c2").contas.padrao["claude-opus-5-5"].saida, 5);
  assert.ok(c1.ultima > 0);
});

test("uso por dia: contar tokens, listar modelos e erro da Anthropic não são conversa; 2xx que não se lê fica em semLeitura", async () => {
  const json = { "content-type": "application/json" };
  await pedir({ usuario: "box-c3", url: "/v1/messages/count_tokens?beta=true", r: fluxo(200, json, [JSON.stringify({ input_tokens: 999 })]) });
  await pedir({ usuario: "box-c3", url: "/v1/models", method: "GET", r: fluxo(200, json, ["{}"]) });
  const erro = await pedir({ usuario: "box-c3", r: fluxo(529, json, [JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "x" } })]) });
  assert.equal(erro.status, 529);
  assert.equal(hojeDoUso("box-c3"), undefined, "nada disso pesa no limite");
  const estranho = await pedir({ usuario: "box-c3", r: fluxo(200, { "content-type": "text/plain" }, ["formato que ninguém conhece"]) });
  assert.equal(estranho.corpo, "formato que ninguém conhece", "o usuário recebe do mesmo jeito");
  assert.equal(hojeDoUso("box-c3").semLeitura, 1);
  assert.deepEqual(hojeDoUso("box-c3").contas, {});
  // Resposta sem streaming também é lida.
  await pedir({ usuario: "box-c3", r: fluxo(200, json, [JSON.stringify({ type: "message", model: "claude-haiku-5-5", usage: { input_tokens: 3, output_tokens: 2 } })]) });
  assert.equal(hojeDoUso("box-c3").contas.padrao["claude-haiku-5-5"].saida, 2);
});

test("uso por dia: o 429 que chega ao usuário conta como limite do dia; resposta de mentira (sem fluxo) não quebra o laço", async () => {
  const antes = hojeDoUso("box-1")?.limites ?? 0;
  const semConta = await encenar({ ids: [], enviar: async () => resposta(200) });
  assert.equal(semConta.res.status, 429);
  assert.equal(hojeDoUso("box-1").limites, antes + 1);
  // O `resposta()` dos testes acima não é um fluxo (não tem `on`): a medição se cala e a resposta segue.
  const ok = await encenar({ ids: ["a"], enviar: async () => resposta(200) });
  assert.equal(ok.res.status, 200); assert.equal(ok.res.corpo, "da Anthropic");
});

test("uso por dia: grava em uso-diario.json (só o root lê) sem nada da conversa", async () => {
  const { readFileSync, statSync } = await import("node:fs");
  relay.gravarUso();
  const arq = path.join(etc, "uso-diario.json");
  assert.equal(statSync(arq).mode & 0o777, 0o600);
  const texto = readFileSync(arq, "utf8");
  assert.doesNotMatch(texto, /olá|text_delta|TOKEN/);
  assert.ok(JSON.parse(texto).dias[medicao.diaDe(Date.now())]["box-c1"]);
});

// ---- o rodízio visto pelo usuário: "Conta 1", "Conta 2", com o uso de cada uma e sem nada que diga de quem é
const AGORA_S = Math.floor(Date.now() / 1000);
const registroDoRoot = () => ({
  listar: () => ({
    contas: [
      { id: "c-07467750", rotulo: "Claude · dono@empresa.com", email: "dono@empresa.com", home: "/root/.local/share/meu-bot/contas-claude/c-07467750/home", ativa: true, logada: true, uso: { estado: "esgotada", motivo: "limite", sessao: { pct: 12.4, resets: AGORA_S + 3600 }, semanal: { pct: 140, resets: AGORA_S + 86400 }, ate: AGORA_S + 86400, vistoEm: AGORA_S - 5 } },
      { id: "c-desligada", rotulo: "Reserva", email: "outra@empresa.com", ativa: false, logada: true, uso: { estado: "ok", sessao: null, semanal: null } },
      { id: "c-semlogin1", rotulo: "Terceira", email: null, ativa: true, logada: false, uso: { estado: "ok", sessao: { pct: 50, resets: null }, semanal: null } },
      { id: "padrao", rotulo: "Login padrão", email: "root@empresa.com", ativa: true, logada: true, uso: { estado: "estado novo", sessao: { pct: 32, resets: AGORA_S + 600 }, semanal: { pct: 53, resets: null }, ate: null, vistoEm: AGORA_S } },
    ],
  }),
});

test("rodízio para o usuário: posição, estado e percentuais de cada conta ligada; nunca e-mail, id, rótulo ou pasta", () => {
  relay.ultimaContaDe.clear();
  const r = relay.rodizioPara("box-c3", registroDoRoot());
  assert.deepEqual(r.map((c) => [c.n, c.rotulo, c.estado, c.atual]), [[1, "Conta 1", "esgotada", false], [3, "Conta 3", "bloqueada", false], [4, "Conta 4", "desconhecida", false]], "a desligada não aparece e o número das outras não muda; sem login é bloqueada; estado que não se conhece não passa");
  assert.deepEqual(r[0].sessao, { pct: 12, resets: AGORA_S + 3600 });
  assert.deepEqual(r[0].semanal, { pct: 100, resets: AGORA_S + 86400 }, "percentual fica entre 0 e 100");
  assert.equal(r[0].ate, AGORA_S + 86400);
  assert.deepEqual(r[2].semanal, { pct: 53, resets: null });
  assert.deepEqual(Object.keys(r[0]).sort(), ["ate", "atual", "estado", "n", "rotulo", "semanal", "sessao", "sua", "vistoEm"]);
  assert.doesNotMatch(JSON.stringify(r), /@|empresa|c-0746|padrao|Login|Reserva|Terceira|\/root|limite/, "nada que identifique a conta ou o dono");
});

test("rodízio para o usuário: o e-mail só vai na conta que ele mesmo pôs e, para quem tira contas, em todas", () => {
  relay.ultimaContaDe.clear();
  const reg = () => ({ listar: () => ({ contas: [
    { id: "padrao", numero: 1, email: "root@empresa.com", ativa: true, logada: true, uso: { estado: "ok" } },
    { id: "c-a", numero: 2, dono: "box-c1", email: "ana@exemplo.com", ativa: true, logada: true, uso: { estado: "ok" } },
    { id: "c-b", numero: 3, dono: "box-c2", email: "beto@exemplo.com", ativa: true, logada: true, uso: { estado: "ok" } },
    { id: "c-c", numero: 4, dono: "box-c1", email: "linha\nquebrada@exemplo.com", ativa: true, logada: true, uso: { estado: "ok" } },
    { id: "c-d", numero: 5, dono: "box-c1", email: null, ativa: true, logada: true, uso: { estado: "ok" } },
  ] }) });
  // Participante: vê o e-mail só das contas dele; as dos outros e a do root seguem só com o número.
  const dele = relay.rodizioPara("box-c1", reg());
  assert.deepEqual(dele.map((c) => [c.n, c.sua, c.email]), [[1, false, undefined], [2, true, "ana@exemplo.com"], [3, false, undefined], [4, true, undefined], [5, true, undefined]], "e-mail fora da forma (quebra de linha) ou ausente não vai");
  assert.doesNotMatch(JSON.stringify(dele), /beto|root@/);
  // Quem não pôs conta nenhuma não vê e-mail algum.
  assert.doesNotMatch(JSON.stringify(relay.rodizioPara("box-c3", reg())), /@/);
  // Quem tira contas (o super admin, ou quem o admin marcou) vê o de todas, inclusive a do login do root.
  const admin = relay.rodizioPara("box-c9", reg(), true);
  assert.deepEqual(admin.map((c) => c.email), ["root@empresa.com", "ana@exemplo.com", "beto@exemplo.com", undefined, undefined]);
});

test("rodízio para o usuário: `atual` é a conta que respondeu por último àquele usuário, e só a ele", async () => {
  relay.ultimaContaDe.clear();
  const ok = await encenar({ ids: ["padrao"], enviar: async () => resposta(200) });
  assert.equal(ok.res.status, 200);
  assert.deepEqual(relay.rodizioPara("box-1", registroDoRoot()).filter((c) => c.atual).map((c) => c.rotulo), ["Conta 4"]);
  assert.deepEqual(relay.rodizioPara("box-c3", registroDoRoot()).filter((c) => c.atual), [], "o que respondeu ao box-1 não diz nada do box-c3");
  // Resposta de erro não muda quem respondeu por último.
  await encenar({ ids: ["c-07467750"], enviar: async () => resposta(500) });
  assert.equal(relay.ultimaContaDe.get("box-1"), "padrao");
});

test("rodízio para o usuário: a rota só abre com a chave, só no GET exato, e responde sem e-mail", async () => {
  mkdirSync(path.join(etc, "chaves"), { recursive: true });
  const k = "c".repeat(48); writeFileSync(path.join(etc, "chaves", "box-c3"), k);
  const srv = relay.servir(0, { contas: registroDoRoot() });
  await new Promise((ok) => srv.once("listening", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.equal(relay.ROTA_RODIZIO, "/meu-bot/rodizio");
    assert.equal((await fetch(`${base}/meu-bot/rodizio`)).status, 401, "sem chave não abre");
    assert.equal((await fetch(`${base}/meu-bot/rodizio`, { headers: { authorization: `Bearer ${"z".repeat(48)}` } })).status, 401);
    const r = await fetch(`${base}/meu-bot/rodizio`, { headers: { authorization: `Bearer ${k}` } });
    assert.equal(r.status, 200); assert.equal(r.headers.get("cache-control"), "no-store");
    const texto = await r.text();
    assert.deepEqual(JSON.parse(texto).contas.map((c) => c.rotulo), ["Conta 1", "Conta 3", "Conta 4"]);
    assert.doesNotMatch(texto, /@|empresa/);
    // Fora do GET exato continua valendo a regra de sempre: só conversa passa.
    assert.equal((await fetch(`${base}/meu-bot/rodizio`, { method: "POST", headers: { authorization: `Bearer ${k}` }, body: "{}" })).status, 403);
    assert.equal((await fetch(`${base}/meu-bot/rodizio/c-07467750`, { headers: { authorization: `Bearer ${k}` } })).status, 403);
    assert.equal((await fetch(`${base}/meu-bot/contas`, { headers: { authorization: `Bearer ${k}` } })).status, 403);
  } finally { srv.close(); srv.closeAllConnections?.(); }
});

test("login do app: o global do admin é reconhecido sem imprimir o e-mail da conta do root", async () => {
  const { readFileSync } = await import("node:fs");
  const fonte = readFileSync(new URL("../../src/main/agente/claudeLogin.ts", import.meta.url), "utf8");
  const cmd = /const GLOBAL_CMD = `([^`]*)`/.exec(fonte)[1];
  assert.match(cmd, /print\("GLOBAL=1" if ok else ""\)/);
  assert.doesNotMatch(cmd, /email/);
});

test("rodízio: a conta que vinha respondendo ao usuário é a preferida do próximo pedido dele (o cache da conversa é por conta)", async () => {
  relay.ultimaContaDe.clear();
  const pedidos = [];
  const contas = { escolher: (o) => { pedidos.push(o); return o.excluir.length === 0 ? { id: "c-bbbbbbbb" } : null; }, marcar: () => {}, proximaDisponivelEm: () => null };
  const pedir = async (usuario) => { const res = { writeHead() {}, end() {} }; await relay.atender({ headers: {}, url: "/v1/messages", method: "POST" }, res, Buffer.from("{}"), usuario, { contas, enviar: async () => resposta(200), tokenDe: async () => "TOKEN" }); };
  await pedir("box-c1");
  assert.equal(pedidos[0].preferir, null, "primeiro pedido: sem preferência, vai a de mais folga");
  await pedir("box-c1");
  assert.equal(pedidos[1].preferir, "c-bbbbbbbb");
  await pedir("box-c3");
  assert.equal(pedidos[2].preferir, null, "a preferência é de cada usuário");
});

test("rodízio para o usuário: o número é o fixo da conta no registro, não a posição na lista", () => {
  relay.ultimaContaDe.clear();
  const reg = { listar: () => ({ contas: [
    { id: "c-00000004", numero: 4, ativa: true, logada: true, uso: { estado: "ok" } },
    { id: "padrao", numero: 2, ativa: true, logada: true, uso: { estado: "ok" } },
    { id: "c-0000000x", numero: 0, ativa: true, logada: true, uso: { estado: "ok" } },
  ] }) };
  assert.deepEqual(relay.rodizioPara("box-c3", reg).map((c) => c.rotulo), ["Conta 2", "Conta 3", "Conta 4"], "número fora da régua cai na posição (registro de antes); a lista vem pela ordem dos números");
});

// ---- contas de usuários no rodízio (Claude Code Compartilhado) ----
const contasDeUsuarios = require("../../backend-colima/claude-global-contas.js");
const contasClaude = require("../../backend-colima/contas-claude.js");
const UUID_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const loginDoCliente = () => ({ accessToken: `sk-ant-${"a".repeat(40)}`, refreshToken: `sk-ant-${"r".repeat(40)}`, expiresAt: Date.now() + 3600_000, scopes: ["user:inference"] });
/** O intermediário de pé com um registro do root de verdade (pasta descartável), as regras encenadas e sem rede. */
async function intermediario({ config, exigencia = {}, conferencia, perfil = { account: { uuid: UUID_A, email: "cliente@exemplo.com" }, organization: { organization_type: "claude_max" } } }) {
  const home = mkdtempSync(path.join(tmpdir(), "cg-root-"));
  const cs = contasClaude.abrir({ base: path.join(home, ".local", "share", "meu-bot"), claudeHome: path.join(home, ".claude"), claudeJson: path.join(home, ".claude.json"), maxContas: 40 });
  mkdirSync(path.join(etc, "chaves"), { recursive: true });
  const chaves = { "box-c3": "3".repeat(48), "box-c1": "1".repeat(48), "box-1": "i".repeat(48) };
  for (const [u, k] of Object.entries(chaves)) writeFileSync(path.join(etc, "chaves", u), k);
  const cfg = { ...config };
  const entrega = { perfil: async () => perfil, renovar: async (c) => ({ ...c, refreshToken: `${c.refreshToken}-novo` }), gravar: relay.gravarConta };
  // Para o laço das conversas, o registro não escolhe ninguém: o que importa aqui é se o pedido chega ao laço.
  const contas = { ...cs, escolher: () => null, proximaDisponivelEm: () => null };
  const srv = relay.servir(0, { contas, config: () => contasDeUsuarios.lerConfig(cfg), exigencia: () => contasDeUsuarios.lerExigencia({ usuarios: exigencia }), entrega, conferencia, estadoDaConferencia: { em: 0, rodando: false } });
  await new Promise((ok) => srv.once("listening", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = (usuario, caminho, opts = {}) => fetch(`${base}${caminho}`, { ...opts, headers: { authorization: `Bearer ${chaves[usuario]}`, "content-type": "application/json", ...(opts.headers || {}) } });
  const rodizio = async (usuario) => (await pedir(usuario, "/meu-bot/rodizio")).json();
  const entregar = (usuario, corpo = { claudeAiOauth: loginDoCliente() }) => pedir(usuario, "/meu-bot/rodizio/contas", { method: "POST", body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) });
  const conversar = (usuario) => pedir(usuario, "/v1/messages?beta=true", { method: "POST", body: "{}" });
  return { cs, cfg, pedir, rodizio, entregar, conversar, fim: () => { srv.close(); srv.closeAllConnections?.(); rmSync(home, { recursive: true, force: true }); } };
}

test("conta do usuário: entregue pela rota, entra no rodízio de todos; só quem entregou a vê como sua", async () => {
  const m = await intermediario({ config: { contribuicao: true } });
  try {
    assert.equal(relay.PERMITIDO.some((re) => re.test("/meu-bot/rodizio/contas")), false, "a rota não é caminho de conversa: tem tratamento próprio");
    assert.equal((await fetch(`${new URL((await m.pedir("box-c3", "/saude")).url).origin}/meu-bot/rodizio/contas`, { method: "POST", body: "{}" })).status, 401, "sem chave não entrega");
    assert.deepEqual(await m.rodizio("box-c3"), { contas: [{ n: 1, rotulo: "Conta 1", estado: "bloqueada", sessao: null, semanal: null, ate: null, vistoEm: null, atual: false, sua: false }], aceitaContas: true, exige: false, emDia: true, suas: 0, cortesiaAte: null });
    const r = await m.entregar("box-c3");
    assert.equal(r.status, 200); assert.equal(r.headers.get("cache-control"), "no-store");
    assert.deepEqual(await r.json(), { n: 2, de_novo: false });
    // No registro do root: o dono, o login renovado e a pasta só para o root.
    const nova = m.cs.listar().contas.find((c) => c.dono === "box-c3");
    assert.equal(nova.email, "cliente@exemplo.com"); assert.equal(nova.logada, true);
    const arq = path.join(nova.home, ".credentials.json");
    assert.equal(JSON.parse(readFileSync(arq, "utf8")).claudeAiOauth.refreshToken, `sk-ant-${"r".repeat(40)}-novo`);
    assert.equal(statSync(arq).mode & 0o777, 0o600);
    // Para quem entregou é "sua"; para os outros é só mais uma conta, sem dono nem e-mail.
    const dele = await m.rodizio("box-c3"); const doOutro = await m.rodizio("box-1");
    assert.deepEqual(dele.contas.map((c) => [c.rotulo, c.sua]), [["Conta 1", false], ["Conta 2", true]]); assert.equal(dele.suas, 1);
    assert.deepEqual(doOutro.contas.map((c) => [c.rotulo, c.sua]), [["Conta 1", false], ["Conta 2", false]]); assert.equal(doOutro.suas, 0);
    assert.doesNotMatch(JSON.stringify(doOutro), /@|exemplo|box-c3|c-[a-f0-9]{8}/);
    // A mesma conta por outro usuário: recusada. Corpo quebrado ou grande demais: formato.
    const repetida = await m.entregar("box-c1");
    assert.equal(repetida.status, 409); assert.equal((await repetida.json()).erro.codigo, "repetida");
    assert.equal((await m.entregar("box-c1", "{não é json")).status, 400);
    assert.equal((await m.entregar("box-c1", JSON.stringify({ claudeAiOauth: loginDoCliente(), sobra: "x".repeat(40_000) }))).status, 400);
    // GET nessa rota continua fechado, e o usuário não remove nem lista contas por aqui.
    assert.equal((await m.pedir("box-c3", "/meu-bot/rodizio/contas")).status, 403);
    assert.equal((await m.pedir("box-c3", "/meu-bot/rodizio/contas", { method: "DELETE" })).status, 403);
  } finally { m.fim(); }
});

test("conta do usuário: com a contribuição desligada a máquina recusa, e o rodízio diz que não aceita", async () => {
  const m = await intermediario({ config: {} });
  try {
    const r = await m.entregar("box-c3");
    assert.equal(r.status, 403); assert.equal((await r.json()).erro.codigo, "desligado");
    assert.equal((await m.rodizio("box-c3")).aceitaContas, false);
    assert.deepEqual(m.cs.listar().contas.map((c) => c.id), ["padrao"]);
  } finally { m.fim(); }
});

test("exigência: pagante sem conta válida não conversa; em dia, em cortesia e fora das regras conversam", async () => {
  const m = await intermediario({ config: { contribuicao: true, exigirConta: true }, exigencia: { "box-c3": { exige: true }, "box-c1": { exige: false, cortesiaAte: "2026-12-18" } } });
  try {
    const barrado = async (usuario) => { const r = await m.conversar(usuario); const t = await r.text(); return r.status === 403 && t.includes(contasDeUsuarios.MSG_SEM_CONTA); };
    // Pagante sem conta: 403 com o motivo que o backend dele reconhece; o rodízio já avisa antes.
    assert.equal(await barrado("box-c3"), true);
    const antes = await m.rodizio("box-c3");
    assert.deepEqual([antes.exige, antes.emDia, antes.suas], [true, false, 0]);
    assert.deepEqual(contasClaude.analisarErroGlobal(`API Error: 403 {"type":"error","error":{"type":"permission_error","message":"${contasDeUsuarios.MSG_SEM_CONTA}"}}`), { tipo: "sem_conta", resets: null });
    // Cortesia e box do dono (fora das regras): passam para o laço das conversas.
    assert.equal(await barrado("box-c1"), false);
    assert.equal(await barrado("box-1"), false);
    assert.deepEqual([(await m.rodizio("box-c1")).exige, (await m.rodizio("box-c1")).cortesiaAte], [false, "2026-12-18"]);
    // Entrou com a conta dele: conversa na hora, sem reiniciar nada.
    assert.equal((await m.entregar("box-c3")).status, 200);
    assert.equal(await barrado("box-c3"), false);
    assert.equal((await m.rodizio("box-c3")).emDia, true);
    // A conta dele só no limite de uso: continua em dia. Caiu (login recusado) ou o admin tirou: volta ao login.
    const conta = m.cs.listar().contas.find((c) => c.dono === "box-c3");
    m.cs.marcar(conta.id, "esgotada", "limite", Math.floor(Date.now() / 1000) + 3600);
    assert.equal(await barrado("box-c3"), false);
    m.cs.marcar(conta.id, "bloqueada", "login");
    assert.equal(await barrado("box-c3"), true);
    assert.equal(await barrado("box-1"), false, "os outros seguem pelas demais contas");
    // Entra de novo com a mesma conta: volta.
    assert.deepEqual(await (await m.entregar("box-c3")).json(), { n: conta.numero, de_novo: true });
    assert.equal(await barrado("box-c3"), false);
    m.cs.remover(conta.id);
    assert.equal(await barrado("box-c3"), true);
    // O admin desliga a exigência (config.json, sem reiniciar): ninguém mais é barrado.
    m.cfg.exigirConta = false;
    assert.equal(await barrado("box-c3"), false);
  } finally { m.fim(); }
});

test("modelo mais avançado: quem não tem o adicional recebe 403 com o motivo antes de qualquer conta; quem tem, e os outros modelos, seguem", async () => {
  // Não depende de `exigirConta`: a regra do modelo só chega com o adicional à venda no ambiente da conta.
  const m = await intermediario({ config: { contribuicao: true, exigirConta: false }, exigencia: { "box-c3": { exige: false, modeloAvancado: false }, "box-c1": { exige: false, modeloAvancado: true } } });
  try {
    const pedir = (usuario, corpo, opts = {}) => m.pedir(usuario, opts.caminho || "/v1/messages?beta=true", { method: "POST", body: typeof corpo === "string" || Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo), headers: opts.headers || {} });
    const conversa = (model) => ({ model, max_tokens: 10, messages: [{ role: "user", content: "oi" }] });
    // Sem o adicional: o topo é recusado, na conversa e na contagem de tokens, com o texto que o backend da box reconhece.
    for (const caminho of ["/v1/messages?beta=true", "/v1/messages/count_tokens"]) {
      const r = await pedir("box-c3", conversa("claude-fable-5-2[1m]"), { caminho });
      assert.equal(r.status, 403);
      const j = await r.json();
      assert.deepEqual(j, { type: "error", error: { type: "permission_error", message: contasDeUsuarios.MSG_SEM_MODELO } });
      assert.deepEqual(contasClaude.analisarErroGlobal(`API Error: 403 ${JSON.stringify(j)}`), { tipo: "sem_modelo", resets: null });
    }
    // Os degraus de baixo chegam ao laço das contas (aqui, sem conta nenhuma para responder: 429, não 403).
    const seguiu = async (r) => { const t = await r.text(); return r.status !== 400 && !t.includes(contasDeUsuarios.MSG_SEM_MODELO) && !t.includes("não conseguiu ler o pedido"); };
    for (const modelo of ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]) assert.equal(await seguiu(await pedir("box-c3", conversa(modelo))), true, modelo);
    // Corpo que não se lê não segue para quem não tem o adicional (o content-encoding iria junto para a Anthropic).
    for (const [corpo, headers] of [["isto não é JSON", {}], [JSON.stringify(conversa("claude-fable-5-2")), { "content-encoding": "zstd" }]]) {
      const r = await pedir("box-c3", corpo, { headers });
      assert.equal(r.status, 400); assert.equal((await r.json()).error.type, "invalid_request_error");
    }
    // A lista de modelos (GET, sem corpo) continua aberta.
    assert.notEqual((await m.pedir("box-c3", "/v1/models")).status, 400);
    // Quem tem o adicional e quem está fora das regras (a box do dono) usam o topo; para eles o corpo nem é lido.
    for (const u of ["box-c1", "box-1"]) {
      assert.equal(await seguiu(await pedir(u, conversa("claude-fable-5-2"))), true, u);
      assert.equal(await seguiu(await pedir(u, "isto não é JSON")), true, u);
    }
    // O rodízio conta o direito à tela de cada um; quem não tem regra do modelo não recebe o campo.
    assert.equal((await m.rodizio("box-c3")).modeloAvancado, false);
    assert.equal((await m.rodizio("box-c1")).modeloAvancado, true);
    assert.equal("modeloAvancado" in (await m.rodizio("box-1")), false);
  } finally { m.fim(); }
});

test("modelo mais avançado: o pedido de quem tem o adicional chega à Anthropic como veio; o de quem não tem não toca conta nenhuma", async () => {
  const home = mkdtempSync(path.join(tmpdir(), "cg-modelo-"));
  mkdirSync(path.join(etc, "chaves"), { recursive: true });
  const chaves = { "box-c3": "3".repeat(48), "box-c1": "1".repeat(48) };
  for (const [u, k] of Object.entries(chaves)) writeFileSync(path.join(etc, "chaves", u), k);
  const enviados = [];
  const contas = { escolher: ({ excluir }) => (excluir.includes("padrao") ? null : { id: "padrao" }), marcar() {}, proximaDisponivelEm: () => null, listar: () => ({ contas: [] }) };
  const srv = relay.servir(0, {
    contas, config: () => contasDeUsuarios.lerConfig({}), exigencia: () => contasDeUsuarios.lerExigencia({ usuarios: { "box-c3": { exige: false, modeloAvancado: false }, "box-c1": { exige: false, modeloAvancado: true } } }),
    tokenDe: async () => "TOKEN", enviar: async (req, corpo) => { enviados.push(JSON.parse(corpo.toString("utf8")).model); return fluxo(200, { "content-type": "application/json" }, ['{"ok":true}']); },
  });
  await new Promise((ok) => srv.once("listening", ok));
  const pedir = (usuario, model) => fetch(`http://127.0.0.1:${srv.address().port}/v1/messages?beta=true`, { method: "POST", headers: { authorization: `Bearer ${chaves[usuario]}`, "content-type": "application/json" }, body: JSON.stringify({ model, messages: [] }) });
  try {
    assert.equal((await pedir("box-c1", "claude-fable-5-2")).status, 200);
    assert.equal((await pedir("box-c3", "claude-opus-5-5")).status, 200);
    assert.equal((await pedir("box-c3", "claude-fable-5-2")).status, 403);
    assert.equal((await pedir("box-c3", "claude-mythos-5-2")).status, 403);
    assert.deepEqual(enviados, ["claude-fable-5-2", "claude-opus-5-5"], "o pedido recusado não gastou conta do rodízio");
  } finally { srv.close(); srv.closeAllConnections?.(); rmSync(home, { recursive: true, force: true }); }
});

test("interruptores: o arquivo é relido quando muda, sem reiniciar o serviço; ausente ou quebrado, tudo desligado", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cg-vivo-"));
  try {
    const arq = path.join(dir, "config.json");
    const ler = relay.arquivoVivo(arq, contasDeUsuarios.lerConfig);
    assert.deepEqual(ler(), { contribuicao: false, exigirConta: false, tiramContas: [] });
    writeFileSync(arq, JSON.stringify({ porta: 18780, contribuicao: true }));
    assert.deepEqual(ler(), { contribuicao: true, exigirConta: false, tiramContas: [] });
    writeFileSync(arq, JSON.stringify({ porta: 18780, contribuicao: true, exigirConta: true, mais: 1, tiramContas: ["box-compartilhado"] }));
    assert.deepEqual(ler(), { contribuicao: true, exigirConta: true, tiramContas: ["box-compartilhado"] }, "a marca de quem tira contas também vale na hora");
    writeFileSync(arq, "{quebrado");
    assert.deepEqual(ler(), { contribuicao: false, exigirConta: false, tiramContas: [] });
    rmSync(arq);
    assert.deepEqual(ler(), { contribuicao: false, exigirConta: false, tiramContas: [] });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- Claude Code Compartilhado: os interruptores da máquina e a conta própria de cada usuário, na aba do admin.
test("estado: dono de cada conta, regra e contas de cada usuário, e os interruptores, sem confiar no que veio", () => {
  const e = core.lerEstado(`ESTADO=${JSON.stringify({ instalado: true, contasDeUsuarios: true, contribuicao: true, exigirConta: "sim",
    contas: [{ id: "c-1", numero: 3, dono: "box-c3" }, { id: "c-2", numero: 4, dono: "x;rm -rf" }, { id: "padrao", numero: 1 }],
    usuarios: [{ nome: "box-c3", ligado: true, regra: { exige: true, cortesiaAte: null }, contasSuas: 1, contasValidas: 1 }, { nome: "box-c1", ligado: true, regra: { exige: "x", cortesiaAte: "2026-12-18T23:59:59.000Z" }, contasSuas: -1, contasValidas: 1000 }, { nome: "box-1", ligado: true, regra: null }, { nome: "box-2", ligado: true, regra: { exige: false, cortesiaAte: "<script>" } }] })}`);
  assert.deepEqual(e.contas.map((c) => c.dono), ["box-c3", null, null]);
  assert.deepEqual(e.usuarios.map((u) => [u.nome, u.regra, u.contasSuas, u.contasValidas]), [
    ["box-c3", { exige: true, cortesiaAte: null }, 1, 1],
    ["box-c1", { exige: false, cortesiaAte: "2026-12-18T23:59:59.000Z" }, 0, 0],
    ["box-1", null, 0, 0],
    ["box-2", { exige: false, cortesiaAte: null }, 0, 0],
  ]);
  assert.equal(e.contasDeUsuarios, true); assert.equal(e.contribuicao, true); assert.equal(e.exigirConta, false, "só `true` liga");
  const antigo = core.lerEstado(`ESTADO=${JSON.stringify({ instalado: true, contas: [{ id: "padrao" }], usuarios: [{ nome: "box-1", ligado: true }] })}`);
  assert.equal(antigo.contasDeUsuarios, false); assert.equal(antigo.contribuicao, false); assert.equal(antigo.usuarios[0].regra, null);
  // O script que monta o estado lê a exigência e os interruptores; os trechos de node e de python vão entre aspas simples.
  assert.match(core.CG_ESTADO_SH, /exigencia\.json/); assert.match(core.CG_ESTADO_SH, /"contasDeUsuarios": os\.path\.isfile\("\/opt\/meu-bot-claude-global\/claude-global-contas\.js"\)/);
  assert.match(core.CG_ESTADO_SH, /dono: c\.dono \?\? null/);
  for (const trecho of core.CG_ESTADO_SH.split(/(?:-e|-c) '/).slice(1)) assert.doesNotMatch(trecho.slice(0, trecho.lastIndexOf("'")), /'/, "aspas simples dentro do trecho quebrariam o shell");
});

test("interruptores: grava só os dois, mantém a porta, recusa exigir sem aceitar e intermediário de antes", () => {
  assert.throws(() => core.cgInterruptoresSh({}), /nada a mudar/);
  assert.throws(() => core.cgInterruptoresSh({ contribuicao: "true" }), /ligado ou desligado/);
  assert.throws(() => core.cgInterruptoresSh({ exigirConta: 1 }), /ligado ou desligado/);
  const sh = core.cgInterruptoresSh({ contribuicao: true, porta: 1, outro: "x" });
  assert.match(sh, /MUDA='\{"contribuicao":true\}'/, "só os interruptores viajam");
  assert.match(sh, /^\[ "\$\(id -u\)" = 0 \] \|\| \{ echo "NAOROOT"; exit 0; \}/);
  // O script de verdade, com as pastas trocadas por temporárias e sem a trava do root.
  const dir = mkdtempSync(path.join(tmpdir(), "cg-int-"));
  try {
    const opt = path.join(dir, "opt"), etc = path.join(dir, "etc"); mkdirSync(opt); mkdirSync(etc);
    const rodar = (t) => execFileSync("bash", ["-c", core.cgInterruptoresSh(t).split("\n").slice(1).join("\n").replaceAll("/opt/meu-bot-claude-global", opt).replaceAll("/etc/meu-bot/claude-global", etc)], { encoding: "utf8" }).trim();
    const cfg = () => JSON.parse(readFileSync(path.join(etc, "config.json"), "utf8"));
    assert.match(rodar({ contribuicao: true }), /^ERRO=o intermediário desta máquina é de antes das contas de usuários/);
    writeFileSync(path.join(opt, "claude-global-contas.js"), "");
    assert.match(rodar({ contribuicao: true }), /^ERRO=o Claude Code Global ainda não está instalado/);
    writeFileSync(path.join(etc, "config.json"), JSON.stringify({ porta: 18780 }));
    assert.match(rodar({ exigirConta: true }), /^ERRO=para exigir a conta de cada participante/);
    assert.deepEqual(cfg(), { porta: 18780 }, "recusado, o arquivo fica como estava");
    assert.equal(rodar({ contribuicao: true }), "INTERRUPTORES=ok");
    assert.deepEqual(cfg(), { porta: 18780, contribuicao: true });
    assert.equal(statSync(path.join(etc, "config.json")).mode & 0o777, 0o600);
    assert.equal(rodar({ exigirConta: true }), "INTERRUPTORES=ok");
    assert.deepEqual(cfg(), { porta: 18780, contribuicao: true, exigirConta: true });
    assert.match(rodar({ contribuicao: false }), /^ERRO=para exigir/, "desligar o aceite com a exigência ligada deixaria os exigidos sem saída");
    assert.equal(rodar({ contribuicao: false, exigirConta: false }), "INTERRUPTORES=ok");
    assert.deepEqual(cfg(), { porta: 18780, contribuicao: false, exigirConta: false });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("quem tira contas: marca e desmarca um usuário no config.json, sem mexer no resto; recusa intermediário de antes e usuário fora do global", () => {
  for (const ruim of ["", "Nome Ruim", "x;rm -rf /", "../etc"]) assert.throws(() => core.cgTiraContasSh(ruim, true), /nome de usuário inválido/);
  assert.throws(() => core.cgTiraContasSh("box-1", "sim"), /ligada ou desligada/);
  const sh = core.cgTiraContasSh("box-compartilhado", true);
  assert.match(sh, /^\[ "\$\(id -u\)" = 0 \] \|\| \{ echo "NAOROOT"; exit 0; \}/);
  assert.doesNotMatch(sh.slice(sh.indexOf("python3 -c '") + 12, sh.lastIndexOf("'")), /'/, "aspas simples dentro do trecho quebrariam o shell");
  const dir = mkdtempSync(path.join(tmpdir(), "cg-tira-"));
  try {
    const opt = path.join(dir, "opt"), etc = path.join(dir, "etc"); mkdirSync(opt); mkdirSync(path.join(etc, "chaves"), { recursive: true });
    const rodar = (nome, ligado) => execFileSync("bash", ["-c", core.cgTiraContasSh(nome, ligado).split("\n").slice(1).join("\n").replaceAll("/opt/meu-bot-claude-global", opt).replaceAll("/etc/meu-bot/claude-global", etc)], { encoding: "utf8" }).trim();
    const cfg = () => JSON.parse(readFileSync(path.join(etc, "config.json"), "utf8"));
    writeFileSync(path.join(opt, "claude-global-contas.js"), "// de antes: só tiraContas");
    assert.match(rodar("box-compartilhado", true), /^ERRO=o intermediário desta máquina é de antes desta marca/);
    // O intermediário deste repositório é o que o script aceita.
    writeFileSync(path.join(opt, "claude-global-contas.js"), readFileSync(new URL("../../backend-colima/claude-global-contas.js", import.meta.url), "utf8"));
    assert.match(rodar("box-compartilhado", true), /^ERRO=o Claude Code Global ainda não está instalado/);
    writeFileSync(path.join(etc, "config.json"), JSON.stringify({ porta: 18780, contribuicao: true, exigirConta: true }));
    assert.match(rodar("box-compartilhado", true), /^ERRO=ligue antes o global para box-compartilhado/);
    assert.deepEqual(cfg(), { porta: 18780, contribuicao: true, exigirConta: true }, "recusado, o arquivo fica como estava");
    for (const n of ["box-compartilhado", "box-1"]) writeFileSync(path.join(etc, "chaves", n), "k");
    assert.equal(rodar("box-compartilhado", true), "TIRAM=ok");
    assert.deepEqual(cfg(), { porta: 18780, contribuicao: true, exigirConta: true, tiramContas: ["box-compartilhado"] });
    assert.equal(statSync(path.join(etc, "config.json")).mode & 0o777, 0o600);
    assert.equal(rodar("box-compartilhado", true), "TIRAM=ok", "marcar de novo não repete");
    assert.equal(rodar("box-1", true), "TIRAM=ok");
    assert.deepEqual(cfg().tiramContas, ["box-1", "box-compartilhado"]);
    // O intermediário lê a mesma lista que o script grava.
    assert.deepEqual(contasDeUsuarios.lerConfig(cfg()).tiramContas, ["box-1", "box-compartilhado"]);
    // Desmarcar não exige o global ligado (o usuário pode já ter saído dele); o último a sair leva o campo junto.
    rmSync(path.join(etc, "chaves", "box-1"));
    assert.equal(rodar("box-1", false), "TIRAM=ok");
    assert.deepEqual(cfg().tiramContas, ["box-compartilhado"]);
    assert.equal(rodar("box-compartilhado", false), "TIRAM=ok");
    assert.deepEqual(cfg(), { porta: 18780, contribuicao: true, exigirConta: true });
    // Lista estragada à mão: o que não é nome de usuário sai na próxima gravação; o teto vale.
    writeFileSync(path.join(etc, "config.json"), JSON.stringify({ porta: 18780, tiramContas: ["Nome Ruim", 7, "box-9"] }));
    assert.equal(rodar("box-compartilhado", true), "TIRAM=ok");
    assert.deepEqual(cfg().tiramContas, ["box-9", "box-compartilhado"]);
    writeFileSync(path.join(etc, "config.json"), JSON.stringify({ porta: 18780, tiramContas: Array.from({ length: core.CG_MAX_TIRAM_CONTAS }, (_, i) => `box-${i}`) }));
    assert.match(rodar("box-compartilhado", true), /^ERRO=já são 16 usuários marcados/);
    assert.equal(core.CG_MAX_TIRAM_CONTAS, contasDeUsuarios.MAX_TIRAM_CONTAS, "o teto do admin é o do intermediário");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("estado e tela: quem tira pela conta, quem o admin marcou e quem ainda dá para marcar", async () => {
  const e = core.lerEstado(`ESTADO=${JSON.stringify({ instalado: true, contasDeUsuarios: true, marcaQuemTira: true, usuarios: [
    { nome: "box-c4", ligado: true, tiraPelaConta: true }, { nome: "box-compartilhado", ligado: true, tiraPeloAdmin: true }, { nome: "box-c3", ligado: true, tiraPelaConta: "sim", tiraPeloAdmin: 1 },
    { nome: "box-2", ligado: false }, { nome: "box-1", ligado: true }] })}`);
  assert.equal(e.marcaQuemTira, true);
  assert.deepEqual(e.usuarios.map((u) => [u.nome, u.tiraPelaConta, u.tiraPeloAdmin]), [["box-c4", true, false], ["box-compartilhado", false, true], ["box-c3", false, false], ["box-2", false, false], ["box-1", false, false]], "só `true` vale");
  assert.equal(core.lerEstado(`ESTADO=${JSON.stringify({ instalado: true, usuarios: [] })}`).marcaQuemTira, false, "intermediário de antes");
  assert.match(core.CG_ESTADO_SH, /"tiraPeloAdmin": p\.pw_name in tiram/); assert.match(core.CG_ESTADO_SH, /"marcaQuemTira": marca/);
  const v = await import("../../dist/renderer/lib/cg-uso-view.js");
  assert.deepEqual(v.quemTiraContas(e), { marcados: [{ nome: "box-c4", origem: "conta" }, { nome: "box-compartilhado", origem: "admin" }], candidatos: ["box-1", "box-c3"] }, "fora do global não é candidato");
  assert.deepEqual(v.quemTiraContas({ usuarios: [] }), { marcados: [], candidatos: [] });
});

test("coluna Conta própria: em dia, em cortesia até a data, sem conta (barrado ou exigência desligada), sem regra", async () => {
  const v = await import("../../dist/renderer/lib/cg-uso-view.js");
  const NOW = 1_800_000_000_000;
  const u = (regra, contasSuas = 0, contasValidas = 0) => ({ regra, contasSuas, contasValidas });
  assert.deepEqual(v.contaPropriaTexto(u({ exige: true, cortesiaAte: null }, 1, 1), true, NOW), { text: "em dia · 1 no rodízio", tone: "ok" });
  assert.deepEqual(v.contaPropriaTexto(u({ exige: true, cortesiaAte: null }), true, NOW), { text: "sem conta: não conversa", tone: "bad" });
  assert.deepEqual(v.contaPropriaTexto(u({ exige: true, cortesiaAte: null }), false, NOW), { text: "sem conta (exigência desligada)", tone: "muted" });
  assert.deepEqual(v.contaPropriaTexto(u({ exige: true, cortesiaAte: null }, 1, 0), true, NOW), { text: "sem conta válida · 1 fora do rodízio (login caiu ou desligada): não conversa", tone: "bad" });
  const cortesia = v.contaPropriaTexto(u({ exige: false, cortesiaAte: new Date(NOW + 6 * 86400_000).toISOString() }), true, NOW);
  assert.equal(cortesia.tone, "muted"); assert.match(cortesia.text, /^cortesia até \d{2}\/\d{2}$/);
  assert.match(v.contaPropriaTexto(u({ exige: false, cortesiaAte: new Date(NOW + 6 * 86400_000).toISOString() }, 2, 2), true, NOW).text, /^cortesia até \d{2}\/\d{2} · 2 no rodízio$/);
  assert.equal(v.contaPropriaTexto(u({ exige: false, cortesiaAte: null }), true, NOW).text, "dispensado");
  // Sem regra (box interna do dono, ou a máquina ainda não recebeu as regras): nunca barrado.
  assert.deepEqual(v.contaPropriaTexto(u(null), true, NOW), { text: "—", tone: "muted" });
  assert.deepEqual(v.contaPropriaTexto(u(null, 1, 1), true, NOW), { text: "1 no rodízio", tone: "muted" });
  assert.deepEqual(v.contaPropriaTexto({}, true, NOW), { text: "—", tone: "muted" }, "estado de um app de antes");
});

test("super admin tira uma conta do rodízio pela rota; os demais são recusados e a do login do root não sai", async () => {
  const m = await intermediario({ config: { contribuicao: true }, exigencia: { "box-1": { exige: false, tiraContas: true }, "box-c3": { exige: true } } });
  try {
    assert.equal((await m.entregar("box-c3")).status, 200);
    const tirar = (usuario, n) => m.pedir(usuario, `/meu-bot/rodizio/contas/${n}`, { method: "DELETE" });
    // A lista do super admin marca o que ele pode tirar (a do login do root, não); a dos outros nem traz a marca.
    assert.deepEqual((await m.rodizio("box-1")).contas.map((c) => [c.rotulo, c.tira === true]), [["Conta 1", false], ["Conta 2", true]]);
    assert.doesNotMatch(JSON.stringify(await m.rodizio("box-c3")), /tira/);
    assert.doesNotMatch(JSON.stringify(await m.rodizio("box-c1")), /tira/);
    // Sem chave, sem a marca da conta-api (mesmo o dono da conta) e usuário sem regra: nada sai.
    const origem = new URL((await m.pedir("box-c3", "/saude")).url).origin;
    assert.equal((await fetch(`${origem}/meu-bot/rodizio/contas/2`, { method: "DELETE" })).status, 401);
    const dono = await tirar("box-c3", 2);
    assert.equal(dono.status, 403); assert.equal(dono.headers.get("cache-control"), "no-store");
    assert.deepEqual((await dono.json()).erro, { codigo: "so_super", mensagem: "só um super admin tira uma conta do rodízio desta máquina" });
    assert.equal((await (await tirar("box-c1", 2)).json()).erro.codigo, "so_super");
    assert.equal(m.cs.listar().contas.filter((c) => c.dono === "box-c3").length, 1);
    // O super admin: a conta do login do root fica, número que não existe é 404, e o que não é número nem chega à rota.
    assert.equal((await (await tirar("box-1", 1)).json()).erro.codigo, "fixa");
    assert.equal((await (await tirar("box-1", 7)).json()).erro.codigo, "conta");
    for (const fora of ["0", "2/x", "padrao", "c-07467750"]) assert.equal((await tirar("box-1", fora)).status, 403, `${fora}: cai no "só atende conversas"`);
    // Sai a Conta 2: o registro do root a esquece, a pasta do login some e quem era atendido por ela muda de conta.
    const conta = m.cs.listar().contas.find((c) => c.dono === "box-c3");
    relay.ultimaContaDe.set("box-c1", conta.id); relay.ultimaContaDe.set("box-c3", "padrao");
    const ok = await tirar("box-1", 2);
    assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { n: 2 });
    assert.equal(m.cs.listar().contas.some((c) => c.id === conta.id), false);
    assert.equal(existsSync(path.join(conta.home, ".credentials.json")), false, "o login guardado do participante não fica na máquina");
    assert.equal(relay.ultimaContaDe.has("box-c1"), false); assert.equal(relay.ultimaContaDe.get("box-c3"), "padrao");
    assert.deepEqual((await m.rodizio("box-1")).contas.map((c) => c.rotulo), ["Conta 1"]);
    assert.equal((await m.rodizio("box-c3")).suas, 0);
    assert.equal((await (await tirar("box-1", 2)).json()).erro.codigo, "conta", "de novo: já saiu");
  } finally { relay.ultimaContaDe.clear(); m.fim(); }
});

test("quem o admin marcou na máquina tira pela rota, mesmo sem regra da conta; a lista dele traz a marca", async () => {
  const m = await intermediario({ config: { contribuicao: true, tiramContas: ["box-1"] }, exigencia: { "box-c3": { exige: true } } });
  try {
    assert.equal((await m.entregar("box-c3")).status, 200);
    assert.deepEqual((await m.rodizio("box-1")).contas.map((c) => [c.rotulo, c.tira === true]), [["Conta 1", false], ["Conta 2", true]]);
    assert.doesNotMatch(JSON.stringify(await m.rodizio("box-c3")), /tira/);
    assert.equal((await m.pedir("box-c3", "/meu-bot/rodizio/contas/2", { method: "DELETE" })).status, 403);
    const ok = await m.pedir("box-1", "/meu-bot/rodizio/contas/2", { method: "DELETE" });
    assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { n: 2 });
    assert.deepEqual((await m.rodizio("box-1")).contas.map((c) => c.rotulo), ["Conta 1"]);
  } finally { relay.ultimaContaDe.clear(); m.fim(); }
});

test("super admin confere todas as contas pela rota: o uso lido agora aparece na lista; os demais são recusados e nem veem a marca", async () => {
  const lidos = [];
  const conferencia = { token: async (c) => `tok-${c.id}`, uso: async (t) => { lidos.push(t); return { sessao: { pct: 37, resets: 1_900_000_000 }, semanal: { pct: 81, resets: 1_900_400_000 } }; } };
  const m = await intermediario({ config: { contribuicao: true }, exigencia: { "box-1": { exige: false, tiraContas: true }, "box-c3": { exige: true } }, conferencia });
  try {
    assert.equal((await m.entregar("box-c3")).status, 200);
    const conferir = (usuario, opts = { method: "POST" }) => m.pedir(usuario, "/meu-bot/rodizio/conferir", opts);
    // A marca que faz o app mostrar o "Conferir tudo" só vai para quem pode; nos demais o campo nem existe.
    assert.equal((await m.rodizio("box-1")).confere, true);
    assert.doesNotMatch(JSON.stringify(await m.rodizio("box-c3")), /confere/);
    assert.doesNotMatch(JSON.stringify(await m.rodizio("box-c1")), /confere/);
    // Sem chave, sem a marca (mesmo o dono da conta) e fora do POST exato: nada é lido.
    const origem = new URL((await m.pedir("box-c3", "/saude")).url).origin;
    assert.equal((await fetch(`${origem}/meu-bot/rodizio/conferir`, { method: "POST" })).status, 401);
    const dono = await conferir("box-c3");
    assert.equal(dono.status, 403); assert.equal(dono.headers.get("cache-control"), "no-store");
    assert.deepEqual((await dono.json()).erro, { codigo: "so_super", mensagem: "só um super admin confere as contas do rodízio desta máquina" });
    assert.equal((await (await conferir("box-c1")).json()).erro.codigo, "so_super");
    assert.equal((await conferir("box-1", { method: "GET" })).status, 403, 'GET cai no "só atende conversas"');
    assert.equal((await m.pedir("box-1", "/meu-bot/rodizio/conferir/2", { method: "POST" })).status, 403);
    assert.deepEqual(lidos, []);
    // O super admin: a conta com login é lida (a do login do root, aqui sem login, fica de fora) e a lista muda na hora.
    const antes = (await m.rodizio("box-1")).contas.find((c) => c.rotulo === "Conta 2");
    assert.deepEqual([antes.sessao, antes.semanal], [null, null]);
    const ok = await conferir("box-1");
    assert.equal(ok.status, 200); assert.equal(ok.headers.get("cache-control"), "no-store");
    assert.deepEqual(await ok.json(), { conferidas: 1, falhas: 0 });
    assert.equal(lidos.length, 1);
    const depois = (await m.rodizio("box-1")).contas.find((c) => c.rotulo === "Conta 2");
    assert.deepEqual([depois.sessao, depois.semanal, depois.estado], [{ pct: 37, resets: 1_900_000_000 }, { pct: 81, resets: 1_900_400_000 }, "ok"]);
    // De novo em seguida: a máquina segura 30 s entre um pedido e outro.
    const cedo = await conferir("box-1");
    assert.equal(cedo.status, 429); assert.equal((await cedo.json()).erro.codigo, "cedo");
    assert.equal(lidos.length, 1);
  } finally { relay.ultimaContaDe.clear(); m.fim(); }
});
