// O bloco "Módulos gratuitos" da página Módulos (parte pura) e os tutoriais que dependem de uma página do plano.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { MODULOS_GRATIS, cartaoGratis } from "../../dist/renderer/modulos/modulos-gratis-core.js";
import { TUTORIAIS, emptyContext, tutorialTemPagina, visibleTutorials } from "../../dist/renderer/lib/tutoriais.js";
import { PAGINAS_DE_ADICIONAL } from "../../dist/shared/paginas-de-adicional.js";
const { MODULOS_LIVRES } = createRequire(import.meta.url)("../../backend-colima/licenca.js");

test("gratuitos: são os que a máquina aceita sem licença", () => {
  assert.deepEqual(MODULOS_GRATIS.map((m) => m.repositorio.split("/").at(-1)).sort(), [...MODULOS_LIVRES].sort());
});

test("cartão: em breve sem botão, publicado instala, na máquina abre", () => {
  const m = { ...MODULOS_GRATIS[0], publicado: false };
  assert.deepEqual(cartaoGratis(m, undefined), { selo: { texto: "Em breve", classe: "" }, acao: null });
  assert.deepEqual(cartaoGratis({ ...m, publicado: true }, undefined).acao, { tipo: "instalar", rotulo: "Instalar" });
  const ligado = { estado: { ligado: true }, desatualizado: false, teste: null, testar: null, versao: "0.1.0" };
  assert.deepEqual(cartaoGratis(m, ligado), { selo: { texto: "Ligado", classe: "pill-on" }, acao: { tipo: "abrir", rotulo: "Abrir" } }, "importado antes de publicar também abre");
});

test("tutoriais: sem o Navegador e o E-mail somem o 9, o 11 e o 14; com a página, ou pedidos pela ficha, ficam", () => {
  const nums = (filtro, sem) => visibleTutorials(emptyContext(), () => true, filtro, sem).map((t) => t.number);
  const todos = nums(null, []);
  assert.deepEqual(todos.filter((n) => !nums(null, PAGINAS_DE_ADICIONAL).includes(n)), [9, 11, 14]);
  assert.deepEqual(todos.filter((n) => !nums(null, ["gmail"]).includes(n)), [14]);
  assert.deepEqual(nums(["contas-cli"], ["navegador"]), [11]);
  // O que fica na conta grátis não manda a pessoa a uma página que ela não tem.
  for (const t of TUTORIAIS.filter((x) => x.oculto !== true && tutorialTemPagina(x, null, PAGINAS_DE_ADICIONAL)))
    for (const texto of [t.title, t.summary, ...t.steps.flatMap((s) => [s.title, s.text ?? ""])]) assert.doesNotMatch(texto, /\bAcervo\b|\bNavegador\b|página (Gmail|E-mail|Conta Google|Computador)/, t.id);
});
