// O corpo do diagnóstico que o app manda (POST /conta/devices/:id/diagnostico): o que passa, o que é cortado e o resumo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DIAG_MAX_BYTES, DIAG_MAX_LINHA, DIAG_MAX_LINHAS, resumoParaGravar, validaDiagnostico } from "../dist/diagnostico-core.js";

const base = { v: 1, app: "meu-bot-staging", versao: "1.3.0-staging.9", commit: "bc566fa1", origem: "release", plataforma: "win32", arch: "x64", so: "10.0.26100", empacotado: true, wsl: null, ponte: null, atualizacao: null, erros: [], ambiente: [] };

test("diagnóstico válido passa inteiro; campo desconhecido é descartado", () => {
  const d = validaDiagnostico({ ...base, segredo: "x", wsl: { estado: "sem-sshd", texto: "Falta preparar", extra: 1, preparo: { ok: false, estado: "sem-sshd", erro: "apt falhou", em: "2026-12-02T03:00:00.000Z", log: ["a", "b"] } }, erros: ["2026-12-02 erro x"] });
  assert.equal("erro" in d, false);
  assert.deepEqual(d, { ...base, wsl: { estado: "sem-sshd", texto: "Falta preparar", preparo: { ok: false, estado: "sem-sshd", erro: "apt falhou", em: "2026-12-02T03:00:00.000Z", log: ["a", "b"] } }, erros: ["2026-12-02 erro x"] });
  assert.deepEqual(resumoParaGravar(d), { wslEstado: "sem-sshd", preparoOk: 0, erros: 1 });
});

test("o que foge do formato é recusado ou vira vazio, nunca gravado como veio", () => {
  for (const [corpo, erro] of [[null, "corpo inválido"], [[], "corpo inválido"], [{ ...base, v: 2 }, "versão do diagnóstico desconhecida"], [{ ...base, app: "Meu Bot!" }, "app fora do formato"], [{ ...base, versao: "1 2" }, "versão fora do formato"], [{ ...base, plataforma: "freebsd" }, "plataforma fora do formato"]])
    assert.deepEqual(validaDiagnostico(corpo), { erro }, JSON.stringify(corpo));
  // Estado do WSL desconhecido: o bloco inteiro sai (não dá para confiar no resto dele).
  assert.equal(validaDiagnostico({ ...base, wsl: { estado: "rm -rf", texto: "x" } }).wsl, null);
  // Preparo sem `ok` booleano: sem preparo. Data fora do ISO: null.
  assert.equal(validaDiagnostico({ ...base, wsl: { estado: "pronto", preparo: { ok: "sim" } } }).wsl.preparo, null);
  assert.equal(validaDiagnostico({ ...base, wsl: { estado: "pronto", preparo: { ok: true, em: "ontem" } } }).wsl.preparo.em, null);
  const d = validaDiagnostico({ ...base, commit: 7, so: { a: 1 }, empacotado: "sim", erros: "um erro", atualizacao: "   " });
  assert.deepEqual([d.commit, d.so, d.empacotado, d.erros, d.atualizacao], ["", "", false, [], null]);
  assert.deepEqual(resumoParaGravar(d), { wslEstado: null, preparoOk: null, erros: 0 });
});

test("corte: as últimas linhas, cada uma no tamanho, sem caracteres de controle, e o total dentro do teto", () => {
  const muitas = Array.from({ length: 100 }, (_, i) => `linha ${i}`);
  const d = validaDiagnostico({ ...base, erros: [...muitas, "x".repeat(1000), "com\u0000controle\u001b[31m", "", 5] });
  assert.equal(d.erros.length, DIAG_MAX_LINHAS - 2, "vazia e não-texto saem depois do corte das últimas 40");
  assert.equal(d.erros[0], "linha 64");
  assert.equal(d.erros.at(-2).length, DIAG_MAX_LINHA);
  assert.equal(d.erros.at(-1), "com controle [31m");
  // 40 linhas de erro e 40 de log no tamanho máximo, em letras de 3 bytes, passam do teto: as mais antigas saem.
  const gordas = Array.from({ length: 40 }, (_, i) => `${i}`.padStart(2, "0") + "ç".repeat(DIAG_MAX_LINHA));
  const g = validaDiagnostico({ ...base, wsl: { estado: "sem-sshd", texto: "", preparo: { ok: false, estado: "sem-sshd", erro: null, em: null, log: gordas } }, erros: gordas });
  assert.ok(new TextEncoder().encode(JSON.stringify(g)).length <= DIAG_MAX_BYTES);
  assert.ok(g.erros.length < 40 && g.erros.length > 0);
  assert.equal(g.erros.at(-1).slice(0, 2), "39", "ficam as mais novas");
  assert.equal(g.wsl.preparo.log.at(-1).slice(0, 2), "39");
});

test("a ponte Este computador: passa saneada; fase desconhecida tira o bloco; o log dela também cabe no teto", () => {
  const ponte = { fase: "erro", acesso: "completo", pasta: true, detalhe: "Preparando…", erro: "WSL ausente", log: ["a", "", 7, "b"], extra: "x" };
  assert.deepEqual(validaDiagnostico({ ...base, ponte }).ponte, { fase: "erro", acesso: "completo", pasta: true, detalhe: "Preparando…", erro: "WSL ausente", log: ["a", "b"] });
  assert.equal(validaDiagnostico({ ...base, ponte: { fase: "rm -rf" } }).ponte, null);
  assert.deepEqual(validaDiagnostico({ ...base, ponte: { fase: "ligada", acesso: "root", pasta: "sim", erro: "  " } }).ponte, { fase: "ligada", acesso: "pasta", pasta: false, detalhe: "", erro: null, log: [] });
  const gordas = Array.from({ length: 40 }, (_, i) => `${i}`.padStart(2, "0") + "ç".repeat(DIAG_MAX_LINHA));
  const g = validaDiagnostico({ ...base, ponte: { fase: "erro", log: gordas }, erros: gordas });
  assert.ok(new TextEncoder().encode(JSON.stringify(g)).length <= DIAG_MAX_BYTES);
  assert.ok(g.ponte.log.length > 0 && g.ponte.log.length < 40);
  assert.equal(g.ponte.log.at(-1).slice(0, 2), "39", "ficam as mais novas");
});

test("rede e sono: o campo ambiente passa saneado, app antigo que não manda vira lista vazia, e não conta como erro", () => {
  const d = validaDiagnostico({ ...base, erros: ["e1"], ambiente: ["sem internet", 7, "", "com\u0000controle", "x".repeat(1000)] });
  assert.deepEqual(d.ambiente.slice(0, 2), ["sem internet", "com controle"]);
  assert.equal(d.ambiente[2].length, DIAG_MAX_LINHA);
  assert.deepEqual(resumoParaGravar(d), { wslEstado: null, preparoOk: null, erros: 1 });
  const { ambiente: _fora, ...antigo } = base;
  assert.deepEqual(validaDiagnostico(antigo).ambiente, []);
  assert.deepEqual(validaDiagnostico({ ...base, ambiente: "sem internet" }).ambiente, []);
  assert.equal(validaDiagnostico({ ...base, ambiente: Array.from({ length: 100 }, (_, i) => `a${i}`) }).ambiente.length, DIAG_MAX_LINHAS);
});

test("rede e sono: no teto de bytes, as linhas de ambiente saem antes de qualquer linha de erro", () => {
  const gordas = Array.from({ length: 40 }, (_, i) => `${i}`.padStart(2, "0") + "ç".repeat(DIAG_MAX_LINHA));
  const g = validaDiagnostico({ ...base, erros: gordas.slice(0, 15), ambiente: gordas });
  assert.ok(new TextEncoder().encode(JSON.stringify(g)).length <= DIAG_MAX_BYTES);
  assert.equal(g.erros.length, 15, "os erros ficam inteiros");
  assert.ok(g.ambiente.length > 0 && g.ambiente.length < 40);
  assert.equal(g.ambiente.at(-1).slice(0, 2), "39", "ficam as mais novas");
});
