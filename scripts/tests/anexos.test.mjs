import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

// Os arquivos da mensagem (adicional Anexos na conversa, add-on meu-bot-anexos), a parte que é de todos e mora no core:
// o transporte até a máquina do bot, o bloco no texto, o portão do envio, o clipe, o arrastar e o backend da máquina.
// As etiquetas, a lista de cada conversa e os avisos do que fica de fora são testados no repositório do adicional.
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

const E = (o) => ({ liberado: false, ligado: false, incluido: false, logado: true, aVenda: null, ...o });
const VENDA = { rotulo: "Anexos na conversa", centavos: 9700, slug: "anexos" };

test("janela: a mensagem sai com texto, ou com ao menos um arquivo", () => {
  assert.equal(janela.podeEnviar("  ", 0), false);
  assert.equal(janela.podeEnviar("  ", 1), true);
  assert.equal(janela.podeEnviar("oi", 0), true);
});

test("janela: arquivo solto sem ninguém cuidando dos arquivos vira o aviso que leva a Módulos, conforme a conta e o módulo", () => {
  // Sem o adicional e à venda: a oferta com o preço (arrastar deixou de ser de graça em 19 dez 2026).
  const o = janela.avisoDoSoltar(E({ aVenda: VENDA }));
  assert.deepEqual([o.tipo, o.titulo, o.botao], ["cartao", "Anexos na conversa · R$ 97/mês", "Abrir Módulos"]);
  assert.match(o.texto, /R\$ 97 por mês, à parte do plano\. Assine na página Módulos e instale o módulo dele nesta máquina\.$/);
  // Com o adicional e sem o módulo ligado nesta máquina: é o caso de quem já usava os anexos antes de o módulo existir.
  const m = janela.avisoDoSoltar(E({ liberado: true }));
  assert.deepEqual([m.tipo, m.titulo, m.botao], ["cartao", "Anexos na conversa: falta o módulo nesta máquina", "Abrir Módulos"]);
  assert.match(m.texto, /Instale ou ligue o módulo dele em Módulos › Anexos na conversa e arraste o arquivo de novo\.$/);
  // Sem o adicional e fora de venda neste canal: a página Módulos não tem o cartão dele, então não há botão.
  assert.deepEqual(janela.avisoDoSoltar(E({})), { tipo: "linha", texto: 'Arrastar arquivos para a conversa é do adicional "Anexos na conversa", que não está liberado para você e não está à venda por este app agora.' });
  // Estado ainda não lido, e o recurso que ainda não montou nesta janela: uma linha.
  const lendo = janela.avisoDoSoltar(null);
  assert.equal(lendo.tipo, "linha");
  assert.match(lendo.texto, /^Não consegui saber agora se a sua conta tem os anexos\./);
  const montando = janela.avisoDoSoltar(E({ liberado: true, ligado: true }));
  assert.equal(montando.tipo, "linha");
  assert.match(montando.texto, /ainda não abriram nesta janela/);
  // O que era das etiquetas e do cartão saiu daqui: mora no repositório do adicional (meu-bot-modulos/meu-bot-anexos).
  for (const saiu of ["juntarAnexos", "rotuloDoTamanho", "clipeVisivel", "vistaDoSoltar", "cartaoAnexos", "DESCRICAO_ANEXOS"]) assert.equal(janela[saiu], undefined, saiu);
});

test("os anexos seguem a tabela dos adicionais: o direito é da conta, o módulo liga em cada máquina e o código da janela vem do repositório dele", () => {
  const { regraDoAdicional } = require("../../dist/shared/adicionais.js");
  assert.deepEqual(regraDoAdicional(core.ADDON_ANEXOS), { addon: "meu-bot-anexos", recurso: "anexos", modulo: "anexos", repo: "https://github.com/meu-bot-modulos/meu-bot-anexos", slug: "anexos", teste: true });
  // O Ligar e o Desligar do cartão eram uma chave das configurações; hoje quem liga é o módulo, e a chave antiga é largada.
  const { defaultSettings, normalizeSettings } = require("../../dist/main/app/settings-normalize.js");
  assert.equal(Object.hasOwn(defaultSettings(), "anexos"), false);
  assert.equal(Object.hasOwn(normalizeSettings({ anexos: true }), "anexos"), false);
  for (const saiu of ["anexosLigados", "acessoAosAnexos", "ANEXOS_DESLIGADO_MSG", "SLUG_ANEXOS"]) assert.equal(core[saiu], undefined, saiu);
  // As duas recusas do envio dizem o que fazer: assinar, ou instalar o módulo na máquina.
  assert.match(core.ANEXOS_REQUIRED_MSG, /assine na página Módulos/);
  assert.match(core.ANEXOS_SEM_MODULO_MSG, /instale ou ligue o módulo em Módulos › Anexos na conversa/);
  // Os limites continuam do app (o recurso os recebe ao se inscrever), iguais aos do backend da máquina.
  const { ANEXOS_MAX, ANEXO_MAX_BYTES } = require("../../dist/shared/anexos.js");
  assert.deepEqual([ANEXOS_MAX, ANEXO_MAX_BYTES], [10, 30 * 1024 * 1024]);
  assert.equal(backend.ANEXOS_MAX, ANEXOS_MAX);
});

test("main: o portão do envio é o do adicional na máquina da conversa, e o clipe pergunta pela máquina da janela", () => {
  const a = ler("src/main/conversa/anexos.ts");
  assert.match(a, /export function assertAnexos\(host: string\): void \{\n\s*const regra = regraDoAdicional\(ADDON_ANEXOS\);/);
  assert.match(a, /if \(!direito\.liberado\) throw new Error\(ANEXOS_REQUIRED_MSG\);\n\s*if \(!adicionalRodaNaMaquina\(direito, maquinasDoAdicional\(regra\), host\)\) throw new Error\(ANEXOS_SEM_MODULO_MSG\);/);
  assert.match(a, /export async function escolherAnexos\(win: BrowserWindow \| null, host: string\): Promise<AnexoEscolhido\[\]> \{\n\s*assertAnexos\(host\);/);
  assert.match(ler("src/main/conversa/envio.ts"), /assertAnexos\(conv\.host\);/);
  const { CLIENT_CHANNELS } = require("../../dist/main/ipc/ipc-policy.js");
  assert.ok(CLIENT_CHANNELS.includes("anexos:escolher"));
  for (const antigo of ["anexos:estado", "anexos:conferir", "anexos:assinar"]) assert.equal(CLIENT_CHANNELS.includes(antigo), false, antigo);
});

test("Módulos: o bloco Adicionais aparece também no app de um produto só (o Compartilhado), e o cartão dos anexos sai da tabela", () => {
  const pg = ler("src/renderer/modulos/modulos-page.ts");
  assert.equal((pg.match(/const adicionais = blocoAdicionais\(\); if \(adicionais !== null\) panel\.append\(adicionais\);/g) ?? []).length, 2, "com e sem produtos de módulos, fora da condição do Já incluído");
  assert.match(pg, /const ax = lugarDe\("meu-bot-anexos"\), fx = lugarDe\("meu-bot-fila"\), ex = lugarDe\("meu-bot-esforco"\), sx = lugarDe\("meu-bot-statusline"\);\n\s*const lista = \[ax, fx, /, "o cartão dos Anexos continua o primeiro, com o da Fila logo depois");
  assert.doesNotMatch(pg, /deps\.anexos\b|cartaoAnexos|DESCRICAO_ANEXOS/, "o cartão escrito à mão saiu");
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /adicionaisDeRecurso: !caps\.chat \? null : \{/);
  assert.doesNotMatch(r, /\n\s*anexos: !caps\.chat/);
  assert.doesNotMatch(r, /ligarSoltarCaminho/, "o caminho escrito de graça acabou");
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

test("a caixa: o clipe ao lado do Novo só existe com um recurso cuidando dos arquivos, e as etiquetas vêm dele, acima do campo", () => {
  const html = ler("src/renderer/index.html");
  const caixa = /<footer class="composer">([\s\S]*?)<\/footer>/.exec(html)[1];
  const ordem = ['id="acima-da-caixa"', 'id="input"', 'id="btn-attach"', 'id="btn-new"', 'id="btn-send"'].map((t) => caixa.indexOf(t));
  assert.ok(ordem.every((i) => i >= 0));
  assert.deepEqual(ordem, [...ordem].sort((a, b) => a - b));
  assert.match(caixa, /<button[^>]*id="btn-attach"[^>]*aria-label="[^"]+"/);
  assert.match(caixa, /<button[^>]*id="btn-attach"[^>]*\shidden[\s>]/, "nasce escondido: só aparece com o recurso dos anexos montado");
  assert.doesNotMatch(html, /anexos-faixa/, "a faixa das etiquetas é do recurso: ele a põe no espaço acima da caixa");
  const css = ler("src/renderer/style.css");
  assert.doesNotMatch(css, /\.anexos-faixa|\.anexo-chip/, "o estilo das etiquetas vai com o recurso");
  // Ficam no core o clipe, o realce do arrastar e a bolha, que são de qualquer mensagem com arquivos.
  for (const fica of [/\.composer \.btn-attach \{/, /\.composer-caixa\.soltando \{/, /\.msg-anexos \{/, /\.msg-anexo \{/]) assert.match(css, fica);
  assert.match(ler("src/renderer/conversa/anexos.ts"), /if \(b !== null\) b\.hidden = ganchos\.quemCuidaDosArquivos\(\) === null;/);
  assert.match(ler("src/renderer/renderer.ts"), /\n {2}pintarClipe\(\);\n {2}if \(!busy\) inputEl\.focus\(\);/, "a caixa repintada acerta o clipe");
});

test("arrastar: a caixa aceita o arquivo mesmo sem ninguém cuidando (senão o aviso nunca aparece), e o envio pergunta os arquivos a quem cuida", () => {
  const j = ler("src/renderer/conversa/anexos.ts");
  // Com dropEffect "none" o Chromium não entrega o `drop` (medido no app em 29 dez 2026): a caixa só recebia um `dragleave`.
  assert.match(j, /ev\.dataTransfer\.dropEffect = "copy";\n\s*caixa\.classList\.toggle\("soltando", ganchos\.quemCuidaDosArquivos\(\) !== null\);/);
  assert.doesNotMatch(j, /dropEffect = [^;\n]*"none"/);
  assert.match(j, /if \(cuida === null\) \{ avisarSemAnexos\(\); return; \}/);
  // Todo aviso relê o estado por trás (a oferta que não veio por falta de rede não fica colada), e o botão dele abre a
  // página Módulos na lista, onde está o cartão, e não na ficha em que ela tinha ficado.
  const aviso = j.slice(j.indexOf("function avisarSemAnexos("), j.indexOf("function ligarArrastar("));
  assert.match(aviso, /const a = avisoDoSoltar\(estadoDoAdicional\(ADDON_ANEXOS\)\);\n[^\n]*\n[^\n]*\n  void relerAdicional\(ADDON_ANEXOS\);\n  if \(a\.tipo === "linha"\)/);
  assert.match(ler("src/renderer/renderer.ts"), /aoAbrirModulos\(\(\) => modulosPage\?\.abrirNaLista\(\)\);/);
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /const abrirNaLista = \(\): void => \{ aberto = null; guia = false; abrirLista\(\); render\(\); \};/);
  assert.match(j, /cuida\.chegaram\(tab\.id, arquivos\.map\(\(f\) => \(\{ caminho: window\.meuBot\.caminhoDoArquivo\(f\), nome: f\.name, bytes: f\.size \}\)\), pastas\);/);
  const e = ler("src/renderer/conversa/envio.ts");
  assert.match(e, /const cuida = ganchos\.quemCuidaDosArquivos\(\);\n\s*const anexos = cuida\?\.daVez\(tab\.id\) \?\? \[\];/);
  assert.match(e, /\n {2}cuida\?\.sairam\(tab\.id\);\n/);
  assert.match(e, /ganchos\.quemCuidaDosArquivos\(\)\?\.voltaram\(tab\.id, anexos\);/);
  // Durante a resposta, mensagem com arquivos não vai para quem guarda mensagens (a Fila leva só texto).
  assert.match(e, /const fica = anexos\.length > 0 \? null : ganchos\.quemFica\(\);/);
});
