// Configurações › Sua conta: os campos da licença, o selo do cartão, as partes de cada aparelho e as frases da página.
import { test } from "node:test";
import assert from "node:assert/strict";

const { camposDaLicenca, licenseSummary } = await import("../../dist/renderer/lib/admin-view.js");
const { aparelhoEmPartes, fraseDaLicencaLivre, linhaDoPlanoDaConta, resumoDaPagina, seloDaLicenca } = await import("../../dist/renderer/lib/sua-conta-view.js");

const AGORA = Date.parse("2026-12-19T12:00:00Z");
const licenca = (extra = {}) => ({ plan: "pro", status: "active", interval: null, memberSince: "2026-12-05T12:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 100, produtos: [], pagamento: null, updatedAt: "", updatedBy: "admin", ...extra });
const visao = (extra = {}, lic = {}) => ({ license: licenca(lic), devices: [], activeCount: 3, pendingCount: 0, deviceLimit: 100, ...extra });
const ADDONS = [{ nome: "meu-bot-finance", rotulo: "Finanças" }, { nome: "meu-bot-video", rotulo: "Vídeos" }];

test("campos da licença: plano com os add-ons em selos, e os aparelhos com o medidor", () => {
  const campos = camposDaLicenca(visao({}, { produtos: ["meu-bot-finance", "meu-bot-video", "mvp-x"] }), AGORA, ADDONS);
  assert.deepEqual(campos.map((c) => c.id), ["plano", "status", "desde", "ciclo", "aparelhos"]);
  const plano = campos[0];
  assert.equal(plano.valor, "Pro"); assert.deepEqual(plano.selos, ["Finanças", "Vídeos", "mvp-x"]);
  assert.equal(campos[1].valor, "Ativo"); assert.equal(campos[1].ok, true);
  assert.equal(campos[3].valor, "-", "sem ciclo");
  const ap = campos.at(-1);
  assert.equal(ap.valor, "3/100 ativos"); assert.equal(ap.pct, 3); assert.equal(ap.nota, ""); assert.equal(ap.ok, null);
});

test("campos da licença: trial, validade vencida e pedidos de aparelho entram só quando existem", () => {
  const trial = camposDaLicenca(visao({}, { status: "trialing", trialEnd: "2026-12-25T00:00:00Z" }), AGORA);
  assert.ok(trial.some((c) => c.id === "trial" && c.rotulo === "Trial termina"));
  const vencida = camposDaLicenca(visao({}, { expiresAt: "2026-01-01T00:00:00Z" }), AGORA).find((c) => c.id === "expira");
  assert.equal(vencida.ok, false, "validade no passado pede atenção");
  const futura = camposDaLicenca(visao({}, { expiresAt: "2027-01-01T00:00:00Z" }), AGORA).find((c) => c.id === "expira");
  assert.equal(futura.ok, null);
  const pedidos = camposDaLicenca(visao({ activeCount: 2, deviceLimit: 2, pendingCount: 1 }), AGORA).at(-1);
  assert.equal(pedidos.pct, 100); assert.equal(pedidos.nota, "1 pedido(s) de aparelho"); assert.equal(pedidos.ok, false);
  assert.equal(camposDaLicenca(visao({ activeCount: 5, deviceLimit: 2 }), AGORA).at(-1).pct, 100, "o medidor não passa de 100");
  assert.equal(camposDaLicenca(visao({ deviceLimit: 0 }), AGORA).at(-1).pct, null, "sem limite não há medidor");
});

test("o texto corrido do admin sai dos mesmos campos", () => {
  const v = visao({ activeCount: 1, deviceLimit: 2, pendingCount: 1 }, { produtos: ["meu-bot-finance"] });
  const linhas = licenseSummary(v, AGORA, ADDONS).map((l) => l.text);
  assert.equal(linhas[0], "Plano: Pro + Finanças");
  assert.equal(linhas.at(-1), "Aparelhos: 1/2 ativos · 1 pedido(s) de aparelho");
  assert.equal(linhas.length, camposDaLicenca(v, AGORA, ADDONS).length);
});

test("selo da licença: ativo é verde, trial e free só informam, expirado (pelo status ou pela data) é erro", () => {
  assert.deepEqual(seloDaLicenca(licenca(), AGORA), { texto: "Ativo", tom: "ok" });
  assert.deepEqual(seloDaLicenca(licenca({ status: "trialing" }), AGORA), { texto: "Trial", tom: "neutro" });
  assert.deepEqual(seloDaLicenca(licenca({ plan: "free", status: "free" }), AGORA), { texto: "Free", tom: "neutro" });
  assert.deepEqual(seloDaLicenca(licenca({ status: "expired" }), AGORA), { texto: "Expirado", tom: "erro" });
  assert.deepEqual(seloDaLicenca(licenca({ expiresAt: "2026-01-01T00:00:00Z" }), AGORA), { texto: "Expirado", tom: "erro" }, "ativo com a validade vencida");
  assert.equal(seloDaLicenca(licenca({ expiresAt: "2027-01-01T00:00:00Z" }), AGORA).tom, "ok");
});

test("aparelho em partes: apps em ordem com a versão, o resumo conta os apps e o visto vem escrito", () => {
  const d = { id: "abc", name: "cursor", user: "cursor", platform: "macOS 25.6.0", app: "", firstSeen: "", lastSeen: "2026-12-17T12:00:00Z", status: "active", requestedAt: null, apps: { "meu-bot-staging": { version: "1.15.0", lastSeen: "" }, "meu-bot": { version: "1.15.0", lastSeen: "" }, "meu-bot-exemplo": { version: "", lastSeen: "" } } };
  const p = aparelhoEmPartes(d, AGORA);
  assert.equal(p.nome, "cursor"); assert.equal(p.sistema, "macOS 25.6.0");
  assert.deepEqual(p.apps, [{ nome: "meu-bot", versao: "1.15.0" }, { nome: "meu-bot-exemplo", versao: "?" }, { nome: "meu-bot-staging", versao: "1.15.0" }]);
  assert.equal(p.resumo, "3 apps do meu-bot"); assert.equal(p.estado, "Ativo"); assert.equal(p.tom, "ok");
  assert.match(p.visto, /^visto há 2 dias$/);
  assert.equal(aparelhoEmPartes({ ...d, apps: { "meu-bot": { version: "1.0.0", lastSeen: "" } } }, AGORA).resumo, "1 app do meu-bot");
});

test("aparelho em partes: registro antigo sem apps, sem nome e pendente", () => {
  const antigo = aparelhoEmPartes({ id: "abc123", name: "", user: "", platform: "", app: "0.9.0", firstSeen: "", lastSeen: "", status: "active", requestedAt: null, apps: {} }, AGORA);
  assert.equal(antigo.nome, "abc123", "sem nome, o id"); assert.deepEqual(antigo.apps, []); assert.equal(antigo.resumo, "0.9.0"); assert.equal(antigo.visto, "");
  const semCampo = aparelhoEmPartes({ id: "x", name: "pc", user: "", platform: "Windows 11", app: "", firstSeen: "", lastSeen: "", status: "active", requestedAt: null }, AGORA);
  assert.deepEqual(semCampo.apps, [], "backend antigo sem o campo apps não quebra"); assert.equal(semCampo.resumo, "");
  const pendente = aparelhoEmPartes({ id: "y", name: "novo", user: "", platform: "macOS 26", app: "", firstSeen: "", lastSeen: "2026-12-19T11:00:00Z", status: "pending", requestedAt: "2026-12-19T11:00:00Z", apps: {} }, AGORA);
  assert.equal(pendente.estado, "Pendente"); assert.equal(pendente.tom, "aviso"); assert.equal(pendente.visto, "pedido enviado ao admin");
});

test("frases da página: o resumo do título, a linha do plano da conta e a faixa da licença livre", () => {
  assert.deepEqual(resumoDaPagina("a@b.com", undefined), { quem: "a@b.com", resto: "" }, "janela deste Mac: só quem entrou");
  assert.deepEqual(resumoDaPagina(null, undefined), { quem: "entrar", resto: "" });
  assert.deepEqual(resumoDaPagina("a@b.com", null), { quem: "a@b.com", resto: "plano e aparelhos" });
  assert.deepEqual(resumoDaPagina("a@b.com", visao({ devices: [{}, {}, {}] })), { quem: "a@b.com", resto: "Pro · 3 aparelhos" });
  assert.deepEqual(resumoDaPagina(null, visao({ devices: [{}] }, { plan: "free", status: "free" })), { quem: "entrar", resto: "Free · 1 aparelho" });
  assert.equal(linhaDoPlanoDaConta({ licenca: licenca(), devices: [{}], pedidos: 0 }), "Plano da conta: Pro · 1 aparelho");
  assert.equal(linhaDoPlanoDaConta({ licenca: licenca({ plan: "free" }), devices: [{}, {}], pedidos: 2 }), "Plano da conta: Free · 2 aparelhos · 2 pedidos abertos");
  assert.equal(linhaDoPlanoDaConta({ licenca: licenca(), devices: [], pedidos: 1 }), "Plano da conta: Pro · 0 aparelhos · 1 pedido aberto");
  assert.equal(fraseDaLicencaLivre("meu-box", 10), "A sua conta tem uma licença que meu-box ainda não usa. Ela vale em 10 bots ao mesmo tempo.");
  assert.match(fraseDaLicencaLivre("meu-box", 1), /um bot por vez\.$/);
});
