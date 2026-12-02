import test from "node:test";
import assert from "node:assert/strict";
import { archiveNoteText, avisoSemPrefixo } from "../../dist/renderer/lib/aviso-arquivo-core.js";

const base = { box: null, drive: null, aviso: null, resumo: false, mensagens: 12 };

test("avisoSemPrefixo: tira o \"resumo não atualizado:\" que o backend já manda; sem prefixo fica como veio", () => {
  assert.equal(avisoSemPrefixo("resumo não atualizado: o modelo não respondeu"), "o modelo não respondeu");
  assert.equal(avisoSemPrefixo("Resumo não atualizado:sem chave"), "sem chave");
  assert.equal(avisoSemPrefixo("o modelo não respondeu"), "o modelo não respondeu");
  // Só no começo: no meio da frase é texto do aviso.
  assert.equal(avisoSemPrefixo("falhou; resumo não atualizado: x"), "falhou; resumo não atualizado: x");
  assert.equal(avisoSemPrefixo("resumo não atualizado: "), null);
  assert.equal(avisoSemPrefixo(""), null);
  assert.equal(avisoSemPrefixo(null), null);
});

test("archiveNoteText: aviso com o prefixo do backend não repete \"resumo não atualizado\"", () => {
  const com = archiveNoteText({ ...base, aviso: "resumo não atualizado: o modelo não respondeu" });
  assert.equal(com.text, "Transcrição guardada no CRM no contato; resumo não atualizado (o modelo não respondeu). Google Drive não conectado: a cópia ficou só no CRM.");
  assert.equal(com.text.match(/resumo não atualizado/g).length, 1);
  assert.equal(archiveNoteText({ ...base, aviso: "o modelo não respondeu" }).text, com.text);
  assert.equal(archiveNoteText(base).text, "Transcrição guardada no CRM no contato; resumo não atualizado. Google Drive não conectado: a cópia ficou só no CRM.");
  assert.deepEqual({ bad: com.bad, semDrive: com.semDrive }, { bad: true, semDrive: true });
});

test("archiveNoteText: com resumo e cópia no Drive, diz a caixa e o caminho; semDrive só quando não houve cópia", () => {
  const ok = archiveNoteText({ box: { key: "b1", nome: "Maria" }, drive: "meu-bot / box / WhatsApp / Maria / conversa.md", aviso: null, resumo: true, mensagens: 3 });
  assert.deepEqual(ok, { text: "Conversa guardada no CRM na caixa \"Maria\" (3 mensagens, com resumo). Cópia no Google Drive: meu-bot / box / WhatsApp / Maria / conversa.md.", bad: false, semDrive: false });
  assert.equal(archiveNoteText({ ...base, resumo: true }).semDrive, true);
});
