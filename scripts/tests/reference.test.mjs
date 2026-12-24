import { test } from "node:test";
import assert from "node:assert/strict";
import { caminhoDaPagina, moduloReferenceText } from "../../dist/renderer/lib/reference.js";

const pagina = { rotulo: "Estúdio Flovatar · Curtos", porta: 8884, caminho: "/" };
const base = { id: "video-flovatar", versao: "0.29.1", estado: { versao: "0.29.1" }, pagina, repo: null, origem: null };
const COMMIT = "c2cfb78fb7984b8ef882c6236a4e50ae7617ded8";

test("moduloReferenceText: módulo importado pelo link diz máquina, id, aba, versão, repositório@commit, porta e tela", () => {
  const m = { ...base, repo: { url: "https://github.com/diegofornalha/meu-bot-video-flovatar.git", commit: COMMIT }, origem: { repositorio: "diegofornalha/meu-bot-video-flovatar", commit: COMMIT } };
  assert.equal(
    moduloReferenceText(m, "meu-box-compartilhado", { repositorio: "", commit: null }, "http://127.0.0.1:53211/"),
    "módulo · meu-box-compartilhado · video-flovatar · Estúdio Flovatar · Curtos · v0.29.1 · diegofornalha/meu-bot-video-flovatar@c2cfb78 · porta 8884 · /",
  );
});

test("moduloReferenceText: de onde veio: o repo do agregador, senão o repositório do produto, senão nada", () => {
  const doAgregador = { ...base, repo: { url: "https://fulano:segredo@github.com/dono/modulo.git", commit: COMMIT } };
  const linha = moduloReferenceText(doAgregador, "colima", { repositorio: "dono/agregador", commit: "1234567890" }, null);
  assert.match(linha, / · dono\/modulo@c2cfb78 · /);
  assert.doesNotMatch(linha, /segredo|fulano/, "usuário e senha da URL nunca saem no ID");
  assert.match(moduloReferenceText(base, "colima", { repositorio: "dono/produto", commit: "1a56cb3ffff" }, null), / · v0\.29\.1 · dono\/produto@1a56cb3 · porta 8884 · \/$/);
  assert.match(moduloReferenceText(base, "colima", { repositorio: "dono/produto", commit: null }, null), / · dono\/produto · porta 8884/);
  assert.equal(moduloReferenceText(base, "colima", null, null), "módulo · colima · video-flovatar · Estúdio Flovatar · Curtos · v0.29.1 · porta 8884 · /");
  assert.match(moduloReferenceText({ ...base, repo: { url: "https://git.exemplo.com/dono/modulo.git", commit: COMMIT } }, "colima", null, null), / · https:\/\/git\.exemplo\.com\/dono\/modulo@c2cfb78 · /);
});

test("moduloReferenceText: a versão é a instalada; nunca instalado, a do manifesto; sem página, só o módulo", () => {
  assert.match(moduloReferenceText({ ...base, versao: "0.30.0" }, "colima", null, null), / · v0\.29\.1 · /);
  assert.match(moduloReferenceText({ ...base, estado: { versao: null } }, "colima", null, null), / · v0\.29\.1 · /);
  assert.equal(moduloReferenceText({ ...base, pagina: null }, "colima", null, "http://127.0.0.1:1/x"), "módulo · colima · video-flovatar · v0.29.1");
});

test("caminhoDaPagina: caminho e fragmento da tela aberta, sem a query nem o host do túnel", () => {
  assert.equal(caminhoDaPagina("http://127.0.0.1:53211/videos/v001?token=abc&email=a@b.c#audio", "/"), "/videos/v001#audio");
  assert.equal(caminhoDaPagina("http://127.0.0.1:53211/", "/painel"), "/");
  assert.equal(caminhoDaPagina(null, "/painel"), "/painel");
  assert.equal(caminhoDaPagina("", "/painel"), "/painel");
  assert.equal(caminhoDaPagina("não é endereço", "/painel"), "/painel");
  assert.match(moduloReferenceText(base, "colima", null, "http://127.0.0.1:53211/videos/v001?x=1#audio"), / · porta 8884 · \/videos\/v001#audio$/);
});
