// O `claude` no Windows: onde procurar e como rodar sem shell (src/main/claude-code/cli-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { candidatosDoClaudeNoWindows, escolherDoWhere, alvoDoAtalhoCmd, comoRodarClaude } = createRequire(import.meta.url)("../../dist/main/claude-code/cli-core.js");

const NPM = "C:\\Users\\ana\\AppData\\Roaming\\npm";
// O atalho que o npm (cmd-shim) grava para um pacote cujo bin é um .js.
const ATALHO_JS = [
  "@ECHO off", "GOTO start", ":find_dp0", "SET dp0=%~dp0", "EXIT /b", ":start", "SETLOCAL", "CALL :find_dp0", "",
  'IF EXIST "%dp0%\\node.exe" (', '  SET "_prog=%dp0%\\node.exe"', ") ELSE (", '  SET "_prog=node"', "  SET PATHEXT=%PATHEXT:;.JS;=;%", ")", "",
  'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@anthropic-ai\\claude-code\\cli.js" %*', "",
].join("\r\n");
// E para um pacote cujo bin é um executável.
const ATALHO_EXE = ["@ECHO off", "GOTO start", ":find_dp0", "SET dp0=%~dp0", "EXIT /b", ":start", "SETLOCAL", "CALL :find_dp0", '"%dp0%\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe"   %*', ""].join("\r\n");

test("onde procurar: o instalador nativo e o npm global, só com as pastas que o ambiente diz", () => {
  assert.deepEqual(candidatosDoClaudeNoWindows({ USERPROFILE: "C:\\Users\\ana", APPDATA: "C:\\Users\\ana\\AppData\\Roaming" }), ["C:\\Users\\ana\\.local\\bin\\claude.exe", `${NPM}\\claude.cmd`]);
  assert.deepEqual(candidatosDoClaudeNoWindows({ USERPROFILE: "C:\\Users\\ana" }), ["C:\\Users\\ana\\.local\\bin\\claude.exe"]);
  assert.deepEqual(candidatosDoClaudeNoWindows({}), []);
});

test("where.exe: o primeiro .exe; sem ele o .cmd; o atalho sem extensão (o do Git Bash) não serve", () => {
  assert.equal(escolherDoWhere(`${NPM}\\claude\r\n${NPM}\\claude.cmd\r\n`), `${NPM}\\claude.cmd`);
  assert.equal(escolherDoWhere(`${NPM}\\claude\r\n${NPM}\\claude.cmd\r\nC:\\Users\\ana\\.local\\bin\\claude.EXE\r\n`), "C:\\Users\\ana\\.local\\bin\\claude.EXE");
  assert.equal(escolherDoWhere(`${NPM}\\claude\n`), null);
  assert.equal(escolherDoWhere(""), null);
});

test("o alvo do atalho do npm: o que vem depois de %dp0%, na linha que repassa os argumentos", () => {
  assert.equal(alvoDoAtalhoCmd(ATALHO_JS), "node_modules\\@anthropic-ai\\claude-code\\cli.js");
  assert.equal(alvoDoAtalhoCmd(ATALHO_EXE), "node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe");
  assert.equal(alvoDoAtalhoCmd('@echo off\r\n"%~dp0\\outro\\claude.exe" %*\r\n'), "outro\\claude.exe");
  assert.equal(alvoDoAtalhoCmd("@echo off\r\nnode algo.js\r\n"), null);
});

test("como rodar, sem shell: fora do Windows e com .exe é ele mesmo; o .cmd do npm roda pelo alvo", () => {
  const nada = () => null, nao = () => false;
  assert.deepEqual(comoRodarClaude("/opt/homebrew/bin/claude", "darwin", nada, nao), { cmd: "/opt/homebrew/bin/claude", antes: [] });
  assert.deepEqual(comoRodarClaude("C:\\Users\\ana\\.local\\bin\\claude.exe", "win32", nada, nao), { cmd: "C:\\Users\\ana\\.local\\bin\\claude.exe", antes: [] });
  const cmd = `${NPM}\\claude.cmd`, js = `${NPM}\\node_modules\\@anthropic-ai\\claude-code\\cli.js`, exe = `${NPM}\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe`;
  // Alvo .js: com o node.exe ao lado do atalho, senão o do PATH.
  assert.deepEqual(comoRodarClaude(cmd, "win32", () => ATALHO_JS, (f) => f === js), { cmd: "node.exe", antes: [js] });
  assert.deepEqual(comoRodarClaude(cmd, "win32", () => ATALHO_JS, (f) => f === js || f === `${NPM}\\node.exe`), { cmd: `${NPM}\\node.exe`, antes: [js] });
  // Alvo .exe: direto.
  assert.deepEqual(comoRodarClaude(cmd, "win32", () => ATALHO_EXE, (f) => f === exe), { cmd: exe, antes: [] });
  // O que o app não sabe rodar vale como "não achei": alvo que sumiu, atalho ilegível ou de outro formato, outra extensão.
  assert.equal(comoRodarClaude(cmd, "win32", () => ATALHO_JS, nao), null);
  assert.equal(comoRodarClaude(cmd, "win32", nada, () => true), null);
  assert.equal(comoRodarClaude(cmd, "win32", () => "@echo off\r\nnode algo.js\r\n", () => true), null);
  assert.equal(comoRodarClaude(`${NPM}\\claude.ps1`, "win32", () => ATALHO_JS, () => true), null);
  assert.equal(comoRodarClaude(`${NPM}\\claude`, "win32", () => ATALHO_JS, () => true), null);
});
