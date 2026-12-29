// "Abrir em" (molde do Conductor): a pasta do Este computador no Finder, no Terminal ou num editor daqui.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { CHAVE_ULTIMO_APP, appDaTecla, appPadrao, rotuloDeAbrir } from "../../dist/shared/abrir-em.js";
const { appsConhecidos, appsInstalados, caminhoCurto, comoAbrir, ehIdDeApp, estadoDeAbrir, pastaAbrivel, pastasDeApps, rotuloDaPasta } = createRequire(import.meta.url)("../../dist/main/app/abrir-em-core.js");
const { CLIENT_CHANNELS } = createRequire(import.meta.url)("../../dist/main/ipc/ipc-policy.js");

const ler = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const HOME = "/Users/ana";
const tem = (...caminhos) => (c) => caminhos.includes(c);
const ids = (achados) => achados.map((a) => a.app.id);

test("apps: Finder e Terminal existem sempre no Mac; editor só entra se o .app está numa das pastas de aplicativos", () => {
  assert.deepEqual(pastasDeApps(HOME), ["/Applications", "/Users/ana/Applications"]);
  assert.deepEqual(ids(appsInstalados("darwin", HOME, tem())), ["finder", "terminal"]);
  const com = appsInstalados("darwin", HOME, tem("/Applications/Cursor.app", "/Users/ana/Applications/Zed.app"));
  assert.deepEqual(ids(com), ["finder", "terminal", "cursor", "zed"], "na ordem da tabela, não na do disco");
  assert.equal(com.find((a) => a.app.id === "zed").caminho, "/Users/ana/Applications/Zed.app", "o app da pessoa (~/Applications) também vale");
  assert.equal(com.find((a) => a.app.id === "finder").caminho, null);
  assert.deepEqual(ids(appsInstalados("win32", "C:\\Users\\ana", tem())), ["explorer", "terminal"], "Windows: Explorador e Terminal");
  assert.deepEqual(appsInstalados("linux", "/home/ana", () => true), [], "sistema sem a ponte: nada");
  assert.deepEqual(appsConhecidos("darwin").map((a) => a.id), ["finder", "terminal", "cursor", "vscode", "zed"]);
});

test("a pasta: só caminho absoluto do sistema, sem caractere de controle", () => {
  for (const boa of ["/Users/ana/Projetos", "/Users/ana/Meus Documentos/site & loja", "/tmp/-rf"]) assert.equal(pastaAbrivel(boa, "darwin"), true, boa);
  for (const ruim of [null, undefined, 3, "", "Projetos", "~/Projetos", "-a Calculator", "/Users/ana\n/etc", "/x".repeat(600)]) assert.equal(pastaAbrivel(ruim, "darwin"), false, JSON.stringify(ruim)?.slice(0, 40));
  assert.equal(pastaAbrivel("C:\\Users\\ana\\Projetos", "win32"), true);
  assert.equal(pastaAbrivel("D:/dados", "win32"), true);
  for (const ruim of ["/Users/ana", "\\\\servidor\\pasta", "Projetos", "C:pasta"]) assert.equal(pastaAbrivel(ruim, "win32"), false, ruim);
});

test("como abrir: o caminho nunca passa por shell; vai como argumento separado ou como diretório de trabalho", () => {
  const pasta = "/Users/ana/Meus Documentos/site & loja; rm -rf ~";
  const achados = appsInstalados("darwin", HOME, tem("/Applications/Visual Studio Code.app"));
  const por = (id) => achados.find((a) => a.app.id === id);
  assert.deepEqual(comoAbrir(por("finder"), pasta, "darwin"), { como: "pasta" }, "o sistema abre a pasta");
  assert.deepEqual(comoAbrir(por("terminal"), pasta, "darwin"), { como: "comando", cmd: "/usr/bin/open", args: ["-a", "Terminal", pasta] });
  assert.deepEqual(comoAbrir(por("vscode"), pasta, "darwin"), { como: "comando", cmd: "/usr/bin/open", args: ["-a", "/Applications/Visual Studio Code.app", pasta] }, "o editor pelo caminho do .app achado");
  const win = appsInstalados("win32", "C:\\Users\\ana", tem());
  const pw = "C:\\Users\\ana\\Meus Documentos";
  assert.deepEqual(comoAbrir(win[0], pw, "win32"), { como: "pasta" });
  assert.deepEqual(comoAbrir(win[1], pw, "win32"), { como: "comando", cmd: "wt.exe", args: ["-d", pw], reserva: { cmd: "cmd.exe", args: ["/c", "start", "cmd.exe"], cwd: pw } }, "sem o Windows Terminal: um cmd novo, com a pasta só no diretório de trabalho");
  const abrir = ler("src/main/app/abrir-em.ts");
  assert.match(abrir, /execFile\(cmd, args, \{ timeout: 15_000, windowsHide: true \}/, "execFile, sem shell");
  assert.doesNotMatch(abrir, /shell: true|\bexec\(/);
  assert.match(abrir, /spawn\(reserva\.cmd, reserva\.args, \{ cwd: reserva\.cwd, detached: true, stdio: "ignore" \}\)/);
});

test("o que a janela recebe: pasta, jeito curto e os apps; sem pasta, com pasta que sumiu ou sem apps, nada", () => {
  const existe = tem("/Applications/Cursor.app"), ehPasta = (c) => c === "/Users/ana/Projetos/site";
  assert.deepEqual(estadoDeAbrir("/Users/ana/Projetos/site", "darwin", HOME, existe, ehPasta), {
    pasta: "/Users/ana/Projetos/site", curto: "…/site",
    apps: [{ id: "finder", rotulo: "Finder", tipo: "arquivos" }, { id: "terminal", rotulo: "Terminal", tipo: "terminal" }, { id: "cursor", rotulo: "Cursor", tipo: "editor" }],
  });
  assert.equal(estadoDeAbrir(null, "darwin", HOME, existe, ehPasta), null, "ainda não escolheu a pasta");
  assert.equal(estadoDeAbrir("/Users/ana/apagada", "darwin", HOME, existe, ehPasta), null, "a pasta sumiu");
  assert.equal(estadoDeAbrir("/Users/ana/Projetos/site", "linux", HOME, existe, ehPasta), null);
  assert.equal(caminhoCurto("/Users/ana", HOME), "~");
  assert.equal(caminhoCurto("/Users/anabela/x", HOME), "/Users/anabela/x", "outro usuário com o mesmo começo não vira ~");
  assert.equal(caminhoCurto("/Volumes/HD/x", HOME), "/Volumes/HD/x");
  assert.equal(caminhoCurto("C:\\Users\\ana\\Projetos", "C:\\Users\\ana"), "~\\Projetos");
  // Na linha do cartão cabe pouco: caminho raso inteiro; fundo, só o fim (o começo é sempre a casa da pessoa).
  assert.equal(rotuloDaPasta("~"), "~");
  assert.equal(rotuloDaPasta("~/Projetos"), "~/Projetos");
  assert.equal(rotuloDaPasta("~/Projetos/site-da-loja"), "…/site-da-loja");
  assert.equal(rotuloDaPasta("/Volumes/HD/Clientes/Loja de Verão"), "…/Loja de Verão");
  assert.equal(rotuloDaPasta("~\\Projetos\\site"), "…/site");
});

test("o id que vem da janela: só o que tem a forma dos ids da tabela é procurado", () => {
  for (const bom of ["finder", "terminal", "vscode"]) assert.equal(ehIdDeApp(bom), true, bom);
  for (const ruim of [null, 1, "", "Finder", "../x", "a", "open -a x", "x".repeat(30)]) assert.equal(ehIdDeApp(ruim), false, JSON.stringify(ruim));
});

test("o botão: abre no último app usado se ele ainda existe; as teclas 1 a 9 escolhem pela ordem da lista", () => {
  const apps = [{ id: "finder", rotulo: "Finder", tipo: "arquivos" }, { id: "terminal", rotulo: "Terminal", tipo: "terminal" }, { id: "cursor", rotulo: "Cursor", tipo: "editor" }];
  assert.equal(appPadrao(apps, null).id, "finder", "primeira vez: o gerenciador de arquivos");
  assert.equal(appPadrao(apps, "cursor").id, "cursor");
  assert.equal(appPadrao(apps, "zed").id, "finder", "o último usado foi desinstalado");
  assert.equal(appPadrao([], "finder"), null);
  assert.equal(rotuloDeAbrir(apps[2]), "Abrir no Cursor");
  assert.equal(appDaTecla(apps, "1").id, "finder"); assert.equal(appDaTecla(apps, "3").id, "cursor");
  for (const t of ["0", "4", "9", "a", "Enter", "12", ""]) assert.equal(appDaTecla(apps, t), null, t);
  assert.equal(CHAVE_ULTIMO_APP, "abrirEmUltimo");
});

test("main: a janela manda só o id; a pasta é a da ponte, lida no main, e só na janela da máquina fixa do app", () => {
  for (const c of ["abrir-em:listar", "abrir-em:abrir"]) assert.ok(CLIENT_CHANNELS.includes(c), c);
  const client = ler("src/main/ipc/client.ts");
  assert.match(client, /const pastaDaPonte = \(host: string\): string \| null => \(caps\(\)\.ponteLocal && caps\(\)\.maquinaFixa === host \? ponteEstado\(host, false\)\.pasta : null\);/);
  assert.match(client, /handleClient\("abrir-em:abrir", \(event, p: unknown\) => \{ if \(!caps\(\)\.ponteLocal\) throw new Error\(SEM_CAPACIDADE_MSG\); return abrirEm\(\(p as \{ id\?: unknown \} \| null\)\?\.id, pastaDaPonte\(ctxOf\(event\)\.host\)\); \}\);/);
  assert.match(ler("src/preload/preload.ts"), /abrirEmAbrir: \(id: string\) => ipcRenderer\.invoke\("abrir-em:abrir", \{ id \}\),/, "nenhum caminho sai da janela");
  const abrir = ler("src/main/app/abrir-em.ts");
  assert.match(abrir, /const achado = ehIdDeApp\(id\) \? appsInstalados\(process\.platform, os\.homedir\(\), existe\)\.find\(\(a\) => a\.app\.id === id\) : undefined;/, "o app tem de estar entre os instalados aqui");
  assert.match(abrir, /filho\.once\("error", \(x\) => erro\(new Error\(`o \$\{achado\.app\.rotulo\} não abriu: /, "a reserva que não inicia vira erro com texto, não exceção solta no main");
  assert.match(abrir, /filho\.once\("spawn", \(\) => \{ filho\.unref\(\); ok\(\); \}\);/);
});

test("cartão: a linha só aparece com pasta; a lista aberta fica com as teclas, e no Duo fechado os alvos crescem", () => {
  const cartao = ler("src/renderer/conversa/cartao.ts");
  assert.match(cartao, /if \(aberto !== atual \|\| p === null\) return;\n\s+const pasta = montarPasta\(p, deps, fecharCartaoConversa\);\n\s+rodape\.before\(pasta\.el\);/);
  assert.match(cartao, /if \(lista\.hidden\) return false;\n\s+if \(ev\.key === "Escape"\) \{ abrirLista\(false\); seta\.focus\(\); return true; \}/, "o Esc fecha só a lista");
  assert.match(cartao, /const a = ev\.metaKey \|\| ev\.ctrlKey \|\| ev\.altKey \? null : appDaTecla\(p\.apps, ev\.key\);/, "atalho do sistema com número não é escolha");
  assert.match(cartao, /void deps\.aoAbrirEm\(a\.id\)\.then\(\(\) => \{ lembrarApp\(a\.id\); fechar\(\); \}/, "abriu: lembra o app e fecha o cartão");
  assert.match(ler("src/renderer/renderer.ts"), /pasta: \(\) => \(caps\.ponteLocal \? window\.meuBot\.abrirEmListar\(\) : Promise\.resolve\(null\)\),/, "app sem a ponte nem pergunta");
  const css = ler("src/renderer/style.css");
  assert.match(css, /body\.duo-fechado \.cc-abrir button, body\.duo-fechado \.cc-abrir-item \{ height: var\(--h-3\); \}/);
  assert.match(css, /body\.duo-fechado \.cc-abrir-tecla \{ display: none; \}/);
});
