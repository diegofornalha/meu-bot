// A vitrine da página Módulos (faixa "Para quem cria", vistos, linha de origem e o guia de criar módulo), a parte pura.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { FAIXA, GUIA_DE_CRIAR, MANIFESTO_DE_EXEMPLO, PASSOS_DA_FAIXA, WHATSAPP_PUBLICAR, VISTOS_DE_IMPORTAR, fraseDoTopo, pedacosDaOrigem } from "../../dist/renderer/modulos/modulos-vitrine-core.js";
const req = createRequire(import.meta.url);
const { parseManifesto } = req("../../dist/main/modulos/modulos-core.js");
const { moduloDoRepo } = req("../../dist/main/modulos/modulos-importar-core.js");
const { linhaOrigem } = req("../../dist/main/modulos/modulos-fonte-core.js");

test("frase do topo: o compartilhado, o meu-bot e a página sem produto de módulos", () => {
  assert.equal(fraseDoTopo(true, true), "Cada módulo deixa seu compartilhado ainda mais poderoso.");
  assert.equal(fraseDoTopo(true, false), "Cada módulo deixa o seu meu-bot ainda mais poderoso.");
  assert.equal(fraseDoTopo(false, false), "O que já vem com o meu-bot nesta máquina.");
  assert.equal(fraseDoTopo(false, true), fraseDoTopo(false, false));
});

test("faixa: só promete o que existe; publicar e vender suporte abre o WhatsApp", () => {
  assert.deepEqual(PASSOS_DA_FAIXA.map((p) => p.acao), ["guia", "importar", "whatsapp"]);
  assert.deepEqual(PASSOS_DA_FAIXA.map((p) => p.selo), [null, null, null]);
  const u = new URL(WHATSAPP_PUBLICAR);
  assert.deepEqual([u.protocol, u.host, u.pathname], ["https:", "wa.me", "/5521938182339"]);
  assert.match(u.searchParams.get("text"), /publicar o meu módulo/);
  const promessa = `${FAIXA.titulo.join("")} ${FAIXA.texto}`;
  assert.doesNotMatch(promessa, /marketplace|suporte|vend/i, "a faixa não anuncia o que o app ainda não faz");
  assert.equal(VISTOS_DE_IMPORTAR.length, 3);
});

test("linha de origem: o repositório e o commit saem em pedaços, e juntos dão a linha do main", () => {
  const agora = Date.parse("2026-12-19T04:00:00Z");
  const linha = linhaOrigem("diegofornalha/meu-bot-compartilhado", "cc6f700", "2026-12-19T03:59:50Z", agora);
  const p = pedacosDaOrigem(linha, "diegofornalha/meu-bot-compartilhado");
  assert.deepEqual(p.map((x) => x.tipo), ["texto", "repositorio", "texto", "commit", "texto"]);
  assert.equal(p[1].texto, "diegofornalha/meu-bot-compartilhado");
  assert.equal(p[3].texto, "cc6f700");
  assert.equal(p.map((x) => x.texto).join(""), linha);
  // Sem commit, sem repositório na linha, repositório vazio: o texto fica inteiro.
  const semCommit = linhaOrigem("dono/nome", null, null, agora);
  assert.deepEqual(pedacosDaOrigem(semCommit, "dono/nome"), [{ tipo: "texto", texto: "Módulos de " }, { tipo: "repositorio", texto: "dono/nome" }]);
  assert.deepEqual(pedacosDaOrigem("Módulos de outro/lugar", "dono/nome"), [{ tipo: "texto", texto: "Módulos de outro/lugar" }]);
  assert.deepEqual(pedacosDaOrigem(linha, "").map((x) => x.tipo), ["texto", "commit", "texto"]);
  assert.deepEqual(pedacosDaOrigem("", "dono/nome"), []);
  // "commit" dentro do nome do repositório não vira commit.
  assert.deepEqual(pedacosDaOrigem("Módulos de dono/commit abcdef1", "dono/commit abcdef1").map((x) => x.tipo), ["texto", "repositorio"]);
});

test("guia: o modulos.json de exemplo é o que o app aceita como o repositório de um módulo", () => {
  const cru = JSON.parse(JSON.stringify(MANIFESTO_DE_EXEMPLO));
  assert.equal(parseManifesto(cru).modulos.length, 1);
  // É por aqui que o "Importar pelo link" lê o repositório: um módulo só, sem `repo`.
  const { produto, modulo: mod } = moduloDoRepo(cru);
  assert.equal(produto, "meu-bot-meu-modulo");
  // O guia fala dos três scripts pelos nomes que o manifesto de exemplo resolve.
  assert.deepEqual([mod.pasta, mod.instalar, mod.desinstalar, mod.testar], ["meu-modulo", "instalar.sh", "desinstalar.sh", "testar.sh"]);
  const criar = GUIA_DE_CRIAR.passos[0];
  assert.equal(criar.codigo, JSON.stringify(MANIFESTO_DE_EXEMPLO, null, 2));
  assert.deepEqual(criar.itens.map((i) => i.nome), ["modulos.json", mod.instalar, mod.desinstalar, mod.testar]);
});

test("guia: nenhum passo é 'em breve', e publicar é o último", () => {
  const selos = GUIA_DE_CRIAR.passos.map((p) => p.selo);
  assert.deepEqual(selos, [null, null, null, null]);
  assert.equal(GUIA_DE_CRIAR.passos.at(-1).titulo, PASSOS_DA_FAIXA.at(-1).rotulo);
});
