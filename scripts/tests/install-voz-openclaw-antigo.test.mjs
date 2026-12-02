// OpenClaw de antes (2026.6): a voz mora em messages.tts e a chave tts na raiz é recusada ("Config validation failed:
// <root>: Unrecognized key: tts", visto numa máquina em 2 dez). O install-voz.sh só troca o modo, sem chamar a CLI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.join(import.meta.dirname, "..", "..", "backend-colima", "install-voz.sh");

function maquina(config) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "voz-antigo-"));
  const bin = path.join(home, "bin-falso"); fs.mkdirSync(bin);
  // Um openclaw que recusa a chave `tts` na raiz, como o de antes, e anota cada chamada.
  fs.writeFileSync(path.join(bin, "openclaw"), `#!/bin/bash\necho "$*" >> "$HOME/openclaw-chamadas.log"\ncase "$*" in "config set tts."*) echo 'Error: Config validation failed: <root>: Unrecognized key: "tts"' >&2; exit 1;; "config get "*) echo unset;; esac\nexit 0\n`, { mode: 0o755 });
  fs.mkdirSync(path.join(home, ".openclaw"), { recursive: true });
  fs.writeFileSync(path.join(home, ".openclaw/openclaw.json"), JSON.stringify(config));
  return { home, bin };
}
const roda = (m, ...args) => execFileSync("bash", [SCRIPT, ...args], { env: { HOME: m.home, PATH: `${m.bin}:/usr/bin:/bin` }, encoding: "utf8" });
const cfg = (m) => JSON.parse(fs.readFileSync(path.join(m.home, ".openclaw/openclaw.json"), "utf8"));
const chamadas = (m) => { try { return fs.readFileSync(path.join(m.home, "openclaw-chamadas.log"), "utf8"); } catch { return ""; } };

test("voz em messages.tts: 'always', 'inbound' e 'off' só trocam o modo no arquivo; a voz da máquina fica", () => {
  const m = maquina({ messages: { tts: { auto: "inbound", provider: "openai", providers: { openai: { baseUrl: "http://127.0.0.1:8421/v1" } } }, ackReaction: "👀" }, channels: { whatsapp: {} } });
  try {
    const sempre = roda(m, "always", "faber");
    assert.match(sempre.trim().split("\n").pop(), /^pronto: toda resposta do agente vira áudio, com a voz que já estava configurada no OpenClaw desta máquina \(openai\)$/);
    assert.equal(cfg(m).messages.tts.auto, "always");
    assert.equal(cfg(m).messages.tts.provider, "openai"); assert.equal(cfg(m).messages.ackReaction, "👀"); assert.equal(cfg(m).tts, undefined);
    assert.match(roda(m, "inbound").trim().split("\n").pop(), /quando recebe áudio/); assert.equal(cfg(m).messages.tts.auto, "inbound");
    assert.match(roda(m, "off").trim().split("\n").pop(), /só em texto/); assert.equal(cfg(m).messages.tts.auto, "off");
    assert.doesNotMatch(chamadas(m), /config set tts\./, "a chave da raiz, que esse OpenClaw recusa, não é tentada");
    assert.equal(fs.existsSync(path.join(m.home, ".local/share/meu-bot/voz/piper")), false, "nada é baixado: a voz é a que já existe");
  } finally { fs.rmSync(m.home, { recursive: true, force: true }); }
});

test("sem voz em messages.tts, o caminho de sempre continua: 'off' numa máquina sem voz não mexe no arquivo", () => {
  const m = maquina({ messages: { ackReaction: "👀" } });
  try {
    assert.match(roda(m, "off").trim().split("\n").pop(), /^pronto: o agente responde só em texto$/);
    assert.deepEqual(cfg(m), { messages: { ackReaction: "👀" } });
  } finally { fs.rmSync(m.home, { recursive: true, force: true }); }
});
