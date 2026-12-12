// O caminho de um recurso do app até o pacote (scripts/recursos.mjs): a lista de commits aprovados, a busca do commit
// (aqui num repositório git de mentira, numa pasta temporária), a conferência de que a pasta é ele, e a compilação
// com o compilador do código de um derivado. Cada recusa diz o que falta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const { buscarRecurso, compilarRecurso, destinosDosRecursos, lerLista, parseLista, prepararRecursos } = await import("../recursos.mjs");
const { importProibido } = await import("../derivado-codigo.mjs");
const require = createRequire(import.meta.url);
const { ID_DE_RECURSO_RE, criarRegistroDeRecurso } = require("../../dist/main/recursos/recursos-core.js");
const { PRODUTOS, produtoDe } = require("../../dist/main/app/variant-core.js");
const FIXTURE = fileURLToPath(new URL("./fixtures/recurso-exemplo", import.meta.url));
const HASH = "0123456789abcdef0123456789abcdef01234567";

const tmp = (nome) => mkdtempSync(join(tmpdir(), `meu-bot-recurso-${nome}-`));
/** Uma cópia do recurso de exemplo numa pasta temporária, mexida por `mexer`. */
function copia(mexer = () => {}) { const d = tmp("copia"); cpSync(FIXTURE, d, { recursive: true }); mexer(d); return d; }
function git(cwd, ...args) {
  const r = spawnSync("git", ["-c", "user.name=teste", "-c", "user.email=teste@exemplo.invalid", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}
/** Um repositório git com o recurso de exemplo e um commit; devolve a pasta e o hash. */
function repositorio(mexer) {
  const d = copia(mexer);
  git(d, "init", "-q"); git(d, "add", "-A"); git(d, "commit", "-q", "-m", "recurso de exemplo");
  return { repo: d, commit: git(d, "rev-parse", "HEAD") };
}
const arquivos = (d) => (existsSync(d) ? readdirSync(d, { recursive: true }).map(String).sort() : []);

test("recursos.json: a lista deste checkout é válida, e cada recusa diz o que está errado", () => {
  const aprovados = lerLista().map((r) => r.id);
  for (const p of PRODUTOS) for (const id of p.recursos) assert.ok(aprovados.includes(id), `o ${p.nome} leva o recurso "${id}", que precisa estar em recursos.json`);
  assert.deepEqual(produtoDe("client-staging").recursos, produtoDe("client").recursos, "o staging leva os recursos do estável");
  const item = { id: "baixar-midia", repo: "https://github.com/dono/meu-bot-recurso-baixar-midia", commit: HASH };
  assert.deepEqual(parseLista([], ID_DE_RECURSO_RE), { ok: true, lista: [] });
  assert.deepEqual(parseLista([{ ...item, nota: "a v0.1.0" }], ID_DE_RECURSO_RE), { ok: true, lista: [item] });
  const casos = [
    [{}, /tem de ser uma lista/], [[null], /item 1: tem de ser um objeto/], [[item, "x"], /item 2: tem de ser um objeto/],
    [[{ ...item, id: "Baixar" }], /"id" em minúsculas/], [[{ ...item, id: "../x" }], /"id" em minúsculas/],
    [[item, { ...item }], /item 2: o id "baixar-midia" já apareceu/],
    [[{ ...item, repo: "git@github.com:dono/nome.git" }], /"repo" é o endereço do repositório público no GitHub/],
    [[{ ...item, repo: "https://exemplo.com/dono/nome" }], /"repo" é o endereço/], [[{ ...item, repo: "https://github.com/dono/nome/tree/main" }], /"repo" é o endereço/], [[{ ...item, repo: "--upload-pack=x" }], /"repo" é o endereço/],
    [[{ ...item, commit: "v0.1.0" }], /"commit" é o hash inteiro .* não uma tag nem um ramo/], [[{ ...item, commit: HASH.slice(0, 12) }], /"commit" é o hash inteiro/], [[{ ...item, commit: HASH.toUpperCase() }], /"commit" é o hash inteiro/],
  ];
  for (const [raw, frase] of casos) { const r = parseLista(raw, ID_DE_RECURSO_RE); assert.equal(r.ok, false, JSON.stringify(raw)); assert.match(r.erro, frase); }
});

test("compila o recurso de exemplo: os dois lados, o manifesto conferido e o estilo, e o código funciona sobre a API", () => {
  const dist = tmp("dist");
  try {
    const manifesto = compilarRecurso({ pasta: FIXTURE, id: "exemplo", dist });
    assert.equal(manifesto.id, "exemplo");
    const d = destinosDosRecursos(dist);
    assert.deepEqual(arquivos(d.main), ["exemplo", "exemplo/comum.js", "exemplo/index.js", "exemplo/recurso.json"]);
    assert.deepEqual(arquivos(d.renderer), ["exemplo", "exemplo/comum.js", "exemplo/estilo.css", "exemplo/pagina.js"]);
    assert.deepEqual(JSON.parse(readFileSync(join(d.main, "exemplo", "recurso.json"), "utf8")), manifesto);
    assert.match(readFileSync(join(d.renderer, "exemplo", "pagina.js"), "utf8"), /from "\.\/comum\.js"/, "a página sai como módulo ES");
    // O compilado do processo principal, ativado como o app ativa: sobre o registro do core e uma API de mentira.
    const registro = criarRegistroDeRecurso();
    const publicado = [];
    const { ativar } = require(join(d.main, "exemplo", "index.js"));
    const vivo = ativar({
      pastaDados: "/dados", pastaDownloads: "/downloads", log: () => {}, canal: registro.canal, publicar: (maquina, payload) => { publicado.push([maquina, payload]); }, mostrarArquivo: () => {},
      navegador: { aoResponder: registro.aoResponder, aoNavegar: registro.aoNavegar, aoFechar: registro.aoFechar, aba: () => ({ url: "https://site.com/", titulo: "Site" }), buscar: async () => { throw new Error("não usado"); } },
    });
    registro.fechar();
    assert.deepEqual(registro.nomes(), ["contagem", "eco"]);
    assert.deepEqual(registro.tipos(), ["media", "xhr"]);
    const erros = [];
    const resp = (aba, url) => ({ maquina: "pod", aba, url, status: 200, tipo: "media", cabecalhos: {}, pagina: null });
    registro.entregarResposta(resp(3, "https://site.com/a.mp4"), (e) => erros.push(e));
    registro.entregarResposta(resp(3, "https://site.com/b.mp4"), (e) => erros.push(e));
    registro.entregarNavegou({ maquina: "pod", aba: 3 }, (e) => erros.push(e));
    assert.deepEqual(erros, []);
    assert.deepEqual(publicado, [["pod", { aba: 3, respostas: 1, ultima: "https://site.com/a.mp4" }], ["pod", { aba: 3, respostas: 2, ultima: "https://site.com/b.mp4" }], ["pod", { aba: 3, respostas: 0, ultima: null }]]);
    assert.equal(typeof vivo.encerrar, "function");
  } finally { rmSync(dist, { recursive: true, force: true }); }
});

test("recurso recusado: manifesto torto, id que não é o da lista, pasta codigo/ fora das regras e código que não compila; nada fica em dist", () => {
  const dist = tmp("dist");
  const casos = [
    [(d) => rmSync(join(d, "recurso.json")), undefined, /não li .*recurso\.json/],
    [(d) => writeFileSync(join(d, "recurso.json"), JSON.stringify({ id: "exemplo", api: 2, rotulo: "x", descricao: "y", versao: "1" })), undefined, /"api" tem de ser 1/],
    [() => {}, "baixar-midia", /recurso\.json diz "exemplo", mas a lista pede "baixar-midia"/],
    [(d) => rmSync(join(d, "codigo"), { recursive: true }), "exemplo", /recurso exemplo: falta a pasta codigo\/ \(com main\.ts e pagina\.ts\)/],
    [(d) => rmSync(join(d, "codigo", "pagina.ts")), "exemplo", /recurso exemplo: falta codigo\/pagina\.ts/],
    [(d) => writeFileSync(join(d, "codigo", "package.json"), "{}"), "exemplo", /codigo\/package\.json não é aceito: o código de um recurso não tem dependências npm próprias/],
    // Compila (os tipos do Node estão lá), mas o import sem o prefixo node: fica fora do contrato.
    [(d) => writeFileSync(join(d, "codigo", "main.ts"), `${readFileSync(join(d, "codigo", "main.ts"), "utf8")}\nimport { tmpdir } from "os";\nexport const onde = tmpdir();\n`), "exemplo", /recurso exemplo: codigo\/main\.ts: import de "os": no processo principal só os módulos do Node/],
    // O `ativar` com outra assinatura não passa pela conferência do contrato.
    [(d) => writeFileSync(join(d, "codigo", "main.ts"), "export const ativar = (api: { log(l: string): void }): void => { api.log('x'); };\n"), "exemplo", /recurso exemplo: codigo\/main\.ts não compila/],
  ];
  try {
    for (const [mexer, id, frase] of casos) {
      const d = copia(mexer);
      try { assert.throws(() => compilarRecurso({ pasta: d, id, dist }), (e) => { assert.match(e.message, frase); return true; }); } finally { rmSync(d, { recursive: true, force: true }); }
      assert.deepEqual([...arquivos(destinosDosRecursos(dist).main), ...arquivos(destinosDosRecursos(dist).renderer)].filter((f) => f.includes("/")), [], String(frase));
    }
  } finally { rmSync(dist, { recursive: true, force: true }); }
  assert.match(importProibido('require("../../main/app/settings");', "main", "", "recurso"), /o código do recurso não sai da pasta codigo\//);
  assert.match(importProibido('import { x } from "../../lib/dom.js";', "renderer", "", "recurso"), /o código do recurso não sai da pasta codigo\//);
});

test("busca o commit aprovado: reaproveita a cópia enquanto ela é o commit, e busca de novo a que foi mexida", () => {
  const { repo, commit } = repositorio();
  const cache = tmp("cache");
  try {
    const pasta = buscarRecurso({ id: "exemplo", repo, commit }, cache);
    assert.equal(pasta, join(cache, `exemplo-${commit}`));
    assert.equal(git(pasta, "rev-parse", "HEAD"), commit);
    assert.equal(readFileSync(join(pasta, "codigo", "main.ts"), "utf8"), readFileSync(join(FIXTURE, "codigo", "main.ts"), "utf8"));
    // Um arquivo dentro do .git não muda o commit nem o estado da pasta: sobrevive enquanto a cópia é reaproveitada.
    const marca = join(pasta, ".git", "marca-do-teste");
    writeFileSync(marca, "x");
    assert.equal(buscarRecurso({ id: "exemplo", repo, commit }, cache), pasta);
    assert.ok(existsSync(marca), "a cópia inteira é reaproveitada, sem buscar de novo");
    for (const mexer of [
      () => writeFileSync(join(pasta, "codigo", "main.ts"), "export const ativar = 1;\n"),
      () => writeFileSync(join(pasta, "codigo", "a-mais.ts"), "export const x = 1;\n"),
      () => { writeFileSync(join(pasta, ".gitignore"), "codigo/escondido.ts\n"); writeFileSync(join(pasta, "codigo", "escondido.ts"), "export const x = 1;\n"); },
    ]) {
      mexer();
      writeFileSync(marca, "x");
      buscarRecurso({ id: "exemplo", repo, commit }, cache);
      assert.equal(existsSync(marca), false, "cópia mexida é apagada e buscada de novo");
      assert.deepEqual(arquivos(join(pasta, "codigo")), arquivos(join(FIXTURE, "codigo")));
      assert.equal(readFileSync(join(pasta, "codigo", "main.ts"), "utf8"), readFileSync(join(FIXTURE, "codigo", "main.ts"), "utf8"));
    }
    // Commit que o repositório não tem, e o que não é um hash: recusa, sem deixar pasta pela metade.
    const outro = "f".repeat(40);
    assert.throws(() => buscarRecurso({ id: "exemplo", repo, commit: outro }, cache), /recurso exemplo: não consegui buscar o commit f{40}/);
    assert.equal(existsSync(join(cache, `exemplo-${outro}`)), false);
    assert.throws(() => buscarRecurso({ id: "exemplo", repo, commit: "main" }, cache), /"main" não é um hash inteiro de commit/);
  } finally { rmSync(repo, { recursive: true, force: true }); rmSync(cache, { recursive: true, force: true }); }
});

test("prepara os recursos de um produto: do commit da lista, ou da pasta local quando há uma com o mesmo id; falhou um, não fica nenhum", () => {
  const { repo, commit } = repositorio();
  const local = copia((d) => writeFileSync(join(d, "recurso.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(d, "recurso.json"), "utf8")), versao: "9.9.9-local" })));
  const cache = tmp("cache"), dist = tmp("dist");
  const lista = [{ id: "exemplo", repo, commit }];
  const noDist = () => arquivos(destinosDosRecursos(dist).main).filter((f) => f.endsWith(".json"));
  try {
    assert.deepEqual(prepararRecursos({ ids: [], lista, dist, cache }), [], "produto sem recursos: nada é buscado nem compilado");
    assert.deepEqual(prepararRecursos({ ids: ["exemplo"], lista, dist, cache }), [{ id: "exemplo", versao: "0.0.1", origem: `${repo} @ ${commit.slice(0, 12)}` }]);
    assert.deepEqual(noDist(), ["exemplo/recurso.json"]);
    assert.deepEqual(prepararRecursos({ ids: ["exemplo"], pastas: [local], lista, dist, cache }), [{ id: "exemplo", versao: "9.9.9-local", origem: `pasta ${local}` }], "a pasta local ganha da lista");
    assert.throws(() => prepararRecursos({ ids: ["exemplo", "outro"], lista, dist, cache }), /o recurso "outro" não está em recursos\.json \(lá estão: exemplo\)/);
    assert.deepEqual(noDist(), [], "o que já tinha sido compilado sai junto");
    assert.throws(() => prepararRecursos({ ids: [], pastas: [local, local], lista, dist, cache }), /duas pastas trazem o recurso "exemplo"/);
    // O repositório aprovado para um id traz, naquele commit, o recurso.json de outro: recusa.
    assert.throws(() => prepararRecursos({ ids: ["baixar-midia"], lista: [{ id: "baixar-midia", repo, commit }], dist, cache }), /diz "exemplo", mas a lista pede "baixar-midia"/);
    assert.deepEqual(noDist(), []);
  } finally { for (const d of [repo, local, cache, dist]) rmSync(d, { recursive: true, force: true }); }
});
