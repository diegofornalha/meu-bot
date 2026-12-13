import assert from "node:assert/strict";
import { test } from "node:test";
import { uazapiEstadoTexto, uazapiInstanciaOk, uazapiNumeroOk, uazapiPodeSalvar, uazapiServidor, uazapiWebhookBom, uazapiWebhookDetalhe, uazapiWebhookOk, uazapiWebhookTexto } from "../../dist/renderer/lib/uazapi.js";

// Tutorial 21: as regras puras do que conta como feito em cada passo e do texto de cada estado.
const webhook = (x = {}) => ({ ativo: true, endereco: "https://tunel.exemplo.com", eventos: ["messages"], saude: "ok", ultimoErro: null, falhas: 0, ultimaEntrega: null, ...x });
const info = (x = {}) => ({ url: "https://empresa.uazapi.com", temToken: true, tokenFim: "abcd", erro: null, temSegredo: true,
  instancia: { estado: "connected", nome: null, perfil: null, numero: "5516999990000", qr: null, codigo: null, ultimaQueda: null, motivoDaQueda: null }, webhooks: [webhook()], ...x });

test("passos: instância reconhecida, número conectado e um webhook que entrega", () => {
  assert.deepEqual([uazapiInstanciaOk(null), uazapiNumeroOk(null), uazapiWebhookOk(null)], [false, false, false]);
  assert.deepEqual([uazapiInstanciaOk(info()), uazapiNumeroOk(info()), uazapiWebhookOk(info())], [true, true, true]);
  assert.equal(uazapiInstanciaOk(info({ url: "" })), false);
  assert.equal(uazapiInstanciaOk(info({ temToken: false })), false);
  assert.equal(uazapiInstanciaOk(info({ instancia: null })), false);
  assert.equal(uazapiNumeroOk(info({ instancia: null })), false);
  for (const estado of ["disconnected", "connecting", "hibernated"]) assert.equal(uazapiNumeroOk(info({ instancia: { ...info().instancia, estado } })), false, estado);
  assert.equal(uazapiWebhookOk(info({ webhooks: [webhook({ ativo: false }), webhook({ saude: "failing" }), webhook({ endereco: "" })] })), false);
  assert.equal(uazapiWebhookOk(info({ webhooks: [webhook({ saude: "disabled" }), webhook({ saude: null })] })), true, "basta um que entregue");
  assert.equal(uazapiWebhookBom(webhook({ saude: "unknown" })), true);
});

test("textos: o estado da instância e a linha de cada webhook", () => {
  assert.deepEqual(["connected", "connecting", "hibernated", "disconnected"].map(uazapiEstadoTexto), ["conectado", "esperando a leitura do QR ou do código", "com a sessão pausada na UAZAPI", "desconectado"]);
  assert.deepEqual(uazapiWebhookTexto(webhook()), { text: "✓ entregando em https://tunel.exemplo.com", ok: true });
  assert.deepEqual(uazapiWebhookTexto(webhook({ saude: "failing", falhas: 14 })), { text: "✗ falhando em https://tunel.exemplo.com · 14 falhas seguidas", ok: false });
  assert.deepEqual(uazapiWebhookTexto(webhook({ saude: "failing", falhas: 1 })), { text: "✗ falhando em https://tunel.exemplo.com · 1 falha seguida", ok: false });
  assert.equal(uazapiWebhookTexto(webhook({ ativo: false })).text, "✗ desligado na UAZAPI (https://tunel.exemplo.com): as mensagens não chegam ao agente");
  assert.equal(uazapiWebhookTexto(webhook({ saude: "disabled" })).ok, false);
  assert.deepEqual(uazapiWebhookTexto(webhook({ endereco: "" })), { text: "✗ um endereço que o app não reconhece", ok: false });
  assert.equal(uazapiWebhookTexto(webhook({ saude: null })).text, "✓ ligado em https://tunel.exemplo.com");
  assert.deepEqual(uazapiWebhookTexto(webhook({ saude: "unknown" })), { text: "✓ ligado em https://tunel.exemplo.com · sem entrega tentada desde o último reinício da UAZAPI", ok: true });
  // A UAZAPI guarda o último erro para sempre: com zero falhas seguidas ele é antigo, e a linha diz isso.
  assert.equal(uazapiWebhookDetalhe(webhook({ eventos: [] })), "");
  assert.equal(uazapiWebhookDetalhe(webhook({ ultimaEntrega: "2026-12-12T10:00:00Z" })), "eventos: messages · última entrega: 2026-12-12T10:00:00Z");
  assert.equal(uazapiWebhookDetalhe(webhook({ ultimoErro: "502 Bad Gateway" })), "eventos: messages · erro antigo, já sem falhas seguidas: 502 Bad Gateway");
  assert.equal(uazapiWebhookDetalhe(webhook({ saude: "failing", falhas: 3, ultimoErro: "502 Bad Gateway" })), "eventos: messages · último erro: 502 Bad Gateway");
  assert.equal(uazapiServidor("https://empresa.uazapi.com/"), "empresa.uazapi.com");
  assert.equal(uazapiServidor("http://127.0.0.1:8080/x"), "127.0.0.1:8080");
});

test("salvar: só com endereço e com token (novo ou já guardado), e só quando há o que gravar ou conferir", () => {
  assert.equal(uazapiPodeSalvar(null, "https://empresa.uazapi.com", ""), false, "sem token guardado, o token é obrigatório");
  assert.equal(uazapiPodeSalvar(null, "https://empresa.uazapi.com", "tok"), true);
  assert.equal(uazapiPodeSalvar(info(), "", "tok"), false);
  assert.equal(uazapiPodeSalvar(info(), "https://empresa.uazapi.com/", "  "), false, "nada mudou e a instância responde");
  assert.equal(uazapiPodeSalvar(info(), "https://outra.uazapi.com", ""), true, "endereço novo, token guardado");
  assert.equal(uazapiPodeSalvar(info(), "https://empresa.uazapi.com", "novo"), true);
  assert.equal(uazapiPodeSalvar(info({ instancia: null, erro: "fora do ar" }), "https://empresa.uazapi.com", ""), true, "com erro na leitura, dá para conferir de novo");
});
