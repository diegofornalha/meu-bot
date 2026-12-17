// Túnel de volta (ssh -R): o destino (socket Unix ou porta TCP local) e a sonda que prova o caminho inteiro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { pedidoReverso, especReversa, sondaReversa, portaReservaReversa, reversoPossivel, vagasDeReverso } = createRequire(import.meta.url)("../../dist/main/maquina/tunel-reverso-core.js");

test("socket Unix: o pedido de sempre (Navegador e Gmail) não muda", () => {
  assert.deepEqual(pedidoReverso("/tmp/meu-bot-503/nav-host.sock"), { destino: "/tmp/meu-bot-503/nav-host.sock", sonda: { tipo: "http", rota: "/abas" } });
  assert.deepEqual(pedidoReverso("/tmp/meu-bot-503/gmail-host.sock", "/status"), { destino: "/tmp/meu-bot-503/gmail-host.sock", sonda: { tipo: "http", rota: "/status" } });
  assert.equal(especReversa(19123, "/tmp/meu-bot-503/nav-host.sock"), "127.0.0.1:19123:/tmp/meu-bot-503/nav-host.sock");
  const s = sondaReversa(19123, { tipo: "http", rota: "/abas" });
  // O comando é, letra por letra, o que o tunnel.ts montava antes de existir o destino TCP.
  assert.equal(s.comando, `curl -s -m 2 -o /dev/null -w '%{http_code}' http://127.0.0.1:19123/abas 2>/dev/null || python3 -c 'import urllib.request;print(urllib.request.urlopen("http://127.0.0.1:19123/abas",timeout=2).status)' 2>/dev/null`);
  for (const ok of ["200", "404\n", " 400 "]) assert.equal(s.pronto(ok), true, ok);
  for (const ruim of ["", "000", "502", "200 ok", "SSH-2.0"]) assert.equal(s.pronto(ruim), false, ruim);
});

test("porta TCP local: o -R aponta para 127.0.0.1 e a sonda lê a saudação do serviço", () => {
  const p = pedidoReverso({ porta: 42622 });
  assert.deepEqual(p, { destino: "127.0.0.1:42622", sonda: { tipo: "tcp", saudacao: "SSH-" } });
  assert.equal(especReversa(42722, p.destino), "127.0.0.1:42722:127.0.0.1:42622");
  const s = sondaReversa(42722, p.sonda);
  assert.equal(s.comando, "timeout 4 bash -c 'exec 3<>/dev/tcp/127.0.0.1/42722 && head -c 4 <&3' 2>/dev/null");
  assert.equal(s.pronto("SSH-"), true);
  assert.equal(s.pronto("SSH-2.0-OpenSSH_10.5"), true);
  // Porta que aceita e fecha (o destino local está fora) não responde nada: não é "pronto".
  for (const ruim of ["", "HTTP", "200", " SSH-"]) assert.equal(s.pronto(ruim), false, JSON.stringify(ruim));
  assert.deepEqual(pedidoReverso({ porta: 5000 }, "OLA").sonda, { tipo: "tcp", saudacao: "OLA" });
});

test("recusa o que viraria argumento torto: porta fora da faixa, saudação com aspas, sonda do tipo errado", () => {
  for (const porta of [0, 22, 1023, 65536, 1.5, NaN, "42622", null]) assert.throws(() => pedidoReverso({ porta }), /porta local inválida/, String(porta));
  for (const saud of ["", "a'b", "a b", "$(x)", "x".repeat(17)]) assert.throws(() => pedidoReverso({ porta: 42622 }, saud), /saudação de sonda inválida/, saud);
  // Porta com HTTP atrás (o controle do app no "Permitir suporte"): sonda por rota, conferida porque entra no comando.
  assert.deepEqual(pedidoReverso({ porta: 42622 }, { tipo: "http", rota: "/" }), { destino: "127.0.0.1:42622", sonda: { tipo: "http", rota: "/" } });
  for (const rota of ["", "abas", "/a b", "/$(x)", "/a'b", "/?x=1", "/" + "a".repeat(61)]) assert.throws(() => pedidoReverso({ porta: 42622 }, { tipo: "http", rota }), /rota de sonda inválida/, rota);
  assert.throws(() => pedidoReverso("/tmp/x.sock", { tipo: "tcp", saudacao: "SSH-" }), /pede sonda por rota HTTP/);
  assert.throws(() => sondaReversa(80, { tipo: "tcp", saudacao: "SSH-" }), /porta remota inválida/);
});

test("porta de reserva: sai da máquina, da chave E deste computador; dois clientes da mesma máquina fixa não coincidem", () => {
  const a = "0b8f6f0e-5a55-4a51-9d0c-1f3f6a3c9a01/meu-bot"; const b = "7c1d2e3f-aaaa-4bbb-8ccc-123456789abc/meu-bot";
  const pa = portaReservaReversa("maquina-fixa", "nav", a);
  assert.equal(portaReservaReversa("maquina-fixa", "nav", a), pa, "a mesma a cada reconexão");
  assert.notEqual(portaReservaReversa("maquina-fixa", "nav", b), pa, "outro computador, outra porta");
  assert.notEqual(portaReservaReversa("maquina-fixa", "nav", a.replace("/meu-bot", "/meu-bot-staging")), pa, "outro app no mesmo computador, outra porta");
  assert.notEqual(portaReservaReversa("maquina-fixa", "gmail", a), pa); assert.notEqual(portaReservaReversa("outra", "nav", a), pa);
  // Sempre na faixa, e bem espalhada: 200 clientes da mesma máquina ocupam muitas portas, não uma só (antes: 1).
  const portas = new Set();
  for (let i = 0; i < 200; i++) { const p = portaReservaReversa("maquina-fixa", "nav", `cliente-${i}-${(i * 2654435761) >>> 0}/meu-bot`); assert.ok(Number.isInteger(p) && p >= 19000 && p <= 19999, String(p)); portas.add(p); }
  assert.ok(portas.size > 150, `só ${portas.size} portas diferentes em 200 clientes`);
  assert.ok(Number.isInteger(portaReservaReversa("m", "nav", "")) , "sem identidade ainda dá uma porta válida");
});

test("reversoPossivel: socket Unix só com conexão compartilhada; porta TCP (a ponte local) também no Windows", () => {
  assert.equal(reversoPossivel(true, "/tmp/x.sock"), true);
  assert.equal(reversoPossivel(false, "/tmp/x.sock"), false, "Windows: sem master não há socket Unix");
  assert.equal(reversoPossivel(false, { porta: 22990 }), true, "Windows: a ponte aponta para uma porta de 127.0.0.1");
  assert.equal(reversoPossivel(true, { porta: 22990 }), true);
});

test("vagasDeReverso: uma abertura por vez para cada máquina e chave; chaves e máquinas diferentes não se esperam", () => {
  const v = vagasDeReverso();
  assert.equal(v.pegar("box", "ponte"), true);
  assert.equal(v.pegar("box", "ponte"), false, "o segundo caminho desiste: já há um abrindo");
  assert.equal(v.pegar("box", "nav"), true);
  assert.equal(v.pegar("outra", "ponte"), true);
  v.soltar("box", "ponte");
  assert.equal(v.pegar("box", "ponte"), true, "solta, a próxima abertura entra");
  v.soltar("box", "ponte"); v.soltar("box", "ponte");
  assert.equal(v.pegar("box", "ponte"), true, "soltar duas vezes não quebra");
  // Cada túnel do app tem o seu conjunto: o de um não prende o do outro.
  assert.equal(vagasDeReverso().pegar("box", "ponte"), true);
});
