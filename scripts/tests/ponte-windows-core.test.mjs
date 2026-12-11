// Ponte local no Windows (src/main/ponte-local/ponte-windows-core.ts): a pasta que pode ser escolhida, os arquivos da
// distro WSL da ponte, os scripts de subida e de teste, e a leitura do autoteste.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
const W = createRequire(import.meta.url)("../../dist/main/ponte-local/ponte-windows-core.js");

const C = { home: "C:\\Users\\Ana", dadosDoApp: "C:\\Users\\Ana\\AppData\\Roaming\\meu-bot-compartilhado" };
const PUB = `ssh-ed25519 ${"A".repeat(68)} meu-bot-ponte-local`;

test("conferirPastaWindows: aceita uma pasta de trabalho; recusa disco, pasta pessoal, AppData, escondida, sistema, outra conta, rede", () => {
  for (const ok of ["C:\\Users\\Ana\\Projetos\\site", "c:\\users\\ana\\Desktop\\Minha Pasta", "D:\\trabalho", "C:\\Users\\Public\\Compartilhada", "C:\\Users\\Ana\\Projetos\\site\\"]) assert.deepEqual(W.conferirPastaWindows(ok, C), { ok: true }, ok);
  const recusa = (p, re) => { const r = W.conferirPastaWindows(p, C); assert.equal(r.ok, false, p); assert.match(r.motivo, re, p); };
  recusa("C:\\", /disco inteiro/);
  recusa("D:", /disco inteiro/);
  recusa("C:\\Users\\Ana", /pasta pessoal inteira/);
  recusa("c:\\USERS\\ana\\", /pasta pessoal inteira/);
  recusa("C:\\Users", /contém a sua pasta pessoal/);
  recusa("C:\\Users\\Ana\\AppData\\Local\\x", /AppData/);
  recusa("C:\\Users\\Ana\\.ssh", /escondidas/);
  recusa("C:\\Users\\Bruno\\Documents", /outra conta/);
  recusa("C:\\Windows\\Temp", /sistema/);
  recusa("C:\\Program Files\\x", /sistema/);
  recusa("D:\\Program Files (x86)", /sistema/);
  recusa("C:\\ProgramData\\x", /sistema/);
  recusa("\\\\servidor\\pasta", /rede/);
  recusa("C:\\Users\\Ana\\proj\nx", /caractere/);
  recusa("/Users/ana/proj", /disco/);
});

test("pastaNaDistro: no nível pasta é sempre /pasta; no completo, o mesmo lugar pela automontagem", () => {
  assert.equal(W.pastaNaDistro("C:\\Users\\Ana\\Minha Pasta", "pasta"), "/pasta");
  assert.equal(W.pastaNaDistro("C:\\Users\\Ana\\Minha Pasta", "completo"), "/mnt/c/Users/Ana/Minha Pasta");
  assert.equal(W.pastaNaDistro("D:\\x\\", "completo"), "/mnt/d/x");
  assert.equal(W.distroDaPonte("meu-bot-compartilhado"), "meu-bot-compartilhado-ponte");
});

test("wsl.conf: no nível pasta, sem discos e sem interop; no completo, com os dois; usuário ponte e sem systemd nos dois", () => {
  const pasta = W.wslConfDaPonte("pasta"), completo = W.wslConfDaPonte("completo");
  assert.match(pasta, /\[automount\]\nenabled = false\n/);
  assert.match(pasta, /\[interop\]\nenabled = false\nappendWindowsPath = false/);
  assert.match(completo, /\[automount\]\nenabled = true\n/);
  assert.match(completo, /\[interop\]\nenabled = true\n/);
  assert.match(completo, /appendWindowsPath = true/, "no completo os programas do Windows pelo nome");
  for (const t of [pasta, completo]) { assert.match(t, /mountFsTab = false/); assert.match(t, /systemd = false/); assert.match(t, /default = ponte/); }
});

test("sshd da ponte: só 127.0.0.1, só a chave, só o usuário ponte, tudo pelo invólucro, sem encaminhamento", () => {
  const s = W.sshdConfigPonteWin(22990);
  for (const l of ["Port 22990", "ListenAddress 127.0.0.1", "AllowUsers ponte", "PasswordAuthentication no", "PermitRootLogin no", "AllowTcpForwarding no", "AllowStreamLocalForwarding no", "X11Forwarding no", "PermitTunnel no", "ForceCommand /etc/ssh/meu-bot-ponte/involucro.sh", "Subsystem sftp meu-bot-ponte-sftp"]) assert.ok(s.split("\n").includes(l), l);
  assert.throws(() => W.sshdConfigPonteWin(22), /porta/);
});

test("scripts da distro: bash válido; a subida monta só a pasta (nível pasta), grava a chave com restrict e vigia a entrada padrão", () => {
  const bashOk = (s, nome) => { const r = spawnSync("bash", ["-n"], { input: s, encoding: "utf8" }); assert.equal(r.status, 0, `${nome}: ${r.stderr}`); };
  bashOk(W.scriptPreparoPonte(), "preparo");
  bashOk(W.involucroPonteWin(), "invólucro");
  assert.match(W.involucroPonteWin(), /\[ -d "\$W\/System32" \] && export PATH="\$PATH:\$W\/System32/, "completo: cmd.exe e explorer.exe pelo nome nas sessões do sshd");
  bashOk(W.scriptGravarWslConf("pasta"), "wsl.conf");
  const pasta = W.scriptLigarPonte({ pastaWindows: "C:\\Users\\Ana\\Minha Pasta d'Ana", acesso: "pasta", porta: 22990, publicaDaMaquina: PUB });
  bashOk(pasta, "ligar pasta");
  assert.match(pasta, /mount -t drvfs 'C:\\Users\\Ana\\Minha Pasta d'\\''Ana' \/pasta -o "metadata,uid=\$\(id -u ponte\),gid=\$\(id -g ponte\)"/);
  assert.match(pasta, /restrict,pty ssh-ed25519 A{68} meu-bot-ponte-local/);
  assert.match(pasta, /read -r -t 5 _; RC=\$\?/);
  assert.match(pasta, /chmod 700 \/run\/WSL \|\| erro/, "nível pasta: o canal de interop trancado para o root");
  assert.match(pasta, /echo "MB:sshd=ok"/);
  const completo = W.scriptLigarPonte({ pastaWindows: "C:\\Users\\Ana\\proj", acesso: "completo", porta: 22990, publicaDaMaquina: PUB });
  bashOk(completo, "ligar completo");
  assert.doesNotMatch(completo, /mount -t drvfs/);
  assert.doesNotMatch(completo, /chmod 700 \/run\/WSL/, "no completo os programas do Windows rodam");
  assert.match(completo, /'\/mnt\/c\/Users\/Ana\/proj'/);
  assert.throws(() => W.scriptLigarPonte({ pastaWindows: "C:\\x", acesso: "pasta", porta: 22990, publicaDaMaquina: "ssh-rsa AAAA" }), /ed25519/);
  for (const a of ["pasta", "completo"]) bashOk(W.scriptAutotestePonte(a, "abc12345"), `autoteste ${a}`);
  assert.throws(() => W.scriptAutotestePonte("pasta", "x; rm"), /segredo/);
  assert.match(W.scriptPreparoPonte(), /gpasswd -d ponte "\$g"/);
  assert.match(W.scriptPreparoPonte(), /rm -f \/etc\/sudoers.d\/ponte/);
  assert.match(W.scriptPreparoPonte(), /usermod -p '\*' ponte/, "conta não travada: com UsePAM no o sshd recusaria a chave");
});

test("subida de verdade (bash, sem WSL): a entrada padrão fechada encerra a vigia", () => {
  // Só o laço da vigia, com um "sshd" de mentira: prova que EOF na entrada derruba e que sem EOF ele espera.
  const laco = W.scriptLigarPonte({ pastaWindows: "C:\\x", acesso: "completo", porta: 22990, publicaDaMaquina: PUB }).split("\n").slice(-6).join("\n");
  const r = spawnSync("bash", ["-c", `sleep 30 & S=$!\n${laco}\nkill $S; echo saiu`], { input: "", encoding: "utf8", timeout: 10_000 });
  assert.equal(r.stdout.trim(), "saiu");
});

test("lerAutotestePonte: nível pasta só liga com tudo isolado; completo basta abrir na pasta e gravar", () => {
  const BOM = ["MB:na-pasta=sim", "MB:dentro=sim", "MB:root=nao", "MB:sudo=nao", "MB:montagens=/pasta ", "MB:ve-c=nao", "MB:interop=nao", "MB:monta=nao", "MB:fim"];
  assert.deepEqual(W.lerAutotestePonte(BOM.join("\r\n"), "pasta"), { ok: true });
  const troca = (de, para) => BOM.map((l) => (l === de ? para : l)).join("\n");
  const falha = (saida, re) => { const r = W.lerAutotestePonte(saida, "pasta"); assert.equal(r.ok, false); assert.match(r.motivo, re); };
  falha(troca("MB:sudo=nao", "MB:sudo=sim"), /sudo/);
  falha(troca("MB:montagens=/pasta ", "MB:montagens=/mnt/c /pasta "), /montado/);
  falha(troca("MB:ve-c=nao", "MB:ve-c=sim"), /C:/);
  falha(troca("MB:interop=nao", "MB:interop=sim"), /programas do Windows/);
  falha(troca("MB:monta=nao", "MB:monta=sim"), /montar/);
  falha(troca("MB:root=nao", "MB:root=sim"), /administrador/);
  falha(troca("MB:dentro=sim", "MB:dentro=nao Permission denied"), /gravar/);
  falha(BOM.slice(0, -1).join("\n"), /não terminou/);
  falha(troca("MB:sudo=nao", "MB:outra=x"), /sudo/);
  assert.deepEqual(W.lerAutotestePonte("MB:na-pasta=sim\nMB:dentro=sim\nMB:root=nao\nMB:fim", "completo"), { ok: true });
  assert.equal(W.lerAutotestePonte("MB:na-pasta=nao\nMB:dentro=sim\nMB:root=nao\nMB:fim", "completo").ok, false);
  assert.equal(W.preparoEmDia(`${W.VERSAO_PREPARO_PONTE}\n`), true);
  assert.equal(W.preparoEmDia("0"), false);
});

test("comandoGravarArquivo: grava o script da subida inteiro, mesmo com here-documents dentro (o que cortava na prova do Windows)", async () => {
  const fs = await import("node:fs"); const os = await import("node:os"); const path = await import("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ponte-grava-"));
  try {
    const script = W.scriptLigarPonte({ pastaWindows: "C:\\Users\\Ana\\proj", acesso: "pasta", porta: 22990, publicaDaMaquina: PUB });
    assert.match(script, /<<'MEUBOTFIM'/, "o script tem here-document próprio");
    const destino = path.join(dir, "ponte-ligar.sh");
    const r = spawnSync("bash", ["-s"], { input: W.comandoGravarArquivo(destino, script, "700"), encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /gravado-ok/);
    assert.equal(fs.readFileSync(destino, "utf8"), script);
    assert.equal(fs.statSync(destino).mode & 0o777, 0o700);
    const comMarca = "a\nMEUBOTARQ0\nb\n";
    const r2 = spawnSync("bash", ["-s"], { input: W.comandoGravarArquivo(path.join(dir, "x"), comMarca, "644"), encoding: "utf8" });
    assert.equal(r2.status, 0); assert.equal(fs.readFileSync(path.join(dir, "x"), "utf8"), comMarca);
    assert.throws(() => W.comandoGravarArquivo("/tmp/a b", "x", "700"), /caminho/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
