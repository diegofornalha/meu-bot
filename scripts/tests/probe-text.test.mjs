import { test } from "node:test";
import assert from "node:assert/strict";
import { describeProbe, hostLabel } from "../../dist/renderer/lib/probe-text.js";

const base = { host: "vm", reachable: true, user: "box", os: "Debian 13", arch: "x86_64", backendInstalled: false, backendForeign: false, backendListening: false, appPort: 8080, backendPort: null, portBusy: false, freePort: null, claudePath: "/usr/bin/claude", claudeLoggedIn: true, node: "v24", systemd: true, tailscaleCheck: false, statusLine: true, models: [], error: null };

test("estados da sondagem remota", () => {
  assert.deepEqual(pick(describeProbe({ ...base, reachable: false, error: "timeout" })), { kind: "bad", install: null, canOpen: false });
  assert.deepEqual(pick(describeProbe({ ...base, backendInstalled: true, backendListening: true, models: ["claudecode", "agente"] })), { kind: "ok", install: null, canOpen: true });
  assert.match(describeProbe({ ...base, backendInstalled: true, backendListening: true, models: ["claudecode", "agente"] }).text, /modelos: claudecode, agente/);
  assert.deepEqual(pick(describeProbe({ ...base, backendInstalled: true, backendListening: false })), { kind: "warn", install: "reinstall", canOpen: true });
  assert.deepEqual(pick(describeProbe({ ...base, claudePath: null })), { kind: "bad", install: "claude", canOpen: false });
  assert.match(describeProbe({ ...base, claudePath: null }).text, /Instalar Claude Code/);
  assert.deepEqual(pick(describeProbe({ ...base, claudeLoggedIn: false })), { kind: "bad", install: null, canOpen: false });
  assert.match(describeProbe({ ...base, claudeLoggedIn: false }).text, /Entrar no Claude Code/);
  assert.equal(describeProbe({ ...base, claudeLoggedIn: false }).login, true);
  // backend no ar mas Claude deslogado: dá para abrir (outro modelo da máquina pode responder), mas avisa e oferece o login
  const offLogged = describeProbe({ ...base, backendInstalled: true, backendListening: true, claudeLoggedIn: false });
  assert.deepEqual(pick(offLogged), { kind: "warn", install: null, canOpen: true });
  assert.equal(offLogged.login, true);
  assert.deepEqual(pick(describeProbe(base)), { kind: "warn", install: "install", canOpen: false });
});

test("estados do local", () => {
  const local = { ...base, host: "local" };
  assert.deepEqual(pick(describeProbe({ ...local, claudeLoggedIn: false })), { kind: "bad", install: null, canOpen: false });
  assert.deepEqual(pick(describeProbe({ ...local, backendInstalled: true })), { kind: "ok", install: null, canOpen: true });
  assert.equal(hostLabel("local"), "este Mac");
  assert.equal(hostLabel("colima"), "colima");
});

test("status line do Claude: o seletor não oferece nem avisa (o tutorial 15 instala)", () => {
  const up = { ...base, backendInstalled: true, backendListening: true, models: ["claudecode"] };
  assert.deepEqual(pick(describeProbe(up)), { kind: "ok", install: null, canOpen: true });
  const sem = describeProbe({ ...up, statusLine: false });
  assert.deepEqual(pick(sem), { kind: "ok", install: null, canOpen: true });
  assert.doesNotMatch(sem.text, /status line/);
  // Sem backend, o que se oferece é o backend; a status line vem depois.
  assert.deepEqual(pick(describeProbe({ ...base, statusLine: false })), { kind: "warn", install: "install", canOpen: false });
  const local = { ...base, host: "local", backendInstalled: true };
  assert.deepEqual(pick(describeProbe({ ...local, statusLine: false })), { kind: "ok", install: null, canOpen: true });
  assert.deepEqual(pick(describeProbe(local)), { kind: "ok", install: null, canOpen: true });
});

test("transcrição de áudio: o seletor não oferece nem avisa (o tutorial 3 cuida do áudio)", () => {
  const up = { ...base, backendInstalled: true, backendListening: true, models: ["claudecode"], gateway: "openclaw" };
  const sem = describeProbe({ ...up, audioIn: false });
  assert.deepEqual(pick(sem), { kind: "ok", install: null, canOpen: true });
  assert.doesNotMatch(sem.text, /transcrição/);
  assert.deepEqual(pick(describeProbe({ ...up, audioIn: false, statusLine: false })).install, null);
  assert.deepEqual(pick(describeProbe({ ...up, audioIn: true })).install, null);
  assert.doesNotMatch(describeProbe({ ...up, audioIn: null }).text, /transcrição/);
});

test("porta: backend da máquina em outra porta → 'Usar porta N' com um clique; só essa máquina muda", () => {
  const other = describeProbe({ ...base, backendInstalled: true, backendListening: true, backendPort: 8081, models: ["claudecode"] });
  assert.deepEqual(pick(other), { kind: "warn", install: "porta", canOpen: false });
  assert.equal(other.port, 8081);
  assert.match(other.text, /porta 8081, mas o app usa a 8080/);
  assert.match(other.text, /Usar porta 8081/);
  // Backend parado mas em outra porta: a porta vem antes de "reinstalar" (reinstalar na porta errada não resolveria).
  assert.deepEqual(pick(describeProbe({ ...base, backendInstalled: true, backendListening: false, backendPort: 8081 })), { kind: "warn", install: "porta", canOpen: false });
  // Mesma porta ou .env sem PORT: nada muda.
  assert.deepEqual(pick(describeProbe({ ...base, backendInstalled: true, backendListening: true, backendPort: 8080, models: ["claudecode"] })), { kind: "ok", install: null, canOpen: true });
  assert.equal(describeProbe({ ...base, backendInstalled: true, backendListening: true, backendPort: null, models: ["claudecode"] }).port, undefined);
});

test("porta ocupada sem backend nesta conta: instala na primeira livre e avisa; sem livre, manda trocar nas Configurações", () => {
  const busy = describeProbe({ ...base, portBusy: true, freePort: 8081 });
  assert.deepEqual(pick(busy), { kind: "warn", install: "install", canOpen: false });
  assert.equal(busy.port, 8081);
  assert.match(busy.text, /porta 8080 já está ocupada/);
  assert.match(busy.text, /instala na 8081/);
  const none = describeProbe({ ...base, portBusy: true, freePort: null });
  assert.deepEqual(pick(none), { kind: "bad", install: null, canOpen: false });
  assert.match(none.text, /Configurações/);
  // Porta ocupada mas pelo backend desta conta (instalado e na mesma porta): é o estado normal, sem aviso.
  assert.deepEqual(pick(describeProbe({ ...base, backendInstalled: true, backendListening: true, backendPort: 8080, portBusy: true, models: ["claudecode"] })), { kind: "ok", install: null, canOpen: true });
  // Sem login, o login vem antes da porta.
  assert.deepEqual(pick(describeProbe({ ...base, portBusy: true, freePort: 8081, claudeLoggedIn: false })), { kind: "bad", install: null, canOpen: false });
});

function pick(t) { return { kind: t.kind, install: t.install, canOpen: t.canOpen }; }

test("serviço meu-bot-backend no ar sem os arquivos no disco: explica e reinstala na porta do serviço, nunca instala outro ao lado", () => {
  const t = describeProbe({ ...base, backendSumiu: true, backendUnitPort: 8083, appPort: 8083, portBusy: true, freePort: 8084 });
  assert.deepEqual(pick(t), { kind: "warn", install: "reinstall", canOpen: false });
  assert.equal(t.port, 8083);
  assert.match(t.text, /arquivos do backend sumiram do disco/);
  assert.match(t.text, /responde na porta 8083/);
  assert.doesNotMatch(t.text, /8084/);
  // Sem a porta do processo, a do app.
  assert.equal(describeProbe({ ...base, backendSumiu: true, backendUnitPort: null }).port, 8080);
  // Vem antes do login: reinstalar não depende do Claude logado.
  assert.equal(describeProbe({ ...base, backendSumiu: true, backendUnitPort: 8083, claudeLoggedIn: false }).install, "reinstall");
});

test("backend de outro agente na pasta herdada: não é instalado; instalar vai para a porta livre e explica de quem é a 8080", () => {
  const t = describeProbe({ ...base, backendForeign: true, portBusy: true, freePort: 8081 });
  assert.equal(t.install, "install"); assert.equal(t.port, 8081); assert.match(t.text, /outro agente desta máquina/);
});

test("guarda do WhatsApp: o seletor não oferece nem avisa (o tutorial 8 cuida)", () => {
  const up = { ...base, backendInstalled: true, backendListening: true, models: ["claudecode"], gateway: "openclaw" };
  const sem = describeProbe({ ...up, guarda: false });
  assert.deepEqual(pick(sem), { kind: "ok", install: null, canOpen: true });
  assert.doesNotMatch(sem.text, /guarda/);
});

test("nome da máquina: o deste Mac vence o apelido gravado na máquina, que vence o nome SSH", async () => {
  const { hostLabel, setHostNicknames, setApelidoMaquina } = await import("../../dist/renderer/lib/probe-text.js");
  setHostNicknames({});
  assert.equal(hostLabel("meu-box-3"), "meu-box-3");
  assert.equal(setApelidoMaquina("meu-box-3", "Maria"), true, "mudou o nome mostrado");
  assert.equal(hostLabel("meu-box-3"), "Maria");
  assert.equal(setApelidoMaquina("meu-box-3", "Maria"), false, "o mesmo apelido não repinta");
  setHostNicknames({ "meu-box-3": "Mãe" });
  assert.equal(hostLabel("meu-box-3"), "Mãe", "o Renomear deste Mac vence");
  setHostNicknames({});
  setApelidoMaquina("meu-box-3", null);
  assert.equal(hostLabel("meu-box-3"), "meu-box-3");
});

test("Este Windows: o alias do WSL aparece como \"Este Windows\" até a pessoa dar um apelido", async () => {
  const { hostLabel, setHostNicknames, setAliasWsl } = await import("../../dist/renderer/lib/probe-text.js");
  setHostNicknames({});
  assert.equal(hostLabel("meu-bot-staging-wsl"), "meu-bot-staging-wsl");
  setAliasWsl("meu-bot-staging-wsl");
  assert.equal(hostLabel("meu-bot-staging-wsl"), "Este Windows");
  assert.equal(hostLabel("outra"), "outra");
  setHostNicknames({ "meu-bot-staging-wsl": "PC da sala" });
  assert.equal(hostLabel("meu-bot-staging-wsl"), "PC da sala");
  setHostNicknames({}); setAliasWsl(null);
  assert.equal(hostLabel("meu-bot-staging-wsl"), "meu-bot-staging-wsl");
});

test("textos por plataforma: \"este Mac\" vira \"este Windows\" no Windows, e o aviso da chave não manda copiar \"do outro Mac\"", async () => {
  const { ehWindows, nomeDesteComputador, nesteComputador, avisoChaveFaltando } = await import("../../dist/renderer/lib/plataforma.js");
  assert.equal(ehWindows("Win32"), true);
  assert.equal(ehWindows("MacIntel"), false);
  assert.equal(nomeDesteComputador(true), "este Windows");
  assert.equal(nomeDesteComputador(false), "este Mac");
  assert.equal(nesteComputador(true), "neste Windows");
  const win = avisoChaveFaltando(["~/.ssh/id_ed25519"], true);
  assert.match(win, /falta a chave ~\/\.ssh\/id_ed25519 neste Windows/);
  assert.doesNotMatch(win, /Mac/);
  assert.match(avisoChaveFaltando(["~/.ssh/id_ed25519"], false), /neste Mac: copie do outro Mac/);
});

test("endereço na lista: HostName do ~/.ssh/config, e o usuário só quando o alias não o diz", async () => {
  const { enderecoLabel } = await import("../../dist/renderer/lib/probe-text.js");
  assert.equal(enderecoLabel("agente-root", { hostName: "187.127.41.175", user: "root" }), " · 187.127.41.175");
  assert.equal(enderecoLabel("agente-box-lv", { hostName: "187.127.41.175", user: "box-lv" }), " · 187.127.41.175");
  assert.equal(enderecoLabel("vps", { hostName: "meu.box", user: "diego" }), " · meu.box · diego");
  assert.equal(enderecoLabel("vps", { hostName: "meu.box", user: null }), " · meu.box");
  assert.equal(enderecoLabel("vps", { hostName: null, user: "diego" }), "");
  assert.equal(enderecoLabel("10.0.0.5", { hostName: "10.0.0.5", user: "root" }), "");
  assert.equal(enderecoLabel("vps", undefined), "");
});

test("chave SSH da máquina mudou: não é 'fora do ar', e o texto diz o que fazer", () => {
  const p = describeProbe({ ...base, hostName: "187.127.41.175", reachable: false, hostKeyChanged: true, error: "a chave SSH da máquina mudou" });
  assert.deepEqual(pick(p), { kind: "bad", install: null, canOpen: false });
  assert.match(p.text, /chave SSH da máquina mudou/);
  assert.match(p.text, /reinstalado/);
  assert.match(p.text, /ssh-keygen -R 187\.127\.41\.175/);
  assert.doesNotMatch(p.text, /inacessível/);
  const fora = describeProbe({ ...base, hostName: "187.127.41.175", reachable: false, error: "timeout" });
  assert.match(fora.text, /vm \(187\.127\.41\.175\) inacessível/);
  const ok = describeProbe({ ...base, hostName: "187.127.41.175", backendInstalled: true, backendListening: true, models: ["claudecode"] });
  assert.match(ok.text, /box@vm \(187\.127\.41\.175\) · Debian 13/);
});

test("este Mac sem o Claude Code: o modo grátis abre a máquina ou é oferecido", () => {
  const mac = { ...base, host: "local", os: "macOS 25.6.0", arch: "arm64", backendInstalled: true, claudePath: null, claudeLoggedIn: false };
  const comClaude = "/Users/x/.local/bin/claude";

  // Modo grátis possível e ainda não instalado: não abre, e o botão "Usar o modo grátis" aparece.
  const possivel = describeProbe({ ...mac, modoGratis: "possivel" });
  assert.deepEqual(pick(possivel), { kind: "bad", install: "mac", canOpen: false });
  assert.equal(possivel.rotulo, "Instalar Claude Code", "quem tem assinatura instala o Claude Code no mesmo cartão");
  assert.equal(possivel.gratis, true);
  assert.equal(possivel.login, false, "sem Claude Code não há o que logar");
  assert.match(possivel.text, /Claude Code não encontrado.*Usar o modo grátis/);
  // Claude Code instalado e deslogado: os dois botões.
  const deslogado = describeProbe({ ...mac, claudePath: comClaude, modoGratis: "possivel" });
  assert.equal(deslogado.gratis, true);
  assert.equal(deslogado.login, true);
  assert.equal(deslogado.install, null, "Claude Code instalado: nada a instalar, só o login");
  assert.match(deslogado.text, /Claude Code não está logado/);

  // Modo grátis instalado: este Mac abre sem o Claude Code, e o botão de instalar some.
  const instalado = describeProbe({ ...mac, modoGratis: "instalado" });
  assert.deepEqual(pick(instalado), { kind: "ok", install: null, canOpen: true });
  assert.equal(instalado.gratis, undefined);
  assert.match(instalado.text, /modo grátis instalado \(Ollama\)/);
  assert.equal(describeProbe({ ...mac, claudePath: comClaude, modoGratis: "instalado" }).login, true, "deslogado continua podendo entrar no Claude");

  // Onde o modo grátis não é oferecido (estável, Mac Intel): exatamente como antes.
  for (const p of [mac, { ...mac, modoGratis: null }]) {
    const t = describeProbe(p);
    assert.deepEqual(pick(t), { kind: "bad", install: "mac", canOpen: false });
    assert.equal(t.gratis, undefined);
    assert.equal(t.text, '✗ este Mac · Claude Code não encontrado. "Instalar Claude Code" instala em ~/.local/bin, sem senha de administrador.');
  }
  assert.equal(describeProbe({ ...mac, claudePath: comClaude }).text, "✗ este Mac · Claude Code não está logado", "deslogado: como antes");
  // Sem Node o backend local não sobe: o modo grátis não resolve, nem instalado.
  const semNode = describeProbe({ ...mac, error: "Node.js não encontrado neste Mac", modoGratis: "instalado" });
  assert.equal(semNode.canOpen, false);
  assert.equal(semNode.gratis, undefined);
  // Sem Node a pessoa não fica presa: um botão instala o que falta (o Node e, se também faltar, o Claude Code).
  assert.equal(semNode.install, "mac");
  assert.equal(semNode.rotulo, "Instalar Node e Claude Code");
  assert.match(semNode.text, /faltam o Node\.js e o Claude Code.*sem senha de administrador/);
  const soNode = describeProbe({ ...mac, claudePath: comClaude, claudeLoggedIn: true, error: "Node.js não encontrado neste Mac" });
  assert.deepEqual(pick(soNode), { kind: "bad", install: "mac", canOpen: false });
  assert.equal(soNode.rotulo, "Instalar Node");
  assert.match(soNode.text, /^✗ este Mac · falta o Node\.js\. "Instalar Node" baixa o Node para a sua pasta/);
  // Claude Code logado: nada muda.
  const logado = describeProbe({ ...mac, claudePath: comClaude, claudeLoggedIn: true, modoGratis: "possivel" });
  assert.equal(logado.canOpen, true);
  assert.equal(logado.install, null);
  assert.equal(logado.gratis, undefined);
  assert.match(logado.text, /Claude Code logado/);
  // Máquina por SSH deslogada: o modo grátis é só deste Mac.
  const remota = describeProbe({ ...base, backendInstalled: true, backendListening: true, claudeLoggedIn: false, modoGratis: "possivel" });
  assert.equal(remota.gratis, undefined);
  assert.equal(remota.login, true);
});


test("fatos: a máquina pronta sai em campos para a grade do seletor; aviso e erro ficam só no texto", () => {
  const pronta = describeProbe({ ...base, host: "agente", hostName: "203.0.113.7", user: "root", backendInstalled: true, backendListening: true, gateway: "hermes", models: ["claudecode", "agente"] });
  assert.deepEqual(pronta.fatos, {
    quem: "root@agente", endereco: "203.0.113.7",
    itens: [{ rotulo: "Sistema", valor: "Debian 13" }, { rotulo: "Arquitetura", valor: "x86_64" }, { rotulo: "Hermes", valor: "backend instalado e ouvindo", ponto: true }],
    modelos: ["claudecode", "agente"],
  });
  // O texto por extenso continua inteiro: é o que se copia e o que a vista simples põe na dica.
  assert.match(pronta.text, /^✓ root@agente \(203\.0\.113\.7\) · Debian 13 · x86_64 · Hermes · backend instalado e ouvindo · modelos: claudecode, agente/);
  // Sem agente de WhatsApp o rótulo é "Backend"; sem HostName próprio, sem endereço; pod do Grok Bot ganha o campo "Tipo".
  const semAgente = describeProbe({ ...base, hostName: null, backendInstalled: true, backendListening: true, grokPod: true, os: null }).fatos;
  assert.equal(semAgente.endereco, null);
  assert.deepEqual(semAgente.itens, [{ rotulo: "Arquitetura", valor: "x86_64" }, { rotulo: "Tipo", valor: "computador do Grok Bot" }, { rotulo: "Backend", valor: "instalado e ouvindo", ponto: true }]);
  assert.deepEqual(semAgente.modelos, []);
  // "este Mac": Node, Claude Code e o backend, que sobe com a janela (ou já está no ar).
  const mac = describeProbe({ ...base, host: "local", user: "ana", os: "macOS 26", arch: "arm64" }).fatos;
  assert.equal(mac.quem, "ana@mac");
  assert.deepEqual(mac.itens.map((i) => `${i.rotulo}: ${i.valor}`), ["Sistema: macOS 26", "Arquitetura: arm64", "Node: v24", "Claude Code: logado", "Backend: sobe com a janela"]);
  assert.deepEqual(describeProbe({ ...base, host: "local", backendListening: true }).fatos.itens.at(-1), { rotulo: "Backend", valor: "no ar agora", ponto: true });
  // O que não está pronto não tem grade: o cartão mostra o texto.
  for (const p of [{ ...base, reachable: false, error: "timeout" }, { ...base, backendInstalled: true }, { ...base, backendInstalled: true, backendListening: true, claudeLoggedIn: false }, { ...base, host: "local", claudePath: null }]) assert.equal(describeProbe(p).fatos, undefined);
});
