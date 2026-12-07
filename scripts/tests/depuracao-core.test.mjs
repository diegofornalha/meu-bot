import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoBatimento, linhaEvento, rotuloBuild, rotuloReversos, rotuloTunel, textoSaude } from "../../dist/renderer/lib/depuracao-core.js";
import { createRequire } from "node:module";
const { pontoDoResultado, marcasDoResultado, MARCAS_MAX, abaDaAcao } = createRequire(import.meta.url)("../../dist/main/app/depuracao-core.js");

test("batimento: ok até 3 s sem tique; depois conta os segundos; sem tique nenhum é 'não ok' com 0 s", () => {
  assert.deepEqual(estadoBatimento(10_000, 12_999), { ok: true, segundos: 2 });
  assert.deepEqual(estadoBatimento(10_000, 13_000), { ok: false, segundos: 3 });
  assert.deepEqual(estadoBatimento(10_000, 22_500), { ok: false, segundos: 12 });
  assert.deepEqual(estadoBatimento(null, 5), { ok: false, segundos: 0 });
  assert.deepEqual(estadoBatimento(10_000, 9_000), { ok: true, segundos: 0 }, "relógio atrasado não vira travamento");
  assert.equal(estadoBatimento(10_000, 14_000, 5000).ok, true, "limiar configurável");
  assert.equal(textoSaude({ ok: true, segundos: 0 }, "x"), "main ok");
  assert.equal(textoSaude({ ok: false, segundos: 12 }, "contaStatus(meu-root-root)"), "main sem responder há 12 s · última marca: contaStatus(meu-root-root)");
  assert.equal(textoSaude({ ok: false, segundos: 4 }, null), "main sem responder há 4 s");
});

test("rótulos: build com branch e commit, só versão sem build.json, 'dev' em dev; túnel; reversos", () => {
  assert.equal(rotuloBuild("0.4.0", { commit: "18fb6f9", branch: "navegador-recarrega-aba-ao-fechar" }), "v0.4.0 · navegador-recarrega-aba-ao-fechar · 18fb6f9");
  assert.equal(rotuloBuild("0.4.0", { commit: "", branch: "" }), "v0.4.0", "empacotado antes do build.json");
  assert.equal(rotuloBuild("0.4.0", null), "v0.4.0");
  assert.equal(rotuloBuild("0.4.0", { commit: "dev", branch: "dev" }), "v0.4.0 · dev");
  assert.equal(rotuloBuild("", null), "v?");
  assert.equal(rotuloTunel("ready"), "túnel ativo"); assert.equal(rotuloTunel("connecting"), "túnel conectando…"); assert.equal(rotuloTunel(null), "túnel: ?");
  // fora do "ativo" o motivo vai junto, cortado em 70 caracteres (o que a pill também mostra)
  assert.equal(rotuloTunel("degraded", "o backend desta máquina não está respondendo na porta 8083 (ECONNRESET: o túnel entrou, mas ninguém escuta nessa porta)"), "túnel instável: o backend desta máquina não está respondendo na porta 8083 (ECONNRESET");
  assert.equal(rotuloTunel("degraded", ""), "túnel instável"); assert.equal(rotuloTunel("ready", "qualquer"), "túnel ativo");
  assert.equal(rotuloTunel("connecting", "VM sem resposta; tentando de novo em 3 s (1ª vez)…"), "túnel conectando: VM sem resposta; tentando de novo em 3 s (1ª vez)…");
  assert.equal(rotuloReversos(38547, 50029), "nav :38547 · gmail :50029"); assert.equal(rotuloReversos(null, 50029), "gmail :50029"); assert.equal(rotuloReversos(null, null), "");
});

test("linha do fluxo: hora, origem, dono, rota, ✗ no erro e o resumo", () => {
  const hora = () => "15:40:02";
  assert.equal(linhaEvento({ em: 0, origem: "navegador", dono: "agente (meu-bot)", rota: "/fechar", ok: true, resumo: "fechou aba 5 → recarregou [4]" }, hora), "15:40:02 navegador (agente (meu-bot)) /fechar: fechou aba 5 → recarregou [4]");
  assert.equal(linhaEvento({ em: 0, origem: "nota", dono: null, rota: "/nota", ok: false, resumo: "x" }, hora), "15:40:02 nota /nota ✗: x");
});

test("pontoDoResultado: o ponto real do clicar/digitar só passa inteiro e dentro da página; o resto é null", () => {
  assert.deepEqual(pontoDoResultado({ ok: true, ponto: { aba: 7, x: 100.4, y: 50.6, vw: 1200, vh: 800 } }), { aba: 7, x: 100, y: 51, vw: 1200, vh: 800 });
  for (const r of [null, {}, { ponto: null }, { ponto: { aba: 7, x: 1, y: 1, vw: 0, vh: 10 } }, { ponto: { aba: 7, x: -1, y: 1, vw: 10, vh: 10 } },
    { ponto: { aba: 7, x: 11, y: 1, vw: 10, vh: 10 } }, { ponto: { aba: 1.5, x: 1, y: 1, vw: 10, vh: 10 } }, { ponto: { aba: 7, x: "1", y: 1, vw: 10, vh: 10 } }, { ponto: { aba: 7, x: NaN, y: 1, vw: 10, vh: 10 } }])
    assert.equal(pontoDoResultado(r), null, JSON.stringify(r));
});

test("marcasDoResultado: as marcas do /ler só passam conferidas; item torto ou fora da área sai; teto de MARCAS_MAX", () => {
  const ok = { aba: 7, vw: 1200, vh: 800, itens: [{ n: 1, x: 10.4, y: 20.6, rotulo: "  Fechar \n agora " }, { n: 2, x: 1300, y: 5, rotulo: "fora" }, { n: 0, x: 1, y: 1, rotulo: "n inválido" }, { n: 3, x: "1", y: 1, rotulo: "x torto" }, null, { n: 4, x: 1200, y: 800 }] };
  assert.deepEqual(marcasDoResultado({ title: "t", marcas: ok }), { aba: 7, vw: 1200, vh: 800, itens: [{ n: 1, x: 10, y: 21, rotulo: "Fechar agora" }, { n: 4, x: 1200, y: 800, rotulo: "" }] });
  const cheio = { aba: 7, vw: 100, vh: 100, itens: Array.from({ length: 90 }, (_, i) => ({ n: i + 1, x: 1, y: 1, rotulo: "x".repeat(90) })) };
  const r = marcasDoResultado({ marcas: cheio });
  assert.equal(r.itens.length, MARCAS_MAX); assert.equal(r.itens[0].rotulo.length, 40);
  for (const lixo of [null, {}, { marcas: null }, { marcas: { aba: 7, vw: 10, vh: 10 } }, { marcas: { aba: 1.5, vw: 10, vh: 10, itens: [] } }, { marcas: { aba: 7, vw: 0, vh: 10, itens: [{ n: 1, x: 1, y: 1 }] } }, { marcas: { aba: 7, vw: 10, vh: 10, itens: [] } }, { marcas: { aba: 7, vw: 10, vh: 10, itens: [{ n: 1, x: 11, y: 1 }] } }])
    assert.equal(marcasDoResultado(lixo), null, JSON.stringify(lixo));
});

test("abaDaAcao: a aba da resposta, do ponto, das marcas ou a pedida, nessa ordem; sem nenhuma é null", () => {
  assert.equal(abaDaAcao({ aba: 3 }, { ok: true, aba: 7 }), 7);
  assert.equal(abaDaAcao({}, { ok: true, ponto: { aba: 5, x: 1, y: 1, vw: 10, vh: 10 } }), 5);
  assert.equal(abaDaAcao({}, { title: "t", marcas: { aba: 9, vw: 10, vh: 10, itens: [] } }), 9);
  assert.equal(abaDaAcao({ aba: 3 }, { ok: true }), 3);
  for (const [c, r] of [[{}, { ok: true }], [{}, null], [{ aba: "3" }, {}], [{ aba: 1.5 }, {}], [{ aba: 0 }, {}]]) assert.equal(abaDaAcao(c, r), null, JSON.stringify([c, r]));
});

test("ação da pessoa: o nome do controle vai ao fluxo sem e-mail, cortado, e sem o texto da conversa", async () => {
  const { rotuloDoControle, rotuloDoAtalho } = await import("../../dist/renderer/lib/depuracao-core.js");
  const c = (x) => rotuloDoControle({ tag: "button", id: "", aria: null, titulo: null, texto: "", naConversa: false, ...x });
  assert.equal(c({ texto: "  Resetar\n tutoriais ", id: "tut-reset-todos" }), "Resetar tutoriais (#tut-reset-todos)");
  assert.equal(c({ aria: "Nova conversa", texto: "+" }), "Nova conversa (button)", "o aria-label vale mais que o texto");
  assert.equal(c({ titulo: "Fechar aba" }), "Fechar aba (button)");
  assert.equal(c({ id: "tv-skip" }), "#tv-skip");
  assert.equal(c({ tag: "a" }), "a");
  assert.equal(c({ texto: "fulano.silva+x@gmail.com · Pro" }), "‹e-mail› · Pro (button)");
  assert.equal(c({ texto: "x".repeat(80) }), `${"x".repeat(59)}… (button)`);
  assert.equal(c({ tag: "a", texto: "https://segredo.exemplo/abc", naConversa: true }), "link na conversa");
  assert.equal(c({ texto: "Copiar a senha 1234", naConversa: true }), "controle na conversa");
  assert.equal(c({ texto: "Contrato do cliente Fulano", aria: "Abrir Contrato do cliente Fulano", naLista: "sidebar-list" }), "item de #sidebar-list", "título de conversa não vai ao log");
  assert.equal(c({ texto: "Conversa 1", id: "tab-3", naLista: "tabs" }), "item de #tabs (#tab-3)");
  assert.equal(c({ texto: "Buscar", id: "btn-palette", naLista: null }), "Buscar (#btn-palette)");
  const t = (x) => rotuloDoAtalho({ key: "k", meta: false, ctrl: false, alt: false, shift: false, ...x });
  assert.equal(t({ meta: true }), "Cmd+K");
  assert.equal(t({ ctrl: true, shift: true, key: "Enter" }), "Ctrl+Shift+Enter");
  assert.equal(t({ key: "Escape" }), "Esc");
  assert.equal(t({}), null, "tecla solta é digitação: nunca entra");
  assert.equal(t({ shift: true, key: "A" }), null);
  assert.equal(t({ meta: true, key: "Meta" }), null, "só o modificador não é atalho");
});
