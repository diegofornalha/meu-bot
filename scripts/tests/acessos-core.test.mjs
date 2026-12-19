import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const req = createRequire(import.meta.url);
const { ACESSOS_SH, ADMIN_CHAVES_DIR, acessosLigarSh, senhaDesligarSh, autorizarSh, tirarChaveSh, lerAcessos, lerLinhaDeChave, impressaoDe, classificar, chavesDaConta, contaAutorizavel } = req("../../dist/main/admin/acessos-core.js");
const { textoDaLinha, isAcao } = req("../../dist/main/auditoria/auditoria-core.js");

/** Um par de chaves de verdade (ssh-keygen), para a impressão digital ser conferida com a do OpenSSH. */
const dir = mkdtempSync(join(tmpdir(), "acessos-"));
function par(nome) {
  const f = join(dir, nome);
  execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", nome, "-f", f]);
  const pub = readFileSync(`${f}.pub`, "utf8").trim();
  return { pub, corpo: pub.split(" ").slice(0, 2).join(" "), impressao: execFileSync("ssh-keygen", ["-lf", `${f}.pub`], { encoding: "utf8" }).split(" ")[1] };
}
const mac = par("mac"), fulano = par("fulano"), cliente = par("cliente"), estranha = par("estranha");
const conhecidas = { esteMac: [mac.pub], admins: [{ nome: "Fulano", chave: fulano.corpo }] };
const b64 = (l) => Buffer.from(l, "utf8").toString("base64");

test("acessos: a linha do authorized_keys vira opções, corpo e comentário; a impressão digital é a do ssh-keygen", () => {
  const l = lerLinhaDeChave(`no-agent-forwarding,command="echo a b" ${fulano.corpo} meu-bot-admin:Fulano`);
  assert.deepEqual(l, { opcoes: 'no-agent-forwarding,command="echo a b"', corpo: fulano.corpo, comentario: "meu-bot-admin:Fulano" });
  assert.deepEqual(lerLinhaDeChave(`  ${mac.corpo}  `), { opcoes: "", corpo: mac.corpo, comentario: "" });
  assert.equal(lerLinhaDeChave("# comentário"), null); assert.equal(lerLinhaDeChave("ssh-ed25519 curto x"), null);
  for (const k of [mac, fulano, cliente, estranha]) assert.equal(impressaoDe(k.corpo), k.impressao);
});

test("acessos: de quem é a chave sai do corpo; o comentário não faz de ninguém admin nem 'você'", () => {
  assert.deepEqual(classificar({ corpo: mac.corpo, comentario: "qualquer" }, conhecidas), { classe: "voce", admin: null });
  assert.deepEqual(classificar({ corpo: fulano.corpo, comentario: "meu-bot-admin" }, conhecidas), { classe: "admin", admin: "Fulano" });
  // Chave de fora que se diz admin (ou este Mac) no comentário continua desconhecida.
  assert.equal(classificar({ corpo: estranha.corpo, comentario: "meu-bot-admin:Fulano" }, conhecidas).classe, "desconhecida");
  assert.equal(classificar({ corpo: estranha.corpo, comentario: "meu-box@meu-bot-admin-mac" }, conhecidas).classe, "desconhecida");
  assert.equal(classificar({ corpo: cliente.corpo, comentario: "meu-bot-cliente:c21c8b85:507f" }, conhecidas).classe, "cliente");
  for (const c of ["meu-bot-entrega", "meu-bot-ponte-local", "meu-bot-auditoria:entrega"]) assert.equal(classificar({ corpo: cliente.corpo, comentario: c }, conhecidas).classe, "entrega");
  // O super admin está na lista de admins com a chave deste Mac: é "você", não um admin a revogar.
  assert.equal(classificar({ corpo: mac.corpo, comentario: "" }, { esteMac: [mac.pub], admins: [{ nome: "Diego", chave: mac.corpo }] }).classe, "voce");
});

test("acessos: lê a saída da máquina (root primeiro), não repete a mesma chave e mostra a do arquivo do root como autorizada", () => {
  const out = ["ROOT", "LIGADO=1", "SENHA=no", "CONTA\troot", `CHAVE\troot\tconta\t${b64(mac.pub)}`, `CHAVE\troot\tconta\t${b64(mac.pub)}`, `CHAVE\troot\tconta\t${b64(`${estranha.corpo} alguem@outro-mac`)}`,
    "CONTA\tbox-c1", `CHAVE\tbox-c1\tconta\t${b64(`${cliente.corpo} meu-bot-cliente:c21c:507f`)}`, `CHAVE\tbox-c1\tconta\t${b64(`${fulano.corpo} meu-bot-admin`)}`, `CHAVE\tbox-c1\troot\t${b64(`no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano`)}`,
    "CONTA\tbox-c2", "CHAVE\tNome Ruim\tconta\tAAAA", `CHAVE\tbox-c2\toutro\t${b64(mac.pub)}`, `CHAVE\tbox-c2\tconta\t${b64("isto não é chave")}`, "lixo"].join("\n");
  const l = lerAcessos(out);
  assert.equal(l.root, true); assert.equal(l.ligado, true); assert.equal(l.senha, false);
  assert.deepEqual(l.contas.map((c) => [c.conta, c.chaves.length]), [["root", 2], ["box-c1", 3], ["box-c2", 0]]);
  assert.deepEqual(chavesDaConta(l.contas[0].chaves, conhecidas).map((k) => [k.classe, k.comentario]), [["voce", "mac"], ["desconhecida", "alguem@outro-mac"]]);
  // A chave do Fulano está nos dois arquivos da box: aparece uma vez, como a do arquivo do root (autorizada).
  assert.deepEqual(chavesDaConta(l.contas[1].chaves, conhecidas).map((k) => [k.classe, k.admin, k.origem]), [["admin", "Fulano", "root"], ["cliente", null, "conta"]]);
  assert.equal(lerAcessos("NAOROOT\n").root, false);
  assert.equal(lerAcessos("ROOT\nLIGADO=0\nSENHA=yes\n").senha, true); assert.equal(lerAcessos("ROOT\nLIGADO=0\nSENHA=\n").senha, null);
});

test("acessos: só conta comum recebe admin; os scripts recusam nome ou chave que não passam na régua", () => {
  assert.equal(contaAutorizavel("box-c1"), true);
  for (const c of ["root", "auditoria", "openclaw", "hermes", "Box", "a b", "x'; rm -rf /", ""]) assert.equal(contaAutorizavel(c), false, c);
  for (const c of ["root", "auditoria", "x'; id"]) assert.throws(() => autorizarSh(c, { nome: "Fulano", chave: fulano.corpo }));
  assert.throws(() => autorizarSh("box-c1", { nome: "Fulano", chave: "ssh-ed25519 AAAA'; id #" }), /chave pública inválida/);
  assert.throws(() => tirarChaveSh(["box-c1'; id"], fulano.corpo), /conta inválida/);
  assert.throws(() => tirarChaveSh([], fulano.corpo)); assert.throws(() => tirarChaveSh(["box-c1"], "não é chave"), /chave pública inválida/);
  const sh = autorizarSh("box-c1", { nome: "João Silva", chave: `${fulano.corpo} qualquer comentário` });
  // A linha entra no arquivo do root da conta, com as opções do suporte e o nome do admin; só com a autorização ligada.
  assert.ok(sh.includes(`'no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Joao-Silva'`));
  assert.match(sh, new RegExp(`F=${ADMIN_CHAVES_DIR}/\\$N`)); assert.match(sh, /chown root:root "\$F"; chmod 644 "\$F"/);
  assert.match(sh, /\[ "\$LIGADO" = 1 \] \|\| \{ echo "ERRO=a autorização por box ainda não está ligada/);
  assert.match(sh, /grep -qxE 'sudo\|wheel\|admin'/);
  // Ligar e desligar a senha: conferem a sintaxe antes do reload e desfazem se o sshd não obedeceu.
  for (const s of [acessosLigarSh(), senhaDesligarSh([mac.corpo])]) { assert.match(s, /sshd -t/); assert.match(s, /systemctl reload ssh/); assert.match(s, /rm -f "\$F"/); assert.match(s, /^\[ "\$\(id -u\)" = 0 \]/); }
  assert.match(acessosLigarSh(), new RegExp(`AuthorizedKeysFile \\$A ${ADMIN_CHAVES_DIR}/%u`));
  assert.match(senhaDesligarSh([mac.corpo]), /a chave deste Mac não está no root/);
  assert.ok(senhaDesligarSh([mac.corpo]).includes(`for K in '${mac.corpo}'; do`));
  assert.throws(() => senhaDesligarSh(["não é chave"]), /chave pública inválida/);
});

test("acessos: desligar a senha recusa quando a chave deste Mac não está no root, mesmo com outra chave lá", () => {
  const q = maquina();
  writeFileSync(join(q.m, "bin", "sshd"), "#!/bin/sh\necho 'passwordauthentication yes'\n");
  const ak = join(q.casa("root"), ".ssh", "authorized_keys");
  const recusa = /^ERRO=a chave deste Mac não está no root: sem a senha você não entraria mais$/m;
  // Só a chave de entrega, ou a deste Mac comentada: recusa antes de escrever qualquer coisa.
  writeFileSync(ak, `restrict ${estranha.corpo} meu-bot-entrega\n# ${mac.pub}\n`);
  assert.match(q.rodar(senhaDesligarSh([mac.corpo])), recusa);
  // Sem chave nenhuma deste Mac para conferir, também recusa.
  writeFileSync(ak, `${mac.pub}\n`);
  assert.match(q.rodar(senhaDesligarSh([])), recusa);
  // Com a senha já desligada não há o que conferir.
  writeFileSync(join(q.m, "bin", "sshd"), "#!/bin/sh\necho 'passwordauthentication no'\n");
  assert.match(q.rodar(senhaDesligarSh([])), /^SSHCHAVE=ok ja$/m);
});

/** Roda um script do core numa máquina de mentira: sem o guard de root, com /etc/passwd, /root, a pasta do root e o sshd trocados. */
function maquina() {
  const m = mkdtempSync(join(tmpdir(), "acessos-maq-"));
  const bin = join(m, "bin"), casas = join(m, "home"), adm = join(m, "adm");
  for (const d of [bin, adm, join(m, "root", ".ssh"), join(casas, "box-c1", ".ssh"), join(casas, "box-c2", ".ssh")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(m, "passwd"), `root:x:0:0::${join(m, "root")}:/bin/bash\nnobody:x:65534:65534::/x:/usr/sbin/nologin\nbox-c1:x:1001:1001::${join(casas, "box-c1")}:/bin/bash\nbox-c2:x:1002:1002::${join(casas, "box-c2")}:/bin/bash\n`);
  writeFileSync(join(bin, "sshd"), `#!/bin/sh\nprintf 'authorizedkeysfile .ssh/authorized_keys ${adm}/%%u\\npasswordauthentication no\\n'\n`);
  writeFileSync(join(bin, "getent"), `#!/bin/sh\ngrep "^$2:" "${join(m, "passwd")}"\n`);
  for (const f of ["sshd", "getent"]) chmodSync(join(bin, f), 0o755);
  const rodar = (sh) => execFileSync("sh", ["-c", sh.replace('[ "$(id -u)" = 0 ] || { echo "NAOROOT"; exit 0; }\n', "").replaceAll("/etc/passwd", join(m, "passwd")).replaceAll(ADMIN_CHAVES_DIR, adm).replaceAll("/root", join(m, "root"))], { encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  return { m, adm, casa: (n) => (n === "root" ? join(m, "root") : join(casas, n)), rodar };
}

test("acessos: o script de leitura lista root e as contas de login, dos dois arquivos, e o parser fecha a volta", () => {
  const q = maquina();
  writeFileSync(join(q.casa("root"), ".ssh", "authorized_keys"), `# do painel\n${mac.pub}\n\n${estranha.corpo} alguem@outro-mac\n`);
  writeFileSync(join(q.casa("box-c1"), ".ssh", "authorized_keys"), `${cliente.corpo} meu-bot-cliente:c21c:507f\n${fulano.corpo} meu-bot-admin`); // sem quebra no fim
  writeFileSync(join(q.adm, "box-c2"), `no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano\n`);
  const l = lerAcessos(q.rodar(ACESSOS_SH));
  assert.equal(l.root, true); assert.equal(l.ligado, true); assert.equal(l.senha, false);
  assert.deepEqual(l.contas.map((c) => c.conta), ["root", "box-c1", "box-c2"]);
  assert.deepEqual(l.contas.map((c) => chavesDaConta(c.chaves, conhecidas).map((k) => `${k.classe}/${k.origem}`)), [["voce/conta", "desconhecida/conta"], ["admin/conta", "cliente/conta"], ["admin/root"]]);
  assert.equal(l.contas[0].chaves[1].impressao, estranha.impressao);
});

test("acessos: tirar uma chave mexe só nela, deixa cópia do arquivo da conta e não deixa o root sem chave", () => {
  const q = maquina();
  const ak = (n) => join(q.casa(n), ".ssh", "authorized_keys");
  writeFileSync(ak("root"), `${mac.pub}\n${fulano.corpo} meu-bot-admin:Fulano\n`);
  writeFileSync(ak("box-c1"), `${cliente.corpo} meu-bot-cliente:c21c:507f\n${fulano.corpo} meu-bot-admin\n`);
  writeFileSync(join(q.adm, "box-c1"), `no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano\n`);
  writeFileSync(ak("box-c2"), `${mac.pub}\n`);
  writeFileSync(join(q.adm, "box-c2"), `no-agent-forwarding,no-X11-forwarding ${fulano.corpo} meu-bot-admin:Fulano\nno-agent-forwarding,no-X11-forwarding ${estranha.corpo} meu-bot-admin:Outra\n`);
  assert.match(q.rodar(tirarChaveSh(["root", "box-c1", "box-c2"], fulano.corpo)), /^REMOVIDAS=4$/m);
  assert.equal(readFileSync(ak("root"), "utf8"), `${mac.pub}\n`);
  assert.equal(readFileSync(ak("box-c1"), "utf8"), `${cliente.corpo} meu-bot-cliente:c21c:507f\n`);
  assert.equal(readFileSync(join(q.adm, "box-c2"), "utf8"), `no-agent-forwarding,no-X11-forwarding ${estranha.corpo} meu-bot-admin:Outra\n`);
  assert.equal(readFileSync(ak("box-c2"), "utf8"), `${mac.pub}\n`);
  // Cópia ao lado do arquivo da conta; na pasta do root, o arquivo que ficou vazio some e nenhum a mais aparece.
  assert.equal(readdirSync(join(q.casa("box-c1"), ".ssh")).filter((f) => f.startsWith("authorized_keys.antes-")).length, 1);
  assert.deepEqual(readdirSync(q.adm), ["box-c2"]);
  assert.equal(existsSync(`${ak("box-c2")}.meu-bot.tmp`), false);
  // A última chave do root não sai: a máquina ficaria sem entrada.
  assert.match(q.rodar(tirarChaveSh(["root"], mac.pub)), /^ERRO=o root ficaria sem nenhuma chave SSH$/m);
  assert.equal(readFileSync(ak("root"), "utf8"), `${mac.pub}\n`);
});

test("acessos: as ações novas estão no catálogo da auditoria, com o texto que a tela mostra", () => {
  for (const a of ["acesso.autorizar", "acesso.revogar", "acesso.remover-chave", "acesso.reconhecer", "maquina.acessos", "maquina.ssh-so-chave"]) assert.equal(isAcao(a), true, a);
  assert.equal(textoDaLinha({ acao: "acesso.autorizar", alvo: "Fulano em box-c1", detalhe: "" }), "autorizou o admin Fulano em box-c1");
  assert.equal(textoDaLinha({ acao: "acesso.revogar", alvo: "Fulano de tudo", detalhe: "" }), "revogou o admin Fulano de tudo");
});

test("chavesDaConta: diz qual chave deste Mac é a do app admin e qual é pessoal (só muda o rótulo do selo)", () => {
  const pessoal = par("pessoal");
  const c = { esteMac: [mac.pub, pessoal.pub], esteMacApp: mac.pub, admins: [{ nome: "Fulano", chave: fulano.corpo }] };
  const lidas = [{ origem: "conta", opcoes: "", corpo: pessoal.corpo, comentario: "eu@mac", impressao: impressaoDe(pessoal.corpo) }, { origem: "conta", opcoes: "", corpo: mac.corpo, comentario: "meu-bot-admin:eu", impressao: impressaoDe(mac.corpo) }, { origem: "root", opcoes: "", corpo: fulano.corpo, comentario: "meu-bot-admin:Fulano", impressao: impressaoDe(fulano.corpo) }];
  assert.deepEqual(chavesDaConta(lidas, c).map((k) => [k.classe, k.desteMac]), [["voce", "pessoal"], ["voce", "app"], ["admin", null]]);
  // Sem saber qual é a do app (Conhecidas de antes), toda chave deste Mac conta como pessoal: o rótulo só perde a distinção.
  assert.deepEqual(chavesDaConta(lidas, { esteMac: [mac.pub, pessoal.pub], admins: [] }).map((k) => [k.classe, k.desteMac]), [["voce", "pessoal"], ["voce", "pessoal"], ["desconhecida", null]]);
});
