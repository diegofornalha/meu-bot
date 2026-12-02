import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByDate, inicialDe, matches, normalize, previaDaConversa } from "../../dist/renderer/lib/sidebar.js";

test("normalize remove acento e caixa", () => {
  assert.equal(normalize("Configurações Ágil"), "configuracoes agil");
});

test("matches exige todos os termos, sem acento", () => {
  const conv = { id: "1", title: "Plano de férias", updatedAt: "", archived: false, text: "ir pra Bahia em janeiro" };
  assert.equal(matches(conv, "ferias bahia"), true);
  assert.equal(matches(conv, "ferias paris"), false);
  assert.equal(matches(conv, ""), true);
});

test("groupByDate: hoje, ontem, semana, antigas e cabeça Recentes", () => {
  const now = new Date(2026, 9, 14, 12, 0, 0);
  const at = (minAgo) => new Date(now.getTime() - minAgo * 60000).toISOString();
  const convs = [
    { id: "a", updatedAt: at(1) }, { id: "b", updatedAt: at(5) }, { id: "c", updatedAt: at(10) },
    { id: "d", updatedAt: at(120) }, // intervalo > 30 min: fim da cabeça
    { id: "e", updatedAt: at(60 * 30) }, // ontem
    { id: "f", updatedAt: at(60 * 24 * 4) }, // esta semana
    { id: "g", updatedAt: at(60 * 24 * 20) }, // antigas
  ];
  const groups = groupByDate(convs, now);
  assert.deepEqual(groups.map((g) => [g.label, g.items.map((i) => i.id)]), [
    ["Recentes", ["a", "b", "c"]],
    ["Hoje", ["d"]],
    ["Ontem", ["e"]],
    ["Esta semana", ["f"]],
    ["Mais antigas", ["g"]],
  ]);
});

test("groupByDate: sem intervalo de 30 min não há cabeça; com intervalo, há", () => {
  const now = new Date(2026, 9, 14, 12, 0, 0);
  const at = (minAgo) => new Date(now.getTime() - minAgo * 60000).toISOString();
  assert.deepEqual(groupByDate([{ id: "a", updatedAt: at(1) }, { id: "b", updatedAt: at(20) }], now).map((g) => g.label), ["Hoje"]);
  assert.deepEqual(groupByDate([{ id: "a", updatedAt: at(1) }, { id: "b", updatedAt: at(40) }], now).map((g) => g.label), ["Recentes", "Hoje"]);
});

test("prévia da conversa: a última mensagem numa linha, sem marcação; 'Você: ' quando é da pessoa", () => {
  assert.equal(previaDaConversa([]), "");
  assert.equal(previaDaConversa([{ role: "user", content: "oi" }, { role: "assistant", content: "**Olá!**\n\nComo posso *ajudar*?" }]), "Olá! Como posso ajudar?");
  assert.equal(previaDaConversa([{ role: "user", content: "resuma  o\nprojeto" }]), "Você: resuma o projeto");
  assert.equal(previaDaConversa([{ role: "assistant", content: "Veja:\n```js\nconst a = 1;\n```\nPronto, [o guia](https://x.y/z)." }]), "Veja: [código] Pronto, o guia.");
  // Bloco de código que não fechou (resposta interrompida) não vaza para a linha.
  assert.equal(previaDaConversa([{ role: "assistant", content: "```sh\nrm -rf" }]), "[código]");
  const longa = previaDaConversa([{ role: "assistant", content: "palavra ".repeat(40) }], 30);
  assert.ok(longa.length <= 30 && longa.endsWith("…"), longa);
  assert.equal(previaDaConversa([{ role: "assistant", content: "  \n " }]), "");
  // Só a marcação sai: sublinhado e asterisco no meio do texto ficam como a pessoa escreveu.
  assert.equal(previaDaConversa([{ role: "assistant", content: "Salvei em meu_arquivo_final.txt e 2*3 = 6" }]), "Salvei em meu_arquivo_final.txt e 2*3 = 6");
  assert.equal(previaDaConversa([{ role: "assistant", content: "## Resumo\n- **um** item\n> citação com `código` e _ênfase_" }]), "Resumo um item citação com código e ênfase");
  assert.equal(previaDaConversa([{ role: "user", content: "a > b | c # d" }]), "Você: a > b | c # d");
});

test("inicial do círculo: primeira letra ou número do título, em maiúscula", () => {
  assert.equal(inicialDe("plano de férias"), "P");
  assert.equal(inicialDe("  “élan” vital"), "É");
  assert.equal(inicialDe("3 ideias"), "3");
  assert.equal(inicialDe("🙂 …"), "•");
  assert.equal(inicialDe(""), "•");
});
