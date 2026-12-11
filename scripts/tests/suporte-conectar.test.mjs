// Os atalhos de quem dá suporte (scripts/suporte-conectar.mjs e suporte-ponte.sh): argumentos conferidos e a escolha
// do acesso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { acessoMaisRecente, lerArgumentos } from "../suporte-conectar.mjs";

const scripts = join(dirname(fileURLToPath(import.meta.url)), "..");

test("argumentos: e-mail e host do ssh no formato; nada que vire opção do ssh ou pedaço de SQL", () => {
  assert.deepEqual(lerArgumentos(["--email", "Ana@Exemplo.com", "--ssh", "meu-root", "--d1"]), { email: "ana@exemplo.com", ssh: "meu-root", local: null, d1: true, staging: false });
  assert.equal(lerArgumentos(["--email", "a@b.c", "--ssh", "h", "--local", "47000", "--staging"]).local, 47000);
  for (const argv of [[], ["--email", "a@b.c"], ["--ssh", "h"], ["--email", "sem-arroba", "--ssh", "h"], ["--email", "a'--@b.c", "--ssh", "h"], ["--email", "a@b.c", "--ssh", "-oProxyCommand=x"], ["--email", "a@b.c", "--ssh", "h h"]])
    assert.match(lerArgumentos(argv).erro, /^uso:/, JSON.stringify(argv));
  for (const local of ["80", "abc", "70000"]) assert.match(lerArgumentos(["--email", "a@b.c", "--ssh", "h", "--local", local]).erro, /--local/, local);
});

test("acesso: o aberto por último entre os que valem; vencido e fora do formato ficam de fora", () => {
  const agora = Date.parse("2026-12-11T18:00:00Z");
  const t = "t".repeat(43);
  const a = (abertoEm, extra = {}) => ({ app: "meu-bot-compartilhado", maquina: "box-c1", porta: 47123, token: t, abertoEm, expiraEm: "2026-12-11T19:00:00.000Z", ...extra });
  assert.equal(acessoMaisRecente([a("2026-12-11T17:00:00.000Z"), a("2026-12-11T17:30:00.000Z", { porta: 47124 })], agora).porta, 47124);
  assert.equal(acessoMaisRecente([a("2026-12-11T17:30:00.000Z", { expiraEm: "2026-12-11T17:59:00.000Z" })], agora), null);
  for (const ruim of [{ porta: 22 }, { porta: "47123" }, { token: "curto" }, { token: `${t}" ; rm` }, { expiraEm: "ontem" }]) assert.equal(acessoMaisRecente([a("2026-12-11T17:00:00.000Z", ruim)], agora), null, JSON.stringify(ruim));
  assert.equal(acessoMaisRecente(null, agora), null);
  assert.equal(acessoMaisRecente([null, "x"], agora), null);
});

test("suporte-ponte.sh: recusa host que viraria opção do ssh e usuário fora do formato, antes de conectar", () => {
  const sh = join(scripts, "suporte-ponte.sh");
  assert.equal(spawnSync("bash", ["-n", sh]).status, 0);
  const r1 = spawnSync("bash", [sh, "-oProxyCommand=touch /tmp/x", "box-c1", "estado"], { encoding: "utf8" });
  assert.equal(r1.status, 2); assert.match(r1.stdout, /ssh da VPS inválido/);
  const r2 = spawnSync("bash", [sh, "meu-root", "box c1; id", "estado"], { encoding: "utf8" });
  assert.equal(r2.status, 2); assert.match(r2.stdout, /usuário inválido/);
});
