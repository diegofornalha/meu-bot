import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

// Anexos na conversa (add-on meu-bot-anexos): main, janela e backend da máquina.
const core = require("../../dist/main/conversa/anexos-core.js");
const { planContext, toWire, caminhosDosAnexos } = require("../../dist/main/conversa/context.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const { BACKEND_RUNTIME_FILES } = await import("../../dist/main/maquina/backend-bundle-core.js").catch(() => require("../../dist/main/maquina/backend-bundle-core.js"));
const janela = await import("../../dist/renderer/lib/anexos-core.js");
const backend = require("../../backend-colima/anexos.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

test("o add-on existe no app e na cópia do backend, sem módulos e com licença", () => {
  const a = ADDONS.find((x) => x.nome === "meu-bot-anexos");
  assert.ok(a);
  assert.equal(a.modulos, false);
  assert.equal(a.semLicenca, false);
  assert.equal(core.ADDON_ANEXOS, "meu-bot-anexos");
  assert.match(ler("backend-colima/licenca.js"), /'meu-bot-anexos'/);
});

test("o pedido do renderer: caminhos absolutos, sem repetir, até 10; o resto é recusa", () => {
  assert.deepEqual(core.caminhosDoPedido(undefined), []);
  assert.deepEqual(core.caminhosDoPedido(null), []);
  assert.deepEqual(core.caminhosDoPedido(["/a/b.png", "/a/b.png", "C:\\Users\\x\\y.pdf"]), ["/a/b.png", "C:\\Users\\x\\y.pdf"]);
  assert.throws(() => core.caminhosDoPedido("/a"), /inválidos/);
  assert.throws(() => core.caminhosDoPedido(["relativo.png"]), /absoluto/);
  assert.throws(() => core.caminhosDoPedido(["/a\0b"]), /absoluto/);
  assert.throws(() => core.caminhosDoPedido(Array.from({ length: 11 }, (_, i) => `/f${i}`)), /no máximo 10/);
});

test("nome seguro na máquina: sem acento, espaço nem aspas, com a extensão", () => {
  assert.equal(core.nomeNaMaquina("Relatório final (v2).pdf"), "Relatorio_final_v2_.pdf");
  assert.equal(core.nomeNaMaquina("foto 1.PNG"), "foto_1.PNG");
  assert.equal(core.nomeNaMaquina("$(rm -rf ~)`x`.txt"), "rm_-rf_x_.txt");
  assert.equal(core.nomeNaMaquina("..."), "arquivo");
  assert.equal(core.nomeNaMaquina("ééé"), "eee");
  const longo = core.nomeNaMaquina(`${"a".repeat(300)}.jpeg`);
  assert.equal(longo.length, 100);
  assert.ok(longo.endsWith(".jpeg"));
  assert.deepEqual(core.nomesSemRepetir(["a.png", "a.png", "b", "a.png", "b"]), ["a.png", "a-2.png", "b", "a-3.png", "b-2"]);
  assert.equal(core.nomeDoCaminho("/Users/x/foto.png"), "foto.png");
  assert.equal(core.nomeDoCaminho("C:\\Users\\x\\nota.txt"), "nota.txt");
});

test("a pasta do lote na máquina e o script que a prepara e varre as velhas", () => {
  const pasta = core.pastaDoLote("2026-12-19T02-05-00-000Z-3", "abc123");
  assert.equal(pasta, ".local/share/meu-bot/anexos/2026-12-19T02-05-00-000Z-3/abc123");
  assert.equal(core.pastaDoLote("../../etc", "x;y"), ".local/share/meu-bot/anexos/______etc/xy");
  const s = core.scriptDoLote(pasta);
  assert.match(s, /mkdir -p "\$HOME\/\.local\/share\/meu-bot\/anexos\/2026/);
  assert.match(s, /-mtime \+7 -exec rm -rf/);
  assert.equal(core.homeDoLote("lixo\nHOME=/home/pessoa\n"), "/home/pessoa");
  assert.equal(core.homeDoLote("mkdir: falhou"), null);
});

test("o script do lote roda de verdade: cria a pasta, apaga lote velho e devolve o home", async () => {
  const { execFileSync } = await import("node:child_process");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "anexos-"));
  const velho = path.join(home, ".local/share/meu-bot/anexos/conv/velho");
  fs.mkdirSync(velho, { recursive: true });
  const dias = new Date(Date.now() - 9 * 24 * 3600 * 1000);
  fs.utimesSync(velho, dias, dias);
  const out = execFileSync("/bin/bash", ["-c", core.scriptDoLote(core.pastaDoLote("conv", "novo"))], { env: { ...process.env, HOME: home }, encoding: "utf8" });
  assert.equal(core.homeDoLote(out), home);
  assert.ok(fs.existsSync(path.join(home, ".local/share/meu-bot/anexos/conv/novo")));
  assert.ok(!fs.existsSync(velho));
  fs.rmSync(home, { recursive: true, force: true });
});

test("no fio para o backend, o pedido de leitura e um caminho por linha vão no fim do texto", () => {
  const anexos = [{ nome: "a.png", caminho: "/home/p/.local/share/meu-bot/anexos/c/l/a.png" }, { nome: "b c.pdf", caminho: "/Users/x/b c.pdf" }];
  assert.equal(core.blocoDosAnexos([]), "");
  const [m] = toWire([{ role: "user", content: "o que é isso?", anexos }]);
  assert.match(m.content, /^o que é isso\?\n\n\[Arquivos anexados pela pessoa\. Leia cada um com a ferramenta Read antes de responder:\]\n- \/home\/p\/.*a\.png\n- \/Users\/x\/b c\.pdf$/);
  // Só o anexo, sem texto: o bloco sozinho; e a nota do app continua na frente.
  assert.match(toWire([{ role: "user", content: "", anexos }])[0].content, /^\[Arquivos anexados/);
  assert.match(toWire([{ role: "user", content: "oi", note: "NOTA", anexos }])[0].content, /^NOTA\n\noi\n\n\[Arquivos/);
  assert.equal(toWire([{ role: "user", content: "sem anexo" }])[0].content, "sem anexo");
  // O plano de contexto leva os anexos guardados na mensagem, e os caminhos vão à parte para o backend, sem repetir.
  const plan = planContext([{ role: "user", content: "x", anexos }, { role: "assistant", content: "ok" }, { role: "user", content: "de novo", anexos: [anexos[0]] }], undefined, 100_000);
  assert.deepEqual(caminhosDosAnexos(plan.outgoing), anexos.map((a) => a.caminho));
});

test("anexos lidos do disco: só os que têm nome e caminho", () => {
  assert.deepEqual(core.anexosGuardados([{ nome: "a", caminho: "/a" }, { nome: "b" }, null, "x", { nome: 1, caminho: "/c" }]), [{ nome: "a", caminho: "/a" }]);
  assert.deepEqual(core.anexosGuardados(undefined), []);
});

test("janela: juntar sem repetir, até 10, cada um até 30 MB, com o motivo de quem ficou de fora", () => {
  const f = (n, bytes = 10) => ({ caminho: `/${n}`, nome: n, bytes });
  let r = janela.juntarAnexos([f("a")], [f("a"), f("b")]);
  assert.deepEqual(r.lista.map((x) => x.nome), ["a", "b"]);
  assert.equal(r.recusa, null);
  r = janela.juntarAnexos([], [f("grande", 31 * 1024 * 1024), f("ok")]);
  assert.deepEqual(r.lista.map((x) => x.nome), ["ok"]);
  assert.match(r.recusa, /grande tem mais de 30 MB/);
  r = janela.juntarAnexos(Array.from({ length: 9 }, (_, i) => f(`x${i}`)), [f("y"), f("z"), f("w")]);
  assert.equal(r.lista.length, 10);
  assert.match(r.recusa, /2 ficaram de fora/);
  assert.equal(janela.juntarAnexos([], [{ caminho: "", nome: "sem", bytes: 1 }]).lista.length, 0);
});

const E = (o) => ({ liberado: false, ligado: false, incluido: false, logado: true, aVenda: null, ...o });
const VENDA = { rotulo: "Anexos na conversa", centavos: 9700, slug: "anexos" };

test("janela: tamanho no chip e quando pode enviar", () => {
  assert.equal(janela.rotuloDoTamanho(820), "820 B");
  assert.equal(janela.rotuloDoTamanho(340 * 1024), "340 KB");
  assert.equal(janela.rotuloDoTamanho(1.25 * 1024 * 1024), "1,3 MB");
  assert.equal(janela.rotuloDoTamanho(12.4 * 1024 * 1024), "12 MB");
  assert.equal(janela.podeEnviar("  ", 0), false);
  assert.equal(janela.podeEnviar("  ", 1), true);
  assert.equal(janela.podeEnviar("oi", 0), true);
});

test("janela: o clipe só existe comprado e ligado; o arquivo solto vira chip, pede para ligar ou mostra a oferta", () => {
  assert.equal(janela.clipeVisivel(null), false);
  assert.equal(janela.clipeVisivel(E({})), false, "sem o adicional: a caixa como antes");
  assert.equal(janela.clipeVisivel(E({ liberado: true })), false, "comprado e desligado");
  assert.equal(janela.clipeVisivel(E({ liberado: true, ligado: true })), true);
  assert.equal(janela.vistaDoSoltar(null), "lendo");
  assert.equal(janela.vistaDoSoltar(E({ aVenda: VENDA })), "oferta", "arrastar deixou de ser de graça");
  assert.equal(janela.vistaDoSoltar(E({ liberado: true })), "ligar");
  assert.equal(janela.vistaDoSoltar(E({ liberado: true, ligado: true })), "anexar");
  const o = janela.avisoDoSoltar(E({ aVenda: VENDA }), "oferta");
  assert.equal(o.titulo, "Anexos na conversa · R$ 97/mês");
  assert.match(o.texto, /R\$ 97 por mês/);
  assert.equal(o.botao, "Abrir Módulos");
  assert.match(janela.avisoDoSoltar(E({ liberado: true }), "ligar").texto, /Ligue em Módulos/);
});

test("Módulos: o cartão dos anexos assina sem a compra e liga e desliga com ela", () => {
  const venda = janela.cartaoAnexos(E({ aVenda: VENDA }));
  assert.equal(venda.selo.texto, "R$ 97/mês");
  assert.deepEqual(venda.acoes.map((a) => [a.acao, a.rotulo]), [["assinar", "Assinar · R$ 97/mês"], ["conferir", "Já assinei: conferir"]]);
  assert.equal(venda.caminho, "/account/marketplace/anexos");
  assert.deepEqual(janela.cartaoAnexos(E({})).acoes.map((a) => a.acao), ["marketplace", "conferir"], "sem preço no catálogo: o Marketplace");
  assert.deepEqual(janela.cartaoAnexos(E({ logado: false, aVenda: VENDA })).acoes.map((a) => a.acao), ["marketplace"]);
  const desl = janela.cartaoAnexos(E({ liberado: true }));
  assert.deepEqual([desl.selo.texto, desl.acoes.map((a) => a.acao)], ["Desligado", ["ligar"]]);
  const lig = janela.cartaoAnexos(E({ liberado: true, ligado: true }));
  assert.deepEqual([lig.selo.texto, lig.selo.classe, lig.acoes.map((a) => a.acao)], ["Ligado", "pill-on", ["desligar"]]);
  assert.match(janela.cartaoAnexos(E({ liberado: true, ligado: true, incluido: true })).linha, /super admin/);
});

test("main: ligado é a escolha da pessoa; sem escolha, só o super admin nasce ligado", () => {
  assert.equal(core.anexosLigados(null, false), false, "quem compra liga");
  assert.equal(core.anexosLigados(null, true), true, "super admin: incluído e ligado");
  assert.equal(core.anexosLigados(false, true), false, "o super admin pode desligar");
  assert.equal(core.anexosLigados(true, false), true);
  const { normalizeSettings } = require("../../dist/main/app/settings-normalize.js");
  assert.equal(normalizeSettings({}).anexos, null);
  assert.equal(normalizeSettings({ anexos: true }).anexos, true);
  assert.equal(normalizeSettings({ anexos: false }).anexos, false);
  assert.equal(normalizeSettings({ anexos: "sim" }).anexos, null);
});

test("Módulos: o bloco Adicionais aparece também no app de um produto só (o Compartilhado)", () => {
  const pg = ler("src/renderer/modulos/modulos-page.ts");
  assert.equal((pg.match(/const adicionais = blocoAdicionais\(\); if \(adicionais !== null\) panel\.append\(adicionais\);/g) ?? []).length, 2, "com e sem produtos de módulos, fora da condição do Já incluído");
  assert.match(pg, /deps\.anexos === null \? null : novoAdicional\("Anexos na conversa"/, "o cartão dos anexos sai de deps.anexos");
  assert.match(ler("src/renderer/renderer.ts"), /anexos: !caps\.chat \? null : \{/);
  assert.doesNotMatch(ler("src/renderer/renderer.ts"), /ligarSoltarCaminho/, "o caminho escrito de graça acabou");
});

test("backend: uma regra Read por arquivo que existe, com o caminho absoluto e os padrões escapados", () => {
  const existe = (c) => !c.includes("sumiu");
  assert.deepEqual(backend.regrasDosAnexos(["/home/p/a b.png", "/home/p/a b.png", "relativo", "/home/p/sumiu.png", "/x/../etc/passwd", 3, "/home/p/[1]*.txt"], existe),
    ["Read(//home/p/a b.png)", "Read(//home/p/\\[1\\]\\*.txt)"]);
  // Parênteses ("Captura de Tela (1).png") vão escapados; um ")" seguido de espaço cortaria o --allowedTools: o espaço vira "?".
  assert.deepEqual(backend.regrasDosAnexos(["/h/Captura de Tela (1).png", "/h/foto (2) final.jpg"], existe),
    ["Read(//h/Captura de Tela \\(1\\).png)", "Read(//h/foto \\(2\\)?final.jpg)"]);
  assert.deepEqual(backend.regrasDosAnexos(undefined), []);
  assert.equal(backend.regrasDosAnexos(Array.from({ length: 15 }, (_, i) => `/f${i}`), () => true).length, backend.ANEXOS_MAX);
  // Sem `existe` injetado, confere o disco: arquivo sim, pasta não.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anexos-b-"));
  fs.writeFileSync(path.join(dir, "f.txt"), "x");
  assert.deepEqual(backend.regrasDosAnexos([path.join(dir, "f.txt"), dir]), [`Read(/${path.join(dir, "f.txt")})`]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("backend: o server.js passa as regras ao claude e o anexos.js vai no pacote", () => {
  const src = ler("backend-colima/server.js");
  assert.match(src, /const leituras = regrasDosAnexos\(body\.x_meu_bot_anexos\);/);
  assert.match(src, /args\.push\('--allowedTools', \.\.\.leituras\)/);
  assert.ok(BACKEND_RUNTIME_FILES.includes("anexos.js"));
});

test("a caixa tem o clipe ao lado do Novo, com nome para leitor de tela, e a faixa dos chips em cima do campo", () => {
  const html = ler("src/renderer/index.html");
  const caixa = /<footer class="composer">([\s\S]*?)<\/footer>/.exec(html)[1];
  const ordem = ['id="anexos-faixa"', 'id="input"', 'id="btn-attach"', 'id="btn-new"', 'id="btn-send"'].map((t) => caixa.indexOf(t));
  assert.ok(ordem.every((i) => i >= 0));
  assert.deepEqual(ordem, [...ordem].sort((a, b) => a - b));
  assert.match(caixa, /<button[^>]*id="btn-attach"[^>]*aria-label="[^"]+"/);
  assert.match(caixa, /<button[^>]*id="btn-attach"[^>]*\shidden[\s>]/, "nasce escondido: só aparece com o adicional ligado");
  assert.match(ler("src/renderer/style.css"), /\.anexos-faixa \{[^}]*overflow-x: auto/);
});
