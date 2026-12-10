// O acesso deste computador à máquina fixa (Claude Code Compartilhado): a régua da resposta da conta, os arquivos do
// ~/.ssh e o próximo passo de cada estado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("../../dist/main/maquina/acesso-fixa-core.js");

const HOST = `ssh-ed25519 ${Buffer.concat([Buffer.from([0, 0, 0, 11]), Buffer.from("ssh-ed25519"), Buffer.from([0, 0, 0, 32]), Buffer.alloc(32, 9)]).toString("base64")}`;
const PRONTO = { estado: "pronto", endereco: "2.24.31.253", porta: 22, usuario: "box-c3", chaveHost: HOST, portaBackend: 19102 };
const n = C.nomesDoAcesso("meu-bot-compartilhado", "meu-box-compartilhado");

test("nomes: o alias é a máquina fixa; a chave é a do app", () => {
  assert.deepEqual(n, { alias: "meu-box-compartilhado", conf: "meu-box-compartilhado.conf", chave: "meu-bot-compartilhado_ed25519", knownHosts: "meu-box-compartilhado_known_hosts" });
});

test("a resposta da conta passa pela régua antes de chegar ao ~/.ssh", () => {
  assert.deepEqual(C.lerEstadoDoAcesso(PRONTO), PRONTO);
  for (const e of ["sem-pedido", "sem-permissao", "sem-addon", "aguardando", "sem-vaga", "suspenso"]) assert.deepEqual(C.lerEstadoDoAcesso({ estado: e, lixo: 1 }), { estado: e });
  for (const ruim of [{ endereco: "a b" }, { endereco: "-oProxyCommand=x" }, { usuario: "root" }, { usuario: "box-c3\nHost *" }, { chaveHost: `${HOST} comentario` }, { chaveHost: "ssh-rsa AAAA" }, { porta: 0 }, { portaBackend: "19102" }]) {
    assert.equal(C.lerEstadoDoAcesso({ ...PRONTO, ...ruim }), null, JSON.stringify(ruim));
  }
  for (const ruim of [null, [], "pronto", { estado: "outro" }]) assert.equal(C.lerEstadoDoAcesso(ruim), null);
});

test("os arquivos do alias: host, usuário e chave fixados; Include no topo, uma vez só", () => {
  const conf = C.confDoAcesso(n, PRONTO, "meu-bot-compartilhado");
  for (const l of ["Host meu-box-compartilhado", "    HostName 2.24.31.253", "    Port 22", "    User box-c3", "    IdentityFile ~/.ssh/meu-bot-compartilhado_ed25519", "    IdentitiesOnly yes", "    HostKeyAlias meu-box-compartilhado", "    UserKnownHostsFile ~/.ssh/meu-box-compartilhado_known_hosts", "    StrictHostKeyChecking yes"]) assert.ok(conf.split("\n").includes(l), l);
  assert.equal(C.knownHostsDoAcesso(n, PRONTO), `meu-box-compartilhado ${HOST}\n`);
  assert.equal(C.configComIncludeDoAcesso("", n), "Include ~/.ssh/meu-box-compartilhado.conf\n");
  const antes = "Host outro\n    HostName 1.2.3.4\n";
  const depois = C.configComIncludeDoAcesso(antes, n);
  assert.ok(depois.startsWith("Include ~/.ssh/meu-box-compartilhado.conf\n\n") && depois.endsWith(antes), "antes de qualquer Host");
  assert.equal(C.configComIncludeDoAcesso(depois, n), null, "já está: nada a escrever");
});

test("a chave que vai à conta: só tipo e base64", () => {
  assert.equal(C.chaveParaAConta(`${HOST} meu-box-compartilhado\n`), HOST);
  assert.equal(C.chaveParaAConta("ssh-rsa AAAA x"), null);
});

test("o passo de cada estado e o texto do seletor", () => {
  assert.deepEqual(["sem-pedido", "aguardando", "sem-vaga", "suspenso", "sem-permissao", "sem-addon"].map((estado) => C.passoDoAcesso({ estado })), ["pedir", "esperar", "esperar", "esperar", "parar", "parar"]);
  assert.equal(C.passoDoAcesso(PRONTO), "gravar");
  assert.match(C.textoDoAcesso({ estado: "aguardando" }), /Preparando a sua máquina/);
  assert.match(C.textoDoAcesso({ estado: "sem-vaga" }), /fila/);
  assert.match(C.textoDoAcesso({ estado: "suspenso" }), /suspenso/);
  assert.match(C.textoDoAcesso("erro", "x"), /\(x\)/);
  assert.match(C.textoDoAcesso("instalando", "backend"), /Instalando o meu-bot/);
});
