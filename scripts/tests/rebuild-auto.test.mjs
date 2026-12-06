import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawn } from "node:child_process";

// O hook de rebuild (issue #57) numa máquina de mentira: um `origin` bare, um checkout com o hook, `npm`/`open`/
// `osascript`/`pgrep` falsos que só anotam, HOME próprio com um app "instalado". O que se prova: só o origin/main é
// empacotado (num worktree fixo ao lado do checkout principal), um branch ganha só os testes, e o estado é global.
const HOOK = resolve("scripts/hooks/rebuild-auto.sh");
const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();

function maquina() {
  const d = mkdtempSync(join(tmpdir(), "mb-rebuild-"));
  const home = join(d, "home"); mkdirSync(join(home, "Applications", "meu-bot-admin-gestao.app"), { recursive: true });
  const bin = join(d, "bin"); mkdirSync(bin);
  const calls = join(d, "calls");
  const sh = (nome, corpo) => { writeFileSync(join(bin, nome), `#!/bin/sh\n${corpo}\n`); chmodSync(join(bin, nome), 0o755); };
  // npm: anota a chamada; `npm test` falha se existir o arquivo "falhar" na pasta de estado
  sh("npm", `echo "npm $* em $(basename "$PWD")" >> "${calls}"\n[ "$1" = test ] && [ -f "${d}/falhar" ] && exit 1\n[ "$1" = run ] && [ -f "${d}/abre-no-meio" ] && case "$2" in dist*) touch "${d}/aberto"; exit 2;; esac\nexit 0`);
  // O app "está aberto" enquanto existe o arquivo `aberto`: o quit (osascript) e o pkill o apagam, o `open` o recria.
  // Avisos do Mac e pedidos de fechar vão para `avisos`, fora da lista de chamadas que os testes antigos contam.
  const avisos = join(d, "avisos"); const abertoF = join(d, "aberto");
  // Pasta do socket do app: curta (um socket Unix não passa de ~100 caracteres de caminho; o tmpdir do Mac já gasta 50).
  const controle = mkdtempSync(process.platform === "win32" ? join(tmpdir(), "mbu-") : "/tmp/mbu-");
  sh("open", `echo "open $*" >> "${calls}"\n[ -f "${d}/ja-abriu" ] && touch "${abertoF}"\nexit 0`);
  sh("osascript", `echo "osascript $*" >> "${avisos}"\ncase "$*" in *"quit app"*) rm -f "${abertoF}";; esac\nexit 0`);
  sh("pgrep", `[ -f "${abertoF}" ] && exit 0\nexit 1`); sh("pkill", `rm -f "${abertoF}"\nexit 0`); sh("curl", `exit 0`); sh("sleep", `exit 0`);
  // origin bare + checkout "principal" (o dono do .git), como ~/Desktop/meu-bot
  const origin = join(d, "origin.git"); execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin]);
  const seed = join(d, "seed"); execFileSync("git", ["init", "-q", "-b", "main", seed]);
  mkdirSync(join(seed, "scripts", "hooks"), { recursive: true }); mkdirSync(join(seed, "src"));
  // O que o hook usa para fechar: o script de verdade, com o pgrep/osascript/pkill falsos e o socket do app num /tmp de mentira.
  for (const f of ["app-fechar.mjs", "app-fechar-core.mjs", "app-aberto.mjs"]) writeFileSync(join(seed, "scripts", f), readFileSync(resolve("scripts", f)));
  writeFileSync(join(seed, "scripts", "hooks", "rebuild-auto.sh"), readFileSync(HOOK)); writeFileSync(join(seed, "src", "a.ts"), "1"); writeFileSync(join(seed, "package.json"), "{}");
  git(seed, "add", "."); git(seed, "commit", "-qm", "um"); git(seed, "remote", "add", "origin", origin); git(seed, "push", "-q", "origin", "main");
  const principal = join(d, "meu-bot"); execFileSync("git", ["clone", "-q", origin, principal]);
  mkdirSync(join(principal, "node_modules")); mkdirSync(join(principal, "build", "extensao-autenticador"), { recursive: true }); mkdirSync(join(principal, "config")); writeFileSync(join(principal, "config", "google-oauth.json"), "{}");
  mkdirSync(join(principal, "build", "suporte", "admins"), { recursive: true }); writeFileSync(join(principal, "build", "suporte", "suporte.json"), "{}");
  const env = { HOME: home, PATH: `${bin}:/usr/bin:/bin:/usr/local/bin:${dirname(process.execPath)}`, MEU_BOT_REBUILD_DIR: join(d, "estado"), MEU_BOT_REBUILD_LOG: join(d, "rebuild.log"), MEU_BOT_CONTROLE_DIR: controle };
  const hook = (dir, ...args) => spawnSync("bash", [join(dir, "scripts", "hooks", "rebuild-auto.sh"), ...args], { encoding: "utf8", env, input: "{}", cwd: dir });
  const chamadas = () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : []);
  const instalado = () => (existsSync(join(d, "estado", "instalado")) ? readFileSync(join(d, "estado", "instalado"), "utf8").trim() : null);
  // O app aberto, respondendo ao /uso com `uso` (um processo à parte: o hook roda com spawnSync, que prende este).
  const filhos = [];
  const abrirApp = async (uso) => {
    filhos.splice(0).forEach((f) => f.kill());
    writeFileSync(abertoF, ""); writeFileSync(join(d, "ja-abriu"), "");
    const f = spawn(process.execPath, [resolve("scripts/tests/fixtures/uso-falso.mjs"), join(controle, `meu-bot-admin-gestao-${process.getuid()}`, "term.sock"), "200", JSON.stringify(uso)], { stdio: ["ignore", "pipe", "inherit"] });
    filhos.push(f); await new Promise((r, x) => { f.stdout.once("data", r); f.once("exit", (c) => x(new Error(`o app de mentira saiu (${c})`))); });
  };
  const lerAvisos = () => (existsSync(avisos) ? readFileSync(avisos, "utf8").trim().split("\n") : []);
  const log = () => (existsSync(env.MEU_BOT_REBUILD_LOG) ? readFileSync(env.MEU_BOT_REBUILD_LOG, "utf8") : "");
  return { d, bin, home, seed, origin, principal, build: join(d, "meu-bot-build-main"), hook, chamadas, instalado, env, abrirApp, avisos: lerAvisos, log, appAberto: () => existsSync(abertoF), fim: () => filhos.forEach((f) => f.kill()) };
}
const sha = (dir, ref) => git(dir, "rev-parse", "--short=12", ref);

test("--run: empacota o origin/main num worktree fixo ao lado do checkout principal e grava o commit instalado", () => {
  const m = maquina();
  const r = m.hook(m.principal, "--run");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(m.build, ".git")), "worktree de build criado em ../meu-bot-build-main");
  assert.equal(sha(m.build, "HEAD"), sha(m.origin, "main"));
  assert.equal(git(m.build, "branch", "--show-current"), "", "detached, não num branch");
  assert.ok(existsSync(join(m.build, "node_modules")) && existsSync(join(m.build, "config", "google-oauth.json")), "dependências e client do Google vieram do principal");
  assert.ok(existsSync(join(m.build, "build", "suporte", "suporte.json")) && existsSync(join(m.build, "build", "suporte", "admins")), "build/suporte (o suporte.json do admin) veio do principal");
  const c = m.chamadas();
  assert.ok(c.includes("npm test em meu-bot-build-main") && c.includes("npm run dist:admin em meu-bot-build-main"), `testou e empacotou no worktree de build: ${c.join(" | ")}`);
  assert.equal(m.instalado(), `${sha(m.origin, "main")} ok`);
  // nada a fazer: o hook fica calado e não dispara outro ciclo
  const h = m.hook(m.principal); assert.equal(h.stdout.trim(), ""); assert.equal(m.chamadas().length, c.length);
});

test("hook: origin/main mudou → avisa e instala em segundo plano; o main local com commit fora do origin não conta", async () => {
  const m = maquina();
  m.hook(m.principal, "--run");
  const antes = m.instalado();
  // commit local no main do principal, sem push: não é instalado
  writeFileSync(join(m.principal, "src", "a.ts"), "local"); git(m.principal, "commit", "-qam", "local");
  assert.equal(m.hook(m.principal).stdout.trim(), "", "commit local no main não dispara nada");
  // outra pessoa empurrou para o origin/main
  writeFileSync(join(m.seed, "src", "a.ts"), "2"); git(m.seed, "commit", "-qam", "dois"); git(m.seed, "push", "-q", "origin", "main");
  const h = m.hook(m.principal);
  const novo = sha(m.origin, "main");
  assert.match(h.stdout, new RegExp(`origin/main mudou \\(${novo}\\)`));
  for (let i = 0; i < 40 && m.instalado() === antes; i++) await new Promise((r) => setTimeout(r, 250));
  assert.equal(m.instalado(), `${novo} ok`);
  assert.equal(sha(m.build, "HEAD"), novo, "o worktree de build seguiu o origin/main");
  assert.notEqual(sha(m.principal, "HEAD"), novo, "o checkout principal não foi tocado");
});

test("hook num branch: mudança no código roda só os testes, não empacota, e diz como ver o branch na tela", async () => {
  const m = maquina();
  m.hook(m.principal, "--run");
  const n = m.chamadas().length;
  const wt = join(m.d, "meu-bot-feature"); git(m.principal, "worktree", "add", "-q", "-b", "feature", wt, "origin/main");
  assert.equal(m.hook(wt).stdout.trim(), "", "a primeira resposta no worktree só marca o ponto de partida");
  // O hook compara mtime (find -newer). No ext4 do CI o mtime anda em ticks de até 10 ms: o carimbo e a gravação logo
  // abaixo cairiam no mesmo tick e a mudança sumiria (no APFS do Mac o mtime tem nanossegundos). Na vida real passam
  // segundos entre uma resposta e a outra; aqui bastam 50 ms.
  await new Promise((r) => setTimeout(r, 50));
  writeFileSync(join(wt, "src", "a.ts"), "feature");
  const h = m.hook(wt);
  assert.match(h.stdout, /Branch feature: 1 arquivo\(s\) do app mudaram\. O hook não empacota branches/);
  assert.match(h.stdout, /npm run dist… neste worktree/);
  for (let i = 0; i < 40 && m.chamadas().length === n; i++) await new Promise((r) => setTimeout(r, 250));
  const novas = m.chamadas().slice(n);
  assert.deepEqual(novas, ["npm test em meu-bot-feature"], "só os testes, no próprio worktree");
  assert.equal(m.hook(wt).stdout.trim(), "", "carimbado: não repete a cada resposta");
});

test("depois de reempacotar, a resposta seguinte pede para mostrar as PRs que entraram, uma vez só", () => {
  const m = maquina();
  m.hook(m.principal, "--run");
  const de = sha(m.origin, "main");
  assert.equal(existsSync(join(m.d, "estado", "a-mostrar")), false, "primeira instalação: não há build anterior para comparar");
  // duas PRs entram no origin/main (o commit de merge do GitHub: assunto com o número, corpo com o título)
  writeFileSync(join(m.seed, "src", "a.ts"), "2"); git(m.seed, "commit", "-qam", "Merge pull request #7 from dono/lateral", "-m", 'Lateral: o nome "ao lado" da seta');
  writeFileSync(join(m.seed, "src", "a.ts"), "3"); git(m.seed, "commit", "-qam", "Merge pull request #8 from dono/site", "-m", "Site: botão do Windows");
  git(m.seed, "push", "-q", "origin", "main");
  m.hook(m.principal, "--run");
  const para = sha(m.origin, "main");
  assert.equal(readFileSync(join(m.d, "estado", "a-mostrar"), "utf8").trim(), `${de} ${para} meu-bot-admin-gestao`);
  const h = m.hook(m.principal);
  const saida = JSON.parse(h.stdout);
  assert.equal(saida.decision, "block");
  assert.match(saida.reason, new RegExp(`origin/main ${para} foi reinstalado em ~/Applications \\(meu-bot-admin-gestao\\)`));
  assert.match(saida.reason, /#8 Site: botão do Windows; #7 Lateral: o nome "ao lado" da seta/, "as PRs, da mais nova para a mais velha, com aspas escapadas no JSON");
  assert.match(saida.reason, /testar-no-app/);
  assert.equal(existsSync(join(m.d, "estado", "a-mostrar")), false, "lido e apagado");
  assert.equal(m.hook(m.principal).stdout.trim(), "", "a resposta seguinte fica calada");
});

test("--run com testes quebrados no origin/main: nada empacotado, e o hook não insiste até o main mudar", () => {
  const m = maquina();
  writeFileSync(join(m.d, "falhar"), "");
  m.hook(m.principal, "--run");
  assert.equal(m.instalado(), `${sha(m.origin, "main")} falhou`);
  assert.equal(existsSync(join(m.d, "estado", "a-mostrar")), false, "build que falhou não tem o que mostrar");
  assert.ok(!m.chamadas().some((c) => c.startsWith("npm run dist")), "sem empacotar");
  assert.equal(m.hook(m.principal).stdout.trim(), "", "o mesmo commit não é tentado de novo");
});

test("--check mostra branch, origin/main × instalado e o plano", () => {
  const m = maquina();
  const out = m.hook(m.principal, "--check").stdout;
  assert.match(out, /^branch: main · checkout principal: .*meu-bot · worktree de build: .*meu-bot-build-main$/m);
  assert.match(out, /^origin\/main: [0-9a-f]{12} · instalado: nenhum$/m);
  assert.match(out, /admin\|meu-bot-admin-gestao\|dist:admin\|so-build/);
});

const EM_USO = { emUso: true, motivos: ["conversa respondendo", "você mexeu há 40 s"], ociosoHaSeg: 40, conversaOcupada: true, terminais: 0, janelaEmFoco: true };
const PARADO = { emUso: false, motivos: [], ociosoHaSeg: 1200, conversaOcupada: false, terminais: 0, janelaEmFoco: false };
const entra = (m, n, titulo) => { writeFileSync(join(m.seed, "src", "a.ts"), String(n)); git(m.seed, "commit", "-qam", `Merge pull request #${n} from dono/x`, "-m", titulo); git(m.seed, "push", "-q", "origin", "main"); };

test("app em uso → o hook não fecha nem reinstala: adia, avisa uma vez e tenta de novo quando a pessoa para", { skip: process.platform === "win32" }, async () => {
  const m = maquina();
  try {
    m.hook(m.principal, "--run");
    const de = sha(m.origin, "main");
    entra(m, 7, "Lateral: nome novo");
    const para = sha(m.origin, "main");
    await m.abrirApp(EM_USO);
    const n = m.chamadas().length;
    assert.equal(m.hook(m.principal, "--run").status, 0);
    assert.equal(m.appAberto(), true, "o app em uso continua aberto");
    assert.ok(!m.avisos().some((a) => a.includes("quit app")), "ninguém pediu para o app sair");
    assert.deepEqual(m.chamadas().slice(n), ["npm run build:extensao em meu-bot-build-main", "npm test em meu-bot-build-main"], "testou, mas não empacotou nem reabriu");
    assert.equal(m.instalado(), `${para} adiado ${de} meu-bot-admin-gestao`, "o carimbo não diz que este app está no commit novo");
    assert.equal(m.avisos().filter((a) => a.includes("meu-bot-admin-gestao novo esperando você parar de usar")).length, 1);
    assert.match(m.log(), /meu-bot-admin-gestao está em uso: NÃO foi fechado/); assert.match(m.log(), /- conversa respondendo/);
    assert.equal(existsSync(join(m.d, "estado", "a-mostrar")), false, "nada foi reinstalado: nada a mostrar ainda");

    // Respostas seguintes, a pessoa ainda usando: o hook tenta de novo calado, sem testes, sem aviso repetido.
    const h = m.hook(m.principal);
    assert.equal(h.stdout.trim(), "");
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(m.hook(m.principal, "--run").status, 0);
    assert.equal(m.chamadas().length, n + 2, "em uso: o ciclo sai antes de testar ou empacotar");
    assert.equal(m.instalado(), `${para} adiado ${de} meu-bot-admin-gestao`);
    assert.equal(m.avisos().filter((a) => a.includes("esperando você parar de usar")).length, 1, "avisou uma vez só");
    assert.equal(m.appAberto(), true);

    // A pessoa parou: o próximo ciclo fecha, empacota só o que faltava (sem repetir os testes), reabre e pede para mostrar.
    await m.abrirApp(PARADO);
    assert.equal(m.hook(m.principal, "--run").status, 0);
    assert.deepEqual(m.chamadas().slice(n + 2), ["npm run build:extensao em meu-bot-build-main", "npm run dist:admin em meu-bot-build-main", `open ${m.home}/Applications/meu-bot-admin-gestao.app`]);
    assert.ok(m.avisos().some((a) => a.includes('quit app "meu-bot-admin-gestao"')), "agora sim pediu para sair");
    assert.equal(m.instalado(), `${para} ok`);
    assert.equal(readFileSync(join(m.d, "estado", "a-mostrar"), "utf8").trim(), `${de} ${para} meu-bot-admin-gestao`, "o intervalo das PRs é o do commit em que o app estava");
    const saida = JSON.parse(m.hook(m.principal).stdout);
    assert.equal(saida.decision, "block"); assert.match(saida.reason, /#7 Lateral: nome novo/);
  } finally { m.fim(); }
});

test("app aberto e parado → fecha, reinstala e reabre no mesmo ciclo; o pedido de mostrar traz as PRs certas", { skip: process.platform === "win32" }, async () => {
  const m = maquina();
  try {
    m.hook(m.principal, "--run");
    const de = sha(m.origin, "main");
    entra(m, 9, "Site: botão novo");
    await m.abrirApp(PARADO);
    m.hook(m.principal, "--run");
    const para = sha(m.origin, "main");
    assert.equal(m.instalado(), `${para} ok`);
    assert.ok(m.chamadas().includes(`open ${m.home}/Applications/meu-bot-admin-gestao.app`) && m.appAberto(), "reabriu");
    assert.equal(readFileSync(join(m.d, "estado", "a-mostrar"), "utf8").trim(), `${de} ${para} meu-bot-admin-gestao`, "com o app reaberto o intervalo continua sendo o dos commits");
    assert.match(JSON.parse(m.hook(m.principal).stdout).reason, /#9 Site: botão novo/);
  } finally { m.fim(); }
});

test("app adiado e o main anda de novo → ciclo inteiro; ao instalar, mostra tudo desde o commit em que o app ficou", { skip: process.platform === "win32" }, async () => {
  const m = maquina();
  try {
    m.hook(m.principal, "--run");
    const de = sha(m.origin, "main");
    entra(m, 7, "Lateral: nome novo");
    await m.abrirApp(EM_USO);
    m.hook(m.principal, "--run");
    entra(m, 8, "Site: botão do Windows");
    const para = sha(m.origin, "main");
    assert.match(m.hook(m.principal).stdout, new RegExp(`origin/main mudou \\(${para}\\)`));
    for (let i = 0; i < 40 && !m.instalado().startsWith(para); i++) await new Promise((r) => setTimeout(r, 250));
    assert.equal(m.instalado(), `${para} adiado ${de} meu-bot-admin-gestao`, "continua em uso: adiado de novo, lembrando o commit de origem");
    for (let i = 0; i < 40 && existsSync(join(m.d, "estado", "lock")); i++) await new Promise((r) => setTimeout(r, 250));
    await m.abrirApp(PARADO);
    m.hook(m.principal, "--run");
    assert.equal(m.instalado(), `${para} ok`);
    assert.match(JSON.parse(m.hook(m.principal).stdout).reason, /#8 Site: botão do Windows; #7 Lateral: nome novo/);
  } finally { m.fim(); }
});

test("app fechado no plano, aberto pela pessoa no meio do ciclo → a instalação recusada (código 2) vira adiado, não falha", { skip: process.platform === "win32" }, async () => {
  const m = maquina();
  try {
    m.hook(m.principal, "--run");
    const de = sha(m.origin, "main");
    entra(m, 7, "Lateral: nome novo");
    const para = sha(m.origin, "main");
    // O `npm run dist:admin` de mentira faz o que o dist.mjs faz com o app aberto: recusa com código 2 (e o app aparece aberto).
    writeFileSync(join(m.d, "abre-no-meio"), "");
    assert.equal(m.hook(m.principal, "--run").status, 0);
    assert.equal(m.instalado(), `${para} adiado ${de} meu-bot-admin-gestao`, "recusa por app aberto não é falha: o hook volta a tentar");
    assert.equal(m.avisos().filter((a) => a.includes("meu-bot-admin-gestao novo esperando você parar de usar")).length, 1);
    assert.ok(!m.chamadas().some((c) => c.startsWith("open ")), "não reabre o que não fechou");
    assert.match(m.log(), /foi aberto no meio do ciclo/);
    // Código 2 sem o app aberto é falha de verdade, como qualquer outro erro do empacotamento.
    const f = maquina();
    f.hook(f.principal, "--run"); entra(f, 8, "Outra");
    writeFileSync(join(f.d, "abre-no-meio"), ""); writeFileSync(join(f.bin, "pgrep"), "#!/bin/sh\nexit 1\n");
    f.hook(f.principal, "--run");
    assert.equal(f.instalado(), `${sha(f.origin, "main")} falhou`);
    // A pessoa parou: o ciclo seguinte fecha e instala o adiado.
    rmSync(join(m.d, "abre-no-meio")); await m.abrirApp(PARADO);
    m.hook(m.principal, "--run");
    assert.equal(m.instalado(), `${para} ok`);
  } finally { m.fim(); }
});
