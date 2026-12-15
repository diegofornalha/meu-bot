import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const s = require("../../backend-colima/suporte-mensagens.js");

const L = (o) => JSON.stringify({ v: 1, id: "a".repeat(16), conv: "conv_1234", via: "admin", texto: "Oi!", em: "2026-12-13T03:00:00.000Z", ...o });

test("lerMensagens: só linhas válidas, sem id repetido, via vira admin|mcp", () => {
  const conteudo = [
    L({}),
    L({ texto: "repetida" }), // mesmo id: fica a primeira
    L({ id: "b".repeat(16), via: "mcp" }),
    L({ id: "c".repeat(16), via: "outro" }),
    L({ id: "d".repeat(16), conv: "../etc" }),
    L({ id: "e".repeat(16), texto: "   " }),
    L({ id: "f".repeat(16), em: "ontem" }),
    L({ id: "XYZ" }),
    JSON.stringify({ v: 2, id: "1".repeat(16), conv: "c", texto: "x", em: "2026-12-13T03:00:00Z" }),
    "lixo",
    "",
  ].join("\n");
  const m = s.lerMensagens(conteudo);
  assert.deepEqual(m.map((x) => x.id), ["a".repeat(16), "b".repeat(16), "c".repeat(16)]);
  assert.equal(m[0].texto, "Oi!");
  assert.equal(m[1].via, "mcp");
  assert.equal(m[2].via, "admin");
  assert.equal(s.lerMensagens(undefined).length, 0);
});

test("texto longo é cortado no teto", () => {
  const m = s.mensagemDe(L({ texto: "x".repeat(s.TEXTO_MAX + 50) }));
  assert.equal(m.texto.length, s.TEXTO_MAX);
});

test("marcar: só ids que existem e ainda sem recibo; comEstado filtra por conversa", () => {
  const msgs = s.lerMensagens([L({}), L({ id: "b".repeat(16), conv: "outra_conv" })].join("\n"));
  const r1 = s.marcar({}, msgs, ["a".repeat(16), "z".repeat(16), 3], "2026-12-13T04:00:00Z");
  assert.equal(r1.mudou, 1);
  const r2 = s.marcar(r1.recibos, msgs, ["a".repeat(16)], "depois");
  assert.equal(r2.mudou, 0);
  assert.equal(r2.recibos["a".repeat(16)], "2026-12-13T04:00:00Z");
  const daConv = s.comEstado(msgs, r1.recibos, "conv_1234");
  assert.equal(daConv.length, 1);
  assert.equal(daConv[0].entregueEm, "2026-12-13T04:00:00Z");
  assert.deepEqual(s.lerRecibos({ ["a".repeat(16)]: "x", nada: "y", ["b".repeat(16)]: 5 }), { ["a".repeat(16)]: "x" });
});

test("caixa: lista pendentes, confirma e passa a listar só pela conversa", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "suporte-msg-"));
  try {
    const cx = s.caixa(dir);
    assert.deepEqual(cx.listar(), []);
    fs.writeFileSync(path.join(dir, "suporte-mensagens.jsonl"), `${L({})}\n${L({ id: "b".repeat(16) })}\n`);
    assert.equal(cx.listar().length, 2);
    assert.equal(cx.entregar(["a".repeat(16)]), 1);
    assert.deepEqual(cx.listar().map((m) => m.id), ["b".repeat(16)]);
    const daConv = cx.listar("conv_1234");
    assert.equal(daConv.length, 2);
    assert.ok(daConv[0].entregueEm);
    assert.equal(cx.entregar(["a".repeat(16)]), 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
