import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Cada empacotamento tem a sua pasta temporária (scripts/pacote-tmp.mjs). Com a pasta padrão do @electron/packager
// ($TMPDIR/electron-packager, uma por Mac, apagada no começo de cada empacotamento), dois ao mesmo tempo quebravam com
// "failed to create symlink … Electron Framework" (reproduzido em 6 dez 2026 com 0,5 s e 1 s de diferença).
const MODULO = pathToFileURL(resolve("scripts/pacote-tmp.mjs")).href;
const rodar = (base, fim) => spawnSync(process.execPath, ["--input-type=module", "-e", `import { tmpDoPacote } from ${JSON.stringify(MODULO)}; const d = tmpDoPacote(${JSON.stringify(base)}); console.log(d); ${fim}`], { encoding: "utf8" });

test("pacote-tmp: duas execuções ganham pastas diferentes, e a pasta some no fim, no process.exit e no erro", () => {
  const base = mkdtempSync(join(tmpdir(), "mb-pacote-"));
  const fim = rodar(base, "");
  const saida = rodar(base, "process.exit(3);");
  const erro = rodar(base, "throw new Error('o packager quebrou');");
  assert.equal(fim.status, 0); assert.equal(saida.status, 3); assert.equal(erro.status, 1);
  const pastas = [fim, saida, erro].map((r) => r.stdout.trim().split("\n")[0]);
  assert.equal(new Set(pastas).size, 3, "uma pasta por execução");
  for (const p of pastas) { assert.match(p, /meu-bot-pacote-/); assert.ok(p.startsWith(base)); assert.equal(existsSync(p), false, `${p} devia ter sido apagada`); }
  assert.deepEqual(readdirSync(base), []);
});

test("pacote-tmp: um sinal (Ctrl+C, kill) também apaga a pasta", { skip: process.platform === "win32" }, async () => {
  const base = mkdtempSync(join(tmpdir(), "mb-pacote-"));
  const filho = spawn(process.execPath, ["--input-type=module", "-e", `import { tmpDoPacote } from ${JSON.stringify(MODULO)}; console.log(tmpDoPacote(${JSON.stringify(base)})); setTimeout(() => {}, 60000);`], { stdio: ["ignore", "pipe", "inherit"] });
  const pasta = await new Promise((r) => filho.stdout.once("data", (d) => r(String(d).trim())));
  assert.ok(existsSync(pasta));
  const codigo = new Promise((r) => filho.once("exit", (c) => r(c)));
  filho.kill("SIGTERM");
  assert.equal(await codigo, 143);
  assert.equal(existsSync(pasta), false);
});

test("package.mjs passa ao packager a pasta própria (sem ela, volta a pasta comum do Mac)", () => {
  const fonte = readFileSync(resolve("scripts/package.mjs"), "utf8");
  assert.match(fonte, /tmpdir: tmpDoPacote\(\)/);
});
