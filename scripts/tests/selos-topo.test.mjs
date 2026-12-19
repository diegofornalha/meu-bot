// Selos da barra do topo (19 dez 2026): PRO suave no tom do Pro, DEPURAÇÃO ligada em âmbar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../src/renderer/style.css", import.meta.url), "utf8");

test("PRO suave e DEPURAÇÃO ligada em âmbar", () => {
  assert.match(css, /\.badge\.pro \{[^}]*background: var\(--pro-suave\); color: var\(--pro\);/);
  assert.match(css, /\.badge\.dep\.on \{[^}]*color: var\(--warn\);[^}]*background: var\(--warn-suave\);/);
});
