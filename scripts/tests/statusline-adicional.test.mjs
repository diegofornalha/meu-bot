// Status line como adicional pago (add-on meu-bot-statusline): Pro OU o adicional, e o super admin tem tudo. Vendidos:
// a linha de uso embaixo da conversa e o tutorial Status line. A coleta na máquina continua de todos.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const core = require("../../dist/main/agente/statusline-adicional-core.js");
const { acessoAddonNaLicenca } = require("../../dist/main/licenca/licenca.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const be = require("../../backend-colima/licenca.js");
const janela = await import("../../dist/renderer/lib/statusline-adicional-core.js");
const { statuslineAccess, crmAccess } = await import("../../dist/renderer/lib/pro.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const HOJE = Date.parse("2026-12-19T12:00:00Z");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
const h = "meu-box";

test("o add-on existe no app e na cópia do backend, sem módulos e com licença", () => {
  assert.equal(core.ADDON_STATUSLINE, "meu-bot-statusline");
  assert.equal(core.SLUG_STATUSLINE, "statusline");
  assert.ok(ADDONS.some((a) => a.nome === "meu-bot-statusline" && a.rotulo === "Status line" && a.modulos === false && a.semLicenca === false));
  assert.ok(be.ADDONS.includes("meu-bot-statusline"));
  assert.deepEqual(be.parseProdutos(["meu-bot-statusline"]), ["meu-bot-statusline"]);
});

test("pela conta: super admin, Pro ou o adicional em dia; sem nada, nada", () => {
  const addon = (view) => acessoAddonNaLicenca(view, core.ADDON_STATUSLINE, HOJE);
  assert.equal(core.origemDaStatusline(addon(lic({ produtos: ["meu-bot-statusline"], status: "active", expiresAt: "2027-01-19T00:00:00Z" })), false, false), "adicional");
  assert.equal(core.origemDaStatusline(addon(lic({ produtos: ["meu-bot-statusline"], status: "expired" })), false, false), null, "vencido não libera");
  assert.equal(core.origemDaStatusline(addon(lic({ produtos: ["meu-bot-fila"] })), false, false), null, "outro adicional não libera");
  assert.equal(core.origemDaStatusline(addon(null), false, false), null, "sem licença lida também não");
  assert.equal(core.origemDaStatusline("ausente", true, false), "pro");
  assert.equal(core.origemDaStatusline("unknown", false, true), "super", "o super admin tem, mesmo sem o produto no catálogo");
  assert.equal(core.origemDaStatusline("ok", true, true), "super");
});

test("pela máquina da janela: o adicional libera como o Pro; um não abre o outro", () => {
  assert.equal(statuslineAccess(lic({ produtos: ["meu-bot-statusline"] }), h), "ok");
  assert.equal(statuslineAccess(lic({ plan: "pro", status: "active" }), h), "ok", "quem paga o Pro não perde nada");
  assert.equal(statuslineAccess(lic({}), h), "free");
  assert.equal(statuslineAccess(null, h), "unknown");
  assert.equal(statuslineAccess(lic({ produtos: ["meu-bot-crm-avulso"] }), h), "free");
  assert.equal(crmAccess(lic({ produtos: ["meu-bot-statusline"] }), h), "free", "a Status line não abre os módulos Pro");
});

const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, peloPro: false, logado: true, aVenda: { rotulo: "Status line", centavos: 9700, slug: "statusline" }, ...o });

test("a linha de uso: pela conta ou pela máquina; sem estado nem acesso, escondida", () => {
  assert.equal(janela.statuslineAtiva(null, "free"), false);
  assert.equal(janela.statuslineAtiva(null, "unknown"), false);
  assert.equal(janela.statuslineAtiva(estado(), "free"), false);
  assert.equal(janela.statuslineAtiva(estado({ liberado: true }), "free"), true);
  assert.equal(janela.statuslineAtiva(null, "ok"), true, "Pro aplicado na máquina vale antes do estado da conta chegar");
});

test("o cartão da página Módulos: oferta com preço e Assinar, e liberada sem ligar e desligar", () => {
  const oferta = janela.cartaoStatusline(estado());
  assert.equal(oferta.selo.texto, "R$ 97/mês");
  assert.deepEqual(oferta.acoes.map((a) => a.acao), ["assinar", "conferir"]);
  assert.match(oferta.linha, /o Pro também a libera/);
  assert.match(oferta.caminho, /statusline/);
  assert.deepEqual(janela.cartaoStatusline(estado({ logado: false })).acoes.map((a) => a.acao), ["marketplace"]);
  assert.deepEqual(janela.cartaoStatusline(estado({ aVenda: null })).acoes.map((a) => a.acao), ["marketplace", "conferir"]);
  for (const [o, texto] of [[{ incluido: true }, /super admin/], [{ peloPro: true }, /plano Pro/], [{}, /Assinada/]]) {
    const v = janela.cartaoStatusline(estado({ liberado: true, ligado: true, aVenda: null, ...o }));
    assert.equal(v.selo.texto, "Ligado"); assert.deepEqual(v.acoes, []); assert.match(v.linha, texto);
  }
});

test("o cartão leva quem tem até \"Escolher o que aparece\" (o guia está fora da lista); sem a Status line, só a oferta", () => {
  const liberada = janela.cartaoStatusline(estado({ liberado: true, ligado: true, aVenda: null }), true);
  assert.deepEqual(liberada.acoes, [{ acao: "configurar", rotulo: "Escolher o que aparece", principal: false }]);
  assert.deepEqual(janela.cartaoStatusline(estado({ liberado: true, ligado: true, aVenda: null }), false).acoes, [], "app sem caps.install: o guia não instala, sem a ação");
  for (const o of [{}, { logado: false }, { aVenda: null }]) assert.ok(!janela.cartaoStatusline(estado(o), true).acoes.some((a) => a.acao === "configurar"), "sem a Status line não há o que escolher");
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /configurar: !caps\.install \? null : \(\) => \{ const t = TUTORIAIS\.find\(\(x\) => x\.id === "statusline"\); if \(t !== undefined\) openGuide\(t\); \}/);
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /if \(acao === "configurar"\) \{ ad\.configurar\?\.\(\); return; \}/);
  assert.match(ler("src/renderer/lib/tutoriais.ts"), /id: "statusline",[^}]*?oculto: true/, "o guia continua fora da lista");
});

test("a janela: a linha só com o adicional; os avisos de limite e de espaço não passam por ela", () => {
  const r = ler("src/renderer/renderer.ts");
  const pinta = r.slice(r.indexOf("function paintContext("), r.indexOf("function checkSessionThreshold("));
  assert.match(pinta, /if \(!comStatusline\(\)\) tab = null;/);
  assert.doesNotMatch(pinta, /checkSessionThreshold\(\)|checkEspacoThreshold\(\)/, "os avisos são chamados fora da linha");
  assert.match(r, /paintContext\(active\(\)\); checkSessionThreshold\(\); checkEspacoThreshold\(\);/);
  assert.match(r, /statusline: !caps\.chat \? null : \{\s*estado: estadoDaStatusline/);
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /deps\.statusline === null \? null : novoAdicional\("Status line"/);
});

test("o main: o tutorial instala e grava a escolha só com o adicional; a coleta de todos não muda", () => {
  const c = ler("src/main/ipc/client.ts");
  for (const canal of ["statusline:install", "statusline:set-segments"]) {
    const i = c.indexOf(`handleClient("${canal}"`);
    assert.match(c.slice(i, c.indexOf("});", i)), /await assertStatusline\(h\.host\);/, canal);
  }
  assert.match(c, /handleClient\("statusline:estado"/);
  assert.match(ler("src/main/ipc/ipc-policy.ts"), /"statusline:estado", "statusline:conferir", "statusline:assinar"/);
  // O seletor e o admin instalam pelo hostProbe direto, sem a trava do adicional.
  assert.doesNotMatch(ler("src/main/maquina/hostProbe.ts"), /assertStatusline/);
  assert.doesNotMatch(ler("backend-colima/statusline.sh"), /meu-bot-statusline/);
});
