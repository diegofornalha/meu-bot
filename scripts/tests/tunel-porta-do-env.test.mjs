import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backendEnvSh, lerChaveEPorta } from "../../dist/main/maquina/backend-dir-core.js";

const NOME = "OPENAI_COMPAT_KEY";

test("lerChaveEPorta: a chave e a porta do .env, em qualquer ordem", () => {
  assert.deepEqual(lerChaveEPorta(`PORT=8083\n${NOME}=abc123\n`, NOME), { chave: "abc123", porta: 8083 });
  assert.deepEqual(lerChaveEPorta(`${NOME}="abc=123"\nPORT=8081\n`, NOME), { chave: "abc=123", porta: 8081 });
});

test("lerChaveEPorta: sem PORT (ou com lixo) a porta é null, e quem chama fica com a configurada no app", () => {
  for (const porta of ["", "PORT=\n", "PORT=abc\n", "PORT=0\n", "PORT=70000\n", "PORT=80 80\n"]) {
    assert.deepEqual(lerChaveEPorta(`${NOME}=k\n${porta}`, NOME), { chave: "k", porta: null }, JSON.stringify(porta));
  }
});

test("lerChaveEPorta: sem a chave devolve vazio (máquina sem backend); a primeira linha de cada nome vale", () => {
  assert.deepEqual(lerChaveEPorta("", NOME), { chave: "", porta: null });
  assert.deepEqual(lerChaveEPorta("PORT=8083\n", NOME), { chave: "", porta: 8083 });
  assert.deepEqual(lerChaveEPorta(`${NOME}=um\n${NOME}=dois\nPORT=8081\nPORT=8082\n`, NOME), { chave: "um", porta: 8081 });
});

test("backendEnvSh: num HOME de mentira, tira do .env só a chave e a porta", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "meu-bot-env-"));
  try {
    const bd = path.join(home, ".local/share/meu-bot/backend");
    fs.mkdirSync(bd, { recursive: true });
    fs.writeFileSync(path.join(bd, "server.js"), "// meu-bot/hello\n");
    fs.writeFileSync(path.join(bd, ".env"), `HOST=127.0.0.1\nPORT=8083\nOUTRA_KEY=nao\n${NOME}=segredo\nXPORT=1\n`);
    const out = execFileSync("bash", ["-c", backendEnvSh(NOME)], { env: { ...process.env, HOME: home }, encoding: "utf8" });
    assert.equal(out, `PORT=8083\n${NOME}=segredo\n`);
    assert.deepEqual(lerChaveEPorta(out, NOME), { chave: "segredo", porta: 8083 });
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
