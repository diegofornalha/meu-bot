import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const P = require("../../dist/main/modulos/modulos-pagina-core.js");
const core = require("../../dist/main/modulos/modulos-core.js");

const base = (pagina) => ({ produto: "meu-bot-finance", modulos: [{ id: "financas", versao: "1.0.0", pagina }] });

test("pagina no manifesto: opcional, validada, e uma página ruim derruba o manifesto com a frase", () => {
  assert.equal(core.parseManifesto(base(undefined)).modulos[0].pagina, null);
  assert.deepEqual(core.parseManifesto(base({ rotulo: "Finanças", porta: 8795 })).modulos[0].pagina, { rotulo: "Finanças", porta: 8795, caminho: "/" });
  assert.deepEqual(core.parseManifesto(base({ rotulo: "Finanças", porta: 8795, caminho: "/app/" })).modulos[0].pagina.caminho, "/app/");
  for (const ruim of [{ porta: 8795 }, { rotulo: "x", porta: 80 }, { rotulo: "x", porta: 70000 }, { rotulo: "x", porta: "8795" }, { rotulo: "x", porta: 8795, caminho: "app" }, { rotulo: "x", porta: 8795, caminho: "/../etc" }, { rotulo: "x", porta: 8795, caminho: "/a?b=1" }, { rotulo: "x", porta: 8795, caminho: "//evil.com" }, "x", []]) {
    assert.throws(() => core.parseManifesto(base(ruim)), /pagina/, JSON.stringify(ruim));
  }
});

test("partição e origem: uma partição por módulo e máquina; só a origem do forward passa", () => {
  assert.equal(P.particaoModulo("financas", "agente box"), "modulo-financas-agente_box");
  assert.notEqual(P.particaoModulo("financas", "a"), P.particaoModulo("financas", "b"));
  const o = P.origemForward(51234);
  assert.equal(P.urlPagina(51234, "/app/", "abc"), "http://127.0.0.1:51234/app/?token=abc");
  assert.equal(P.urlNaOrigem("http://127.0.0.1:51234/qualquer?x=1", o), true);
  for (const u of ["http://127.0.0.1:51235/", "https://127.0.0.1:51234/", "http://localhost:51234/", "http://127.0.0.1:51234@evil.com/", "javascript:alert(1)", "file:///etc/passwd", "lixo"]) assert.equal(P.urlNaOrigem(u, o), false, u);
});

test("status da página: lê token e se o serviço responde; token fora do formato vira null", () => {
  const t = "a".repeat(48);
  assert.deepEqual(P.parsePaginaStatus(`motd\npagina token=${t} rodando=1 ligado=1\n`), { token: t, rodando: true, ligado: true });
  assert.deepEqual(P.parsePaginaStatus("pagina token=- rodando=0 ligado=0"), { token: null, rodando: false, ligado: false });
  assert.deepEqual(P.parsePaginaStatus("pagina token=curto rodando=1 ligado=1"), { token: null, rodando: true, ligado: true });
  assert.equal(P.parsePaginaStatus("nada"), null);
  assert.throws(() => P.paginaStatusSh("../x", 8795));
  assert.throws(() => P.paginaStatusSh("financas", 80));
  assert.throws(() => P.tokenSh("Fin"));
});

test("token na máquina: criado uma vez, 0600, exportado ao instalador; o status o lê e vê a porta no ar", async () => {
  const HOME = mkdtempSync(join(tmpdir(), "pagina-"));
  const env = { ...process.env, HOME };
  const run = (sh) => spawnSync("bash", ["-c", sh], { env, encoding: "utf8" });
  const a = run(`${P.tokenSh("financas")} && echo "arq=$MODULO_PAGINA_TOKEN"`);
  assert.equal(a.status, 0, a.stderr);
  const arq = join(HOME, ".local/share/meu-bot/modulos/financas/pagina.token");
  assert.equal(a.stdout.trim(), `arq=${arq}`);
  const tok = readFileSync(arq, "utf8");
  assert.match(tok, /^[A-Za-z0-9]{48}$/);
  assert.equal(statSync(arq).mode & 0o777, 0o600);
  run(P.tokenSh("financas"));
  assert.equal(readFileSync(arq, "utf8"), tok, "religar não troca o token");
  const srv = createServer().listen(0, "127.0.0.1");
  await new Promise((r) => srv.once("listening", r));
  const porta = srv.address().port;
  try {
    const st = P.parsePaginaStatus(run(P.paginaStatusSh("financas", porta < 1024 ? 1024 : porta)).stdout);
    assert.deepEqual(st, { token: tok, rodando: true, ligado: false }, "sem o arquivo ligado");
  } finally { srv.close(); }
  const parado = P.parsePaginaStatus(run(P.paginaStatusSh("financas", porta)).stdout);
  assert.equal(parado.rodando, false);
  run(`touch "$HOME/.local/share/meu-bot/modulos/financas/ligado"`);
  assert.equal(P.parsePaginaStatus(run(P.paginaStatusSh("financas", porta)).stdout).ligado, true, "o status lê o arquivo ligado");
});

test("ações da página: só /__meu-bot/acao na origem do forward, só chat com texto; o resto é recusado", () => {
  const o = P.origemForward(51234);
  assert.deepEqual(P.lerAcao(`${o}/__meu-bot/acao?acao=chat&texto=quanto%20gastei%3F`, o), { acao: "chat", texto: "quanto gastei?" });
  assert.equal(P.lerAcao(`${o}/__meu-bot/acao?acao=chat&texto=${"a".repeat(1300)}`, o).texto.length, 1300, "o pedido de um botão de módulo (até uns 1.300) chega inteiro");
  assert.equal(P.TEXTO_DO_CHAT_MAX, 4000); assert.equal(P.lerAcao(`${o}/__meu-bot/acao?acao=chat&texto=${"a".repeat(5000)}`, o).texto.length, 4000, "corta em 4000");
  assert.equal(P.lerAcao(`${o}/__meu-bot/acao?acao=chat&texto=a%0Ab`, o).texto, "a b", "sem quebra de linha nem controle");
  for (const u of [`${o}/__meu-bot/acao?acao=chat&texto=`, `${o}/__meu-bot/acao?acao=enviar&texto=x`, `${o}/__meu-bot/acao?acao=planilha&link=x`, `${o}/outra?acao=chat&texto=x`, `http://127.0.0.1:9/__meu-bot/acao?acao=chat&texto=x`, `https://evil.com/__meu-bot/acao?acao=chat&texto=x`, "lixo"]) assert.equal(P.lerAcao(u, o), null, u);
});

test("ação pasta: só pasta que existe dentro da pasta pessoal; nada oculto, com extensão ou por atalho para fora", () => {
  const o = P.origemForward(51234), url = (c) => `${o}/__meu-bot/acao?acao=pasta&caminho=${encodeURIComponent(c)}`;
  assert.deepEqual(P.lerAcao(url("~/Desktop/vídeos"), o), { acao: "pasta", caminho: "~/Desktop/vídeos" });
  for (const c of ["", "~", "~/", "/etc", "Desktop", "~/a\nb", "file:///etc", `~/${"a".repeat(401)}`]) assert.equal(P.lerAcao(url(c), o), null, c);
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "pasta-"))), casa = path.join(base, "casa");
  try {
    for (const d of ["vídeos/textos", ".ssh", "Jogo.app/Contents", "real"]) fs.mkdirSync(path.join(casa, d), { recursive: true });
    fs.mkdirSync(path.join(base, "fora")); fs.writeFileSync(path.join(casa, "arquivo"), "");
    fs.symlinkSync(path.join(base, "fora"), path.join(casa, "atalho")); fs.symlinkSync(path.join(casa, "Jogo.app"), path.join(casa, "disfarce")); fs.symlinkSync(path.join(casa, "real"), path.join(casa, "motor"));
    assert.equal(P.pastaParaAbrir("~/vídeos/textos", casa), path.join(casa, "vídeos/textos"));
    assert.equal(P.pastaParaAbrir("~/motor", casa), path.join(casa, "real"), "atalho para dentro vale");
    for (const c of ["~/.", "~/..", "~/../fora", "~/.ssh", "~/Jogo.app", "~/Jogo.app/Contents", "~/disfarce", "~/atalho", "~/arquivo", "~/nada"]) assert.equal(P.pastaParaAbrir(c, casa), null, c);
    // o pedido: abre; a pasta que não abre vira aviso para a pessoa (não um clique sem resposta); clique repetido é ignorado
    assert.deepEqual(P.pedidoDePasta("~/vídeos/textos", casa, 5000), { fazer: "abrir", pasta: path.join(casa, "vídeos/textos") });
    for (const c of ["~/nada", "~/.ssh", "~/atalho", "~/Jogo.app"]) assert.deepEqual(P.pedidoDePasta(c, casa, 5000), { fazer: "avisar" }, c);
    assert.deepEqual(P.pedidoDePasta("~/vídeos/textos", casa, P.PASTA_INTERVALO_MS - 1), { fazer: "ignorar" });
    assert.deepEqual(P.pedidoDePasta("~/nada", casa, 0), { fazer: "ignorar" }, "a recusa repetida também não vira uma fila de avisos");
    assert.deepEqual(P.pedidoDePasta("~/nada", casa, P.PASTA_INTERVALO_MS), { fazer: "avisar" });
    assert.ok(P.AVISO_PASTA.titulo !== "" && P.AVISO_PASTA.texto !== "");
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test("ação áudio: só mp3 que existe dentro da pasta pessoal; nada oculto, de outro tipo, vazio, grande demais ou por atalho para fora", async () => {
  const o = P.origemForward(51234), url = (c, mais = "") => `${o}/__meu-bot/acao?acao=audio&caminho=${encodeURIComponent(c)}${mais}`;
  assert.deepEqual(P.lerAcao(url("~/vídeos/2-audios/005_antes.mp3", `&titulo=${encodeURIComponent("v005 · Antes\nde Mosias")}&texto=${encodeURIComponent("Ouvi e aprovo o mp3 do v005.")}`), o),
    { acao: "audio", caminho: "~/vídeos/2-audios/005_antes.mp3", titulo: "v005 · Antes de Mosias", texto: "Ouvi e aprovo o mp3 do v005.", ref: "" });
  assert.deepEqual(P.lerAcao(url("~/a.MP3"), o), { acao: "audio", caminho: "~/a.MP3", titulo: "", texto: "", ref: "" }, "sem título nem pedido: a caixa só toca");
  assert.equal(P.lerAcao(url("~/a.mp3", "&ref=v005"), o).ref, "v005");
  for (const r of ["a b", "x\"y", "<b>", "a".repeat(61), "v005;alert(1)"]) assert.equal(P.lerAcao(url("~/a.mp3", `&ref=${encodeURIComponent(r)}`), o).ref, "", r);
  assert.equal(P.lerAcao(url("~/a.mp3", `&titulo=${"t".repeat(300)}&texto=${"x".repeat(P.TEXTO_DO_CHAT_MAX + 50)}`), o).titulo.length, 200);
  assert.equal(P.lerAcao(url("~/a.mp3", `&texto=${"x".repeat(P.TEXTO_DO_CHAT_MAX + 50)}`), o).texto.length, P.TEXTO_DO_CHAT_MAX);
  for (const c of ["", "~", "~/", "~/a.mp4", "~/a.mp3.sh", "~/pasta", "/etc/a.mp3", "a.mp3", "~/a\nb.mp3", "file:///etc/a.mp3", `~/${"a".repeat(400)}.mp3`]) assert.equal(P.lerAcao(url(c), o), null, c);
  assert.equal(P.lerAcao(url("~/a.mp3").replace(o, "http://127.0.0.1:1"), o), null, "de outra origem não vale");
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "audio-"))), casa = path.join(base, "casa");
  try {
    for (const d of ["vídeos/2-audios", ".ssh", "pasta.mp3", "real"]) fs.mkdirSync(path.join(casa, d), { recursive: true });
    fs.mkdirSync(path.join(base, "fora"));
    fs.writeFileSync(path.join(casa, "vídeos/2-audios/005_antes.mp3"), "som"); fs.writeFileSync(path.join(casa, "real/voz.MP3"), "outro som");
    fs.writeFileSync(path.join(casa, "vazio.mp3"), ""); fs.writeFileSync(path.join(casa, ".ssh/chave.mp3"), "x"); fs.writeFileSync(path.join(casa, "segredo.txt"), "x"); fs.writeFileSync(path.join(base, "fora/de-fora.mp3"), "x");
    fs.symlinkSync(path.join(casa, "segredo.txt"), path.join(casa, "disfarce.mp3")); fs.symlinkSync(path.join(base, "fora/de-fora.mp3"), path.join(casa, "atalho.mp3")); fs.symlinkSync(path.join(casa, "real"), path.join(casa, "motor"));
    const grande = path.join(casa, "grande.mp3"); fs.closeSync(fs.openSync(grande, "w")); fs.truncateSync(grande, P.AUDIO_MAX_BYTES + 1);
    const pedido = P.audioParaTocar("~/vídeos/2-audios/005_antes.mp3", casa);
    assert.ok(pedido instanceof Promise, "a leitura não prende o processo principal");
    const som = await pedido;
    assert.equal(som.nome, "005_antes.mp3"); assert.equal(Buffer.from(som.dados).toString(), "som");
    assert.equal((await P.audioParaTocar("~/motor/voz.MP3", casa)).nome, "voz.MP3", "atalho para dentro vale");
    const limite = path.join(casa, "no-limite.mp3"); fs.closeSync(fs.openSync(limite, "w")); fs.truncateSync(limite, P.AUDIO_MAX_BYTES);
    assert.equal((await P.audioParaTocar("~/no-limite.mp3", casa)).dados.length, P.AUDIO_MAX_BYTES, "no limite ainda toca");
    assert.ok(P.AUDIO_MAX_BYTES <= 20 * 1024 * 1024);
    for (const c of ["~/.", "~/..", "~/../fora/de-fora.mp3", "~/.ssh/chave.mp3", "~/segredo.txt", "~/disfarce.mp3", "~/atalho.mp3", "~/pasta.mp3", "~/vazio.mp3", "~/grande.mp3", "~/nada.mp3"]) assert.equal(await P.audioParaTocar(c, casa), null, c);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test("ação planilha: link, aba e tipo validados; a resposta do módulo vira texto puro cortado", () => {
  const o = P.origemForward(51234);
  const L = encodeURIComponent("https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz123/edit");
  assert.deepEqual(P.lerAcao(`${o}/__meu-bot/acao?acao=planilha&link=${L}&aba=Vendas&tipo=venda`, o), { acao: "planilha", link: decodeURIComponent(L), aba: "Vendas", tipo: "venda" });
  assert.equal(P.lerAcao(`${o}/__meu-bot/acao?acao=planilha&link=${L}&tipo=VENDA`, o), null, "tipo fora do formato");
  assert.equal(P.lerAcao(`${o}/__meu-bot/acao?acao=planilha&link=&tipo=venda`, o), null, "sem link");
  assert.equal(P.lerAcao(`http://127.0.0.1:9/__meu-bot/acao?acao=planilha&link=${L}&tipo=venda`, o), null, "outra origem");
  assert.deepEqual(P.lerRespostaPlanilha({ mensagem: " ok ", linhas: ["a", 3, "b"], podeImportar: true }), { mensagem: "ok", linhas: ["a", "b"], podeImportar: true });
  assert.equal(P.lerRespostaPlanilha({ mensagem: "x".repeat(900) }).mensagem.length, 600);
  assert.equal(P.lerRespostaPlanilha({ mensagem: "x", podeImportar: "sim" }).podeImportar, false);
  for (const ruim of [null, "texto", {}, { mensagem: "" }, { mensagem: 3 }]) assert.equal(P.lerRespostaPlanilha(ruim), null, JSON.stringify(ruim));
});

test("idDaPlanilha: o link do Google Sheets ou o id colado; o resto não é planilha", () => {
  const { idDaPlanilha } = require("../../dist/main/google/planilha-core.js");
  const id = "1AbC_dEf-GhIjKlMnOpQrStUvWxYz0123456789";
  assert.equal(idDaPlanilha(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=0`), id);
  assert.equal(idDaPlanilha(`  https://docs.google.com/spreadsheets/d/${id}  `), id, "espaços em volta saem");
  assert.equal(idDaPlanilha(id), id, "o id colado puro vale");
  for (const ruim of ["", "planilha de vendas", "https://docs.google.com/document/d/abc", "https://docs.google.com/spreadsheets/d/curto/edit", "https://exemplo.com/planilha", "id com espaço 1234567890123456789012345"]) assert.equal(idDaPlanilha(ruim), null, ruim);
});

test("auditoria: a prévia da planilha e a importação têm cada uma o seu texto", () => {
  const { textoDaLinha } = require("../../dist/main/auditoria/auditoria-core.js");
  assert.equal(textoDaLinha({ acao: "modulo.planilha-previa", alvo: "financas", detalhe: "" }), "leu uma planilha do Google para a prévia do módulo financas");
  assert.equal(textoDaLinha({ acao: "modulo.planilha", alvo: "financas", detalhe: "" }), "importou uma planilha do Google no módulo financas");
});

test("fraseSemRespostaDoModulo: tempo esgotado, redirecionamento barrado e sem conexão dizem coisas diferentes (com o fetch de verdade)", async () => {
  const http = require("node:http");
  const srv = http.createServer((req, res) => { if (req.url === "/redir") { res.writeHead(302, { location: "http://127.0.0.1:1/x" }); res.end(); } /* /lento nunca responde */ });
  const porta = await new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv.address().port)));
  const erroDe = async (url, ms) => { try { await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(ms) }); return null; } catch (e) { return e; } };
  try {
    assert.match(P.fraseSemRespostaDoModulo(await erroDe(`http://127.0.0.1:${porta}/redir`, 2000)), /tentou redirecionar/);
    assert.match(P.fraseSemRespostaDoModulo(await erroDe(`http://127.0.0.1:${porta}/lento`, 200)), /demorou mais de 60 s/);
  } finally { srv.closeAllConnections(); await new Promise((ok) => srv.close(ok)); }
  // Sem conexão: o erro é montado à mão (é o que o fetch lança com a porta fechada). Conectar de verdade numa porta
  // recém-liberada falharia de vez em quando: o sistema pode entregá-la a outro teste que roda ao mesmo tempo.
  assert.match(P.fraseSemRespostaDoModulo(new TypeError("fetch failed", { cause: Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:9"), { code: "ECONNREFUSED" }) })), /não respondeu \(o serviço parou ou o túnel caiu\)/);
  assert.match(P.fraseSemRespostaDoModulo("qualquer coisa"), /não respondeu/);
});

// garantirPaginaNoAr: o que abrir a página faz quando o serviço do módulo parou (religa só o que está ligado).
const TOK = "a".repeat(40);
function io(estados, religar = { ok: true, log: ["✓ ligado"] }) {
  const fila = [...estados];
  const chamadas = { religar: 0, esperas: 0 };
  return { chamadas, io: {
    ler: async () => (fila.length > 1 ? fila.shift() : fila[0]),
    religar: async () => { chamadas.religar++; return religar; },
    esperar: async () => { chamadas.esperas++; },
  } };
}

test("página no ar: abre sem religar", async () => {
  const x = io([{ token: TOK, rodando: true, ligado: true }]);
  assert.equal((await P.garantirPaginaNoAr("Vídeo", x.io)).token, TOK);
  assert.equal(x.chamadas.religar, 0);
});

test("parada e desligada pela pessoa: não religa, pede para ligar", async () => {
  const x = io([{ token: TOK, rodando: false, ligado: false }]);
  await assert.rejects(P.garantirPaginaNoAr("Vídeo", x.io), /Vídeo está desligado: ligue o módulo/);
  assert.equal(x.chamadas.religar, 0, "desligado de propósito nunca volta sozinho");
});

test("parada e ligada: religa e abre quando a porta sobe", async () => {
  const x = io([{ token: TOK, rodando: false, ligado: true }, { token: TOK, rodando: false, ligado: true }, { token: TOK, rodando: true, ligado: true }]);
  assert.equal((await P.garantirPaginaNoAr("Vídeo", x.io)).rodando, true);
  assert.deepEqual(x.chamadas, { religar: 1, esperas: 2 });
});

test("o religar falha: erro com a última linha do log", async () => {
  const x = io([{ token: TOK, rodando: false, ligado: true }], { ok: false, log: ["instalando", "npm: sem rede"] });
  await assert.rejects(P.garantirPaginaNoAr("Vídeo", x.io), /não consegui religar: npm: sem rede/);
});

test("religou mas a porta não sobe: desiste depois das tentativas", async () => {
  const x = io([{ token: TOK, rodando: false, ligado: true }]);
  await assert.rejects(P.garantirPaginaNoAr("Vídeo", x.io, 3), /ainda não respondeu/);
  assert.deepEqual(x.chamadas, { religar: 1, esperas: 3 });
});

test("sem token: a frase antiga, sem religar", async () => {
  const x = io([{ token: null, rodando: false, ligado: true }]);
  await assert.rejects(P.garantirPaginaNoAr("Vídeo", x.io), /chave de acesso/);
  assert.equal(x.chamadas.religar, 0);
});

test("ação aba: só um caminho da própria página, com título, e nunca a ponte das ações", () => {
  const o = "http://127.0.0.1:8884";
  const url = (caminho, titulo = "Temas") => `${o}/__meu-bot/acao?acao=aba&caminho=${encodeURIComponent(caminho)}&titulo=${encodeURIComponent(titulo)}`;
  assert.deepEqual(P.lerAcao(url("/temas"), o), { acao: "aba", caminho: "/temas", titulo: "Temas" });
  assert.deepEqual(P.lerAcao(url("/etapas/tema_v2.html", "  Temas\ndos vídeos  "), o), { acao: "aba", caminho: "/etapas/tema_v2.html", titulo: "Temas dos vídeos" });
  assert.equal(P.lerAcao(url("/temas", "t".repeat(90)), o).titulo.length, 40, "o título da aba não passa de 40");
  assert.deepEqual(P.lerAcao(url("/"), o), { acao: "aba", caminho: "/", titulo: "Temas" }, "a tela inicial também é um caminho da página");
  for (const c of ["", "temas", "//outro.exemplo/temas", "/a//b", "/../etc", "/a/../b", "/temas?x=1", "/temas#a", "/__meu-bot/acao", "/__meu-bot", "http://outro.exemplo/", "/a b", `/${"a".repeat(201)}`]) {
    assert.equal(P.lerAcao(url(c), o), null, c);
    assert.equal(P.caminhoDeAba(c), false, c);
  }
  assert.equal(P.lerAcao(url("/temas", ""), o), null, "sem título não abre");
  assert.equal(P.lerAcao(url("/temas").replace(o, "http://127.0.0.1:9"), o), null, "de outra origem não vale");
  assert.match(P.MARCA_DE_ABAS, /^MeuBotAbas\/\d+$/);
});

test("ação aba: o main marca o user-agent da página, limita a uma por segundo e a tela abre na origem de quem pediu", () => {
  const janelas = readFileSync(new URL("../../src/main/app/windows.ts", import.meta.url), "utf8");
  assert.match(janelas, /params\["useragent"\] = `\$\{win\.webContents\.getUserAgent\(\)\} \$\{MARCA_DE_ABAS\}`/);
  assert.match(janelas, /a\?\.acao === "aba"[\s\S]{0,400}Date\.now\(\) - \(ultimaAba\.get\(pag\) \?\? 0\) >= 1000/, "uma por segundo, por página de módulo");
  assert.match(janelas, /abrir aba \$\{a\.caminho\} \$\{cabe \? "ok" : "ignorado \(uma por segundo\)"\}/, "o pedido descartado fica no log");
  const pagina = readFileSync(new URL("../../src/renderer/modulos/modulos-page.ts", import.meta.url), "utf8");
  const abrir = pagina.slice(pagina.indexOf("function abrirAba("), pagina.indexOf("deps.openPage(p.page);", pagina.indexOf("function abrirAba(")));
  assert.match(abrir, /new URL\(a\.caminho, mae\.origem\); if \(u\.origin !== mae\.origem\) return "sem-pagina";/, "o caminho é resolvido na origem da página que pediu");
  assert.match(abrir, />= ABAS_POR_MODULO\) return "limite";/, "há limite de abas por módulo");
  const janela = readFileSync(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8");
  assert.match(janela, /r === "limite"\) showTextToast\("Abas demais", `Feche uma das abas de \$\{a\.rotulo\} para abrir outra\.`\)/, "a aba que passa do limite vira aviso na janela");
  assert.match(janela, /r === "sem-pagina"\) showTextToast\("A aba não abriu"/, "a aba sem a página do módulo aberta também avisa");
  assert.match(abrir, /p\.origem !== mae\.origem \|\| p\.caminho !== a\.caminho/, "outro caminho com o mesmo id recarrega a aba");
  assert.match(abrir, /telaDoModulo\(mae\.particao, src,/, "a aba usa a partição da página que pediu");
  assert.match(abrir, /referenciaDe\(mae\.modulo, caixa\)/, "a aba nova tem o ID dela");
  assert.match(abrir, /tituloDaAba\(a\.titulo, mae\.modulo\.pagina\?\.rotulo \?\? mae\.modulo\.rotulo\)/, "o nome da aba leva o rótulo da página de onde ela saiu");
});
