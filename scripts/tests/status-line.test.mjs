import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSegments, fmtK, timeUntil, ageText, thresholdToWarn, previewLine, nivelDoPct, apertoQueCabe, APERTO_MAX, ESPACO_THRESHOLDS } from "../../dist/renderer/lib/status-line.js";

const NOW = 1_792_037_681_000; // 2026-10-15 ~01:14 BRT em ms
const account = { email: "m6@databutton.com.br", assento: "Premium", sessionPct: 37, weeklyPct: 37, sessionResets: 1_792_043_400, weeklyResets: 1_792_472_400, updated: 1_792_037_681, providers: [] };

test("fmtK, timeUntil e ageText seguem o statusline.sh", () => {
  assert.equal(fmtK(950), "950"); assert.equal(fmtK(3200), "3.2k"); assert.equal(fmtK(2_500_000), "2.5M");
  assert.equal(timeUntil(1_792_043_400, NOW), "1h35m");
  assert.equal(timeUntil(1_792_472_400, NOW), "5d0h");
  assert.equal(timeUntil(NOW / 1000 - 10, NOW), "agora", "a tela é em português: nada de \"now\"");
  assert.equal(ageText(1_792_037_681, NOW), "agora");
  assert.equal(ageText(1_792_037_681 - 720, NOW), "há 12 min");
  assert.equal(ageText(null, NOW), "");
});

test("segmentos para modelo Claude: modelo, ctx, turno, conta, sessão, semanal, idade", () => {
  const segs = buildSegments({ model: "agente", ctx: { tokens: 3200, budget: 24000 }, turn: { ms: 6300, completion: 258 }, account, nowMs: NOW });
  assert.deepEqual(segs.map((s) => s.kind), ["model", "ctx", "turn", "account", "session", "weekly", "age"]);
  assert.equal(segs[1].text, "Ctx: 13% · 3.2k/24.0k");
  assert.equal(segs[2].text, "6.3 s · 258 tok · 41 t/s");
  assert.equal(segs[3].text, "m6@databutton.com.br (Premium)");
  assert.equal(segs[4].text, "Sessão: 37% · 1h35m");
  assert.equal(segs[5].text, "Semanal: 37% · 5d0h");
});

test("os segmentos com percentual trazem as partes que a janela desenha: rótulo, número, resto e a cor da barra", () => {
  const segs = buildSegments({ model: "agente", ctx: { tokens: 3200, budget: 24000 }, turn: null, account: { ...account, sessionPct: 79.4, weeklyPct: 9, cota: { pct: 72, usadoKb: 720, limiteKb: 1000 } }, nowMs: NOW });
  const partes = (kind) => { const { rotulo, pct, resto, nivel } = segs.find((s) => s.kind === kind); return { rotulo, pct, resto, nivel }; };
  assert.deepEqual(partes("ctx"), { rotulo: "Ctx", pct: 13, resto: "3.2k/24.0k", nivel: undefined });
  assert.deepEqual(partes("session"), { rotulo: "Sessão", pct: 79, resto: "1h35m", nivel: undefined });
  assert.deepEqual(partes("weekly"), { rotulo: "Semanal", pct: 9, resto: "5d0h", nivel: undefined });
  assert.deepEqual(partes("espaco"), { rotulo: "Espaço", pct: 72, resto: undefined, nivel: undefined });
  // Sem a hora da renovação, o segmento fica sem o resto (e o texto sem o " · ").
  const semHora = buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, sessionResets: null }, nowMs: NOW }).find((s) => s.kind === "session");
  assert.equal(semHora.text, "Sessão: 37%"); assert.equal(semHora.resto, undefined);
  // Renovação que já passou: "agora", e não um tempo negativo.
  assert.equal(buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, sessionResets: NOW / 1000 - 10 }, nowMs: NOW }).find((s) => s.kind === "session").text, "Sessão: 37% · agora");
  // A barra fica âmbar a partir de 80% e vermelha a partir de 95%; isso não é o `tone`, que a vista simples usa para mostrar a linha.
  assert.deepEqual([0, 79, 80, 94, 95, 100].map(nivelDoPct), [undefined, undefined, "warn", "warn", "bad", "bad"]);
  const perto = buildSegments({ model: "agente", ctx: null, turn: null, account: { ...account, sessionPct: 96, weeklyPct: 81 }, nowMs: NOW });
  assert.equal(perto.find((s) => s.kind === "session").nivel, "bad"); assert.equal(perto.find((s) => s.kind === "weekly").nivel, "warn");
  assert.equal(perto.find((s) => s.kind === "session").tone, undefined);
});

test("outro-motor não mostra conta nem limites do Claude; sem dados, só o modelo", () => {
  const segs = buildSegments({ model: "outro-motor", ctx: null, turn: null, account, nowMs: NOW });
  assert.deepEqual(segs.map((s) => s.kind), ["model"]);
  assert.deepEqual(buildSegments({ model: "agente", ctx: null, turn: null, account: null }).map((s) => s.kind), ["model"]);
});

test("thresholdToWarn avisa 80, 90 e 95 uma vez cada, na ordem", () => {
  assert.equal(thresholdToWarn(79, 0), null);
  assert.equal(thresholdToWarn(82, 0), 80);
  assert.equal(thresholdToWarn(82, 80), null);
  assert.equal(thresholdToWarn(96, 80), 95);
  assert.equal(thresholdToWarn(null, 0), null);
});

test("segmentos escolhidos filtram o rodapé (turno e idade ficam); prévia acompanha", () => {
  const base = { model: "agente", ctx: { tokens: 1000, budget: 24000 }, turn: { ms: 1500, completion: 300 }, account, nowMs: NOW };
  const all = buildSegments(base).map((s) => s.kind);
  assert.deepEqual(all, ["model", "ctx", "turn", "account", "session", "weekly", "age"]);
  const some = buildSegments({ ...base, segments: { model: true, ctx: false, account: false, session: true, weekly: false } }).map((s) => s.kind);
  assert.deepEqual(some, ["model", "turn", "session", "age"]);
  assert.equal(previewLine(null), "Opus 4.8 | Ctx: 12% · 24.0k/200.0k | você@exemplo.com (Premium) | Sessão: 57% · 1h4m | Semanal: 12% · 3d | Espaço: 72%");
  assert.equal(previewLine({ model: true, ctx: false, account: false, session: false, weekly: true, espaco: false }), "Opus 4.8 | Semanal: 12% · 3d");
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
  assert.equal(buildSegments({ model: "outro-motor", ctx: null, turn: null, account: { ...account, cota }, nowMs: NOW }).map((s) => s.kind).join(), "model,espaco", "é da máquina, não do Claude");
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
  assert.deepEqual(todos.map((s) => s.kind), ["model", "account", "session", "weekly", "age"], "os limites seguem aparecendo");
  // Conta própria: como sempre.
  assert.equal(conta(account).text, "m6@databutton.com.br (Premium)");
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
  assert.doesNotMatch(css, /\.ctx-line\.aperto-7\b/, "degrau no CSS que a tela nunca aplica");
  assert.doesNotMatch(css, /@media \((?:max|min)-width[^{]*\{\s*\.ctx-line/, "a linha tem a largura da conversa, não a da janela: nada de @media");
  // A ordem é a da importância: a conta sai antes dos prazos, o contexto antes das barras, e os percentuais nunca.
  const degrau = (sel) => Number(css.match(new RegExp(`\\.ctx-line\\.aperto-(\\d) ${sel}`))[1]);
  assert.ok(degrau("\\.seg-turn") < degrau("\\.seg-account") && degrau("\\.seg-account") < degrau("\\.seg-age") && degrau("\\.seg-ctx \\{") > degrau("\\.seg-age") && degrau("\\.seg-barra") > degrau("\\.seg-ctx \\{"));
  assert.doesNotMatch(css, /\.ctx-line\.aperto-\d[^{]*\.seg-(pct|model|session|weekly)\b/, "pílula e percentuais ficam até o fim");
  const renderer = await readFile(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8");
  assert.match(renderer, /new ResizeObserver\(\(\) => apertarLinhaDeUso\(\)\)\.observe\(ctxLine\)/, "reajusta quando a conversa muda de largura");
});
