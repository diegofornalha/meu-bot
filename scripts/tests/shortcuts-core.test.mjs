// Atalhos na área de trabalho, a parte pura: nome do arquivo por plataforma, a marca e o .ico do Windows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { MARCA_DO_ATALHO, arquivoDoAtalho, descricaoDoAtalho, textoDaMarca, lerMarca, arquivoSeguro, arquivoDoIcone, ehIconeDoAtalho, TAMANHOS_DO_ICO, pngsParaIco, imagensDoIco, maiorPngDoIco } = createRequire(import.meta.url)("../../dist/main/app/shortcuts-core.js");

test("o atalho na mesa: applet no macOS, .lnk no Windows", () => {
  assert.equal(arquivoDoAtalho("agente-box", "darwin"), "agente-box.app");
  assert.equal(arquivoDoAtalho("agente-box", "win32"), "agente-box.lnk");
  assert.equal(arquivoDoAtalho("aliviar agente-box", "win32"), "aliviar agente-box.lnk");
});

test("a marca diz de quem é o atalho: o nome tem de bater inteiro, e o emoji é opcional", () => {
  assert.equal(descricaoDoAtalho("agente-box"), `${MARCA_DO_ATALHO} agente-box`);
  assert.deepEqual(lerMarca(textoDaMarca("agente-box", "🦊"), "agente-box"), { ok: true, emoji: "🦊" });
  assert.deepEqual(lerMarca(`${MARCA_DO_ATALHO} agente-box\n`, "agente-box"), { ok: true, emoji: null });
  // A marca de outro atalho (ou de um nome que só começa igual) não vale para este.
  assert.equal(lerMarca(textoDaMarca("agente-box-2", "🦊"), "agente-box").ok, false);
  assert.equal(lerMarca(textoDaMarca("aliviar agente-box", "🧯"), "agente-box").ok, false);
  assert.equal(lerMarca("um texto qualquer", "agente-box").ok, false);
  assert.equal(lerMarca("", "agente-box").ok, false);
});

test("o nome do arquivo do ícone não leva espaço nem barra", () => {
  assert.equal(arquivoSeguro("aliviar agente-box"), "aliviar_agente-box");
  assert.equal(arquivoSeguro("agente.box_1"), "agente.box_1");
  assert.equal(arquivoSeguro("a/b\\c:d"), "a_b_c_d");
});

test(".ico: cabeçalho, uma entrada por imagem com tamanho e posição certos, e os PNG em seguida", () => {
  const png = (n, byte) => new Uint8Array(n).fill(byte);
  const imagens = [{ px: 16, png: png(10, 1) }, { px: 48, png: png(20, 2) }, { px: 256, png: png(30, 3) }];
  const ico = pngsParaIco(imagens);
  assert.equal(ico.length, 6 + 16 * 3 + 10 + 20 + 30);
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
  const entrada = (n) => { const e = 6 + 16 * n; return { l: ico.readUInt8(e), a: ico.readUInt8(e + 1), planos: ico.readUInt16LE(e + 4), bits: ico.readUInt16LE(e + 6), tam: ico.readUInt32LE(e + 8), pos: ico.readUInt32LE(e + 12) }; };
  assert.deepEqual(entrada(0), { l: 16, a: 16, planos: 1, bits: 32, tam: 10, pos: 54 });
  assert.deepEqual(entrada(1), { l: 48, a: 48, planos: 1, bits: 32, tam: 20, pos: 64 });
  // 256 px é gravado como 0, como o formato pede.
  assert.deepEqual(entrada(2), { l: 0, a: 0, planos: 1, bits: 32, tam: 30, pos: 84 });
  assert.deepEqual([...ico.subarray(54, 64)], Array(10).fill(1));
  assert.deepEqual([...ico.subarray(84)], Array(30).fill(3));
  assert.equal(imagensDoIco(ico), 3);
  assert.deepEqual([...maiorPngDoIco(ico)], Array(30).fill(3));
  assert.equal(maiorPngDoIco(new Uint8Array(3)), null);
  assert.equal(imagensDoIco(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])), null);
  assert.equal(imagensDoIco(new Uint8Array(3)), null);
  assert.throws(() => pngsParaIco([]), /pelo menos uma imagem/);
  assert.throws(() => pngsParaIco([{ px: 512, png: png(1, 0) }]), /inválido/);
  assert.deepEqual([...TAMANHOS_DO_ICO], [16, 24, 32, 48, 64, 256]);
});

test("o ícone de um atalho: um arquivo por criação, e o de uma máquina não se confunde com o de outra de nome parecido", () => {
  assert.equal(arquivoDoIcone("agente-box", 36 ** 3 + 1), "agente-box-1001.ico");
  assert.equal(arquivoDoIcone("aliviar agente-box", 35), "aliviar_agente-box-z.ico");
  const carimbo = Date.now();
  assert.equal(ehIconeDoAtalho(arquivoDoIcone("agente", carimbo), "agente"), true);
  assert.equal(ehIconeDoAtalho(arquivoDoIcone("aliviar agente-box", carimbo), "aliviar agente-box"), true);
  // O defeito que a revisão achou: pelo prefixo, remover "agente" levava os ícones de "agente-box".
  assert.equal(ehIconeDoAtalho(arquivoDoIcone("agente-box", carimbo), "agente"), false);
  assert.equal(ehIconeDoAtalho(arquivoDoIcone("agente", carimbo), "agente-box"), false);
  assert.equal(ehIconeDoAtalho(arquivoDoIcone("agente-box", carimbo), "agente-box"), true);
  for (const f of ["agente.ico", "agente-.ico", "agente-ABC.ico", "agente-abc.txt", "agente-abc.ico.bak", "outro-abc.ico", "agente_abc.ico"]) assert.equal(ehIconeDoAtalho(f, "agente"), false, f);
});
