// Terminal na máquina do produto (app com `maquinaFixa`, como o Claude Code Compartilhado): só o super admin abre.
// A regra pura (src/shared/terminal-trava.ts) e os pontos em que a tela e o main a aplicam.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { terminalTravado, SO_SUPER_ABRE_TERMINAL } from "../../dist/renderer/lib/pagina-unica.js";

const fonte = (rel) => readFileSync(new URL(`../../src/${rel}`, import.meta.url), "utf8");

test("terminal: no app que abre direto na máquina do produto só o super admin abre", () => {
  const fixa = { maquinaFixa: "meu-box-compartilhado" }, livre = { maquinaFixa: null };
  // Sem conta (null), papel ainda desconhecido (undefined) e admin comum: fechado.
  for (const papel of [null, undefined, "admin"]) assert.equal(terminalTravado(fixa, papel), true, String(papel));
  assert.equal(terminalTravado(fixa, "super"), false, "o super admin abre");
  // Nos outros apps a máquina é da própria pessoa (ou o suporte numa máquina liberada): nada trava, seja quem for.
  for (const papel of [null, undefined, "admin", "super"]) assert.equal(terminalTravado(livre, papel), false, String(papel));
  // A tela e o main usam a mesma regra: o main recusa o que a tela esconde.
  const doMain = createRequire(import.meta.url)("../../dist/shared/terminal-trava.js");
  for (const c of [fixa, livre]) for (const papel of [null, "admin", "super"]) assert.equal(doMain.terminalTravado(c, papel), terminalTravado(c, papel));
  assert.match(SO_SUPER_ABRE_TERMINAL, /super admin/);
});

test("terminal: o main confere o papel no servidor antes de subir o shell, pela janela e pelo controle externo", () => {
  // A conferência não confia no papel guardado: pergunta à API na hora, e sem resposta não abre.
  const acesso = fonte("main/licenca/acesso.ts");
  assert.match(acesso, /export async function assertTerminalDoSuper\(\): Promise<void> \{\s*if \(caps\(\)\.maquinaFixa === null\) return;\s*const p = await papelConfirmado\(\);\s*if \(p === null\) throw new Error\("[^"]+"\);\s*if \(terminalTravado\(caps\(\), p\.admin\)\) throw new Error\(SO_SUPER_ABRE_TERMINAL\);/);
  // term:open: a recusa vem antes do openTerminal.
  const ipc = fonte("main/ipc/shared.ts");
  const abre = ipc.slice(ipc.indexOf('handleShared("term:open"'));
  assert.ok(abre.indexOf("await assertTerminalDoSuper();") > 0 && abre.indexOf("await assertTerminalDoSuper();") < abre.indexOf("await openTerminal("));
  // Controle externo (terminal_abrir): responde na hora com o motivo, antes de pedir a aba à janela.
  const api = fonte("main/terminal/term-api.ts");
  const rota = api.slice(api.indexOf('case "/abrir"'));
  assert.ok(rota.indexOf("await assertTerminalDoSuper();") > 0 && rota.indexOf("await assertTerminalDoSuper();") < rota.indexOf('send("term:ask"'));
});

test("terminal: a tela não abre por caminho nenhum, tira os botões e fecha o que ficou aberto ao trocar de conta", () => {
  const term = fonte("renderer/terminal/terminal.ts");
  // Todos os caminhos (Cmd+J, paleta, blocos de código, tutoriais, tela dividida, controle externo) passam por aqui.
  assert.match(term, /export async function openTerminalTab\([^)]*\): Promise<TermTab \| null> \{[\s\S]*?if \(semTerminal\(\)\) return null;[\s\S]*?const n = \+\+termCounter;/);
  assert.match(term, /aoMudarConta\(pintarTravaDoTerminal\);/);
  assert.match(term, /classList\.toggle\("sem-terminal", travado\)/);
  assert.match(fonte("renderer/style.css"), /body\.sem-terminal \.btn-run \{ display: none; \}/);
  assert.match(fonte("renderer/renderer.ts"), /if \(!semTerminal\(\)\) add\(\{ id: "a:terminal"/);
  assert.match(fonte("renderer/tutoriais/guia-secoes.ts"), /if \(semTerminal\(\)\) \{ container\.append\(el\("p", "hint", SO_SUPER_ABRE_TERMINAL\)\); return; \}/);
});
