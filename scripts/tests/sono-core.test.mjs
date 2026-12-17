import { test } from "node:test";
import assert from "node:assert/strict";
import { SALTO_MS, TIQUE_MS, saltoDoRelogio } from "../../dist/main/maquina/sono-core.js";

test("saltoDoRelogio: tique no prazo ou pouco atrasado não é sono; atraso de mais de três tiques é", () => {
  assert.equal(SALTO_MS >= 3 * TIQUE_MS, true);
  assert.equal(saltoDoRelogio(1_000, 1_000 + TIQUE_MS), 0);
  assert.equal(saltoDoRelogio(1_000, 1_000 + SALTO_MS), 0);
  assert.equal(saltoDoRelogio(1_000, 1_000 + SALTO_MS + 1), SALTO_MS + 1);
  // O Mac de 16 dez: 18 minutos entre dois tiques.
  assert.equal(saltoDoRelogio(0, 18 * 60_000), 18 * 60_000);
});

test("saltoDoRelogio: relógio que andou para trás, ou valor que não é número, não dispara", () => {
  assert.equal(saltoDoRelogio(10_000_000, 1_000), 0);
  assert.equal(saltoDoRelogio(Number.NaN, 1_000), 0);
  assert.equal(saltoDoRelogio(0, 50_000, 10_000), 50_000);
});
