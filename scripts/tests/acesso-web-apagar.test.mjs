// Apagar conversa pelo celular (atender.ts): usa a mesma exclusão da janela, avisa a janela e só vale para conversa que existe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url), raiz = path.join(import.meta.dirname, "../.."), alvo = path.join(raiz, "dist/main/acesso-web/atender.js");
test("apaga a conversa pedida, avisa a janela dela e recusa a que não existe", (t) => {
  const feitas = [], avisos = [], carregar = Module._load, convs = { a: { id: "a", host: "maq", closed: false }, b: { id: "b", host: "maq", closed: true } };
  const falsos = { "../maquina/localBackend": { LOCAL_HOST: "local" }, "../app/variant": { caps: () => ({ chat: true }) }, "../app/windows": { sendToHost: (...x) => avisos.push(x) }, "../conversa/conversation": { getConversation: (id) => convs[id], maquinasComConversa: () => ["maq"] }, "../conversa/envio": {}, "../conversa/excluir": { excluirConversa: (...x) => feitas.push(x) }, "../controle-remoto/estado": { conversasDaMaquina: () => [] }, "../maquina/tunnel": { log() {} } };
  Module._load = function (nome, pai, ...r) { return pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  t.after(() => { Module._load = carregar; delete require.cache[alvo]; }); delete require.cache[alvo];
  const { atenderPedido } = require(alvo);
  assert.equal(atenderPedido({ id: 1, c: "listar" }).apaga, true);
  assert.deepEqual(atenderPedido({ id: 2, c: "apagar", conversa: "a" }), { ok: true }); assert.deepEqual(feitas, [["maq", "a"]]); assert.deepEqual(avisos, [["maq", "chat:da-web-apagou", { conversationId: "a" }]]);
  for (const x of ["b", "zzz"]) assert.throws(() => atenderPedido({ id: 3, c: "apagar", conversa: x }), /não existe mais/); assert.equal(feitas.length, 1);
});
test("a janela e o celular apagam pelo mesmo caminho, e a página só mostra a lixeira se o app souber apagar", () => {
  const ler = (f) => readFileSync(path.join(raiz, f), "utf8");
  assert.match(ler("src/main/ipc/client.ts"), /"chat:delete"[\s\S]{0,160}excluirConversa\(/); assert.match(ler("conta-api/public/remoto/remoto.js"), /if \(podeApagar\) li\.append\(lixeira\(c\)\)/);
});
