import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const c = require("../../dist/main/suporte/suporte-mensagens-core.js");
const backend = require("../../backend-colima/suporte-mensagens.js");

const SESSAO = "17311226-0345-4451-bf0f-6777cd642041";
const CONV = "2026-12-12T20-07-08-252Z-1";
const MAPA = JSON.stringify({ version: 1, entries: { [`agente:${CONV}`]: { sessionId: SESSAO, cwd: "/home/x/agent-workspace" }, "chat:outra": { sessionId: "outra-sessao" } } });

test("convDaSessao: acha a conversa do app pela sessão; mapa sem ela, lixo ou vazio = null", () => {
  assert.equal(c.convDaSessao(MAPA, SESSAO), CONV);
  assert.equal(c.convDaSessao(MAPA, "nao-existe"), null);
  assert.equal(c.convDaSessao("lixo", SESSAO), null);
  assert.equal(c.convDaSessao("", SESSAO), null);
  assert.equal(c.convDaSessao(JSON.stringify({ entries: { "sem-dois-pontos": { sessionId: SESSAO } } }), SESSAO), null);
});

test("textoDoSuporte: apara, normaliza quebras e corta no teto; vazio = null", () => {
  assert.equal(c.textoDoSuporte("  Oi!\r\nTudo bem?  "), "Oi!\nTudo bem?");
  assert.equal(c.textoDoSuporte("   "), null);
  assert.equal(c.textoDoSuporte(3), null);
  assert.equal(c.textoDoSuporte("x".repeat(c.SUPORTE_TEXTO_MAX + 10)).length, c.SUPORTE_TEXTO_MAX);
});

test("linha do admin → o backend lê igual; recibos aparecem; doSuporteNaConversa filtra por sessão ou conversa", () => {
  const id = c.novoIdSuporte();
  assert.match(id, c.SUPORTE_ID_RE);
  const m = { id, conv: CONV, sessao: SESSAO, via: "mcp", texto: 'Oi, Junior! "aspas" e \\ barra', em: "2026-12-13T05:00:00.000Z" };
  const linha = c.linhaDoSuporte(m);
  // O backend (JS da máquina) entende a linha do admin (TS) do mesmo jeito.
  const doBackend = backend.lerMensagens(linha);
  assert.equal(doBackend.length, 1);
  assert.equal(doBackend[0].texto, m.texto);
  assert.equal(doBackend[0].via, "mcp");
  const outra = c.linhaDoSuporte({ ...m, id: c.novoIdSuporte(), conv: "outra_conv", sessao: "outra-sessao" });
  const caixa = c.lerCaixaDoSuporte(`${linha}\n${linha}\nlixo\n${outra}\n`, JSON.stringify({ [id]: "2026-12-13T05:01:00.000Z" }));
  assert.equal(caixa.length, 2);
  assert.equal(caixa[0].entregueEm, "2026-12-13T05:01:00.000Z");
  assert.equal(caixa[1].entregueEm, undefined);
  assert.deepEqual(c.doSuporteNaConversa(caixa, SESSAO, CONV).map((x) => x.id), [id]);
  assert.equal(c.doSuporteNaConversa(caixa, "x", "outra_conv").length, 1);
  assert.equal(c.lerCaixaDoSuporte("", "lixo").length, 0);
});

test("anexarSuporteSh: o texto passa em base64 (aspas e $ não viram shell) e acrescenta no arquivo", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "suporte-sh-"));
  try {
    const texto = "Oi $(touch /tmp/nao-deveria) `id` 'aspas' \"duplas\"";
    const linha = c.linhaDoSuporte({ id: c.novoIdSuporte(), conv: CONV, via: "admin", texto, em: "2026-12-13T05:00:00.000Z" });
    const sh = c.anexarSuporteSh(linha);
    assert.ok(!sh.includes("$(touch"));
    execFileSync("bash", ["-c", sh], { env: { ...process.env, HOME: home } });
    execFileSync("bash", ["-c", sh], { env: { ...process.env, HOME: home } });
    const arq = fs.readFileSync(path.join(home, ".local/share/meu-bot/suporte-mensagens.jsonl"), "utf8");
    assert.equal(arq.split("\n").filter(Boolean).length, 2);
    assert.equal(c.lerCaixaDoSuporte(arq, "{}")[0].texto, texto);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test("LER_CAIXA_SH + partesDaLeitura: o bash de verdade devolve as quatro partes; leitura cortada ou sem o fim = null", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "suporte-ler-"));
  try {
    const bd = path.join(home, "backend"); fs.mkdirSync(path.join(bd, "data"), { recursive: true });
    const ler = () => execFileSync("bash", ["-c", `BD="${bd}"\n${c.LER_CAIXA_SH}\n`], { env: { ...process.env, HOME: home }, encoding: "utf8" });
    // Sem caixa, sem mapa e sem backend instalado (o Mac de quem usa o meu-bot nele mesmo): a leitura chega ao fim,
    // com tudo vazio (não é erro de conexão), e a "versão" diz que quem atende é o backend do app dela.
    assert.deepEqual(c.partesDaLeitura(ler()), { jsonl: "", recibos: "", mapa: "", versao: "app" });
    // Backend instalado sem VERSION: versão vazia (conta como antigo).
    fs.writeFileSync(path.join(bd, "server.js"), "");
    assert.equal(c.partesDaLeitura(ler()).versao, "");
    const m = { id: "a".repeat(24), conv: CONV, sessao: SESSAO, via: "admin", texto: "Oi\n\"aspas\" e $HOME", em: "2026-12-13T05:00:00.000Z" };
    execFileSync("bash", ["-c", c.anexarSuporteSh(c.linhaDoSuporte(m))], { env: { ...process.env, HOME: home } });
    fs.writeFileSync(path.join(home, ".local/share/meu-bot/suporte-entregues.json"), JSON.stringify({ [m.id]: "2026-12-13T05:01:00.000Z" }));
    fs.writeFileSync(path.join(bd, "data/openai-compat-sessions.json"), MAPA);
    fs.writeFileSync(path.join(bd, "VERSION"), "1.18.19\n");
    const p = c.partesDaLeitura(ler());
    assert.equal(p.versao, "1.18.19");
    assert.equal(c.convDaSessao(p.mapa, SESSAO), CONV);
    assert.deepEqual(c.lerCaixaDoSuporte(p.jsonl, p.recibos), [{ ...m, entregueEm: "2026-12-13T05:01:00.000Z" }]);
    // O SSH que cai no meio (ou não devolve nada) não passa por "caixa vazia".
    assert.equal(c.partesDaLeitura(""), null);
    assert.equal(c.partesDaLeitura(ler().split("backendver=")[0]), null);
    assert.equal(c.partesDaLeitura(`${c.SUPORTE_SEP}\n${c.SUPORTE_SEP}\n`), null);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test("backendSemSuporte: recusa máquina com backend anterior à rota (ou sem VERSION); sem backend instalado, segue", () => {
  assert.equal(c.SUPORTE_BACKEND_MIN, "1.18.19");
  assert.equal(c.backendSemSuporte("1.18.18"), true);
  assert.equal(c.backendSemSuporte(""), true);
  assert.equal(c.backendSemSuporte("1.18.19"), false);
  assert.equal(c.backendSemSuporte("1.19.0"), false);
  // O Mac de quem usa o meu-bot nele mesmo: atende o backend que vem no app dela.
  assert.equal(c.backendSemSuporte(c.SUPORTE_BACKEND_DO_APP), false);
});

test("mensagensDaResposta: só as válidas da resposta do backend; notaDoSuporte cita o rótulo e o texto", () => {
  const ok = { id: "a".repeat(16), conv: CONV, via: "admin", texto: "Oi", em: "2026-12-13T05:00:00.000Z" };
  const r = c.mensagensDaResposta({ mensagens: [ok, { ...ok, id: "x" }, null] });
  assert.equal(r.length, 1);
  assert.deepEqual(c.mensagensDaResposta(null), []);
  assert.deepEqual(c.mensagensDaResposta({ mensagens: "x" }), []);
  assert.match(c.notaDoSuporte("Oi"), /Suporte Claude/);
  assert.match(c.notaDoSuporte("Oi"), /"Oi"/);
});
