// Home: o asset do app da pessoa na release mais nova (meu-bot-<v>-arm64.zip), nunca o admin nem o .sig.
import { test } from "node:test";
import assert from "node:assert/strict";
import { APPS_DO_SITE, appDoSite, appDoWindows, downloadDoApp, escolherAsset, escolherStaging, escolherWindows, primeiroAsset } from "../dist/release-github.js";

test("escolherAsset: pega meu-bot-<v>-arm64.zip e ignora admin, .sig e json", () => {
  const rel = { tag_name: "v0.78.4", published_at: "2026-11-05T01:05:09Z", assets: [
    { name: "google-oauth.json", browser_download_url: "u1", size: 335 },
    { name: "meu-bot-admin-0.78.4-arm64.zip", browser_download_url: "u2", size: 1 },
    { name: "meu-bot-0.78.4-arm64.zip.sig", browser_download_url: "u3", size: 89 },
    { name: "meu-bot-0.78.4-arm64.zip", browser_download_url: "https://github.com/x/meu-bot-0.78.4-arm64.zip", size: 133558683 },
  ] };
  assert.deepEqual(escolherAsset(rel), { versao: "0.78.4", url: "https://github.com/x/meu-bot-0.78.4-arm64.zip", tamanho: 133558683, publicadoEm: "2026-11-05T01:05:09Z", nome: "meu-bot-0.78.4-arm64.zip" });
  assert.equal(escolherAsset({ assets: [{ name: "meu-bot-admin-1.0.0-arm64.zip", browser_download_url: "u" }] }), null);
  assert.equal(escolherAsset(null), null);
  assert.equal(escolherAsset("x"), null);
});

test("escolherStaging: a pre-release de staging mais nova (app meu-bot-staging), pulando rascunho e release sem o asset", () => {
  const z = (name) => ({ name, browser_download_url: "https://github.com/x/" + name, size: 10 });
  const rels = [
    { draft: true, published_at: "d", assets: [z("meu-bot-staging-0.80.0-staging.1-arm64.zip")] },
    { tag_name: "v0.79.4", published_at: "a", assets: [z("meu-bot-0.79.4-arm64.zip")] },
    { tag_name: "v0.79.3-staging.1", published_at: "2026-11-09T16:31:22Z", assets: [z("meu-bot-finance-staging-0.79.3-staging.1-arm64.zip"), z("meu-bot-staging-0.79.3-staging.1-arm64.zip.sig"), z("meu-bot-staging-0.79.3-staging.1-arm64.zip")] },
  ];
  assert.deepEqual(escolherStaging(rels), { versao: "0.79.3-staging.1", url: "https://github.com/x/meu-bot-staging-0.79.3-staging.1-arm64.zip", tamanho: 10, publicadoEm: "2026-11-09T16:31:22Z", nome: "meu-bot-staging-0.79.3-staging.1-arm64.zip" });
  assert.equal(escolherStaging([{ assets: [z("meu-bot-0.78.4-arm64.zip")] }]), null);
  assert.equal(escolherStaging(null), null);
  // A estável continua ignorando o asset de staging.
  assert.equal(escolherAsset({ assets: [z("meu-bot-staging-0.79.3-staging.1-arm64.zip")] }), null);
});

test("escolherAsset: o instalador .dmg vem antes do .zip; sem .dmg, o .zip (releases antigas)", () => {
  const z = (name) => ({ name, browser_download_url: "https://github.com/x/" + name, size: 7 });
  const com = { published_at: "p", assets: [z("meu-bot-0.79.3-arm64.zip"), z("meu-bot-0.79.3-arm64.zip.sig"), z("meu-bot-admin-gestao-0.79.3-arm64.zip"), z("meu-bot-0.79.3-arm64.dmg")] };
  assert.equal(escolherAsset(com).nome, "meu-bot-0.79.3-arm64.dmg");
  assert.equal(escolherAsset(com).versao, "0.79.3");
  assert.equal(escolherAsset({ assets: [z("meu-bot-0.78.4-arm64.zip")] }).nome, "meu-bot-0.78.4-arm64.zip");
  assert.equal(escolherAsset({ assets: [z("meu-bot-admin-gestao-0.79.3-arm64.dmg")] }), null);
  const st = [{ published_at: "s", assets: [z("meu-bot-staging-0.80.0-staging.1-arm64.zip"), z("meu-bot-finance-staging-0.80.0-staging.1-arm64.dmg"), z("meu-bot-staging-0.80.0-staging.1-arm64.dmg")] }];
  assert.equal(escolherStaging(st).nome, "meu-bot-staging-0.80.0-staging.1-arm64.dmg");
  assert.equal(escolherStaging(st).versao, "0.80.0-staging.1");
  // O site de produção nunca pega o instalador do staging.
  assert.equal(escolherAsset(st[0]), null);
});

test("escolherWindows: o instalador x64 do meu-bot-staging na release de staging mais nova que o tiver", () => {
  const z = (name, size = 10) => ({ name, browser_download_url: "https://github.com/x/" + name, size });
  const exe = "meu-bot-staging-0.85.0-staging.2-x64-setup.exe";
  const rels = [
    { draft: true, published_at: "d", assets: [z("meu-bot-staging-0.86.0-staging.1-x64-setup.exe")] },
    { tag_name: "v0.85.0-staging.3", published_at: "c", assets: [z("meu-bot-staging-0.85.0-staging.3-arm64.zip")] },
    { tag_name: "v0.85.0-staging.2", published_at: "2026-11-18T10:00:00Z", assets: [z(exe + ".sig"), z("meu-bot-staging-0.85.0-staging.2-arm64.zip"), z(exe, 113000000)] },
    { tag_name: "v0.85.0-staging.1", published_at: "a", assets: [z("meu-bot-staging-0.85.0-staging.1-x64-setup.exe")] },
  ];
  assert.deepEqual(escolherWindows(rels), { versao: "0.85.0-staging.2", url: "https://github.com/x/" + exe, tamanho: 113000000, publicadoEm: "2026-11-18T10:00:00Z", nome: exe });
  // Só o instalador do app de teste: nem o .sig, nem outro produto, nem um estável.
  assert.equal(escolherWindows([{ assets: [z(exe + ".sig"), z("meu-bot-finance-staging-0.85.0-staging.2-x64-setup.exe"), z("meu-bot-0.85.0-x64-setup.exe")] }]), null);
  // O hash vem do `digest` do GitHub, só na forma sha256:<64 hex>.
  const h = "a".repeat(64);
  const comHash = (digest) => escolherWindows([{ published_at: "2026-11-18T10:00:00Z", assets: [{ name: exe, browser_download_url: "https://github.com/x/" + exe, size: 1, digest }] }]);
  assert.equal(comHash("sha256:" + h).sha256, h);
  assert.equal("sha256" in comHash("md5:abc"), false);
  assert.equal(escolherWindows([]), null);
  assert.equal(escolherWindows(null), null);
  // As escolhas do Mac não pegam o instalador do Windows.
  assert.equal(escolherStaging([{ assets: [z(exe)] }]), null);
});

// Páginas de download por app: cada app de APPS_DO_SITE acha só os próprios arquivos, no repositório dele.
const asset = (name) => ({ name, browser_download_url: `u/${name}`, size: 10 });
test("APPS_DO_SITE: o nome do arquivo de um app não casa com o de outro (estável, staging e dedicado)", () => {
  const nomes = { "meu-bot": "meu-bot-1.3.0-arm64.dmg", "meu-bot-staging": "meu-bot-staging-1.3.0-staging.5-arm64.dmg", "meu-bot-video": "meu-bot-video-1.3.0-arm64.zip", "meu-bot-video-staging": "meu-bot-video-staging-1.3.0-staging.5-arm64.zip", "meu-bot-compartilhado": "meu-bot-compartilhado-1.3.0-arm64.zip", "meu-bot-compartilhado-staging": "meu-bot-compartilhado-staging-1.3.0-staging.5-arm64.zip" };
  assert.deepEqual(APPS_DO_SITE.map((a) => a.slug).sort(), Object.keys(nomes).sort());
  for (const a of APPS_DO_SITE) for (const [slug, nome] of Object.entries(nomes)) assert.equal(a.re.test(nome), a.slug === slug, `${a.slug} × ${nome}`);
  // Nem com o admin, a assinatura ou o instalador do Windows.
  for (const a of APPS_DO_SITE) for (const n of ["meu-bot-admin-1.3.0-arm64.zip", "meu-bot-1.3.0-arm64.zip.sig", "meu-bot-staging-1.3.0-staging.5-x64-setup.exe", "meu-bot-video-1.3.0-arm64.zip.sig"]) assert.equal(a.re.test(n), false, `${a.slug} × ${n}`);
  // O derivado tem os dois apps, como o meu-bot, no repositório dele; o estável lê /releases/latest de lá.
  for (const s of ["meu-bot-video", "meu-bot-video-staging"]) assert.equal(appDoSite(s).repo, "diegofornalha/meu-bot-video-app");
  assert.deepEqual([appDoSite("meu-bot-video").canal, appDoSite("meu-bot-video-staging").canal], ["estavel", "staging"]);
  for (const s of ["meu-bot-compartilhado", "meu-bot-compartilhado-staging"]) assert.equal(appDoSite(s).repo, "diegofornalha/meu-bot-compartilhado-app");
  assert.deepEqual([appDoSite("meu-bot-compartilhado").canal, appDoSite("meu-bot-compartilhado-staging").canal], ["estavel", "staging"]);
  assert.equal(appDoSite("mac"), null); assert.equal(appDoSite("windows"), null);
});

test("primeiroAsset: a primeira release que traz o app, o .dmg antes do .zip, rascunho fora", () => {
  const re = appDoSite("meu-bot-video-staging").re;
  const releases = [
    { draft: true, published_at: "2026-12-03T00:00:00Z", assets: [asset("meu-bot-video-staging-1.3.0-staging.9-arm64.zip")] },
    { published_at: "2026-12-02T00:00:00Z", assets: [asset("outro-app-1.0.0-arm64.zip")] },
    { published_at: "2026-12-01T00:00:00Z", assets: [asset("meu-bot-video-staging-1.3.0-staging.6-arm64.zip"), asset("meu-bot-video-staging-1.3.0-staging.6-arm64.zip.sig"), asset("meu-bot-video-staging-1.3.0-staging.6-arm64.dmg")] },
  ];
  const d = primeiroAsset(releases, re);
  assert.equal(d.versao, "1.3.0-staging.6"); assert.equal(d.nome, "meu-bot-video-staging-1.3.0-staging.6-arm64.dmg"); assert.equal(d.publicadoEm, "2026-12-01T00:00:00Z");
  assert.equal(primeiroAsset([], re), null); assert.equal(primeiroAsset(null, re), null);
});

test("downloadDoApp: o estável lê /releases/latest e o de teste /releases, cada um no repositório do app; sem release, null", async () => {
  const pedidos = [];
  const buscar = (corpo, ok = true) => async (u) => { pedidos.push(u); return { ok, json: async () => corpo }; };
  const estavel = await downloadDoApp(appDoSite("meu-bot"), buscar({ published_at: "2026-11-30T00:00:00Z", assets: [asset("meu-bot-1.3.0-arm64.dmg"), asset("meu-bot-staging-1.3.0-staging.5-arm64.dmg")] }));
  assert.equal(estavel.nome, "meu-bot-1.3.0-arm64.dmg");
  const teste = await downloadDoApp(appDoSite("meu-bot-video-staging"), buscar([{ published_at: "2026-12-01T00:00:00Z", assets: [asset("meu-bot-video-staging-1.3.0-staging.6-arm64.zip")] }]));
  assert.equal(teste.versao, "1.3.0-staging.6");
  assert.deepEqual(pedidos, ["https://api.github.com/repos/diegofornalha/meu-bot/releases/latest", "https://api.github.com/repos/diegofornalha/meu-bot-video-app/releases?per_page=30"]);
  assert.equal(await downloadDoApp(appDoSite("meu-bot-video-staging"), buscar({ message: "Not Found" }, false)), null);
  assert.equal(await downloadDoApp(appDoSite("meu-bot-staging"), async () => { throw new Error("rede"); }), null);
});

test("downloadDoApp: estável que ainda não saiu baixa o arquivo do app de teste (o .dmg antes do .zip); GitHub fora não cai no de teste", async () => {
  const deTeste = [{ published_at: "2026-12-06T00:00:00Z", assets: [asset("meu-bot-video-staging-1.4.0-staging.9-arm64.zip"), asset("meu-bot-video-staging-1.4.0-staging.9-arm64.dmg"), asset("meu-bot-video-staging-1.4.0-staging.9-x64-setup.exe")] }];
  const github = (latest) => { const pedidos = []; return { pedidos, buscar: async (u) => { pedidos.push(u); return u.endsWith("/latest") ? latest : { ok: true, status: 200, json: async () => deTeste }; } }; };
  // Repositório sem release estável nenhuma: /releases/latest responde 404.
  const sem = github({ ok: false, status: 404, json: async () => ({ message: "Not Found" }) });
  const d = await downloadDoApp(appDoSite("meu-bot-video"), sem.buscar);
  assert.equal(d.nome, "meu-bot-video-staging-1.4.0-staging.9-arm64.dmg");
  assert.deepEqual(sem.pedidos, ["https://api.github.com/repos/diegofornalha/meu-bot-video-app/releases/latest", "https://api.github.com/repos/diegofornalha/meu-bot-video-app/releases?per_page=30"]);
  // A estável existe mas não traz o app: também o de teste.
  const outra = github({ ok: true, status: 200, json: async () => ({ assets: [asset("outro-1.0.0-arm64.zip")] }) });
  assert.equal((await downloadDoApp(appDoSite("meu-bot-video"), outra.buscar)).versao, "1.4.0-staging.9");
  // A estável saiu: é ela, sem perguntar pelo de teste.
  const saiu = github({ ok: true, status: 200, json: async () => ({ assets: [asset("meu-bot-video-1.4.0-arm64.dmg")] }) });
  assert.equal((await downloadDoApp(appDoSite("meu-bot-video"), saiu.buscar)).nome, "meu-bot-video-1.4.0-arm64.dmg");
  assert.equal(saiu.pedidos.length, 1);
  // GitHub fora (limite de pedidos, 5xx): null, sem trocar a estável pela de teste.
  const fora = github({ ok: false, status: 403, json: async () => ({}) });
  assert.equal(await downloadDoApp(appDoSite("meu-bot-video"), fora.buscar), null);
  assert.equal(fora.pedidos.length, 1);
});

test("meu-bot-compartilhado: o estável nunca entrega a versão de teste; no Windows, o instalador estável dele", async () => {
  const a = appDoSite("meu-bot-compartilhado");
  assert.equal(a.semTeste, true);
  assert.equal(appDoSite("meu-bot-video").semTeste, false, "os outros estáveis seguem caindo no de teste");
  const pedidos = [];
  const buscar = async (u) => { pedidos.push(u); return u.endsWith("/latest") ? { ok: false, status: 404, json: async () => ({ message: "Not Found" }) } : { ok: true, status: 200, json: async () => [{ assets: [asset("meu-bot-compartilhado-staging-1.4.0-staging.17-arm64.dmg")] }] }; };
  assert.equal(await downloadDoApp(a, buscar), null);
  assert.deepEqual(pedidos, ["https://api.github.com/repos/diegofornalha/meu-bot-compartilhado-app/releases/latest"]);
  assert.equal(appDoWindows(a), a, "o estável tem o próprio Windows (desde 9 dez 2026)");
  assert.equal(a.windows.test("meu-bot-compartilhado-1.5.0-x64-setup.exe") && !a.windows.test("meu-bot-compartilhado-staging-1.5.0-staging.1-x64-setup.exe"), true);
  assert.equal(appDoWindows(appDoSite("meu-bot-compartilhado-staging")).slug, "meu-bot-compartilhado-staging");
  const saiu = async () => ({ ok: true, status: 200, json: async () => ({ assets: [asset("meu-bot-compartilhado-1.4.0-arm64.dmg")] }) });
  assert.equal((await downloadDoApp(a, saiu)).nome, "meu-bot-compartilhado-1.4.0-arm64.dmg");
});

test("Windows por app: o instalador é <app>-<versão>-x64-setup.exe; cada estável oferece o dele, da release estável", async () => {
  const { appDoSite, appDoWindows, escolherWindows, downloadWindowsDoApp, APPS_DO_SITE } = await import("../dist/release-github.js");
  const teste = appDoSite("meu-bot-staging"), estavel = appDoSite("meu-bot"), video = appDoSite("meu-bot-video-staging");
  assert.equal(appDoWindows(teste), teste);
  assert.equal(appDoWindows(estavel), estavel, "o estável sai para Windows (desde 9 dez 2026)");
  assert.equal(appDoWindows(video), video, "o derivado de teste sai para Windows");
  assert.equal(appDoWindows(appDoSite("meu-bot-video")), appDoSite("meu-bot-video"), "o estável do derivado oferece o instalador estável dele");
  // O nome do instalador de um app não casa com o de outro, nem com o arquivo do Mac ou a assinatura.
  for (const a of APPS_DO_SITE) if (a.windows !== null) for (const n of ["meu-bot-1.3.0-x64-setup.exe", "meu-bot-video-1.3.0-x64-setup.exe", "meu-bot-staging-1.3.0-staging.5-arm64.zip", "meu-bot-staging-1.3.0-staging.5-x64-setup.exe.sig"]) assert.equal(a.windows.test(n), n === `${a.slug}-1.3.0-x64-setup.exe`, `${a.slug} × ${n}`);
  const asset = (name) => ({ name, browser_download_url: `https://x/${name}`, size: 5 });
  const releases = [{ draft: true, assets: [asset("meu-bot-staging-1.3.0-staging.9-x64-setup.exe")] }, { published_at: "2026-12-01T00:00:00Z", assets: [asset("meu-bot-staging-1.3.0-staging.6-x64-setup.exe")] }];
  assert.equal(escolherWindows(releases, teste.windows).versao, "1.3.0-staging.6", "rascunho fica fora");
  const buscar = async () => new Response(JSON.stringify(releases), { status: 200 });
  // O estável lê a release estável mais nova (/releases/latest), nunca a lista com as de teste.
  const latest = async (u) => { assert.match(String(u), /\/releases\/latest$/); return new Response(JSON.stringify({ published_at: "2026-12-10T00:00:00Z", assets: [asset("meu-bot-1.5.0-x64-setup.exe"), asset("meu-bot-1.5.0-arm64.dmg")] }), { status: 200 }); };
  assert.equal((await downloadWindowsDoApp(estavel, latest)).nome, "meu-bot-1.5.0-x64-setup.exe");
  assert.equal(await downloadWindowsDoApp(estavel, async () => new Response(JSON.stringify({ assets: [asset("meu-bot-1.4.0-arm64.dmg")] }), { status: 200 })), null, "estável sem o .exe: null, sem cair no de teste");
  assert.equal(await downloadWindowsDoApp(video, buscar), null, "o instalador do meu-bot-staging não é o do vídeo");
  const doVideo = async (u) => { assert.match(String(u), /meu-bot-video-app\/releases\?per_page=30$/); return new Response(JSON.stringify([{ published_at: "2026-12-06T00:00:00Z", assets: [asset("meu-bot-video-staging-1.4.0-staging.2-x64-setup.exe")] }]), { status: 200 }); };
  assert.equal((await downloadWindowsDoApp(video, doVideo)).nome, "meu-bot-video-staging-1.4.0-staging.2-x64-setup.exe");
});

test("a release mais nova é a de publicação mais recente, não a primeira da lista do GitHub (Mac e Windows)", async () => {
  const { primeiroAsset, escolherWindows, appDoSite } = await import("../dist/release-github.js");
  const a = (name) => ({ name, browser_download_url: `u/${name}`, size: 1 });
  const rel = (n, quando) => ({ published_at: quando, assets: [a(`meu-bot-compartilhado-staging-1.4.0-staging.${n}-arm64.zip`), a(`meu-bot-compartilhado-staging-1.4.0-staging.${n}-x64-setup.exe`), ...(n >= 10 ? [a(`meu-bot-compartilhado-staging-1.4.0-staging.${n}-arm64.dmg`)] : [])] });
  // A ordem em que o GitHub devolveu em 6 dez 2026: 9, 3, 11, 10.
  const lista = [rel(9, "2026-12-06T19:41:42Z"), rel(3, "2026-12-05T10:00:00Z"), rel(11, "2026-12-06T23:41:57Z"), rel(10, "2026-12-06T22:50:00Z")];
  const app = appDoSite("meu-bot-compartilhado-staging");
  assert.equal(primeiroAsset(lista, app.re).nome, "meu-bot-compartilhado-staging-1.4.0-staging.11-arm64.dmg");
  assert.equal(escolherWindows(lista, app.windows).versao, "1.4.0-staging.11");
  // Rascunho mais novo continua fora.
  assert.equal(primeiroAsset([{ ...rel(12, "2026-12-07T00:00:00Z"), draft: true }, ...lista], app.re).versao, "1.4.0-staging.11");
});

test("Windows do estável nunca fica sem arquivo: a estável mais nova, senão a anterior com Windows, senão o de teste (menos o semTeste)", async () => {
  const { appDoSite, downloadWindowsDoApp } = await import("../dist/release-github.js");
  const a = (name) => ({ name, browser_download_url: `https://x/${name}`, size: 1 });
  const lista = [
    { published_at: "2026-12-10T02:00:00Z", prerelease: true, assets: [a("meu-bot-staging-1.5.0-staging.3-x64-setup.exe")] },
    { published_at: "2026-12-09T23:32:44Z", assets: [a("meu-bot-1.4.0-arm64.dmg")] },
    { published_at: "2026-11-20T00:00:00Z", assets: [a("meu-bot-1.3.0-x64-setup.exe")] },
  ];
  const github = (latest, rel = lista) => { const pedidos = []; return { pedidos, buscar: async (u) => { pedidos.push(String(u)); return String(u).endsWith("/latest") ? latest : new Response(JSON.stringify(rel), { status: 200 }); } }; };
  const semExe = new Response(JSON.stringify({ assets: [a("meu-bot-1.4.0-arm64.dmg")] }), { status: 200 });
  // A estável mais nova sem Windows: a anterior que tem.
  assert.equal((await downloadWindowsDoApp(appDoSite("meu-bot"), github(semExe).buscar)).nome, "meu-bot-1.3.0-x64-setup.exe");
  // Nenhuma estável com Windows: o de teste, como era antes.
  const soTeste = [lista[0], lista[1]];
  assert.equal((await downloadWindowsDoApp(appDoSite("meu-bot"), github(new Response(JSON.stringify({ assets: [] }), { status: 200 }), soTeste).buscar)).nome, "meu-bot-staging-1.5.0-staging.3-x64-setup.exe");
  // Repositório ainda sem estável (latest 404): o mesmo caminho.
  assert.equal((await downloadWindowsDoApp(appDoSite("meu-bot"), github(new Response("{}", { status: 404 }), soTeste).buscar)).nome, "meu-bot-staging-1.5.0-staging.3-x64-setup.exe");
  // A estável com Windows: ela, sem ler a lista.
  const ok = github(new Response(JSON.stringify({ assets: [a("meu-bot-1.5.0-x64-setup.exe")] }), { status: 200 }));
  assert.equal((await downloadWindowsDoApp(appDoSite("meu-bot"), ok.buscar)).nome, "meu-bot-1.5.0-x64-setup.exe");
  assert.equal(ok.pedidos.length, 1);
  // GitHub fora: null, sem trocar a estável por outra coisa.
  const fora = github(new Response("{}", { status: 403 }));
  assert.equal(await downloadWindowsDoApp(appDoSite("meu-bot"), fora.buscar), null);
  assert.equal(fora.pedidos.length, 1);
  // O compartilhado nunca cai no de teste; a estável anterior com Windows vale.
  const ccc = [{ prerelease: true, assets: [a("meu-bot-compartilhado-staging-1.5.0-staging.3-x64-setup.exe")] }];
  assert.equal(await downloadWindowsDoApp(appDoSite("meu-bot-compartilhado"), github(new Response("{}", { status: 404 }), ccc).buscar), null);
  assert.equal((await downloadWindowsDoApp(appDoSite("meu-bot-compartilhado"), github(new Response("{}", { status: 404 }), [...ccc, { assets: [a("meu-bot-compartilhado-1.4.0-x64-setup.exe")] }]).buscar)).nome, "meu-bot-compartilhado-1.4.0-x64-setup.exe");
});
