// Vagas de conexão SSH nova por endereço: o app não abre mais conexões juntas do que o sshd aceita autenticando.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { criarVagas, chaveDoEndereco, hostDoComando } = createRequire(import.meta.url)("../../dist/main/maquina/ssh-vagas-core.js");

/** Relógio de mentira: `passar(ms)` dispara o que venceu. */
function relogio() {
  let agora = 0; const marcados = [];
  return {
    agendar: (fn, ms) => { const m = { fn, em: agora + ms, vivo: true }; marcados.push(m); return () => { m.vivo = false; }; },
    passar: (ms) => { agora += ms; for (const m of marcados) if (m.vivo && m.em <= agora) { m.vivo = false; m.fn(); } },
  };
}
const tick = () => new Promise((r) => setImmediate(r));

test("28 pedidos no mesmo endereço (o túnel e a sondagem de 14 boxes): nunca mais de 4 juntos, na ordem de chegada", async () => {
  const r = relogio();
  const v = criarVagas({ max: 4, soltaEmMs: 10_000, agendar: r.agendar });
  let juntos = 0; let pico = 0; const ordem = []; const soltar = [];
  for (let i = 0; i < 28; i++) void v.entrar("maquina").then((s) => { juntos++; pico = Math.max(pico, juntos); ordem.push(i); soltar.push(() => { juntos--; s(); }); });
  await tick();
  assert.deepEqual(v.estado("maquina"), { emCurso: 4, naFila: 24 });
  while (soltar.length > 0) { soltar.shift()(); await tick(); }
  assert.equal(pico, 4);
  assert.deepEqual(ordem, Array.from({ length: 28 }, (_, i) => i));
  assert.deepEqual(v.estado("maquina"), { emCurso: 0, naFila: 0 });
});

test("endereços diferentes não esperam um pelo outro", async () => {
  const v = criarVagas({ max: 1, soltaEmMs: 10_000, agendar: relogio().agendar });
  await v.entrar("a");
  let entrou = false;
  void v.entrar("b").then(() => { entrou = true; });
  await tick();
  assert.equal(entrou, true);
});

test("soltar duas vezes (a primeira saída e depois o fim do comando) devolve uma vaga só", async () => {
  const v = criarVagas({ max: 2, soltaEmMs: 10_000, agendar: relogio().agendar });
  const s1 = await v.entrar("m"); await v.entrar("m");
  let entraram = 0;
  void v.entrar("m").then(() => { entraram++; });
  void v.entrar("m").then(() => { entraram++; });
  s1(); s1(); s1();
  await tick();
  assert.equal(entraram, 1);
  assert.deepEqual(v.estado("m"), { emCurso: 2, naFila: 1 });
});

test("comando calado não segura a fila: a vaga volta sozinha no prazo, e soltar depois disso não devolve outra", async () => {
  const r = relogio();
  const v = criarVagas({ max: 1, soltaEmMs: 10_000, agendar: r.agendar });
  const s1 = await v.entrar("m");
  let entraram = 0;
  void v.entrar("m").then(() => { entraram++; });
  void v.entrar("m").then(() => { entraram++; });
  r.passar(9_999); await tick();
  assert.equal(entraram, 0);
  r.passar(1); await tick();
  assert.equal(entraram, 1);
  s1(); await tick(); // o comando longo terminou: a vaga dele já tinha voltado
  assert.equal(entraram, 1);
  assert.deepEqual(v.estado("m"), { emCurso: 1, naFila: 1 });
});

test("vaga solta antes do prazo cancela o relógio dela: não derruba a vaga de quem entrou depois", async () => {
  const r = relogio();
  const v = criarVagas({ max: 1, soltaEmMs: 10_000, agendar: r.agendar });
  (await v.entrar("m"))();
  r.passar(6_000);
  await v.entrar("m"); // prazo dela vence aos 16 s
  let entrou = false;
  void v.entrar("m").then(() => { entrou = true; });
  r.passar(5_000); await tick(); // aos 11 s: o relógio da primeira (10 s) não pode soltar a segunda
  assert.equal(entrou, false);
  r.passar(5_000); await tick();
  assert.equal(entrou, true);
});

test("a chave é o endereço para onde o alias liga, não o alias: as boxes de uma máquina dividem a mesma fila", () => {
  assert.equal(chaveDoEndereco("maq-box-1", "203.0.113.7"), "203.0.113.7");
  assert.equal(chaveDoEndereco("maq-box-2", "203.0.113.7"), chaveDoEndereco("maq-box-1", "203.0.113.7"));
  assert.equal(chaveDoEndereco("outra", "Maquina.Exemplo.COM"), "maquina.exemplo.com");
  // sem bloco no ~/.ssh/config, o alias vale por si; `user@host` cru conta pelo host
  assert.equal(chaveDoEndereco("solto", null), "solto");
  assert.equal(chaveDoEndereco("box-1@203.0.113.7", null), "203.0.113.7");
});

test("hostDoComando: o alias de um ssh ou scp montado pelo app; comando local fica sem vaga", () => {
  assert.equal(hostDoComando("ssh", ["-o", "BatchMode=yes", "--", "maq-box-1", "echo oi"]), "maq-box-1");
  assert.equal(hostDoComando("scp", ["-q", "-o", "BatchMode=yes", "--", "/tmp/a.sh", "/tmp/b.sh", "maq-box-1:~/.meu-bot-install/backend/"]), "maq-box-1");
  assert.equal(hostDoComando("scp", ["-q", "--", "C:\\Users\\ana\\a.sh", "maq-box-1:pasta/"]), "maq-box-1");
  assert.equal(hostDoComando("scp", ["-q", "--", "C:\\Users\\ana\\a.sh", "D:\\b.sh"]), null);
  assert.equal(hostDoComando("/bin/bash", ["-c", "echo oi -- x"]), null);
  assert.equal(hostDoComando("ssh", ["-O", "check", "maq"]), null);
});

test("os três caminhos que abrem conexão nova passam pela vaga (fonte: os módulos importam o Electron)", () => {
  const ler = (p) => readFileSync(new URL(`../../src/main/${p}`, import.meta.url), "utf8");
  const ssh = ler("whatsapp/whatsapp-ssh.ts");
  assert.match(ssh, /host === LOCAL_WA_HOST \? rodar\(.*\) : comVagaSsh\(host, rodar\)/);
  assert.match(ssh, /return comVagaSsh\(host, \(\) => new Promise\(\(resolve\) => \{\n\s+const child = spawn\("scp"/);
  assert.match(ler("maquina/hostProbe.ts"), /const host = hostDoComando\(cmd, args\);\n\s+return host === null \? rodar\(.*\) : comVagaSsh\(host, rodar\)/);
  assert.match(ler("maquina/tunnel.ts"), /await comVagaSsh\(host, \(\) => runSsh\(\["-M", "-N", "-f"/);
});
