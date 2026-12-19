import test from "node:test";
import assert from "node:assert/strict";
import { inicialDe, iniciaisDe } from "../../dist/renderer/lib/conta-menu.js";

const conta = (nome, email = "ana@exemplo.com") => ({ nome, email });

test("iniciaisDe: nome e sobrenome dão duas letras; um nome só, ou só o e-mail, uma", () => {
  assert.equal(iniciaisDe(conta("Ana Lima")), "AL");
  assert.equal(iniciaisDe(conta("  ana   maria de  souza ")), "AS");
  assert.equal(iniciaisDe(conta("Élan Ávila")), "ÉÁ");
  assert.equal(iniciaisDe(conta("Ana")), "A");
  assert.equal(iniciaisDe(conta(null)), "A");
  assert.equal(iniciaisDe(null), "?");
  // A de uma letra continua a do menu e da barra da janela.
  assert.equal(inicialDe(conta("Ana Lima")), "A");
});
