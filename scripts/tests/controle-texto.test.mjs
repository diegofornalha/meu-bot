// Os textos da seção Controle externo (MCP) seguem o que o app tem (src/renderer/lib/controle-texto.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const { textosDoControle } = await import("../../dist/renderer/lib/controle-texto.js");
const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "renderer", "index.html"), "utf8");

test("com tudo, os textos são os do index.html (o que aparece antes de a janela saber do app)", () => {
  const t = textosDoControle({ navegador: true, whatsapp: true });
  assert.ok(html.includes(`<p class="hint" id="mcp-oque">${t.oQue}</p>`));
  assert.ok(html.includes(`<span class="switch-label" id="mcp-execucao-rotulo">${t.rotuloExecucao}</span>`));
  assert.ok(html.includes(`<p class="hint" id="mcp-execucao-hint">${t.execucao}</p>`));
});

test("app sem Navegador e sem WhatsApp (a ficha os tirou): a explicação não fala deles", () => {
  const t = textosDoControle({ navegador: false, whatsapp: false });
  for (const txt of Object.values(t)) assert.doesNotMatch(txt, /Navegador|JavaScript|WhatsApp/);
  assert.match(t.oQue, /lê os terminais, clica, tira print/);
  assert.match(t.rotuloExecucao, /\(digitar no terminal, clicar e digitar no app, mandar mensagem ao agente\)/);
  assert.match(t.execucao, /só lê, navega e abre coisas\. Ligado, ele também roda comandos no seu terminal, clica,/);
  assert.match(t.execucao, /manda mensagem ao agente \(sair da conta…\)/);
  // Só um dos dois fora.
  assert.match(textosDoControle({ navegador: true, whatsapp: false }).execucao, /Navegador[\s\S]*\(sair da conta…\)/);
  assert.match(textosDoControle({ navegador: false, whatsapp: true }).execucao, /\(desconectar o WhatsApp, sair da conta…\)/);
});
