import { test } from "node:test";
import assert from "node:assert/strict";
import { conversaPedida, exigirConversas, parte, resumoDaConversa, semSegredos, ultimasMensagens } from "../../dist/main/controle-remoto/estado-core.js";

test("parte: o valor passa; erro e demora viram {erro}, sem derrubar o retrato", async () => {
  assert.equal(await parte(() => 7), 7);
  assert.deepEqual(await parte(async () => ({ ok: true })), { ok: true });
  assert.deepEqual(await parte(() => { throw new Error("sem túnel"); }), { erro: "sem túnel" });
  assert.deepEqual(await parte(() => Promise.reject(new Error("caiu"))), { erro: "caiu" });
  assert.match((await parte(() => new Promise(() => {}), 20)).erro, /não respondeu/);
});

test("semSegredos: campos com cara de segredo saem em qualquer profundidade; o resto fica", () => {
  const entrada = { tema: "dark", mcpToken: "abc", google: { perfil: { email: "a@b.c" }, refresh: "r", escopos: ["x"] }, lista: [{ senha: "1", nome: "n" }], apiKey: "k", chaveLicenca: "z" };
  assert.deepEqual(semSegredos(entrada), { tema: "dark", google: { perfil: { email: "a@b.c" }, escopos: ["x"] }, lista: [{ nome: "n" }] });
  assert.equal(semSegredos(null), null); assert.equal(semSegredos("texto"), "texto");
  // Os nomes que as fontes do retrato (configurações, login do Claude, Conta Google) podem trazer.
  for (const k of ["openaiKey", "accessKey", "ANTHROPIC_API_KEY", "cookie", "Authorization", "credentials", "sessionKey", "passwd", "clientSecret", "refreshToken"]) {
    assert.deepEqual(semSegredos({ nome: "n", dentro: { [k]: "segredo" } }), { nome: "n", dentro: {} }, k);
  }
  assert.deepEqual(semSegredos({ conectado: true, email: "a@b.c", modelo: "claude", porta: 7830 }), { conectado: true, email: "a@b.c", modelo: "claude", porta: 7830 });
});

const conversa = { id: "c1", host: "local", model: "claude", updatedAt: "2026-11-25T10:00:00Z", archived: false, openAsTab: true, messages: [{ role: "user", content: "  qual   a previsão\nde hoje?  " }, { role: "assistant", content: "sol" }] };

test("resumoDaConversa: título dado ou a primeira mensagem da pessoa; conta e estado", () => {
  assert.deepEqual(resumoDaConversa(conversa, true), { id: "c1", titulo: "qual a previsão de hoje?", maquina: "local", modelo: "claude", mensagens: 2, atualizadaEm: "2026-11-25T10:00:00Z", arquivada: false, aberta: true, ocupada: true });
  assert.equal(resumoDaConversa({ ...conversa, title: "Previsão" }, false).titulo, "Previsão");
  assert.equal(resumoDaConversa({ ...conversa, messages: [] }, false).titulo, "(sem mensagens)");
  // A resposta parou no limite de uso: a lista diz quando o app retoma sozinho; sem retomada marcada, o campo não vem.
  assert.equal(resumoDaConversa({ ...conversa, retomarEm: Date.UTC(2026, 11, 21, 11, 21) }, false).retomaEm, "2026-12-21T11:21:00.000Z");
  assert.equal("retomaEm" in resumoDaConversa(conversa, false), false);
  assert.equal(resumoDaConversa({ ...conversa, claude: { sessionId: "s1", file: "/x/s1.jsonl", profile: "p" } }, false).sessao, "s1");
});

test("ultimasMensagens: as últimas N com a posição, de quem é, e o corte marcado", () => {
  const ms = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 === 0 ? "user" : "assistant", content: `m${i}` }));
  const u = ultimasMensagens(ms, 3);
  assert.deepEqual(u.map((x) => [x.indice, x.de, x.texto]), [[27, "agente", "m27"], [28, "pessoa", "m28"], [29, "agente", "m29"]]);
  assert.equal(ultimasMensagens(ms, undefined).length, 20);
  assert.equal(ultimasMensagens(ms, 9999).length, 30);
  const longa = ultimasMensagens([{ role: "assistant", content: "x".repeat(5000) }], 1)[0];
  assert.equal(longa.texto.length, 4000); assert.equal(longa.cortada, true);
});

test("conversas: app sem conversa com o agente recusa; a conversa pedida tem de ser da máquina da janela", () => {
  assert.throws(() => exigirConversas(false), /não tem conversas/);
  assert.doesNotThrow(() => exigirConversas(true));
  const daMaquina = [{ id: "c1" }, { id: "c2" }];
  assert.equal(conversaPedida(daMaquina, "c2"), daMaquina[1]);
  for (const id of ["de-outra-maquina", undefined, 7, null]) assert.throws(() => conversaPedida(daMaquina, id), /conversa não encontrada nesta máquina/);
});

test("retrato: a parte que falha vem como {erro} e as outras chegam; segredo de qualquer parte sai", async () => {
  // O mesmo desenho do estadoDaMaquina: partes em paralelo, cada uma por si, e o filtro por cima de tudo.
  const [whatsapp, claude, google] = await Promise.all([
    parte(() => ({ conectado: true })),
    parte(() => { throw new Error("sem túnel"); }),
    parte(async () => ({ email: "a@b.c", accessToken: "x", perfil: { cookie: "y" } })),
  ]);
  assert.deepEqual(semSegredos({ maquina: "local", whatsapp, claude, google }), { maquina: "local", whatsapp: { conectado: true }, claude: { erro: "sem túnel" }, google: { email: "a@b.c", perfil: {} } });
});
