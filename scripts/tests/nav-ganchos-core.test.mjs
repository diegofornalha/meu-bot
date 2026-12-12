// Ganchos do Navegador, parte pura (src/main/navegador/nav-ganchos-core.ts): o Referer dos pedidos feitos pela sessão
// da aba, os tipos de resposta que a sessão escuta e os cabeçalhos entregues a quem pediu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const m = createRequire(import.meta.url)("../../dist/main/navegador/nav-ganchos-core.js");

test("Referer como o navegador mandaria: inteiro na mesma origem, só a origem para outro site, nada de https para http", () => {
  assert.equal(m.refererPara("https://site.com/v/a.mp4", "https://site.com/assistir?v=9#t=3"), "https://site.com/assistir?v=9");
  assert.equal(m.refererPara("https://cdn.outro.com/a.mp4", "https://site.com/assistir?v=9"), "https://site.com/");
  assert.equal(m.refererPara("http://cdn.outro.com/a.mp4", "https://site.com/assistir"), null, "de https para http o navegador não manda");
  assert.equal(m.refererPara("https://cdn.outro.com/a.mp4", "https://usuario:senha@site.com/x"), "https://site.com/", "credencial do endereço nunca vai");
  assert.equal(m.refererPara("https://site.com/a.mp4", "https://usuario:senha@site.com/x"), "https://site.com/x");
  for (const pagina of [null, "", "about:blank", "chrome-extension://abc/popup.html", "lixo"]) assert.equal(m.refererPara("https://site.com/a.mp4", pagina), null, String(pagina));
});

test("tipos que a sessão escuta: a união dos inscritos, sem repetição e na mesma ordem venha como vier", () => {
  assert.deepEqual(m.uniaoDosTipos([]), []);
  assert.deepEqual(m.uniaoDosTipos([[], []]), []);
  assert.deepEqual(m.uniaoDosTipos([["xhr"], ["media", "xhr"]]), ["media", "xhr"]);
  assert.deepEqual(m.uniaoDosTipos([["media", "xhr"], ["xhr"]]), m.uniaoDosTipos([["xhr"], ["media"]]), "a ordem dos inscritos não muda a chave da escuta");
  assert.deepEqual(m.uniaoDosTipos([["xhr"]]), ["xhr"]);
});

test("cabeçalhos da resposta: nomes em minúsculas, um valor por nome", () => {
  assert.deepEqual(m.cabecalhosSimples({ "Content-Type": "video/mp4", "Set-Cookie": ["a=1", "b=2"], "content-length": ["10"] }), { "content-type": "video/mp4", "set-cookie": "a=1, b=2", "content-length": "10" });
  assert.deepEqual(m.cabecalhosSimples({}), {});
});
