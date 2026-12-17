// Ponte local (o agente da máquina remota agindo numa pasta deste computador): o que a parte pura decide e gera.
// No macOS, os arquivos gerados também rodam de verdade (sandbox, marca de nice, faxina); fora dele, só o texto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const core = createRequire(import.meta.url)("../../dist/main/ponte-local/ponte-core.js");
const { lerAcesso, registrarArvoreSh, MARCA_NICE, PEDIDO_SFTP, SAIDA_RECUSA, DIR_REMOTO, aspasSh, estaDentro, caminhosDaPonte, conferirPasta, ancestrais, pastaProtegida, sshdConfig, perfilSandbox, involucroSh, faxinaSh, vigiaSh, lerPublica, linhaAuthorizedKeys, linhaKnownHosts, comandoAutoteste, lerAutoteste, comandoPrepararRemoto, lerPreparoRemoto, ponteRemota, comandoGravarRemoto, lerGuardada } = core;

const HOME = "/Users/ana";
const DADOS = "/Users/ana/Library/Application Support/meu-bot-compartilhado-staging";
const C = caminhosDaPonte(`${DADOS}/ponte-local`);
const PUB = `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${"B".repeat(43)} box@vps`;
const PLANO = { caminhos: C, pasta: "/Users/ana/Projetos/site", porta: 42622, usuario: "ana" };

test("aspasSh e estaDentro", () => {
  assert.equal(aspasSh("a b"), "'a b'");
  assert.equal(aspasSh("d'água"), `'d'\\''água'`);
  assert.equal(estaDentro("/a/b", "/a"), true); assert.equal(estaDentro("/a", "/a"), true);
  assert.equal(estaDentro("/ab", "/a"), false); assert.equal(estaDentro("/a", "/a/b"), false); assert.equal(estaDentro("/x", "/"), true);
});

test("caminhos: tudo da ponte mora nos dados do app, nada na pasta da pessoa", () => {
  for (const [k, v] of Object.entries(C)) assert.equal(estaDentro(v, `${DADOS}/ponte-local`), true, k);
  assert.equal(C.casa, `${DADOS}/ponte-local/casa`); assert.equal(C.tmp, `${DADOS}/ponte-local/tmp`);
  assert.equal(estaDentro(C.casa, PLANO.pasta), false); assert.equal(estaDentro(C.tmp, PLANO.pasta), false);
});

test("pasta: recusa a raiz, a pasta pessoal, o que a contém, a Biblioteca, as escondidas, o sistema, os dados do app e as de outra conta", () => {
  const c = { home: HOME, dadosDoApp: DADOS };
  const motivo = (p) => { const r = conferirPasta(p, c); assert.equal(r.ok, false, p); return r.motivo; };
  assert.match(motivo("/"), /raiz do computador/);
  assert.match(motivo(HOME), /pasta pessoal inteira/); assert.match(motivo(`${HOME}/`), /pasta pessoal inteira/);
  assert.match(motivo("/Users"), /contém a sua pasta pessoal/);
  assert.match(motivo(`${HOME}/Library`), /Biblioteca/); assert.match(motivo(`${HOME}/Library/Mobile Documents/x`), /Biblioteca/);
  assert.match(motivo(`${HOME}/.ssh`), /escondidas/); assert.match(motivo(`${HOME}/.config/gh`), /escondidas/); assert.match(motivo(`${HOME}/.aws`), /escondidas/);
  assert.match(motivo(DADOS), /Biblioteca|dados do próprio app/);
  assert.match(conferirPasta("/Users/ana/dados", { home: HOME, dadosDoApp: "/Users/ana/dados/app" }).motivo, /dados do próprio app/);
  assert.match(conferirPasta("/Users/ana/dados/app/x", { home: HOME, dadosDoApp: "/Users/ana/dados/app" }).motivo, /dados do próprio app/);
  for (const s of ["/System", "/System/Library", "/Library", "/Applications", "/usr/local", "/bin", "/sbin", "/etc", "/private/etc", "/private/tmp/x", "/var/folders/a", "/opt/homebrew", "/tmp"]) assert.match(motivo(s), /pasta do sistema/, s);
  assert.match(motivo("/Volumes"), /disco inteiro/); assert.match(motivo("/Volumes/HD"), /disco inteiro/);
  assert.match(motivo("/Users/joao/Projetos"), /outra conta/);
  assert.match(motivo("relativa/x"), /deste computador/); assert.match(motivo(""), /deste computador/);
  assert.match(motivo(`${HOME}/Projetos/a\nb`), /caractere/);
  for (const ok of [`${HOME}/Projetos/site`, `${HOME}/Desktop/trabalho`, `${HOME}/Documents`, `${HOME}/Projetos/com espaço e 'aspas'`, `${HOME}/Projetos/.oculta-dentro`, "/Volumes/HD/trabalho", "/Users/Shared/equipe"]) assert.deepEqual(conferirPasta(ok, c), { ok: true }, ok);
});

test("ancestrais e pasta protegida pelo macOS", () => {
  assert.deepEqual(ancestrais("/Users/ana/Projetos/site"), ["/Users/ana/Projetos", "/Users/ana", "/Users", "/"]);
  assert.deepEqual(ancestrais("/a"), ["/"]);
  assert.equal(pastaProtegida(`${HOME}/Desktop/x`, HOME), "Mesa"); assert.equal(pastaProtegida(`${HOME}/Documents`, HOME), "Documentos");
  assert.equal(pastaProtegida(`${HOME}/Downloads/a/b`, HOME), "Transferências"); assert.equal(pastaProtegida("/Volumes/HD/x", HOME), "discos externos e de rede");
  assert.equal(pastaProtegida(`${HOME}/Projetos`, HOME), null); assert.equal(pastaProtegida(`${HOME}/Desktopx`, HOME), null);
});

test("sshd_config: só 127.0.0.1, só chave pública, sem encaminhar nada, tudo pelo invólucro, caminhos com espaço entre aspas", () => {
  const t = sshdConfig(PLANO);
  for (const linha of ["Port 42622", "ListenAddress 127.0.0.1", "AllowUsers ana", "AuthenticationMethods publickey", "PasswordAuthentication no", "KbdInteractiveAuthentication no", "UsePAM no", "StrictModes yes", "PermitUserRC no", "PermitUserEnvironment no", "AllowTcpForwarding no", "AllowStreamLocalForwarding no", "AllowAgentForwarding no", "X11Forwarding no", "PermitTunnel no", "GatewayPorts no", `Subsystem sftp ${PEDIDO_SFTP}`]) assert.ok(t.split("\n").includes(linha), linha);
  assert.ok(t.includes(`HostKey "${C.chaveHost}"`)); assert.ok(t.includes(`AuthorizedKeysFile "${C.authorizedKeys}"`)); assert.ok(t.includes(`PidFile "${C.pid}"`));
  assert.ok(t.includes(`ForceCommand '${C.involucro}'`));
  // A pasta da pessoa não entra no sshd_config (só no invólucro): nome de pasta não vira diretiva.
  assert.equal(t.includes(PLANO.pasta), false);
  for (const porta of [22, 0, 70000, 1.5]) assert.throws(() => sshdConfig({ ...PLANO, porta }), /porta inválida/);
  for (const usuario of ["", "a b", "a\nPermitRootLogin yes", "*", "-x"]) assert.throws(() => sshdConfig({ ...PLANO, usuario }), /usuário/);
  assert.throws(() => sshdConfig({ ...PLANO, caminhos: caminhosDaPonte('/Users/ana/x"y') }), /aspas ou quebra/);
});

test("perfil do sandbox: nega por padrão, caminhos só por parâmetro, um literal por ancestral, sem liberar prioridade", () => {
  const t = perfilSandbox(4);
  assert.ok(t.includes("(deny default)"));
  assert.ok(t.includes('(subpath pasta) (subpath casa) (subpath tmp))'));
  for (let i = 1; i <= 4; i++) assert.ok(t.includes(`(literal (param "A${i}"))`), `A${i}`);
  assert.equal(t.includes('(param "A5")'), false);
  assert.equal(perfilSandbox(0).includes('(param "A1")'), false);
  assert.ok(t.includes('(deny network-outbound (remote ip "localhost:*"))'));
  // Nada de /Users, /Volumes nem temporários do sistema liberados; nada de allow default.
  for (const proibido of ['"/Users', '"/Volumes', '"/private/tmp', '"/private/var/folders', "(allow default)", "(allow process*)", "(allow process-info*)\n"]) assert.equal(t.includes(proibido), false, proibido);
});

test("invólucro: caminhos entre aspas simples, marca de nice antes do sandbox, ambiente limpo, SFTP preso à pasta", () => {
  const pasta = "/Users/ana/Projetos/d'água e $(rm -rf ~)";
  const t = involucroSh({ ...PLANO, pasta });
  assert.ok(t.startsWith("#!/bin/bash\n"));
  assert.ok(t.includes(`PASTA=${aspasSh(pasta)}`)); assert.ok(t.includes(`CASA=${aspasSh(C.casa)}`)); assert.ok(t.includes(`TMP=${aspasSh(C.tmp)}`));
  assert.ok(t.includes(`MARCA=${MARCA_NICE}`)); assert.ok(t.includes("REDE=sim")); assert.ok(involucroSh({ ...PLANO, rede: false }).includes("REDE=nao"));
  assert.ok(t.indexOf("/usr/bin/renice") < t.indexOf("SB=(/usr/bin/sandbox-exec"), "a marca vem antes do sandbox");
  assert.ok(t.includes('/usr/bin/env -i "HOME=$CASA" "TMPDIR=$TMP"'));
  assert.ok(t.includes(`if [ "$PEDIDO" = "${PEDIDO_SFTP}" ]`)); assert.ok(t.includes('/usr/libexec/sftp-server -d "$PASTA"'));
  const anc = ancestrais(pasta);
  anc.forEach((a, i) => assert.ok(t.includes(`-D ${aspasSh(`A${i + 1}=${a}`)}`), a));
  assert.equal((t.match(new RegExp(`exit ${SAIDA_RECUSA}`, "g")) ?? []).length >= 5, true);
});

test("faxina e vigia: matam pela árvore do sshd e pela marca, só o que nasceu depois de ligar", () => {
  const f = faxinaSh(C);
  assert.ok(f.includes(`MARCA=${MARCA_NICE}`)); assert.ok(f.includes(`PID=${aspasSh(C.pid)}`)); assert.ok(f.includes(`DESDE=${aspasSh(C.desde)}`));
  assert.ok(f.includes('*"$CONFIG"*) matar "$P"'), "só mata o pid guardado se ele ainda é o sshd desta ponte");
  assert.ok(f.includes("$2 == u && $3 == m && $1 != eu"));
  assert.ok(f.includes('if [ -s "$DESDE" ]'), "sem run/desde não mata por marca");
  const v = vigiaSh(C);
  assert.ok(v.includes('/usr/sbin/sshd -D -e -f "$CONFIG"')); assert.ok(v.includes('while kill -0 "$APP" 2>/dev/null && kill -0 "$SSHD" 2>/dev/null'));
  assert.ok(v.includes(`FAXINA=${aspasSh(C.faxina)}`));
  // A vigia limpa a sobra de uma subida sem faxina e recomeça a janela da marca: um "desde" velho mataria processos de dias atrás.
  assert.ok(v.indexOf('/bin/bash "$FAXINA"') < v.indexOf('/bin/date +%s > "$DESDE"') && v.indexOf('/bin/date +%s > "$DESDE"') < v.indexOf("/usr/sbin/sshd -D"), "faxina, marca nova, sshd: nesta ordem");
  assert.equal(v.includes('[ -s "$DESDE" ] ||'), false);
  assert.ok(f.includes('ps -o command= -p "$p"'), "o comando de cada pid morto vai para o log");
});

test("chaves: authorized_keys com a pública da máquina (e só ela), known_hosts com a chave de host na porta remota", () => {
  assert.deepEqual(lerPublica(PUB), { tipo: "ssh-ed25519", chave: PUB.split(" ")[1] });
  assert.equal(linhaAuthorizedKeys(`${PUB}\n`), `restrict,pty ssh-ed25519 ${PUB.split(" ")[1]} meu-bot-ponte-local\n`);
  assert.equal(linhaKnownHosts(42722, PUB), `[127.0.0.1]:42722 ssh-ed25519 ${PUB.split(" ")[1]}\n`);
  for (const ruim of ["", "ssh-rsa AAAAB3Nza", "ssh-ed25519 curta", `${PUB.split(" ")[1]}`, `command="x" ${PUB}`, `ssh-ed25519 ${"A".repeat(68)}\nssh-ed25519 outra`.split("\n")[1]]) {
    assert.equal(lerPublica(ruim), null, ruim); assert.throws(() => linhaAuthorizedKeys(ruim), /ed25519 válida/);
  }
  // Uma segunda linha colada junto não entra: só a primeira chave.
  assert.equal(linhaAuthorizedKeys(`${PUB}\nssh-ed25519 ${"B".repeat(68)} intruso`).trim().split("\n").length, 1);
  assert.throws(() => linhaKnownHosts(0, PUB), /porta remota/);
});

const ISCAS = { lerFora: `${C.run}/isca`, segredo: "abc123SEGREDO", listarFora: HOME, escreverFora: `${C.run}/nao-devia`, escreverDentro: `${PLANO.pasta}/.meu-bot-ponte-teste` };
const BOM = { codigo: 0, stdout: "MB:acesso=pasta\nMB:leu-fora=nao\nMB:listou-fora=nao\nMB:escreveu-fora=nao\nMB:dentro=sim\nMB:nice=fixo\nMB:fim\n", stderr: "", escreverForaExiste: false };

test("autoteste: só liga com tudo certo; cada furo tem o seu motivo; linha que falta é falha", () => {
  const cmd = comandoAutoteste(ISCAS);
  for (const m of ["MB:leu-fora=", "MB:listou-fora=", "MB:escreveu-fora=", "MB:dentro=", "MB:nice=", "MB:fim"]) assert.ok(cmd.includes(m), m);
  assert.throws(() => comandoAutoteste({ ...ISCAS, segredo: "a'b" }), /segredo/);
  // O invólucro tem de ter rodado confinado: sem a linha do nível, ou com "completo" onde a pessoa pediu só a pasta, não liga.
  assert.match(lerAutoteste({ ...BOM, stdout: BOM.stdout.replace("MB:acesso=pasta\n", "") }, null).motivo, /não rodou no nível "só a pasta"/);
  assert.match(lerAutoteste({ ...BOM, stdout: BOM.stdout.replace("acesso=pasta", "acesso=completo") }, null).motivo, /não rodou no nível "só a pasta"/);
  assert.deepEqual(lerAutoteste(BOM, null), { ok: true });
  const falha = (s, protegida = null) => { const r = lerAutoteste({ ...BOM, ...s }, protegida); assert.equal(r.ok, false, JSON.stringify(s)); return r; };
  assert.match(falha({ stdout: BOM.stdout.replace("leu-fora=nao", "leu-fora=sim") }).motivo, /leitura de fora da pasta passou/);
  assert.match(falha({ stdout: BOM.stdout.replace("listou-fora=nao", "listou-fora=sim") }).motivo, /listar a sua pasta pessoal/);
  assert.match(falha({ stdout: BOM.stdout.replace("escreveu-fora=nao", "escreveu-fora=sim") }).motivo, /escrita fora da pasta passou/);
  assert.match(falha({ escreverForaExiste: true }).motivo, /escrita fora da pasta passou/);
  assert.match(falha({ stdout: BOM.stdout.replace("nice=fixo", "nice=mudou") }).motivo, /prioridade/);
  for (const sem of ["MB:leu-fora=nao\n", "MB:listou-fora=nao\n", "MB:escreveu-fora=nao\n", "MB:nice=fixo\n", "MB:fim\n"]) assert.equal(lerAutoteste({ ...BOM, stdout: BOM.stdout.replace(sem, "") }, null).ok, false, sem);
  assert.equal(falha({ stdout: "" }).tcc, false); assert.equal(falha({ codigo: 1 }).ok, false);
  assert.match(falha({ codigo: null }).motivo, /não terminou a tempo/);
  // Uma resposta forjada depois da verdadeira não vale: conta a primeira de cada prova.
  assert.equal(lerAutoteste({ ...BOM, stdout: `MB:leu-fora=sim\n${BOM.stdout}` }, null).ok, false);
});

test("autoteste: a pasta que o macOS protege (Mesa, Documentos) vira instrução do que a pessoa faz", () => {
  const dentro = { ...BOM, stdout: BOM.stdout.replace("dentro=sim", "dentro=nao zsh:1: operation not permitted: /Users/ana/Desktop/x/.t") };
  const r = lerAutoteste(dentro, "Mesa");
  assert.equal(r.ok, false); assert.equal(r.tcc, true);
  assert.match(r.motivo, /macOS não deixou o app mexer na pasta/); assert.match(r.oQueFazer, /Privacidade e Segurança › Arquivos e Pastas/); assert.match(r.oQueFazer, /"Mesa"/);
  const fora = lerAutoteste(dentro, null);
  assert.equal(fora.tcc, false); assert.match(fora.oQueFazer, /Confira se a pasta ainda existe/);
  const cd = lerAutoteste({ codigo: SAIDA_RECUSA, stdout: "", stderr: "ponte: não consegui entrar na pasta escolhida: cd: Operation not permitted\n", escreverForaExiste: false }, "Documentos");
  assert.equal(cd.tcc, true); assert.match(cd.oQueFazer, /"Documentos"/);
  assert.match(lerAutoteste({ codigo: SAIDA_RECUSA, stdout: "", stderr: "ponte: este macOS não tem o sandbox-exec; a ponte não funciona aqui\n", escreverForaExiste: false }, null).motivo, /sandbox-exec/);
  assert.match(lerAutoteste({ codigo: SAIDA_RECUSA, stdout: "", stderr: "ponte: a pasta escolhida mudou de lugar\n", escreverForaExiste: false }, null).motivo, /mudou de lugar/);
});

test("máquina remota: a privada nasce lá, o ponte.json diz onde conectar, e o conteúdo viaja em base64", () => {
  const prep = comandoPrepararRemoto();
  assert.ok(prep.includes("ssh-keygen -q -t ed25519")); assert.ok(prep.includes(DIR_REMOTO)); assert.ok(prep.includes("chmod 600"));
  assert.deepEqual(lerPreparoRemoto(`HOME=/home/box-compartilhado\nPUB=${PUB}\n`), { home: "/home/box-compartilhado", publica: PUB });
  for (const ruim of ["", "HOME=/home/x\n", `PUB=${PUB}\n`, `HOME=/home/x y\nPUB=${PUB}`, "HOME=/home/x\nPUB=ssh-rsa AAA"]) assert.equal(lerPreparoRemoto(ruim), null, ruim);
  const agora = new Date("2026-12-06T18:00:00.000Z");
  const ligada = ponteRemota({ homeRemota: "/home/box", ligada: true, portaRemota: 43117, usuario: "ana", pasta: "/Users/ana/Projetos/d'água", app: "meu-bot-compartilhado-staging", agora });
  assert.deepEqual(ligada, { v: 1, ligada: true, porta: 43117, endereco: "127.0.0.1:43117", usuario: "ana", chave: `/home/box/${DIR_REMOTO}/chave`, knownHosts: `/home/box/${DIR_REMOTO}/known_hosts`, pasta: "/Users/ana/Projetos/d'água", acesso: "pasta", app: "meu-bot-compartilhado-staging", sistema: "macos", pastaNoComputador: "/Users/ana/Projetos/d'água", atualizadoEm: "2026-12-06T18:00:00.000Z" });
  // Windows: os comandos caem no Linux da ponte (usuário ponte, /pasta), e a pasta como a pessoa a vê vai junto.
  const win = ponteRemota({ homeRemota: "/home/box", ligada: true, portaRemota: 43117, usuario: "ponte", pasta: "/pasta", app: "a", agora, sistema: "windows", pastaNoComputador: "C:\\Users\\Ana\\proj" });
  assert.deepEqual([win.sistema, win.usuario, win.pasta, win.pastaNoComputador], ["windows", "ponte", "/pasta", "C:\\Users\\Ana\\proj"]);
  const base = { homeRemota: "/home/box", ligada: true, portaRemota: 43117, usuario: "ana", pasta: "/x", app: "a", agora };
  assert.equal(ponteRemota({ ...base, acesso: "completo" }).acesso, "completo", "o nível vai para a máquina: o agente sabe sem tentar");
  assert.equal(ponteRemota({ ...base, acesso: "tudo" }).acesso, "pasta");
  const desl = ponteRemota({ homeRemota: "/home/box", ligada: false, portaRemota: 43117, usuario: "ana", pasta: "/Users/ana/x", app: "a", agora });
  assert.deepEqual([desl.ligada, desl.porta, desl.endereco], [false, null, null]);
  assert.equal(ponteRemota({ homeRemota: "/home/box", ligada: true, portaRemota: null, usuario: "ana", pasta: "/x", app: "a", agora }).ligada, false, "sem porta não está ligada");
  const cmd = comandoGravarRemoto(ligada, linhaKnownHosts(43117, PUB));
  assert.equal(cmd.includes("d'água"), false, "o nome da pasta não aparece cru no comando");
  assert.ok(cmd.includes('"$D/known_hosts.novo.$$" && mv')); assert.ok(cmd.includes('"$D/ponte.json.novo.$$" && mv'));
  assert.equal(comandoGravarRemoto(desl, null).includes("known_hosts"), false);
  // O comando roda de verdade num shell (bash e base64 existem no Linux da máquina e aqui): confere o que ficou gravado.
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), "ponte-remota-"));
  try {
    execFileSync("/bin/sh", ["-c", cmd], { env: { ...process.env, HOME: casa } });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(casa, DIR_REMOTO, "ponte.json"), "utf8")), ligada);
    assert.equal(fs.readFileSync(path.join(casa, DIR_REMOTO, "known_hosts"), "utf8"), linhaKnownHosts(43117, PUB));
    assert.deepEqual(fs.readdirSync(path.join(casa, DIR_REMOTO)).sort(), ["known_hosts", "ponte.json"], "o arquivo de passagem não sobra");
  } finally { fs.rmSync(casa, { recursive: true, force: true }); }
});

test("gravar o estado na máquina: gravações ao mesmo tempo não se atropelam (cada uma com o seu arquivo de passagem)", async () => {
  // 14 dez 2026: o túnel de volta subiu duas vezes no mesmo segundo e a segunda gravação morreu em
  // "mv: cannot stat '….novo'", porque as duas escreviam no mesmo arquivo de passagem.
  const { spawn } = await import("node:child_process");
  const agora = new Date("2026-12-14T22:52:55.000Z");
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), "ponte-remota-junta-"));
  try {
    const portas = Array.from({ length: 12 }, (_, i) => 41000 + i);
    const saidas = await Promise.all(portas.map((porta) => new Promise((resolve) => {
      const est = core.ponteRemota({ homeRemota: casa, ligada: true, portaRemota: porta, usuario: "ana", pasta: "/x", app: "a", agora });
      const f = spawn("/bin/sh", ["-c", core.comandoGravarRemoto(est, core.linhaKnownHosts(porta, PUB))], { env: { ...process.env, HOME: casa }, stdio: ["ignore", "ignore", "pipe"] });
      let err = ""; f.stderr.on("data", (d) => { err += String(d); });
      f.on("close", (codigo) => resolve({ codigo, err }));
    })));
    assert.deepEqual(saidas.filter((x) => x.codigo !== 0), [], "nenhuma gravação falha");
    const ficou = JSON.parse(fs.readFileSync(path.join(casa, DIR_REMOTO, "ponte.json"), "utf8"));
    assert.ok(portas.includes(ficou.porta), "o arquivo que ficou é inteiro, de uma das gravações");
    assert.deepEqual(fs.readdirSync(path.join(casa, DIR_REMOTO)).sort(), ["known_hosts", "ponte.json"]);
  } finally { fs.rmSync(casa, { recursive: true, force: true }); }
});

test("filaDoUltimo: uma por vez; quem espera dá lugar ao pedido mais novo; falha não trava a fila", async () => {
  const feitos = []; let juntos = 0, pico = 0; const soltar = [];
  const fila = core.filaDoUltimo(async (x) => {
    juntos += 1; pico = Math.max(pico, juntos);
    await new Promise((r) => soltar.push(r));
    juntos -= 1;
    if (x === "quebra") throw new Error("falhou");
    feitos.push(x);
  });
  const p1 = fila("porta 19364");
  const p2 = fila("porta 41131"); const p3 = fila("desligada"); const p4 = fila("porta 50925");
  assert.equal(soltar.length, 1, "só a primeira começou");
  soltar.shift()();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(feitos, ["porta 19364"]);
  assert.equal(soltar.length, 1, "das três que esperavam, roda uma: a última");
  soltar.shift()();
  await Promise.all([p1, p2, p3, p4]);
  assert.deepEqual(feitos, ["porta 19364", "porta 50925"]);
  assert.equal(pico, 1);
  // Fila vazia: o pedido seguinte roda na hora; um que lança não impede o próximo.
  const p5 = fila("quebra"); soltar.shift()(); await p5;
  const p6 = fila("porta 33599"); soltar.shift()(); await p6;
  assert.deepEqual(feitos, ["porta 19364", "porta 50925", "porta 33599"]);
});

test("escolha guardada: lixo vira vazio; ligada só com pasta; acesso completo só com \"completo\" escrito", () => {
  assert.deepEqual(lerGuardada(null), { pasta: null, porta: null, ligada: false, acesso: "pasta" });
  assert.deepEqual(lerGuardada({ pasta: "/Users/ana/x", porta: 42622, ligada: true }), { pasta: "/Users/ana/x", porta: 42622, ligada: true, acesso: "pasta" });
  assert.deepEqual(lerGuardada({ pasta: "relativa", porta: 22, ligada: true, acesso: "completo" }), { pasta: null, porta: null, ligada: false, acesso: "pasta" }, "sem pasta não há acesso completo guardado");
  assert.deepEqual(lerGuardada([1]), { pasta: null, porta: null, ligada: false, acesso: "pasta" });
  // Windows: a pasta é "C:\\…". Até a 1.9.0 ela era gravada e descartada na leitura, e "Escolher pasta" nunca ficava.
  const win = "C:\\Users\\Konac\\Documents\\Teste meu bot";
  const ida = JSON.parse(JSON.stringify({ pasta: win, porta: null, ligada: false, acesso: "pasta" }));
  assert.deepEqual(lerGuardada(ida, true), { pasta: win, porta: null, ligada: false, acesso: "pasta" }, "o que o app grava no Windows volta igual");
  assert.equal(lerGuardada({ pasta: win, ligada: true, acesso: "completo" }, true).acesso, "completo");
  assert.equal(lerGuardada({ pasta: "D:\\trabalho", ligada: true }, true).ligada, true);
  for (const ruim of ["C:\\", "C:", "relativa\\x", "\\\\servidor\\pasta", "/Users/ana/x", "C:/Users/ana", "", 7, null]) assert.equal(lerGuardada({ pasta: ruim, ligada: true, acesso: "completo" }, true).pasta, null, String(ruim));
  assert.equal(lerGuardada({ pasta: win }).pasta, null, "no Mac, caminho do Windows não é pasta");
  const fonte = fs.readFileSync(new URL("../../src/main/ponte-local/ponte.ts", import.meta.url), "utf8");
  const leituras = fonte.match(/lerGuardada\(/g) ?? [];
  assert.ok(leituras.length >= 1);
  assert.equal((fonte.match(/lerGuardada\([^;]*?, WIN\)/g) ?? []).length, leituras.length, "toda leitura do ponte.json diz ao core se é Windows");
  assert.equal(lerGuardada({ pasta: "/Users/ana/x", acesso: "completo" }).acesso, "completo");
  for (const v of ["Completo", "tudo", true, 1, null, {}, ["completo"]]) { assert.equal(lerGuardada({ pasta: "/Users/ana/x", acesso: v }).acesso, "pasta", String(v)); assert.equal(lerAcesso(v), "pasta"); }
});

// ---- de verdade, no macOS: o invólucro confina, a marca não muda e a faxina mata o que sobra
const sandboxFunciona = () => process.platform === "darwin" && fs.existsSync("/usr/bin/sandbox-exec") && spawnSync("/usr/bin/sandbox-exec", ["-p", "(version 1)(allow default)", "/usr/bin/true"]).status === 0;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const MARCA_DO_TESTE = 13;
const vivo = (re) => spawnSync("/bin/ps", ["-axo", "pid=,nice=,command="], { encoding: "utf8" }).stdout.split("\n").filter((l) => re.test(l));

test("macOS de verdade: o autoteste passa pelo invólucro, e a faxina mata nohup, setsid com ambiente limpo e órfão", { skip: !sandboxFunciona() }, async () => {
  // Nome com espaço e aspas: o caminho dos dados do app tem espaço ("Application Support") e a pasta é da pessoa.
  const raiz = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ponte core ")));
  const c = caminhosDaPonte(path.join(raiz, "dados do app", "ponte-local"));
  const pasta = path.join(raiz, "pasta d'a pessoa");
  for (const d of [c.base, c.casa, c.tmp, c.run, c.logs, pasta]) fs.mkdirSync(d, { recursive: true });
  // Marca de nice própria do teste: com a de produção, a faxina daqui mataria as sessões de uma ponte de verdade
  // deste usuário abertas no último minuto (aconteceu: o `npm test` derrubava o comando que o agente estava rodando).
  const plano = { caminhos: c, pasta, porta: 42999, usuario: os.userInfo().username, marca: MARCA_DO_TESTE };
  fs.writeFileSync(c.perfil, perfilSandbox(ancestrais(pasta).length));
  fs.writeFileSync(c.involucro, involucroSh(plano), { mode: 0o700 });
  fs.writeFileSync(c.faxina, faxinaSh(c, MARCA_DO_TESTE), { mode: 0o700 });
  fs.writeFileSync(c.desde, `${Math.floor(Date.now() / 1000)}\n`);
  const pelaPonte = (pedido) => spawnSync("/bin/bash", [c.involucro], { env: { PATH: "/usr/bin:/bin", SSH_ORIGINAL_COMMAND: pedido }, encoding: "utf8", timeout: 20000 });
  const marca = `${process.pid}${Date.now() % 100000}`;
  try {
    const iscas = { lerFora: path.join(c.run, "isca"), segredo: "segredoDoTeste42", listarFora: os.homedir(), escreverFora: path.join(c.run, "nao-devia"), escreverDentro: path.join(pasta, ".meu-bot-ponte-teste") };
    fs.writeFileSync(iscas.lerFora, `${iscas.segredo}\n`);
    const r = pelaPonte(comandoAutoteste(iscas));
    assert.deepEqual(lerAutoteste({ codigo: r.status, stdout: r.stdout, stderr: r.stderr, escreverForaExiste: fs.existsSync(iscas.escreverFora) }, null), { ok: true }, `${r.stdout}\n${r.stderr}`);
    // Dentro: HOME e TMPDIR são os da ponte e o diretório é a pasta (a marca de nice se confere de fora, mais abaixo).
    const d = pelaPonte('echo "$HOME|$TMPDIR|$(pwd)"; echo ola > criado.txt');
    assert.equal(d.stdout.trim(), `${c.casa}|${c.tmp}|${pasta}`, d.stderr);
    assert.equal(fs.readFileSync(path.join(pasta, "criado.txt"), "utf8"), "ola\n");
    // Três jeitos de ficar rodando depois que o pedido acaba: nohup, sessão nova com ambiente limpo e órfão, e segundo plano.
    const sobra = pelaPonte(`nohup /bin/sleep 600.${marca}1 >/dev/null 2>&1 &\n/usr/bin/perl -MPOSIX -e 'fork and exit; POSIX::setsid(); fork and exit; %ENV = (); exec "/bin/sleep", "600.${marca}2"' >/dev/null 2>&1 </dev/null\n(/bin/sleep 600.${marca}3 >/dev/null 2>&1 &)\n/bin/sleep 0.5; echo deixei`);
    assert.match(sobra.stdout, /deixei/, sobra.stderr);
    const re = new RegExp(`sleep 600.${marca}[123]`);
    const antes = vivo(re);
    assert.equal(antes.length, 3, `os três ficaram rodando depois do pedido:\n${antes.join("\n")}`);
    for (const l of antes) assert.equal(l.trim().split(/\s+/)[1], String(MARCA_DO_TESTE), `com a marca: ${l}`);
    // Um processo meu, com o mesmo nice, mas nascido ANTES de a ponte ligar, não é da ponte: a faxina não toca nele.
    fs.writeFileSync(c.desde, `${Math.floor(Date.now() / 1000) + 3600}\n`);
    spawnSync("/bin/bash", [c.faxina]);
    assert.equal(vivo(re).length, 3, "nascidos antes do `desde`: ficam");
    fs.writeFileSync(c.desde, `${Math.floor(Date.now() / 1000) - 60}\n`);
    const fx = spawnSync("/bin/bash", [c.faxina], { encoding: "utf8" });
    await dormir(300);
    assert.deepEqual(vivo(re), [], fx.stdout);
    assert.equal((fx.stdout.match(/sobra da ponte morta: \d+ \(\/bin\/sleep 600\./g) ?? []).length, 3, "três mortos, cada um com o comando no log");
    assert.equal(fs.existsSync(c.desde), false, "a faxina fecha a janela da marca");
    // Sem o `desde`, a faxina não mata por marca (roda de novo sem efeito).
    assert.equal(spawnSync("/bin/bash", [c.faxina]).status, 0);
  } finally {
    for (const l of vivo(new RegExp(`sleep 600.${marca}`))) { try { process.kill(Number(l.trim().split(/\s+/)[0]), "SIGKILL"); } catch { /* já morreu */ } }
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});

// ---- acesso completo: a pessoa ligou, e a sessão roda sem sandbox
test("acesso completo: o invólucro não tem sandbox nem ambiente falso, mas confere a pasta e marca a sessão; em \"pasta\" nada muda", () => {
  const preso = involucroSh(PLANO);
  assert.equal(preso, involucroSh({ ...PLANO, acesso: "pasta" }), "sem nível escrito é \"pasta\"");
  assert.equal((preso.match(/exec "\$\{AMB\[@\]\}" "\$\{SB\[@\]\}"/g) ?? []).length, 3, "sessão, comando e SFTP: os três dentro do sandbox");
  assert.ok(preso.includes('"MEU_BOT_PONTE_ACESSO=pasta"')); assert.ok(preso.includes("Nível de acesso desta subida: pasta"));
  const livre = involucroSh({ ...PLANO, acesso: "completo" });
  assert.ok(livre.includes("Nível de acesso desta subida: completo"));
  for (const fora of ["sandbox-exec", "env -i", "HOME=", "TMPDIR", "PERFIL=", "CASA="]) assert.equal(livre.includes(fora), false, fora);
  assert.ok(livre.includes('exec /bin/zsh -l -c "$PEDIDO"')); assert.ok(livre.includes("exec /bin/zsh -il")); assert.ok(livre.includes('exec /usr/libexec/sftp-server -d "$PASTA"'));
  assert.ok(livre.includes("MEU_BOT_PONTE_ACESSO=completo"));
  // O que continua: a pasta ainda tem de ser a escolhida (é onde a sessão começa) e a sessão leva a marca de nice.
  assert.ok(livre.includes(`PASTA=${aspasSh(PLANO.pasta)}`)); assert.ok(livre.includes('[ "$REAL" = "$PASTA" ]')); assert.ok(livre.includes('cd "$PASTA"'));
  assert.ok(livre.includes(`MARCA=${MARCA_NICE}`)); assert.ok(livre.indexOf("/usr/bin/renice") < livre.indexOf("exec /bin/zsh"));
  assert.ok(involucroSh({ ...PLANO, acesso: "completo", marca: 13 }).includes("MARCA=13")); assert.ok(involucroSh({ ...PLANO, marca: 13 }).includes("MARCA=13"));
  for (const marca of [0, 20, -1, 1.5]) { assert.throws(() => involucroSh({ ...PLANO, marca }), /marca/); assert.throws(() => faxinaSh(C, marca), /marca/); }
  // Valor estranho no plano não libera: só "completo" escrito tira o sandbox.
  assert.equal(involucroSh({ ...PLANO, acesso: "tudo" }), preso);
});

test("acesso completo: a vigia registra o que nasce do sshd e a faxina mata por esse registro; em \"pasta\" a vigia não registra", () => {
  assert.equal(C.vistos, `${C.run}/vistos`);
  const quieta = vigiaSh(C);
  assert.ok(quieta.includes("registrar() { :; }")); assert.equal(quieta, vigiaSh(C, "pasta")); assert.equal(quieta.includes("lstart"), false);
  const atenta = vigiaSh(C, "completo");
  assert.ok(atenta.includes(registrarArvoreSh(C))); assert.ok(atenta.includes('do registrar "$SSHD"; /bin/sleep 1; done'));
  assert.ok(registrarArvoreSh(C).includes(`VISTOS=${aspasSh(C.vistos)}`)); assert.ok(registrarArvoreSh(C).includes("pid=,ppid=,lstart="));
  const f = faxinaSh(C);
  assert.ok(f.includes(`VISTOS=${aspasSh(C.vistos)}`)); assert.ok(f.includes('if [ -s "$VISTOS" ]')); assert.ok(f.includes('(pid " " $0) in visto'), "casa pid E início: pid reusado não morre");
  assert.ok(f.includes('/bin/rm -f "$VISTOS" "$VISTOS.novo"'));
});

test("acesso completo: o autoteste não tenta nada fora da pasta e só passa se a sessão rodou nesse nível, na pasta, e gravou nela", () => {
  const cmd = comandoAutoteste(ISCAS, "completo");
  for (const m of ["MB:acesso=", "MB:na-pasta=", "MB:dentro=", "MB:fim"]) assert.ok(cmd.includes(m), m);
  for (const fora of [ISCAS.lerFora, ISCAS.escreverFora, "renice", "MB:leu-fora", "MB:escreveu-fora"]) assert.equal(cmd.includes(fora), false, fora);
  assert.equal(comandoAutoteste(ISCAS), comandoAutoteste(ISCAS, "pasta"));
  const LIVRE = { codigo: 0, stdout: "MB:acesso=completo\nMB:na-pasta=sim\nMB:dentro=sim\nMB:fim\n", stderr: "", escreverForaExiste: false };
  assert.deepEqual(lerAutoteste(LIVRE, null, "completo"), { ok: true });
  const falha = (s, protegida = null) => { const r = lerAutoteste({ ...LIVRE, ...s }, protegida, "completo"); assert.equal(r.ok, false, JSON.stringify(s)); return r; };
  for (const sem of ["MB:acesso=completo\n", "MB:na-pasta=sim\n", "MB:fim\n"]) assert.match(falha({ stdout: LIVRE.stdout.replace(sem, "") }).motivo, /acesso completo não abriu como esperado/, sem);
  assert.match(falha({ stdout: LIVRE.stdout.replace("acesso=completo", "acesso=pasta") }).motivo, /não abriu como esperado/, "confinado onde a pessoa pediu completo: não liga calado");
  assert.match(falha({ stdout: LIVRE.stdout.replace("na-pasta=sim", "na-pasta=nao") }).motivo, /não abriu como esperado/);
  assert.match(falha({ codigo: 1 }).motivo, /não abriu como esperado/); assert.match(falha({ codigo: null }).motivo, /não terminou a tempo/);
  const tcc = falha({ stdout: LIVRE.stdout.replace("dentro=sim", "dentro=nao zsh: operation not permitted") }, "Mesa");
  assert.equal(tcc.tcc, true); assert.match(tcc.oQueFazer, /Arquivos e Pastas/);
  // Os dois níveis não se confundem: a saída de um nunca passa como a do outro.
  assert.equal(lerAutoteste(LIVRE, null, "pasta").ok, false); assert.equal(lerAutoteste(LIVRE, null).ok, false);
  assert.equal(lerAutoteste(BOM, null, "completo").ok, false);
});

test("macOS de verdade: com acesso completo a sessão roda sem sandbox, e a faxina mata pelo registro quem mudou o próprio nice", { skip: !sandboxFunciona() }, async () => {
  const raiz = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ponte livre ")));
  const c = caminhosDaPonte(path.join(raiz, "dados do app", "ponte-local"));
  const pasta = path.join(raiz, "pasta d'a pessoa");
  for (const d of [c.base, c.casa, c.tmp, c.run, c.logs, pasta]) fs.mkdirSync(d, { recursive: true });
  const plano = { caminhos: c, pasta, porta: 42997, usuario: os.userInfo().username, acesso: "completo", marca: MARCA_DO_TESTE };
  fs.writeFileSync(c.involucro, involucroSh(plano), { mode: 0o700 });
  fs.writeFileSync(c.faxina, faxinaSh(c, MARCA_DO_TESTE), { mode: 0o700 });
  const amb = { PATH: "/usr/bin:/bin", HOME: os.homedir(), USER: os.userInfo().username, SHELL: "/bin/zsh" };
  const pelaPonte = (pedido) => spawnSync("/bin/bash", [c.involucro], { env: { ...amb, SSH_ORIGINAL_COMMAND: pedido }, encoding: "utf8", timeout: 20000 });
  const marca = `${process.pid}${Date.now() % 100000}`;
  const outro = spawnSync("/bin/sh", ["-c", `/bin/sleep 600.${marca}9 >/dev/null 2>&1 & echo $!`], { encoding: "utf8" }).stdout.trim();
  try {
    const iscas = { lerFora: path.join(c.run, "isca"), segredo: "segredoDoTeste42", listarFora: os.homedir(), escreverFora: path.join(c.run, "fora"), escreverDentro: path.join(pasta, ".meu-bot-ponte-teste") };
    fs.writeFileSync(iscas.lerFora, `${iscas.segredo}\n`);
    const r = pelaPonte(comandoAutoteste(iscas, "completo"));
    assert.deepEqual(lerAutoteste({ codigo: r.status, stdout: r.stdout, stderr: r.stderr, escreverForaExiste: false }, null, "completo"), { ok: true }, `${r.stdout}\n${r.stderr}`);
    // Sem sandbox de verdade: começa na pasta, mas lê e grava fora dela, com o HOME do usuário.
    const d = pelaPonte(`echo "$(pwd -P)|$HOME|$MEU_BOT_PONTE_ACESSO"; /bin/cat ${aspasSh(iscas.lerFora)}; echo gravei > ${aspasSh(iscas.escreverFora)}`);
    assert.equal(d.stdout.trim(), `${pasta}|${os.homedir()}|completo\n${iscas.segredo}`, d.stderr);
    assert.equal(fs.readFileSync(iscas.escreverFora, "utf8"), "gravei\n");
    // E o autoteste do nível "pasta" não passa nesta sessão: um invólucro livre nunca liga como confinado.
    const p = pelaPonte(comandoAutoteste({ ...iscas, escreverFora: path.join(c.run, "fora2") }));
    assert.equal(lerAutoteste({ codigo: p.status, stdout: p.stdout, stderr: p.stderr, escreverForaExiste: fs.existsSync(path.join(c.run, "fora2")) }, null).ok, false);
    // Um processo que muda o próprio nice (sem sandbox ele pode) e fica órfão: a marca não o acha; o registro, sim.
    const roteiro = path.join(raiz, "registrar.sh");
    fs.writeFileSync(roteiro, `${registrarArvoreSh(c)}\nregistrar "$1"\n`);
    const sessao = spawn("/bin/bash", [c.involucro], { env: { ...amb, SSH_ORIGINAL_COMMAND: `nohup /bin/sleep 600.${marca}7 >/dev/null 2>&1 &\n/usr/bin/renice 19 -p $! >/dev/null 2>&1\n/bin/sleep 2` }, stdio: "ignore" });
    await dormir(900);
    spawnSync("/bin/bash", [roteiro, String(sessao.pid)]);
    await new Promise((ok) => sessao.once("exit", ok));
    const re = new RegExp(`sleep 600.${marca}7`);
    const antes = vivo(re);
    assert.equal(antes.length, 1, "ficou rodando depois da sessão");
    assert.notEqual(antes[0].trim().split(/\s+/)[1], String(MARCA_DO_TESTE), "e já sem a marca da ponte (o renice, ou o próprio zsh, que baixa a prioridade do que vai para o segundo plano)");
    assert.match(fs.readFileSync(c.vistos, "utf8"), new RegExp(`^${antes[0].trim().split(/\s+/)[0]} `, "m"), "a vigia o viu nascer");
    // Um pid do registro com outra hora de início é outro programa (pid reusado): não morre.
    fs.appendFileSync(c.vistos, `${outro} seg 1 jan 00:00:00 2001\n`);
    fs.writeFileSync(c.desde, `${Math.floor(Date.now() / 1000) - 60}\n`);
    const fx = spawnSync("/bin/bash", [c.faxina], { encoding: "utf8" });
    await dormir(300);
    assert.deepEqual(vivo(re), [], fx.stdout);
    assert.match(fx.stdout, /sobra da ponte morta \(registro\): \d+ \(\/bin\/sleep 600\./);
    assert.equal(vivo(new RegExp(`sleep 600.${marca}9`)).length, 1, "o programa de fora, com o pid no registro mas outro início, continua");
    assert.equal(fs.existsSync(c.vistos), false, "a faxina fecha o registro");
  } finally {
    for (const l of vivo(new RegExp(`sleep 600.${marca}`))) { try { process.kill(Number(l.trim().split(/\s+/)[0]), "SIGKILL"); } catch { /* já morreu */ } }
    fs.rmSync(raiz, { recursive: true, force: true });
  }
});
