import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SCRIPT = resolve("backend-colima/statusline.sh");
/** O que o Claude Code manda no stdin, com os três percentuais à escolha (contexto, sessão de 5 h, semana). */
const entrada = (ctx, sessao, semanal) => JSON.stringify({ model: { display_name: "Opus 4.8" }, context_window: { used_percentage: ctx, context_window_size: 200000, current_usage: { input_tokens: ctx * 2000 } },
  rate_limits: { five_hour: { used_percentage: sessao, resets_at: Math.floor(Date.now() / 1000) + 3840 }, seven_day: { used_percentage: semanal, resets_at: Math.floor(Date.now() / 1000) + 3 * 86400 } } });
const INPUT = entrada(12, 57, 12);
const strip = (s) => s.replace(/\u001b\[[0-9;]*m/g, "");

/** HOME temporário com perfil em cache (quente) e um `curl` falso que marca se foi chamado. */
function home() {
  const h = mkdtempSync(join(tmpdir(), "mb-sl-"));
  mkdirSync(join(h, ".cache", "claude-statusline"), { recursive: true }); mkdirSync(join(h, ".claude"), { recursive: true }); mkdirSync(join(h, "bin"));
  writeFileSync(join(h, ".cache", "claude-statusline", "profile.json"), JSON.stringify({ email: "voce@exemplo.com", assento: "Premium" }));
  writeFileSync(join(h, "bin", "curl"), `#!/bin/sh\ntouch "${h}/curl-chamado"\nexit 1\n`); chmodSync(join(h, "bin", "curl"), 0o755);
  return h;
}
/** A saída como o terminal a recebe, com as sequências de cor. */
const cru = (h, input = INPUT, extra = {}) => spawnSync("bash", [SCRIPT], { input, encoding: "utf8", env: { HOME: h, PATH: `${h}/bin:/usr/bin:/bin`, COLUMNS: "300", LANG: "pt_BR.UTF-8", ...extra } }).stdout;
const run = (h, extra = {}) => strip(cru(h, INPUT, extra));

test("statusline.sh: monta Modelo | Ctx | Conta | Sessão | Semanal e usa o cache de perfil (sem curl)", () => {
  const h = home();
  const out = run(h);
  assert.match(out, /Opus 4\.8/); assert.match(out, /Ctx: 12% · 24\.0k\/200\.0k/); assert.match(out, / \| Premium \| /);
  assert.match(out, /Sessão: 57%/); assert.match(out, /Semanal: 12%/);
  assert.ok(out.indexOf("Opus") < out.indexOf("Ctx") && out.indexOf("Ctx") < out.indexOf("Premium") && out.indexOf("Premium") < out.indexOf("Sessão") && out.indexOf("Sessão") < out.indexOf("Semanal"), "ordem");
  assert.doesNotMatch(out, /voce@exemplo|@/, "a conta mostra só o plano: o e-mail não vai para a barra");
  assert.ok(!existsSync(join(h, "curl-chamado")), "com cache quente o script não chama a API (correção do stat no Linux)");
  // o bloco meu-bot gravou os limites para o backend
  assert.match(spawnSync("cat", [join(h, ".cache", "claude-statusline", "ratelimits.json")], { encoding: "utf8" }).stdout, /"weekly_pct": *12/);
});

test("statusline.sh: statusline-segments.json liga/desliga segmentos; sem Conta nem vai à API", () => {
  const h = home();
  writeFileSync(join(h, ".claude", "statusline-segments.json"), JSON.stringify({ account: false, weekly: false }));
  const out = run(h);
  assert.match(out, /Opus 4\.8/); assert.match(out, /Ctx: 12%/); assert.match(out, /Sessão: 57%/);
  assert.doesNotMatch(out, /Premium/); assert.doesNotMatch(out, /Semanal/);
  const h2 = home();
  writeFileSync(join(h2, ".claude", "statusline-segments.json"), JSON.stringify({ model: false, ctx: false }));
  const out2 = run(h2);
  assert.doesNotMatch(out2, /Opus|Ctx:/); assert.match(out2, /^Premium \| Sessão: 57%/);
});

test("statusline.sh: perfil em cache sem o plano ainda mostra a conta, sem o e-mail", () => {
  const h = home();
  writeFileSync(join(h, ".cache", "claude-statusline", "profile.json"), JSON.stringify({ email: "voce@exemplo.com" }));
  const out = run(h);
  assert.match(out, / \| Claude \| /); assert.doesNotMatch(out, /@/);
  assert.ok(!existsSync(join(h, "curl-chamado")), "o e-mail em cache basta: não vai à API");
});

test("statusline.sh: sem cor própria; amarelo a partir de 80% e vermelho a partir de 95%, só no segmento que passou", () => {
  const h = home();
  const COR = /\u001b\[/g;
  const AMARELO = "\u001b[0;33m", VERMELHO = "\u001b[0;31m", FIM = "\u001b[0m";
  // Uso comum: nenhuma sequência de cor, a linha sai na cor do terminal.
  const calmo = cru(h, entrada(30, 57, 12));
  assert.doesNotMatch(calmo, COR, "abaixo de 80% não há cor nenhuma");
  assert.match(calmo, /^Opus 4\.8 \| Ctx: 30% · 60\.0k\/200\.0k \| Premium \| Sessão: 57% · [^|]+ \| Semanal: 12% · \S+$/);
  // Só o contexto passou de 80%: só ele ganha cor (uma abertura e um fecho).
  const ctx = cru(h, entrada(85, 57, 12));
  assert.ok(ctx.includes(`${AMARELO}Ctx: 85% · 170.0k/200.0k${FIM}`), ctx);
  assert.equal(ctx.match(COR).length, 2, "o modelo, a conta e os limites abaixo de 80% continuam sem cor");
  // Os limiares exatos: 80 já é amarelo e 95 já é vermelho; 79 e 94 ficam um degrau abaixo.
  const limites = cru(h, entrada(79, 80, 95));
  assert.match(limites, /\| Ctx: 79% /, "79% ainda não avisa");
  assert.ok(limites.includes(`${AMARELO}Sessão: 80%`), limites); assert.ok(limites.includes(`${VERMELHO}Semanal: 95%`), limites);
  assert.equal(limites.match(COR).length, 4);
  const beira = cru(h, entrada(95, 79, 94));
  assert.ok(beira.includes(`${VERMELHO}Ctx: 95%`), beira); assert.match(beira, /\| Sessão: 79% /); assert.ok(beira.includes(`${AMARELO}Semanal: 94%`), beira);
  // O texto sem as sequências é o mesmo com e sem aviso: a quebra de linha conta por ele.
  assert.match(strip(limites), /^Opus 4\.8 \| Ctx: 79% · 158\.0k\/200\.0k \| Premium \| Sessão: 80% · [^|]+ \| Semanal: 95% · \S+$/);
  // As cores fixas de antes (modelo e conta amarelos, Ctx e Sessão ciano, Semanal magenta) saíram do script.
  const fonte = readFileSync(SCRIPT, "utf8");
  assert.doesNotMatch(fonte, /0;3[2456]m/, "sem verde, azul, magenta nem ciano");
  assert.equal(fonte.match(/\\033\[0;3[0-9]m/g).length, 2, "as duas cores que sobram são as do aviso (com_aviso)");
});

test("statusline.sh: com MEU_BOT_STATUSLINE_TEST=1 mostra a linha mas não grava limites no cache", () => {
  const h = home();
  const out = run(h, { MEU_BOT_STATUSLINE_TEST: "1" });
  assert.match(out, /Sessão: 57%/);
  assert.ok(!existsSync(join(h, ".cache", "claude-statusline", "ratelimits.json")), "o teste do tutorial não pode contaminar o cache real");
});
