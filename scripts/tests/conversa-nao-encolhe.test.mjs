// A conversa é uma coluna flex que rola. Sem `flex-shrink: 0` nos filhos, quem tem overflow escondido (a linha "Usou N
// ferramentas", .tool-grupo) tem altura mínima 0 e era espremido até virar um risco de 2 px quando a conversa passava
// da altura da janela (medido no app: 40 px de conteúdo, 2 px de altura). Este teste segura a regra e o motivo dela.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../src/renderer/style.css"), "utf8");

test("a conversa rola e nada nela encolhe: a linha de ferramentas não vira um risco", () => {
  assert.match(css, /\n\.messages \{[^}]*overflow-y: auto;[^}]*display: flex; flex-direction: column;/, "a conversa é uma coluna flex que rola");
  assert.match(css, /\n\.messages > \* \{ flex-shrink: 0; \}/, "os filhos da conversa não encolhem");
  assert.match(css, /\n\.tool-grupo \{[^}]*overflow: hidden;/, "é o overflow escondido da linha de ferramentas que a deixava encolher");
});
