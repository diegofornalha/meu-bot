// Vigia de acessos (root): o programa embutido em acessos-vigia-core.ts roda de verdade numa máquina de mentira
// (passwd, pasta do root, journalctl e sshd trocados) e grava com o auditoria.py do backend.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const req = createRequire(import.meta.url);
const { VIGIA_PY, VIGIA_VERSAO, VIGIA_ESTADO_SH, VIGIA_DIR, VIGIA_UNIDADE, lerVigia, vigiaInstalarSh } = req("../../dist/main/admin/acessos-vigia-core.js");
const { lerPreparar, passosPreparar, PREPARAR_ESTADO_SH, ORDEM_PREPARAR } = req("../../dist/main/admin/preparar-core.js");
const { textoDaLinha, isAcao } = req("../../dist/main/auditoria/auditoria-core.js");
const AUDITORIA_PY = readFileSync(join(import.meta.dirname, "..", "..", "backend-colima", "auditoria.py"), "utf8");

const dir = mkdtempSync(join(tmpdir(), "vigia-chaves-"));
function par(nome) {
  const f = join(dir, nome);
  execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", nome, "-f", f]);
  const pub = readFileSync(`${f}.pub`, "utf8").trim();
  return { corpo: pub.split(" ").slice(0, 2).join(" "), fp: execFileSync("ssh-keygen", ["-lf", `${f}.pub`], { encoding: "utf8" }).split(" ")[1] };
}
const dono = par("dono"), fulano = par("fulano"), cliente = par("cliente"), estranha = par("estranha"), sumida = par("sumida");

/** Uma máquina de mentira: root, box-c1 e box-c2; o journal é o que o teste puser em `journal.jsonl`. */
function maquina() {
  const m = mkdtempSync(join(tmpdir(), "vigia-maq-"));
  const bin = join(m, "bin"), opt = join(m, "opt"), adm = join(m, "adm"), casa = (n) => join(m, "casa", n);
  for (const d of [bin, opt, adm, join(casa("root"), ".ssh"), join(casa("box-c1"), ".ssh"), join(casa("box-c2"), ".ssh")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(m, "passwd"), `root:x:0:0::${casa("root")}:/bin/bash\nnobody:x:65534:65534::/x:/usr/sbin/nologin\nsvc:x:1500:1500::/x:/usr/sbin/nologin\nbox-c1:x:1001:1001::${casa("box-c1")}:/bin/bash\nbox-c2:x:1002:1002::${casa("box-c2")}:/bin/bash\n`);
  writeFileSync(join(opt, "acessos-vigia.py"), VIGIA_PY); writeFileSync(join(opt, "auditoria.py"), AUDITORIA_PY);
  // journalctl de mentira: com --after-cursor só devolve o que vem depois dele, como o de verdade.
  writeFileSync(join(bin, "journalctl"), `#!/bin/sh\nC=""; while [ $# -gt 0 ]; do [ "$1" = --after-cursor ] && C="$2"; shift; done\nif [ -n "$C" ]; then awk -v c="\\"__CURSOR\\":\\"$C\\"" 'p{print} index($0,c){p=1}' "${join(m, "journal.jsonl")}"; else cat "${join(m, "journal.jsonl")}"; fi\n`);
  writeFileSync(join(bin, "sshd"), "#!/bin/sh\necho 'port 22'\n");
  for (const f of ["journalctl", "sshd"]) chmodSync(join(bin, f), 0o755);
  writeFileSync(join(m, "journal.jsonl"), "");
  const env = { PATH: `${bin}:${process.env.PATH}`, HOME: casa("root"), MEUBOT_VIGIA_ADM: adm, MEUBOT_VIGIA_VAR: join(m, "var"), MEUBOT_VIGIA_PASSWD: join(m, "passwd") };
  let n = 0;
  return {
    m, adm, casa, ak: (c) => join(casa(c), ".ssh", "authorized_keys"),
    rodar: (...args) => execFileSync("python3", [join(opt, "acessos-vigia.py"), ...args], { env, encoding: "utf8" }).trim(),
    journal: (linhas) => writeFileSync(join(m, "journal.jsonl"), readFileSync(join(m, "journal.jsonl"), "utf8") + linhas.map(([quando, msg]) => `${JSON.stringify({ __CURSOR: `c${++n}`, __REALTIME_TIMESTAMP: String(quando * 1e6), MESSAGE: msg })}\n`).join("")),
    registro: () => execFileSync("python3", [join(opt, "auditoria.py"), "ler"], { env, encoding: "utf8" }).split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l)),
  };
}
const aceito = (conta, ip, k) => `Accepted publickey for ${conta} from ${ip} port 50000 ssh2: ED25519 ${k.fp}`;

test("vigia: o programa compila, as versões batem e as ações têm texto de tela", () => {
  assert.match(VIGIA_PY, new RegExp(`^VERSAO = ${VIGIA_VERSAO}$`, "m"));
  // Sem crase nem \${ no programa: ele mora num template do TypeScript.
  assert.equal(/`|\$\{/.test(VIGIA_PY), false);
  const d = mkdtempSync(join(tmpdir(), "vigia-py-")); writeFileSync(join(d, "v.py"), VIGIA_PY);
  execFileSync("python3", ["-m", "py_compile", join(d, "v.py")]);
  for (const a of ["acesso.entrou", "acesso.chave-desconhecida", "acesso.chave-plantada", "maquina.acessos-vigia"]) assert.ok(isAcao(a), a);
  assert.equal(textoDaLinha({ acao: "acesso.entrou", alvo: "Fulano → box-c1 · IP 203.0.113.9", detalhe: "" }), "entrou por SSH: Fulano → box-c1 · IP 203.0.113.9");
});

test("vigia: registra quem entrou pelo nome que o root deu à chave, uma vez por sessão, e não conta o cliente nem o root nas boxes", () => {
  const q = maquina();
  const t0 = Math.floor(Date.now() / 1000) - 600;
  writeFileSync(q.ak("root"), `${dono.corpo} meu-bot-admin:Dono\n`);
  writeFileSync(join(q.adm, "box-c1"), `no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano\n`);
  writeFileSync(q.ak("box-c1"), `${cliente.corpo} meu-bot-cliente:c21c:507f\n`);
  writeFileSync(q.ak("box-c2"), `${dono.corpo} meu-bot-admin\n${fulano.corpo} meu-bot-admin\n${estranha.corpo} alguem@outro-mac\n`);
  q.journal([
    [t0, aceito("root", "198.51.100.1", dono)], [t0 + 60, aceito("root", "198.51.100.1", dono)], // a mesma sessão
    [t0 + 70, "Failed password for root from 203.0.113.50 port 4 ssh2"], [t0 + 80, "Connection closed by 203.0.113.50 port 4"],
    [t0 + 90, aceito("box-c1", "203.0.113.9", fulano)], // admin autorizado na box-c1
    [t0 + 100, aceito("box-c1", "203.0.113.7", cliente)], // o cliente na conta dele: não é entrada de admin
    [t0 + 110, aceito("box-c2", "198.51.100.1", dono)], // chave do root numa box: quem tem o root já tem tudo
    [t0 + 120, aceito("box-c2", "203.0.113.9", fulano)], // admin conhecido, por uma chave da própria conta: o root não o autorizou ali
    [t0 + 125, aceito("box-c2", "203.0.113.8", estranha)], // chave que ninguém autorizou
    [t0 + 127, aceito("box-c1", "203.0.113.8", estranha)], // chave que nem está mais na conta: não dá para dizer de quem era
    [t0 + 130, aceito("root", "203.0.113.77", sumida)], // entrou como root e a chave já saiu de lá
  ]);
  assert.equal(q.rodar(), "VIGIA=ok entradas=5 desconhecidas=2 plantadas=0 falhas=0");
  const r = q.registro();
  assert.deepEqual(r.filter((l) => l.acao === "acesso.entrou").map((l) => [l.alvo, l.detalhe]), [
    ["Dono → root · IP 198.51.100.1", dono.fp],
    ["Fulano → box-c1 · IP 203.0.113.9", fulano.fp],
    ["admin Fulano (sem autorização do root) → box-c2 · IP 203.0.113.9", fulano.fp],
    ["chave não autorizada (alguem@outro-mac) → box-c2 · IP 203.0.113.8", estranha.fp],
    ["chave que não está mais no root → root · IP 203.0.113.77", sumida.fp],
  ]);
  // Quem escreve é a máquina, com o id que o app do admin vê ao entrar como root pela porta 22.
  assert.deepEqual(r[0].quem, { tipo: "sistema", nome: "vigia de acessos" }); assert.equal(r[0].app, "backend");
  // Nada novo no journal: nada novo no registro.
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=0 plantadas=0 falhas=0");
  // Mais uma entrada em menos de 1 h é a mesma sessão; depois de 1 h parada, é outra.
  q.journal([[t0 + 300, aceito("root", "198.51.100.1", dono)]]);
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=0 plantadas=0 falhas=0");
  q.journal([[t0 + 300 + 3700, aceito("root", "198.51.100.1", dono)], [t0 + 300 + 3800, aceito("root", "198.51.100.2", dono)]]);
  assert.equal(q.rodar(), "VIGIA=ok entradas=2 desconhecidas=0 plantadas=0 falhas=0");
  assert.deepEqual(q.registro().slice(-2).map((l) => l.alvo), ["Dono → root · IP 198.51.100.1", "Dono → root · IP 198.51.100.2"]);
});

test("vigia: avisa uma vez da chave que ninguém autorizou e tira a cópia da chave do admin autorizado", () => {
  const q = maquina();
  writeFileSync(q.ak("root"), `${dono.corpo} meu-bot-admin:Dono\n`);
  writeFileSync(join(q.adm, "box-c1"), `no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano\n`);
  const c1 = `${cliente.corpo} meu-bot-cliente:c21c:507f\n${fulano.corpo} qualquer-nome\n${estranha.corpo} alguem@outro-mac\n# ${sumida.corpo} comentada\nrestrict ${sumida.corpo} meu-bot-entrega\n`;
  writeFileSync(q.ak("box-c1"), c1);
  // box-c2: a chave do root (não conta) e a do Fulano, que o root só autorizou na box-c1.
  writeFileSync(q.ak("box-c2"), `${dono.corpo} meu-bot-admin\n${fulano.corpo} meu-bot-admin\n`);
  // Simular: diz o que faria e não escreve nada (nem registro, nem estado, nem o arquivo da conta).
  assert.equal(q.rodar("--simular"), [`GRAVARIA acesso.chave-plantada | box-c1 | Fulano · ${fulano.fp}`, `GRAVARIA acesso.chave-desconhecida | box-c1 | alguem@outro-mac · ${estranha.fp}`, `GRAVARIA acesso.chave-desconhecida | box-c2 | do admin Fulano, que o root não autorizou nesta conta · ${fulano.fp}`, "VIGIA=ok entradas=0 desconhecidas=2 plantadas=1 falhas=0"].join("\n"));
  assert.deepEqual(q.registro(), []); assert.equal(readFileSync(q.ak("box-c1"), "utf8"), c1); assert.deepEqual(readdirSync(q.m).includes("var"), false);
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=2 plantadas=1 falhas=0");
  assert.deepEqual(q.registro().map((l) => [l.acao, l.alvo, l.detalhe]), [
    ["acesso.chave-plantada", "box-c1", `Fulano · ${fulano.fp}`],
    ["acesso.chave-desconhecida", "box-c1", `alguem@outro-mac · ${estranha.fp}`],
    ["acesso.chave-desconhecida", "box-c2", `do admin Fulano, que o root não autorizou nesta conta · ${fulano.fp}`],
  ]);
  // A cópia saiu só da box-c1 (onde ele é autorizado pelo arquivo do root), com o arquivo de antes ao lado; o resto ficou.
  assert.equal(readFileSync(q.ak("box-c1"), "utf8"), c1.replace(`${fulano.corpo} qualquer-nome\n`, ""));
  const copias = readdirSync(join(q.casa("box-c1"), ".ssh")).filter((f) => f.startsWith("authorized_keys.antes-"));
  assert.equal(copias.length, 1); assert.equal(readFileSync(join(q.casa("box-c1"), ".ssh", copias[0]), "utf8"), c1);
  assert.equal(readFileSync(q.ak("box-c2"), "utf8"), `${dono.corpo} meu-bot-admin\n${fulano.corpo} meu-bot-admin\n`);
  assert.equal(readFileSync(join(q.adm, "box-c1"), "utf8"), `no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano\n`);
  // Segunda rodada: já avisou, não repete. A chave sai e volta: avisa de novo.
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=0 plantadas=0 falhas=0");
  writeFileSync(q.ak("box-c2"), `${dono.corpo} meu-bot-admin\n`);
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=0 plantadas=0 falhas=0");
  writeFileSync(q.ak("box-c2"), `${dono.corpo} meu-bot-admin\n${fulano.corpo} meu-bot-admin\n`);
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=1 plantadas=0 falhas=0");
});

test("vigia: não segue link no authorized_keys (avisa em vez de regravar) e a linha que não gravou fica na fila até gravar", () => {
  const q = maquina();
  writeFileSync(q.ak("root"), `${dono.corpo} meu-bot-admin:Dono\n`);
  writeFileSync(join(q.adm, "box-c1"), `no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano\n`);
  // A conta aponta o authorized_keys para outro arquivo: o vigia não o regrava, nem o alvo, e avisa uma vez.
  const alvo = join(q.m, "alvo-do-link"), conteudo = `${fulano.corpo} copia\n`;
  writeFileSync(alvo, conteudo); symlinkSync(alvo, q.ak("box-c1"));
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=1 plantadas=0 falhas=0");
  assert.equal(readFileSync(alvo, "utf8"), conteudo); assert.equal(lstatSync(q.ak("box-c1")).isSymbolicLink(), true);
  assert.deepEqual(readdirSync(join(q.casa("box-c1"), ".ssh")), ["authorized_keys"]);
  const r = q.registro();
  assert.deepEqual(r.map((l) => [l.acao, l.alvo]), [["acesso.chave-desconhecida", "box-c1"]]);
  assert.match(r[0].detalhe, /^cópia da chave do admin Fulano que o vigia não conseguiu tirar/);
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=0 plantadas=0 falhas=0");
  // O registro não aceita gravar (o auditoria.py sumiu): a linha vai para a fila do estado, com a hora, e sai dela
  // na rodada em que o registro volta. O journal anda normalmente: nada é contado duas vezes.
  const t0 = Math.floor(Date.now() / 1000) - 60, py = join(q.m, "opt", "auditoria.py");
  q.journal([[t0, aceito("root", "198.51.100.1", dono)]]);
  renameSync(py, `${py}.fora`);
  assert.equal(q.rodar(), "VIGIA=ok entradas=1 desconhecidas=0 plantadas=0 falhas=1");
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=0 plantadas=0 falhas=1");
  const fila = JSON.parse(readFileSync(join(q.m, "var", "estado.json"), "utf8")).pendentes;
  assert.equal(fila.length, 1); assert.deepEqual(fila[0].slice(0, 2), ["acesso.entrou", "Dono → root · IP 198.51.100.1"]); assert.match(fila[0][2], / · aconteceu em \d{4}-\d\d-\d\dT\d\d:\d\dZ$/);
  renameSync(`${py}.fora`, py);
  assert.equal(q.rodar(), "VIGIA=ok entradas=0 desconhecidas=0 plantadas=0 falhas=0");
  assert.deepEqual(q.registro().slice(1).map((l) => [l.acao, l.alvo]), [["acesso.entrou", "Dono → root · IP 198.51.100.1"]]);
  assert.deepEqual(JSON.parse(readFileSync(join(q.m, "var", "estado.json"), "utf8")).pendentes, []);
});

test("vigia no Preparar máquina: falta quando não há, está velho ou o timer parou; o passo leva o programa e o auditoria.py", () => {
  assert.deepEqual(lerVigia("VIGIA=0 0\n"), { versao: 0, ativo: false, ok: false });
  assert.deepEqual(lerVigia(`x\nVIGIA=${VIGIA_VERSAO} 1\n`), { versao: VIGIA_VERSAO, ativo: true, ok: true });
  assert.equal(lerVigia(`VIGIA=${VIGIA_VERSAO} 0\n`).ok, false);
  assert.equal(lerVigia("VIGIA=\n"), null); assert.equal(lerVigia(""), null);
  assert.match(PREPARAR_ESTADO_SH, /echo "VIGIA=\$\(sed -n/); assert.ok(PREPARAR_ESTADO_SH.includes(VIGIA_ESTADO_SH));
  assert.ok(ORDEM_PREPARAR.includes("acessos-vigia"));
  const com = (vigia) => lerPreparar(`ROOT\n${vigia}\n`);
  const falta = com("VIGIA=0 0"), item = falta.itens.find((i) => i.id === "acessos-vigia");
  assert.equal(item.estado, "falta"); assert.equal(item.opcional, false); assert.match(item.detalhe, /ninguém registra quem entra por SSH/);
  assert.ok(falta.faltam.includes("acessos-vigia"));
  assert.match(com(`VIGIA=${VIGIA_VERSAO} 0`).itens.find((i) => i.id === "acessos-vigia").detalhe, /timer dele está parado/);
  assert.equal(com(`VIGIA=${VIGIA_VERSAO} 1`).itens.find((i) => i.id === "acessos-vigia").estado, "ok");
  // Saída de antes do vigia (app novo, leitura que não trouxe a linha): não vira pendência inventada.
  assert.equal(lerPreparar("ROOT\n").itens.find((i) => i.id === "acessos-vigia").estado, "ok");
  const p = passosPreparar(["acessos-vigia"], falta, { auditoriaPy: AUDITORIA_PY });
  assert.deepEqual(p.map((x) => [x.id, x.acao]), [["acessos-vigia", "maquina.acessos-vigia"]]);
  assert.equal(p[0].ok.test(`VIGIA=ok v${VIGIA_VERSAO}\n`), true); assert.equal(p[0].alvo(`VIGIA=ok v${VIGIA_VERSAO}\n`), `v${VIGIA_VERSAO}`);
  // Sem o auditoria.py não há como gravar: o passo não é montado.
  assert.deepEqual(passosPreparar(["acessos-vigia"], falta), []);
  const sh = vigiaInstalarSh(AUDITORIA_PY);
  assert.match(sh, /^\[ "\$\(id -u\)" = 0 \]/); assert.ok(sh.includes(VIGIA_PY.trimEnd())); assert.ok(sh.includes(AUDITORIA_PY.trimEnd()));
  assert.ok(sh.includes(`${VIGIA_DIR}/acessos-vigia.py`)); assert.match(sh, new RegExp(`systemctl enable --now ${VIGIA_UNIDADE}\\.timer`)); assert.match(sh, /OnUnitActiveSec=5min/); assert.match(sh, /py_compile/);
  assert.throws(() => vigiaInstalarSh("x\nMEUBOT_VIGIA_PY\n"), /marcador/);
  // Instalado mas sem conseguir gravar na auditoria: vira erro na tela de quem aplica, não um "ok".
  assert.match(sh, /VIGIA=ok\*falhas=0\|VIGIA=ocupado\) echo "VIGIA=ok v\d+"/); assert.match(sh, /não conseguiu gravar na auditoria do root/);
  // O instalador é um script de shell válido (só a sintaxe: nada roda).
  execFileSync("bash", ["-n"], { input: sh });
});
