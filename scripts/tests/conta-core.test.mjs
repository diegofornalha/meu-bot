// Conta meu-bot, a parte pura: login pendente (state + PKCE), URL da página, parse do que a API devolve, renovação.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
const { SEM_PAPEL_GESTAO, acessoGestao, acessoDoApp, avisoDoAcesso, SEM_ADDON_COMPARTILHADO, passoDoPagamento, pagamentoNaoAbriu, papelParaGestao, URLS, LOGIN_PENDENTE_MS, deveRenovar, erroDaApi, novoLogin, parseContaInfo, parseLoginPendente, parsePrefs, parseSessao, retornoConfere, sessaoAcabou, urlDeLogin } = createRequire(import.meta.url)("../../dist/main/conta/conta-core.js");

const AGORA = Date.parse("2026-11-07T12:00:00Z");
const UUID = "077a1dd5-1fd3-45bc-9eef-506a7fd71201";
const conta = () => ({ id: UUID, email: "Ana@Exemplo.com", nome: "Ana", foto: "https://foto/x.png", admin: null, licenca: { plan: "pro", status: "active", interval: "month", memberSince: "2026-01-01T00:00:00.000Z", trialEnd: null, expiresAt: null, deviceLimit: 2, produtos: [], pagamento: null, updatedAt: "2026-01-01T00:00:00.000Z", updatedBy: "admin" }, devices: [{ id: "33333333-3333-4333-8333-333333333333", alias: "0123456789ab", name: "Mac", user: "ana", platform: "darwin", status: "active", requestedAt: null, firstSeen: "2026-01-01T00:00:00.000Z", lastSeen: "2026-01-02T00:00:00.000Z", apps: { "meu-bot": { version: "0.79.0", lastSeen: "2026-01-02T00:00:00.000Z" } }, este: true }, { id: "lixo" }], maquinas: [{ id: UUID, apelido: null, vinculadaPor: "app" }, { id: "x" }], pedidos: 2 });
const sessao = () => ({ refresh: "K-fcXwpUMEabK-fcXwpUMEabK-fcXwpUMEabK-fcXwp", acesso: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJjMSJ9.abc", expiraEm: "2026-11-07T13:00:00.000Z", conta: conta() });

test("novoLogin: state e verifier aleatórios, challenge = base64url(sha256(verifier)); parseLoginPendente aceita até 10 min", () => {
  const p = novoLogin(AGORA);
  assert.match(p.state, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(p.challenge, createHash("sha256").update(p.verifier).digest("base64url"));
  assert.notEqual(novoLogin().state, p.state);
  assert.deepEqual(parseLoginPendente(p, AGORA + 60_000), p);
  assert.equal(parseLoginPendente(p, AGORA + LOGIN_PENDENTE_MS + 1), null, "vencido");
  assert.equal(parseLoginPendente({ ...p, state: "curto" }, AGORA), null);
  assert.equal(parseLoginPendente(null, AGORA), null);
  assert.equal(retornoConfere(p, p.state), true);
  assert.equal(retornoConfere(p, "outro"), false);
  assert.equal(retornoConfere(null, p.state), false);
});

test("urlDeLogin: página do canal com esquema, state, challenge, app e versão na query", () => {
  const u = new URL(urlDeLogin(URLS.staging.auth, { esquema: "meu-bot-staging", state: "s", challenge: "c", app: "meu-bot-staging", versao: "0.79.0" }));
  assert.equal(u.origin, "https://auth-staging.agentesgrok.com"); assert.equal(u.pathname, "/entrar");
  assert.equal(u.searchParams.get("esquema"), "meu-bot-staging"); assert.equal(u.searchParams.get("v"), "0.79.0"); assert.equal(u.searchParams.get("challenge"), "c");
  assert.equal(URLS.estavel.api, "https://conta.agentesgrok.com");
  assert.equal(URLS.staging.console, "https://console-staging.agentesgrok.com");
});

test("parseContaInfo: e-mail em minúsculas, devices e máquinas fora do formato caem, licença pelo parse da máquina", () => {
  const c = parseContaInfo(conta(), AGORA);
  assert.equal(c.email, "ana@exemplo.com"); assert.equal(c.licenca.plan, "pro"); assert.equal(c.pedidos, 2);
  assert.equal(c.devices.length, 1); assert.equal(c.devices[0].este, true); assert.equal(c.devices[0].apps["meu-bot"].version, "0.79.0");
  assert.equal(c.maquinas.length, 1);
  assert.deepEqual(c.orgs, [], "API antiga: sem organizações");
  const o = parseContaInfo({ ...conta(), orgs: [{ id: UUID, slug: "coflow", nome: "Coflow", papel: "dona", membros: 3, assentos: 5 }, { id: UUID, slug: "Co Flow", nome: "x" }, { id: "x", slug: "ok", nome: "x" }, { id: UUID, slug: "outra", nome: "Outra", papel: "chefe" }] }, AGORA).orgs;
  assert.deepEqual(o, [{ id: UUID, slug: "coflow", nome: "Coflow", papel: "dona", membros: 3, assentos: 5 }, { id: UUID, slug: "outra", nome: "Outra", papel: "membro", membros: 0, assentos: 0 }], "organizações fora do formato caem; papel estranho vira membro");
  assert.equal(parseContaInfo({ ...conta(), foto: "http://inseguro" }).foto, null);
  assert.equal(parseContaInfo({ ...conta(), id: "x" }), null);
  assert.equal(parseContaInfo({ ...conta(), email: "semarroba" }), null);
  assert.equal(parseContaInfo({ ...conta(), licenca: "lixo" }).licenca.plan, "free", "licença ilegível vira a default");
  assert.equal("semPrazo" in c.licenca, false, "conta comum: sem o campo");
  assert.equal(parseContaInfo({ ...conta(), licenca: { ...conta().licenca, semPrazo: true } }, AGORA).licenca.semPrazo, true, "super admin: o Pro sem prazo chega à tela");
  assert.equal("semPrazo" in parseContaInfo({ ...conta(), licenca: { ...conta().licenca, semPrazo: "sim" } }, AGORA).licenca, false, "só o true da API vale");
  assert.deepEqual({ nomeLogin: c.nomeLogin, perfil: c.perfil, provedores: c.provedores, dadosUso: c.dadosUso }, { nomeLogin: null, perfil: { nomeProprio: null, sobrenome: null }, provedores: [], dadosUso: true }, "API antiga: perfil vazio, dados de uso ligados");
  const d = parseContaInfo({ ...conta(), nomeLogin: "Ana do Google", perfil: { nomeProprio: "Ana", sobrenome: 7, cidade: "Rio" }, provedores: ["google.com", "facebook.com", 3], dadosUso: false }, AGORA);
  assert.equal(d.nomeLogin, "Ana do Google"); assert.deepEqual(d.perfil, { nomeProprio: "Ana", sobrenome: null }, "só nome e sobrenome; o resto cai");
  assert.deepEqual(d.provedores, ["google.com"], "provedor fora da lista cai"); assert.equal(d.dadosUso, false);
  assert.deepEqual(parsePrefs({ dadosUso: false }), { dadosUso: false }); assert.deepEqual(parsePrefs(null), { dadosUso: true }); assert.deepEqual(parsePrefs({ dadosUso: "x" }), { dadosUso: true });
});

test("parseSessao: a resposta do /token e o conta.bin; refresh, acesso (JWT) e expiraEm obrigatórios", () => {
  const s = parseSessao(sessao(), AGORA);
  assert.equal(s.conta.email, "ana@exemplo.com"); assert.equal(s.expiraEm, "2026-11-07T13:00:00.000Z"); assert.equal(s.fotoLocal, null);
  assert.equal(parseSessao({ ...sessao(), fotoLocal: "data:image/png;base64,iVBORw0KGgo=" }).fotoLocal, "data:image/png;base64,iVBORw0KGgo=");
  assert.equal(parseSessao({ ...sessao(), fotoLocal: "https://x/y.png" }).fotoLocal, null, "só data URL de imagem");
  assert.equal(parseSessao({ ...sessao(), acesso: "nao-e-jwt" }), null);
  assert.equal(parseSessao({ ...sessao(), expiraEm: "amanhã" }), null);
  assert.equal(parseSessao({ ...sessao(), conta: null }), null);
  assert.equal(parseSessao("x"), null);
});

test("deveRenovar: a menos de 5 min do fim, ou data ilegível; erroDaApi usa o `erro` do corpo; 401 = sessão acabou", () => {
  assert.equal(deveRenovar("2026-11-07T13:00:00.000Z", AGORA), false);
  assert.equal(deveRenovar("2026-11-07T12:04:00.000Z", AGORA), true);
  assert.equal(deveRenovar("lixo", AGORA), true);
  assert.equal(erroDaApi(401, { erro: "sessão vencida; entre de novo" }), "sessão vencida; entre de novo");
  assert.equal(erroDaApi(429, null), "muitas tentativas; espere um minuto");
  assert.match(erroDaApi(502, {}), /502/);
  assert.equal(sessaoAcabou(401), true); assert.equal(sessaoAcabou(500), false);
});

test("gestão: só conta com papel de admin ou super admin abre; conta comum e ninguém logado ficam de fora", () => {
  assert.equal(acessoGestao({ admin: "super" }), "ok");
  assert.equal(acessoGestao({ admin: "admin" }), "ok");
  assert.equal(acessoGestao({ admin: null }), "sem-papel");
  assert.equal(acessoGestao({ admin: "dona" }), "sem-papel", "papel desconhecido não libera");
  assert.equal(acessoGestao(null), "sem-conta");
  assert.match(SEM_PAPEL_GESTAO, /só admin ou super admin/);
});

test("gestão: o papel confirmado agora pelo servidor vence o guardado; sem resposta vale o último guardado", () => {
  assert.equal(acessoGestao(papelParaGestao({ admin: null }, { admin: "super" })), "sem-papel", "rebaixado no console perde o acesso na conferência");
  assert.equal(acessoGestao(papelParaGestao({ admin: "admin" }, { admin: null })), "ok", "promovido entra sem reabrir o app");
  assert.equal(acessoGestao(papelParaGestao(null, { admin: "admin" })), "ok", "sem internet: vale o último confirmado");
  assert.equal(acessoGestao(papelParaGestao(null, { admin: null })), "sem-papel");
  assert.equal(acessoGestao(papelParaGestao(null, null)), "sem-conta");
});

test("parseContaInfo: addonsAte só leva add-on meu-bot-<app> com data que se lê; o resto cai fora", () => {
  const ate = (x) => parseContaInfo({ ...conta(), addonsAte: x }, AGORA).addonsAte;
  assert.deepEqual(ate({ "meu-bot-compartilhado": "2027-01-10T12:00:00.000Z" }), { "meu-bot-compartilhado": "2027-01-10T12:00:00.000Z" });
  assert.deepEqual(ate({ x: "2027-01-01", "meu-bot-a": "lixo", "meu-bot-b": 5, "meu-bot-c": null, "meu-bot-D": "2027-01-01" }), {});
  for (const ruim of [["meu-bot-a"], null, "meu-bot-a", 5]) assert.deepEqual(ate(ruim), {}, JSON.stringify(ruim));
  const { addonsAte: _, ...semCampo } = conta();
  assert.deepEqual(parseContaInfo(semCampo, AGORA).addonsAte, {}, "API antiga, sem o campo");
});

test("acessoDoApp: o compartilhado (teste e produção) abre para super admin ou quem tem o add-on; gestão como antes", () => {
  const CCC = "meu-bot-compartilhado";
  const ccc = { supportAdmin: false, maquinaFixa: "meu-box-compartilhado", addon: CCC };
  const gestao = { supportAdmin: true, maquinaFixa: null, addon: null }, comum = { supportAdmin: false, maquinaFixa: null, addon: null };
  const com = { licenca: { produtos: [CCC] } }, sem = { licenca: { produtos: ["meu-bot-finance"] } };
  const sup = { admin: "super" }, adm = { admin: "admin" }, pessoa = { admin: null };
  assert.deepEqual([{ ...sup, ...sem }, sup, { ...pessoa, ...com }, { ...adm, ...com }, { ...pessoa, ...sem }, { ...adm, ...sem }, pessoa, null].map((c) => acessoDoApp(ccc, c)), ["ok", "ok", "ok", "ok", "sem-addon", "sem-addon", "sem-addon", "sem-conta"]);
  assert.equal(acessoDoApp({ ...ccc, addon: null }, pessoa), "ok", "app de máquina fixa sem add-on próprio: sem portão");
  assert.deepEqual([sup, adm, pessoa, null].map((c) => acessoDoApp(gestao, c)), ["ok", "ok", "sem-papel", "sem-conta"]);
  assert.deepEqual([sup, pessoa, null].map((c) => acessoDoApp(comum, c)), ["ok", "ok", "ok"]);
  assert.equal(avisoDoAcesso("sem-addon"), SEM_ADDON_COMPARTILHADO);
  assert.match(SEM_ADDON_COMPARTILHADO, /página de pagamento abriu no seu navegador/);
  assert.match(SEM_ADDON_COMPARTILHADO, /Fechou a página sem pagar\? Use o botão abaixo/, "o aviso aponta o botão que reabre o pagamento");
  assert.equal(avisoDoAcesso("sem-papel"), SEM_PAPEL_GESTAO);
  assert.equal(avisoDoAcesso("ok"), null); assert.equal(avisoDoAcesso("sem-conta"), null);
});

test("passoDoPagamento: abre o checkout uma vez por espera, espera, destrava quando o add-on chega e zera ao parar", () => {
  const nada = { checkoutAberto: false, esperando: false }, esperando = { checkoutAberto: true, esperando: true };
  const p = (acesso, e, pode = true, temAddon = true) => passoDoPagamento(acesso, temAddon, e, pode);
  assert.deepEqual(p("sem-addon", nada), { abrirCheckout: true, esperar: true, parar: false, abrirMaquina: false }, "o seletor apareceu sem o add-on");
  assert.deepEqual(p("sem-addon", esperando), { abrirCheckout: false, esperar: false, parar: false, abrirMaquina: false }, "já abriu e já espera: nada de novo");
  assert.deepEqual(p("sem-addon", { checkoutAberto: false, esperando: true }, false), { abrirCheckout: false, esperar: false, parar: false, abrirMaquina: false }, "a releitura da espera não reabre o checkout que falhou");
  assert.deepEqual(p("sem-addon", { checkoutAberto: false, esperando: true }, true).abrirCheckout, true, "o seletor apareceu de novo depois da falha: tenta outra vez");
  assert.deepEqual(p("ok", esperando), { abrirCheckout: false, esperar: false, parar: true, abrirMaquina: true }, "pagou: para a espera e abre a máquina");
  assert.deepEqual(p("sem-conta", esperando), { abrirCheckout: false, esperar: false, parar: true, abrirMaquina: false }, "saiu da conta: para e zera, sem abrir nada");
  assert.deepEqual(p("ok", nada), { abrirCheckout: false, esperar: false, parar: false, abrirMaquina: false }, "conta com o add-on, sem espera: nada");
  assert.deepEqual(p("sem-addon", nada, true, false), { abrirCheckout: false, esperar: false, parar: false, abrirMaquina: false }, "app sem add-on próprio: nunca abre checkout");
  assert.match(pagamentoNaoAbriu("sem internet"), /não consegui abrir a página de pagamento \(sem internet\)/);
});

test("seletor: o botão \"Abrir o pagamento\" existe, aparece só com a conta sem o add-on e chama o canal dele", async () => {
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(new URL("../../src/renderer/picker.html", import.meta.url), "utf8");
  const r = await readFile(new URL("../../src/renderer/picker.ts", import.meta.url), "utf8");
  const m = await readFile(new URL("../../src/main/maquina/picker.ts", import.meta.url), "utf8");
  assert.match(html, /<section id="pk-pagar" class="pagar" hidden[\s\S]*id="pk-pagar-btn"[^>]*>Assinar agora<\/button>/);
  assert.ok(r.includes("pintarOferta(payload.oferta);") && r.includes("window.picker.abrirPagamento()") && r.includes("filterEl.hidden = payload.semLista;"));
  assert.ok(m.includes("oferta: ofertaAtual(),") && m.includes('acessoDoAppAtual() !== "sem-addon" ? undefined'));
  assert.ok(m.includes('handleShared("picker:abrir-pagamento"') && m.includes('acessoDoAppAtual() !== "sem-addon") throw'), "o main recusa quem já tem acesso");
});

test("cartão de assinatura: o preço do app é o do catálogo de produção da conta-api", async () => {
  const { readFile } = await import("node:fs/promises");
  const { OFERTAS_DOS_APPS, precoPorMes } = createRequire(import.meta.url)("../../dist/main/conta/conta-core.js");
  const toml = await readFile(new URL("../../conta-api/wrangler.toml", import.meta.url), "utf8");
  const prod = JSON.parse(/^ABACATEPAY_ADDONS = '(.*)'$/m.exec(toml)[1]);
  for (const [addon, o] of Object.entries(OFERTAS_DOS_APPS)) {
    assert.ok(prod[addon], `${addon} à venda em produção`);
    assert.equal(o.centavos, prod[addon].centavos, `${addon}: o preço do cartão é o do catálogo`);
    assert.equal(o.nome, prod[addon].rotulo);
  }
  assert.equal(precoPorMes(24900), "R$ 249");
  assert.equal(precoPorMes(9790), "R$ 97,90");
});
