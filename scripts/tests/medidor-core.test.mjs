// Medidor de recursos (root): o programa embutido em medidor-core.ts roda de verdade numa máquina de mentira (cgroup,
// /proc e passwd trocados por pastas do teste) e o resumo dele é lido pelo mesmo leitor que o painel usa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const req = createRequire(import.meta.url);
const { MEDIDOR_PY, MEDIDOR_VERSAO, MEDIDOR_ESTADO_SH, MEDIDOR_DIR, MEDIDOR_UNIDADE, lerMedidor, medidorInstalarSh, medidorResumoSh, lerResumo, gargaloDe, ELASTICA_PADRAO, ELASTICA_CONF, elasticaMarcarSh, elasticaDesmarcarSh, elasticaModoSh, lerElastica } = req("../../dist/main/admin/medidor-core.js");
const { lerPreparar, passosPreparar, PREPARAR_ESTADO_SH, ORDEM_PREPARAR, ORDEM_LISTA } = req("../../dist/main/admin/preparar-core.js");
const { textoDaLinha, isAcao } = req("../../dist/main/auditoria/auditoria-core.js");

const MB = 1048576;
/** Uma máquina de mentira: box-a (1001) e box-b (1002), 32 GB, teto dos usuários em 28 GB, 8 núcleos. */
function maquina() {
  const m = mkdtempSync(join(tmpdir(), "medidor-"));
  const cg = join(m, "cg"), proc = join(m, "proc"), us = join(cg, "user.slice");
  mkdirSync(us, { recursive: true }); mkdirSync(join(proc, "pressure"), { recursive: true });
  writeFileSync(join(m, "medidor.py"), MEDIDOR_PY);
  writeFileSync(join(m, "passwd"), "root:x:0:0::/root:/bin/bash\nnobody:x:65534:65534::/x:/usr/sbin/nologin\nsvc:x:1500:1500::/x:/usr/sbin/nologin\nbox-a:x:1001:1001::/home/box-a:/bin/bash\nbox-b:x:1002:1002::/home/box-b:/bin/bash\nbox-sem-fatia:x:1003:1003::/home/x:/bin/bash\n");
  // O systemctl de mentira anota o que foi pedido e faz o efeito no cgroup de mentira (memory.high e memory.max da fatia).
  writeFileSync(join(m, "systemctl"), `#!/bin/sh
echo "$*" >> "${m}/systemctl.log"
[ -f "${m}/systemctl-falha" ] && exit 1
d="${us}/$2"
for a in "$@"; do case "$a" in
  MemoryMax=*M) v=\${a#MemoryMax=}; echo $(( \${v%M} * ${1048576} )) > "$d/memory.max" ;;
  MemoryHigh=*M) v=\${a#MemoryHigh=}; echo $(( \${v%M} * ${1048576} )) > "$d/memory.high" ;;
esac; done
`);
  chmodSync(join(m, "systemctl"), 0o755);
  const env = { PATH: process.env.PATH, MEUBOT_MEDIDOR_CG: cg, MEUBOT_MEDIDOR_PROC: proc, MEUBOT_MEDIDOR_VAR: join(m, "var"), MEUBOT_MEDIDOR_PASSWD: join(m, "passwd"), MEUBOT_MEDIDOR_NUCLEOS: "8", MEUBOT_MEDIDOR_CONF: join(m, "etc", "memoria-elastica.json"), MEUBOT_MEDIDOR_SYSTEMCTL: join(m, "systemctl") };
  const psi = (v) => `some avg10=0.00 avg60=${v.toFixed(2)} avg300=0.00 total=1\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=1\n`;
  let pids = 100;
  return {
    m, var: join(m, "var"), conf: join(m, "etc", "memoria-elastica.json"),
    /** O teto de verdade da fatia (MB), como o systemctl de mentira deixou; null = sem teto. */
    teto(uid) { const v = readFileSync(join(us, `user-${uid}.slice`, "memory.max"), "utf8").trim(); return v === "max" ? null : Number(v) / MB; },
    /** O que foi pedido ao systemd, uma linha por chamada. */
    pedidos: () => (existsSync(join(m, "systemctl.log")) ? readFileSync(join(m, "systemctl.log"), "utf8").trim().split("\n") : []),
    falharSystemd(sim) { if (sim) writeFileSync(join(m, "systemctl-falha"), ""); else rmSync(join(m, "systemctl-falha"), { force: true }); },
    /** O registro do teto elástico: [nome, de, para, tipo, modo] de cada linha. */
    registro: () => (existsSync(join(m, "var", "elastico.csv")) ? readFileSync(join(m, "var", "elastico.csv"), "utf8").trim().split("\n").map((l) => l.split(",").slice(1, 6)) : []),
    /** A fatia de um usuário: memória própria e total (MB), aperto e teto (MB ou "max"), esperas, contadores, conversas. */
    box(uid, o) {
      const d = join(us, `user-${uid}.slice`); mkdirSync(d, { recursive: true });
      writeFileSync(join(d, "memory.current"), `${(o.uso ?? o.propria + 100) * MB}\n`);
      writeFileSync(join(d, "memory.stat"), `anon ${o.propria * MB}\nfile ${100 * MB}\n`);
      writeFileSync(join(d, "memory.high"), o.aperto === undefined ? "max\n" : `${o.aperto * MB}\n`);
      writeFileSync(join(d, "memory.max"), o.teto === undefined ? "max\n" : `${o.teto * MB}\n`);
      writeFileSync(join(d, "memory.events"), `low 0\nhigh 7\nmax ${o.bateu ?? 0}\noom 0\noom_kill ${o.mortes ?? 0}\n`);
      writeFileSync(join(d, "memory.pressure"), psi(o.esperaMem ?? 0)); writeFileSync(join(d, "cpu.pressure"), psi(o.esperaCpu ?? 0));
      writeFileSync(join(d, "cpu.stat"), `usage_usec ${o.cpuUsec ?? 0}\nnr_periods 10\nnr_throttled 1\nthrottled_usec ${o.estrangulado ?? 0}\n`);
      writeFileSync(join(d, "cpu.max"), o.cota === undefined ? "max 100000\n" : `${o.cota * 1000} 100000\n`);
      writeFileSync(join(d, "memory.swap.current"), "0\n");
    },
    /** Os processos da máquina: `conversas` respostas do agente para cada uid, mais ruído que não conta. */
    processos(porUid) {
      for (const d of readdirSync(proc).filter((x) => /^\d+$/.test(x))) rmSync(join(proc, d), { recursive: true });
      const novo = (uid, args) => { const d = join(proc, String(++pids)); mkdirSync(d); writeFileSync(join(d, "cmdline"), `${args.join("\0")}\0`); writeFileSync(join(d, "status"), `Name:\tx\nUid:\t${uid}\t${uid}\t${uid}\t${uid}\n`); };
      for (const [uid, n] of Object.entries(porUid)) {
        for (let i = 0; i < n; i++) novo(uid, ["/usr/bin/claude", "-p", "--output-format", "stream-json"]);
        novo(uid, ["claude", "auth", "login"]); novo(uid, ["bash", "-c", "claude -p oi"]); novo(uid, ["node", "/x/server.js"]);
      }
      novo(0, ["/usr/bin/claude", "-p"]); // do root: não é de usuário
    },
    sistema(o) {
      writeFileSync(join(us, "memory.stat"), `anon ${o.propria * MB}\n`); writeFileSync(join(us, "memory.max"), o.teto === undefined ? "max\n" : `${o.teto * MB}\n`);
      writeFileSync(join(proc, "meminfo"), `MemTotal:       ${32768 * 1024} kB\nMemAvailable:   ${(o.disponivel ?? 20000) * 1024} kB\nSwapTotal:      ${8192 * 1024} kB\nSwapFree:       ${8000 * 1024} kB\n`);
      writeFileSync(join(proc, "loadavg"), `${(o.carga ?? 1).toFixed(2)} 1.00 1.00 1/100 999\n`);
      writeFileSync(join(proc, "pressure", "memory"), psi(o.esperaMem ?? 0)); writeFileSync(join(proc, "pressure", "cpu"), psi(o.esperaCpu ?? 0));
    },
    rodar: (agora, ...args) => execFileSync("python3", [join(m, "medidor.py"), ...args], { env: { ...env, MEUBOT_MEDIDOR_AGORA: String(agora) }, encoding: "utf8" }).trim(),
  };
}

test("medidor: o programa compila, as versões batem e a ação tem texto de tela", () => {
  assert.match(MEDIDOR_PY, new RegExp(`^VERSAO = ${MEDIDOR_VERSAO}$`, "m"));
  // Sem crase nem ${ no programa: ele mora num template do TypeScript.
  assert.equal(/`|\$\{/.test(MEDIDOR_PY), false);
  const d = mkdtempSync(join(tmpdir(), "medidor-py-")); writeFileSync(join(d, "r.py"), MEDIDOR_PY);
  execFileSync("python3", ["-m", "py_compile", join(d, "r.py")]);
  assert.ok(isAcao("maquina.medidor"));
  assert.equal(textoDaLinha({ acao: "maquina.medidor", alvo: "v1", detalhe: "" }), "instalou o medidor de recursos desta máquina (v1)");
});

test("medidor: grava uma linha por usuário com fatia e uma da máquina, e conta só as respostas do agente", () => {
  const q = maquina(), t = 1_800_000_000;
  q.sistema({ propria: 3000, teto: 28000, disponivel: 25000, carga: 2.5, esperaCpu: 1.5 });
  q.box(1001, { propria: 2500, aperto: 9216, teto: 10240, esperaMem: 0.5, cpuUsec: 5_000_000, estrangulado: 1000, bateu: 2, mortes: 1, cota: 400 });
  q.box(1002, { propria: 400 });
  q.processos({ 1001: 3, 1002: 0 });
  assert.equal(q.rodar(t), "MEDIDOR=ok usuarios=2");
  const dia = new Date(t * 1000).toISOString().slice(0, 10);
  const linhas = readFileSync(join(q.var, `${dia}.csv`), "utf8").trim().split("\n");
  assert.deepEqual(linhas, [
    `${t},U,box-a,1001,2500,2600,9216,10240,0.50,0.00,5000000,1000,2,1,3,400,0`,
    `${t},U,box-b,1002,400,500,,,0.00,0.00,0,0,0,0,0,,0`,
    `${t},M,32768,25000,3000,28000,0.00,1.50,2.50,8,8192,8000`,
  ]);
  // Só o root lê o histórico.
  assert.equal(statSync(q.var).mode & 0o077, 0); assert.equal(statSync(join(q.var, `${dia}.csv`)).mode & 0o077, 0);
  // A leitura seguinte acrescenta ao mesmo arquivo; a de outro dia abre outro.
  q.rodar(t + 60); q.rodar(t + 86400);
  assert.equal(readFileSync(join(q.var, `${dia}.csv`), "utf8").trim().split("\n").length, 6);
  assert.equal(readdirSync(q.var).filter((f) => f.endsWith(".csv")).length, 2);
});

test("medidor: apaga os dias com mais de 30 e deixa o que não é dele", () => {
  const q = maquina(), t = 1_800_000_000;
  q.sistema({ propria: 100, teto: 28000 }); q.box(1001, { propria: 100 }); q.processos({});
  mkdirSync(q.var, { recursive: true });
  const dia = (d) => `${new Date((t - d * 86400) * 1000).toISOString().slice(0, 10)}.csv`;
  for (const f of [dia(40), dia(31), dia(29), "anotacao.txt"]) writeFileSync(join(q.var, f), "x\n");
  q.rodar(t);
  assert.equal(existsSync(join(q.var, dia(40))), false); assert.equal(existsSync(join(q.var, dia(31))), false);
  assert.equal(existsSync(join(q.var, dia(29))), true); assert.equal(existsSync(join(q.var, "anotacao.txt")), true);
});

test("medidor: o resumo dá percentis, aperto, contadores pela diferença, MB por conversa e as séries", () => {
  const q = maquina(), t0 = 1_800_000_000;
  assert.equal(lerResumo(q.rodar(t0, "--resumo", "7")).estado, "vazio");
  // 40 leituras de box-a em dois dias: 300 MB de base e 300 MB por conversa, de 0 a 9 conversas; o contador de mortes
  // sobe 1, a fatia é recriada (volta a 0) e sobe mais 2: são 3 no período.
  for (let i = 0; i < 40; i++) {
    const conv = i % 10, t = t0 + i * 3600;
    q.sistema({ propria: 1000 + conv * 300, teto: 28000, disponivel: 30000 - conv * 1000, carga: 1 + conv, esperaMem: conv === 9 ? 12 : 0 });
    q.box(1001, { propria: 300 + conv * 300, aperto: 3000, teto: 3334, esperaMem: conv === 9 ? 30 : 0, esperaCpu: conv, mortes: i < 10 ? 0 : i < 20 ? 1 : i < 30 ? 0 : 2, bateu: i, estrangulado: i * 36_000_000, cota: 200 });
    q.box(1002, { propria: 50 });
    q.processos({ 1001: conv });
    q.rodar(t);
  }
  const fim = t0 + 39 * 3600;
  const r = lerResumo(q.rodar(fim, "--resumo", "7"));
  assert.equal(r.estado, "ok"); assert.equal(r.leituras, 40); assert.equal(r.desde, t0 * 1000); assert.equal(r.ate, fim * 1000);
  assert.deepEqual(r.maquina, { totalMb: 32768, tetoUsuariosMb: 28000, propriaP50Mb: 2200, propriaP95Mb: 3700, propriaMaxMb: 3700, disponivelMinMb: 21000, esperaMemMax: 12, esperaCpuP95: 0, cargaP95: 10, nucleos: 8 });
  const a = r.boxes.find((b) => b.nome === "box-a"), b = r.boxes.find((x) => x.nome === "box-b");
  assert.equal(a.leituras, 40); assert.equal(a.propriaP50Mb, 1500); assert.equal(a.propriaP95Mb, 3000); assert.equal(a.propriaMaxMb, 3000);
  assert.equal(a.tetoMb, 3334); assert.equal(a.apertoMb, 3000); assert.equal(a.esperaMemMax, 30); assert.equal(a.esperaCpuMax, 9);
  // Apertada: as 4 leituras com espera de 30% (9 conversas, 3000 MB) e as 4 com 8 conversas (2700 MB = 90% do aperto).
  assert.equal(a.minutosApertada, 8);
  assert.equal(a.mortes, 3); assert.equal(a.bateuNoTeto, 39); assert.equal(a.conversasMax, 9); assert.equal(a.mbPorConversa, 300);
  // 36 s estrangulado a cada hora = 1% do tempo.
  assert.equal(a.estranguladoPct, 1);
  assert.equal(a.serie24h.length, 24); assert.equal(a.serie24h.at(-1), 3000); assert.equal(a.serie24h.at(-2), 2700);
  assert.equal(a.serie7d.length, 28); assert.equal(a.serie7d.at(-1), 3000); assert.equal(a.serie7d.slice(0, 20).every((v) => v === null), true);
  assert.equal(b.propriaMaxMb, 50); assert.equal(b.mbPorConversa, null); assert.equal(b.tetoMb, null); assert.equal(b.minutosApertada, 0);
  // O resumo de 1 dia só vê as últimas 24 h.
  assert.equal(lerResumo(q.rodar(fim, "--resumo", "1")).leituras, 25);
});

test("medidor: gargaloDe aponta o recurso mais usado, o nível e quantos usuários ainda cabem", () => {
  const base = { estado: "ok", desde: 1, ate: 2, leituras: 100, maquina: { totalMb: 32768, tetoUsuariosMb: 28000, propriaP50Mb: 4000, propriaP95Mb: 6000, propriaMaxMb: 7000, disponivelMinMb: 20000, esperaMemMax: 0, esperaCpuP95: 0, cargaP95: 2, nucleos: 8 }, boxes: [] };
  const box = (nome, p95, o = {}) => ({ nome, leituras: 100, propriaP50Mb: p95, propriaP95Mb: p95, propriaMaxMb: p95, tetoMb: 3072, apertoMb: 2764, esperaMemMax: 0, esperaCpuMax: 0, minutosApertada: 0, estranguladoPct: 0, bateuNoTeto: 0, mortes: 0, conversasMax: 0, mbPorConversa: null, serie24h: [], serie7d: [], ...o });
  const g = gargaloDe({ ...base, boxes: [box("box-a", 3000), box("box-b", 1000), box("box-parada", 20), box("box-c", 500, { minutosApertada: 3 })] });
  // RAM 7000/28000 = 25%; processador 2/8 = 25%: empate fica com o primeiro (memória), sem alerta.
  assert.equal(g.recurso, "ram"); assert.equal(g.usoPct, 25); assert.equal(g.nivel, "ok"); assert.equal(g.itens.length, 2);
  assert.deepEqual(g.itens.map((i) => i.texto), ["memória: 6,8 GB de 27,3 GB no pior momento (25%)", "processador: carga 2 para 8 núcleos em 95% do tempo (25%)"]);
  // Usuário típico: média do p95 dos ativos (a parada, com 20 MB, não conta) = 1500 MB; folga até 85% do teto = 16800 MB.
  assert.equal(g.tipicoMb, 1500); assert.equal(g.cabemMais, 11); assert.deepEqual(g.apertadas, ["box-c"]);
  const cpu = gargaloDe({ ...base, maquina: { ...base.maquina, cargaP95: 6.4 } });
  assert.equal(cpu.recurso, "cpu"); assert.equal(cpu.usoPct, 80); assert.equal(cpu.nivel, "aviso"); assert.equal(cpu.cabemMais, null);
  const ram = gargaloDe({ ...base, maquina: { ...base.maquina, propriaMaxMb: 26000 }, boxes: [box("box-a", 3000)] });
  assert.equal(ram.recurso, "ram"); assert.equal(ram.usoPct, 93); assert.equal(ram.nivel, "erro"); assert.equal(ram.cabemMais, 0);
  // Sem teto dos usuários, a conta é contra a RAM total.
  assert.equal(gargaloDe({ ...base, maquina: { ...base.maquina, tetoUsuariosMb: null } }).usoPct, 25);
  for (const r of [null, { ...base, estado: "vazio", maquina: null }, { ...base, estado: "sem-medidor", maquina: null }]) assert.equal(gargaloDe(r), null);
});

test("medidor: o leitor recusa saída estranha e reconhece máquina sem o medidor", () => {
  assert.equal(lerResumo(""), null); assert.equal(lerResumo("NAOROOT\n"), null); assert.equal(lerResumo("ERRO=o medidor não conseguiu resumir\n"), null);
  assert.equal(lerResumo("RESUMO=sem-medidor\n").estado, "sem-medidor");
  // Nome de usuário fora do padrão não entra (a linha vem de um arquivo que só o root escreve, mas o leitor não confia).
  const r = lerResumo(`RESUMO=ok v1 10 20 2\nM\t100\t80\t1\t2\t3\t4\t0.0\t0.0\t1.0\t2\nU\tbox-a; rm\t${Array(16).fill("1").join("\t")}\n`);
  assert.equal(r.boxes.length, 0); assert.equal(r.maquina.totalMb, 100);
  assert.throws(() => medidorResumoSh(0)); assert.throws(() => medidorResumoSh(31)); assert.throws(() => medidorResumoSh(1.5));
  assert.match(medidorResumoSh(7), /medidor\.py --resumo 7/);
});

test("medidor: entra no Preparar máquina, com estado, passo e instalador", () => {
  assert.ok(PREPARAR_ESTADO_SH.includes(MEDIDOR_ESTADO_SH));
  assert.ok(ORDEM_PREPARAR.includes("medidor")); assert.ok(ORDEM_LISTA.includes("medidor"));
  assert.deepEqual(lerMedidor("MEDIDOR=0 0\n"), { versao: 0, ativo: false, ok: false });
  assert.deepEqual(lerMedidor(`MEDIDOR=${MEDIDOR_VERSAO} 1\n`), { versao: MEDIDOR_VERSAO, ativo: true, ok: true });
  assert.equal(lerMedidor("RECURSOS=ok\n"), null);
  const com = (linha) => lerPreparar(`ROOT\n${linha}\n`);
  const falta = com("MEDIDOR=0 0"), item = falta.itens.find((i) => i.id === "medidor");
  assert.equal(item.estado, "falta"); assert.ok(falta.faltam.includes("medidor"));
  assert.match(com(`MEDIDOR=${MEDIDOR_VERSAO} 0`).itens.find((i) => i.id === "medidor").detalhe, /timer dele está parado/);
  assert.equal(com(`MEDIDOR=${MEDIDOR_VERSAO} 1`).itens.find((i) => i.id === "medidor").estado, "ok");
  // Máquina que não respondeu sobre o medidor (saída antiga): não se aplica, e não entra no "aplicar".
  assert.equal(lerPreparar("ROOT\n").itens.find((i) => i.id === "medidor").estado, "ok");
  const p = passosPreparar(["medidor"], falta);
  assert.deepEqual(p.map((x) => [x.id, x.acao]), [["medidor", "maquina.medidor"]]);
  assert.equal(p[0].ok.test("MEDIDOR=ok v1"), true); assert.equal(p[0].alvo("MEDIDOR=ok v1"), "v1");
  assert.deepEqual(passosPreparar(["medidor"], com(`MEDIDOR=${MEDIDOR_VERSAO} 1`)), []);
  const sh = medidorInstalarSh();
  assert.ok(sh.startsWith('[ "$(id -u)" = 0 ]')); assert.ok(sh.includes(`${MEDIDOR_DIR}/medidor.py`));
  assert.match(sh, new RegExp(`systemctl enable --now ${MEDIDOR_UNIDADE}\\.timer`)); assert.match(sh, /OnUnitActiveSec=1min/);
  // O instalador é um shell válido e o programa vai inteiro dentro dele.
  execFileSync("sh", ["-n"], { input: sh }); assert.ok(sh.includes(MEDIDOR_PY.trim().split("\n").at(-1)));
});

test("medidor: o bloco Gargalo e o histórico de cada usuário na aba Usuários", async () => {
  const { blocoGargalo, historicoDaBox } = await import("../../dist/renderer/lib/admin-view.js");
  // Quem não é o super admin não recebe o histórico: sem bloco.
  assert.equal(blocoGargalo(null), null);
  const semMedidor = blocoGargalo({ resumo: { estado: "sem-medidor", desde: null, ate: null, leituras: 0, maquina: null, boxes: [] }, gargalo: null });
  assert.equal(semMedidor.valor, "—"); assert.match(semMedidor.detalhe[0], /Preparar máquina/);
  assert.match(blocoGargalo({ resumo: { estado: "vazio", desde: null, ate: null, leituras: 0, maquina: null, boxes: [] }, gargalo: null }).detalhe[0], /primeira leitura/);
  const box = { nome: "box-a", leituras: 100, propriaP50Mb: 1500, propriaP95Mb: 3000, propriaMaxMb: 3000, tetoMb: 3334, apertoMb: 3000, esperaMemMax: 30, esperaCpuMax: 9, minutosApertada: 8, estranguladoPct: 1, bateuNoTeto: 3, mortes: 1, conversasMax: 9, mbPorConversa: 300, serie24h: [...Array(21).fill(null), 600, 2700, 3000], serie7d: [] };
  const resumo = { estado: "ok", desde: 0, ate: 72 * 3_600_000, leituras: 4000, maquina: { totalMb: 32768, tetoUsuariosMb: 28000, propriaP50Mb: 4000, propriaP95Mb: 6000, propriaMaxMb: 7000, disponivelMinMb: 20000, esperaMemMax: 0, esperaCpuP95: 0, cargaP95: 2, nucleos: 8 }, boxes: [box] };
  const ok = blocoGargalo({ resumo, gargalo: gargaloDe(resumo) });
  assert.equal(ok.id, "gargalo"); assert.equal(ok.valor, "25%"); assert.equal(ok.resto, "da memória no pior momento"); assert.equal(ok.tom, null); assert.equal(ok.nivel, null);
  assert.equal(ok.detalhe[0], "sem gargalo: o recurso mais usado é a memória");
  assert.ok(ok.detalhe.includes("cabem mais 5 usuários como os de hoje (uso típico: 2,9 GB cada)"), ok.detalhe.join(" | "));
  assert.ok(ok.detalhe.includes("ficaram sem folga no período: box-a")); assert.ok(ok.detalhe.includes("medido em 3 dias, 4000 leituras"));
  const cheio = { ...resumo, maquina: { ...resumo.maquina, propriaMaxMb: 26000 } };
  const ruim = blocoGargalo({ resumo: cheio, gargalo: gargaloDe(cheio) });
  assert.equal(ruim.tom, "erro"); assert.equal(ruim.nivel, "bad"); assert.equal(ruim.detalhe[0], "o gargalo é a memória"); assert.match(ruim.alerta, /no limite/);
  assert.ok(ruim.detalhe.includes("não cabe mais nenhum usuário como os de hoje (uso típico: 2,9 GB cada)"));
  // O histórico do usuário: 24 barras na escala do aperto, as que passam de 85% dele marcadas, e o título com os números.
  const h = historicoDaBox(box);
  assert.equal(h.barras.length, 24); assert.equal(h.linhaPct, 100);
  assert.deepEqual(h.barras.slice(-3).map((b) => [b.pct, b.alto]), [[20, false], [90, true], [100, true]]);
  assert.equal(h.barras[0].pct, null); assert.equal(h.barras[0].titulo, "há 23 h: sem leitura"); assert.equal(h.barras.at(-1).titulo, "na última hora: até 2,9 GB");
  assert.equal(h.texto, "pico 2,9 GB · 8 min sem folga");
  for (const parte of ["a linha é o aperto, 2,9 GB", "95% do tempo até 2,9 GB", "8 min sem folga", "até 9 conversas ao mesmo tempo, cerca de 300 MB por conversa", "1 processo morto por falta de memória"]) assert.ok(h.titulo.includes(parte), `${parte} | ${h.titulo}`);
  // Sem teto, a escala é o próprio pico e não há linha; sem leitura nas 24 h (ou usuário fora do resumo), nada a mostrar.
  const livre = historicoDaBox({ ...box, apertoMb: null, tetoMb: null });
  assert.equal(livre.linhaPct, null); assert.equal(livre.barras.at(-1).pct, 100); assert.equal(livre.barras.at(-1).alto, false);
  assert.equal(historicoDaBox({ ...box, serie24h: Array(24).fill(null) }), null); assert.equal(historicoDaBox(undefined), null);
});

// ---------- Teto elástico (só nas boxes marcadas pelo super admin) ----------

/** Uma máquina com box-a (teto 3072) e box-b (teto 3072, apertada o tempo todo, nunca marcada) e uma função que roda um minuto. */
function elastica() {
  const q = maquina(), t0 = 1_800_000_000;
  let i = 0;
  /** Roda o minuto seguinte: a memória própria de box-a e, se preciso, a máquina (propria e disponivel de todos) e o teto de box-a. */
  const minuto = (propria, o = {}) => {
    q.sistema({ propria: o.maquina ?? 3000, teto: 28000, disponivel: o.disponivel ?? 25000 });
    q.box(1001, { propria, aperto: Math.floor((o.teto ?? q.teto(1001) ?? 3072) * 0.9), teto: o.teto ?? q.teto(1001) ?? 3072, esperaMem: o.esperaMem ?? 0 });
    q.box(1002, { propria: 2700, aperto: 2764, teto: 3072, esperaMem: 40 });
    q.processos({});
    return q.rodar(t0 + 60 * i++);
  };
  q.sistema({ propria: 3000, teto: 28000 }); q.box(1001, { propria: 1000, aperto: 2764, teto: 3072 }); q.box(1002, { propria: 2700, aperto: 2764, teto: 3072 });
  return { q, minuto, agora: () => t0 + 60 * (i - 1) };
}

test("elástica: a marca é gravada só para o root, validada no programa, e o painel lê o estado", () => {
  const { q } = elastica(), t = 1_800_000_000;
  // Sem marca: simulação por padrão, nenhuma box.
  assert.deepEqual(lerElastica(q.rodar(t, "--elastico")), { modo: "simulacao", boxes: [] });
  assert.equal(q.rodar(t, "--marcar", "box-a", "3072", "10240"), "ELASTICO=ok");
  assert.equal(statSync(q.conf).mode & 0o077, 0);
  assert.deepEqual(JSON.parse(readFileSync(q.conf, "utf8")), { boxes: { "box-a": { base: 3072, max: 10240 } }, modo: "simulacao" });
  assert.deepEqual(lerElastica(q.rodar(t, "--elastico")), { modo: "simulacao", boxes: [{ nome: "box-a", baseMb: 3072, maxMb: 10240, simuladoMb: null, negados24h: 0, ultima: null }] });
  // O programa recusa quem não existe, faixa invertida ou pequena demais, modo estranho e argumento que não conhece.
  assert.equal(q.rodar(t, "--marcar", "fulano", "3072", "10240"), "ERRO=não existe o usuário fulano");
  assert.match(q.rodar(t, "--marcar", "box-a", "4096", "3072"), /^ERRO=a faixa vai de 512 a 1048576 MB/);
  assert.match(q.rodar(t, "--marcar", "box-a", "100", "3072"), /^ERRO=a faixa/);
  assert.match(q.rodar(t, "--marcar", "box-a; rm -rf /", "3072", "10240"), /^ERRO=uso/);
  assert.match(q.rodar(t, "--modo", "turbo"), /^ERRO=o modo é/);
  assert.equal(q.rodar(t, "--apagar-tudo"), "ERRO=argumento desconhecido");
  assert.deepEqual(JSON.parse(readFileSync(q.conf, "utf8")).boxes, { "box-a": { base: 3072, max: 10240 } }, "pedido recusado não muda a marca");
  assert.equal(q.rodar(t, "--modo", "ligado"), "ELASTICO=ok"); assert.equal(lerElastica(q.rodar(t, "--elastico")).modo, "ligado");
  assert.equal(q.rodar(t, "--desmarcar", "box-a"), "ELASTICO=ok"); assert.deepEqual(lerElastica(q.rodar(t, "--elastico")), { modo: "ligado", boxes: [] });
  // Arquivo torto (alguém editou à mão): vale como sem marca, em simulação.
  writeFileSync(q.conf, "{ isto não é json"); assert.deepEqual(lerElastica(q.rodar(t, "--elastico")), { modo: "simulacao", boxes: [] });
});

test("elástica em simulação: registra que subiria degrau a degrau e desceria depois, sem tocar no teto de ninguém", () => {
  const { q, minuto, agora } = elastica();
  q.rodar(1_800_000_000, "--marcar", "box-a", "3072", "10240");
  // Folgada (1000 de 3072 MB): nada a registrar; o teto simulado parte do de verdade.
  assert.equal(minuto(1000), "MEDIDOR=ok usuarios=2"); assert.equal(minuto(1000), "MEDIDOR=ok usuarios=2");
  assert.equal(lerElastica(q.rodar(agora(), "--elastico")).boxes[0].simuladoMb, 3072);
  // 2000 MB passa de 70% do aperto (1935 MB): uma leitura só não basta, a segunda seguida sobe um degrau.
  assert.equal(minuto(2000), "MEDIDOR=ok usuarios=2");
  assert.equal(minuto(2000), "MEDIDOR=ok usuarios=2 elastico=1");
  assert.deepEqual(q.registro(), [["box-a", "3072", "4096", "sobe", "simulacao"]]);
  // No teto simulado de 4096 os mesmos 2000 MB já não apertam; com 3000 MB sobe de novo, um degrau por minuto.
  minuto(2000); assert.equal(q.registro().length, 1);
  minuto(3000); minuto(3000);
  assert.deepEqual(q.registro().at(-1), ["box-a", "4096", "5120", "sobe", "simulacao"]);
  // O uso cai para 500 MB: enquanto os 30 min ainda guardam o pico, não desce; depois desce um degrau por minuto até o base.
  for (let k = 0; k < 29; k++) minuto(500);
  assert.equal(q.registro().length, 2, "o pico ainda está na janela de 30 min");
  minuto(500); minuto(500); minuto(500); minuto(500);
  assert.deepEqual(q.registro().slice(2), [["box-a", "5120", "4096", "desce", "simulacao"], ["box-a", "4096", "3072", "desce", "simulacao"]]);
  const e = lerElastica(q.rodar(agora(), "--elastico")).boxes[0];
  assert.equal(e.simuladoMb, 3072); assert.equal(e.ultima.tipo, "desce"); assert.equal(e.ultima.modo, "simulacao"); assert.equal(e.ultima.deMb, 4096); assert.equal(e.ultima.paraMb, 3072);
  assert.match(e.ultima.motivo, /^o uso dos últimos 30 min \(500 MB\) cabe com folga em 3072 MB$/);
  // Nada foi pedido ao systemd: o teto de verdade é o mesmo do começo, e o registro é só do root.
  assert.deepEqual(q.pedidos(), []); assert.equal(q.teto(1001), 3072);
  assert.equal(statSync(join(q.var, "elastico.csv")).mode & 0o077, 0);
});

test("elástica ligada: sobe e desce de verdade, só a box marcada, nunca fora da faixa", () => {
  const { q, minuto } = elastica();
  q.rodar(1_800_000_000, "--marcar", "box-a", "3072", "5120"); q.rodar(1_800_000_000, "--modo", "ligado");
  minuto(2000); minuto(2000);
  // O mesmo comando do painel: aperto a 90% do teto. box-b, apertada desde o começo e sem a marca, não foi tocada.
  assert.deepEqual(q.pedidos(), ["set-property user-1001.slice MemoryHigh=3686M MemoryMax=4096M"]);
  assert.equal(q.teto(1001), 4096); assert.equal(q.teto(1002), 3072);
  // A espera por memória também sobe (mesmo com pouca memória própria), e o máximo da faixa segura.
  minuto(1000, { esperaMem: 25 }); minuto(1000, { esperaMem: 25 });
  assert.equal(q.teto(1001), 5120);
  minuto(4000); minuto(4000); minuto(4000);
  assert.equal(q.teto(1001), 5120, "já está no máximo da faixa"); assert.equal(q.pedidos().length, 2);
  // Mudado à mão para fora da faixa (o campo RAM máx do painel): volta para dentro dela, com o motivo no registro.
  minuto(1000, { teto: 8192 });
  assert.equal(q.teto(1001), 5120); assert.deepEqual(q.registro().at(-1), ["box-a", "8192", "5120", "ajuste", "ligado"]);
  // Depois de 30 min de uso baixo desce até o base, e para nele.
  for (let k = 0; k < 40; k++) minuto(400);
  assert.equal(q.teto(1001), 3072);
  assert.deepEqual(q.registro().slice(-2).map((l) => l.slice(1, 4)), [["5120", "4096", "desce"], ["4096", "3072", "desce"]]);
  assert.equal(q.pedidos().every((p) => p.startsWith("set-property user-1001.slice ")), true, "só a box marcada");
  // Desligado: nem mede para decidir. A box fica com o teto em que está.
  q.rodar(1_800_000_000, "--modo", "desligado");
  const antes = q.pedidos().length; minuto(2900); minuto(2900); minuto(2900);
  assert.equal(q.pedidos().length, antes); assert.equal(q.teto(1001), 3072);
});

test("elástica: sem folga na máquina o pedido é negado; com a máquina apertada, quem está acima do base cede um degrau por minuto", () => {
  const { q, minuto, agora } = elastica();
  q.rodar(1_800_000_000, "--marcar", "box-a", "3072", "10240"); q.rodar(1_800_000_000, "--modo", "ligado");
  // Sobe duas vezes com folga.
  minuto(2000); minuto(2000); minuto(2700); minuto(2700);
  assert.equal(q.teto(1001), 5120);
  // A máquina sem folga para mais um degrau (os usuários já usam 23000 de 28000 MB, e 85% é 23800): negado, uma vez a cada 10 min.
  for (let k = 0; k < 12; k++) minuto(3400, { maquina: 23000 });
  assert.equal(q.teto(1001), 5120);
  assert.deepEqual(q.registro().filter((l) => l[3] === "negado"), [["box-a", "5120", "5120", "negado", "ligado"], ["box-a", "5120", "5120", "negado", "ligado"]]);
  const e = lerElastica(q.rodar(agora(), "--elastico")).boxes[0];
  assert.equal(e.negados24h, 2); assert.equal(e.ultima.tipo, "sobe", "o negado conta, mas a última mudança continua sendo a subida");
  // A máquina inteira aperta (2000 MB disponíveis de 32768, menos de 10%): cede um degrau por minuto, até o base, e não abaixo.
  minuto(3400, { disponivel: 2000 }); assert.equal(q.teto(1001), 4096);
  minuto(3400, { disponivel: 2000 }); assert.equal(q.teto(1001), 3072);
  minuto(3400, { disponivel: 2000 }); assert.equal(q.teto(1001), 3072);
  assert.deepEqual(q.registro().slice(-2).map((l) => l.slice(1, 4)), [["5120", "4096", "cede"], ["4096", "3072", "cede"]]);
  assert.equal(q.teto(1002), 3072, "a box de teto fixo não cede nem sobe");
  // O systemd recusa: fica registrado como erro (uma vez a cada 10 min), o teto não muda e a medida segue saindo.
  q.falharSystemd(true);
  assert.equal(minuto(2500), "MEDIDOR=ok usuarios=2 elastico=1"); assert.equal(minuto(2500), "MEDIDOR=ok usuarios=2"); minuto(2500);
  assert.equal(q.teto(1001), 3072); assert.equal(q.registro().filter((l) => l[3] === "erro").length, 1);
});

test("elástica: os comandos do painel são shell válido, validam a faixa e só existem no medidor novo", () => {
  assert.deepEqual(ELASTICA_PADRAO, { baseMb: 3072, maxMb: 10240 }); assert.equal(ELASTICA_CONF, "/etc/meu-bot/memoria-elastica.json");
  assert.match(MEDIDOR_PY, /^CONF = os\.environ\.get\("MEUBOT_MEDIDOR_CONF", "\/etc\/meu-bot\/memoria-elastica\.json"\)$/m);
  for (const sh of [elasticaMarcarSh("box-a", 3072, 10240), elasticaDesmarcarSh("box-a"), elasticaModoSh("ligado"), medidorResumoSh(7)]) execFileSync("sh", ["-n"], { input: sh });
  const sh = elasticaMarcarSh("box-a", 3072, 10240);
  assert.ok(sh.startsWith('[ "$(id -u)" = 0 ]')); assert.match(sh, /medidor\.py --marcar 'box-a' 3072 10240/);
  assert.match(sh, /-ge 2 \] \|\| \{ echo "ERRO=o medidor desta máquina ainda não tem a memória elástica/);
  assert.match(medidorResumoSh(7), /-ge 2 \] && python3 \S+medidor\.py --elastico/);
  for (const ruim of [() => elasticaMarcarSh("box-a; reboot", 3072, 10240), () => elasticaMarcarSh("box-a", 100, 10240), () => elasticaMarcarSh("box-a", 4096, 3072), () => elasticaMarcarSh("box-a", 3072.5, 10240), () => elasticaMarcarSh("box-a", Number.NaN, 10240), () => elasticaDesmarcarSh("$(id)"), () => elasticaModoSh("turbo")]) assert.throws(ruim);
  // O leitor: medidor antigo (sem a linha) = null; nome estranho não entra; última mudança com motivo que tem tab.
  assert.equal(lerElastica("RESUMO=ok v1 1 2 3\n"), null); assert.equal(lerElastica("ELASTICO=ok v2 turbo\n"), null);
  const v = lerElastica("RESUMO=ok v2 1 2 3\nELASTICO=ok v2 ligado\nB\tbox-a\t3072\t10240\t\t4\t1800000000\t3072\t4096\tsobe\tligado\tmemória própria em 2000 MB\nB\tbox; rm\t1\t2\t\t0\t\t\t\t\t\t\n");
  assert.deepEqual(v, { modo: "ligado", boxes: [{ nome: "box-a", baseMb: 3072, maxMb: 10240, simuladoMb: null, negados24h: 4, ultima: { quando: 1_800_000_000_000, deMb: 3072, paraMb: 4096, tipo: "sobe", modo: "ligado", motivo: "memória própria em 2000 MB" } }] });
  assert.ok(isAcao("usuarios.elastica")); assert.ok(isAcao("maquina.elastica-modo"));
  assert.equal(textoDaLinha({ acao: "usuarios.elastica", alvo: "box-a", detalhe: "" }), "mudou a memória elástica do usuário box-a");
  assert.equal(textoDaLinha({ acao: "maquina.elastica-modo", alvo: "simulacao", detalhe: "" }), "pôs a memória elástica desta máquina em modo de simulação");
});

test("elástica na aba Usuários: só quem recebe a visão vê; a linha diz o que o teto fez e o modo oferece a troca", async () => {
  const { elasticaDaLinha, elasticaDoModo, ELASTICA_FAIXA_PADRAO } = await import("../../dist/renderer/lib/admin-view.js");
  assert.deepEqual({ ...ELASTICA_FAIXA_PADRAO }, { ...ELASTICA_PADRAO }, "a faixa proposta na tela é a do processo principal");
  const agora = new Date(2026, 11, 21, 15, 0).getTime(), h1402 = new Date(2026, 11, 21, 14, 2).getTime();
  // Quem não é o super admin (ou máquina com o medidor antigo) não recebe a visão: nada na linha, nada do modo.
  assert.equal(elasticaDaLinha(null, "box-a", 3072, agora), null); assert.equal(elasticaDoModo(null), null);
  const box = (o = {}) => ({ nome: "box-a", baseMb: 3072, maxMb: 10240, simuladoMb: null, negados24h: 0, ultima: null, ...o });
  // Box sem a marca: desmarcada, com a faixa padrão para propor.
  const fixa = elasticaDaLinha({ modo: "simulacao", boxes: [box()] }, "box-b", 3072, agora);
  assert.equal(fixa.marcada, false); assert.equal(fixa.texto, null); assert.equal(fixa.baseMb, 3072); assert.equal(fixa.maxMb, 10240);
  assert.equal(elasticaDoModo({ modo: "simulacao", boxes: [] }), null, "sem box marcada, o modo não aparece");
  const sim = elasticaDaLinha({ modo: "simulacao", boxes: [box({ simuladoMb: 5120, ultima: { quando: h1402, deMb: 4096, paraMb: 5120, tipo: "sobe", modo: "simulacao", motivo: "memória própria em 3000 MB" } })] }, "box-a", 10240, agora);
  assert.equal(sim.marcada, true); assert.equal(sim.texto, "simulação: o teto seria 5120 MB · subiria para 5120 MB às 14:02 (memória própria em 3000 MB)"); assert.equal(sim.tom, null);
  assert.equal(elasticaDaLinha({ modo: "simulacao", boxes: [box()] }, "box-a", 3072, agora).texto, "simulação: esperando a primeira leitura");
  const lig = elasticaDaLinha({ modo: "ligado", boxes: [box({ ultima: { quando: h1402, deMb: 5120, paraMb: 4096, tipo: "cede", modo: "ligado", motivo: "a máquina está apertada: 2000 MB disponíveis de 32768" } })] }, "box-a", 4096, agora);
  assert.equal(lig.texto, "teto em 4096 MB · cedeu para 4096 MB às 14:02 (a máquina está apertada: 2000 MB disponíveis de 32768)");
  // Mudança de outro dia mostra a data; mais de 3 negados em 24 h vira aviso de máquina pequena; erro do systemd fica em vermelho.
  assert.match(elasticaDaLinha({ modo: "ligado", boxes: [box({ ultima: { quando: new Date(2026, 11, 19, 9, 0).getTime(), deMb: 3072, paraMb: 4096, tipo: "sobe", modo: "ligado", motivo: "" } })] }, "box-a", 4096, agora).texto, /subiu para 4096 MB em 19\/12$/);
  const neg = elasticaDaLinha({ modo: "ligado", boxes: [box({ negados24h: 5 })] }, "box-a", 5120, agora);
  assert.equal(neg.tom, "aviso"); assert.match(neg.texto, /5 pedidos de subida negados em 24 h por falta de folga na máquina: ela ficou pequena/);
  assert.equal(elasticaDaLinha({ modo: "ligado", boxes: [box({ negados24h: 1 })] }, "box-a", 5120, agora).tom, null);
  const err = elasticaDaLinha({ modo: "ligado", boxes: [box({ ultima: { quando: h1402, deMb: 3072, paraMb: 4096, tipo: "erro", modo: "ligado", motivo: "o systemd recusou o teto de 4096 MB (sobe)" } })] }, "box-a", 3072, agora);
  assert.equal(err.tom, "erro"); assert.equal(err.texto, "teto em 3072 MB · às 14:02: o systemd recusou o teto de 4096 MB (sobe)");
  assert.equal(elasticaDaLinha({ modo: "desligado", boxes: [box()] }, "box-a", 3072, agora).texto, "desligada na máquina");
  // O modo: em simulação oferece ligar de verdade e desligar; ligado, voltar à simulação e desligar; desligado, simular.
  const m = (modo, n = 1) => elasticaDoModo({ modo, boxes: Array.from({ length: n }, (_, k) => box({ nome: `box-${k}` })) });
  assert.deepEqual(m("simulacao").botoes.map((b) => [b.modo, b.rotulo]), [["ligado", "Ligar de verdade"], ["desligado", "Desligar"]]);
  assert.match(m("simulacao").texto, /^Memória elástica em simulação \(a box box-0\): registra o que faria/);
  assert.deepEqual(m("ligado", 2).botoes.map((b) => [b.modo, b.rotulo]), [["simulacao", "Voltar à simulação"], ["desligado", "Desligar"]]);
  assert.match(m("ligado", 2).texto, /^Memória elástica ligada \(2 boxes\)/);
  assert.deepEqual(m("desligado").botoes.map((b) => b.rotulo), ["Simular"]);
});

