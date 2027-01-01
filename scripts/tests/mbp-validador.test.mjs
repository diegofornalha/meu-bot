// O MBP (meu-bot-protocol) é o contrato público de um módulo: a especificação e o validador moram em
// github.com/meu-bot-modulos/meu-bot-protocol, e cada repositório de módulo roda o validador no CI dele. Quem manda é
// o leitor deste app: se o validador aprova o que o app recusa (ou o contrário), o selo "MBP 1" de um repositório deixa
// de querer dizer "entra pelo link". Este teste segura os dois juntos: a cópia do validador em scripts/mbp/ é a
// publicada (o hash), e ela responde igual ao leitor do app, com a mesma frase, num corpo de manifestos escritos à mão
// e em milhares de manifestos estragados ao acaso (com semente fixa).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MBP, MAX_ARQUIVOS, MAX_BYTES, PADROES, conferirModulos, conferirRecurso, validar } from "../mbp/validar.mjs";

const req = createRequire(import.meta.url);
const RAIZ = join(import.meta.dirname, "..", "..");
const M = req("../../dist/main/modulos/modulos-core.js");
const I = req("../../dist/main/modulos/modulos-importar-core.js");
const R = req("../../dist/main/recursos/recursos-core.js");
const ler = (rel) => readFileSync(join(RAIZ, rel), "utf8");
const ORIGEM = JSON.parse(ler("scripts/mbp/ORIGEM.json"));

/** O que o app diz de um `modulos.json`: a frase da recusa, ou null. */
const doApp = (raw) => { try { return { erro: null, lido: M.parseManifesto(raw) }; } catch (e) { return { erro: e.message, lido: null }; } };
/** A recusa da versão do protocolo fala de quem lê ("este app", "este validador"): as duas valem como a mesma. */
const frase = (e) => (e !== null && e.startsWith("modulos.json: ") && /MBP|`mbp`/.test(e) ? "<a versão do MBP>" : e);

const base = () => ({
  mbp: 1, produto: "meu-bot-exemplo",
  modulos: [{
    id: "exemplo", rotulo: "Exemplo", descricao: "O que ele faz.", versao: "0.1.0", pasta: "modulo", categoria: "Teste",
    instalar: "instalar.sh", desinstalar: "desinstalar.sh", testar: "testar.sh",
    credenciais: [{ chave: "CHAVE_API", rotulo: "Chave" }], opcoes: [{ chave: "modo", rotulo: "Modo", tipo: "texto", padrao: "a" }],
    gateways: ["hermes"], requisitos: ["git"], exemplos: ["faça isso"], requer: ["outro"],
    guia: { paraQue: "x", completo: "https://exemplo.com/guia" },
    passos: [{ id: "um", titulo: "Um", conclui: "ligado" }, { id: "dois", titulo: "Dois", conclui: "opcao:modo" }],
    pagina: { rotulo: "Página", porta: 8890, caminho: "/" },
  }],
});

test("a cópia do validador é a publicada, e diz a versão do protocolo que o app lê", () => {
  const sha = createHash("sha256").update(readFileSync(join(RAIZ, "scripts/mbp/validar.mjs"))).digest("hex");
  assert.equal(sha, ORIGEM.sha256, "scripts/mbp/validar.mjs mudou aqui: a mudança entra primeiro no repositório do protocolo, e a cópia e o hash de scripts/mbp/ORIGEM.json vêm de lá");
  assert.match(ORIGEM.repositorio, /^https:\/\/github\.com\/meu-bot-modulos\/meu-bot-protocol$/);
  assert.match(ORIGEM.commit, /^[0-9a-f]{40}$/);
  assert.equal(MBP, M.MBP, "o app e o validador têm de falar da mesma versão do MBP");
});

test("os limites e as expressões do validador são os do leitor do app", () => {
  assert.equal(MAX_ARQUIVOS, I.MODULO_MAX_ARQUIVOS);
  assert.equal(MAX_BYTES, I.MODULO_MAX_BYTES);
  assert.equal(PADROES.COMMIT_RE.source, M.COMMIT_RE.source);
  assert.equal(PADROES.RECURSO_RE.source, R.ID_DE_RECURSO_RE.source);
  // As que o app não exporta são conferidas no texto do arquivo que as define.
  const fontes = { ID_RE: "modulos-core.ts", VERSAO_RE: "modulos-core.ts", PASTA_RE: "modulos-core.ts", SCRIPT_RE: "modulos-core.ts", CRED_RE: "modulos-core.ts", OPCAO_RE: "modulos-core.ts", CONCLUI_RE: "modulos-core.ts", CAMINHO_RE: "modulos-pagina-core.ts" };
  for (const [nome, arquivo] of Object.entries(fontes)) assert.ok(ler(`src/main/modulos/${arquivo}`).includes(`const ${nome} = ${PADROES[nome]};`), `${nome}: o validador diz ${PADROES[nome]}, e src/main/modulos/${arquivo} não tem essa expressão com esse nome`);
  assert.ok(ler("src/main/recursos/recursos-core.ts").includes(`const NOME_DE_ICONE_RE = ${PADROES.ICONE_RE};`), "ICONE_RE");
  assert.ok(ler("src/main/modulos/modulos-core.ts").includes(`!${PADROES.PRODUTO_RE}.test(produto)`), "PRODUTO_RE");
});

test("o manifesto de exemplo passa nos dois, e os dois enxergam o mesmo módulo", () => {
  const a = doApp(base()), v = conferirModulos(base());
  assert.equal(a.erro, null); assert.equal(v.erro, null);
  assert.deepEqual(v.avisos, []);
  const m = a.lido.modulos[0];
  assert.deepEqual(v.modulos, [{ id: m.id, versao: m.versao, pasta: m.pasta, instalar: m.instalar, desinstalar: m.desinstalar, testar: m.testar, pagina: m.pagina }]);
  assert.equal(v.produto, a.lido.produto);
});

test("sem o campo mbp vale a versão 1; com outra versão, os dois recusam", () => {
  const sem = base(); delete sem.mbp;
  assert.equal(doApp(sem).erro, null); assert.equal(doApp(sem).lido.mbp, 1); assert.equal(conferirModulos(sem).erro, null);
  for (const outra of [2, 0, "1", null, 1.5]) {
    const a = doApp({ ...base(), mbp: outra }), v = conferirModulos({ ...base(), mbp: outra });
    assert.match(a.erro ?? "", /MBP/, `o app aceitou mbp ${JSON.stringify(outra)}`);
    assert.match(v.erro ?? "", /mbp/, `o validador aceitou mbp ${JSON.stringify(outra)}`);
  }
  assert.match(doApp({ ...base(), mbp: 2 }).erro, /pede o MBP 2 e este app conhece o MBP 1; atualize o app/);
});

/** Cada recusa do leitor do app, escrita à mão: o validador tem de dizer a mesma frase. */
const RECUSAS = [
  ["não é objeto", () => ({ raw: "texto" })], ["nulo", () => ({ raw: null })],
  ["produto fora do padrão", (b) => { b.produto = "exemplo"; }],
  ["sem módulos", (b) => { b.modulos = []; }],
  ["id inválido", (b) => { b.modulos[0].id = "Exemplo"; }],
  ["id repetido", (b) => { b.modulos.push({ ...b.modulos[0] }); }],
  ["versão fora de x.y.z", (b) => { b.modulos[0].versao = "1.0"; }],
  ["pasta inválida", (b) => { b.modulos[0].pasta = "../fora"; }],
  ["instalar que não é .sh", (b) => { b.modulos[0].instalar = "instalar.py"; }],
  ["testar que não é .sh", (b) => { b.modulos[0].testar = "sub/testar.sh"; }],
  ["página que não é objeto", (b) => { b.modulos[0].pagina = "pagina"; }],
  ["página sem rótulo", (b) => { b.modulos[0].pagina.rotulo = " "; }],
  ["porta baixa", (b) => { b.modulos[0].pagina.porta = 80; }],
  ["caminho com ..", (b) => { b.modulos[0].pagina.caminho = "/a/../b"; }],
  ["requer que não é lista", (b) => { b.modulos[0].requer = "outro"; }],
  ["requer a si mesmo", (b) => { b.modulos[0].requer = ["exemplo"]; }],
  ["requer com id inválido", (b) => { b.modulos[0].requer = ["Outro"]; }],
  ["repo com pasta", (b) => { b.modulos = [{ repo: "https://github.com/meu-bot-modulos/meu-bot-exemplo", pasta: "modulo" }]; }],
  ["repo que não é URL", (b) => { b.modulos = [{ repo: "meu-bot-modulos/meu-bot-exemplo" }]; }],
  ["repo com commit curto", (b) => { b.modulos = [{ repo: "https://github.com/meu-bot-modulos/meu-bot-exemplo", commit: "abc1234" }]; }],
  ["repo repetido", (b) => { const r = { repo: "https://github.com/meu-bot-modulos/meu-bot-exemplo" }; b.modulos = [r, { ...r }]; }],
];
test("cada recusa do leitor do app sai do validador com a mesma frase", () => {
  for (const [nome, estragar] of RECUSAS) {
    const b = base(); const troca = estragar(b); const raw = troca === undefined ? b : troca.raw;
    const a = doApp(raw).erro, v = conferirModulos(raw).erro;
    assert.notEqual(a, null, `${nome}: o app aceitou`);
    assert.equal(v, a, nome);
  }
});

/** Gerador com semente: o teste que cai hoje cai igual amanhã. */
function sorteio(semente) { let s = semente >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const VALORES = [undefined, null, "", " ", "x", "ab", "A", "exemplo", "outro", "meu-bot-x", "meu-bot-", "1.2.3", "1.2", "a b", "../x", "a/b.sh", "x.sh", ".sh", "/", "/a//b", "/a/../b", "//", "a".repeat(42), "a".repeat(70), 0, 1, 2, 80, 1023, 1024, 65535, 65536, 1.5, -1, true, false, [], {}, ["exemplo"], ["outro", "mais"], ["Outro"], [1], Array(11).fill("outro"),
  "https://github.com/a/b", "http://github.com/a/b", "git@github.com:a/b.git", "ssh://git@github.com/a/b", "https://github.com/a/../b", "0123456789abcdef0123456789abcdef01234567", "0123456", { rotulo: "P", porta: 9000, caminho: "/x" }, { rotulo: "", porta: 9000 }, { rotulo: "P", porta: "9000" }, { rotulo: "P", porta: 9000, caminho: "x" }];
const CAMPOS_DO_MODULO = ["id", "rotulo", "descricao", "versao", "pasta", "instalar", "desinstalar", "testar", "pagina", "requer", "repo", "commit", "credenciais", "opcoes", "gateways", "passos", "guia", "categoria"];
function estragado(rnd) {
  const b = base(); const um = (l) => l[Math.floor(rnd() * l.length)];
  for (let n = 1 + Math.floor(rnd() * 3); n > 0; n--) {
    const onde = rnd();
    if (onde < 0.08) b.produto = um(VALORES);
    else if (onde < 0.12) b.modulos = um(VALORES);
    else if (onde < 0.16) b.mbp = um([1, 1, 2, undefined, "1"]);
    else if (onde < 0.26 && Array.isArray(b.modulos)) b.modulos.push(um([{ ...base().modulos[0] }, { ...base().modulos[0], id: "segundo", pagina: null }, { repo: "https://github.com/a/b" }, { repo: "https://github.com/a/b", id: "exemplo" }, { repo: "https://github.com/A/B" }, um(VALORES)]));
    else if (onde < 0.36 && Array.isArray(b.modulos) && typeof b.modulos[0]?.pagina === "object" && b.modulos[0].pagina !== null) b.modulos[0].pagina[um(["rotulo", "porta", "caminho"])] = um(VALORES);
    else if (Array.isArray(b.modulos) && b.modulos.length > 0) { const m = b.modulos[Math.floor(rnd() * b.modulos.length)]; if (m !== null && typeof m === "object" && !Array.isArray(m)) m[um(CAMPOS_DO_MODULO)] = um(VALORES); }
  }
  return b;
}
test("manifestos estragados ao acaso: o validador e o app dizem sempre a mesma coisa", () => {
  const rnd = sorteio(20270101); let recusados = 0; const frases = new Set();
  for (let i = 0; i < 6000; i++) {
    const raw = estragado(rnd);
    const a = doApp(raw), v = conferirModulos(raw);
    assert.equal(frase(v.erro), frase(a.erro), `manifesto ${i}: ${JSON.stringify(raw)}`);
    if (a.erro !== null) { recusados++; frases.add(a.erro.replace(/módulo \d+( \([^)]*\))?/, "módulo")); continue; }
    assert.deepEqual(v.modulos.map((x) => x.id), a.lido.modulos.map((x) => x.id), `manifesto ${i}: módulos`);
    assert.deepEqual(v.modulos.map((x) => [x.pasta, x.instalar, x.desinstalar, x.testar, x.pagina]), a.lido.modulos.map((x) => [x.pasta, x.instalar, x.desinstalar, x.testar, x.pagina]), `manifesto ${i}: ${JSON.stringify(raw)}`);
    assert.deepEqual(v.repos, a.lido.repos, `manifesto ${i}: repos`);
  }
  // O sorteio tem de passar pelos dois lados, e por muitas recusas diferentes: senão ele não prova nada.
  assert.ok(recusados > 1500 && recusados < 5500, `recusados: ${recusados} de 6000`);
  assert.ok(frases.size >= 18, `só ${frases.size} recusas diferentes: ${[...frases].join(" | ")}`);
});

test("o que o app joga fora calado, o validador avisa", () => {
  const b = base(); const m = b.modulos[0];
  m.credenciais.push({ chave: "minuscula" }); m.opcoes.push({ chave: "9nove" }); m.gateways.push("outro"); m.passos.push({ id: "um", conclui: "ligado" }, { id: "tres", conclui: "opcao:nao-existe" }); m.guia.completo = "http://exemplo.com";
  const a = doApp(b).lido.modulos[0], v = conferirModulos(b);
  assert.equal(v.erro, null);
  assert.deepEqual([a.credenciais.length, a.opcoes.length, a.gateways.length, a.passos.length, a.guia.completo ?? null], [1, 1, 1, 2, null], "o app deixou de jogar fora algum destes: acerte o validador");
  assert.equal(v.avisos.length, 6, v.avisos.join("\n"));
});

const recurso = () => ({ id: "anexos", api: 2, rotulo: "Exemplo", descricao: "O que faz.", versao: "0.1.0", adicional: { addon: "meu-bot-anexos", icone: "clipe", area: "Conversa", genero: "o", falta: "a", ligado: "b", desligado: "c", venda: "d" } });
test("recurso.json: as recusas do leitor do app saem do validador com a mesma frase", () => {
  assert.equal(R.parseManifesto(recurso()).ok, true, "o exemplo tem de valer no app");
  assert.equal(conferirRecurso(recurso()).erro, null);
  const casos = [(r) => { r.id = "Exemplo"; }, (r) => { r.rotulo = ""; }, (r) => { r.descricao = "x".repeat(301); }, (r) => { delete r.versao; }, (r) => { r.api = 1; }, (r) => { r.adicional = "x"; }, (r) => { r.adicional.icone = "Clipe"; }, (r) => { r.adicional.area = ""; },
    (r) => { r.adicional.genero = "x"; }, (r) => { delete r.adicional.falta; }, (r) => { r.adicional.ligado = "x".repeat(201); }, (r) => { delete r.adicional.desligado; }, (r) => { r.adicional.venda = 3; }];
  for (const [i, estragar] of casos.entries()) {
    const r = recurso(); estragar(r);
    const a = R.parseManifesto(r), v = conferirRecurso(r);
    assert.equal(a.ok, false, `caso ${i}: o app aceitou`);
    assert.equal(v.erro, a.erro, `caso ${i}`);
  }
  assert.equal(conferirRecurso([]).erro, R.parseManifesto([]).erro);
  // O que só o app sabe: qual add-on existe e quais versões do contrato ele carrega. O validador aceita, e o empacotamento daqui recusa.
  const fora = recurso(); fora.adicional.addon = "meu-bot-nao-existe";
  assert.equal(R.parseManifesto(fora).ok, false); assert.equal(conferirRecurso(fora).erro, null);
});

test("validar(pasta): o repositório de exemplo passa, e os estragos de arquivo são ditos em frases", () => {
  const dir = mkdtempSync(join(tmpdir(), "mbp-"));
  try {
    const b = base(); b.modulos[0].requer = []; writeFileSync(join(dir, "modulos.json"), JSON.stringify(b));
    mkdirSync(join(dir, "modulo")); for (const s of ["instalar.sh", "desinstalar.sh", "testar.sh"]) writeFileSync(join(dir, "modulo", s), "#!/bin/sh\n");
    writeFileSync(join(dir, "README.md"), "# Exemplo\n"); writeFileSync(join(dir, "LICENSE"), "MIT\n");
    assert.deepEqual(validar(dir), { ok: true, mbp: 1, tipo: "modulo", erros: [], avisos: [] });
    rmSync(join(dir, "modulo", "desinstalar.sh"));
    const r = validar(dir); assert.equal(r.ok, false); assert.match(r.erros[0], /falta modulo\/desinstalar\.sh/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
