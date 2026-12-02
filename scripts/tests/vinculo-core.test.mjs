// O vínculo máquina × conta que o meu-bot-admin-gestao guarda de cada pessoa do suporte (main/admin/vinculo-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { juntarVinculo, parseVinculo } = createRequire(import.meta.url)("../../dist/main/admin/vinculo-core.js");
const M = "5d2c1c0a-3f1b-4a52-8b8e-1f2a3b4c5d6e";

test("vínculo do disco: campo fora do formato vira null; sem nada válido, não há vínculo", () => {
  assert.deepEqual(parseVinculo({ maquinaId: M, contaId: "conta-1", email: "Bia@Exemplo.com" }), { maquinaId: M, contaId: "conta-1", email: "bia@exemplo.com" });
  assert.deepEqual(parseVinculo({ maquinaId: "rm -rf /", contaId: "a b", email: "sem-arroba", extra: 1 }), null);
  assert.deepEqual(parseVinculo({ maquinaId: "x", contaId: "conta-1" }), { maquinaId: null, contaId: "conta-1", email: null });
  for (const x of [null, undefined, "x", 3, []]) assert.equal(parseVinculo(x), null);
});

test("juntar: o visto agora vence, o que não veio mantém o que se sabia", () => {
  const antes = { maquinaId: M, contaId: "conta-1", email: "bia@exemplo.com" };
  assert.deepEqual(juntarVinculo(antes, { maquinaId: null, contaId: null, email: null }), antes, "máquina fora do ar e API muda: nada se perde");
  assert.deepEqual(juntarVinculo(null, { maquinaId: M, contaId: null, email: null }), { maquinaId: M, contaId: null, email: null });
  assert.deepEqual(juntarVinculo(antes, { maquinaId: M, contaId: null, email: null }), antes);
  assert.deepEqual(juntarVinculo(antes, { maquinaId: M, contaId: "conta-2", email: null }), { maquinaId: M, contaId: "conta-2", email: null }, "trocou de conta: o e-mail antigo não fica na nova");
  assert.deepEqual(juntarVinculo(antes, { maquinaId: M, contaId: "conta-2", email: "ana@exemplo.com" }), { maquinaId: M, contaId: "conta-2", email: "ana@exemplo.com" });
  assert.equal(juntarVinculo(null, { maquinaId: null, contaId: null, email: null }), null);
});
