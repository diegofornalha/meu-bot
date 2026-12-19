// O nome de cada conta na tabela do rodízio do Claude Code Global (admin): número em cima, e-mail e dono embaixo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nomeDaConta } from "../../dist/renderer/admin/claude-global-page.js";

test("rodízio do global: com número, o e-mail desce para a segunda linha, com o dono quando há", () => {
  assert.deepEqual(nomeDaConta({ numero: 4, email: "ana@exemplo.com", rotulo: "c4" }, "box-1"), { titulo: "Conta 4", detalhe: "ana@exemplo.com · de box-1" });
  assert.deepEqual(nomeDaConta({ numero: 2, email: "root@exemplo.com", rotulo: "padrao" }, null), { titulo: "Conta 2", detalhe: "root@exemplo.com" });
});

test("rodízio do global: sem número, o e-mail (ou o rótulo) é o título; sem dono, não há segunda linha", () => {
  assert.deepEqual(nomeDaConta({ numero: null, email: "ana@exemplo.com", rotulo: "c4" }, "box-1"), { titulo: "ana@exemplo.com", detalhe: "de box-1" });
  assert.deepEqual(nomeDaConta({ numero: null, email: null, rotulo: "conta nova" }, null), { titulo: "conta nova", detalhe: "" });
});
