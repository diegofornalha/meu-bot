// "Acesso pela web": a página do celular (conta-api/public/remoto) ligada à ponta de verdade do app, com a sala de
// mentira no meio, e o cartão e os sinais da janela do app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { criptoDaPagina } from "../remoto-pagina.mjs";
import * as nav from "../../conta-api/public/remoto/cripto.js";
import { Ligacao } from "../../conta-api/public/remoto/ligacao.js";
import * as pg from "../../conta-api/public/remoto/remoto-core.js";
import { avisoDaOrdem, cartaoAcessoWeb, frasesDoSono, ordemDeAcesso, passoDaOrdem, sinalDaWeb, ultimoAcesso } from "../../dist/renderer/lib/acesso-web-core.js";
const require = createRequire(import.meta.url);
const c = require("../../dist/shared/acesso-web-cripto.js");
const core = require("../../dist/main/acesso-web/acesso-web-core.js");
const { temAcessoWeb } = require("../../dist/shared/acesso-web.js");
const { PontaDoComputador } = require("../../dist/main/acesso-web/ponta.js");
const LUGAR = "a1b2c3d4e5f6:meu-bot-staging", ler = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const respiro = (ms = 15) => new Promise((r) => setTimeout(r, ms));
/** Espera a condição, com folga para máquina ocupada; o que não pode acontecer usa `respiro`. */
const ate = async (f, oQue = "") => { for (let i = 0; i < 1500; i++) { const v = f(); if (v) return v; await respiro(5); } throw new Error(`não aconteceu: ${oQue}`); };

test("a criptografia da página é a do app (se falhar: node scripts/remoto-pagina.mjs)", () => { const semEspaco = (t) => t.replace(/\s+/g, ""); /* o espaço no lugar do tipo muda entre versões do Node */ assert.equal(semEspaco(ler("conta-api/public/remoto/cripto.js")), semEspaco(criptoDaPagina())); });

/** O computador de verdade e a sala de mentira; `pagina()` abre a página de um navegador. */
async function montar(t, { perguntar = async () => true, atender = (p) => ({ fiz: p.c }) } = {}) {
  const e = { aprovados: [], perguntas: [], pinos: new Map(), noAr: true, conexoes: 0, h1: 0, logs: [] }, navs = new Map(); let ws, n = 0;
  const nova = async () => {
    const ponta = new PontaDoComputador({
      lugar: LUGAR, identidade: await c.novaIdentidade(true), pedirPasse: async () => "p",
      abrir: () => { ws = { close() {}, send: (t) => { if (t === "ping") return; const m = JSON.parse(t), alvo = navs.get(m.fechar ?? m.para); if (m.fechar) { navs.delete(m.fechar); alvo?.diz({ t: "fim", codigo: 4003 }); } else alvo?.diz({ t: "m", d: m.d }); } }; setImmediate(() => ws.onopen?.()); return ws; },
      aprovados: { ler: () => e.aprovados, gravar: (l) => { e.aprovados = l; } }, perguntar: (p) => { e.perguntas.push(p); return perguntar(p); }, atender, mudou() {}, log: (t) => e.logs.push(t),
    });
    t.after(() => { ponta.desligar(); }); ponta.ligar(); await ate(() => ponta.conectada, "ponta conectada"); return ponta;
  };
  const pagina = async (identidade, passe = async () => ({ passe: "x" })) => {
    const estados = [], sinais = [];
    const l = new Ligacao({
      lugar: LUGAR, nome: "Safari no iPhone", identidade, pedirPasse: passe, mudou: (s) => estados.push(s), aoVivo: (s) => sinais.push(s),
      pinos: { ler: async (k) => e.pinos.get(k) ?? null, gravar: async (k, v) => { if (v === null) e.pinos.delete(k); else e.pinos.set(k, v); } },
      abrir: () => {
        const de = `n${++n}`; e.conexoes++;
        const s = { close() { navs.delete(de); ws.onmessage({ data: JSON.stringify({ t: "saiu", de }) }); }, send: (t) => { if (t === "ping") { s.onmessage?.({ data: "pong" }); return; } const { d } = JSON.parse(t); if (d.startsWith("h1.")) e.h1++; ws.onmessage({ data: JSON.stringify({ t: "m", de, d }) }); } };
        navs.set(de, { diz: (m) => s.onmessage?.({ data: JSON.stringify(m) }), cai: () => s.onclose?.() });
        setImmediate(() => { navs.get(de)?.diz({ t: "estado", computador: e.noAr, vistoEm: 5 }); }); return s;
      },
    });
    t.after(() => { l.desligar(); });
    return { l, estados, sinais, ate: async (fase) => { await ate(() => l.estado.fase === fase, `${fase}: ${JSON.stringify([estados, e.logs])}`); return l.estado; } };
  };
  return { e, navs, nova, pagina, ponta: await nova() };
}
test("primeira vez: só pede acesso com o toque, mostra o mesmo código do computador e, aprovado, usa", async (t) => {
  let responder; const m = await montar(t, { perguntar: () => new Promise((r) => { responder = r; }) }), eu = await nav.novaIdentidade(), p = await m.pagina(eu);
  void p.l.ligar(); await p.ate("pedir"); assert.equal(m.e.h1, 0, "nada de aperto de mão sem o toque");
  await assert.rejects(p.l.pedir("listar"), /sem conexão/);
  void p.l.pedirAcesso(); const s = await p.ate("codigo"); assert.equal(s.codigo, m.e.perguntas[0].codigo); assert.equal(m.e.perguntas[0].nome, "Safari no iPhone");
  responder(true); assert.equal((await p.ate("confirmar")).codigo, s.codigo); assert.equal(m.e.pinos.size, 0, "a chave só fica depois que a pessoa confirma"); await assert.rejects(p.l.pedir("listar"), /sem conexão/); await p.l.confirmar(); await p.ate("dentro"); assert.equal(m.e.pinos.size, 1);
  assert.deepEqual(await p.l.pedir("listar"), { fiz: "listar" });
  await p.l.pedir("ler", { conversa: "x" }); m.ponta.aoVivo({ conversa: "x", s: "texto", texto: "oi" }); m.ponta.aoVivo({ conversa: "x", s: "fim", motivo: null }); await ate(() => p.sinais.length === 2, "sinais"); assert.deepEqual(p.sinais.map((x) => x.texto ?? x.s), ["oi", "fim"]);
  // De volta outro dia: entra direto. Removido no computador: cai na hora e não insiste.
  p.l.desligar(); const q = await m.pagina(eu); void q.l.ligar(); await q.ate("dentro"); assert.equal(m.e.perguntas.length, 1);
  m.ponta.remover(eu.publica); assert.equal((await q.ate("parou")).motivo, "sem-acesso"); const antes = m.e.conexoes; await respiro(40); assert.equal(m.e.conexoes, antes);
  m.ponta.desligar();
});
test("quem está no meio não entra dizendo que pode: sem código, para; com o código dele, espera a pessoa confirmar", async (t) => {
  for (const espera of [false, true]) {
    const mau = await c.novaIdentidade(), pinos = new Map(); let s, ap, ses, fila = Promise.resolve();
    const l = new Ligacao({ lugar: LUGAR, nome: "Safari no iPhone", identidade: await nav.novaIdentidade(), pedirPasse: async () => ({ passe: "x" }), mudou() {}, aoVivo() {}, pinos: { ler: async (k) => pinos.get(k) ?? null, gravar: async (k, v) => { pinos.set(k, v); } },
      abrir: () => { const diz = (m) => s.onmessage?.({ data: JSON.stringify(m) }); s = { close() {}, send: (x) => { fila = fila.then(async () => { const { d } = JSON.parse(x); if (ap === undefined) { ap = await c.apertoDoComputador(mau, LUGAR, d); diz({ t: "m", d: ap.h2 }); return; } if (ses === undefined) { ses = (await ap.receber(d)).sessao; for (const m of [...(espera ? [{ t: "espera", ateMs: 9 }] : []), { t: "pronto" }]) for (const p of await ses.cifrar(JSON.stringify(m))) diz({ t: "m", d: p }); } }); } }; setImmediate(() => diz({ t: "estado", computador: true })); return s; } });
    t.after(() => { l.desligar(); }); void l.ligar(); await ate(() => l.estado.fase === "pedir", "pedir"); void l.pedirAcesso();
    await ate(() => l.estado.fase === (espera ? "confirmar" : "parou"), JSON.stringify(l.estado)); assert.equal(pinos.size, 0); await assert.rejects(l.pedir("enviar", { conversa: "x", texto: "segredo" }), /sem conexão/);
  }
});
test("removido enquanto estava fora: ao voltar fica sabendo, sem abrir pergunta no computador", async (t) => {
  const m = await montar(t), eu = await nav.novaIdentidade(), a = await m.pagina(eu); void a.l.ligar(); await a.ate("pedir"); void a.l.pedirAcesso(); await a.ate("confirmar"); await a.l.confirmar(); a.l.desligar();
  m.ponta.remover(eu.publica); const b = await m.pagina(eu); void b.l.ligar(); assert.equal((await b.ate("parou")).motivo, "removido"); assert.equal(m.e.perguntas.length, 1);
});
test("enquanto não aprovado, uma queda não gera outro código sozinha", async (t) => {
  const m = await montar(t, { perguntar: () => new Promise(() => {}) }), p = await m.pagina(await nav.novaIdentidade());
  void p.l.ligar(); await p.ate("pedir"); void p.l.pedirAcesso(); await p.ate("codigo"); assert.equal(m.e.h1, 1);
  // O servidor do meio derruba e religa quantas vezes quiser: a página volta a esperar o toque.
  for (let i = 0; i < 3; i++) { [...m.navs.values()].at(-1).cai(); p.l.acordar(); await p.ate("pedir"); }
  [...m.navs.values()].at(-1).diz({ t: "estado", computador: true }); await respiro();
  assert.equal(p.l.estado.fase, "pedir"); assert.equal(m.e.h1, 1); p.l.desligar(); m.ponta.desligar();
});
test("negado, login vencido, sem o adicional e chave trocada param e dizem por quê", async (t) => {
  const m = await montar(t, { perguntar: async () => false }), eu = await nav.novaIdentidade(), p = await m.pagina(eu);
  void p.l.ligar(); await p.ate("pedir"); void p.l.pedirAcesso(); assert.equal((await p.ate("parou")).motivo, "negado"); assert.equal(m.e.pinos.size, 0);
  for (const fim of ["login", "sem-acesso"]) { const x = await m.pagina(eu, async () => ({ fim })); void x.l.ligar(); assert.equal((await x.ate("parou")).motivo, fim); }
  m.e.pinos.set(LUGAR, (await c.novaIdentidade()).publica); const y = await m.pagina(eu); void y.l.ligar(); assert.equal((await y.ate("parou")).motivo, "chave"); assert.equal(m.e.perguntas.length, 1, "com a chave trocada nem chega a pedir");
  void y.l.pedirAcesso(true); await ate(() => m.e.perguntas.length === 2, "a pessoa pediu de novo"); await ate(() => y.l.estado.motivo === "negado", "negado"); m.ponta.desligar();
});
test("computador fora do ar: diz quando foi visto e entra sozinha quando ele volta", async (t) => {
  const m = await montar(t), eu = await nav.novaIdentidade(), a = await m.pagina(eu); void a.l.ligar(); await a.ate("pedir"); void a.l.pedirAcesso(); await a.ate("confirmar"); await a.l.confirmar(); a.l.desligar();
  m.e.noAr = false; const p = await m.pagina(eu); void p.l.ligar(); assert.equal((await p.ate("fora")).vistoEm, 5);
  [...m.navs.values()].at(-1).diz({ t: "estado", computador: true }); await p.ate("dentro"); p.l.desligar(); m.ponta.desligar();
});
test("a conversa na página: ao vivo, mensagem escrita no computador, fim e erro", () => {
  let x = pg.comLeitura(pg.conversaAberta("c"), { titulo: "T", mensagens: 1, ultimas: [{ indice: 0, de: "pessoa", texto: "a" }], ocupada: false });
  let r = pg.comSinal(x, { conversa: "outra", s: "texto", texto: "z" }, false); assert.equal(r.c, x);
  assert.equal(pg.comSinal(x, { conversa: "c", s: "inicio" }, true).reler, false); r = pg.comSinal(x, { conversa: "c", s: "inicio" }, false); assert.equal(r.reler, true, "a mensagem saiu do computador: busca");
  x = pg.comSinal(pg.comSinal(r.c, { conversa: "c", s: "texto", texto: "o" }).c, { conversa: "c", s: "texto", texto: "i" }).c; assert.equal(x.vivo, "oi");
  assert.equal(pg.comLeitura(x, { titulo: "T", mensagens: 1, ultimas: [], ocupada: true }).vivo, "oi", "reler no meio não apaga o que está chegando");
  r = pg.comSinal(x, { conversa: "c", s: "fim", motivo: "cancelled" }); assert.equal(r.reler, true); assert.match(r.c.avisos[0].texto, /interrompida/);
  const fim = pg.comLeitura(r.c, { titulo: "T", mensagens: 2, ultimas: [], ocupada: true }); assert.deepEqual([fim.ocupada, fim.vivo], [false, null], "o fim vale mais que uma leitura que chegou cedo demais");
  assert.equal(pg.comSinal(x, { conversa: "c", s: "erro", texto: "ruim" }).c.avisos[0].ruim, true);
});
test("nomes, datas e a ordem dos computadores", () => {
  const ua = { "Safari no iPhone": "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1", "Chrome no iPhone": "Mozilla/5.0 (iPhone) CriOS/140 Mobile Safari/604.1", "Chrome no Android": "Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile Safari/537.36", "Edge no Windows": "Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36 Edg/140" };
  for (const [nome, u] of Object.entries(ua)) { assert.equal(pg.nomeDoNavegador(u), nome); assert.equal(core.lerOla(JSON.stringify({ c: "ola", nome })).nome, nome); }
  const agora = Date.parse("2026-12-29T15:00:00"); assert.equal(pg.quando(agora - 5000, agora), "agora há pouco"); assert.equal(pg.quando(agora - 12 * 60_000, agora), "há 12 min"); assert.match(pg.quando(agora - 86_400_000, agora), /^28\/12/);
  const l = pg.escolhas([{ device: "a", nome: "Velho", apps: [{ app: "meu-bot", noAr: false, vistoEm: 1 }] }, { device: "b", nome: "Mac", apps: [{ app: "meu-bot", noAr: false, vistoEm: 9 }, { app: "meu-bot-staging", noAr: true, vistoEm: null }] }]);
  assert.deepEqual(l.map((e) => [e.nome, e.detalhe]), [["Mac", "meu-bot-staging"], ["Mac", "meu-bot"], ["Velho", null]]);
});
test("cada conversa tem endereço: o id do .jsonl, ou o da conversa enquanto ele não existe", () => {
  const a = { id: "c-1", sessao: "0b1c2d3e-aaaa-4bbb-8ccc-1234567890ab" }, b = { id: "c-2" };
  assert.equal(pg.enderecoDe(a), `/remoto/${a.sessao}`); assert.equal(pg.enderecoDe(b), "/remoto/c-2");
  for (const c of [a, b]) assert.equal(pg.acharConversa([a, b], pg.doEndereco(pg.enderecoDe(c))), c);
  assert.equal(pg.acharConversa([a, b], "c-1"), a, "o link de antes do .jsonl continua valendo"); assert.equal(pg.acharConversa([a, b], "zzz"), null);
  for (const x of ["/remoto", "/remoto/", "/remoto/a/b", "/remoto/%3Cb%3E", "/remotos/a", "/remoto/remoto.js"]) assert.equal(pg.doEndereco(x), null, x);
  const lida = { titulo: "t", ultimas: [], mensagens: 0, ocupada: false }; assert.equal(pg.comLeitura(pg.conversaAberta("c-2"), { ...lida, sessao: "s" }).sessao, "s"); assert.equal(pg.comLeitura({ ...pg.conversaAberta("c-2"), sessao: "s" }, lida).sessao, "s");
});
test("a página só usa o que é nosso e limpa o texto do agente", () => {
  const html = ler("conta-api/public/remoto/index.html"), js = ler("conta-api/public/remoto/remoto.js");
  assert.doesNotMatch(html, /https?:|analytics|style=|<script>/); assert.match(js, /DOMPurify\.sanitize\(marked\.parse/); assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write/);
  const lista = (n) => js.match(new RegExp(`${n}: \\[([^\\]]*)\\]`))[1]; assert.doesNotMatch(js, /USE_PROFILES:/);
  for (const t of ["img", "form", "style", "button", "input"]) assert.ok(!lista("ALLOWED_TAGS").includes(`"${t}"`), t); for (const a of ["id", "class", "style", "name"]) assert.ok(!lista("ALLOWED_ATTR").includes(`"${a}"`), a);
});

const estado = (x = {}) => ({ liberado: true, ligado: true, incluido: true, logado: true, aVenda: null, conectado: true, endereco: "https://console.exemplo/remoto", acordado: false, naTomada: true, aoEncerrar: "perguntar", navegadores: [], ...x });
/** O módulo do Acesso pela web como a lista da máquina o traz (o que o cartão lê dele). */
const moduloDoAcesso = (x = {}) => ({ estado: { ligado: true }, desatualizado: false, testar: null, teste: null, versao: "0.1.0", ...x });
test("o cartão: só para quem tem ou pode comprar; assinado, instala o módulo antes de permitir; e o Pro não libera", () => {
  const acoes = (v) => v.acoes.map((a) => a.acao);
  assert.equal(cartaoAcessoWeb(estado({ liberado: false, ligado: false }), "fora"), null, "sem o adicional e fora de venda, não aparece");
  // Com o adicional e sem o módulo nesta máquina: o botão é Instalar, e o "Permitir acesso pela web" só vem depois.
  const falta = cartaoAcessoWeb(estado({ ligado: false }), "fora");
  assert.deepEqual([falta.selo.texto, acoes(falta), falta.acoes[0].rotulo, falta.acoes[0].principal], ["Falta instalar", ["instalar"], "Instalar", true]);
  assert.match(falta.linha, /Instale nesta máquina; depois é só permitir o acesso/);
  for (const m of ["lendo", "sem-resposta"]) assert.deepEqual(acoes(cartaoAcessoWeb(estado({ ligado: false }), m)), [], `${m}: sem a lista da máquina não oferece instalar nem permitir`);
  const parado = cartaoAcessoWeb(estado({ ligado: false }), moduloDoAcesso({ estado: { ligado: false } }));
  assert.deepEqual([parado.selo.texto, acoes(parado), parado.acoes[0].rotulo], ["Desligado", ["ligar-modulo", "abrir"], "Ligar"], "módulo instalado e desligado: liga-se o módulo, não o acesso");
  const pronto = cartaoAcessoWeb(estado({ ligado: false }), moduloDoAcesso());
  assert.deepEqual([pronto.selo.texto, acoes(pronto), pronto.acoes[0].rotulo, pronto.acoes[0].principal], ["Ligado", ["ligar", "desligar-modulo", "abrir"], "Permitir acesso pela web", true]);
  assert.match(pronto.linha, /O acesso está bloqueado/, "com o módulo ligado o selo é o do módulo, e a linha diz do acesso");
  // Permitido: Bloquear sempre, e o Desligar do módulo quando ele está ligado aqui. Com o módulo em outra máquina do
  // app o acesso continua, sem o Desligar nem o "Abrir o módulo", e o selo diz só do acesso.
  const permitido = cartaoAcessoWeb(estado(), moduloDoAcesso());
  assert.deepEqual(acoes(permitido), ["desligar", "desligar-modulo", "abrir"]); assert.deepEqual(permitido.acoes.map((a) => a.rotulo), ["Bloquear acesso pela web", "Desligar", "Abrir o módulo"]); assert.equal(permitido.selo.texto, "Ligado");
  assert.deepEqual(acoes(cartaoAcessoWeb(estado(), "fora")), ["desligar"]); assert.equal(cartaoAcessoWeb(estado(), "fora").selo.texto, "Acesso permitido"); assert.deepEqual(acoes(cartaoAcessoWeb(estado(), "lendo")), ["desligar"]);
  assert.equal(cartaoAcessoWeb(estado({ conectado: false }), moduloDoAcesso()).selo.texto, "Sem conexão");
  const v = cartaoAcessoWeb(estado({ liberado: false, ligado: false, aVenda: { rotulo: "x", centavos: 9700, slug: null } }), "fora"); assert.match(v.linha, /97.*o Pro não o inclui/); assert.match(v.linha, /assinou, é só instalar aqui\.$/); assert.deepEqual(acoes(v), ["assinar", "conferir"]);
  const n = { chave: "k", nome: "Safari no iPhone", vistoEm: "2026-12-29T14:02:00", dentro: true };
  assert.equal(sinalDaWeb(estado()), null); assert.equal(sinalDaWeb(estado({ navegadores: [n] })), "Em uso pela web: Safari no iPhone"); assert.equal(sinalDaWeb(estado({ navegadores: [n, n] })), "Em uso pela web: 2 navegadores");
  assert.equal(ultimoAcesso(n), "usando agora"); assert.equal(ultimoAcesso({ ...n, dentro: false }, new Date("2026-12-29T20:00:00")), "último acesso hoje, 14:02");
});
test("onde existe, o que fica guardado e a leitura da conversa", () => {
  const app = { chat: true, maquinaFixa: null, paginaUnica: null }; assert.equal(temAcessoWeb(app), true);
  for (const x of [{ chat: false }, { maquinaFixa: "vm" }, { paginaUnica: "modulos" }]) assert.equal(temAcessoWeb({ ...app, ...x }), false, JSON.stringify(x));
  assert.deepEqual(core.lerGuardado({ conta: "u1", ligado: "sim", navegadores: [1] }), { conta: "u1", ligado: false, navegadores: [], acordado: true, encerrar: "fundo" }); assert.equal(core.GUARDADO_VAZIO.acordado, true, "de fábrica, acordado"); assert.equal(core.lerGuardado({ conta: "u1", acordado: false }).acordado, true, "o padrão antigo não era escolha"); assert.equal(core.lerGuardado({ conta: "u1", acordado: false, encerrar: "fundo" }).acordado, false, "desmarcado fica desmarcado"); assert.equal(core.GUARDADO_VAZIO.encerrar, "fundo", "de fábrica, segundo plano"); for (const v of ["perguntar", "tudo"]) assert.equal(core.lerGuardado({ conta: "u1", encerrar: v }).encerrar, v); assert.equal(core.lerGuardado({ conta: "u1", aoEncerrar: "perguntar" }).encerrar, "fundo", "o padrão antigo não era escolha"); assert.deepEqual(core.lerGuardado({ ligado: true, navegadores: [] }), core.GUARDADO_VAZIO, "sem dono não vale"); assert.deepEqual(core.lerGuardado(null), core.GUARDADO_VAZIO);
  const ms = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}` })), l = core.mensagensParaOCelular(ms, 20); assert.deepEqual([l.length, l[0].indice, l.at(-1).texto, l.at(-1).de], [20, 10, "m29", "agente"]);
  const grande = "a".repeat(core.LEITURA_MAX - 10); assert.equal(core.mensagensParaOCelular([{ role: "user", content: "b".repeat(50) }, { role: "assistant", content: grande }], 20).length, 1, "o que não cabe fica para trás");
  const g = core.mensagensParaOCelular([{ role: "assistant", content: grande + "a".repeat(99) }], 20)[0].texto; assert.match(g, /cortada: leia inteira no computador\)$/);
  const glue = ler("src/main/acesso-web/acesso-web.ts"); assert.match(glue, /dialog\.showMessageBox/, "a pergunta é do sistema: o controle externo não a clica"); assert.match(glue, /aoSair\(\(\) => \{ esquecer\(\)/);
});
test("ficar disponível: acordado só na tomada e no ar; encerrar pergunta, vai para o fundo ou sai; o sistema desligando nunca espera", () => {
  for (const [noAr, acordado, naTomada] of [[false, true, true], [true, false, true], [true, true, false]]) assert.equal(core.deveFicarAcordado({ noAr, acordado, naTomada }), false);
  assert.equal(core.deveFicarAcordado({ noAr: true, acordado: true, naTomada: true }), true);
  const d = (x) => core.decidirSaida({ noAr: true, aoEncerrar: "perguntar", sistemaSaindo: false, ...x });
  assert.deepEqual([d({}), d({ aoEncerrar: "fundo" }), d({ aoEncerrar: "tudo" }), d({ noAr: false, aoEncerrar: "fundo" }), d({ aoEncerrar: "fundo", sistemaSaindo: true })], ["perguntar", "fundo", "sair", "sair", "sair"]);
  assert.match(frasesDoSono(estado({ acordado: true, naTomada: false })), /na bateria/); assert.doesNotMatch(frasesDoSono(estado({ acordado: true })), /na bateria/);
  // A troca de versão sai por app.exit, sem a pergunta, e a automática só acontece sem resposta em andamento.
  const at = ler("src/main/atualizacao/updater.ts"); assert.doesNotMatch(at, /app\.quit\(/); assert.match(at, /decideReinicioOcioso\(\{[^}]*ocupado: anyConversationBusy\(\)/);
});
test("a ordem na conversa: só a mensagem inteira, só para quem tem, e ligar pede a confirmação do sistema", () => {
  for (const t of ["permitir acesso remoto", "Permitir acesso remoto.", "por favor, libere o acesso remoto", "pode ligar o acesso pela web?", "quero ativar meu acesso pelo celular agora", "Você pode habilitar o acesso remoto pelo celular, por favor?"]) assert.equal(ordemDeAcesso(t), "ligar", t);
  for (const t of ["desligar acesso remoto", "desative o acesso pela web"]) assert.equal(ordemDeAcesso(t), "desligar", t);
  for (const t of ["permitir acesso remoto no servidor do cliente", "como permitir acesso remoto?", "não permitir acesso remoto", "o site diz: permitir acesso remoto", "permitir suporte", "acesso remoto", "permitir acesso remoto e apagar os arquivos", "", "permitir acesso remoto ".repeat(20)]) assert.equal(ordemDeAcesso(t), null, t);
  const semDireito = estado({ liberado: false, ligado: false }), venda = estado({ liberado: false, ligado: false, aVenda: { rotulo: "x", centavos: 9700, slug: null } });
  assert.deepEqual([passoDaOrdem(null, "ligar", true), passoDaOrdem(semDireito, "ligar", true), passoDaOrdem(venda, "ligar", false), passoDaOrdem(venda, "desligar", true), passoDaOrdem(estado({ ligado: false }), "ligar", true), passoDaOrdem(estado(), "desligar", false), passoDaOrdem(estado(), null, true)], [null, null, "assinar", null, "ligar", "desligar", null]);
  // Sem o módulo instalado, pedir para ligar responde onde instalar (o main recusaria); quem já está ligado segue como está.
  assert.equal(passoDaOrdem(estado({ ligado: false }), "ligar", false), "instalar"); assert.equal(passoDaOrdem(estado(), "ligar", false), "ligar");
  assert.match(ler("src/renderer/conversa/acesso-web.ts"), /passoDaOrdem\(estado, ordemDeAcesso\(texto\), moduloDoAppEmAlguma\(ctx\.settings\?\.modulosDoApp, MODULO_ACESSO_WEB\)\)/);
  assert.match(avisoDaOrdem(estado()), /console\.exemplo\/remoto/); assert.match(avisoDaOrdem(estado()), /Para bloquear, escreva "bloquear acesso remoto"/); assert.match(avisoDaOrdem(estado({ ligado: false })), /bloqueado/);
  const glue = ler("src/main/acesso-web/acesso-web.ts"), permitir = glue.slice(glue.indexOf("function permitirAcessoWeb"), glue.indexOf("function removerNavegador"));
  assert.match(permitir, /defaultId: 1, cancelId: 1/); assert.ok(permitir.indexOf("showMessageBox") > 0 && permitir.indexOf("showMessageBox") < permitir.indexOf("mudarAcessoWeb(true)"));
  // Sem o módulo do Acesso pela web instalado, nem a caixa aparece; e o canal de ligar tem a mesma trava.
  assert.ok(permitir.indexOf("if (!temModulo()) throw new Error(ERRO_SEM_MODULO);") > 0 && permitir.indexOf("if (!temModulo()) throw new Error(ERRO_SEM_MODULO);") < permitir.indexOf("showMessageBox"));
  assert.match(glue, /export async function mudarAcessoWeb\(ligar: boolean\): Promise<AcessoWebEstado> \{\n[^\n]+\n\s+if \(ligar && !temModulo\(\)\) throw new Error\(ERRO_SEM_MODULO\);/);
});
