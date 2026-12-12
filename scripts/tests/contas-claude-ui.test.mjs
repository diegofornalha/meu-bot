import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoLimiteNoChat, avisoSemConta, estadoTexto, linhasDoRodizio, nomeConta, sairEConferir, usoTexto } from "../../dist/renderer/lib/contas-claude.js";

const NOW = 1_800_000_000_000;
const conta = (over = {}) => ({ id: "c-00000001", rotulo: "Conta 2", email: "b@x.y", padrao: false, home: "/h", ordem: 1, ativa: true, logada: true, uso: { sessao: { pct: 42, resets: NOW / 1000 + 4800 }, semanal: { pct: 10, resets: NOW / 1000 + 3 * 86400 + 7200 }, estado: "ok", motivo: null, ate: null, vistoEm: null }, ...over });

test("estadoTexto: desligada, não logada, bloqueada, no limite com volta, aviso, em uso, pronta", () => {
  assert.deepEqual(estadoTexto(conta({ ativa: false }), null, NOW), { text: "desligada", tone: "muted" });
  assert.deepEqual(estadoTexto(conta({ logada: false }), null, NOW), { text: "não logada", tone: "err" });
  assert.deepEqual(estadoTexto(conta({ uso: { ...conta().uso, estado: "bloqueada", motivo: "login vencido" } }), null, NOW), { text: "bloqueada: login vencido", tone: "err" });
  assert.deepEqual(estadoTexto(conta({ uso: { ...conta().uso, estado: "esgotada", ate: NOW / 1000 + 600 } }), null, NOW), { text: "no limite · volta em 10min", tone: "err" });
  assert.deepEqual(estadoTexto(conta({ uso: { ...conta().uso, estado: "aviso" } }), "c-00000001", NOW), { text: "acima do limiar", tone: "warn" });
  assert.deepEqual(estadoTexto(conta(), "c-00000001", NOW), { text: "em uso", tone: "ok" });
  assert.deepEqual(estadoTexto(conta(), "padrao", NOW), { text: "pronta", tone: "ok" });
});

test("usoTexto e nomeConta", () => {
  assert.equal(usoTexto(conta(), NOW), "Sessão 42% · 1h20m · Semanal 10% · 3d2h");
  assert.equal(usoTexto(conta({ uso: { ...conta().uso, sessao: null, semanal: { pct: 7, resets: null } } }), NOW), "Semanal 7%");
  assert.equal(usoTexto(conta({ uso: { ...conta().uso, sessao: null, semanal: null } }), NOW), "");
  // Deslogada: o uso guardado é de um login que não existe mais, e não aparece.
  assert.equal(usoTexto(conta({ logada: false }), NOW), "");
  assert.equal(usoTexto(conta({ id: "padrao", rotulo: "Login padrão", padrao: true, home: null, logada: false, ativa: false }), NOW), "");
  assert.equal(nomeConta(conta()), "Conta 2 · b@x.y");
  assert.equal(nomeConta(conta({ rotulo: "Claude · b@x.y" })), "Claude · b@x.y");
  assert.equal(nomeConta(conta({ email: null })), "Conta 2");
  // A global é do admin: nunca com e-mail, nem o que um backend de antes ainda manda.
  assert.equal(nomeConta(conta({ id: "global", rotulo: "Claude Code Global", global: true, email: "admin@x.com" })), "Claude Code Global");
});

test("avisoSemConta: só quando nenhuma serve; diz a hora da volta", () => {
  assert.equal(avisoSemConta({ contas: [conta()], limiares: { sessao: 90, semanal: 95, estrategia: "ordem" }, atual: "c-00000001", proximaEm: null }), null);
  assert.match(avisoSemConta({ contas: [conta({ logada: false })], limiares: { sessao: 90, semanal: 95, estrategia: "ordem" }, atual: null, proximaEm: null }), /Nenhuma conta logada/);
  const noLimite = { contas: [conta()], limiares: { sessao: 90, semanal: 95, estrategia: "ordem" }, atual: null, proximaEm: NOW / 1000 + 600 };
  assert.match(avisoSemConta(noLimite), /no limite de uso\. A próxima volta às \d\d:\d\d; até lá o agente não responde\./);
  // só promete resposta quando a corrente desta máquina tem uma reserva; diz qual
  assert.match(avisoSemConta(noLimite, "nuvem"), /até lá quem responde é a reserva \(nuvem\)\./);
  assert.match(avisoSemConta(noLimite, null), /até lá o agente não responde\./);
});

test("eventoTexto: quando · origem · de → para (motivo); sem conta livre e origens traduzidas", async () => {
  const { eventoTexto } = await import("../../dist/renderer/lib/contas-claude.js");
  const t = eventoTexto({ em: NOW / 1000, origem: "whatsapp", de: "Segunda", para: "Login padrão", motivo: "limite de uso", resets: null });
  assert.match(t, /^\d\d\/\d\d \d\d:\d\d · WhatsApp · Segunda → Login padrão \(limite de uso\)$/);
  assert.match(eventoTexto({ em: NOW / 1000, origem: "terminal", de: "A", para: null, motivo: "", resets: null }), /Terminal · A → nenhuma conta livre$/);
});

test("avisoLimiteNoChat: limite de uso vira o motivo em português; outros erros ficam como estão", () => {
  for (const code of ["model_limit", "conta_limite"]) {
    const a = avisoLimiteNoChat(code);
    assert.match(a.title, /limite de uso/); assert.match(a.text, /Não é falha do meu-bot/);
  }
  for (const code of [undefined, "auth", "cli_failed", "device_pending"]) assert.equal(avisoLimiteNoChat(code), null, String(code));
});

test("sairEConferir: o logout que não sai da conta vira erro e nada mais roda", async () => {
  // Deu certo: sai, e a releitura das contas é o resultado.
  const passos = [];
  let logada = true;
  const ok = await sairEConferir({ sair: async () => { passos.push("sair"); logada = false; }, aindaLogada: () => logada, conferir: async () => { passos.push("conferir"); return "contas" } });
  assert.equal(ok, "contas");
  assert.deepEqual(passos, ["sair", "conferir"]);

  // O logout rodou mas a conta continua logada: erro com frase para a pessoa, sem reler as contas.
  const falha = [];
  await assert.rejects(sairEConferir({ sair: async () => { falha.push("sair"); }, aindaLogada: () => true, conferir: async () => { falha.push("conferir"); return "contas"; } }), /não saiu da conta/);
  assert.deepEqual(falha, ["sair"]);

  // O próprio logout falhou (máquina fora do ar): o erro dele sobe como veio, e a releitura não roda.
  const caiu = [];
  await assert.rejects(sairEConferir({ sair: async () => { throw new Error("ssh: connection refused"); }, aindaLogada: () => true, conferir: async () => { caiu.push("conferir"); return "contas"; } }), /connection refused/);
  assert.deepEqual(caiu, []);
});

test("linhasDoRodizio: uma linha por conta do admin, pelo número, com o uso e o estado; nunca o texto que veio", () => {
  const S = NOW / 1000;
  const l = linhasDoRodizio([
    { n: 1, rotulo: "dono@empresa.com", email: "dono@empresa.com", estado: "esgotada", sessao: { pct: 12, resets: S + 4800 }, semanal: { pct: 98.4, resets: S + 3 * 86400 + 7200 }, ate: S + 600, atual: false },
    { n: 2, estado: "ok", sessao: { pct: 32, resets: S + 4800 }, semanal: { pct: 53, resets: null }, ate: null, atual: true },
    { n: 3, estado: "aviso", sessao: null, semanal: { pct: 91, resets: null } },
    { n: 4, estado: "bloqueada", sessao: { pct: 5, resets: null }, semanal: null },
    { n: 5, estado: "ok", sessao: null, semanal: null },
    { n: 6, estado: "coisa nova", sessao: { pct: 1, resets: null } },
  ], NOW);
  assert.deepEqual(l.map((x) => [x.nome, x.uso, x.estado, x.tone, x.atual]), [
    ["Conta 1", "Sessão 12% · 1h20m · Semanal 98% · 3d2h", "no limite · volta em 10min", "err", false],
    ["Conta 2", "Sessão 32% · 1h20m · Semanal 53%", "em uso", "ok", true],
    ["Conta 3", "Semanal 91%", "quase no limite", "warn", false],
    ["Conta 4", "", "fora do rodízio", "err", false],
    ["Conta 5", "", "pronta", "ok", false],
    ["Conta 6", "Sessão 1%", "pronta", "ok", false],
  ]);
  // A linha da lateral, curta: os dois percentuais ou, quando a conta não responde, o porquê.
  assert.deepEqual(l.map((x) => x.curta), [
    "Conta 1: no limite · volta em 10min",
    "Conta 2: semana 53% · sessão 32%",
    "Conta 3: semana 91%",
    "Conta 4: fora do rodízio",
    "Conta 5: sem leitura ainda",
    "Conta 6: sessão 1%",
  ]);
  assert.doesNotMatch(JSON.stringify(l), /@|empresa/);
});

test("linhasDoRodizio: dado fora do formato não vira linha (backend de antes, intermediário de antes)", () => {
  for (const fora of [null, undefined, "x", {}, 3]) assert.deepEqual(linhasDoRodizio(fora, NOW), []);
  assert.deepEqual(linhasDoRodizio([null, "x", { n: 0 }, { n: 1.5 }, { n: "2" }, { n: 100 }, { n: 7 }, { n: 7 }], NOW).map((x) => x.nome), ["Conta 7"], "número inválido ou repetido fica de fora");
  assert.equal(linhasDoRodizio(Array.from({ length: 30 }, (_, i) => ({ n: i + 1 })), NOW).length, 12);
  assert.deepEqual(linhasDoRodizio([{ n: 1, estado: "ok", sessao: { pct: 250, resets: null }, semanal: { pct: -4, resets: null } }], NOW)[0].uso, "Sessão 100% · Semanal 0%");
});
