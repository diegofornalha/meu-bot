import test from "node:test";
import assert from "node:assert/strict";
import { archMac, CLAUDE_INSTALAR_SH, NODE_MAC, nodeMacEmDia, oQueFalta, urlNodeMac } from "../../dist/main/maquina/prerequisitos-mac-core.js";
import { MOTOR_NODE } from "../../dist/main/maquina/motor-versoes.js";

test("o Node do Mac é o mesmo do backend, com sha256 fixo por processador", () => {
  // Subiu o MOTOR_NODE: troque a versão, os sha256 e os tamanhos (SHASUMS256.txt do nodejs.org) em NODE_MAC.
  assert.equal(NODE_MAC.versao, MOTOR_NODE);
  assert.equal(nodeMacEmDia(), true);
  for (const arch of ["arm64", "x64"]) {
    assert.match(NODE_MAC.pacotes[arch].sha256, /^[0-9a-f]{64}$/);
    assert.ok(NODE_MAC.pacotes[arch].bytes > 20_000_000);
    assert.equal(urlNodeMac(arch), `https://nodejs.org/dist/${MOTOR_NODE}/node-${MOTOR_NODE}-darwin-${arch}.tar.gz`);
  }
  assert.notEqual(NODE_MAC.pacotes.arm64.sha256, NODE_MAC.pacotes.x64.sha256);
  assert.equal(archMac("arm64"), "arm64");
  assert.equal(archMac("x64"), "x64");
  assert.equal(archMac("ia32"), null);
});

test("o que falta em este Mac: o Node vem antes do Claude Code", () => {
  assert.deepEqual(oQueFalta({ node: null, claude: null }), ["node", "claude"]);
  assert.deepEqual(oQueFalta({ node: "/opt/homebrew/bin/node", claude: null }), ["claude"]);
  assert.deepEqual(oQueFalta({ node: null, claude: "/Users/x/.local/bin/claude" }), ["node"]);
  assert.deepEqual(oQueFalta({ node: "/usr/local/bin/node", claude: "/Users/x/.local/bin/claude" }), []);
});

test("o Claude Code vem do instalador oficial e o script não reinstala o que já existe", () => {
  assert.match(CLAUDE_INSTALAR_SH, /curl -fsSL https:\/\/claude\.ai\/install\.sh \| bash/);
  // O curl que falha tem de derrubar o script com o próprio erro, não cair em "não achei o claude".
  assert.match(CLAUDE_INSTALAR_SH, /set -o pipefail; curl [^;]*\|\| \{ echo "não deu para baixar[^}]*exit 4; \}/);
  assert.match(CLAUDE_INSTALAR_SH, /command -v claude .*já instalado.*exit 0/);
  assert.doesNotMatch(CLAUDE_INSTALAR_SH, /sudo (?!apt install curl)/);
});
