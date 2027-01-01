// O caminho de um recurso do app até o pacote (scripts/recursos.mjs): a lista de commits aprovados, a busca do commit
// (aqui num repositório git de mentira, numa pasta temporária), a conferência de que a pasta é ele, e a compilação
// com o compilador do código de um derivado. Cada recusa diz o que falta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { buscarRecurso, compilarRecurso, destinosDosRecursos, lerLista, parseLista, prepararRecursos } = await import("../recursos.mjs");
const { importProibido } = await import("../derivado-codigo.mjs");
const require = createRequire(import.meta.url);
const { ID_DE_RECURSO_RE, criarRegistroDeRecurso } = require("../../dist/main/recursos/recursos-core.js");
const { PRODUTOS, parseFichaExterna, produtoDe } = require("../../dist/main/app/variant-core.js");
const { ADICIONAIS_DO_APP } = require("../../dist/shared/adicionais.js");
const FIXTURE = fileURLToPath(new URL("./fixtures/recurso-exemplo", import.meta.url));
/** Um recurso que é um adicional e usa a conversa (o contrato 2): a Fila de mensagens reduzida ao que exercita o contrato. */
const FIXTURE_ADICIONAL = fileURLToPath(new URL("./fixtures/recurso-adicional", import.meta.url));
const HASH = "0123456789abcdef0123456789abcdef01234567";

const tmp = (nome) => mkdtempSync(join(tmpdir(), `meu-bot-recurso-${nome}-`));
/** Uma cópia do recurso de exemplo (ou de `de`) numa pasta temporária, mexida por `mexer`. */
function copia(mexer = () => {}, de = FIXTURE) { const d = tmp("copia"); cpSync(de, d, { recursive: true }); mexer(d); return d; }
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
  // Os recursos que são adicionais (a Fila de mensagens, os Anexos na conversa, a Status line e o Esforço do Claude)
  // vão em todo app com conversa: o meu-bot e os derivados, que sempre tiveram os quatro. Os de administração não têm
  // conversa. O recurso comum do meu-bot não passa para o derivado.
  const deAdicional = ADICIONAIS_DO_APP.map((r) => r.recurso);
  assert.deepEqual(deAdicional, ["fila", "anexos", "statusline", "esforco"]);
  // O repositório do adicional é um só: o commit aprovado do código (recursos.json) e o módulo que o cartão instala
  // (a tabela) saem do mesmo endereço.
  for (const r of ADICIONAIS_DO_APP) assert.equal(lerLista().find((x) => x.id === r.recurso)?.repo, r.repo, `o recurso "${r.recurso}" vem do repositório do adicional ${r.addon}`);
  assert.deepEqual(produtoDe("client").recursos, ["baixar-midia", ...deAdicional]);
  for (const v of ["admin", "admin-mac"]) { assert.deepEqual(produtoDe(v).recursos, []); assert.equal(produtoDe(v).caps.chat, false); }
  const derivado = parseFichaExterna({ nome: "meu-bot-vendas-staging", bundleId: "local.meu-bot-vendas.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840 });
  assert.equal(derivado.ok, true, derivado.erro);
  assert.deepEqual(derivado.produto.recursos, deAdicional);
  assert.equal(derivado.produto.caps.chat, true);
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

test("compila um recurso que é um adicional e usa a conversa: o manifesto guardado traz o cartão conferido, e a página roda sobre a conversa do contrato", async () => {
  const dist = tmp("dist");
  try {
    const manifesto = compilarRecurso({ pasta: FIXTURE_ADICIONAL, id: "fila", dist });
    assert.equal(manifesto.api, 2);
    assert.deepEqual(manifesto.adicional, { addon: "meu-bot-fila", icone: "message-square-more", area: "Conversa", genero: "a", falta: "Instale nesta máquina: o módulo já sai ligado, e o que você manda durante a resposta espera acima da caixa.", ligado: "Nesta máquina, o que você manda enquanto o agente responde espera acima da caixa.", desligado: "Ligue o módulo para escrever a próxima mensagem sem esperar.", venda: "Com o adicional, você escreve a próxima mensagem sem esperar a resposta acabar." });
    const d = destinosDosRecursos(dist);
    assert.deepEqual(arquivos(d.main), ["fila", "fila/index.js", "fila/recurso.json"]);
    assert.deepEqual(arquivos(d.renderer), ["fila", "fila/pagina.js"]);
    // O app aberto lê este manifesto para saber que o recurso é um adicional: o campo vai conferido, não o texto do repositório.
    assert.deepEqual(JSON.parse(readFileSync(join(d.main, "fila", "recurso.json"), "utf8")), manifesto);
    // A página compilada, montada como o app monta: sobre os ganchos da conversa do core e uma conversa de mentira.
    writeFileSync(join(d.renderer, "package.json"), '{ "type": "module" }\n');
    const { montar } = await import(pathToFileURL(join(d.renderer, "fila", "pagina.js")).href);
    const { criarGanchosDaConversa } = await import("../../dist/renderer/conversa/ganchos.js");
    const erros = [], enviados = [], caixas = new Map(), ocupadas = new Set(["c1"]);
    const acima = { hidden: false, textContent: "", remove() { acima.fora = true; } };
    const g = criarGanchosDaConversa((linha) => erros.push(linha));
    g.ligar({ ativa: () => "c1", ocupada: (c) => ocupadas.has(c), enviar: (c, texto) => { g.mandouAMao(c); enviados.push(`${c}: ${texto}`); ocupadas.add(c); return "ok"; }, porNaCaixa: (c, texto) => { caixas.set(c, texto); return true; }, focarCaixa: () => { caixas.set("foco", "sim"); }, criarAcimaDaCaixa: () => acima, repintarCaixa: () => {} });
    const pagina = montar({ invocar: async () => null, aoEvento: () => {}, navegador: {}, conversa: g.doRecurso("fila") });
    assert.equal(g.quemFica().dica, "Exemplo: Enter guarda…");
    assert.equal(g.quemFica().ficar("c1", "a próxima"), true);
    assert.equal(g.quemFica().ficar("c1", "e mais uma"), true);
    assert.equal(acima.textContent, "2 esperando");
    g.turnoTerminou("c1", "ok"); ocupadas.delete("c1"); g.caixaMudou(); g.conversaLiberou("c1", "ok");
    assert.deepEqual(enviados, ["c1: a próxima"]);
    assert.equal(acima.textContent, "1 esperando · ok · ok");
    pagina.desmontar(); g.soltar("fila");
    assert.deepEqual([...caixas], [["c1", "e mais uma"], ["foco", "sim"]], "o desmontar ainda fala com a conversa");
    assert.equal(acima.fora, true, "o que o recurso pôs acima da caixa sai com ele");
    assert.equal(g.quemFica(), null);
    assert.deepEqual(erros, []);
  } finally { rmSync(dist, { recursive: true, force: true }); }
});

test("adicional recusado: o repositório dele leva o módulo que o cartão instala, um só, do add-on, com o id da tabela e os dois scripts", () => {
  const dist = tmp("dist");
  const mexer = (f) => (d) => { const j = JSON.parse(readFileSync(join(d, "modulos.json"), "utf8")); f(j); writeFileSync(join(d, "modulos.json"), JSON.stringify(j)); };
  const casos = [
    [(d) => rmSync(join(d, "modulos.json")), /falta .*modulos\.json: o repositório de um adicional leva também o módulo dele, que o cartão instala na máquina/],
    [(d) => writeFileSync(join(d, "modulos.json"), "{"), /não li .*modulos\.json/],
    // O leitor é o do app (modulos-core.ts): o que a página Módulos recusaria, o empacotamento recusa antes.
    [mexer((j) => { j.produto = "fila"; }), /modulos\.json: `produto` precisa ser meu-bot-<nome>/],
    [mexer((j) => { j.modulos[0].versao = "1"; }), /modulos\.json: módulo 1 \(fila\): versao precisa ser x\.y\.z/],
    [mexer((j) => { j.produto = "meu-bot-anexos"; }), /modulos\.json: "produto" tem de ser o add-on do adicional, meu-bot-fila; veio "meu-bot-anexos"/],
    [mexer((j) => { j.modulos[0].id = "filas"; }), /modulos\.json: o módulo do adicional meu-bot-fila se chama "fila" .*; este se chama "filas"/],
    [mexer((j) => { j.modulos.push({ ...j.modulos[0], id: "outro" }); }), /modulos\.json: o repositório de um adicional leva um módulo só/],
    [mexer((j) => { j.modulos = [{ repo: "https://github.com/dono/nome" }]; }), /modulos\.json: o repositório de um adicional leva um módulo só/],
    [(d) => rmSync(join(d, "modulo", "instalar.sh")), /modulos\.json: falta modulo\/instalar\.sh \(o script do módulo\)/],
    [(d) => rmSync(join(d, "modulo", "desinstalar.sh")), /modulos\.json: falta modulo\/desinstalar\.sh \(o script do módulo\)/],
    // O validador público do MBP (scripts/mbp/validar.mjs) roda por último: pega o que a prévia do importar recusaria na pasta.
    [(d) => symlinkSync("/etc/hosts", join(d, "modulo", "atalho")), /está fora do MBP 1 \(scripts\/mbp\/validar\.mjs\): atalho absoluto: modulo\/atalho -> \/etc\/hosts/],
    [mexer((j) => { j.modulos[0].testar = "testar.sh"; }), /está fora do MBP 1 .*módulo fila: falta modulo\/testar\.sh \(o script de testar\)/],
    [mexer((j) => { j.mbp = 2; }), /modulos\.json: este módulo pede o MBP 2 e este app conhece o MBP 1; atualize o app/],
  ];
  try {
    for (const [mexe, frase] of casos) {
      const d = copia(mexe, FIXTURE_ADICIONAL);
      try { assert.throws(() => compilarRecurso({ pasta: d, id: "fila", dist }), (e) => { assert.match(e.message, frase); return true; }); } finally { rmSync(d, { recursive: true, force: true }); }
      assert.deepEqual([...arquivos(destinosDosRecursos(dist).main), ...arquivos(destinosDosRecursos(dist).renderer)].filter((f) => f.includes("/")), [], String(frase));
    }
    // O recurso comum não é um adicional: dele nenhum módulo é pedido (o de exemplo não tem modulos.json).
    assert.equal(existsSync(join(FIXTURE, "modulos.json")), false);
    assert.equal(compilarRecurso({ pasta: FIXTURE, id: "exemplo", dist }).adicional, undefined);
  } finally { rmSync(dist, { recursive: true, force: true }); }
});

test("recurso recusado: manifesto torto, id que não é o da lista, pasta codigo/ fora das regras e código que não compila; nada fica em dist", () => {
  const dist = tmp("dist");
  const casos = [
    [(d) => rmSync(join(d, "recurso.json")), undefined, /não li .*recurso\.json/],
    [(d) => writeFileSync(join(d, "recurso.json"), JSON.stringify({ id: "exemplo", api: 4, rotulo: "x", descricao: "y", versao: "1" })), undefined, /"api" tem de ser 1 ou 2 ou 3/],
    // O recurso de exemplo não é o da Fila: dizer-se o adicional dela é recusado já no empacotamento.
    [(d) => writeFileSync(join(d, "recurso.json"), JSON.stringify({ ...JSON.parse(readFileSync(join(FIXTURE_ADICIONAL, "recurso.json"), "utf8")), id: "exemplo" })), undefined, /o adicional meu-bot-fila é do recurso "fila".*este se chama "exemplo"/],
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
