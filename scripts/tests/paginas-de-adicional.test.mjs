// Páginas de adicional do meu-bot (Acervo, Conta Google, E-mail, Computador, Navegador): só existem na janela de quem
// tem o adicional da página ou o Pro; o super admin vê as cinco. A regra é só do meu-bot: nos derivados (o Claude Code
// Compartilhado…) quem decide é a ficha. Aqui se decide o que a janela mostra; a trava de uso de cada recurso é a que
// já existia (navegador-adicional.test.mjs e as dos outros adicionais).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ADDON_ACERVO, ADDON_COMPUTADOR, ADDON_GOOGLE, ADDON_NAVEGADOR, PAGINAS_ESCONDIVEIS, comandoDoApp, linhasEscondidas, paginaDoApp } from "../../dist/shared/sem-paginas.js";
import { ADICIONAL_DA_PAGINA, PAGINAS_DE_ADICIONAL, adicionalDaPagina, paginaDeAdicionalPresente, paginasALembrar, paginasLembradas, semPaginasDaJanela, soComAdicional } from "../../dist/shared/paginas-de-adicional.js";
import { acessoDaPagina, browserAccess, computadorAccess, googleAccess, navegadorAccess } from "../../dist/renderer/lib/pro.js";

const req = createRequire(import.meta.url);
const { ADDONS, capsFor, PRODUTOS } = req("../../dist/main/app/variant-core.js");
const fonte = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const now = Date.parse("2026-12-19T12:00:00Z");
const base = { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin" };
const lic = (over) => ({ license: { ...base, ...over }, devices: [], activeCount: 1, pendingCount: 0, deviceLimit: 1 });
const pro = { plan: "pro", status: "active" };
const acesso = (pagina, l, host = "agente-box") => acessoDaPagina(pagina, l, host, "free", "meu-bot", now);

test("as cinco páginas e o adicional de cada uma", () => {
  assert.deepEqual(ADICIONAL_DA_PAGINA, { acervo: "meu-bot-acervo", "conta-google": "meu-bot-google", gmail: "meu-bot-google", computador: "meu-bot-computador", navegador: "meu-bot-navegador" });
  assert.deepEqual([...PAGINAS_DE_ADICIONAL].sort(), ["acervo", "computador", "conta-google", "gmail", "navegador"]);
  assert.equal(ADICIONAL_DA_PAGINA.navegador, ADDON_NAVEGADOR);
  assert.equal(ADICIONAL_DA_PAGINA.gmail, ADICIONAL_DA_PAGINA["conta-google"], "o E-mail lê a Conta Google: um adicional só para as duas");
  for (const p of PAGINAS_DE_ADICIONAL) assert.ok(PAGINAS_ESCONDIVEIS.some((e) => e.id === p && e.tipo === "pagina"), `${p}: é uma página que pode sair`);
  // Os quatro adicionais estão no catálogo do app e na cópia do backend (o do Acervo, por enquanto só de cortesia).
  assert.equal(ADICIONAL_DA_PAGINA.acervo, ADDON_ACERVO);
  for (const a of new Set(Object.values(ADICIONAL_DA_PAGINA))) { assert.ok(ADDONS.some((x) => x.nome === a && x.modulos === false && x.semLicenca === false), `${a} em ADDONS`); assert.ok(req("../../backend-colima/licenca.js").ADDONS.includes(a), `${a} no backend`); }
  assert.equal(ADICIONAL_DA_PAGINA.gmail, ADDON_GOOGLE);
  for (const p of ["navegador", "computador", "conta-google", "gmail"]) assert.ok(ADDONS.some((a) => a.nome === ADICIONAL_DA_PAGINA[p]), `${p}: o adicional está em ADDONS`);
  assert.equal(ADICIONAL_DA_PAGINA.computador, ADDON_COMPUTADOR);
  for (const a of Object.values(ADICIONAL_DA_PAGINA)) assert.match(a, /^meu-bot-[a-z0-9]+(?:-[a-z0-9]+)*$/, `${a}: a forma de PRODUTO_NOME_RE (src/main/licenca/licenca.ts)`);
  for (const p of ["tutoriais", "modulos", "term-1", "constructor", "toString"]) assert.equal(adicionalDaPagina(p), null, `${p}: não é de adicional`);
  assert.equal(adicionalDaPagina("acervo"), "meu-bot-acervo");
});

test("acesso: o adicional da página libera como o Pro; o de uma página não abre a outra", () => {
  const todos = [...new Set(Object.values(ADICIONAL_DA_PAGINA))];
  for (const p of PAGINAS_DE_ADICIONAL) {
    const dela = ADICIONAL_DA_PAGINA[p];
    assert.equal(acesso(p, lic({})), "free", `${p}: grátis sem adicional`);
    assert.equal(acesso(p, lic(pro)), "ok", `${p}: o Pro libera as cinco`);
    assert.equal(acesso(p, lic({ ...pro, expiresAt: "2026-12-01T00:00:00Z" })), "expired", `${p}: Pro vencido`);
    assert.equal(acesso(p, null), "unknown", `${p}: sem licença para ler`);
    assert.equal(acesso(p, lic({ produtos: [dela] })), "ok", `${p} com ${dela}`);
    assert.equal(acesso(p, lic({ produtos: [dela] }), "local"), "ok", `${p} com ${dela} em Este Mac (licença da conta)`);
    assert.equal(acesso(p, lic({ produtos: [dela], status: "expired" })), "free", `${p}: licença vencida não libera`);
    for (const a of todos.filter((x) => x !== dela)) assert.equal(acesso(p, lic({ produtos: [a] })), "free", `${p} não abre com ${a}`);
  }
  assert.equal(acesso("conta-google", lic({ produtos: ["meu-bot-google"] })), "ok");
  assert.equal(acesso("gmail", lic({ produtos: ["meu-bot-google"] })), "ok", "o mesmo adicional traz as duas páginas");
  // O Navegador decide como sempre decidiu, e a página que não é de adicional segue a regra dos módulos Pro.
  for (const l of [lic({}), lic(pro), lic({ produtos: [ADDON_NAVEGADOR] }), lic({ produtos: [ADDON_NAVEGADOR], status: "expired" }), null]) assert.equal(acesso("navegador", l), navegadorAccess(l, "agente-box", "free", "meu-bot", now));
  for (const l of [lic({}), lic(pro), lic({ produtos: [ADDON_COMPUTADOR] }), null]) assert.equal(acesso("computador", l), computadorAccess(l, "agente-box", "free", "meu-bot", now), "a página some e abre pela mesma regra");
  for (const l of [lic({}), lic(pro), lic({ produtos: [ADDON_GOOGLE] }), null]) for (const p of ["conta-google", "gmail"]) assert.equal(acesso(p, l), googleAccess(l, "agente-box", "free", "meu-bot", now), `${p}: some e abre pela mesma regra`);
  assert.equal(acesso("tutoriais", lic({ produtos: todos })), browserAccess(lic({ produtos: todos }), "agente-box", "free", "meu-bot", now));
});

test("só no meu-bot: o admin, o Inspector, o app de página única e os derivados seguem a ficha", () => {
  const de = (variant) => capsFor(variant, "1.0.0");
  assert.equal(soComAdicional(de("client")), true);
  assert.equal(soComAdicional(de("client-staging")), true);
  assert.equal(soComAdicional(de("admin")), false);
  assert.equal(soComAdicional(de("admin-mac")), false);
  assert.equal(soComAdicional(de("inspector-staging")), false, "o Inspector é ferramenta de desenvolvimento");
  assert.equal(soComAdicional({ ...de("client"), variant: "derivado" }), false, "o Claude Code Compartilhado, o Vídeos…");
  assert.equal(soComAdicional({ ...de("client"), paginaUnica: "modulos" }), false);
  for (const p of PRODUTOS) if (soComAdicional(capsFor(p.variant, "1.0.0"))) assert.match(p.nome, /^meu-bot(-staging)?$/, p.nome);
});

test("a página existe? licença lida manda; sem licença vale o que a última leitura lembrou; o super admin vê sempre", () => {
  const de = (o) => ({ acesso: "unknown", lembradas: null, perguntou: true, superAdmin: false, ...o });
  assert.equal(paginaDeAdicionalPresente(de({ acesso: "ok" }), "acervo"), true);
  for (const a of ["free", "expired", "assinatura"]) assert.equal(paginaDeAdicionalPresente(de({ acesso: a, lembradas: ["acervo"] }), "acervo"), false, `${a}: a licença lida vence a lembrança`);
  for (const a of ["free", "expired", "unknown"]) assert.equal(paginaDeAdicionalPresente(de({ acesso: a, superAdmin: true }), "acervo"), true, `super admin com ${a}`);
  // Sem licença para ler (a máquina não respondeu, ou a janela acabou de abrir).
  assert.equal(paginaDeAdicionalPresente(de({ lembradas: ["acervo", "navegador"] }), "navegador"), true, "quem comprou não perde a página nem a aba fixada");
  assert.equal(paginaDeAdicionalPresente(de({ lembradas: ["acervo", "navegador"] }), "gmail"), false);
  assert.equal(paginaDeAdicionalPresente(de({ lembradas: [], perguntou: false }), "acervo"), false, "quem não comprou não vê a página nem por um instante");
  assert.equal(paginaDeAdicionalPresente(de({ perguntou: false }), "acervo"), true, "primeira abertura com a regra: fica como era até a licença chegar");
  assert.equal(paginaDeAdicionalPresente(de({ perguntou: true }), "acervo"), false, "Este Mac sem conta: nada comprado");
  // O que se grava é o que a licença libera, sem o papel: a lembrança é da máquina, e o próximo a abrir pode não ser o super admin.
  assert.deepEqual(paginasALembrar((p) => acesso(p, lic({}))), [], "super admin com licença grátis lida não grava as cinco");
  assert.deepEqual(paginasALembrar((p) => acesso(p, lic({ produtos: [ADDON_NAVEGADOR] }))), ["navegador"]);
  assert.deepEqual(paginasALembrar((p) => acesso(p, lic(pro))).sort(), [...PAGINAS_DE_ADICIONAL].sort());
  assert.deepEqual(paginasALembrar(() => "unknown"), []);
  // A lembrança gravada.
  assert.equal(paginasLembradas(null), null);
  assert.equal(paginasLembradas("{estragado"), null);
  assert.equal(paginasLembradas('{"acervo":true}'), null);
  assert.deepEqual(paginasLembradas("[]"), []);
  assert.deepEqual(paginasLembradas('["navegador","tutoriais","acervo",7]'), ["acervo", "navegador"], "só páginas de adicional");
});

test("o que a janela tem: no Free ficam Tutoriais e Módulos; cada adicional devolve a sua página; a ficha de um derivado não muda", () => {
  const cinco = [...PAGINAS_DE_ADICIONAL];
  const free = semPaginasDaJanela([], true, () => false);
  assert.deepEqual([...free].sort(), [...cinco].sort());
  for (const p of ["tutoriais", "modulos", "term-1", "tut-claude-login", "modulo-crm"]) assert.equal(paginaDoApp(free, p), true, `${p} continua no Free`);
  for (const p of cinco) assert.equal(paginaDoApp(free, p), false, `${p} sai no Free`);
  assert.deepEqual(linhasEscondidas(free).sort(), ["acervo-line", "computador-line", "conta-google-line", "gmail-line", "navegador-line"]);
  for (const item of ["a:acervo", "a:gmail", "a:navegador", "a:favs"]) assert.equal(comandoDoApp(free, item), false, `${item}: a paleta acompanha`);
  for (const item of ["a:tutoriais", "a:tut:claude-login", "a:new", "a:terminal", "a:whatsapp"]) assert.equal(comandoDoApp(free, item), true, item);
  assert.deepEqual(semPaginasDaJanela([], true, () => true), [], "Pro ou super admin: tudo");
  assert.deepEqual(semPaginasDaJanela([], true, (p) => p === "navegador").sort(), ["acervo", "computador", "conta-google", "gmail"], "só o Navegador do agente");
  // Derivado: só a ficha (o Navegador e o Acervo voltam pelo passo da ficha, semPaginasComAddons; o resto não).
  assert.deepEqual(semPaginasDaJanela(["acervo", "whatsapp"], false, () => false), ["acervo", "whatsapp"]);
  assert.deepEqual(semPaginasDaJanela([], false, () => false), []);
  assert.deepEqual(semPaginasDaJanela(["acervo"], true, () => false).filter((p) => p === "acervo"), ["acervo"], "não repete o que a ficha já tirou");
});

test("a janela: recalcula da ficha a cada licença e a cada mudança de conta, fecha a aba que saiu e lembra o que ficou", () => {
  const r = fonte("src/renderer/renderer.ts");
  const f = r.slice(r.indexOf("function paginasDaLicenca(): void {"), r.indexOf("function paintModulosLine(): void {"));
  assert.match(f, /const daFicha = semPaginasComAddons\(semPaginasDaFicha, temAcesso\);/);
  assert.match(f, /const soAdicional = soComAdicional\(caps\);/);
  assert.match(f, /const superAdmin = papelDaConta\(\) === "super";/);
  assert.match(f, /const acesso = \(pagina: string\): string => acessoDaPagina\(pagina, license, windowHost, caps\.planoExigido, caps\.produto\);/);
  assert.match(f, /paginaDeAdicionalPresente\(\{ acesso: acesso\(pagina\), lembradas, perguntou: navLicenseAsked, superAdmin \}, pagina\)/);
  assert.match(f, /semPaginasDaJanela\(daFicha, soAdicional, presente\)/);
  assert.match(f, /if \(soAdicional && license !== null\) \{ try \{ localStorage\.setItem\(chaveDasLembradas\(\), JSON\.stringify\(paginasALembrar\(acesso\)\)\); \}/, "só lembra o que uma licença lida libera, sem o papel de super admin");
  assert.ok(f.indexOf("closePage(pg)") !== -1 && f.indexOf("closePage(pg)") < f.indexOf("caps = { ...caps, semPaginas: ficam };"), "a aba fecha antes de a página sair do app");
  assert.match(r, /const chaveDasLembradas = \(\): string => `paginasDeAdicional:\$\{windowHost\}`;/, "uma lembrança por máquina");
  assert.match(r, /semPaginasDaFicha = caps\.semPaginas;\n  \/\/ Páginas de adicional[^\n]*\n  paginasDaLicenca\(\);\n  pintarLinhasDaLicenca\(\);/, "a janela abre já com o que foi lembrado, inclusive as linhas que nascem escondidas no HTML");
  assert.match(fonte("src/renderer/licenca/licenca.ts"), /export function pintarLinhasDaLicenca\(\): void \{ paintComputadorLine\(\); paintGoogleLines\(\); \}/);
  for (const linha of ["computador-line", "conta-google-line", "gmail-line"]) assert.match(fonte("src/renderer/index.html"), new RegExp(`id="${linha}"[^>]* hidden`), `${linha} nasce escondida: por isso a pintura na abertura`);
  assert.match(r, /aoMudarConta\(\(\) => \{ portaoAddon\?\.repintar\(\); paginasDaLicenca\(\);/, "entrar ou sair da conta de super admin repinta");
  // A linha do Computador: no meu-bot quem a tira é a regra das páginas de adicional (o super admin a vê); nos outros apps, o acesso.
  assert.match(fonte("src/renderer/licenca/licenca.ts"), /computadorLine\.hidden = !ctx\.caps\.telaComputador \|\| \(!soComAdicional\(ctx\.caps\) && computadorAccess\(/);
  assert.match(fonte("src/renderer/licenca/licenca.ts"), /const sem = ctx\.caps\.chat && !soComAdicional\(ctx\.caps\) && googleAccess\(/, "as do Google também");
  // Botão que levaria a uma página que a janela não tem não é desenhado.
  assert.match(fonte("src/renderer/agente/objetivo-guia.ts"), /&& paginaDoApp\(ctx\.caps\.semPaginas, "acervo"\)\) \{/);
});

test("Compartilhado: o Acervo volta com o adicional dele ou o Pro (super admin pela cortesia) e sai de novo sem eles", async () => {
  const { semPaginasComAddons, PAGINAS_DO_ADDON } = await import("../../dist/shared/sem-paginas.js");
  const ficha = ["computador", "gmail", "conta-google", "acervo", "whatsapp", "navegador", "modo-gratis"];
  const h = "meu-box-compartilhado";
  assert.equal(PAGINAS_DO_ADDON.acervo, ADDON_ACERVO);
  // A mesma regra que a janela usa (renderer.ts › paginasDaLicenca): para o Acervo, acessoDaPagina.
  const janela = (l) => semPaginasComAddons(ficha, (addon) => (addon === ADDON_NAVEGADOR ? navegadorAccess(l, h, "free", "meu-bot", now) : acesso("acervo", l, h)) === "ok");
  assert.equal(paginaDoApp(janela(lic({ produtos: [ADDON_ACERVO] })), "acervo"), true, "com o adicional");
  assert.equal(paginaDoApp(janela(lic(pro)), "acervo"), true, "com o Pro");
  assert.equal(paginaDoApp(janela(lic({})), "acervo"), false, "sem nenhum dos dois");
  assert.equal(paginaDoApp(janela(lic({ produtos: [ADDON_ACERVO], status: "expired" })), "acervo"), false, "vencido sai de novo");
  assert.equal(paginaDoApp(janela(null), "acervo"), false, "antes da licença chegar, fica como a ficha");
  const soAcervo = janela(lic({ produtos: [ADDON_ACERVO] }));
  for (const p of ["navegador", "computador", "gmail", "conta-google", "whatsapp", "modo-gratis"]) assert.equal(paginaDoApp(soAcervo, p), false, `${p} segue fora`);
  assert.deepEqual(linhasEscondidas(soAcervo).includes("acervo-line"), false, "a linha da lateral volta");
  // A janela usa essa regra para o Acervo, e o super admin o tem pela cortesia (conta-api, ADDONS_SO_CORTESIA).
  const r = fonte("src/renderer/renderer.ts");
  const f = r.slice(r.indexOf("function paginasDaLicenca(): void {"), r.indexOf("function paintModulosLine(): void {"));
  assert.match(f, /addon === ADDON_ACERVO \? acessoDaPagina\("acervo", license, windowHost, caps\.planoExigido, caps\.produto\)/);
  assert.match(fonte("conta-api/src/pagamento-core.ts"), /"meu-bot-acervo": "Acervo"/);
});

test("Acervo: a seção do agente do WhatsApp só aparece no app que tem WhatsApp", async () => {
  const { temWhatsapp } = await import("../../dist/shared/sem-paginas.js");
  assert.equal(temWhatsapp(["computador", "gmail", "conta-google", "acervo", "whatsapp", "navegador", "modo-gratis"]), false, "Compartilhado: a seção some");
  assert.equal(temWhatsapp([]), true, "meu-bot: nada muda");
  const r = fonte("src/renderer/renderer.ts");
  const i = r.indexOf("Skills do agente do WhatsApp em");
  assert.ok(i > 0);
  assert.match(r.slice(r.lastIndexOf("\n  if (", i), i), /if \(objectiveState\?\.available === true && temWhatsapp\(caps\.semPaginas\)\) \{/);
});

