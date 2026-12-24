import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
// A fachada primeiro: o adaptador e o motor se importam em círculo, e é por ela que o app entra.
req("../../dist/main/whatsapp/whatsapp.js");
const core = req("../../dist/main/whatsapp/whatsapp-openclaw-core.js");
const { criarMotorOpenclaw } = req("../../dist/main/whatsapp/whatsapp-openclaw.js");
const { politicaIgual } = req("../../dist/main/whatsapp/whatsapp-chats.js");

const PADRAO = { accountId: "default", agentId: "main", gatewayUser: null, gatewayHost: null, proprio: true };
const BOX = { accountId: "box", agentId: "box", gatewayUser: "root", gatewayHost: "agente-root", proprio: false };
/** O JSON do lote, como o bash o entrega à CLI (entre aspas simples). */
const lote = (sh) => JSON.parse(/--batch-json '(.*)'$/.exec(sh)[1]);
const mapa = (sh) => Object.fromEntries(lote(sh).map((o) => [o.path, o.value]));

test("política num lote só: uma chamada da CLI no lugar de seis, com as mesmas chaves de antes", () => {
  const self = core.dmPolicySh(PADRAO, "allowlist", ["+5521900000001"]);
  assert.equal(self.match(/openclaw config set/g).length, 1);
  assert.deepEqual(mapa(self), {
    "session.dmScope": "per-channel-peer", "channels.whatsapp.dmPolicy": "allowlist", "channels.whatsapp.allowFrom": ["+5521900000001"],
    "channels.whatsapp.selfChatMode": true, "channels.whatsapp.groupPolicy": "disabled", "channels.whatsapp.responsePrefix": "",
  });
  // "open" sempre com o "*" (sem ele o OpenClaw descarta todas as mensagens), mesmo que venha outra lista; sem selfChatMode, como antes.
  const open = mapa(core.dmPolicySh(PADRAO, "open", []));
  assert.deepEqual(open["channels.whatsapp.allowFrom"], ["*"]); assert.equal(open["channels.whatsapp.dmPolicy"], "open");
  assert.ok(!("channels.whatsapp.selfChatMode" in open));
  // Conta nomeada: as chaves da conta, o dmScope continua o da sessão.
  const box = mapa(core.dmPolicySh(BOX, "allowlist", []));
  assert.equal(box["channels.whatsapp.accounts.box.dmPolicy"], "allowlist"); assert.deepEqual(box["channels.whatsapp.accounts.box.allowFrom"], []);
  assert.equal(box["session.dmScope"], "per-channel-peer");
  // O padrão antes do primeiro login é o mesmo lote, sem ninguém na lista.
  assert.deepEqual(mapa(core.SELF_POLICY_SH)["channels.whatsapp.allowFrom"], []);
  // Aspas simples não fecham o argumento do bash.
  assert.ok(!/'/.test(/--batch-json '(.*)'$/.exec(core.configLoteSh([["a.b", "x'y"]]))[1]));
});

test("o lote chega inteiro à CLI pelo bash, dentro do prelúdio de espera", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oc-lote-"));
  fs.writeFileSync(path.join(dir, "openclaw"), `#!/bin/bash\nprintf '%s\\n' "$#" "$@" >> "$CHAMADAS"\necho "Updated 6 config paths"\n`, { mode: 0o755 });
  const chamadas = path.join(dir, "chamadas");
  const sh = `${core.OPENCLAW_ESPERA_SH}\nset -e; ${core.dmPolicySh(PADRAO, "allowlist", ["+5521900000001", "+5516900000002"])}`;
  execFileSync("bash", ["-c", sh], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, CHAMADAS: chamadas }, encoding: "utf8" });
  const linhas = fs.readFileSync(chamadas, "utf8").trim().split("\n");
  assert.deepEqual(linhas.slice(0, 4), ["4", "config", "set", "--batch-json"], "uma chamada só, com 4 argumentos");
  assert.equal(linhas.length, 5);
  assert.deepEqual(JSON.parse(linhas[4]).find((o) => o.path === "channels.whatsapp.allowFrom").value, ["+5521900000001", "+5516900000002"]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("motivoNoStdout: o aviso de sucesso da CLI nunca vira o motivo do erro", () => {
  assert.equal(core.motivoNoStdout("No change\nNo change\n"), "");
  assert.equal(core.motivoNoStdout("Updated channels.whatsapp.dmPolicy. Restart the gateway to apply.\n"), "");
  assert.equal(core.motivoNoStdout("No change\npython3: command not found\n"), "python3: command not found");
  assert.equal(core.motivoNoStdout(""), "");
});

test("politicaIgual: mesma dmPolicy e os mesmos números, em qualquer ordem", () => {
  assert.ok(politicaIgual({ dmPolicy: "allowlist", allowFrom: ["+2", "+1"] }, "allowlist", ["+1", "+2"]));
  assert.ok(!politicaIgual({ dmPolicy: "allowlist", allowFrom: ["+1"] }, "allowlist", ["+1", "+2"]));
  assert.ok(!politicaIgual({ dmPolicy: "allowlist", allowFrom: ["+9"] }, "allowlist", ["+1"]), "o número antigo ainda gravado não é o pedido");
  assert.ok(!politicaIgual({ dmPolicy: "open", allowFrom: ["*"] }, "allowlist", ["*"]));
  assert.ok(politicaIgual({ dmPolicy: "open", allowFrom: ["*"] }, "open", ["*"]));
});

/** Executor falso: 1ª chamada = quem é o dono; 2ª = o script da política; 3ª (se houver) = a releitura. */
const execFalso = (politica, releitura) => {
  const chamadas = [];
  const run = async (host, script, prazo) => {
    chamadas.push({ host, script, prazo });
    if (chamadas.length === 1) return { code: 0, stdout: "self=5521900000001:48@s.whatsapp.net\nmarks=\n", stderr: "" };
    return chamadas.length === 2 ? politica : releitura;
  };
  return { run, chamadas };
};

test("setDmPolicy: prazo estourado relê a máquina; nunca mostra o \"No change\" como erro", async () => {
  // O caso real (openclaw-eduardo, 24 dez 2026): a conexão foi morta aos 90 s com "No change" no stdout e nada no stderr.
  const cortado = { code: null, stdout: "No change\nNo change\n", stderr: "" };
  // A máquina ainda não gravou (o número antigo continua lá): erro que diz o que houve e o que fazer.
  const a = execFalso(cortado, { code: 0, stdout: 'POLICY=allowlist ALLOW=["+5516900000009"]\n', stderr: "" });
  await assert.rejects(criarMotorOpenclaw(a.run).setDmPolicy("maq-lenta", "self", []), (e) => /não terminou de gravar a política em 90 s/.test(e.message) && /ainda não mudou/.test(e.message) && /espere um minuto/.test(e.message) && !/No change/.test(e.message));
  assert.equal(a.chamadas.length, 3); assert.equal(a.chamadas[1].prazo, 90_000);
  assert.match(a.chamadas[1].script, /--batch-json/); assert.equal(a.chamadas[1].script.match(/openclaw config set --batch-json/g).length, 1);
  assert.doesNotMatch(a.chamadas[2].script, /openclaw config/, "a releitura não sobe a CLI: só lê o openclaw.json");
  // A máquina terminou enquanto o app esperava: a escolha está gravada, não há erro.
  const b = execFalso(cortado, { code: 0, stdout: 'POLICY=allowlist ALLOW=["+5521900000001"]\n', stderr: "" });
  await criarMotorOpenclaw(b.run).setDmPolicy("maq-lenta", "self", []);
  // Nem a releitura respondeu: diz que não deu para ler, sem afirmar que não mudou.
  const c = execFalso(cortado, { code: null, stdout: "", stderr: "" });
  await assert.rejects(criarMotorOpenclaw(c.run).setDmPolicy("maq-lenta", "self", []), (e) => /não consegui ler como ficou/.test(e.message) && !/ainda não mudou/.test(e.message));
});

test("setDmPolicy: falha de verdade mostra o motivo do OpenClaw; saída sem motivo não inventa um", async () => {
  const inval = "OpenClaw config is invalid\n  - channels.whatsapp.allowFrom: expected array\nAudit, status, health, logs, and doctor commands still run with invalid config.\n";
  const a = execFalso({ code: 1, stdout: "", stderr: inval });
  await assert.rejects(criarMotorOpenclaw(a.run).setDmPolicy("maq", "open", []), (e) => e.message === "não consegui mudar a política: channels.whatsapp.allowFrom: expected array");
  assert.equal(a.chamadas.length, 2, "erro com motivo: sem releitura");
  const b = execFalso({ code: 3, stdout: "No change\n", stderr: "" });
  await assert.rejects(criarMotorOpenclaw(b.run).setDmPolicy("maq", "open", []), (e) => /o script saiu com o código 3 sem dizer o motivo/.test(e.message) && !/No change/.test(e.message));
});

test("setDmPolicy: gravou e bate com a escolha; lista = dono + escolhidos; open leva o \"*\"", async () => {
  const a = execFalso({ code: 0, stdout: 'Updated 6 config paths\nPOLICY=allowlist ALLOW=["+5521900000001","+5516900000002"]\n', stderr: "" });
  await criarMotorOpenclaw(a.run).setDmPolicy("maq", "list", ["5516900000002"]);
  assert.equal(a.chamadas.length, 2);
  const linha = a.chamadas[1].script.split("\n").find((l) => l.includes("--batch-json"));
  assert.deepEqual(JSON.parse(/--batch-json '(.*?)'/.exec(linha)[1]).find((o) => o.path === "channels.whatsapp.allowFrom").value, ["+5521900000001", "+5516900000002"]);
  assert.match(linha, /tools\.toolsBySender/, "a trava do dono continua no mesmo script");
  const b = execFalso({ code: 0, stdout: 'POLICY=open ALLOW=[]\n', stderr: "" });
  await assert.rejects(criarMotorOpenclaw(b.run).setDmPolicy("maq", "open", []), /não ficou gravada como escolhida: allowFrom sem "\*"/);
});
