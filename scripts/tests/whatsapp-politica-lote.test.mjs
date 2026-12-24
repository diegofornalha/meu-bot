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
const lote = (sh) => JSON.parse(/--batch-json '(.*?)' 2>/.exec(sh)[1]);
const mapa = (sh) => Object.fromEntries(lote(sh).map((o) => [o.path, o.value]));

test("política num lote só: uma chamada da CLI no lugar de seis, com as mesmas chaves de antes", () => {
  const self = core.dmPolicySh(PADRAO, "allowlist", ["+5521900000001"]);
  assert.equal(self.match(/openclaw config set --batch-json/g).length, 1);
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
  assert.deepEqual(lote(core.configLoteSh([["a.b", "x'y"]])), [{ path: "a.b", value: "xy" }]);
});

/** Um `openclaw` falso que anota cada chamada (número de argumentos e os argumentos, um por linha) e roda `corpo`. */
const cliFalsa = (corpo) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oc-lote-"));
  fs.writeFileSync(path.join(dir, "openclaw"), `#!/bin/bash\nprintf '%s\\n' "N=$#" "$@" >> "$CHAMADAS"\n${corpo}\n`, { mode: 0o755 });
  const chamadas = path.join(dir, "chamadas");
  const rodar = (sh) => execFileSync("bash", ["-c", sh], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, CHAMADAS: chamadas }, encoding: "utf8", stdio: "pipe" });
  // Cada chamada vira a lista dos seus argumentos.
  const ler = () => fs.readFileSync(chamadas, "utf8").trim().split("\n").reduce((acc, l) => { if (/^N=\d+$/.test(l)) acc.push([]); else acc.at(-1).push(l); return acc; }, []);
  return { rodar, ler, fim: () => fs.rmSync(dir, { recursive: true, force: true }) };
};
const SH_LISTA = `${core.OPENCLAW_ESPERA_SH}\nset -e; ${core.dmPolicySh(PADRAO, "allowlist", ["+5521900000001", "+5516900000002"])} && echo SEGUIU`;

test("o lote chega inteiro à CLI pelo bash, dentro do prelúdio de espera", () => {
  const cli = cliFalsa('echo "Updated 6 config paths"');
  assert.match(cli.rodar(SH_LISTA), /Updated 6 config paths\nSEGUIU/);
  const chamadas = cli.ler();
  assert.equal(chamadas.length, 1, "uma chamada só");
  assert.deepEqual(chamadas[0].slice(0, 3), ["config", "set", "--batch-json"]); assert.equal(chamadas[0].length, 4);
  assert.deepEqual(JSON.parse(chamadas[0][3]).find((o) => o.path === "channels.whatsapp.allowFrom").value, ["+5521900000001", "+5516900000002"]);
  cli.fim();
});

test("CLI que não conhece o --batch-json: as mesmas chaves uma a uma; outro erro do lote sai com o stderr e para o script", () => {
  // A frase do OpenClaw 2026.x; a do commander puro ("error: unknown option") cai no mesmo caminho.
  for (const frase of ['OpenClaw does not recognize option "--batch-json".', "error: unknown option '--batch-json'"]) {
    const velha = cliFalsa(`case "$*" in *--batch-json*) echo '${frase.replace(/'/g, "'\\''")}' >&2; exit 1;; esac; echo "Updated $3"`);
    assert.match(velha.rodar(SH_LISTA), /SEGUIU/);
    const c = velha.ler();
    assert.equal(c.length, 7, "o lote recusado e depois seis gravações");
    assert.deepEqual(c.slice(1).map((x) => x.slice(0, 3).join(" ")), ["config set session.dmScope", "config set channels.whatsapp.dmPolicy", "config set channels.whatsapp.allowFrom", "config set channels.whatsapp.selfChatMode", "config set channels.whatsapp.groupPolicy", "config set channels.whatsapp.responsePrefix"]);
    assert.deepEqual(c[1].slice(3), ['"per-channel-peer"', "--strict-json"]); assert.deepEqual(JSON.parse(c[3][3]), ["+5521900000001", "+5516900000002"]);
    assert.equal(c[6][3], '""');
    velha.fim();
  }
  const inval = cliFalsa('echo "OpenClaw config is invalid" >&2; echo "  - channels.whatsapp.allowFrom: expected array" >&2; exit 1');
  assert.throws(() => inval.rodar(SH_LISTA), (e) => e.status === 1 && /expected array/.test(e.stderr) && !/SEGUIU/.test(e.stdout));
  assert.equal(inval.ler().length, 1, "erro de verdade: sem tentar uma a uma");
  inval.fim();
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
  assert.equal(a.chamadas[1].script.match(/openclaw config set --batch-json/g).length, 1);
  assert.doesNotMatch(a.chamadas[2].script, /openclaw config/, "a releitura não sobe a CLI: só lê o openclaw.json");
  // A máquina terminou enquanto o app esperava: a escolha está gravada, não há erro.
  const b = execFalso(cortado, { code: 0, stdout: 'POLICY=allowlist ALLOW=["+5521900000001"]\n', stderr: "" });
  await criarMotorOpenclaw(b.run).setDmPolicy("maq-lenta", "self", []);
  // Nem a releitura respondeu: diz que não deu para ler, sem afirmar que não mudou.
  const c = execFalso(cortado, { code: null, stdout: "", stderr: "" });
  await assert.rejects(criarMotorOpenclaw(c.run).setDmPolicy("maq-lenta", "self", []), (e) => /não consegui ler como ficou/.test(e.message) && !/ainda não mudou/.test(e.message));
  // O ssh nem abriu (o `error` do spawn também chega sem código, com o motivo no stderr): diz isso, não "máquina ocupada".
  const semSsh = { code: null, stdout: "", stderr: "spawn ssh ENOENT" };
  const d = execFalso(semSsh, semSsh);
  await assert.rejects(criarMotorOpenclaw(d.run).setDmPolicy("maq", "self", []), (e) => e.message === "não consegui falar com a máquina para mudar a política: spawn ssh ENOENT");
  // Prazo estourado com aviso do ssh no stderr, mas a releitura respondeu: continua sendo máquina lenta.
  const e2 = execFalso({ code: null, stdout: "", stderr: "Warning: Permanently added 'x' to the list of known hosts." }, { code: 0, stdout: 'POLICY=allowlist ALLOW=["+5516900000009"]\n', stderr: "" });
  await assert.rejects(criarMotorOpenclaw(e2.run).setDmPolicy("maq", "self", []), /não terminou de gravar a política em 90 s.*ainda não mudou/);
});

test("setDmPolicy: falha de verdade mostra o motivo do OpenClaw; saída sem motivo não inventa um", async () => {
  const inval = "OpenClaw config is invalid\n  - channels.whatsapp.allowFrom: expected array\nAudit, status, health, logs, and doctor commands still run with invalid config.\n";
  const a = execFalso({ code: 1, stdout: "", stderr: inval });
  await assert.rejects(criarMotorOpenclaw(a.run).setDmPolicy("maq", "open", []), (e) => e.message === "não consegui mudar a política: channels.whatsapp.allowFrom: expected array");
  assert.equal(a.chamadas.length, 2, "erro com motivo: sem releitura");
  // A recusa de um valor pelo esquema, como o OpenClaw 2026.9.9 a escreve: o motivo é a linha da validação, não a dica.
  const recusa = 'Config change declined. No settings were saved.\nConfig validation failed: channels.whatsapp.dmPolicy: invalid config: must be equal to one of the allowed values (allowed: "pairing", "allowlist", "open", "disabled")\nCorrect the setting above and retry. Run openclaw config schema to inspect supported settings and values.\n';
  assert.match(core.erroOpenclaw(recusa), /^channels\.whatsapp\.dmPolicy: invalid config: must be equal/);
  const b = execFalso({ code: 3, stdout: "No change\n", stderr: "" });
  await assert.rejects(criarMotorOpenclaw(b.run).setDmPolicy("maq", "open", []), (e) => /o script saiu com o código 3 sem dizer o motivo/.test(e.message) && !/No change/.test(e.message));
});

test("setDmPolicy: gravou e bate com a escolha; lista = dono + escolhidos; open leva o \"*\"", async () => {
  const a = execFalso({ code: 0, stdout: 'Updated 6 config paths\nPOLICY=allowlist ALLOW=["+5521900000001","+5516900000002"]\n', stderr: "" });
  await criarMotorOpenclaw(a.run).setDmPolicy("maq", "list", ["5516900000002"]);
  assert.equal(a.chamadas.length, 2);
  const linha = a.chamadas[1].script.split("\n").find((l) => l.includes("--batch-json"));
  assert.deepEqual(lote(linha).find((o) => o.path === "channels.whatsapp.allowFrom").value, ["+5521900000001", "+5516900000002"]);
  assert.match(linha, /tools\.toolsBySender/, "a trava do dono continua no mesmo script");
  const b = execFalso({ code: 0, stdout: 'POLICY=open ALLOW=[]\n', stderr: "" });
  await assert.rejects(criarMotorOpenclaw(b.run).setDmPolicy("maq", "open", []), /não ficou gravada como escolhida: allowFrom sem "\*"/);
});
