// Limpeza do out/ da release: que versões passam da conta (instaladoresAntigos, scripts/release-core.mjs) e o que sai de
// verdade, que é só o que está igual no GitHub (scripts/release-limpar.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arquivosDoDerivado, instaladoresAntigos, VERSOES_NO_OUT } from "../release-core.mjs";
import { limparOut } from "../release-limpar.mjs";

/** Os cinco arquivos que uma versão deixa em out/, com os nomes que a release dá. */
const arquivos = (nome, versao) => arquivosDoDerivado({ nome, versao, arch: "arm64", windows: true }).lista;
const digest = (conteudo) => `sha256:${createHash("sha256").update(conteudo).digest("hex")}`;

test("instaladoresAntigos: de cada app ficam as 2 versões mais novas, com todos os arquivos delas", () => {
  assert.equal(VERSOES_NO_OUT, 2);
  const nomes = [8, 9, 10, 11].flatMap((n) => arquivos("meu-bot-staging", `1.17.0-staging.${n}`));
  assert.deepEqual(instaladoresAntigos(nomes).map((x) => x.nome), nomes.slice(0, 10), "a ordem é a dos números: a staging.10 é mais nova que a staging.9");
  assert.deepEqual(instaladoresAntigos(nomes)[0], { nome: "meu-bot-staging-1.17.0-staging.8-arm64.zip", app: "meu-bot-staging", versao: "1.17.0-staging.8" });
  assert.deepEqual(instaladoresAntigos(nomes, 4), []);
  assert.deepEqual([...new Set(instaladoresAntigos(["1.9.0", "1.10.0-staging.3", "1.10.0", "2.0.0-staging.1"].flatMap((v) => arquivos("meu-bot-x", v))).map((x) => x.versao))], ["1.9.0", "1.10.0-staging.3"], "a estável vale mais que o staging dela");
});

test("instaladoresAntigos: cada app conta sozinho, então a estável não sai por causa dos staging", () => {
  const nomes = [...arquivos("meu-bot", "1.16.0"), ...[1, 2, 3].flatMap((n) => arquivos("meu-bot-staging", `1.17.0-staging.${n}`)), ...arquivos("meu-bot-video-staging", "1.17.0-staging.1"), "meu-bot-admin-mac-1.15.0-arm64.zip", "meu-bot-admin-mac-1.16.0-arm64.zip"];
  assert.deepEqual(instaladoresAntigos(nomes).map((x) => x.nome), arquivos("meu-bot-staging", "1.17.0-staging.1"));
});

test("instaladoresAntigos: o que não é instalador da release nem entra na conta", () => {
  const outros = ["google-oauth.json", "google-oauth.json.sig", "notas-v1.0.0.md", "notas-meu-bot-x-staging-v1.0.0-staging.1.md", ".DS_Store", "meu-bot-darwin-arm64", "meu-bot-1.0.0-arm64-suporte.dmg", "meu-bot-1.0.0-arm64.zip.parcial", "meu-bot-arm64.zip"];
  assert.deepEqual(instaladoresAntigos([...outros, ...arquivos("meu-bot", "2.0.0"), ...arquivos("meu-bot", "3.0.0")], 0).filter((x) => outros.includes(x.nome)), []);
});

test("limparOut: só sai o instalador antigo que está igual no GitHub, no repositório do core ou no do derivado", () => {
  const raiz = mkdtempSync(join(tmpdir(), "limpar-"));
  try {
    const out = join(raiz, "out"); mkdirSync(out);
    const v = (n) => `1.0.0-staging.${n}`, core = (n) => arquivos("meu-bot-staging", v(n)), derivado = (n) => arquivos("meu-bot-x-staging", v(n));
    for (const nome of [1, 2, 3, 4].flatMap((n) => [...core(n), ...derivado(n)])) writeFileSync(join(out, nome), `conteúdo de ${nome}`);
    writeFileSync(join(out, "google-oauth.json"), "{}");
    // Com nome de instalador antigo, mas não são arquivos: uma pasta e um link.
    mkdirSync(join(out, "meu-bot-staging-0.9.0-arm64.zip")); symlinkSync(join(out, "google-oauth.json"), join(out, "meu-bot-staging-0.9.0-arm64.dmg"));
    const [diferente] = core(1), [ausente] = core(2);
    const consultas = [];
    const assets = (versao, repo) => {
      consultas.push(`${repo ?? "core"} ${versao}`);
      const n = Number(versao.split(".").at(-1));
      return (repo === null ? core(n) : derivado(n)).filter((nome) => nome !== ausente).map((name) => ({ name, digest: digest(name === diferente ? "outro conteúdo" : `conteúdo de ${name}`) }));
    };
    const antes = readdirSync(out).sort(), opcoes = { repos: [null, "dono/meu-bot-x-app"], assets };
    const saem = [...core(1), ...derivado(1), ...core(2), ...derivado(2)].filter((nome) => nome !== diferente && nome !== ausente).sort();

    const ensaio = limparOut(raiz, opcoes);
    assert.deepEqual(readdirSync(out).sort(), antes, "sem `apagar`, só confere");
    assert.deepEqual(consultas.sort(), ["core 1.0.0-staging.1", "core 1.0.0-staging.2", "dono/meu-bot-x-app 1.0.0-staging.1", "dono/meu-bot-x-app 1.0.0-staging.2"], "uma consulta por versão e repositório");

    const r = limparOut(raiz, { ...opcoes, apagar: true });
    assert.deepEqual(r, ensaio, "apaga exatamente o que o ensaio disse");
    assert.deepEqual([...r.saem].sort(), saem);
    assert.deepEqual([...r.ficam].sort(), [diferente, ausente].sort());
    assert.equal(r.bytes, saem.reduce((s, nome) => s + Buffer.byteLength(`conteúdo de ${nome}`), 0));
    assert.deepEqual(readdirSync(out).sort(), antes.filter((nome) => !saem.includes(nome)));
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});

test("limparOut: o arquivo é lido em blocos, e o maior que um bloco é conferido até o último byte", () => {
  const raiz = mkdtempSync(join(tmpdir(), "limpar-"));
  try {
    const out = join(raiz, "out"); mkdirSync(out);
    for (const nome of ["1.0.0", "1.1.0", "1.2.0"].flatMap((v) => arquivos("meu-bot", v))) writeFileSync(join(out, nome), nome);
    const [igual, mudado, ...outros] = arquivos("meu-bot", "1.0.0"), grande = Buffer.alloc(2.5 * 1024 * 1024, "instalador"), quase = Buffer.from(grande);
    quase[quase.length - 1] ^= 1;
    writeFileSync(join(out, igual), grande); writeFileSync(join(out, mudado), quase);
    const assets = () => [igual, mudado].map((name) => ({ name, digest: digest(grande) }));
    const { saem, ficam, bytes } = limparOut(raiz, { repos: [null], assets });
    assert.deepEqual([saem, [...ficam].sort(), bytes], [[igual], [mudado, ...outros].sort(), grande.length]);
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});

test("limparOut: sem resposta do GitHub nada sai; sem nada antigo, nem pergunta; sem out/, não falha", () => {
  const raiz = mkdtempSync(join(tmpdir(), "limpar-"));
  try {
    const perguntou = () => assert.fail("não havia o que conferir");
    assert.deepEqual(limparOut(raiz, { apagar: true, repos: [null], assets: perguntou }), { saem: [], ficam: [], bytes: 0 });
    const out = join(raiz, "out"); mkdirSync(out);
    for (const nome of ["1.0.0", "1.1.0"].flatMap((v) => arquivos("meu-bot", v))) writeFileSync(join(out, nome), nome);
    assert.deepEqual(limparOut(raiz, { apagar: true, repos: [null], assets: perguntou }), { saem: [], ficam: [], bytes: 0 });
    for (const nome of arquivos("meu-bot", "1.2.0")) writeFileSync(join(out, nome), nome);
    const antes = readdirSync(out);
    assert.deepEqual(limparOut(raiz, { apagar: true, repos: [null], assets: () => [] }), { saem: [], ficam: antes.filter((n) => n.includes("-1.0.0-")), bytes: 0 });
    assert.deepEqual(readdirSync(out), antes);
  } finally { rmSync(raiz, { recursive: true, force: true }); }
});
