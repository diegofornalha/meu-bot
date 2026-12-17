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

// ---- uso das contas do Claude: o que o Claude Code Global mediu segue para a conta-api
const HOJE = "2026-12-11", AGORA = Date.UTC(2026, 11, 11, 15, 0, 0);
const balde = (peso, p = {}) => ({ pedidos: 2, entrada: 100, cacheEscrita: 2000, cacheLeitura: 90000, saida: 700, peso, ...p });
const usuarioDoDia = (contas, p = {}) => ({ limites: 0, semLeitura: 0, ultima: 1797000000, contas, ...p });
const docDeUso = () => ({ v: 1, dias: {
  "2026-12-11": { "box-c1": usuarioDoDia({ padrao: { "claude-opus-5-5": balde(42400) }, "c-1a2b3c4d": { "claude-fable-5-2": balde(9000) } }, { limites: 2 }), "box-2": usuarioDoDia({ padrao: { "claude-opus-5-5": balde(100) } }) },
  "2026-12-10": { "box-c1": usuarioDoDia({ padrao: { "claude-haiku-5-5": balde(7) } }) },
  "2026-10-01": { "box-c1": usuarioDoDia({ padrao: { "claude-opus-5-5": balde(1) } }) },
} });
/** A máquina de mentira do envio: guarda o que foi postado e responde o status pedido. */
const maquinaDeUso = (p = {}) => {
  const m = { agoraMs: AGORA, maquina: "meu-box-compartilhado", enviado: P.lerEnviado(null), postados: [], gravou: 0, status: 200, doc: docDeUso(), ...p };
  m.lerUso = () => m.doc; m.gravarEnviado = async () => { m.gravou += 1; };
  m.postar = async (corpo) => { m.postados.push(JSON.parse(JSON.stringify(corpo))); return typeof m.status === "function" ? m.status(m.postados.length) : m.status; };
  m.contas = () => [{ id: "padrao", rotulo: "Login padrão", sessaoPct: 31, semanalPct: 62, estado: "ok" }];
  return m;
};

test("uso: um dia vira linhas e usuários na régua da conta-api; nome estranho fica de fora sem derrubar o dia", () => {
  const d = P.diaDoUso(HOJE, { ...docDeUso().dias[HOJE], "Nome Ruim": usuarioDoDia({ padrao: { m: balde(1) } }), "box-c9": usuarioDoDia({ "conta@estranha": { m: balde(1) }, padrao: { "modelo com espaço": balde(1), "claude-opus-5-5": balde(5, { saida: -3, entrada: 1.5 }) } }), "box-c8": "lixo" });
  assert.deepEqual(d.usuarios.map((u) => u.usuario), ["box-c1", "box-2", "box-c9"]);
  assert.deepEqual(d.usuarios[0], { dia: HOJE, usuario: "box-c1", limites: 2, semLeitura: 0, ultima: 1797000000 });
  assert.deepEqual(d.linhas.map((l) => [l.usuario, l.conta, l.modelo, l.peso]), [["box-c1", "padrao", "claude-opus-5-5", 42400], ["box-c1", "c-1a2b3c4d", "claude-fable-5-2", 9000], ["box-2", "padrao", "claude-opus-5-5", 100], ["box-c9", "padrao", "claude-opus-5-5", 5]]);
  assert.deepEqual([d.linhas[3].saida, d.linhas[3].entrada], [0, 0], "contador que não é inteiro de zero para cima vira zero");
  assert.deepEqual(P.diaDoUso(HOJE, null), { dia: HOJE, linhas: [], usuarios: [] });
});

test("uso: só vai o dia que mudou, dentro de 35 dias, a cada 10 minutos; repetir sem mudança não manda nada", async () => {
  const m = maquinaDeUso();
  assert.match(await P.enviarUso(m), /uso → 2 dia\(s\), 4 linha\(s\)$/);
  assert.equal(m.postados.length, 1);
  assert.deepEqual(m.postados[0].dias, ["2026-12-10", "2026-12-11"], "do mais antigo para o mais novo; outubro está fora da janela");
  assert.equal(m.postados[0].maquina, "meu-box-compartilhado");
  assert.deepEqual(m.postados[0].contas, [{ id: "padrao", rotulo: "Login padrão", sessaoPct: 31, semanalPct: 62, estado: "ok" }]);
  assert.equal(m.enviado.em, AGORA); assert.deepEqual(Object.keys(m.enviado.dias).sort(), ["2026-12-10", "2026-12-11"]);
  // Um minuto depois: ainda não é hora, mesmo com uso novo.
  m.doc.dias[HOJE]["box-c1"].contas.padrao["claude-opus-5-5"].pedidos = 3;
  m.agoraMs = AGORA + 60_000;
  assert.equal(await P.enviarUso(m), null); assert.equal(m.postados.length, 1);
  // Dez minutos depois: só o dia que mudou, com o total novo do dia (não a diferença).
  m.agoraMs = AGORA + P.USO_CADA_MS;
  assert.match(await P.enviarUso(m), /1 dia\(s\), 3 linha\(s\)/);
  assert.deepEqual(m.postados[1].dias, [HOJE]);
  assert.equal(m.postados[1].linhas.find((l) => l.usuario === "box-c1" && l.conta === "padrao").pedidos, 3);
  // Sem mudança: nada vai, mas a hora da tentativa anda.
  m.agoraMs = AGORA + 2 * P.USO_CADA_MS;
  assert.equal(await P.enviarUso(m), null); assert.equal(m.postados.length, 2); assert.equal(m.enviado.em, m.agoraMs);
  // O estado gravado sobrevive a um reinício: lido do disco, não reenvia.
  const m2 = maquinaDeUso({ enviado: P.lerEnviado(JSON.parse(JSON.stringify(m.enviado))), doc: m.doc, agoraMs: AGORA + 3 * P.USO_CADA_MS });
  assert.equal(await P.enviarUso(m2), null); assert.equal(m2.postados.length, 0);
});

test("uso: a conta-api recusou ou caiu → o dia fica para a próxima; sem medição na máquina, nada acontece", async () => {
  const m = maquinaDeUso({ status: 500 });
  assert.match(await P.enviarUso(m), /0 dia\(s\).*respondeu 500; o resto fica para a próxima/);
  assert.deepEqual(m.enviado.dias, {}, "nada marcado como mandado");
  m.status = 200; m.agoraMs = AGORA + P.USO_CADA_MS;
  assert.match(await P.enviarUso(m), /2 dia\(s\)/);
  const sem = maquinaDeUso({ doc: null });
  assert.equal(await P.enviarUso(sem), null); assert.equal(sem.postados.length, 0); assert.equal(sem.gravou, 0);
  // Estado estragado no disco vira estado vazio.
  for (const ruim of [null, "x", { em: "ontem", dias: { "2026-12-11": 5, lixo: "a".repeat(16) } }]) assert.deepEqual(P.lerEnviado(ruim), { em: 0, dias: {} });
});

test("uso: muitos dias saem em pacotes de até 300 linhas, sem partir um dia; as contas do root vão só no primeiro", async () => {
  const dias = {};
  for (let i = 0; i < 4; i += 1) {
    const dia = `2026-12-${String(8 + i).padStart(2, "0")}`; dias[dia] = {};
    for (let u = 0; u < 120; u += 1) dias[dia][`box-c${u + 1}`] = usuarioDoDia({ padrao: { "claude-opus-5-5": balde(u) } });
  }
  const m = maquinaDeUso({ doc: { v: 1, dias } });
  assert.match(await P.enviarUso(m), /4 dia\(s\), 480 linha\(s\)$/);
  assert.deepEqual(m.postados.map((p) => [p.dias.length, p.linhas.length]), [[2, 240], [2, 240]]);
  assert.ok(Array.isArray(m.postados[0].contas)); assert.equal(m.postados[1].contas, null);
  // O segundo pacote falha: o primeiro fica marcado e só o segundo volta na próxima.
  const f = maquinaDeUso({ doc: { v: 1, dias }, status: (n) => (n === 2 ? 502 : 200) });
  assert.match(await P.enviarUso(f), /2 dia\(s\), 240 linha\(s\) · a conta-api respondeu 502/);
  f.status = 200; f.agoraMs = AGORA + P.USO_CADA_MS;
  await P.enviarUso(f);
  assert.deepEqual(f.postados[2].dias, ["2026-12-10", "2026-12-11"]);
});

test("uso: das contas do root vão o id, o rótulo, os percentuais, o número fixo, se está ligada e o e-mail da conta", () => {
  const listar = () => ({ contas: [
    { id: "c-1a2b3c4d", rotulo: "Conta 2", numero: 4, ativa: true, email: "root2@exemplo.com", uso: { sessao: { pct: 30.6 }, semanal: { pct: 62 }, estado: "aviso" } },
    { id: "padrao", rotulo: "admin@exemplo.com", numero: 2, email: "admin@exemplo.com", uso: { sessao: null, semanal: null, estado: "desconhecida" } },
    { id: "c-0a0b0c0d", rotulo: "Reserva", numero: 1000, ativa: false, email: "duas\nlinhas@exemplo.com", uso: {} },
    { id: "global", rotulo: "Claude Code Global", uso: {} },
  ] });
  const c = P.contasDoRoot(listar);
  assert.deepEqual(c, [
    { id: "c-1a2b3c4d", rotulo: "Conta 2", sessaoPct: 31, semanalPct: 62, estado: "aviso", numero: 4, email: "root2@exemplo.com", ativa: true },
    { id: "padrao", rotulo: null, sessaoPct: null, semanalPct: null, estado: "desconhecida", numero: 2, email: "admin@exemplo.com", ativa: true },
    { id: "c-0a0b0c0d", rotulo: "Reserva", sessaoPct: null, semanalPct: null, estado: null, numero: null, email: null, ativa: false },
  ], "o rótulo com e-mail segue de fora (texto livre); o e-mail vai no campo dele, e só com forma de e-mail; número fora da régua não vai");
  assert.equal(P.contasDoRoot(() => ({ contas: Array.from({ length: 60 }, (_, i) => ({ id: `c-${String(i).padStart(8, "0")}`, uso: {} })) })).length, 40, "o teto do rodízio: a conta-api recusa lista maior");
  assert.equal(P.contasDoRoot(() => { throw new Error("sem o Claude Code Global"); }), null);
});

// ---- quem precisa ter conta própria no rodízio: o que a conta-api diz vira o exigencia.json do Claude Code Global
const REG2 = { [ID]: { usuario: "box-c1", portaBackend: 19100, conta: "abcdef01" }, [ID2]: { usuario: "box-c3", portaBackend: 19101, conta: "abcdef02" } };
const maquinaDeRegras = (p = {}) => {
  const m = { agoraMs: AGORA, registro: REG2, atual: null, temGlobal: true, gravados: [], pedidos: 0, resposta: { status: 200, corpo: { maquina: "meu-box-compartilhado", usuarios: { "box-c1": { exige: false, cortesiaAte: "2026-12-18T03:00:00.000Z" }, "box-c3": { exige: true, cortesiaAte: null } } } }, ...p };
  m.buscar = async () => { m.pedidos += 1; if (m.resposta instanceof Error) throw m.resposta; return m.resposta; };
  m.gravar = async (doc) => { m.gravados.push(JSON.parse(JSON.stringify(doc))); m.atual = doc; };
  return m;
};

test("regras: só as boxes desta máquina entram, com a régua; resposta fora do formato não vale", () => {
  assert.deepEqual(P.lerRegras({ usuarios: { "box-c1": { exige: 1, cortesiaAte: "amanhã" }, "box-c3": { exige: true, cortesiaAte: "2026-12-18T03:00:00.000Z", email: "x@y.z" }, "box-1": { exige: true }, "box-c9": { exige: true }, root: { exige: true } } }, REG2),
    { "box-c1": { exige: false, cortesiaAte: null }, "box-c3": { exige: true, cortesiaAte: "2026-12-18T03:00:00.000Z" } }, "as boxes do dono e as de outra máquina ficam de fora; só `true` exige");
  assert.deepEqual(P.lerRegras({ usuarios: { "box-c1": "sim", __proto__: { "box-c3": { exige: true } } } }, REG2), {}, "box sem regra não é exigida");
  assert.deepEqual(P.lerRegras({ usuarios: { "box-c1": { exige: false, cortesiaAte: null, tiraContas: true }, "box-c3": { exige: true, tiraContas: "sim" }, "box-1": { exige: false, tiraContas: true } } }, REG2),
    { "box-c1": { exige: false, cortesiaAte: null, tiraContas: true }, "box-c3": { exige: true, cortesiaAte: null } }, "a marca do super admin passa só como `true`, e só para box desta máquina");
  for (const ruim of [null, {}, { usuarios: null }, { usuarios: [] }, "texto"]) assert.equal(P.lerRegras(ruim, REG2), null);
});

test("regras: o direito ao modelo mais avançado passa só como true ou false; sem o campo, a regra não o inventa", () => {
  assert.deepEqual(P.lerRegras({ usuarios: { "box-c1": { exige: false, cortesiaAte: null, modeloAvancado: false }, "box-c3": { exige: true, modeloAvancado: true, tiraContas: true }, "box-1": { exige: false, modeloAvancado: false } } }, REG2),
    { "box-c1": { exige: false, cortesiaAte: null, modeloAvancado: false }, "box-c3": { exige: true, cortesiaAte: null, tiraContas: true, modeloAvancado: true } });
  // Site de antes do adicional, ou adicional fora do catálogo daquele ambiente: sem o campo, ninguém é barrado.
  assert.deepEqual(P.lerRegras({ usuarios: { "box-c1": { exige: false }, "box-c3": { exige: true, modeloAvancado: "false" } } }, REG2), { "box-c1": { exige: false, cortesiaAte: null }, "box-c3": { exige: true, cortesiaAte: null } });
  // O que o provisionador grava é o que o Claude Code Global lê.
  const lidas = req("../../backend-colima/claude-global-contas.js").lerExigencia({ usuarios: P.lerRegras({ usuarios: { "box-c1": { exige: false, modeloAvancado: false } } }, REG2) });
  assert.deepEqual(lidas.get("box-c1"), { exige: false, cortesiaAte: null, modeloAvancado: false });
});

test("regras: o adicional do modelo entra no arquivo e no log quando a conta-api o manda, e a compra muda a regra na leitura seguinte", async () => {
  const usuarios = (c1) => ({ "box-c1": { exige: false, cortesiaAte: null, modeloAvancado: c1 }, "box-c3": { exige: true, cortesiaAte: null, modeloAvancado: false } });
  const m = maquinaDeRegras({ resposta: { status: 200, corpo: { usuarios: usuarios(false) } } });
  assert.equal(await P.atualizarRegras(m), "regras → 2 box(es), 1 com conta própria exigida, 2 sem o modelo mais avançado");
  assert.deepEqual(m.gravados[0].usuarios, usuarios(false));
  // A pessoa da box-c1 contratou: na leitura seguinte a regra dela muda, e o arquivo é o que o Claude Code Global lê.
  m.agoraMs += P.REGRAS_CADA_MS; m.resposta = { status: 200, corpo: { usuarios: usuarios(true) } };
  assert.equal(await P.atualizarRegras(m), "regras → 2 box(es), 1 com conta própria exigida, 1 sem o modelo mais avançado");
  assert.equal(m.atual.usuarios["box-c1"].modeloAvancado, true);
  // O adicional saiu do catálogo (ou o site voltou a uma versão de antes): o campo some e ninguém mais é barrado.
  m.agoraMs += P.REGRAS_CADA_MS; m.resposta = { status: 200, corpo: { usuarios: { "box-c1": { exige: false, cortesiaAte: null }, "box-c3": { exige: true, cortesiaAte: null } } } };
  assert.equal(await P.atualizarRegras(m), "regras → 2 box(es), 1 com conta própria exigida");
  assert.deepEqual(m.atual.usuarios, { "box-c1": { exige: false, cortesiaAte: null }, "box-c3": { exige: true, cortesiaAte: null } });
});

test("regras: grava o que a conta-api diz a cada 5 minutos; sem resposta boa fica a regra anterior", async () => {
  const m = maquinaDeRegras();
  assert.equal(await P.atualizarRegras(m), "regras → 2 box(es), 1 com conta própria exigida");
  assert.deepEqual(m.gravados, [{ em: AGORA, ems: { producao: AGORA }, usuarios: { "box-c1": { exige: false, cortesiaAte: "2026-12-18T03:00:00.000Z" }, "box-c3": { exige: true, cortesiaAte: null } } }]);
  // O formato é o que o Claude Code Global lê (claude-global-contas.js).
  const lidas = req("../../backend-colima/claude-global-contas.js").lerExigencia(m.gravados[0]);
  assert.deepEqual([...lidas.entries()], [["box-c1", { exige: false, cortesiaAte: "2026-12-18T03:00:00.000Z" }], ["box-c3", { exige: true, cortesiaAte: null }]]);
  // Antes de 5 minutos não pergunta de novo.
  m.agoraMs += P.REGRAS_CADA_MS - 1000;
  assert.equal(await P.atualizarRegras(m), null); assert.equal(m.pedidos, 1);
  // Depois: pergunta; igual, regrava só a hora e não diz nada.
  m.agoraMs += 2000;
  assert.equal(await P.atualizarRegras(m), null); assert.equal(m.pedidos, 2); assert.equal(m.gravados.length, 2);
  // A cortesia acabou: a regra muda.
  m.agoraMs += P.REGRAS_CADA_MS; m.resposta = { status: 200, corpo: { usuarios: { "box-c1": { exige: true, cortesiaAte: null }, "box-c3": { exige: true, cortesiaAte: null } } } };
  assert.equal(await P.atualizarRegras(m), "regras → 2 box(es), 2 com conta própria exigida");
  // A conta-api caiu, recusou, respondeu torto ou a rede caiu: a regra anterior fica, e só a hora da tentativa é
  // regravada (a próxima é daqui a 5 minutos, não a cada volta do timer).
  const regrasDeAntes = JSON.stringify(m.atual.usuarios);
  for (const resposta of [{ status: 503, corpo: null }, { status: 401, corpo: null }, { status: 200, corpo: { usuarios: "x" } }, new Error("ETIMEDOUT")]) {
    m.agoraMs += P.REGRAS_CADA_MS; m.resposta = resposta;
    const pedidos = m.pedidos;
    assert.match(await P.atualizarRegras(m), /fica a regra anterior$/);
    assert.equal(JSON.stringify(m.atual.usuarios), regrasDeAntes); assert.equal(m.atual.em, m.agoraMs);
    m.agoraMs += 60_000; assert.equal(await P.atualizarRegras(m), null); assert.equal(m.pedidos, pedidos + 1, "um minuto depois não pergunta de novo");
  }
  // Nunca houve regra e a conta-api ainda não tem a rota (404): o arquivo nasce vazio e ninguém é exigido.
  const nova = maquinaDeRegras({ resposta: { status: 404, corpo: null } });
  assert.match(await P.atualizarRegras(nova), /respondeu 404; fica a regra anterior$/);
  assert.deepEqual(nova.gravados, [{ em: AGORA, ems: { producao: AGORA }, usuarios: {} }]);
  // Sem o Claude Code Global na máquina não há onde gravar; relógio que voltou no tempo não trava a leitura.
  const sem = maquinaDeRegras({ temGlobal: false });
  assert.equal(await P.atualizarRegras(sem), null); assert.equal(sem.pedidos, 0);
  const futuro = maquinaDeRegras({ atual: { em: AGORA + 86_400_000, usuarios: {} } });
  assert.match(await P.atualizarRegras(futuro), /^regras → 2/);
});

test("duas instâncias: cada uma regrava só as boxes dela no exigencia.json, com o próprio relógio de 5 minutos", async () => {
  assert.deepEqual(P.pastasDe("producao"), { etc: "/etc/meu-bot/provisionador", var: "/var/lib/meu-bot-provisionador" });
  assert.deepEqual(P.pastasDe("staging"), { etc: "/etc/meu-bot/provisionador-staging", var: "/var/lib/meu-bot-provisionador-staging" });
  assert.equal(P.instanciaDe(undefined), "producao"); assert.equal(P.instanciaDe("../x"), "producao");
  // Produção grava as dela (box-c1, box-c3); o arquivo é de antes das duas instâncias (só `em`).
  const prod = maquinaDeRegras({ outras: { usuarios: ["box-c5"], portas: [19104] }, atual: { em: AGORA - 60_000, usuarios: { "box-c1": { exige: true, cortesiaAte: null } } } });
  assert.equal(await P.atualizarRegras(prod), null, "o `em` antigo ainda vale para a produção");
  prod.agoraMs += P.REGRAS_CADA_MS;
  assert.match(await P.atualizarRegras(prod), /^regras → 2 box\(es\)/);
  // O staging, logo depois, com a box dele (box-c5): pergunta já (o relógio dele é outro) e não apaga as da produção.
  const REG_S = { "44444444-4444-4444-8444-444444444444": { usuario: "box-c5", portaBackend: 19104, conta: "abcdef09" } };
  const stg = maquinaDeRegras({ instancia: "staging", outras: { usuarios: ["box-c1", "box-c3"], portas: [] }, agoraMs: prod.agoraMs + 1000, registro: REG_S, atual: prod.atual, resposta: { status: 200, corpo: { usuarios: { "box-c5": { exige: true, cortesiaAte: null }, "box-c1": { exige: false, cortesiaAte: null } } } } });
  assert.equal(await P.atualizarRegras(stg), "regras → 1 box(es), 1 com conta própria exigida");
  assert.deepEqual(stg.atual.usuarios, { "box-c1": { exige: false, cortesiaAte: "2026-12-18T03:00:00.000Z" }, "box-c3": { exige: true, cortesiaAte: null }, "box-c5": { exige: true, cortesiaAte: null } }, "a regra do staging para box-c1 (que não é dele) não entra");
  assert.deepEqual(stg.atual.ems, { producao: prod.agoraMs, staging: prod.agoraMs + 1000 });
  // A produção volta: não pergunta antes dos 5 minutos dela, e depois não apaga a box do staging; box dela que saiu do
  // registro (box-c3) sai do arquivo.
  prod.atual = stg.atual; prod.agoraMs += 2000;
  assert.equal(await P.atualizarRegras(prod), null); assert.equal(prod.pedidos, 1);
  prod.agoraMs += P.REGRAS_CADA_MS; prod.registro = { [ID]: REG2[ID] };
  await P.atualizarRegras(prod);
  assert.deepEqual(Object.keys(prod.atual.usuarios).sort(), ["box-c1", "box-c5"]);
  // A instância de staging que falha mantém as regras dela e as da outra.
  const antes = JSON.stringify(prod.atual.usuarios);
  stg.atual = prod.atual; stg.outras = { usuarios: ["box-c1"], portas: [] }; stg.agoraMs = prod.agoraMs + P.REGRAS_CADA_MS; stg.resposta = { status: 503, corpo: null };
  assert.match(await P.atualizarRegras(stg), /fica a regra anterior$/);
  assert.equal(JSON.stringify(stg.atual.usuarios), antes);
});

test("duas instâncias: o staging que grava primeiro não empresta o relógio dele à produção", async () => {
  // Arquivo de antes das duas (só `em`), lido pela produção há 2 minutos. O staging é instalado logo em seguida e grava.
  const REG_S = { "44444444-4444-4444-8444-444444444444": { usuario: "box-c5", portaBackend: 19104, conta: "abcdef09" } };
  const stg = maquinaDeRegras({ instancia: "staging", outras: { usuarios: ["box-c1", "box-c3"], portas: [] }, registro: REG_S, atual: { em: AGORA - 120_000, usuarios: { "box-c1": { exige: true, cortesiaAte: null } } }, resposta: { status: 200, corpo: { usuarios: { "box-c5": { exige: true, cortesiaAte: null } } } } });
  await P.atualizarRegras(stg);
  assert.deepEqual(stg.atual.ems, { staging: AGORA });
  // A produção, na volta seguinte: o `em` agora é do staging, e ela pergunta já (antes ficava esperando os 5 minutos
  // dele, que ele renovava a cada leitura, e as regras da produção nunca mais eram lidas).
  const prod = maquinaDeRegras({ outras: { usuarios: ["box-c5"], portas: [19104] }, agoraMs: AGORA + 20_000, atual: stg.atual });
  assert.match(await P.atualizarRegras(prod), /^regras → 2 box\(es\)/); assert.equal(prod.pedidos, 1);
  assert.deepEqual(prod.atual.ems, { staging: AGORA, producao: AGORA + 20_000 });
  assert.deepEqual(Object.keys(prod.atual.usuarios).sort(), ["box-c1", "box-c3", "box-c5"]);
  // Daí em diante cada uma tem o próprio relógio.
  prod.agoraMs += 60_000;
  assert.equal(await P.atualizarRegras(prod), null); assert.equal(prod.pedidos, 1);
});

test("duas instâncias: nome e porta registrados pela outra não são escolhidos nem adotados", async () => {
  const outras = P.ocupadosPorOutras([{ [ID2]: { usuario: "box-c1", portaBackend: 19100, conta: "abcdef02" } }, null, { lixo: 1 }]);
  assert.deepEqual(outras, { usuarios: ["box-c1"], portas: [19100] });
  const scripts = [];
  const m = { registro: {}, gravar: async () => {}, config: CONFIG, chaveHost: CHAVE, outras, receitas: P.lerReceitas(JSON.parse(JSON.stringify(C.receitasDoProvisionador()))),
    sh: async (s) => { scripts.push(s); if (s === P.ESTADO_SH) return "U=box-compartilhado\nP=22\nFIM=1\n"; if (s.includes("DONO=")) return "DONO=1\n"; return "BOX=criada\nRECURSOS=ok\nLINGER=ok\nGLOBAL=ok\n"; } };
  const r = await P.atender({ id: ID, conta: "abcdef01", acao: "criar", chaves: [{ device: DEV, chave: CHAVE }] }, m);
  assert.equal(r.resultado, "pronto"); assert.equal(r.usuario, "box-c2", "o box-c1 é da outra instância, ainda sem usuário"); assert.equal(r.portaBackend, 19101);
  // A conta-api diz que a box é box-c1 (registro perdido), mas box-c1 é da outra instância: não adota, cria outra.
  const m2 = { ...m, registro: {} }; scripts.length = 0;
  const r2 = await P.atender({ id: ID, conta: "abcdef01", acao: "criar", usuario: "box-c1", chaves: [{ device: DEV, chave: CHAVE }] }, m2);
  assert.equal(r2.usuario, "box-c2"); assert.ok(!scripts.some((s) => s.includes("DONO=")), "nem pergunta se é dono");
});

// ---- o Claude Code Global de cada box ativa: religa só a que ficou sem
test("global das boxes: religa só a box ativa que ficou sem a chave; suspensa e em ordem ficam como estão", async () => {
  const RECEITAS = P.lerReceitas(JSON.parse(JSON.stringify(C.receitasDoProvisionador())));
  const rodados = [];
  const maquina = (conferencia, ligar = "GLOBAL=ok\n") => ({ registro: { ...REG2, "44444444-4444-4444-8444-444444444444": { usuario: "box-c4", portaBackend: 19102, conta: "abcdef03" } }, receitas: RECEITAS, sh: async (script) => { rodados.push(script); return script.startsWith("[ -f") ? conferencia : ligar; } });
  assert.equal(await P.conferirGlobal(maquina("CG=box-c1:ok\nCG=box-c3:falta\nCG=box-c4:suspensa\n")), "global religado → box-c3");
  assert.deepEqual(rodados.slice(1), [G.cgLigarSh("box-c3")], "a mesma receita do admin, só para quem faltava");
  rodados.length = 0;
  assert.equal(await P.conferirGlobal(maquina("CG=box-c1:ok\nCG=box-c3:ok\nCG=box-c4:sem-usuario\n")), null);
  assert.equal(rodados.length, 1, "tudo certo: nenhuma chave é trocada");
  // Máquina sem o Claude Code Global, ou saída que não se lê: não mexe em nada.
  for (const out of ["CG=sem-global\n", "CG=sem-global\nCG=box-c1:falta\n", "ERRO=bash\n", "CG=root:falta\nCG=box-c1:falta; rm -rf /\n"]) { rodados.length = 0; assert.equal(await P.conferirGlobal(maquina(out)), null, out); assert.equal(rodados.length, 1); }
  assert.equal(await P.conferirGlobal(maquina("CG=box-c1:falta\n", "ERRO=usuário box-c1 não existe\n")), "global religado → nenhuma · não consegui: box-c1 (usuário box-c1 não existe)");
  assert.equal(await P.conferirGlobal({ registro: {}, receitas: RECEITAS, sh: async () => { throw new Error("não devia rodar"); } }), null);
  assert.throws(() => P.cgConferirSh(["box-c1", "root"]), /fora do formato/);
  assert.throws(() => P.cgConferirSh(["box-c1; rm -rf /"]), /fora do formato/);
});

test("cgConferirSh em bash de verdade: ok, falta (sem chave, chave diferente, sem arquivo), suspensa e sem usuário", { skip: process.platform === "win32" }, () => {
  const d = mkdtempSync(join(tmpdir(), "prov-cg-")), bin = join(d, "bin"), etc = join(d, "etc");
  mkdirSync(bin); mkdirSync(join(etc, "chaves"), { recursive: true });
  const falso = (nome, corpo) => { writeFileSync(join(bin, nome), `#!/bin/bash\n${corpo}\n`); chmodSync(join(bin, nome), 0o755); };
  // box-c1 em ordem · box-c2 sem a chave do root · box-c3 com chave diferente · box-c4 suspensa · box-c5 sem arquivo · box-c6 não existe
  falso("getent", `if [ "$1" = passwd ]; then [ "$2" = box-c6 ] && exit 2; echo "$2:x:1001:1001::${d}/home/$2:/bin/bash"; else [ "$2" = box-c4 ] && echo "$2:!:19000:0:99999:7::1:" || echo "$2:!:19000:0:99999:7:::"; fi`);
  falso("runuser", 'shift 3; exec "$@"');
  const K = "k".repeat(48);
  const box = (n, chaveRoot, chaveDela) => {
    mkdirSync(join(d, "home", n, ".local", "share", "meu-bot"), { recursive: true });
    if (chaveRoot !== null) writeFileSync(join(etc, "chaves", n), chaveRoot);
    if (chaveDela !== null) writeFileSync(join(d, "home", n, ".local", "share", "meu-bot", "claude-global.json"), JSON.stringify({ url: "http://127.0.0.1:18780", chave: chaveDela }));
  };
  box("box-c1", K, K); box("box-c2", null, K); box("box-c3", K, "z".repeat(48)); box("box-c4", null, null); box("box-c5", K, null);
  const nomes = ["box-c1", "box-c2", "box-c3", "box-c4", "box-c5", "box-c6"];
  const rodar = () => execFileSync("bash", ["-c", P.cgConferirSh(nomes, etc)], { encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.deepEqual(P.lerConferencia(rodar()), { instalado: false, boxes: {} }, "sem o config.json do global, nada é conferido");
  writeFileSync(join(etc, "config.json"), '{"porta": 18780}');
  assert.deepEqual(P.lerConferencia(rodar()), { instalado: true, boxes: { "box-c1": "ok", "box-c2": "falta", "box-c3": "falta", "box-c4": "suspensa", "box-c5": "falta", "box-c6": "sem-usuario" } });
  // Chave do root com caractere estranho não chega ao grep.
  writeFileSync(join(etc, "chaves", "box-c1"), 'k" /etc/passwd "');
  assert.equal(P.lerConferencia(rodar()).boxes["box-c1"], "falta");
});
