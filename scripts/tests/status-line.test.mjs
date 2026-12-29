import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSegments, gruposDaLinha, pontosDoMedidor, timeUntil, ageText, thresholdToWarn, previewLine, segmentosPadrao, nivelDoPct, apertoQueCabe, APERTO_MAX, COLUNAS_DO_MEDIDOR, ESPACO_THRESHOLDS, LINHAS_DO_MEDIDOR } from "../../dist/renderer/lib/status-line.js";
import { lerMcps } from "../../dist/shared/mcps.js";
import { TUTORIAIS } from "../../dist/renderer/lib/tutoriais.js";
import { readFileSync } from "node:fs";

const NOW = 1_792_037_681_000; // 2026-10-15 ~01:14 BRT em ms
const account = { email: "m6@databutton.com.br", assento: "Premium", sessionPct: 37, weeklyPct: 37, sessionResets: 1_792_043_400, weeklyResets: 1_792_472_400, updated: 1_792_037_681, providers: [] };
const uso = { entrada: 120_300, saida: 4_100, cache: 12_200, turnos: 7, custoUsd: 0.2731 };
const tipos = (segs) => segs.map((s) => s.kind);
const achar = (segs, kind) => segs.find((s) => s.kind === kind);

test("timeUntil e ageText seguem o statusline.sh", () => {
  assert.equal(timeUntil(1_792_043_400, NOW), "1h35m");
  assert.equal(timeUntil(1_792_472_400, NOW), "5d0h");
  assert.equal(timeUntil(NOW / 1000 - 10, NOW), "agora", "a tela é em português: nada de \"now\"");
  assert.equal(ageText(1_792_037_681, NOW), "agora");
  assert.equal(ageText(1_792_037_681 - 720, NOW), "há 12 min");
  assert.equal(ageText(null, NOW), "");
});

test("segmentos para modelo Claude, na ordem dos grupos: modelo, contexto, uso, MCPs, limites e conta", () => {
  const segs = buildSegments({ model: "agente", ctx: { tokens: 3200, budget: 24000 }, turn: { ms: 6300, completion: 258 }, uso, account, nowMs: NOW });
  assert.deepEqual(tipos(segs), ["model", "ctx", "uso", "turn", "mcps", "session", "weekly", "age", "account"]);
  assert.deepEqual(segs.map((s) => s.grupo), ["modelo", "contexto", "uso", "uso", "mcps", "limites", "limites", "limites", "conta"]);
  assert.equal(achar(segs, "ctx").text, "Contexto: 13% · 3,2 mil / 24 mil");
  assert.equal(achar(segs, "uso").text, "Uso: 136,6 mil");
  assert.equal(achar(segs, "turn").text, "6,3 s · 41 t/s", "na linha, com vírgula; os tokens da resposta ficam na dica");
  assert.match(achar(segs, "turn").title, /6,3 s, 258 tokens de saída \(41 por segundo\)/);
  assert.equal(achar(segs, "session").text, "Sessão: 37% · 1h35m");
  assert.equal(achar(segs, "weekly").text, "Semanal: 37% · 5d0h");
  assert.equal(achar(segs, "account").text, "Premium");
  assert.ok(segs.every((s) => typeof s.title === "string" && s.title !== ""), "todo segmento tem dica: é ela que conta o detalhe que saiu da linha");
});

test("os segmentos com percentual trazem as partes que a janela desenha: nome, medidor, número, resto e a cor do aviso", () => {
  const segs = buildSegments({ model: "agente", ctx: { tokens: 3200, budget: 24000 }, turn: null, account: { ...account, sessionPct: 79.4, weeklyPct: 9, cota: { pct: 72, usadoKb: 720, limiteKb: 1000 } }, nowMs: NOW });
  const partes = (kind) => { const { rotulo, pct, resto, nivel, medidor } = segs.find((s) => s.kind === kind); return { rotulo, pct, resto, nivel, medidor }; };
  // O nome só existe onde o grupo tem mais de um segmento (Limites): em Contexto e Espaço o rótulo de cima já diz.
  assert.deepEqual(partes("ctx"), { rotulo: undefined, pct: 13, resto: "3,2 mil / 24 mil", nivel: undefined, medidor: COLUNAS_DO_MEDIDOR.contexto });
  assert.deepEqual(partes("session"), { rotulo: "Sessão", pct: 79, resto: "1h35m", nivel: undefined, medidor: COLUNAS_DO_MEDIDOR.limite });
  assert.deepEqual(partes("weekly"), { rotulo: "Semanal", pct: 9, resto: "5d0h", nivel: undefined, medidor: COLUNAS_DO_MEDIDOR.limite });
  assert.deepEqual(partes("espaco"), { rotulo: undefined, pct: 72, resto: undefined, nivel: undefined, medidor: undefined });
  assert.match(achar(segs, "session").title, /Limite de 5 horas do Claude: 79% usado, renova em 1h35m/);
  assert.match(achar(segs, "weekly").title, /Limite de 7 dias do Claude: 9% usado, renova em 5d0h/);
  // Sem a hora da renovação, o segmento fica sem o resto (e o texto sem o " · ").
  const semHora = buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, sessionResets: null }, nowMs: NOW }).find((s) => s.kind === "session");
  assert.equal(semHora.text, "Sessão: 37%"); assert.equal(semHora.resto, undefined);
  // Renovação que já passou: "agora", e não um tempo negativo.
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, sessionResets: NOW / 1000 - 10 }, nowMs: NOW }).find((s) => s.kind === "session").text, "Sessão: 37% · agora");
  // O limite fica âmbar a partir de 80% e vermelho a partir de 95%; isso não é o `tone`, que a vista simples usa para mostrar a linha.
  assert.deepEqual([0, 79, 80, 94, 95, 100].map(nivelDoPct), [undefined, undefined, "warn", "warn", "bad", "bad"]);
  const perto = buildSegments({ model: "agente", ctx: { tokens: 23_500, budget: 24_000 }, turn: null, account: { ...account, sessionPct: 96, weeklyPct: 81 }, nowMs: NOW });
  assert.equal(perto.find((s) => s.kind === "session").nivel, "bad"); assert.equal(perto.find((s) => s.kind === "weekly").nivel, "warn");
  assert.equal(perto.find((s) => s.kind === "session").tone, undefined);
  // O contexto nunca vira aviso: o app resume a conversa sozinho quando o orçamento enche, e 98% é o normal de conversa longa.
  assert.deepEqual([achar(perto, "ctx").pct, achar(perto, "ctx").nivel, achar(perto, "ctx").tone], [98, undefined, undefined]);
});

test("outro-motor não mostra conta nem limites do Claude; sem dado, os grupos da conversa ficam num traço com o motivo", () => {
  const segs = buildSegments({ model: "outro-motor", ctx: null, turn: null, account, nowMs: NOW });
  assert.deepEqual(tipos(segs), ["model", "ctx", "uso"]);
  assert.deepEqual(segs.slice(1).map((s) => [s.text, s.vazio, s.title]), [["—", true, "Aparece depois da primeira mensagem"], ["—", true, "Aparece depois da próxima resposta"]]);
  assert.deepEqual(tipos(buildSegments({ model: "agente", ctx: null, turn: null, account: null })), ["model", "ctx", "uso", "mcps"], "sem a conta do Claude, nada de Limites nem de Conta");
  // A linha não muda de forma quando o dado chega: o traço vira o valor, no mesmo lugar.
  assert.deepEqual(tipos(buildSegments({ model: "outro-motor", ctx: { tokens: 10, budget: 100 }, turn: null, uso, account: null })), ["model", "ctx", "uso"]);
});

test("uso da conversa: a soma dos tokens, o custo só onde a ficha do app pede, e a última resposta no rótulo", () => {
  const base = { model: "agente", ctx: null, turn: null, account: null, nowMs: NOW };
  const semCusto = achar(buildSegments({ ...base, uso }), "uso");
  assert.deepEqual([semCusto.valor, semCusto.extra, semCusto.text], ["136,6 mil", undefined, "Uso: 136,6 mil"]);
  assert.equal(semCusto.title, "Tokens desta conversa: 120,3 mil de entrada, 4,1 mil de saída e 12,2 mil de cache, em 7 respostas");
  const comCusto = achar(buildSegments({ ...base, uso, custo: true }), "uso");
  assert.deepEqual([comCusto.valor, comCusto.extra, comCusto.text], ["136,6 mil", "US$ 0,27", "Uso: 136,6 mil · US$ 0,27"]);
  assert.match(comCusto.title, /Custo estimado: US\$ 0,27$/);
  // Ficha que pede o custo, mas nenhum turno o informou (backend antigo): só os tokens.
  assert.equal(achar(buildSegments({ ...base, uso: { ...uso, custoUsd: 0 }, custo: true }), "uso").extra, undefined);
  assert.equal(achar(buildSegments({ ...base, uso: { entrada: 900, saida: 50, cache: 0, turnos: 1, custoUsd: 0 } }), "uso").title, "Tokens desta conversa: 900 de entrada e 50 de saída, em 1 resposta");
  // Respondeu e não informou o uso: o motivo do traço é outro, e a duração da resposta aparece assim mesmo.
  const mudo = buildSegments({ ...base, turn: { ms: 1500, completion: 0 } });
  assert.equal(achar(mudo, "uso").title, "Quem respondeu não informou quantos tokens gastou");
  assert.deepEqual([achar(mudo, "turn").text, achar(mudo, "turn").title], ["1,5 s", "Última resposta: 1,5 s"]);
  assert.equal(achar(buildSegments({ ...base, turn: { ms: 0, completion: 0 } }), "turn"), undefined, "turno sem duração não é resposta");
});

test("MCPs do agente: quantos estão ligados, o aviso só no que falhou, e na dica os nomes e o clique", () => {
  const base = { model: "agente", ctx: null, turn: null, account: null, nowMs: NOW };
  const mcps = (...lista) => achar(buildSegments({ ...base, mcps: lista.map(([nome, estado = "connected"]) => ({ nome, estado })) }), "mcps");
  const bem = mcps(["plugin:ssh-mcp:ssh"], ["perssua"], ["claude.ai Google Docs"]);
  assert.deepEqual([bem.text, bem.valor, bem.extra, bem.nivel, bem.vazio], ["MCPs: 3", "3", undefined, undefined, undefined]);
  assert.equal(bem.title, "Ligados: ssh, perssua e Google Docs. Clique para ver a lista", "sem o prefixo do plugin nem o dos conectores da conta");
  const umaFalha = mcps(["perssua"], ["claude.ai Notion", "failed"]);
  assert.deepEqual([umaFalha.text, umaFalha.valor, umaFalha.extra, umaFalha.nivel], ["MCPs: 1 · 1 falhou", "1", "1 falhou", "warn"]);
  assert.equal(umaFalha.title, "Falhou: Notion. Ligado: perssua. Clique para ver a lista");
  assert.equal(umaFalha.tone, undefined, "a vista simples só mostra a linha com `tone`, e um MCP com falha não é caso para isso");
  // O que pede atenção vem primeiro na dica. Falta de login e qualquer outro estado da CLI não contam como ligado nem como falha.
  const misto = mcps(["d"], ["e", "disabled"], ["c", "pending"], ["salvy", "needs-auth"], ["a", "failed"], ["b", "failed"]);
  assert.deepEqual([misto.valor, misto.extra], ["1", "2 falharam"]);
  assert.equal(misto.title, "Falharam: a e b. Pede login: salvy. Não ligou: c. Ligado: d. Desligado: e. Clique para ver a lista", "desligado pela pessoa não é o mesmo que não ligou");
  const semLogin = mcps(["salvy", "needs-auth"], ["searchata", "needs-auth"]);
  assert.deepEqual([semLogin.text, semLogin.nivel, semLogin.title], ["MCPs: 0", undefined, "Pedem login: salvy e searchata. Clique para ver a lista"]);
  // Zero é um dado; o traço é a falta dele, e o clique vai buscá-lo.
  assert.deepEqual([mcps().text, mcps().vazio, mcps().title], ["MCPs: 0", undefined, "Nenhum MCP. Clique para ver a lista"]);
  const semDado = (turn) => { const s = achar(buildSegments({ ...base, turn }), "mcps"); return [s.text, s.vazio, s.title]; };
  assert.deepEqual(semDado(null), ["—", true, "Clique para ver a lista"]);
  assert.deepEqual(semDado({ ms: 1500, completion: 40 }), ["—", true, "Quem respondeu não informou os MCPs. Clique para ver a lista"], "backend antigo");
  assert.equal(achar(buildSegments({ ...base, model: "outro-motor", mcps: [{ nome: "perssua", estado: "connected" }] }), "mcps"), undefined, "só quem fala pela CLI do Claude tem MCP");
});

test("lerMcps: só a lista combinada com o backend passa; sem ela, undefined (e não zero MCPs)", () => {
  assert.deepEqual(lerMcps([{ nome: "perssua", estado: "connected", extra: 1 }]), [{ nome: "perssua", estado: "connected" }]);
  assert.deepEqual(lerMcps([]), []);
  assert.deepEqual(lerMcps([null, 7, {}, { nome: "", estado: "failed" }, { nome: "sem estado" }, { nome: "b", estado: "failed" }]), [{ nome: "b", estado: "failed" }]);
  for (const v of [undefined, null, "perssua", 3, {}]) assert.equal(lerMcps(v), undefined);
});

test("conta: o plano na linha e o e-mail só na dica", () => {
  const conta = (a) => achar(buildSegments({ model: "agente", ctx: null, turn: null, account: a, nowMs: NOW }), "account");
  assert.deepEqual([conta(account).text, conta(account).title], ["Premium", "m6@databutton.com.br (Premium)"]);
  assert.deepEqual([conta({ ...account, assento: null }).text, conta({ ...account, assento: null }).title], ["Claude", "m6@databutton.com.br"], "plano desconhecido: diz de quem é a conta");
  assert.equal(conta({ ...account, email: null, assento: null }), undefined, "sem e-mail e sem plano não há o que dizer");
  assert.equal(conta({ ...account, email: null, assento: "chave" }).text, "Chave de API");
  const linha = buildSegments({ model: "agente", ctx: { tokens: 3200, budget: 24000 }, turn: { ms: 6300, completion: 258 }, uso, account, nowMs: NOW });
  assert.doesNotMatch(linha.map((s) => `${s.text} ${s.valor ?? ""} ${s.extra ?? ""} ${s.resto ?? ""}`).join(" | "), /@/, "nada do que a janela escreve na linha tem e-mail");
});

test("limites sem leitura ficam num traço; chave de API não tem o grupo", () => {
  const semLeitura = { ...account, sessionPct: null, weeklyPct: null, sessionResets: null, weeklyResets: null, updated: null };
  const segs = buildSegments({ model: "agente", ctx: null, turn: null, account: semLeitura, nowMs: NOW });
  assert.deepEqual(tipos(segs), ["model", "ctx", "uso", "mcps", "limites", "account"]);
  assert.deepEqual([achar(segs, "limites").text, achar(segs, "limites").vazio, achar(segs, "limites").grupo], ["—", true, "limites"]);
  assert.match(achar(segs, "limites").title, /depois que o Claude responder/);
  assert.deepEqual(tipos(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...semLeitura, email: null, assento: "chave" }, nowMs: NOW })), ["model", "ctx", "uso", "mcps", "account"]);
  // Só um dos dois chegou: ele aparece, sem traço para o outro.
  assert.deepEqual(tipos(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, weeklyPct: null }, nowMs: NOW })), ["model", "ctx", "uso", "mcps", "session", "age", "account"]);
});

test("grupos da linha: rótulo em cima, a última resposta e a idade como acessório do rótulo", () => {
  const segs = buildSegments({ model: "agente", ctx: { tokens: 3200, budget: 24000 }, turn: { ms: 6300, completion: 258 }, uso, account: { ...account, cota: { pct: 72, usadoKb: 720, limiteKb: 1000 } }, nowMs: NOW + 12 * 60_000 });
  const grupos = gruposDaLinha(segs);
  assert.deepEqual(grupos.map((g) => [g.chave, g.rotulo, g.acessorio?.kind, g.itens.map((s) => s.kind)]), [
    ["modelo", "Modelo", undefined, ["model"]],
    ["contexto", "Contexto", undefined, ["ctx"]],
    ["uso", "Uso", "turn", ["uso"]],
    ["mcps", "MCPs", undefined, ["mcps"]],
    ["limites", "Limites", "age", ["session", "weekly"]],
    ["conta", "Conta", undefined, ["account"]],
    ["espaco", "Espaço", undefined, ["espaco"]],
  ]);
  assert.equal(grupos[4].acessorio.text, "há 12 min");
  assert.deepEqual(gruposDaLinha([]), []);
  assert.deepEqual(gruposDaLinha([{ kind: "age", grupo: "limites", text: "agora" }]), [], "acessório sem valor embaixo não vira grupo");
});

test("medidor pontilhado: enche ponto a ponto, coluna por coluna, e qualquer uso acende um ponto", () => {
  assert.equal(LINHAS_DO_MEDIDOR, 4);
  const p = (pct, colunas) => { const { cheias, resto } = pontosDoMedidor(pct, colunas); return [cheias, resto]; };
  assert.deepEqual(p(0, 20), [0, 0]); assert.deepEqual(p(-3, 20), [0, 0]);
  assert.deepEqual(p(0.2, 20), [0, 1], "pouco não é nada");
  assert.deepEqual(p(13, 20), [2, 2], "13% de 80 pontos são 10: duas colunas e dois pontos");
  assert.deepEqual(p(50, 20), [10, 0]); assert.deepEqual(p(100, 20), [20, 0]);
  assert.deepEqual(p(250, 20), [20, 0], "o contexto passa de 100%: o medidor só enche");
  assert.deepEqual(p(37, 10), [3, 3]); assert.deepEqual(p(99, 10), [10, 0]); assert.deepEqual(p(96, 10), [9, 2]);
});

test("thresholdToWarn avisa 80, 90 e 95 uma vez cada, na ordem", () => {
  assert.equal(thresholdToWarn(79, 0), null);
  assert.equal(thresholdToWarn(82, 0), 80);
  assert.equal(thresholdToWarn(82, 80), null);
  assert.equal(thresholdToWarn(96, 80), 95);
  assert.equal(thresholdToWarn(null, 0), null);
});

test("segmentos escolhidos filtram a linha (o uso, os MCPs e a idade dos limites ficam); prévia acompanha", () => {
  const base = { model: "agente", ctx: { tokens: 1000, budget: 24000 }, turn: { ms: 1500, completion: 300 }, uso, account, nowMs: NOW };
  const all = buildSegments(base).map((s) => s.kind);
  assert.deepEqual(all, ["model", "ctx", "uso", "turn", "mcps", "session", "weekly", "age", "account"]);
  const some = buildSegments({ ...base, segments: { model: true, ctx: false, account: false, session: true, weekly: false } }).map((s) => s.kind);
  assert.deepEqual(some, ["model", "uso", "turn", "mcps", "session", "age"]);
  // Os dois limites desligados: o grupo some inteiro, sem idade solta nem traço.
  assert.deepEqual(tipos(buildSegments({ ...base, segments: { model: true, ctx: true, account: true, session: false, weekly: false } })), ["model", "ctx", "uso", "turn", "mcps", "account"]);
  assert.equal(previewLine(null), "Opus 4.8 | Ctx: 12% · 24.0k/200.0k | Premium | Sessão: 57% · 1h4m | Semanal: 12% · 3d | Espaço: 72%");
  assert.equal(previewLine({ model: true, ctx: false, account: false, session: false, weekly: true, espaco: false }), "Opus 4.8 | Semanal: 12% · 3d");
});

test("sem escolha gravada: a linha mostra tudo; no app da ficha semSessaoNaLinha, dos limites só o Semanal", () => {
  const linha = (segments) => tipos(buildSegments({ model: "agente", ctx: { tokens: 1000, budget: 24000 }, turn: null, uso, account, nowMs: NOW, segments }));
  assert.deepEqual(linha(segmentosPadrao(false)), linha(null), "no meu-bot, nunca ter escolhido continua sendo tudo ligado");
  assert.deepEqual(linha(segmentosPadrao(true)), linha(null).filter((k) => k !== "session"));
  const limites = gruposDaLinha(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, sessionPct: 97 }, nowMs: NOW, segments: segmentosPadrao(true) })).find((g) => g.chave === "limites");
  assert.deepEqual([limites.itens.map((s) => s.text), limites.acessorio.text], [["Semanal: 37% · 5d0h"], "agora"], "a idade da leitura fica");
  // A linha e o guia "Escolher o que aparece" partem do mesmo padrão, e a escolha gravada vem antes dele.
  const ler = (f) => readFileSync(new URL(`../../src/renderer/${f}`, import.meta.url), "utf8");
  assert.match(ler("renderer.ts"), /segments: statusLineSegs \?\? account\?\.segments \?\? segmentosPadrao\(caps\.semSessaoNaLinha\),/);
  assert.match(ler("tutoriais/guia-secoes.ts"), /ctx\.statusLineSegs \?\? segmentosPadrao\(ctx\.caps\.semSessaoNaLinha\);/);
  // O tutorial é o mesmo nos dois apps: no meu-bot continua prometendo os dois limites; no app sem a Sessão, não a promete.
  const passo = TUTORIAIS.find((t) => t.id === "statusline").steps.find((s) => s.id === "limites");
  assert.match(passo.text, /mostra Sessão e Semanal,/);
  assert.doesNotMatch(passo.textoSemSessao, /Sessão/);
  const guia = ler("tutoriais/tutoriais.ts");
  assert.match(guia, /\(ctx\.caps\.semSessaoNaLinha \? step\.textoSemSessao : undefined\) \?\? step\.text/);
  assert.match(guia, /ctx\.caps\.semSessaoNaLinha \? "os limites da sua conta" : "Sessão e Semanal"\} aparecem ali/);
});

test("modelo: o nome que o backend informa vence o modo (Opus 5.5 durante o limite); grok e backend antigo mostram o modo", () => {
  const base = { email: null, assento: null, sessionPct: null, weeklyPct: null, sessionResets: null, weeklyResets: null, updated: null, providers: [] };
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...base, modelName: "Opus 5.5" } })[0].text, "Opus 5.5");
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...base, modelName: null } })[0].text, "agente");
  assert.equal(buildSegments({ model: "outro-motor", ctx: null, turn: null, account: { ...base, modelName: "Opus 5.5" } })[0].text, "outro-motor");
});

test("espaço da conta (cota de disco): segmento de qualquer modelo, amarelo a 80 e vermelho a 95; desligável; aviso em 80/95", () => {
  const cota = { usadoKb: 3_383_566, limiteKb: 4_126_300, hardKb: 4_538_930, pct: 82, nivel: "perto", grace: null, itens: [], em: "2026-10-30T20:00:00Z" };
  const segs = buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, cota }, nowMs: NOW });
  const e = segs.find((s) => s.kind === "espaco");
  assert.deepEqual([e.text, e.tone], ["Espaço: 82%", "warn"]); assert.match(e.title, /3,2 GB de 3,9 GB/);
  assert.equal(buildSegments({ model: "outro-motor", ctx: null, turn: null, account: { ...account, cota }, nowMs: NOW }).map((s) => s.kind).join(), "model,ctx,uso,espaco", "é da máquina, não do Claude");
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, cota: { ...cota, pct: 96 } }, nowMs: NOW }).find((s) => s.kind === "espaco").tone, "bad");
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, cota: { ...cota, pct: 40 } }, nowMs: NOW }).find((s) => s.kind === "espaco").tone, undefined);
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, cota }, nowMs: NOW, segments: { model: true, ctx: true, account: true, session: true, weekly: true, espaco: false } }).some((s) => s.kind === "espaco"), false);
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, cota: null }, nowMs: NOW }).some((s) => s.kind === "espaco"), false, "sem cota, sem segmento");
  assert.deepEqual([...ESPACO_THRESHOLDS], [80, 95]);
  assert.equal(thresholdToWarn(82, 0, ESPACO_THRESHOLDS), 80); assert.equal(thresholdToWarn(96, 80, ESPACO_THRESHOLDS), 95); assert.equal(thresholdToWarn(90, 80, ESPACO_THRESHOLDS), null);
});

test("Claude Code Global: a conta é do admin, então a linha diz qual conta do rodízio respondeu e nunca o e-mail", () => {
  const global = { ...account, assento: "global", contaDoGlobal: "Conta 2" };
  const conta = (a) => buildSegments({ model: "agente", ctx: null, turn: null, account: a, nowMs: NOW }).find((s) => s.kind === "account");
  assert.equal(conta(global).text, "Claude Code Global · Conta 2");
  assert.equal(conta({ ...global, contaDoGlobal: null }).text, "Claude Code Global", "intermediário de antes: sem o número");
  assert.equal(conta({ ...global, contaDoGlobal: undefined, email: null }).text, "Claude Code Global");
  const todos = buildSegments({ model: "agente", ctx: null, turn: null, account: global, nowMs: NOW });
  assert.doesNotMatch(todos.map((s) => `${s.text} ${s.title ?? ""}`).join(" | "), /@/, "nem o e-mail que um backend de antes ainda manda");
  assert.deepEqual(todos.map((s) => s.kind), ["model", "ctx", "uso", "mcps", "session", "weekly", "age", "account"], "os limites seguem aparecendo");
});

test("linha de uso estreita: sobe um degrau de aperto de cada vez até caber, e cada degrau tem a sua regra no CSS", async () => {
  const vistos = [];
  assert.equal(apertoQueCabe((n) => { vistos.push(n); return false; }), 0, "cabe: nada sai");
  assert.equal(apertoQueCabe((n) => n < 3), 3, "para no primeiro degrau em que cabe");
  assert.equal(apertoQueCabe(() => true), APERTO_MAX, "nunca coube: fica no último, sem laço infinito");
  assert.deepEqual(vistos, [0], "mede o estado sem aperto antes de tirar qualquer coisa");
  const { readFile } = await import("node:fs/promises");
  const css = await readFile(new URL("../../src/renderer/style.css", import.meta.url), "utf8");
  for (let i = 1; i <= APERTO_MAX; i += 1) assert.match(css, new RegExp(`\\.ctx-line\\.aperto-${i}\\b`), `degrau ${i} sem regra`);
  assert.equal(APERTO_MAX, 8);
  assert.doesNotMatch(css, /\.ctx-line\.aperto-\d\d/, "degrau no CSS que a tela nunca aplica");
  assert.doesNotMatch(css, /@media \((?:max|min)-width[^{]*\{\s*\.ctx-line/, "a linha tem a largura da conversa, não a da janela: nada de @media");
  // A ordem é a da importância: a última resposta, a conta, os prazos, o uso, os medidores, a folga entre os grupos (que
  // em 360 px salva o percentual do contexto), os MCPs, que são o caminho para a lista deles, e por fim o contexto; o
  // modelo e os percentuais dos limites, nunca.
  const degrau = (sel) => Number(css.match(new RegExp(`\\.ctx-line\\.aperto-(\\d) ${sel}`))[1]);
  const ordem = ["\\.seg-turn", "\\.grp-conta", "\\.seg-age", "\\.grp-uso", "\\.seg-medidor", "\\{ --grp-folga", "\\.grp-mcps \\{", "\\.grp-contexto"].map(degrau);
  assert.deepEqual(ordem, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.match(css, /\.ctx-line \.grp-val \{[^}]*gap: var\(--grp-folga\);/, "Sessão e Semanal também se aproximam: em 360 px, o negrito de um limite em aviso tirava o contexto");
  assert.doesNotMatch(css, /\.ctx-line\.aperto-\d[^{]*\.(seg-(pct|model|session|weekly)|grp-(modelo|limites))\b/, "modelo e percentuais ficam até o fim");
  // Espaço em aviso é o que a vista simples mostra: o último degrau só tira o que não está em aviso.
  assert.match(css, /\.ctx-line\.aperto-6 \.grp-espaco:not\(:has\(\.seg-warn, \.seg-bad\)\)[^}]*\{ display: none; \}/);
  // Apertado, dos MCPs ficam a tomada e o número: o "1 falhou" sai, e quem diz que há falha é a cor da tomada. Com falha ou
  // sem, o grupo sai antes do contexto: uma falha que não passa não pode deixar o celular sem ele.
  assert.match(css, /\.ctx-line\.aperto-6 \.seg-mcps \.seg-extra \{ display: none; \}/);
  assert.match(css, /\.ctx-line \.seg-mcps svg \{[^}]*color: var\(--seg-cor, var\(--muted\)\)/);
  assert.doesNotMatch(css, /\.ctx-line\.aperto-\d[^{]*\.seg-mcps (svg|\.seg-valor)/, "a tomada e o número ficam enquanto o grupo estiver na linha");
  assert.match(css, /body\.simples:not\(\.admin-mode\) \.ctx-line:not\(:has\(\.seg-warn, \.seg-bad\)\)/);
  const renderer = await readFile(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8");
  assert.match(renderer, /new ResizeObserver\(\(\) => apertarLinhaDeUso\(\)\)\.observe\(ctxLine\)/, "reajusta quando a conversa muda de largura");
});

test("linha de uso limpa: sem cor própria, medidor do tamanho que a conta do renderer espera, traço que não depende de quem ficou", async () => {
  const { readFile } = await import("node:fs/promises");
  const ler = (arquivo) => readFile(new URL(`../../src/renderer/${arquivo}`, import.meta.url), "utf8");
  const css = await ler("style.css"), tokens = await ler("tokens.css"), renderer = await ler("renderer.ts"), desenho = await ler("conversa/linha-de-uso.ts");
  const regras = css.split("\n").filter((l) => /\.ctx-line\b/.test(l)).join("\n");
  // A cor do modo fica na aba; na linha a cor só existe como aviso (--warn, --bad).
  assert.doesNotMatch(regras, /--hue|hsl\(|--seg-(ctx|weekly|model)\b|--accent-suave/);
  assert.doesNotMatch(tokens, /--seg-(ctx|weekly|model)\b/, "os tokens de cor dos segmentos saíram com as barras coloridas");
  assert.doesNotMatch(desenho, /matizDoModelo|--hue|seg-barra/, "a linha não recebe mais o matiz do modo nem a barra cheia");
  assert.match(renderer, /const nodes = gruposDaLinha\(segs\)\.map\(noDoGrupo\);/);
  assert.match(regras, /\.ctx-line \.seg\.nivel-warn, \.ctx-line \.seg-warn \{ --seg-cor: var\(--warn\); \}/);
  assert.match(regras, /\.ctx-line \.seg\.nivel-bad, \.ctx-line \.seg-bad \{ --seg-cor: var\(--bad\); \}/);
  // O medidor: as linhas do CSS são as da conta, e o renderer só passa números.
  assert.match(css, new RegExp(`--m-lin: ${LINHAS_DO_MEDIDOR};`));
  assert.match(desenho, /\["--m-col", s\.medidor\], \["--m-cheias", cheias\], \["--m-resto", resto\]/);
  // O traço entre grupos mora na folga à esquerda de cada grupo, e a linha corta o que sai dela: grupo escondido no
  // meio ou no começo não deixa traço sobrando.
  assert.match(css, /\.ctx-line \.grp::before \{[^}]*left: calc\(-1 \* var\(--grp-folga\) - 1px\)/);
  assert.match(css, /\.ctx-line \{[^}]*gap: calc\(2 \* var\(--grp-folga\) \+ 1px\);[^}]*overflow: hidden;/);
  // Gravando, a conta inteira sai do vídeo (o e-mail mora na dica dela).
  assert.match(css, /body\.gravando \.ctx-line \.grp-conta \{ display: none; \}/);
});
