// Recados do meu-bot, parte pura (src/recados-core.ts): o pedido do admin, quem entra em cada segmento e a trava.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compararVersao, contasDoSegmento, estaNoSegmento, recadoApi, urlDoBotaoValida, validaPedidoRecado, versaoMaisNova } from "../dist/recados-core.js";

const CONTA = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11";
const DIA = 86400000;
const agora = Date.parse("2026-12-20T12:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();

test("pedido do admin: texto, botão só https e alvo", () => {
  const ok = validaPedidoRecado({ texto: "  Oi!\r\nTudo bem?  ", botao: { rotulo: "Falar no WhatsApp", url: "https://wa.me/5521923670743?text=Ol%C3%A1" }, alvo: { tipo: "conta", conta: CONTA } });
  assert.deepEqual(ok, { texto: "Oi!\nTudo bem?", botao: { rotulo: "Falar no WhatsApp", url: "https://wa.me/5521923670743?text=Ol%C3%A1" }, alvo: { tipo: "conta", conta: CONTA }, dias: 14 });
  assert.deepEqual(validaPedidoRecado({ texto: "x", alvo: { tipo: "segmento", segmento: "free" }, dias: 3 }), { texto: "x", botao: null, alvo: { tipo: "segmento", segmento: "free", versao: null }, dias: 3 });
  assert.equal(validaPedidoRecado({ texto: "x", alvo: { tipo: "segmento", segmento: "app-antigo", versao: "1.15.0" } }).alvo.versao, "1.15.0");
  for (const [corpo, erro] of [
    [{ texto: "", alvo: { tipo: "conta", conta: CONTA } }, /texto vazio/],
    [{ texto: "x".repeat(601), alvo: { tipo: "conta", conta: CONTA } }, /600/],
    [{ texto: "x", botao: { rotulo: "ir", url: "http://exemplo.com" }, alvo: { tipo: "conta", conta: CONTA } }, /https/],
    [{ texto: "x", botao: { rotulo: "ir", url: "javascript:alert(1)" }, alvo: { tipo: "conta", conta: CONTA } }, /https/],
    [{ texto: "x", botao: { rotulo: "", url: "https://exemplo.com" }, alvo: { tipo: "conta", conta: CONTA } }, /rotulo/],
    [{ texto: "x", alvo: { tipo: "conta", conta: "abc" } }, /alvo.conta/],
    [{ texto: "x", alvo: { tipo: "segmento", segmento: "todos" } }, /segmento/],
    [{ texto: "x", alvo: { tipo: "segmento", segmento: "app-antigo" } }, /versao/],
    [{ texto: "x", alvo: { tipo: "conta", conta: CONTA }, dias: 31 }, /dias/],
  ]) assert.match(validaPedidoRecado(corpo).erro ?? "", erro);
  assert.equal(urlDoBotaoValida("https://user:senha@exemplo.com"), false);
});

const base = { id: "a", plan: "free", status: "free", trialEnd: null, expiresAt: null, recadosOfertas: 1, ultimoSegmento: null, semBackendEm: null, apps: [] };
const seg = (segmento, versao = null) => ({ tipo: "segmento", segmento, versao });

test("segmentos: teste, teste vencido sem Pro, free, sem backend e app antigo", () => {
  const emTeste = { ...base, plan: "pro", status: "trialing", trialEnd: iso(agora + DIA) };
  const vencido = { ...base, plan: "pro", status: "trialing", trialEnd: iso(agora - DIA) };
  const assinou = { ...base, plan: "pro", status: "active", trialEnd: iso(agora - 5 * DIA), expiresAt: iso(agora + 20 * DIA) };
  assert.equal(estaNoSegmento(emTeste, seg("em-teste"), agora), true);
  assert.equal(estaNoSegmento(vencido, seg("em-teste"), agora), false);
  assert.equal(estaNoSegmento(vencido, seg("teste-vencido-sem-pro"), agora), true);
  assert.equal(estaNoSegmento(assinou, seg("teste-vencido-sem-pro"), agora), false, "quem assinou depois do teste fica fora");
  assert.equal(estaNoSegmento({ ...assinou, expiresAt: iso(agora - DIA) }, seg("teste-vencido-sem-pro"), agora), true, "o Pro venceu");
  assert.equal(estaNoSegmento(base, seg("free"), agora), true);
  assert.equal(estaNoSegmento({ ...base, plan: null, status: null }, seg("free"), agora), true, "conta sem licença gravada é free");
  assert.equal(estaNoSegmento(vencido, seg("free"), agora), false, "quem testou não é free");
  assert.equal(estaNoSegmento({ ...base, semBackendEm: iso(agora - 2 * DIA) }, seg("sem-backend"), agora), true);
  assert.equal(estaNoSegmento({ ...base, semBackendEm: iso(agora - 20 * DIA) }, seg("sem-backend"), agora), false, "diagnóstico velho não conta");
  const apps = [JSON.stringify({ "meu-bot": { version: "1.14.0", lastSeen: "x" } }), JSON.stringify({ "meu-bot-staging": { version: "1.15.0-staging.3", lastSeen: "x" } })];
  assert.equal(versaoMaisNova(apps), "1.15.0-staging.3");
  assert.equal(estaNoSegmento({ ...base, apps: [apps[0]] }, seg("app-antigo", "1.15.0"), agora), true);
  assert.equal(estaNoSegmento({ ...base, apps }, seg("app-antigo", "1.15.0"), agora), false, "vale a versão mais nova da conta");
  assert.equal(estaNoSegmento({ ...base, apps: ["lixo"] }, seg("app-antigo", "1.15.0"), agora), false, "sem versão conhecida fica fora");
  assert.equal(compararVersao("1.9.0", "1.10.0") < 0, true);
});

test("segmento: quem recusou ofertas e quem recebeu há menos de 7 dias ficam fora", () => {
  const contas = [
    { ...base, id: "a" },
    { ...base, id: "b", recadosOfertas: 0 },
    { ...base, id: "c", ultimoSegmento: iso(agora - 3 * DIA) },
    { ...base, id: "d", ultimoSegmento: iso(agora - 8 * DIA) },
    { ...base, id: "e", plan: "pro", status: "active" , trialEnd: iso(agora - DIA) },
  ];
  assert.deepEqual(contasDoSegmento(contas, seg("free"), agora), { ids: ["a", "d"], noSegmento: 4, recusaram: 1, travadas: 1 });
});

test("o app recebe o botão só se o link é https", () => {
  const linha = { id: CONTA, texto: "oi", botao_rotulo: "Ir", botao_url: "https://exemplo.com", criado_em: "c", expira_em: "e" };
  assert.deepEqual(recadoApi(linha), { id: CONTA, texto: "oi", botao: { rotulo: "Ir", url: "https://exemplo.com" }, criadoEm: "c", expiraEm: "e" });
  assert.equal(recadoApi({ ...linha, botao_url: "file:///etc/passwd" }).botao, null);
});
