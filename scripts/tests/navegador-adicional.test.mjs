// Adicional Navegador do agente (meu-bot-navegador): libera o Navegador como o Pro, nas três camadas (renderer, main e
// backend), e devolve a página ao app cuja ficha a tirou (o Claude Code Compartilhado).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ADDON_ACERVO, ADDON_NAVEGADOR, PAGINAS_DO_ADDON, semPaginasComAddons, paginaDoApp } from "../../dist/shared/sem-paginas.js";
import { navegadorAccess, browserAccess, acessoModulos, proBlockText, CAMINHO_NAVEGADOR_DO_AGENTE } from "../../dist/renderer/lib/pro.js";
const fe = createRequire(import.meta.url)("../../dist/main/licenca/licenca.js");

const req = createRequire(import.meta.url);
const be = req("../../backend-colima/licenca.js");
const { ADDONS } = req("../../dist/main/app/variant-core.js");
const fonte = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });

test("adicional: o mesmo nome no app, no backend e na página que ele devolve", () => {
  assert.equal(ADDON_NAVEGADOR, "meu-bot-navegador");
  assert.equal(be.ADDON_NAVEGADOR, ADDON_NAVEGADOR);
  assert.ok(ADDONS.some((a) => a.nome === ADDON_NAVEGADOR && a.modulos === false && a.semLicenca === false));
  assert.ok(be.ADDONS.includes(ADDON_NAVEGADOR));
  assert.deepEqual(PAGINAS_DO_ADDON, { navegador: ADDON_NAVEGADOR, acervo: ADDON_ACERVO });
});

test("semPaginasComAddons: o Navegador e o Acervo voltam, cada um só com o acesso dele", () => {
  const ficha = ["computador", "gmail", "conta-google", "acervo", "whatsapp", "navegador", "modo-gratis"];
  assert.deepEqual(semPaginasComAddons(ficha, () => false), ficha);
  const com = semPaginasComAddons(ficha, (n) => n === ADDON_NAVEGADOR);
  assert.deepEqual(com, ficha.filter((p) => p !== "navegador"));
  assert.deepEqual(semPaginasComAddons(ficha, () => true), ["computador", "gmail", "conta-google", "whatsapp", "modo-gratis"], "o resto da ficha não volta");
  assert.equal(paginaDoApp(com, "navegador"), true);
  assert.equal(paginaDoApp(com, "whatsapp"), false);
  assert.deepEqual(semPaginasComAddons([], () => true), []);
});

test("navegadorAccess: o adicional libera como o Pro; sem ele, a regra do Pro de sempre", () => {
  const h = "meu-box-compartilhado";
  assert.equal(navegadorAccess(lic({ produtos: [ADDON_NAVEGADOR] }), h), "ok");
  assert.equal(navegadorAccess(lic({ produtos: [ADDON_NAVEGADOR], status: "expired" }), h), "free", "adicional vencido não libera: volta a oferta");
  assert.equal(navegadorAccess(lic({ plan: "pro", status: "active" }), h), "ok");
  assert.equal(navegadorAccess(lic({}), h), "free");
  assert.equal(navegadorAccess(null, h), "unknown");
  // O resto do que é do Pro (Computador, Conta Google, CRM) não abre pelo adicional.
  assert.equal(browserAccess(lic({ produtos: [ADDON_NAVEGADOR] }), h), "free");
});

test("backend navegadorOk: Pro em vigor ou o adicional; nada mais", () => {
  const t = Date.parse("2026-12-19T00:00:00Z");
  assert.equal(be.navegadorOk({ plan: "pro", status: "active" }, t), true);
  assert.equal(be.navegadorOk({ plan: "free", status: "free", produtos: [ADDON_NAVEGADOR] }, t), true);
  assert.equal(be.navegadorOk({ plan: "free", status: "expired", produtos: [ADDON_NAVEGADOR] }, t), false);
  assert.equal(be.navegadorOk({ plan: "free", status: "free", produtos: ["meu-bot-compartilhado"] }, t), false);
  assert.equal(be.crmOk({ plan: "free", status: "free", produtos: [ADDON_NAVEGADOR] }, t), false, "o adicional não traz o CRM");
});

test("as travas do Navegador usam a regra do adicional; as do resto do que é do Pro, não", () => {
  const server = fonte("backend-colima/server.js");
  assert.equal(server.split("licenca.navegadorOk(lic)").length - 1, 2, "chat e WhatsApp");
  // O Gmail tem o adicional dele (googleOk, google-adicional.test.mjs); as Ferramentas seguem só com o Pro.
  assert.match(server, /if \(!licenca\.proOk\(lic\)\) log\(`ferramentas pedidas sem Pro/);
  const client = fonte("src/main/ipc/client.ts");
  const abrir = client.slice(client.indexOf('handleClient("browser:open"'), client.indexOf('handleClient("browser:extensions"'));
  assert.match(abrir, /await assertNavegador\(h\.host\);/);
  const wa = client.slice(client.indexOf('handleClient("browser:agent-whatsapp"'), client.indexOf('handleClient("browser:agent",'));
  assert.match(wa, /await assertNavegador\(h\.host\);/);
  assert.match(client, /if \(on\) void navegadorInstalled\(h\.host\)\.then\(\(pronto\) => \(pronto === false \? installNavegador\(h\.host\) : undefined\)\)/);
  // A janela devolve a página a cada licença lida.
  assert.match(fonte("src/renderer/licenca/licenca.ts"), /ctx\.paginasDaLicenca\(\);\n  ctx\.paintModulosLine\(\);/);
  for (const f of ["src/renderer/navegador/navegador.ts", "src/renderer/app/paginas.ts", "src/renderer/navegador/navegador-guia.ts"]) assert.doesNotMatch(fonte(f), /browserAccess\(/, `${f}: o Navegador segue navegadorAccess`);
});

test("Este Mac: a licença é a da conta, e o adicional vale lá como numa máquina", () => {
  const so = lic({ produtos: [ADDON_NAVEGADOR] });
  assert.equal(navegadorAccess(so, "local"), "ok");
  assert.equal(acessoModulos(so, "local", ADDON_NAVEGADOR), "ok");
  assert.equal(acessoModulos(lic({ produtos: [ADDON_NAVEGADOR], status: "expired" }), "local", ADDON_NAVEGADOR), "expirada");
  assert.equal(acessoModulos(null, "local", ADDON_NAVEGADOR), "unknown");
  // O main decide igual (acesso.ts › assertNavegador usa acessoModulos).
  assert.equal(fe.acessoModulos(so, "local", ADDON_NAVEGADOR), "ok");
  assert.match(fonte("src/main/licenca/acesso.ts"), /acessoModulos\(await lerLicenca\(host\), host, ADDON_NAVEGADOR\) === "ok"\) return;/);
});

test("oferta do bloqueio: vende o Navegador do agente e leva à página dele no Marketplace", () => {
  const t = proBlockText("free", lic({}), "navegador");
  assert.equal(t.title, "Navegador do agente");
  assert.match(t.text, /Assine o Navegador do agente no Marketplace \(ou o plano Pro\)/);
  assert.equal(proBlockText("unknown", null, "navegador").title, "Navegador");
  assert.equal(proBlockText("free", lic({}), "crm").title, "CRM", "cada módulo vende o próprio adicional (os quatro do Pro são vendidos avulsos)");
  assert.equal(CAMINHO_NAVEGADOR_DO_AGENTE, "/account/marketplace/navegador-do-agente");
  for (const f of ["src/renderer/navegador/navegador.ts", "src/renderer/navegador/navegador-guia.ts"]) assert.match(fonte(f), /blocoPagamento\(pg, ctx\.caps\.planoExigido === "free" \? CAMINHO_NAVEGADOR_DO_AGENTE : undefined\)/, f);
  assert.match(fonte("src/renderer/lib/aviso-pagamento.ts"), /botao\("Assinar pelo site", "btn-primary", \(\) => abrirConsole\(rota\)\);/);
  assert.match(fonte("src/renderer/navegador/navegador-guia.ts"), /✓ Navegador do agente ativo em/);
});

test("Compartilhado: a página segue o acesso ao Navegador (Pro ou adicional), recalculada da ficha, nos dois sentidos", () => {
  const r = fonte("src/renderer/renderer.ts");
  const f = r.slice(r.indexOf("function paginasDaLicenca(): void {"), r.indexOf("function paintModulosLine(): void {"));
  assert.match(f, /addon === ADDON_NAVEGADOR \? navegadorAccess\(license, windowHost, caps\.planoExigido, caps\.produto\)/);
  assert.match(f, /semPaginasComAddons\(semPaginasDaFicha, temAcesso\)/, "parte sempre da ficha");
  assert.match(f, /toggleAttribute\("data-sem-pagina", escondidas\.has\(linha\)\)/, "a linha volta e sai de novo");
  assert.match(r, /caps = info\.caps;\n  semPaginasDaFicha = caps\.semPaginas;/);
  // A regra em si: com o acesso, sai do semPaginas; sem ele, volta.
  const ficha = ["navegador", "whatsapp"];
  assert.deepEqual(semPaginasComAddons(ficha, () => true), ["whatsapp"]);
  assert.deepEqual(semPaginasComAddons(ficha, () => false), ficha);
});
