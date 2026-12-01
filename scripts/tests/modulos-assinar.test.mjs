// Comprar o add-on de um produto de módulos direto na página Módulos (Este Mac): o catálogo lido do config.js do
// console, a resposta do POST /conta/assinatura, o que a página mostra e a espera do pagamento. Tudo puro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { CONFERIR_A_CADA_MS, CONFERIR_POR_MS, caminhoDoMarketplace, proximaConferencia, reais, textoDaEspera, vistaDaOferta } from "../../dist/renderer/modulos/modulos-oferta-core.js";
const req = createRequire(import.meta.url);
const { ofertasDoConfigJs, respostaDoCheckout, urlDoCheckoutOk } = req("../../dist/main/modulos/modulos-assinar-core.js");
const { acessoAddon, acessoModulos } = req("../../dist/main/licenca/licenca.js");

/** O config.js como o Worker o serve (conta-api/src/index.ts, consolePagina): campos de lista em JSON dentro de texto. */
const configJs = (o) => `window.MEU_BOT_CONTA = ${JSON.stringify({ api: "https://conta-staging.agentesgrok.com", canal: "staging", pagamentos: "1", addons: JSON.stringify([{ nome: "meu-bot-finance", rotulo: "Finanças", centavos: 99700 }, { nome: "meu-bot-video", rotulo: "Vídeos", centavos: 19700 }]), marketplace: JSON.stringify([{ id: "pro", slug: "pro" }, { id: "meu-bot-finance", slug: "financas" }, { id: "meu-bot-video", slug: "videos" }]), ...o })};\n`;
/** Nada no caminho de Este Mac manda a pessoa ao admin ou ao suporte: ela se ativa sozinha. */
const semAdmin = (t) => assert.doesNotMatch(t, /admin|suporte|fale com a gente/i, t);

test("catálogo: os add-ons à venda saem do config.js do console, com preço, rótulo e a página do Marketplace", () => {
  assert.deepEqual(ofertasDoConfigJs(configJs({})), [
    { produto: "meu-bot-finance", rotulo: "Finanças", centavos: 99700, slug: "financas" },
    { produto: "meu-bot-video", rotulo: "Vídeos", centavos: 19700, slug: "videos" },
  ]);
  assert.deepEqual(ofertasDoConfigJs(configJs({ pagamentos: "" })), [], "pagamentos desligados: nada à venda");
  assert.deepEqual(ofertasDoConfigJs(configJs({ marketplace: "[]" })).map((o) => o.slug), [null, null], "sem a ficha: a lista do Marketplace");
  assert.deepEqual(ofertasDoConfigJs(configJs({ addons: JSON.stringify([{ nome: "x", rotulo: "X", centavos: 1 }, { nome: "meu-bot-a", rotulo: "", centavos: 1 }, { nome: "meu-bot-b", rotulo: "B", centavos: 0 }, { nome: "meu-bot-c", rotulo: "C", centavos: 1.5 }]) })), [], "fora do formato não vira oferta");
  for (const ruim of ["", "<!doctype html>", "window.MEU_BOT_CONTA = {", "window.OUTRA = {}", configJs({ addons: "não é json" })]) assert.deepEqual(ofertasDoConfigJs(ruim), [], ruim.slice(0, 30));
});

test("assinar: a resposta da API vira o que a página mostra; só a página da AbacatePay abre", () => {
  assert.deepEqual(respostaDoCheckout(200, { url: "https://app.abacatepay.com/pay/bill_x" }), { ok: true, url: "https://app.abacatepay.com/pay/bill_x" });
  for (const url of ["https://abacatepay.com.evil.io/x", "http://app.abacatepay.com/x", "javascript:alert(1)", null]) {
    assert.equal(urlDoCheckoutOk(url), false, String(url));
    assert.equal(respostaDoCheckout(200, { url }).ok, false, String(url));
  }
  const casos = [
    [409, { erro: "sua conta de super admin já tem o Vídeos" }, "ja-tem"],
    [409, { erro: "você já tem uma assinatura ativa do Vídeos" }, "ja-tem"],
    [401, { erro: "sessão inválida" }, "sem-sessao"],
    [401, null, "sem-sessao"],
    [503, { erro: "a assinatura pelo site ainda não está ligada; fale com o suporte" }, "desligado"],
    [429, { erro: "muitas tentativas; espere um minuto" }, "outro"],
    [400, { erro: "este produto não está à venda aqui" }, "outro"],
    [502, { erro: "não deu para abrir o pagamento agora; tente de novo" }, "outro"],
    [500, { erro: "falha interna; fale com o suporte" }, "outro"],
    [0, { erro: "sem resposta" }, "outro"],
  ];
  for (const [status, corpo, motivo] of casos) {
    const r = respostaDoCheckout(status, corpo);
    assert.equal(r.ok, false); assert.equal(r.motivo, motivo, `${status}`);
    assert.ok(r.erro.length > 0); semAdmin(r.erro.replace(/super admin/, "conta"));
  }
  assert.equal(respostaDoCheckout(409, { erro: "você já tem uma assinatura ativa do Vídeos" }).erro, "você já tem uma assinatura ativa do Vídeos", "o 409 da API diz o que já tem");
  assert.equal(respostaDoCheckout(400, { erro: "este produto não está à venda aqui" }).erro, "este produto não está à venda aqui");
});

test("página: Este Mac à venda mostra a oferta com o preço do catálogo; sem venda, aviso sem admin; SSH, o aviso de sempre", () => {
  const venda = vistaDaOferta({ local: true, liberado: false, rotulo: "Vídeos", aVenda: { rotulo: "Vídeos", centavos: 19700 } });
  assert.equal(venda.tipo, "oferta");
  assert.equal(venda.assinar, "Assinar Vídeos · R$ 197/mês");
  assert.equal(venda.marketplace, "Ver no Marketplace");
  semAdmin(venda.texto);
  assert.match(venda.texto, /sem reiniciar/);

  const semVenda = vistaDaOferta({ local: true, liberado: false, rotulo: "Vídeos", aVenda: null });
  assert.equal(semVenda.tipo, "aviso"); semAdmin(semVenda.texto);
  assert.equal(semVenda.conferir, "Conferir minha conta");
  assert.equal(semVenda.marketplace, "Ver no Marketplace");

  assert.deepEqual(vistaDaOferta({ local: true, liberado: false, rotulo: "Vídeos", aVenda: undefined }), { tipo: "lendo" });
  for (const local of [true, false]) assert.deepEqual(vistaDaOferta({ local, liberado: true, rotulo: "Vídeos", aVenda: null }), { tipo: "nada" }, "liberado: nada a oferecer");

  // Máquina por SSH: a licença é a do admin, e o aviso continua dizendo isso (sem botão de assinar, mesmo à venda).
  const ssh = vistaDaOferta({ local: false, liberado: false, rotulo: "Vídeos", aVenda: { rotulo: "Vídeos", centavos: 19700 } });
  assert.equal(ssh.tipo, "aviso"); assert.equal(ssh.conferir, null);
  assert.match(ssh.texto, /admin inclui o add-on na licença desta máquina/);
  assert.match(ssh.texto, /Marketplace/);
});

test("preço em reais como o Marketplace mostra, e a página do item no console", () => {
  assert.equal(reais(19700), "R$ 197");
  assert.equal(reais(99700), "R$ 997");
  assert.equal(reais(4750), "R$ 47,50");
  assert.equal(reais(199700), "R$ 1.997");
  assert.equal(reais(5), "R$ 0,05");
  assert.equal(caminhoDoMarketplace("videos"), "/account/marketplace/videos");
  for (const s of [null, undefined, "", "../conta", "Videos", "a/b"]) assert.equal(caminhoDoMarketplace(s), "/account/marketplace", String(s));
});

test("espera do pagamento: confere a cada 5 s por até 10 min; depois só o 'Já paguei, conferir'", () => {
  assert.equal(CONFERIR_A_CADA_MS, 5000); assert.equal(CONFERIR_POR_MS, 600000);
  const t0 = 1_000_000;
  assert.equal(proximaConferencia(t0, t0), 5000);
  assert.equal(proximaConferencia(t0, t0 + 9 * 60_000), 5000);
  assert.equal(proximaConferencia(t0, t0 + CONFERIR_POR_MS - CONFERIR_A_CADA_MS), 5000, "a última volta cabe nos 10 min");
  assert.equal(proximaConferencia(t0, t0 + CONFERIR_POR_MS - CONFERIR_A_CADA_MS + 1), null);
  assert.equal(proximaConferencia(t0, t0 + 11 * 60_000), null);
  // Quantas voltas a espera dá, no máximo: 10 min / 5 s.
  let n = 0, agora = t0; for (let ms = proximaConferencia(t0, agora); ms !== null; ms = proximaConferencia(t0, agora)) { agora += ms; n++; }
  assert.equal(n, 120);
  const aguardando = textoDaEspera({ fase: "aguardando", desde: t0 }, "Vídeos"), esgotada = textoDaEspera({ fase: "esgotada" }, "Vídeos");
  assert.match(aguardando, /Aguardando o pagamento do "Vídeos"/); semAdmin(aguardando);
  assert.match(esgotada, /Já paguei, conferir/); semAdmin(esgotada);
});

test("licença dos módulos: em Este Mac vale a da conta (o add-on pago libera sem admin); nas máquinas, a regra de sempre", () => {
  const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "system", ...over }, devices: [] });
  const P = "meu-bot-video";
  assert.equal(acessoModulos(lic({ produtos: [P] }), "local", P), "ok", "Este Mac com o add-on na conta: libera");
  assert.equal(acessoModulos(lic({ produtos: [] }), "local", P), "ausente", "sem o add-on: a página oferece assinar");
  assert.equal(acessoModulos(lic({ produtos: [P], expiresAt: "2020-01-01T00:00:00Z" }), "local", P), "expirada");
  assert.equal(acessoModulos(null, "local", P), "unknown", "sem conta");
  assert.equal(acessoModulos(lic({ produtos: [P] }), "agente-box", P), "ok");
  assert.equal(acessoModulos(lic({}), "agente-box", P), "ausente");
  // O resto do app (CRM, app que exige o add-on) segue a regra antiga em Este Mac.
  assert.equal(acessoAddon(lic({ produtos: [P] }), "local", P), "unknown");
});

test("GET /conta recusado: o log diz qual campo, sem valores (antes a cópia velha da conta ficava em silêncio)", () => {
  const { motivoContaRecusada, parseContaInfo } = req("../../dist/main/conta/conta-core.js");
  const ok = { id: "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11", email: "a@exemplo.com", licenca: { plan: "pro", status: "active", produtos: ["meu-bot-diego", "meu-bot-finance", "meu-bot-video"], semPrazo: true }, admin: "super" };
  assert.equal(motivoContaRecusada(ok), null);
  assert.deepEqual(parseContaInfo(ok).licenca.produtos, ["meu-bot-diego", "meu-bot-finance", "meu-bot-video"], "o add-on novo do catálogo passa pelo parse");
  assert.equal(motivoContaRecusada(null), "o corpo não é um objeto");
  assert.equal(motivoContaRecusada({ ...ok, id: undefined }), "sem o campo id");
  assert.equal(motivoContaRecusada({ ...ok, id: "123" }), "id fora do formato uuid v4");
  assert.equal(motivoContaRecusada({ ...ok, email: "x" }), "email fora do formato");
  for (const r of [null, { ...ok, id: "123" }, { ...ok, email: "x" }]) assert.equal(parseContaInfo(r), null, "o motivo só existe quando o parse recusa");
});
