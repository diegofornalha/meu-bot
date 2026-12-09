// Provisionador da máquina compartilhada: as receitas vêm das mesmas funções do admin, as réguas barram o que vem da
// rede, e cada tarefa (criar, chaves, suspender, reativar) devolve o resultado que a conta-api espera.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const req = createRequire(import.meta.url);
const P = req("../../backend-colima/provisionador.js");
const C = req("../../dist/main/admin/provisionador-core.js");
const U = req("../../dist/main/admin/usuarios-core.js");
const G = req("../../dist/main/admin/claude-global-core.js");

const CHAVE = `ssh-ed25519 ${Buffer.concat([Buffer.from([0, 0, 0, 11]), Buffer.from("ssh-ed25519"), Buffer.from([0, 0, 0, 32]), Buffer.alloc(32, 7)]).toString("base64")}`;
const DEV = "11111111-1111-4111-8111-111111111111", ID = "22222222-2222-4222-8222-222222222222", ID2 = "33333333-3333-4333-8333-333333333333";
const CONFIG = { api: "https://conta-staging.agentesgrok.com", token: "t".repeat(32), maquina: "meu-box-compartilhado", endereco: "vps.exemplo.com", porta: 22, vagas: 2 };

test("receitas: o serviço roda exatamente o que o admin roda, só com o nome da box no lugar do modelo", () => {
  assert.equal(C.SENTINELA_PROVISIONADOR, P.SENTINELA);
  const r = P.lerReceitas(JSON.parse(JSON.stringify(C.receitasDoProvisionador())));
  assert.deepEqual(Object.keys(r).sort(), [...P.RECEITAS].sort());
  assert.equal(P.aplicar(r.recursos, "box-c7"), U.recursosSh("box-c7", U.RECURSOS_PADRAO.ramMb, U.RECURSOS_PADRAO.cpuPct));
  assert.equal(P.aplicar(r.linger, "box-c7"), U.lingerSh("box-c7"));
  assert.equal(P.aplicar(r.cgLigar, "box-c7"), G.cgLigarSh("box-c7"));
  assert.equal(P.aplicar(r.cgDesligar, "box-c7"), G.cgDesligarSh("box-c7"));
  assert.throws(() => P.aplicar(r.linger, "root"), /fora do formato/);
  assert.throws(() => P.aplicar(r.linger, "box-c1'; rm -rf /"), /fora do formato/);
  assert.equal(P.lerReceitas({ ...r, cgLigar: "echo oi" }), null, "receita sem o modelo não vale");
  assert.equal(P.lerReceitas({ recursos: r.recursos }), null);
});

test("config e vagas: as duas réguas concordam; as boxes do admin ocupam lugar, as de cliente contam dentro", () => {
  assert.deepEqual(C.configDoProvisionador(CONFIG), CONFIG);
  assert.deepEqual(P.lerConfig(CONFIG), CONFIG);
  for (const ruim of [{ api: "http://conta.exemplo.com" }, { api: "https://conta.exemplo.com/x" }, { token: "curto" }, { token: `${"t".repeat(30)} x` }, { endereco: "a b" }, { porta: 0 }, { vagas: -1 }, { vagas: 1.5 }, { maquina: "Com Espaço" }]) {
    assert.ok("erro" in C.configDoProvisionador({ ...CONFIG, ...ruim }), JSON.stringify(ruim));
    assert.equal(P.lerConfig({ ...CONFIG, ...ruim }), null, JSON.stringify(ruim));
  }
  const u = (nome) => ({ nome });
  assert.equal(C.vagasDoProvisionador({ cabem: 5, boxes: 2 }, [u("box-1"), u("box-compartilhado")]), 3);
  assert.equal(C.vagasDoProvisionador({ cabem: 5, boxes: 4 }, [u("box-1"), u("box-compartilhado"), u("box-c1"), u("box-c2")]), 3, "as de cliente não tiram vaga de si mesmas");
  assert.equal(C.vagasDoProvisionador({ cabem: 2, boxes: 6 }, [u("box-1")]), 0);
});

test("réguas: nome, porta, registro, chave e estado", () => {
  const reg = { [ID]: { usuario: "box-c1", portaBackend: 19100, conta: "abcdef01" } };
  assert.equal(P.proximoNome(reg, ["box-c2", "box-1"]), "box-c3");
  assert.equal(P.proximaPorta(reg, [19101, 22]), 19102);
  assert.deepEqual(P.lerRegistro({ ...reg, lixo: 1, [ID2]: { usuario: "root", portaBackend: 1, conta: "abcdef01" } }), reg);
  assert.deepEqual(P.chavesDaTarefa({ chaves: [{ device: DEV, chave: CHAVE }] }), [{ device: DEV, chave: CHAVE }]);
  for (const ruim of [`${CHAVE} comentario`, `${CHAVE}\nssh-ed25519 x`, "ssh-rsa AAAA", `command="x" ${CHAVE}`]) assert.equal(P.chavesDaTarefa({ chaves: [{ device: DEV, chave: ruim }] }), null, ruim);
  assert.equal(P.chavesDaTarefa({ chaves: [{ device: "x", chave: CHAVE }] }), null);
  assert.equal(P.linhaDoCliente("abcdef01", { device: DEV, chave: CHAVE }), `no-agent-forwarding,no-X11-forwarding ${CHAVE} meu-bot-cliente:abcdef01:${DEV}`);
  assert.deepEqual(P.lerEstado("U=box-1\nU=box-c1\nP=22\nP=19100\nFIM=1\n"), { ok: true, usuarios: ["box-1", "box-c1"], portas: [22, 19100] });
  assert.equal(P.lerEstado("U=box-1\n").ok, false);
  assert.equal(P.chaveDoHost(`${CHAVE} root@vps\n`), CHAVE);
  assert.equal(P.chaveDoHost("ssh-rsa AAAA root@vps"), null);
  assert.throws(() => P.boxSh("box-1", "abcdef01", [], true), /fora do formato/, "só mexe em box de cliente");
  assert.throws(() => P.suspenderSh("box-compartilhado"), /fora do formato/);
});

/** Uma máquina de mentira: responde a cada script pelo que ele contém e guarda o que rodou. */
function maquina(o = {}) {
  const rodou = [], m = {
    registro: o.registro ?? {}, gravacoes: 0, config: { ...CONFIG, ...(o.config ?? {}) }, receitas: P.lerReceitas(C.receitasDoProvisionador()), chaveHost: "chaveHost" in o ? o.chaveHost : CHAVE,
    gravar: async () => { m.gravacoes++; },
    sh: async (s) => {
      rodou.push(s);
      for (const [trecho, saida] of o.respostas ?? []) if (s.includes(trecho)) return saida;
      if (s === P.ESTADO_SH) return "U=box-1\nU=box-c1\nP=22\nP=19100\nFIM=1\n";
      if (s.includes("useradd")) return "BOX=criada\n";
      if (s.includes("authorized_keys") && s.includes("BOX=")) return "BOX=ok\n";
      if (s.includes("set-property")) return "RECURSOS=ok\n";
      if (s.includes("enable-linger")) return "LINGER=ok\n";
      if (s.includes("GLOBAL=ok")) return "GLOBAL=ok\n";
      if (s.includes("GLOBAL=desligado")) return "GLOBAL=desligado\n";
      if (s.includes("--expiredate 1")) return "SUSPENSO=ok\n";
      if (s.includes("--expiredate ''")) return "REATIVADO=ok\n";
      return "";
    },
  };
  return { m, rodou };
}
const tarefa = (x = {}) => ({ id: ID, acao: "criar", conta: "abcdef01", usuario: null, chaves: [{ device: DEV, chave: CHAVE }], ...x });

test("criar: box nova com nome e porta livres, registro gravado antes do useradd, tetos, linger e Claude Global", async () => {
  const { m, rodou } = maquina();
  const r = await P.atender(tarefa(), m);
  assert.deepEqual(r, { resultado: "pronto", usuario: "box-c2", endereco: "vps.exemplo.com", porta: 22, portaBackend: 19101, chaveHost: CHAVE, chaves: [{ device: DEV, chave: CHAVE }] });
  assert.equal(m.gravacoes, 1);
  assert.deepEqual(m.registro[ID], { usuario: "box-c2", portaBackend: 19101, conta: "abcdef01" });
  const ordem = ["useradd", "set-property", "enable-linger", "GLOBAL=ok"].map((t) => rodou.findIndex((s) => s.includes(t)));
  assert.deepEqual(ordem, [...ordem].sort((a, b) => a - b)); assert.ok(ordem.every((i) => i > 0));
  // Repetida (o serviço caiu antes de avisar): a mesma box, sem escolher outra.
  assert.equal((await P.atender(tarefa(), m)).usuario, "box-c2");
  assert.equal(m.gravacoes, 1);
});

test("criar: máquina cheia devolve sem-vaga; falha de um passo vira erro e a box fica no registro para a próxima volta", async () => {
  const cheia = maquina({ config: { vagas: 1 }, registro: { [ID2]: { usuario: "box-c1", portaBackend: 19100, conta: "99999999" } } });
  assert.deepEqual(await P.atender(tarefa(), cheia.m), { resultado: "sem-vaga" });
  assert.equal(cheia.rodou.length, 0, "nada roda na máquina");
  const falha = maquina({ respostas: [["GLOBAL=ok", "ERRO=o Claude Code Global ainda não está instalado nesta máquina\n"]] });
  assert.deepEqual(await P.atender(tarefa(), falha.m), { resultado: "erro", motivo: "o Claude Code Global ainda não está instalado nesta máquina" });
  assert.equal(falha.m.registro[ID].usuario, "box-c2");
  assert.equal((await P.atender(tarefa(), maquina({ chaveHost: null }).m)).resultado, "erro");
});

test("tarefa fora do formato não chega a comando nenhum", async () => {
  for (const ruim of [{ id: "x" }, { conta: "ABCDEF01" }, { conta: "abcdef01'; id" }, { chaves: [{ device: DEV, chave: `${CHAVE}' ; id #` }] }, { chaves: "x" }, { acao: "apagar" }]) {
    const { m, rodou } = maquina({ registro: { [ID]: { usuario: "box-c1", portaBackend: 19100, conta: "abcdef01" } } });
    assert.equal((await P.atender(tarefa(ruim), m)).resultado, "erro", JSON.stringify(ruim));
    assert.equal(rodou.length, 0, JSON.stringify(ruim));
  }
  const outra = maquina({ registro: { [ID]: { usuario: "box-c1", portaBackend: 19100, conta: "99999999" } } });
  assert.match((await P.atender(tarefa({ acao: "chaves" }), outra.m)).motivo, /outra conta/);
});

test("chaves, suspender e reativar", async () => {
  const reg = () => ({ [ID]: { usuario: "box-c1", portaBackend: 19100, conta: "abcdef01" } });
  const ch = maquina({ registro: reg() });
  assert.deepEqual(await P.atender(tarefa({ acao: "chaves", usuario: "box-c1" }), ch.m), { resultado: "chaves", chaves: [{ device: DEV, chave: CHAVE }] });
  assert.ok(!ch.rodou.some((s) => s.includes("useradd")), "trocar a chave nunca cria usuário");
  const su = maquina({ registro: reg() });
  assert.deepEqual(await P.atender(tarefa({ acao: "suspender", usuario: "box-c1", chaves: [] }), su.m), { resultado: "suspenso" });
  assert.ok(su.rodou.some((s) => s.includes("--expiredate 1")) && su.rodou.some((s) => s.includes("GLOBAL=desligado")));
  const re = maquina({ registro: reg() });
  assert.equal((await P.atender(tarefa({ acao: "reativar", usuario: "box-c1" }), re.m)).resultado, "pronto");
  assert.ok(re.rodou.some((s) => s.includes("--expiredate ''")) && !re.rodou.some((s) => s.includes("useradd")));
  // Registro perdido: adota a box só com a marca da conta no authorized_keys dela.
  const adota = maquina({ respostas: [["DONO=1", "DONO=1\n"]] });
  assert.equal((await P.atender(tarefa({ acao: "chaves", usuario: "box-c1" }), adota.m)).resultado, "chaves");
  assert.equal(adota.m.registro[ID].usuario, "box-c1");
  const alheia = maquina({ respostas: [["DONO=1", "DONO=0\n"], ["EXISTE=1", "EXISTE=1\n"]] });
  assert.equal((await P.atender(tarefa({ acao: "chaves", usuario: "box-c1" }), alheia.m)).resultado, "erro");
  assert.match((await P.atender(tarefa({ acao: "suspender", usuario: "box-c1", chaves: [] }), alheia.m)).motivo, /não está no registro/);
  assert.deepEqual(await P.atender(tarefa({ acao: "suspender", usuario: null, chaves: [] }), maquina().m), { resultado: "suspenso" }, "nunca chegou a ter box: nada a suspender");
});

test("boxSh em bash de verdade: as linhas do cliente são trocadas e as que ele pôs à mão ficam", { skip: process.platform === "win32" }, () => {
  const d = mkdtempSync(join(tmpdir(), "prov-")), bin = join(d, "bin"), home = join(d, "home");
  mkdirSync(bin); mkdirSync(join(home, ".ssh"), { recursive: true });
  const falso = (nome, corpo) => { writeFileSync(join(bin, nome), `#!/bin/bash\n${corpo}\n`); chmodSync(join(bin, nome), 0o755); };
  falso("id", 'case "$1" in -u) [ $# = 1 ] && echo 0 || echo 1001;; -nG) echo box-c1;; *) exit 0;; esac');
  falso("getent", `echo "box-c1:x:1001:1001::${home}:/bin/bash"`);
  falso("runuser", 'shift 3; exec "$@"');
  const A = join(home, ".ssh", "authorized_keys");
  writeFileSync(A, `ssh-ed25519 AAAAminha eu@meu-mac\nno-agent-forwarding,no-X11-forwarding ssh-ed25519 VELHA meu-bot-cliente:abcdef01:${DEV}`);
  const rodar = (chaves) => execFileSync("bash", ["-c", P.boxSh("box-c1", "abcdef01", chaves, false)], { encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.match(rodar([{ device: DEV, chave: CHAVE }]), /^BOX=ok$/m);
  assert.equal(readFileSync(A, "utf8"), `ssh-ed25519 AAAAminha eu@meu-mac\n${P.linhaDoCliente("abcdef01", { device: DEV, chave: CHAVE })}\n`);
  assert.match(rodar([{ device: DEV, chave: CHAVE }]), /^BOX=ok$/m);
  assert.equal(readFileSync(A, "utf8").split("\n").filter((l) => l.includes("meu-bot-cliente:")).length, 1, "repetir não duplica");
  rodar([]);
  assert.equal(readFileSync(A, "utf8"), "ssh-ed25519 AAAAminha eu@meu-mac\n", "sem chave nenhuma, só as linhas dele ficam");
});
