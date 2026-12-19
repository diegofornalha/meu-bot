// Vitrine do Marketplace no console (public/console/vitrine-core.js): categorias, situação, módulos previstos, os
// dois filtros com a busca, o endereço do filtro e a linha da dependência.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MODULOS_PREVISTOS, beneficiosDo, buscaComFiltro, categoriaDoItem, categoriasPresentes, comPrevistos, destaquesDa, filtroDaUrl, iconeDo, linhaDaDependencia, montarVitrine, situacaoDoItem } from "../public/console/vitrine-core.js";

const pro = { id: "pro", tipo: "plano", nome: "Pro", resumo: "O plano base", inclui: ["a", "b", "c", "d"], exige: null };
const comp = { id: "meu-bot-compartilhado", tipo: "app", nome: "Claude Code Compartilhado", resumo: "máquina compartilhada", exige: "Depois do pagamento, o módulo libera." };
const modelo = { id: "meu-bot-modelo-avancado", tipo: "app", nome: "Modelo mais avançado", resumo: "Fable", adicionalDe: { id: "meu-bot-compartilhado", nome: "Claude Code Compartilhado" }, exige: "É preciso ter o Claude Code Compartilhado ativo na mesma conta." };
const nav = { id: "meu-bot-navegador", tipo: "app", nome: "Navegador do agente", resumo: "navega", adicionalDe: { id: "meu-bot-compartilhado", nome: "Claude Code Compartilhado" } };
const maq = { id: "extra-maquina", tipo: "unidade", nome: "Mais uma máquina", resumo: "máquina", exige: "Vale junto com o Pro: precisa do plano ativo na mesma conta." };
const assento = { id: "extra-assento", tipo: "unidade", nome: "Mais um usuário", resumo: "pessoa", exige: "É preciso ter uma organização, e quem é a dona precisa do Pro ativo." };

test("vitrine: a categoria vem do nome técnico (módulo) e depois do tipo da ficha", () => {
  assert.deepEqual([pro, comp, modelo, nav, maq, { tipo: "ferramenta", id: "x" }].map(categoriaDoItem), ["plano", "apps", "adicionais", "modulos", "extras", "ferramentas"]);
});

test("vitrine: os módulos previstos entram como Em breve e saem quando o catálogo os vende", () => {
  const sem = comPrevistos([pro, comp]);
  assert.equal(sem.filter((i) => i.previsto).length, MODULOS_PREVISTOS.length);
  for (const p of sem.filter((i) => i.previsto)) { assert.equal(categoriaDoItem(p), "modulos"); assert.equal(p.centavos, 9700); assert.equal(situacaoDoItem(p, "disponivel"), "em-breve"); }
  const com = comPrevistos([pro, comp, nav]);
  assert.equal(com.filter((i) => i.id === "meu-bot-navegador").length, 1, "o do catálogo fica, o previsto sai");
  assert.equal(com.find((i) => i.id === "meu-bot-navegador").previsto, undefined);
  // O CRM não exige o Navegador (o WhatsApp e o crm.mjs do agente não o usam; só a extensão do Gmail mora nele).
  assert.equal(sem.find((i) => i.id === "meu-bot-crm-avulso").exigeNome, undefined);
  // A dependência entre previstos continua: o nome do que ele exige vira a linha.
  const dep = comPrevistos([], [{ id: "a", nome: "A", resumo: "", centavos: 9700 }, { id: "b", nome: "B", resumo: "", centavos: 9700, exige: "a" }]);
  assert.equal(linhaDaDependencia(dep.find((i) => i.id === "b")), "Exige o A");
  assert.deepEqual(destaquesDa(sem), [], "sem o catálogo vender, a faixa Mais procurados some");
  assert.deepEqual(destaquesDa(com).map((i) => i.id), ["meu-bot-navegador"]);
});

test("vitrine: a situação sai do selo da conta", () => {
  assert.deepEqual(["tem", "teste", "cortesia", "falta-liberar", "disponivel", "precisa-pro", "precisa-base"].map((k) => situacaoDoItem(comp, k)), ["tem", "tem", "tem", "tem", "disponivel", "disponivel", "disponivel"]);
});

test("vitrine: seções na ordem, filtros e busca combinam, seção vazia some", () => {
  const itens = comPrevistos([pro, comp, modelo, maq]);
  const sit = (i) => situacaoDoItem(i, i.id === "pro" || i.id === "meu-bot-compartilhado" ? "tem" : "disponivel");
  const todos = montarVitrine(itens, {}, sit);
  assert.deepEqual(todos.secoes.map((s) => s.chave), ["plano", "modulos", "apps", "adicionais", "extras"]);
  assert.equal(todos.total, itens.length);
  assert.equal(todos.contagens.modulos, MODULOS_PREVISTOS.length, "os seis módulos, Acervo incluído");
  const tem = montarVitrine(itens, { situacao: "tem" }, sit);
  assert.deepEqual(tem.secoes.map((s) => s.chave), ["plano", "apps"]);
  assert.equal(tem.contagens.modulos, 0, "o chip conta o que se veria com a situação escolhida");
  assert.deepEqual(montarVitrine(itens, { categoria: "modulos", situacao: "em-breve" }, sit).secoes.map((s) => s.itens.length), [MODULOS_PREVISTOS.length]);
  assert.deepEqual(montarVitrine(itens, { categoria: "modulos", busca: "crm" }, sit).secoes[0].itens.map((i) => i.id), ["meu-bot-crm-avulso"]);
  assert.deepEqual(montarVitrine(itens, { categoria: "modulos", busca: "acervo" }, sit).secoes[0].itens.map((i) => i.id), ["meu-bot-acervo"], "o Acervo é um Módulo");
  assert.equal(montarVitrine(itens, { categoria: "plano", situacao: "em-breve" }, sit).total, 0);
  assert.deepEqual(categoriasPresentes(itens).map((c) => c.chave), ["plano", "modulos", "apps", "adicionais", "extras"]);
});

test("vitrine: o filtro vive no endereço e o desconhecido volta a todos", () => {
  assert.deepEqual(filtroDaUrl("?categoria=modulos&situacao=em-breve"), { categoria: "modulos", situacao: "em-breve" });
  assert.deepEqual(filtroDaUrl("?categoria=<x>&situacao=1"), { categoria: "todos", situacao: "todos" });
  assert.deepEqual(filtroDaUrl(""), { categoria: "todos", situacao: "todos" });
  assert.equal(buscaComFiltro("", { categoria: "apps", situacao: "todos" }), "?categoria=apps");
  assert.equal(buscaComFiltro("?categoria=apps&ref=x", { categoria: "todos", situacao: "tem" }), "?ref=x&situacao=tem");
  assert.equal(buscaComFiltro("?categoria=apps", { categoria: "todos", situacao: "todos" }), "");
});

test("vitrine: a linha da dependência só quando o texto diz uma", () => {
  assert.equal(linhaDaDependencia(modelo), "Exige o Claude Code Compartilhado");
  assert.equal(linhaDaDependencia(maq), "Exige o Pro");
  assert.equal(linhaDaDependencia(assento), "Exige uma organização");
  assert.equal(linhaDaDependencia({ exige: "É preciso ter o Claude Code Compartilhado ativo na mesma conta. O modelo libera." }), "Exige o Claude Code Compartilhado");
  assert.equal(linhaDaDependencia(comp), null);
  assert.equal(linhaDaDependencia(pro), null);
});

test("vitrine: benefícios vêm do inclui (até 3) e todo item tem ícone", () => {
  assert.deepEqual(beneficiosDo(pro), ["a", "b", "c"]);
  assert.deepEqual(beneficiosDo(comp), []);
  for (const i of [...comPrevistos([pro, comp, modelo, maq, assento]), { id: "desconhecido", tipo: "app" }, { id: "f", tipo: "ferramenta" }]) { const { caminho, cor } = iconeDo(i); assert.ok(caminho.length > 10 && cor, i.id); }
});
