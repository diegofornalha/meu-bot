// "Acesso pela web": a criptografia entre o navegador e o app, a lista fechada de pedidos e a ponta do computador
// (aprovação, remoção, resposta ao vivo e religação), com uma sala de mentira no meio.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const c = require("../../dist/shared/acesso-web-cripto.js");
const core = require("../../dist/main/acesso-web/acesso-web-core.js");
const { PontaDoComputador } = require("../../dist/main/acesso-web/ponta.js");
const LUGAR = "a1b2c3d4e5f6:meu-bot-staging";
const fonte = (f) => fs.readFileSync(new URL(`../../src/${f}`, import.meta.url), "utf8");

async function apertar({ pc, nav, fixada = null, lugarNav = LUGAR, mexer = (x) => x }) {
  const n = await c.apertoDoNavegador(nav, lugarNav, fixada), p = await c.apertoDoComputador(pc, LUGAR, n.h1);
  const doNav = await n.receber(mexer(p.h2)); return { doNav, doPc: await p.receber(doNav.h3) };
}
test("aperto de mão: os dois lados chegam ao mesmo código e às mesmas chaves, e a conversa vai e volta", async () => {
  const pc = await c.novaIdentidade(true), nav = await c.novaIdentidade();
  const { doNav, doPc } = await apertar({ pc, nav });
  assert.match(doNav.codigo, /^\d{6}$/); assert.equal(doNav.codigo, doPc.codigo);
  assert.equal(doNav.outro, pc.publica); assert.equal(doPc.outro, nav.publica);
  const [um] = await doNav.sessao.cifrar("olá, ação 🙂"); assert.ok(!um.includes("ol"), "sai cifrado");
  assert.equal(await doPc.sessao.decifrar(um), "olá, ação 🙂");
  const grande = "é".repeat(90_000), partes = await doPc.sessao.cifrar(grande);
  assert.ok(partes.length > 1 && partes.every((p) => p.length < 60_000), "a mensagem grande vai em pedaços que cabem na sala");
  let volta = null; for (const p of partes) volta = await doNav.sessao.decifrar(p); assert.equal(volta, grande);
  // A chave guardada pelo app volta igual; a do navegador não sai dele.
  assert.equal((await c.importarIdentidade(await c.exportarIdentidade(pc))).publica, pc.publica);
  await assert.rejects(c.exportarIdentidade(nav));
});
test("pacote repetido, mexido, fora de ordem ou da outra direção não abre, e a sessão acaba", async () => {
  const pc = await c.novaIdentidade(true), nav = await c.novaIdentidade();
  const casos = {
    repetido: async ({ doNav, doPc }) => { const [a] = await doNav.sessao.cifrar("a"); await doPc.sessao.decifrar(a); return a; },
    mexido: async ({ doNav }) => { const [a] = await doNav.sessao.cifrar("a"); return a.slice(0, -2) + (a.at(-2) === "A" ? "B" : "A") + a.at(-1); },
    "fora de ordem": async ({ doNav }) => { await doNav.sessao.cifrar("a"); return (await doNav.sessao.cifrar("b"))[0]; },
    "da outra direção": async ({ doPc }) => (await doPc.sessao.cifrar("a"))[0],
  };
  for (const [nome, fazer] of Object.entries(casos)) {
    const s = await apertar({ pc, nav }), ruim = await fazer(s);
    await assert.rejects(s.doPc.sessao.decifrar(ruim), undefined, nome);
    await assert.rejects(s.doPc.sessao.decifrar((await s.doNav.sessao.cifrar("depois"))[0]), /encerrada/, `${nome}: não continua`);
  }
});
test("alguém no meio: os códigos não batem, a chave guardada denuncia e o navegador não troca de chave no fim", async () => {
  const pc = await c.novaIdentidade(true), nav = await c.novaIdentidade(), mau = await c.novaIdentidade();
  // O do meio faz dois apertos: um com o navegador, fingindo ser o computador, e outro com o computador.
  const n = await c.apertoDoNavegador(nav, LUGAR, null), fingePc = await c.apertoDoComputador(mau, LUGAR, n.h1), rn = await n.receber(fingePc.h2);
  const fingeNav = await c.apertoDoNavegador(mau, LUGAR, null), p = await c.apertoDoComputador(pc, LUGAR, fingeNav.h1), rm = await fingeNav.receber(p.h2), rp = await p.receber(rm.h3);
  assert.notEqual(rn.codigo, rp.codigo, "as duas telas mostram códigos diferentes"); assert.equal(rp.outro, mau.publica);
  const n2 = await c.apertoDoNavegador(nav, LUGAR, pc.publica), f2 = await c.apertoDoComputador(mau, LUGAR, n2.h1);
  await assert.rejects(n2.receber(f2.h2), /chave deste computador mudou/);
  // Prometeu uma chave no primeiro pacote e mostrou outra no terceiro.
  const a = await c.apertoDoNavegador(mau, LUGAR, null), p3 = await c.apertoDoComputador(pc, LUGAR, a.h1), b = await c.apertoDoNavegador(nav, LUGAR, null);
  await assert.rejects(p3.receber((await b.receber(p3.h2)).h3), /mostrou outra chave/);
  // Usar a chave pública de um navegador aprovado, sem a privada, não dá uma conversa que abra.
  const roubo = await c.apertoDoNavegador({ par: mau.par, publica: nav.publica }, LUGAR, null), p4 = await c.apertoDoComputador(pc, LUGAR, roubo.h1), r4 = await roubo.receber(p4.h2), q4 = await p4.receber(r4.h3);
  await assert.rejects(q4.sessao.decifrar((await r4.sessao.cifrar("oi"))[0]));
  const outro = await apertar({ pc, nav, lugarNav: "outro:app" }); assert.notEqual(outro.doNav.codigo, outro.doPc.codigo, "o aperto não serve em outra sala");
});

test("a lista de pedidos é fechada: terminal, tela, arquivos e o resto não existem", () => {
  const ler = (o) => core.lerPedido(JSON.stringify(o));
  assert.deepEqual(ler({ id: 1, c: "listar" }), { id: 1, c: "listar" });
  assert.deepEqual(ler({ id: 1, c: "ler", conversa: "x", ultimas: 900 }), { id: 1, c: "ler", conversa: "x", ultimas: 100 });
  assert.deepEqual(ler({ id: 1, c: "enviar", conversa: "x", texto: " oi ", anexos: ["/etc/passwd"] }), { id: 1, c: "enviar", conversa: "x", texto: "oi" }, "caminho de arquivo não passa");
  for (const x of ["terminal_digitar", "ui_clicar", "nav_js", "print_janela", "constructor", "apagar_tudo", ""]) assert.equal(ler({ id: 1, c: x, conversa: "x", texto: "y" }), null, x);
  for (const x of [{ c: "listar" }, { id: -1, c: "listar" }, { id: 1, c: "enviar", conversa: "x", texto: "  " }, { id: 1, c: "ler" }, { id: 1, c: "enviar", conversa: "x", texto: "a".repeat(100_001) }]) assert.equal(ler(x), null);
  assert.deepEqual(ler({ id: 1, c: "apagar", conversa: "x", todas: true }), { id: 1, c: "apagar", conversa: "x" }, "uma por vez"); assert.equal(ler({ id: 1, c: "apagar" }), null);
  assert.equal(core.lerPedido("[]"), null); assert.equal(core.lerPedido("x"), null);
  const ola = (nome, x = {}) => core.lerOla(JSON.stringify({ c: "ola", nome, ...x })); assert.deepEqual(ola("Safari no iPhone", { novo: true, pediu: true }), { nome: "Safari no iPhone", novo: true, pediu: true }); assert.equal(core.lerOla('{"c":"listar"}'), null);
  for (const x of ["Safari no iPhone Código 482 913", "482 913", "Safari no iPhone\nCódigo: 482 913", "<b>Safari</b>", ""]) assert.equal(ola(x).nome, "Navegador", "o nome não leva texto de fora para a pergunta");
  const atender = fonte("main/acesso-web/atender.ts");
  assert.doesNotMatch(atender, /term-api|navegador\/|executeJavaScript|child_process|controle-remoto-core/, "não encosta no que mexe na tela, no terminal ou nos arquivos");
});
test("dos sinais das janelas só saem os da resposta; a lista guardada descarta o que está torto", () => {
  assert.deepEqual(core.sinalAoVivo("chat:delta", { conversationId: "x", text: "oi" }), { conversa: "x", s: "texto", texto: "oi" });
  assert.deepEqual(core.sinalAoVivo("chat:done", { conversationId: "x", stopReason: "stop", usage: { a: 1 } }), { conversa: "x", s: "fim", motivo: "stop" });
  for (const k of ["chat:account", "backend:status", "chat:arquivos", "conta:changed"]) assert.equal(core.sinalAoVivo(k, { conversationId: "x", host: "h" }), null, k);
  const bom = { chave: "B" + "a".repeat(86), nome: "iPhone", aprovadoEm: "2026-12-29T00:00:00Z", vistoEm: "2026-12-29T00:00:00Z" };
  assert.deepEqual(core.lerNavegadores([bom, { ...bom, chave: "x" }, null, "a", { ...bom, vistoEm: "ontem" }]), [bom]); assert.deepEqual(core.lerNavegadores({}), []);
  const muitos = Array.from({ length: 25 }, (_, i) => ({ ...bom, chave: "B" + String(i).padStart(86, "0"), vistoEm: new Date(i * 1000).toISOString() })).reduce((l, n) => core.comNavegador(l, n), []);
  assert.equal(muitos.length, 20); assert.ok(muitos.every((n) => Date.parse(n.vistoEm) >= 5000), "sai quem não aparece há mais tempo");
  assert.ok(core.esperaMs(0, 0) >= 1500 && core.esperaMs(99, 1) <= 75_000);
});

/** Uma sala de mentira: um computador e quantos navegadores vierem. */
async function montar({ perguntar = async () => true, passes = ["p"], atender = (p) => ({ fiz: p.c }) } = {}) {
  const estado = { lista: [], logs: [], abertos: [], perguntas: [], pedidos: [] };
  const navs = new Map(); let ws, n = 0;
  const identidade = await c.novaIdentidade(true);
  const ponta = new PontaDoComputador({
    lugar: LUGAR, identidade, pedirPasse: async () => passes[Math.min(estado.abertos.length, passes.length - 1)],
    abrir: (passe) => {
      estado.abertos.push(passe);
      ws = { onopen: null, onmessage: null, onclose: null, close() {}, send: (t) => { if (t === "ping") return; const m = JSON.parse(t); if (m.fechar) { navs.get(m.fechar)?.fim(); navs.delete(m.fechar); } else navs.get(m.para)?.chegou(m.d); } };
      setImmediate(() => ws.onopen?.()); return ws;
    },
    aprovados: { ler: () => estado.lista, gravar: (l) => { estado.lista = l; } },
    perguntar: (p) => { estado.perguntas.push(p); return perguntar(p); },
    atender: (p) => { estado.pedidos.push(p); return atender(p); }, mudou() {}, log: (t) => estado.logs.push(t),
  });
  const entrar = async (nav, { nome = "Safari no iPhone", fixada = null, pediu = true, novo = false, antesDoNome = () => {} } = {}) => {
    const de = `nav-${++n}`, lidas = [], olhos = new Set(); let caiu = false, cru = null, sessao = null;
    const acorda = () => { for (const o of [...olhos]) o(); };
    const ate = (f) => new Promise((ok, nao) => { const t = setTimeout(() => nao(new Error("não chegou: " + JSON.stringify({ lidas, caiu, logs: estado.logs }))), 3000); const ver = () => { const v = f(); if (v) { clearTimeout(t); olhos.delete(ver); ok(v); } }; olhos.add(ver); ver(); });
    navs.set(de, { chegou: (d) => { if (sessao === null) { cru = d; acorda(); } else void sessao.decifrar(d).then((t) => { if (t !== null) lidas.push(JSON.parse(t)); acorda(); }); }, fim: () => { caiu = true; acorda(); } });
    const manda = (d) => ws.onmessage({ data: JSON.stringify({ t: "m", de, d }) });
    const a = await c.apertoDoNavegador(nav, LUGAR, fixada); manda(a.h1); await ate(() => cru);
    const r = await a.receber(cru); sessao = r.sessao; manda(r.h3);
    const dizer = async (o) => { for (const d of await sessao.cifrar(JSON.stringify(o))) manda(d); };
    await new Promise((r) => setTimeout(r, 5)); antesDoNome(); await dizer({ c: "ola", nome, novo, pediu });
    return { de, codigo: r.codigo, computador: r.outro, lidas, dizer, manda, quando: (f) => ate(() => lidas.find(f)), fechou: () => ate(() => caiu), sair: () => ws.onmessage({ data: JSON.stringify({ t: "saiu", de }) }) };
  };
  ponta.ligar(); await new Promise((r) => setTimeout(r, 10));
  return { ponta, estado, entrar, ws: () => ws };
}
test("navegador novo só entra depois do sim no computador, com o mesmo código; depois entra direto; remover derruba", async () => {
  let responder; const m = await montar({ perguntar: () => new Promise((r) => { responder = r; }) }), nav = await c.novaIdentidade();
  const a = await m.entrar(nav); await a.quando((x) => x.t === "espera");
  assert.equal(m.estado.perguntas[0].codigo, a.codigo); assert.equal(m.estado.perguntas[0].nome, "Safari no iPhone"); assert.deepEqual(m.ponta.dentro, []);
  responder(true); await a.quando((x) => x.t === "pronto"); assert.equal(m.estado.lista[0].chave, nav.publica);
  await a.dizer({ id: 7, c: "listar" }); assert.deepEqual(await a.quando((x) => x.id === 7), { t: "r", id: 7, ok: true, dados: { fiz: "listar" } });
  a.sair(); const b = await m.entrar(nav, { fixada: a.computador }); await b.quando((x) => x.t === "pronto"); assert.equal(m.estado.perguntas.length, 1, "não pergunta de novo");
  m.ponta.remover(nav.publica); await b.fechou(); assert.deepEqual([m.estado.lista, m.ponta.dentro], [[], []]);
  const sem = await m.entrar(nav, { pediu: false }); assert.equal((await sem.quando((x) => x.t === "recusado")).motivo, "removido"); await sem.fechou(); assert.equal(m.estado.perguntas.length, 1, "sem o toque da pessoa, nada aparece no computador");
  const d = await m.entrar(nav); await d.quando((x) => x.t === "espera"); assert.equal(m.estado.perguntas.length, 2, "removido precisa ser aprovado de novo"); responder(true); await d.quando((x) => x.t === "pronto"); d.sair();
  // Aprovado que perdeu a chave do computador: pergunta de novo, e o "não" tira o acesso que ele tinha.
  const e = await m.entrar(nav, { novo: true }); await e.quando((x) => x.t === "espera"); assert.equal(m.estado.perguntas.length, 3); responder(false); assert.equal((await e.quando((x) => x.t === "recusado")).motivo, "negado"); await e.fechou(); assert.deepEqual(m.estado.lista, []);
  m.ponta.desligar();
});
test("sem o sim não faz nada: negado, pedido antes da hora, segundo pedido ao mesmo tempo e pedido fora da lista", async () => {
  const nao = await montar({ perguntar: async () => false }), x = await nao.entrar(await c.novaIdentidade());
  await x.quando((m) => m.t === "recusado"); await x.fechou(); assert.deepEqual(nao.estado.lista, []); nao.ponta.desligar();
  const m = await montar({ perguntar: () => new Promise(() => {}) }), a = await m.entrar(await c.novaIdentidade()); await a.quando((y) => y.t === "espera");
  const b = await m.entrar(await c.novaIdentidade()); assert.equal((await b.quando((y) => y.t === "recusado")).motivo, "ocupado"); await b.fechou();
  assert.equal(m.estado.perguntas.length, 1); await a.dizer({ id: 1, c: "listar" }); await a.fechou();
  assert.equal(m.estado.perguntas[0].cancelado.aborted, true, "a pergunta some da tela"); assert.deepEqual(m.estado.pedidos, []); m.ponta.desligar();
  const s = await montar(), t = await s.entrar(await c.novaIdentidade()); await t.quando((y) => y.t === "pronto");
  await t.dizer({ id: 1, c: "terminal_digitar", texto: "rm" }); await t.fechou(); assert.deepEqual(s.estado.pedidos, []); s.ponta.desligar();
});
test("o servidor do meio não consegue sortear códigos até bater: o computador limita as tentativas, e os aprovados seguem entrando", async () => {
  const m = await montar(), amigo = await c.novaIdentidade(), mau = await c.novaIdentidade();
  const antes = await m.entrar(amigo); await antes.quando((x) => x.t === "pronto"); antes.sair();
  // O ataque: aperto atrás de aperto com a mesma chave, desistindo em silêncio quando o código não serve.
  for (let i = 0; i < 40; i++) { const a = await c.apertoDoNavegador(mau, LUGAR, null); m.ws().onmessage({ data: JSON.stringify({ t: "m", de: `mau-${i}`, d: a.h1 }) }); await new Promise((r) => setTimeout(r, 1)); m.ws().onmessage({ data: JSON.stringify({ t: "saiu", de: `mau-${i}` }) }); }
  const perguntas = m.estado.perguntas.length, achou = await m.entrar(mau);
  assert.equal((await achou.quando((x) => x.t === "recusado")).motivo, "tentativas"); await achou.fechou();
  assert.equal(m.estado.perguntas.length, perguntas, "a pergunta nem aparece no computador");
  // Cair e religar não zera a conta; o navegador já aprovado entra, quantas vezes precisar.
  m.ponta.acordar(); await new Promise((r) => setTimeout(r, 20));
  assert.equal((await (await m.entrar(mau)).quando((x) => x.t === "recusado")).motivo, "tentativas");
  for (let i = 0; i < 15; i++) { const b = await m.entrar(amigo); await b.quando((x) => x.t === "pronto"); b.sair(); }
  assert.equal((await (await m.entrar(mau)).quando((x) => x.t === "recusado")).motivo, "tentativas", "forçar o aprovado a religar não devolve tentativas ao atacante");
  m.ponta.desligar();
  const t = new core.TetoDeApertos(); for (let i = 0; i < 10; i++) t.gastar(i); assert.equal(t.aceitaNovo(10), true); t.gastar(11); assert.equal(t.aceitaNovo(11), false); assert.equal(t.aceitaNovo(3_600_011), true, "a hora vira");
  const n = new core.TetoDeApertos(); for (let i = 0; i < 50; i++) { n.devolver(n.gastar(i)); } n.gastar(60); assert.equal(n.aceitaNovo(60), true, "religar um aprovado não gasta");
  const x = new core.TetoDeApertos(); for (let i = 0; i < core.APERTOS_POR_HORA_MAX; i++) assert.notEqual(x.gastar(0), null); assert.equal(x.gastar(1), null, "acima do máximo nem responde");
});
test("aperto de mão guardado para depois não vale", async (t) => {
  const m = await montar(), agora = Date.now; t.after(() => { Date.now = agora; });
  const x = await m.entrar(await c.novaIdentidade(), { antesDoNome: () => { Date.now = () => agora() + core.APERTO_MS + 1; } });
  await x.fechou(); assert.deepEqual([m.estado.perguntas.length, m.estado.lista], [0, []]); m.ponta.desligar();
});
test("a resposta ao vivo vai em blocos, na ordem, só a quem está naquela conversa; erro do pedido volta como erro", async () => {
  const m = await montar({ atender: (p) => { if (p.c === "parar") throw new Error("não existe"); return {}; } });
  const a = await m.entrar(await c.novaIdentidade()), b = await m.entrar(await c.novaIdentidade()); await a.quando((x) => x.t === "pronto"); await b.quando((x) => x.t === "pronto");
  await a.dizer({ id: 1, c: "ler", conversa: "x" }); await b.dizer({ id: 1, c: "ler", conversa: "y" }); await a.quando((x) => x.id === 1); await b.quando((x) => x.id === 1);
  for (const t of ["o", "l", "á"]) m.ponta.aoVivo({ conversa: "x", s: "texto", texto: t }); m.ponta.aoVivo({ conversa: "x", s: "fim", motivo: "stop" });
  await a.quando((x) => x.s === "fim"); assert.deepEqual(a.lidas.filter((x) => x.t === "ao-vivo").map((x) => x.texto ?? x.s), ["olá", "fim"]); assert.equal(b.lidas.some((x) => x.t === "ao-vivo"), false);
  await a.dizer({ id: 2, c: "parar", conversa: "x" }); assert.deepEqual(await a.quando((x) => x.id === 2), { t: "r", id: 2, ok: false, erro: "não existe" }); m.ponta.desligar();
});
test("religa sozinha quando cai; desligada ou sem acesso, não insiste", async () => {
  const m = await montar(); assert.equal(m.ponta.conectada, true);
  m.ws().onclose(); assert.equal(m.ponta.conectada, false); m.ponta.acordar(); await new Promise((r) => setTimeout(r, 20)); assert.deepEqual([m.ponta.conectada, m.estado.abertos.length], [true, 2]);
  m.ponta.desligar(); m.ponta.acordar(); await new Promise((r) => setTimeout(r, 20)); assert.deepEqual([m.ponta.conectada, m.estado.abertos.length], [false, 2]);
  const s = await montar({ passes: ["sem-acesso"] }); assert.deepEqual([s.ponta.conectada, s.estado.abertos.length], [false, 0]); s.ponta.desligar();
});
test("a mensagem do celular e a da janela seguem o mesmo caminho, com as mesmas travas", () => {
  const envio = fonte("main/conversa/envio.ts");
  assert.ok(envio.indexOf("if (conv.busy)") < envio.indexOf("modeloDoApp(caps()") && envio.indexOf("assertAddonDoApp(conv.host)") < envio.indexOf("await runBackendTurn("));
  for (const f of ["main/ipc/client.ts", "main/acesso-web/atender.ts"]) { assert.match(fonte(f), /mandarNaConversa\(/); assert.doesNotMatch(fonte(f), /runBackendTurn/); }
});
