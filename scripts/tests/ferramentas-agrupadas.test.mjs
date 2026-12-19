import { test } from "node:test";
import assert from "node:assert/strict";
import { esconderChave, resumoDoGrupo, rotuloDaFerramenta, tituloDoGrupo, verboAoVivo } from "../../dist/renderer/conversa/ferramentas-core.js";

test("ferramentas do Claude viram verbo em pt-BR com o alvo", () => {
  assert.deepEqual(rotuloDaFerramenta("Bash", "pwd").verbo, "Rodou um comando");
  assert.deepEqual(rotuloDaFerramenta("Bash", "pwd").detalhe.linhas, ["$ pwd"]);
  const r = rotuloDaFerramenta("Read", "/Users/x/package.json");
  assert.equal(r.verbo, "Leu um arquivo"); assert.equal(r.alvo, "/Users/x/package.json"); assert.equal(r.icone, "book-open"); assert.equal(r.categoria, "leu");
  assert.equal(rotuloDaFerramenta("Edit", "a.ts").verbo, "Editou um arquivo");
  assert.equal(rotuloDaFerramenta("Write", "a.ts").verbo, "Escreveu um arquivo");
  assert.equal(rotuloDaFerramenta("Grep", "foo em src").verbo, "Buscou nos arquivos");
  assert.equal(rotuloDaFerramenta("WebFetch", "https://x.com").verbo, "Abriu uma página");
  assert.equal(rotuloDaFerramenta("Algo", "y").verbo, "Usou Algo");
});

test("a chave do Streak nunca aparece", () => {
  assert.equal(esconderChave("node streak.mjs chave-set abc123"), "node streak.mjs chave-set ••••");
  const r = rotuloDaFerramenta("Bash", "node streak.mjs chave-set abc123");
  assert.ok(!JSON.stringify(r).includes("abc123"));
});

test("ToolSearch mostra os nomes sem o prefixo do MCP", () => {
  const r = rotuloDaFerramenta("ToolSearch", JSON.stringify({ query: "select:mcp__computador__ssh_connect,mcp__computador__ssh_exec" }));
  assert.equal(r.verbo, "Buscou ferramentas"); assert.equal(r.alvo, "ssh_connect, ssh_exec"); assert.equal(r.categoria, "interna");
});

test("SSH: conexão com usuário@host:porta e lote de comandos com sessão", () => {
  const c = rotuloDaFerramenta("mcp__computador__ssh_connect", JSON.stringify({ host: "127.0.0.1", port: 49757, username: "meu-box" }));
  assert.equal(c.verbo, "Conectou por SSH"); assert.equal(c.alvo, "meu-box@127.0.0.1:49757");
  const b = rotuloDaFerramenta("mcp__computador__ssh_exec_batch", JSON.stringify({ session_id: "abc-1", commands: ["pwd", "ls -la"] }));
  assert.equal(b.verbo, "Rodou comandos"); assert.equal(b.alvo, "pwd"); assert.equal(b.detalhe.sessao, "abc-1");
  assert.deepEqual(b.detalhe.linhas, ["$ pwd", "$ ls -la"]); assert.equal(b.detalhe.tecnico, "mcp__computador__ssh_exec_batch");
});

test("JSON cortado em 240 caracteres ainda se lê", () => {
  const inteiro = JSON.stringify({ session_id: "s-9", commands: ["echo um", "echo dois", "x".repeat(300)] });
  const b = rotuloDaFerramenta("mcp__computador__ssh_exec_batch", `${inteiro.slice(0, 239)}…`);
  assert.equal(b.detalhe.sessao, "s-9");
  assert.deepEqual(b.detalhe.linhas.slice(0, 2), ["$ echo um", "$ echo dois"]);
  assert.ok(b.detalhe.linhas[2].endsWith("…"));
});

test("Navegador, Gmail e outros MCP", () => {
  const n = rotuloDaFerramenta("mcp__navegador__abrir", "🌐 abriu https://x.com");
  assert.equal(n.verbo, "Usou o Navegador"); assert.equal(n.alvo, "abriu https://x.com");
  assert.equal(rotuloDaFerramenta("mcp__gmail__ler", "✉️ leu 3 e-mails").alvo, "leu 3 e-mails");
  const o = rotuloDaFerramenta("mcp__planilha__ler_aba", "{}");
  assert.equal(o.verbo, "Usou planilha"); assert.equal(o.alvo, "ler aba");
});

test("resumo do cabeçalho: ordem, plural, sem as internas, no máximo 3 partes", () => {
  assert.equal(resumoDoGrupo(["interna", "leu", "ssh", "lote", "lote", "lote", "lote", "lote"]), "leu 1 arquivo · conectou por SSH · rodou 5 lotes de comandos");
  assert.equal(resumoDoGrupo(["comando", "comando"]), "rodou 2 comandos");
  assert.equal(resumoDoGrupo(["leu", "editou", "comando", "web"]), "leu 1 arquivo · editou 1 arquivo · rodou 1 comando · …");
  assert.equal(resumoDoGrupo(["interna"]), "");
});

test("título e linha ao vivo", () => {
  assert.equal(tituloDoGrupo(1, false), "Usou 1 ferramenta");
  assert.equal(tituloDoGrupo(8, false), "Usou 8 ferramentas");
  assert.equal(tituloDoGrupo(3, true), "Usando ferramentas…");
  assert.equal(verboAoVivo("Rodou comandos"), "Rodando comandos");
  assert.equal(verboAoVivo("Leu um arquivo"), "Lendo um arquivo");
  assert.equal(verboAoVivo("Abriu uma página"), "Abrindo uma página");
  assert.equal(verboAoVivo("Conectou por SSH"), "Conectando por SSH");
  assert.equal(verboAoVivo("Escreveu um arquivo"), "Escrevendo um arquivo");
});
