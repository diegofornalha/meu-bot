// Adicional CRM (meu-bot-crm-avulso): libera o CRM próprio como o Pro, nas camadas do app (renderer e main), na API da
// máquina (crmOk) e no job do WhatsApp (licenca-crm.mjs, que lê o espelho em vigor). Não é o meu-bot-crm de NAO_ADDON.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ADDON_CRM, ADDON_NAVEGADOR } from "../../dist/shared/sem-paginas.js";
import { crmAccess, crmProprioOk, navegadorAccess, browserAccess, proBlockText, CAMINHO_CRM } from "../../dist/renderer/lib/pro.js";

const req = createRequire(import.meta.url);
const be = req("../../backend-colima/licenca.js");
const fe = req("../../dist/main/licenca/licenca.js");
const { ADDONS, NAO_ADDON } = req("../../dist/main/app/variant-core.js");
const fonte = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
const h = "meu-box";
const t = Date.parse("2026-12-19T00:00:00Z");

test("adicional: um nome novo, o mesmo no app, no backend e no job; o meu-bot-crm segue fora (NAO_ADDON)", async () => {
  assert.equal(ADDON_CRM, "meu-bot-crm-avulso");
  assert.equal(be.ADDON_CRM, ADDON_CRM);
  const job = await import("../../backend-colima/crm/licenca-crm.mjs");
  assert.equal(job.ADDON_CRM, ADDON_CRM);
  assert.ok(ADDONS.some((a) => a.nome === ADDON_CRM && a.rotulo === "CRM" && a.modulos === false && a.semLicenca === false));
  assert.ok(be.ADDONS.includes(ADDON_CRM));
  assert.ok(NAO_ADDON.includes("meu-bot-crm") && be.NAO_ADDON.includes("meu-bot-crm"));
  assert.deepEqual(be.parseProdutos([ADDON_CRM, "meu-bot-crm"]), [ADDON_CRM], "a máquina guarda o novo e descarta o antigo");
});

test("crmAccess e crmProprioOk: o adicional libera como o Pro; sem ele, a regra do Pro de sempre", () => {
  assert.equal(crmAccess(lic({ produtos: [ADDON_CRM] }), h), "ok");
  assert.equal(crmAccess(lic({ produtos: [ADDON_CRM], status: "expired" }), h), "free");
  assert.equal(crmAccess(lic({ plan: "pro", status: "active" }), h), "ok", "quem paga o Pro não perde nada");
  assert.equal(crmAccess(lic({ produtos: ["meu-bot-crm"] }), h), "free", "o add-on antigo não libera");
  assert.equal(crmAccess(lic({ produtos: [ADDON_NAVEGADOR] }), h), "free");
  assert.equal(navegadorAccess(lic({ produtos: [ADDON_CRM] }), h), "free", "o CRM não traz o Navegador");
  assert.equal(browserAccess(lic({ produtos: [ADDON_CRM] }), h), "free");
  assert.equal(crmProprioOk(lic({ produtos: [ADDON_CRM] }), h), true);
  assert.equal(crmProprioOk(lic({ produtos: [ADDON_CRM] }), "local"), false, "Este Mac não tem CRM próprio");
  assert.equal(fe.crmProprioOk(lic({ produtos: [ADDON_CRM] }), h), true, "o main decide igual");
  assert.equal(fe.crmProprioOk(lic({ produtos: [ADDON_CRM], status: "expired" }), h), false);
});

test("máquina: crmOk e o job do WhatsApp aceitam o adicional; o add-on antigo, não", async () => {
  const job = await import("../../backend-colima/crm/licenca-crm.mjs");
  const casos = [{ plan: "free", status: "free", produtos: [ADDON_CRM] }, { plan: "free", status: "expired", produtos: [ADDON_CRM] }, { plan: "free", status: "free", produtos: [ADDON_CRM], expiresAt: "2020-01-01T00:00:00.000Z" }, { plan: "free", status: "free", produtos: ["meu-bot-crm"] }, { plan: "pro", status: "active" }, { plan: "free", status: "free" }];
  const esperado = [true, false, false, false, true, false];
  casos.forEach((c, i) => { assert.equal(be.crmOk(c, t), esperado[i], JSON.stringify(c)); assert.equal(job.crmProprio(c, t), esperado[i], `job: ${JSON.stringify(c)}`); });
  assert.equal(job.motorCrm({ plan: "free", status: "free", produtos: [ADDON_CRM] }, {}, t), "proprio", "sem chave do Streak, o adicional usa o CRM próprio");
});

test("espelho em vigor: com só os add-ons da conta (sem o Pro dela), `exp` vai junto e o server.js o grava", () => {
  const server = fonte("backend-colima/server.js");
  assert.match(server, /if \(r\.exp === null\) \{ if \(vigorGravado !== ''\) \{ fs\.rmSync\(LICENSE_VIGOR_FILE/);
  assert.match(fonte("backend-colima/licenca.js"), /origem: 'admin', exp: v\.payload\.exp \};/);
  assert.match(fonte("src/main/conta/licenca-assinada-core.ts"), /origem: "admin", exp: v\.payload\.exp \};/);
});

test("as travas do app: os canais crm:* e a configuração passam por assertCrm; o guia e o cartão, por crmAccess", () => {
  assert.match(fonte("src/main/licenca/acesso.ts"), /acessoModulos\(await lerLicenca\(host\), host, ADDON_CRM\) === "ok"\) return;/);
  assert.match(fonte("src/main/crm/crm.ts"), /const requirePro = \(host: string\): Promise<void> => assertCrm\(host\);/);
  const client = fonte("src/main/ipc/client.ts");
  for (const canal of ["crm:pipeline-criar", "crm:pipeline-padrao", "crm:install"]) {
    const i = client.indexOf(`handleClient("${canal}"`);
    assert.match(client.slice(i, i + 200), /await assertCrm\(h\.host\);/, canal);
  }
  const guia = fonte("src/renderer/crm/crm-guia.ts");
  assert.doesNotMatch(guia, /browserAccess\(/);
  assert.match(guia, /blocoPagamento\(pg, ctx\.caps\.planoExigido === "free" \? CAMINHO_CRM : undefined\)/);
  assert.match(fonte("src/renderer/renderer.ts"), /acesso: navLicenseAsked \? crmAccess\(license, windowHost, caps\.planoExigido, caps\.produto\) : null/);
});

test("oferta do bloqueio: vende o CRM e leva à página dele no Marketplace", () => {
  const o = proBlockText("free", lic({}), "crm");
  assert.equal(o.title, "CRM");
  assert.match(o.text, /Assine o CRM no Marketplace \(ou o plano Pro\)/);
  assert.equal(o.askAdmin, false);
  assert.equal(proBlockText("unknown", null, "crm").title, "CRM");
  assert.equal(CAMINHO_CRM, "/account/marketplace/crm");
});
