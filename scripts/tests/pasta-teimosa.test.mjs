// Apagar e trocar a pasta de um clone do git com a teimosia que o Windows pede (main/modulos/pasta-teimosa.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const { apagarPasta, moverPasta, soltarSomenteLeitura, trocarPasta } = createRequire(import.meta.url)("../../dist/main/modulos/pasta-teimosa.js");
const semEspera = { esperar: async () => {} };
const eperm = (caminho) => Object.assign(new Error(`EPERM, Permission denied: '${caminho}'`), { code: "EPERM" });

test("apaga de verdade uma pasta com arquivos e pastas somente leitura, como os pacotes de um clone do git", async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "pasta-teimosa-"));
  try {
    const clone = path.join(raiz, "produto.baixando"), pack = path.join(clone, ".git", "objects", "pack");
    fs.mkdirSync(pack, { recursive: true });
    fs.writeFileSync(path.join(pack, "pack-1.pack"), "x"); fs.writeFileSync(path.join(pack, "pack-1.idx"), "y");
    fs.chmodSync(path.join(pack, "pack-1.pack"), 0o444); fs.chmodSync(path.join(pack, "pack-1.idx"), 0o444);
    fs.chmodSync(pack, 0o555); // pasta somente leitura: aqui o rm recusa, como o Windows recusa o arquivo somente leitura
    await apagarPasta(clone, fs, semEspera);
    assert.equal(fs.existsSync(clone), false);
    await apagarPasta(clone, fs, semEspera); // não existir não é erro
  } finally { soltarSomenteLeitura(raiz); fs.rmSync(raiz, { recursive: true, force: true }); }
});

test("recusada, solta o somente leitura, espera cada vez mais e tenta de novo; esgotado, lança o último erro", async () => {
  const esperas = []; const soltos = []; let recusas = 3; let chamadas = 0;
  const f = {
    rmSync: (p) => { chamadas++; if (recusas-- > 0) throw eperm(p); },
    lstatSync: (p) => ({ isSymbolicLink: () => p.endsWith("link"), isDirectory: () => !p.includes(".") }),
    readdirSync: (p) => (p === "/m/x" ? ["a.pack", "sub", "link"] : p === "/m/x/sub" ? ["b.idx"] : []),
    chmodSync: (p, modo) => { soltos.push(`${p} ${modo.toString(8)}`); },
    renameSync: () => {},
  };
  await apagarPasta("/m/x", f, { esperaMs: 100, esperar: async (ms) => { esperas.push(ms); } });
  assert.equal(chamadas, 4); assert.deepEqual(esperas, [100, 200, 300]);
  assert.deepEqual(soltos.slice(0, 4), ["/m/x 700", "/m/x/a.pack 600", "/m/x/sub 700", "/m/x/sub/b.idx 600"], "o link simbólico não é tocado nem seguido");
  recusas = 99; chamadas = 0;
  await assert.rejects(apagarPasta("/m/x", f, { tentativas: 3, ...semEspera }), /EPERM, Permission denied/);
  assert.equal(chamadas, 3);
});

test("mover: o antivírus segura a pasta por instantes, e a troca sai na tentativa seguinte", async () => {
  let recusas = 2; const feitos = [];
  const f = { renameSync: (de, para) => { if (recusas-- > 0) throw Object.assign(new Error("EBUSY: resource busy or locked, rename"), { code: "EBUSY" }); feitos.push([de, para]); } };
  await moverPasta("/m/x.baixando", "/m/x", f, semEspera);
  assert.deepEqual(feitos, [["/m/x.baixando", "/m/x"]]);
  recusas = 99;
  await assert.rejects(moverPasta("/m/a", "/m/b", f, { tentativas: 2, ...semEspera }), /EBUSY/);
});

test("trocar: a cópia antiga só some depois de a nova entrar; recusada a troca, a antiga volta ao lugar", async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "pasta-teimosa-"));
  const destino = path.join(raiz, "produto"), nova = path.join(raiz, "produto.baixando"), antiga = path.join(raiz, "produto.antiga");
  const criar = (p, conteudo) => { fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(path.join(p, "modulos.json"), conteudo); };
  const ler = (p) => fs.readFileSync(path.join(p, "modulos.json"), "utf8");
  try {
    // Primeira vez: não há cópia antiga, e não se espera por um ENOENT.
    criar(nova, "v1");
    await trocarPasta(nova, destino, fs, { esperar: async () => { throw new Error("não devia esperar"); } });
    assert.equal(ler(destino), "v1"); assert.equal(fs.existsSync(nova), false); assert.equal(fs.existsSync(antiga), false);
    // Atualização, com a sobra de uma .antiga de outra vez no caminho.
    criar(nova, "v2"); criar(antiga, "sobra");
    await trocarPasta(nova, destino, fs, semEspera);
    assert.equal(ler(destino), "v2"); assert.equal(fs.existsSync(antiga), false);
    // O antivírus segura a .baixando até o fim: a troca falha, e a cópia que estava continua no lugar.
    criar(nova, "v3");
    const preso = { ...fs, renameSync: (de, para) => { if (de === nova) throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" }); fs.renameSync(de, para); } };
    await assert.rejects(trocarPasta(nova, destino, preso, { tentativas: 3, ...semEspera }), /EPERM/);
    assert.equal(ler(destino), "v2", "a pessoa segue com os módulos que já tinha");
    assert.equal(fs.existsSync(antiga), false); assert.equal(ler(nova), "v3");
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

test("baixar os módulos usa a teimosia, e a recusa do disco não vira 'sem acesso ao repositório'", () => {
  const fonte = fs.readFileSync(new URL("../../src/main/modulos/modulos.ts", import.meta.url), "utf8");
  const baixar = fonte.slice(fonte.indexOf("async function baixar("), fonte.indexOf("const emCurso"));
  assert.ok(!/fs\.(rmSync|renameSync)\(/.test(baixar), "nada de rmSync ou renameSync direto no download");
  assert.match(baixar, /const resultado = falhaLocal !== null \? "erro" : lerResultado\(saida\);/);
  assert.match(baixar, /await trocarPasta\(nova, pasta\)/, "a troca guarda a cópia antiga até a nova entrar");
  assert.match(baixar, /await apagarPasta\(nova\)\.catch\(\(\) => undefined\);/, "a sobra não esconde o resultado");
});
