// Adicional Google e E-mail (meu-bot-google): libera, como o Pro, as páginas Conta Google e E-mail e o Gmail do agente,
// nas três camadas (renderer, main e backend).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ADDON_GOOGLE, ADDON_NAVEGADOR, PAGINAS_DO_ADDON } from "../../dist/shared/sem-paginas.js";
import { googleAccess, navegadorAccess, browserAccess, proBlockText, CAMINHO_GOOGLE } from "../../dist/renderer/lib/pro.js";

const req = createRequire(import.meta.url);
const be = req("../../backend-colima/licenca.js");
const fe = req("../../dist/main/licenca/licenca.js");
const { ADDONS } = req("../../dist/main/app/variant-core.js");
const fonte = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
const h = "meu-box";
const t = Date.parse("2026-12-19T00:00:00Z");

test("adicional: o mesmo nome no app e no backend, sem módulos e com licença", () => {
  assert.equal(ADDON_GOOGLE, "meu-bot-google");
  assert.equal(be.ADDON_GOOGLE, ADDON_GOOGLE);
  assert.ok(ADDONS.some((a) => a.nome === ADDON_GOOGLE && a.rotulo === "Google e E-mail" && a.modulos === false && a.semLicenca === false));
  assert.ok(be.ADDONS.includes(ADDON_GOOGLE));
});

test("googleAccess: o adicional libera como o Pro; sem ele, a regra do Pro de sempre", () => {
  assert.equal(googleAccess(lic({ produtos: [ADDON_GOOGLE] }), h), "ok");
  assert.equal(googleAccess(lic({ produtos: [ADDON_GOOGLE], status: "expired" }), h), "free", "adicional vencido não libera: volta a oferta");
  assert.equal(googleAccess(lic({ plan: "pro", status: "active" }), h), "ok", "quem paga o Pro não perde nada");
  assert.equal(googleAccess(lic({}), h), "free");
  assert.equal(googleAccess(null, h), "unknown");
  assert.equal(googleAccess(lic({ produtos: [ADDON_NAVEGADOR] }), h), "free", "um adicional não abre o outro");
  assert.equal(navegadorAccess(lic({ produtos: [ADDON_GOOGLE] }), h), "free");
  assert.equal(browserAccess(lic({ produtos: [ADDON_GOOGLE] }), h), "free");
  assert.equal(fe.acessoModulos(lic({ produtos: [ADDON_GOOGLE] }), "local", ADDON_GOOGLE), "ok", "Este Mac: a licença da conta");
});

test("backend googleOk: Pro em vigor ou o adicional; o CRM e as Ferramentas seguem só com o Pro", () => {
  assert.equal(be.googleOk({ plan: "pro", status: "active" }, t), true);
  assert.equal(be.googleOk({ plan: "free", status: "free", produtos: [ADDON_GOOGLE] }, t), true);
  assert.equal(be.googleOk({ plan: "free", status: "expired", produtos: [ADDON_GOOGLE] }, t), false);
  assert.equal(be.googleOk({ plan: "free", status: "free", produtos: [ADDON_NAVEGADOR] }, t), false);
  assert.equal(be.crmOk({ plan: "free", status: "free", produtos: [ADDON_GOOGLE] }, t), false);
  const server = fonte("backend-colima/server.js");
  assert.match(server, /if \(!licenca\.googleOk\(lic\)\) log\(`gmail pedido sem Pro nem o adicional/);
  assert.match(server, /if \(!licenca\.proOk\(lic\)\) log\(`ferramentas pedidas sem Pro/);
});

test("as travas do main: a Conta Google, o E-mail e o Gmail do agente passam por assertGoogle", () => {
  assert.match(fonte("src/main/licenca/acesso.ts"), /acessoModulos\(await lerLicenca\(host\), host, ADDON_GOOGLE\) === "ok"\) return;/);
  const shared = fonte("src/main/ipc/shared.ts");
  for (const canal of ["google-conta:adotar-do-mac", "google-conta:conectar", "gmail:listar", "gmail:ler", "gmail:apagar", "gmail:restaurar"]) {
    const i = shared.indexOf(`handleShared("${canal}"`);
    assert.ok(i >= 0, canal);
    assert.match(shared.slice(i, i + 220), /await assertGoogle\(host\);/, canal);
  }
  assert.doesNotMatch(shared, /assertAcesso/);
  const api = fonte("src/main/google/gmail-api.ts");
  assert.equal(api.split("assertGoogle(host)").length - 1, 2, "a ponte do agente e o religar sozinho");
  assert.doesNotMatch(api, /assertAcesso/);
  const client = fonte("src/main/ipc/client.ts");
  const gm = client.slice(client.indexOf('handleClient("gmail:agent"'), client.indexOf("return gmailAgente(h.host, on);"));
  assert.match(gm, /if \(on\) await assertGoogle\(h\.host\);/);
});

test("lateral e oferta: as linhas somem sem acesso, e o bloqueio vende o Google e E-mail", () => {
  const licenca = fonte("src/renderer/licenca/licenca.ts");
  assert.match(licenca, /const googleLines = \[\$<HTMLElement>\("conta-google-line"\), \$<HTMLElement>\("gmail-line"\)\];/);
  assert.match(licenca, /googleAccess\(license, ctx\.windowHost, ctx\.caps\.planoExigido, ctx\.caps\.produto\) !== "ok"; for \(const l of googleLines\) l\.hidden = sem;/);
  assert.match(licenca, /paintComputadorLine\(\);\n  paintGoogleLines\(\);/);
  // App sem conversa (o admin-mac) não lê licença: as linhas ficam à vista, como eram; no admin, o admin.css as esconde.
  assert.match(licenca, /const sem = ctx\.caps\.chat && !soComAdicional\(ctx\.caps\) && googleAccess\(/);
  assert.match(licenca, /if \(!ctx\.caps\.chat\) \{ license = null; navLicenseAsked = true; setPlanBadge\(false\); paintGoogleLines\(\);/);
  const html = fonte("src/renderer/index.html");
  assert.match(html, /id="conta-google-line" class="wa-line acervo-line" hidden /, "escondida até a licença chegar");
  assert.match(html, /id="gmail-line" class="wa-line acervo-line" hidden /);
  for (const f of ["src/renderer/conta-google/conta-google-page.ts", "src/renderer/gmail/gmail-page.ts", "src/renderer/gmail/gmail-guia.ts"]) {
    const s = fonte(f);
    assert.doesNotMatch(s, /browserAccess\(/, f);
    assert.match(s, /\? CAMINHO_GOOGLE : undefined\)\);/, f);
  }
  const o = proBlockText("free", lic({}), "google");
  assert.equal(o.title, "Google e E-mail");
  assert.match(o.text, /Assine o Google e E-mail no Marketplace \(ou o plano Pro\)/);
  assert.equal(o.askAdmin, false);
  assert.equal(proBlockText("unknown", null, "google").title, "Conta Google");
  assert.equal(CAMINHO_GOOGLE, "/account/marketplace/google-e-email");
  assert.equal(PAGINAS_DO_ADDON["conta-google"], undefined, "o Compartilhado continua sem a Conta Google");
  assert.equal(PAGINAS_DO_ADDON.gmail, undefined);
});
