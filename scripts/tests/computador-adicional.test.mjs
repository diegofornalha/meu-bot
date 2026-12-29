// Adicional Computador (meu-bot-computador): libera a página Computador (a tela do bot ao vivo) como o Pro, no renderer
// e no main. A tela vai do app à máquina pelo SSH, sem o backend: lá ele só entra na cópia de ADDONS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ADDON_COMPUTADOR, ADDON_NAVEGADOR, PAGINAS_DO_ADDON, semPaginasComAddons } from "../../dist/shared/sem-paginas.js";
import { computadorAccess, navegadorAccess, browserAccess, proBlockText, CAMINHO_COMPUTADOR } from "../../dist/renderer/lib/pro.js";

const req = createRequire(import.meta.url);
const be = req("../../backend-colima/licenca.js");
const fe = req("../../dist/main/licenca/licenca.js");
const { ADDONS } = req("../../dist/main/app/variant-core.js");
const fonte = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
const h = "meu-box";

test("adicional: o mesmo nome no app e na cópia do backend, sem módulos e com licença", () => {
  assert.equal(ADDON_COMPUTADOR, "meu-bot-computador");
  assert.ok(ADDONS.some((a) => a.nome === ADDON_COMPUTADOR && a.rotulo === "Computador" && a.modulos === false && a.semLicenca === false));
  assert.ok(be.ADDONS.includes(ADDON_COMPUTADOR));
  // A máquina guarda o adicional na licença como qualquer meu-bot-* (é por ela que o app o lê).
  assert.deepEqual(be.parseProdutos([ADDON_COMPUTADOR]), [ADDON_COMPUTADOR]);
});

test("computadorAccess: o adicional libera como o Pro; sem ele, a regra do Pro de sempre", () => {
  assert.equal(computadorAccess(lic({ produtos: [ADDON_COMPUTADOR] }), h), "ok");
  assert.equal(computadorAccess(lic({ produtos: [ADDON_COMPUTADOR], status: "expired" }), h), "free", "adicional vencido não libera: volta a oferta");
  assert.equal(computadorAccess(lic({ plan: "pro", status: "active" }), h), "ok", "quem paga o Pro não perde nada");
  assert.equal(computadorAccess(lic({}), h), "free");
  assert.equal(computadorAccess(null, h), "unknown");
  // Um adicional não abre o outro, e nenhum dos dois abre o resto do que é do Pro.
  assert.equal(computadorAccess(lic({ produtos: [ADDON_NAVEGADOR] }), h), "free");
  assert.equal(navegadorAccess(lic({ produtos: [ADDON_COMPUTADOR] }), h), "free");
  assert.equal(browserAccess(lic({ produtos: [ADDON_COMPUTADOR] }), h), "free");
  assert.equal(be.crmOk({ plan: "free", status: "free", produtos: [ADDON_COMPUTADOR] }, Date.parse("2026-12-19T00:00:00Z")), false);
  // Este Mac: a regra lê a licença da conta, como no main.
  assert.equal(fe.acessoModulos(lic({ produtos: [ADDON_COMPUTADOR] }), "local", ADDON_COMPUTADOR), "ok");
});

test("as travas do Computador usam a regra do adicional: a linha da lateral, a página e o main", () => {
  assert.match(fonte("src/renderer/licenca/licenca.ts"), /computadorLine\.hidden = !ctx\.caps\.telaComputador \|\| \(!soComAdicional\(ctx\.caps\) && computadorAccess\(license, ctx\.windowHost, ctx\.caps\.planoExigido, ctx\.caps\.produto\) !== "ok"\);/);
  const pagina = fonte("src/renderer/computador/computador-page.ts");
  assert.match(pagina, /const acesso = \(\): ReturnType<typeof computadorAccess> => computadorAccess\(deps\.license\(\), deps\.host\(\), deps\.planoExigido, deps\.produto\);/);
  assert.doesNotMatch(pagina, /browserAccess\(/);
  assert.match(fonte("src/main/licenca/acesso.ts"), /acessoModulos\(await lerLicenca\(host\), host, ADDON_COMPUTADOR\) === "ok"\) return;/);
  const client = fonte("src/main/ipc/client.ts");
  const comp = client.slice(client.indexOf("const comp = async"), client.indexOf('handleClient("computador:status"'));
  assert.match(comp, /await assertComputador\(h\.host\);/);
  assert.doesNotMatch(comp, /assertAcesso/);
});

test("oferta do bloqueio: vende o Computador e leva à página dele no Marketplace", () => {
  const t = proBlockText("free", lic({}), "computador");
  assert.equal(t.title, "Computador");
  assert.match(t.text, /Assine o Computador no Marketplace \(ou o plano Pro\)/);
  assert.equal(t.askAdmin, false);
  assert.match(proBlockText("free", lic({ pagamento: { instrucoes: "Pix do admin", link: null } }), "computador").text, /Peça ao admin/);
  assert.equal(proBlockText("unknown", null, "computador").title, "Computador");
  assert.equal(proBlockText("free", lic({}), "crm").title, "CRM", "cada módulo vende o próprio adicional (os quatro do Pro são vendidos avulsos)");
  assert.equal(CAMINHO_COMPUTADOR, "/account/marketplace/computador");
  assert.match(fonte("src/renderer/computador/computador-page.ts"), /blocoPagamento\(pg, deps\.planoExigido === "free" \? CAMINHO_COMPUTADOR : undefined\)/);
  // O pedido ao admin não cita o Pro (a oferta é o Computador ou o Pro), como no Navegador.
  assert.match(fonte("src/renderer/computador/computador-page.ts"), /deps\.planoExigido === "free" \? "Pedir ao admin" : "Pedir o Pro ao admin"/);
});

test("o app cuja ficha tira o Computador (o Compartilhado, numa máquina de todos) continua sem ele", () => {
  assert.equal(PAGINAS_DO_ADDON.computador, undefined);
  const ficha = ["computador", "navegador"];
  assert.deepEqual(semPaginasComAddons(ficha, () => true), ["computador"]);
});
