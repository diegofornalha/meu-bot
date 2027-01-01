import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, symlinkSync, lstatSync, readlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Importar módulo pelo link (docs/planos/marketplace-skills.md, fase 4): o link (de qualquer dono: o fork de alguém
// vale igual), a prévia, as recusas, a troca de um módulo pelo fork, o `requer`, o agregador com `repo` e os scripts
// do origem.json rodados de verdade num HOME temporário.
const req = createRequire(import.meta.url);
const c = req("../../dist/main/modulos/modulos-importar-core.js");
const core = req("../../dist/main/modulos/modulos-core.js");
const fonte = req("../../dist/main/modulos/modulos-fonte-core.js");
const skills = req("../../dist/main/agente/skills-importar-core.js");
const repos = req("../../dist/main/modulos/modulos-repos.js");

const SHA = "a".repeat(40);
const SHA2 = "b".repeat(40);
const MODULO = { id: "video-colagem", rotulo: "Vídeo de colagem", versao: "1.2.0", descricao: "Colagens com narração", pasta: "colagem", requisitos: ["ffmpeg"], pagina: { rotulo: "Estúdio", porta: 8881, caminho: "/" } };
const manifesto = (modulos = [MODULO]) => JSON.stringify({ produto: "meu-bot-video", modulos });
const arquivos = (extra = []) => [{ caminho: "modulos.json", bytes: 300, link: false }, { caminho: "colagem/instalar.sh", bytes: 100, link: false }, { caminho: "colagem/desinstalar.sh", bytes: 50, link: false }, ...extra];
const previa = (p = {}) => c.montarPrevia({ url: "https://github.com/diegofornalha/meu-bot-video-colagem.git", commit: SHA, data: "2026-12-01T10:00:00Z", manifesto: manifesto(), arquivos: arquivos(), ...p });

test("linkDoModulo: dono/repo, a página do GitHub e URLs git de qualquer dono ou servidor; o resto é recusado", () => {
  assert.equal(c.linkDoModulo("diegofornalha/meu-bot-video-colagem"), "https://github.com/diegofornalha/meu-bot-video-colagem.git");
  assert.equal(c.linkDoModulo("https://github.com/diegofornalha/meu-bot-video-colagem/tree/main/colagem"), "https://github.com/diegofornalha/meu-bot-video-colagem.git");
  // Fork de outra pessoa: nenhuma lista de donos.
  assert.equal(c.linkDoModulo("https://github.com/fulana-dev/meu-bot-video-colagem"), "https://github.com/fulana-dev/meu-bot-video-colagem.git");
  assert.equal(c.linkDoModulo("fulana-dev/colagem-do-jeito-dela"), "https://github.com/fulana-dev/colagem-do-jeito-dela.git");
  assert.equal(c.linkDoModulo("https://gitlab.com/fulana/modulo-x.git"), "https://gitlab.com/fulana/modulo-x.git");
  assert.equal(c.linkDoModulo("git@codeberg.org:fulana/modulo-x.git"), "git@codeberg.org:fulana/modulo-x.git");
  // Transportes que executam comando continuam fora (repoValido).
  for (const ruim of ["", "file://servidor/x", "//servidor/x", "/a/../b", "./modulo", "ext::sh -c id", "--upload-pack=x", "github.com/fulana", "a/../b", null]) assert.equal(c.linkDoModulo(ruim), null, String(ruim));
});

test("linkDaSkill continua igual: é o mesmo linkDoRepo dos módulos", () => {
  assert.equal(skills.linkDaSkill, fonte.linkDoRepo);
  assert.equal(skills.linkDaSkill("/Users/x/skill"), null, "pasta local vale só para módulo");
  assert.equal(skills.linkDaSkill("http://www.github.com/fulano/minha-skill.git"), "https://github.com/fulano/minha-skill.git");
});

test("montarPrevia: nome, descrição, requisitos, porta, versão, arquivos e commit fixado", () => {
  const r = previa();
  assert.equal(r.ok, true);
  const p = r.previa;
  assert.deepEqual([p.repositorio, p.commit, p.produto, p.total, p.bytes], ["diegofornalha/meu-bot-video-colagem", SHA, "meu-bot-video", 3, 450]);
  assert.deepEqual([p.modulo.id, p.modulo.rotulo, p.modulo.versao, p.modulo.pagina.porta, p.modulo.requisitos], ["video-colagem", "Vídeo de colagem", "1.2.0", 8881, ["ffmpeg"]]);
  assert.deepEqual(p.modulo.repo, { url: "https://github.com/diegofornalha/meu-bot-video-colagem.git", commit: SHA }, "o commit visto é o que fica fixado");
  assert.deepEqual(p.arquivos, ["colagem/desinstalar.sh", "colagem/instalar.sh", "modulos.json"]);
  assert.deepEqual([p.atual, p.substitui, p.recusa], [null, null, null]);
  // O protocolo (MBP): o repositório que não diz a versão segue a 1, e a que o app não conhece é recusada com a frase.
  assert.equal(p.mbp, 1);
  const com = (mbp) => previa({ manifesto: JSON.stringify({ ...JSON.parse(manifesto([MODULO])), mbp }) });
  assert.equal(com(1).previa.mbp, 1);
  assert.equal(com(2).erro, "modulos.json: este módulo pede o MBP 2 e este app conhece o MBP 1; atualize o app");
});

test("montarPrevia: recusa o que não é o repositório de UM módulo", () => {
  assert.match(previa({ manifesto: null }).erro, /não tem um modulos\.json/);
  assert.match(previa({ manifesto: "{x" }).erro, /não é um JSON válido/);
  assert.match(previa({ manifesto: manifesto([MODULO, { ...MODULO, id: "outro", pasta: "outro" }]) }).erro, /tem 2 módulos; o repositório de um módulo traz um só/);
  assert.match(previa({ manifesto: JSON.stringify({ produto: "meu-bot-video", modulos: [{ repo: "https://github.com/a/b.git" }] }) }).erro, /agregador/);
  assert.match(previa({ manifesto: manifesto([{ ...MODULO, versao: "1" }]) }).erro, /x\.y\.z/);
  assert.match(previa({ arquivos: arquivos([{ caminho: "colagem/x", bytes: 0, link: true, alvo: "/etc/passwd" }]) }).erro, /atalho colagem\/x .*absoluto/);
  assert.match(previa({ arquivos: arquivos().filter((a) => a.caminho !== "colagem/instalar.sh") }).erro, /não traz colagem\/instalar\.sh/);
  assert.match(previa({ arquivos: arquivos([{ caminho: "grande.bin", bytes: c.MODULO_MAX_BYTES + 1, link: false }]) }).erro, /limite de um módulo/);
  assert.equal(previa({ url: "ext::sh -c id" }).ok, false);
  assert.equal(previa({ commit: "abc" }).ok, false);
});

test("montarPrevia: cabe o repositório que guarda junto o que foi feito com o módulo; os limites dizem o total e nunca empatam na frase", () => {
  const muitos = (n, bytesCada) => Array.from({ length: n }, (_, k) => ({ caminho: `historias/${String(k).padStart(5, "0")}.js`, bytes: bytesCada, link: false }));
  // O meu-bot-video-biblia no commit fe70976: 5018 arquivos e 314,6 MB (o módulo são 2 MB; o resto, as histórias da série).
  const serie = previa({ arquivos: arquivos(muitos(5015, 62_727)) });
  assert.equal(serie.ok, true, serie.erro);
  assert.deepEqual([serie.previa.total, serie.previa.bytes > 300 * 1024 * 1024], [5018, true], "passava dos 5000 arquivos e dos 300 MB de antes");
  assert.deepEqual([c.MODULO_MAX_ARQUIVOS, c.MODULO_MAX_BYTES], [20000, 500 * 1024 * 1024]);
  // Exatamente no limite cabe; um a mais é recusa, com o total e o limite na frase (os 3 arquivos de `arquivos()` somam 450 bytes).
  assert.equal(previa({ arquivos: arquivos(muitos(c.MODULO_MAX_ARQUIVOS - 3, 1)) }).ok, true);
  assert.match(previa({ arquivos: arquivos(muitos(c.MODULO_MAX_ARQUIVOS - 2, 1)) }).erro, /tem 20001 arquivos; o limite de um módulo é 20000/);
  assert.equal(previa({ arquivos: arquivos([{ caminho: "grande.bin", bytes: c.MODULO_MAX_BYTES - 450, link: false }]) }).ok, true);
  // Passou por 1 byte: a frase arredonda para cima (com `Math.round` saía "tem 500 MB; o limite de um módulo é 500 MB").
  assert.match(previa({ arquivos: arquivos([{ caminho: "grande.bin", bytes: c.MODULO_MAX_BYTES - 449, link: false }]) }).erro, /tem 501 MB; o limite de um módulo é 500 MB/);
});

test("conflito: mesmo repositório atualiza; fork (outro dono) ou produto com o mesmo id substitui; porta de outro módulo é recusa", () => {
  const p = previa().previa;
  const orig = { url: "https://github.com/diegofornalha/meu-bot-video-colagem.git", repositorio: "diegofornalha/meu-bot-video-colagem", commit: SHA2, em: null };
  assert.deepEqual(c.conflito(p, []), { atual: null, substitui: null, recusa: null });
  // Atualização: o mesmo repositório (com ou sem .git, maiúsculas).
  assert.deepEqual(c.conflito(p, [{ id: "video-colagem", rotulo: "Colagem", porta: 8881, origem: { ...orig, url: "https://github.com/DiegoFornalha/meu-bot-video-colagem" } }]), { atual: SHA2, substitui: null, recusa: null });
  // Fork de outra dona no lugar do original importado: substitui, com o repositório antigo.
  const fork = c.montarPrevia({ url: "https://github.com/fulana-dev/meu-bot-video-colagem.git", commit: SHA, data: null, manifesto: manifesto(), arquivos: arquivos() }).previa;
  assert.equal(fork.repositorio, "fulana-dev/meu-bot-video-colagem");
  assert.deepEqual(c.conflito(fork, [{ id: "video-colagem", rotulo: "Colagem", porta: 8881, origem: orig }]), { atual: null, substitui: { id: "video-colagem", rotulo: "Colagem", repositorio: "diegofornalha/meu-bot-video-colagem" }, recusa: null });
  // Fork no lugar do módulo de um produto (agregador): substitui, repositório null.
  assert.deepEqual(c.conflito(fork, [{ id: "video-colagem", rotulo: "Colagem", porta: 8881, origem: null }]).substitui, { id: "video-colagem", rotulo: "Colagem", repositorio: null });
  // A porta de OUTRO módulo: recusa, com o motivo.
  const r = c.conflito(p, [{ id: "video-cinema", rotulo: "Cinema", porta: 8881, origem: null }]);
  assert.match(r.recusa, /porta 8881 já é do módulo Cinema \(video-cinema\)/);
  // A porta do próprio módulo que ele substitui não conta.
  assert.equal(c.conflito(fork, [{ id: "video-colagem", rotulo: "Colagem", porta: 8881, origem: orig }]).recusa, null);
});

test("ordemDeLigar: o requerido primeiro, sem repetir; requerido desconhecido e ciclo são erro", () => {
  const mods = { "video-folhas": ["video-generativo"], "video-generativo": [], "video-fantasia": ["video-cinema", "video-generativo"], "video-cinema": ["video-generativo"], a: ["b"], b: ["a"], solto: ["nao-existe"] };
  const achar = (id) => (id in mods ? { id, rotulo: id, requer: mods[id] } : null);
  assert.deepEqual(c.ordemDeLigar("video-folhas", achar), { ordem: ["video-generativo", "video-folhas"] });
  assert.deepEqual(c.ordemDeLigar("video-fantasia", achar), { ordem: ["video-generativo", "video-cinema", "video-fantasia"] });
  assert.match(c.ordemDeLigar("solto", achar).erro, /precisa do módulo nao-existe/);
  assert.match(c.ordemDeLigar("a", achar).erro, /em círculo \(a → b → a\)/);
  assert.match(c.ordemDeLigar("zzz", achar).erro, /desconhecido/);
});

test("parseManifesto: agregador com repo (commit opcional) junto de pasta; requer validado", () => {
  const m = core.parseManifesto({ produto: "meu-bot-video", modulos: [
    { id: "video-cartoon", versao: "3.0.0", pasta: "pagina" },
    { repo: "https://github.com/diegofornalha/meu-bot-video-colagem.git" },
    { repo: "https://github.com/fulana-dev/meu-bot-video-folhas.git", commit: SHA, id: "video-folhas" },
  ] });
  assert.deepEqual(m.modulos.map((x) => [x.id, x.repo, x.requer]), [["video-cartoon", null, []]]);
  assert.deepEqual(m.repos, [{ url: "https://github.com/diegofornalha/meu-bot-video-colagem.git", commit: null, id: null }, { url: "https://github.com/fulana-dev/meu-bot-video-folhas.git", commit: SHA, id: "video-folhas" }]);
  // Só entradas repo: vale (o agregador puro).
  assert.equal(core.parseManifesto({ produto: "meu-bot-video", modulos: [{ repo: "git@github.com:a/b.git" }] }).repos.length, 1);
  const ruim = (entrada, re) => assert.throws(() => core.parseManifesto({ produto: "meu-bot-video", modulos: [entrada] }), re);
  ruim({ repo: "file:///etc/x" }, /repo precisa ser a URL/);
  ruim({ repo: "/Users/x/modulo" }, /repo precisa ser a URL/);
  ruim({ repo: "ext::sh -c id" }, /repo precisa ser a URL/);
  ruim({ repo: "https://github.com/a/b.git", pasta: "b" }, /pasta ou repo/);
  ruim({ repo: "https://github.com/a/b.git", commit: "abc123" }, /hash inteiro/);
  ruim({ repo: "https://github.com/a/b.git", id: "../x" }, /id inválido/);
  assert.throws(() => core.parseManifesto({ produto: "meu-bot-video", modulos: [{ repo: "https://github.com/a/b.git" }, { repo: "https://github.com/A/B.git" }] }), /repo repetido/);
  assert.throws(() => core.parseManifesto({ produto: "meu-bot-video", modulos: [{ id: "x-a", versao: "1.0.0" }, { repo: "https://github.com/a/b.git", id: "x-a" }] }), /id repetido/);
  // requer
  assert.deepEqual(core.parseManifesto({ produto: "meu-bot-video", modulos: [{ id: "video-folhas", versao: "1.0.0", requer: ["video-generativo", "video-generativo"] }] }).modulos[0].requer, ["video-generativo"]);
  ruim({ id: "video-folhas", versao: "1.0.0", requer: "video-generativo" }, /requer precisa ser uma lista/);
  ruim({ id: "video-folhas", versao: "1.0.0", requer: ["Video Generativo"] }, /requer tem um id inválido/);
  ruim({ id: "video-folhas", versao: "1.0.0", requer: ["video-folhas"] }, /a si mesmo/);
});

test("pastaDoRepo: uma pasta por repositório e commit; fork e original não se misturam", () => {
  const a = c.pastaDoRepo("https://github.com/diegofornalha/meu-bot-video-colagem.git", SHA);
  assert.equal(a, `diegofornalha-meu-bot-video-colagem-${SHA}`);
  assert.notEqual(a, c.pastaDoRepo("https://github.com/fulana-dev/meu-bot-video-colagem.git", SHA));
  assert.notEqual(a, c.pastaDoRepo("https://github.com/diegofornalha/meu-bot-video-colagem.git", SHA2));
  assert.equal(c.pastaDoRepo("git@gitlab.com:x/y.git", SHA), `gitlab.com-x-y-${SHA}`);
  assert.throws(() => c.pastaDoRepo("ext::sh -c id", SHA));
  assert.throws(() => c.pastaDoRepo("https://github.com/a/b.git", "abc"));
});

const bash = (home, script) => spawnSync("bash", ["-c", script], { env: { ...process.env, HOME: home }, encoding: "utf8" });

test("origem.json: grava, marca a atualização, lista, entra no estado e sai sem levar os dados", () => {
  const home = mkdtempSync(join(tmpdir(), "mod-imp-"));
  const url = "https://github.com/fulana-dev/meu-bot-video-colagem.git";
  let r = bash(home, c.origemSh("video-colagem", { url, commit: SHA, em: "2026-12-12T10:00:00.000Z" }));
  assert.match(r.stdout, /ORIGEM=ok/); assert.doesNotMatch(r.stdout, /ERA=1/);
  const arq = join(home, ".local/share/meu-bot/modulos/video-colagem/origem.json");
  assert.deepEqual(JSON.parse(readFileSync(arq, "utf8")), { url, commit: SHA, em: "2026-12-12T10:00:00.000Z", origem: "link" });
  r = bash(home, c.origemSh("video-colagem", { url, commit: SHA2, em: "2026-12-12T11:00:00.000Z" }));
  assert.match(r.stdout, /ERA=1/, "segunda vez é atualização");
  // Um origem.json estragado fica de fora da lista.
  mkdirSync(join(home, ".local/share/meu-bot/modulos/ruim"), { recursive: true });
  writeFileSync(join(home, ".local/share/meu-bot/modulos/ruim/origem.json"), "{x");
  const origens = c.parseOrigens(bash(home, c.origensSh()).stdout);
  assert.deepEqual([...origens.keys()], ["video-colagem"]);
  assert.deepEqual(origens.get("video-colagem"), { url, repositorio: "fulana-dev/meu-bot-video-colagem", commit: SHA2, em: "2026-12-12T11:00:00.000Z" });
  // O estado da máquina inclui os importados (o app ainda não sabe os ids deles).
  const dir = join(home, ".local/share/meu-bot/modulos/video-colagem");
  writeFileSync(join(dir, "ligado"), ""); writeFileSync(join(dir, "VERSION"), "1.2.0\n"); writeFileSync(join(dir, "opcoes.json"), "{}");
  const est = core.parseEstado(bash(home, core.estadoSh(["outro-mod"], true)).stdout);
  assert.deepEqual(est["video-colagem"].ligado, true);
  assert.equal(est["video-colagem"].versao, "1.2.0");
  assert.equal(core.parseEstado(bash(home, core.estadoSh(["outro-mod"])).stdout)["video-colagem"], undefined, "sem `importados`, como antes");
  // Remover: tira o origem.json e o ligado; opções e dados ficam.
  mkdirSync(join(home, ".local/share/meu-bot-video/projetos"), { recursive: true });
  assert.match(bash(home, c.removerOrigemSh("video-colagem")).stdout, /OK=1/);
  assert.equal(existsSync(arq), false); assert.equal(existsSync(join(dir, "ligado")), false);
  assert.equal(existsSync(join(dir, "opcoes.json")), true); assert.equal(existsSync(join(home, ".local/share/meu-bot-video/projetos")), true);
  assert.match(bash(home, c.removerOrigemSh("video-colagem")).stdout, /ERRO=ausente/);
  assert.throws(() => c.origemSh("../x", { url, commit: SHA, em: "2026-12-12T10:00:00Z" }));
  assert.throws(() => c.origemSh("video-colagem", { url: "ext::sh -c id", commit: SHA, em: "2026-12-12T10:00:00Z" }));
  assert.throws(() => c.removerOrigemSh("a b"));
});

test("git: clone raso e ida a um commit fixado (os mesmos argumentos que o app usa)", () => {
  const raiz = mkdtempSync(join(tmpdir(), "mod-imp-git-"));
  const src = join(raiz, "src");
  mkdirSync(join(src, "colagem"), { recursive: true });
  const g = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "protocol.file.allow=always", ...a], { cwd, encoding: "utf8" }).trim();
  g(raiz, "init", "-q", src);
  g(src, "config", "uploadpack.allowAnySHA1InWant", "true");
  writeFileSync(join(src, "modulos.json"), manifesto()); writeFileSync(join(src, "colagem/instalar.sh"), "echo v1\n");
  g(src, "add", "."); g(src, "commit", "-qm", "v1");
  const v1 = g(src, "rev-parse", "HEAD");
  writeFileSync(join(src, "colagem/instalar.sh"), "echo v2\n"); g(src, "commit", "-qam", "v2");
  const dst = join(raiz, "dst");
  g(raiz, ...fonte.cloneArgs(`file://${src}`, dst));
  assert.notEqual(g(raiz, ...c.headArgs(dst)), v1);
  g(raiz, ...c.buscarCommitArgs(dst, v1));
  g(raiz, ...c.irAoCommitArgs(dst));
  assert.equal(g(raiz, ...c.headArgs(dst)), v1);
  assert.equal(readFileSync(join(dst, "colagem/instalar.sh"), "utf8"), "echo v1\n");
  assert.match(g(raiz, ...c.dataArgs(dst)), /^\d{4}-\d{2}-\d{2}T/);
  assert.throws(() => c.buscarCommitArgs(dst, "--upload-pack=x"));
});

// Atalhos (symlinks): os internos (relativos, que continuam dentro do repositório) passam; o resto é recusado.
const at = (caminho, alvo) => ({ caminho, bytes: 0, link: true, alvo });
const arq = (caminho) => ({ caminho, bytes: 10, link: false });
const base = [arq("modulos.json"), arq("colagem/instalar.sh"), arq("colagem/lib/motor.js"), arq("vendor/three.js")];

test("conferirAtalhos: atalhos internos (como os do meu-bot-video-biblia) passam, e a prévia aceita", () => {
  const internos = [
    at("colagem/modelo/lib", "../lib"), // pasta irmã
    at("historias/001/vendor", "../../vendor"), // sobe dois e desce
    at("lib", "colagem/lib"), // da raiz para dentro
    at("colagem/modelo/motor.js", "../lib/motor.js"), // arquivo
    at("atalho-de-atalho", "lib/motor.js"), // passa por outro atalho
    at("colagem/x/y", "./../../colagem/./lib/"), // "." e "/" no fim
  ];
  assert.equal(c.conferirAtalhos([...base, arq("historias/001/roteiro.md"), arq("colagem/x/z.txt"), ...internos]), null);
  assert.equal(c.conferirAtalhos(base), null, "sem atalho nenhum");
  const r = previa({ arquivos: [...arquivos(), arq("colagem/lib/motor.js"), at("colagem/modelo/lib", "../lib")] });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.previa.total, 5);
});

test("conferirAtalhos: absoluto, ../ que escapa, encadeado que escapa, círculo, .git e quebrado são recusados", () => {
  const erro = (...extra) => c.conferirAtalhos([...base, ...extra]);
  assert.match(erro(at("colagem/chaves", "/Users/x/.ssh")), /atalho colagem\/chaves aponta para \/Users\/x\/\.ssh, um caminho absoluto/);
  assert.match(erro(at("colagem/c", "C:\\Users\\x")), /absoluto/);
  assert.match(erro(at("colagem/c", "\\\\servidor\\x")), /absoluto/);
  assert.match(erro(at("colagem/fora", "../../..")), /atalho colagem\/fora \(-> \.\.\/\.\.\/\.\.\) sai da pasta do repositório/);
  assert.match(erro(at("fora", "../meu-bot/segredo")), /sai da pasta do repositório/);
  assert.match(erro(at("colagem/a/b", "../../../x")), /sai da pasta/);
  // Encadeado: o segundo parece interno, mas passa pelo primeiro, que escapa.
  assert.match(erro(at("ponte", "../.."), at("colagem/usa-ponte", "../ponte/home")), /sai da pasta/);
  // Encadeado que escapa só resolvido como o sistema faz: lexicalmente fica dentro (d1/x), de verdade sai.
  assert.match(erro(arq("top/t.txt"), at("d1/d2/s", "../../top"), at("y", "d1/d2/s/../../x")), /sai da pasta/);
  // Encadeado para um absoluto.
  assert.match(erro(at("ponte", "/etc"), at("colagem/usa", "../ponte/passwd")), /absoluto|sai da pasta/);
  assert.match(erro(at("a", "b"), at("b", "a")), /círculo de atalhos/);
  assert.match(erro(at("colagem/raiz", "..")), /pasta que o contém/);
  assert.match(erro(at("colagem/lib/eu", ".")), /pasta que o contém/);
  assert.match(erro(at("colagem/g", "../.git/config")), /dentro da \.git/);
  assert.match(erro(at("colagem/q", "../nao-existe")), /atalho colagem\/q está quebrado/);
  assert.equal(c.conferirAtalhos([...base, at("colagem/q", "../nao-existe")], false), null, "lista incompleta: o quebrado não é julgado");
  assert.match(erro(at("colagem/v", "")), /não tem alvo/);
  assert.match(previa({ arquivos: arquivos([at("colagem/fora", "../../x")]) }).erro, /sai da pasta do repositório/);
});

test("atalhos num repositório git de verdade: arquivosDaCopia lê o alvo e a prévia aceita os internos e recusa os de fora", () => {
  const raiz = mkdtempSync(join(tmpdir(), "mod-imp-atalhos-"));
  const g = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "protocol.file.allow=always", "-c", "core.symlinks=true", ...a], { cwd, encoding: "utf8" }).trim();
  const src = join(raiz, "src");
  g(raiz, "init", "-q", src);
  mkdirSync(join(src, "colagem/lib"), { recursive: true }); mkdirSync(join(src, "colagem/modelo"), { recursive: true }); mkdirSync(join(src, "historias/001"), { recursive: true }); mkdirSync(join(src, "vendor"));
  writeFileSync(join(src, "modulos.json"), manifesto()); writeFileSync(join(src, "colagem/instalar.sh"), "echo ok\n");
  writeFileSync(join(src, "colagem/lib/motor.js"), "//\n"); writeFileSync(join(src, "vendor/three.js"), "//\n"); writeFileSync(join(src, "historias/001/roteiro.md"), "#\n");
  symlinkSync("../lib", join(src, "colagem/modelo/lib"));
  symlinkSync("../../vendor", join(src, "historias/001/vendor"));
  symlinkSync("colagem/lib", join(src, "lib"));
  g(src, "add", "."); g(src, "commit", "-qm", "internos");
  // No git, um atalho é um blob de modo 120000 cujo conteúdo é o alvo.
  const ls = g(src, "ls-files", "-s").split("\n").filter((l) => l.startsWith("120000 "));
  assert.equal(ls.length, 3);
  const dst = join(raiz, "dst");
  g(raiz, ...fonte.cloneArgs(`file://${src}`, dst));
  assert.equal(lstatSync(join(dst, "colagem/modelo/lib")).isSymbolicLink(), true, "o clone traz o atalho como atalho");
  const lista = repos.arquivosDaCopia(dst, 5000);
  assert.deepEqual(lista.filter((a) => a.link).map((a) => [a.caminho, a.alvo]).sort(), [["colagem/modelo/lib", "../lib"], ["historias/001/vendor", "../../vendor"], ["lib", "colagem/lib"]]);
  assert.equal(lista.some((a) => a.caminho.startsWith(".git")), false);
  assert.equal(lista.some((a) => a.caminho.startsWith("lib/")), false, "não entra nos atalhos");
  const commit = g(dst, ...c.headArgs(dst).slice(2));
  const ok = c.montarPrevia({ url: "https://github.com/fulana/modulo-com-atalhos.git", commit, data: null, manifesto: readFileSync(join(dst, "modulos.json"), "utf8"), arquivos: lista });
  assert.equal(ok.ok, true, ok.erro);
  // Agora um atalho para fora: absoluto e outro que escapa por ../
  for (const [nome, alvo, re] of [["colagem/chaves", "/etc", /absoluto/], ["colagem/fora", "../../..", /sai da pasta do repositório/]]) {
    symlinkSync(alvo, join(src, nome)); g(src, "add", "."); g(src, "commit", "-qm", nome);
    const d = join(raiz, `dst-${nome.replace(/\W/g, "-")}`);
    g(raiz, ...fonte.cloneArgs(`file://${src}`, d));
    assert.equal(readlinkSync(join(d, nome)), alvo);
    const r = c.montarPrevia({ url: "https://github.com/fulana/modulo-com-atalhos.git", commit: g(d, "rev-parse", "HEAD"), data: null, manifesto: manifesto(), arquivos: repos.arquivosDaCopia(d, 5000) });
    assert.equal(r.ok, false); assert.match(r.erro, re);
    g(src, "rm", "-q", nome); g(src, "commit", "-qm", `sem ${nome}`);
  }
  // A frase da recusa no download (garantirRepo) sai como está, sem o "o git não conseguiu baixar".
  assert.equal(repos.fraseRepo({ ok: false, resultado: "recusado", detalhe: "o atalho x sai da pasta do repositório" }), "o atalho x sai da pasta do repositório");
});

test("download: lista cortada no limite é recusada, mesmo com o atalho perigoso depois do corte (agregador e cópia refeita)", () => {
  // Um repositório de verdade com mais arquivos que o limite e um atalho para fora no fim da árvore.
  const raiz = mkdtempSync(join(tmpdir(), "mod-imp-corte-"));
  writeFileSync(join(raiz, "modulos.json"), manifesto()); mkdirSync(join(raiz, "colagem")); writeFileSync(join(raiz, "colagem/instalar.sh"), "echo\n");
  mkdirSync(join(raiz, "muitos"));
  for (let k = 0; k < 30; k++) writeFileSync(join(raiz, "muitos", `f${k}.txt`), "x");
  mkdirSync(join(raiz, "zz-fim")); symlinkSync("/Users/x/.ssh", join(raiz, "zz-fim/chaves"));
  const limite = 10;
  const cortada = repos.arquivosDaCopia(raiz, limite);
  assert.equal(cortada.length, limite + 1, "a leitura para em limite+1");
  assert.equal(cortada.some((a) => a.link), false, "o atalho ficou depois do corte");
  assert.equal(c.conferirAtalhos(cortada, false), null, "sozinha, a conferência da lista cortada não vê o atalho (o furo)");
  assert.match(c.conferirCopia(cortada, limite), /mais de 10 arquivos/);
  // Com o limite de verdade a lista é completa e o atalho é recusado pelo que é.
  assert.match(c.conferirCopia(repos.arquivosDaCopia(raiz, c.COPIA_MAX_ARQUIVOS)), /zz-fim\/chaves .*absoluto/);
  assert.equal(c.COPIA_MAX_ARQUIVOS, c.MODULO_MAX_ARQUIVOS, "o download barra no mesmo número da prévia: a lista que a prévia lê nunca vem cortada");
  assert.match(c.conferirCopia(Array.from({ length: c.COPIA_MAX_ARQUIVOS + 1 }, (_, k) => ({ caminho: `f${k}`, bytes: 1, link: false }))), /mais de 20000 arquivos; um módulo leva no máximo 20000/);
  // Exatamente no limite ainda vale (a lista está inteira).
  assert.equal(c.conferirCopia(base, base.length), null);
});

test("moduloUsavel: sem produto de módulos, os canais só valem para o módulo importado pelo link nesta máquina", () => {
  assert.equal(c.moduloUsavel(true, false), true, "app com produto: como sempre");
  assert.equal(c.moduloUsavel(false, true), true, "app sem produto: o importado vale");
  assert.equal(c.moduloUsavel(false, false), false, "app sem produto: nenhum outro id");
});

test("pasta deste computador: vale colada no link e no origem.json, nunca na entrada `repo` de um agregador", async () => {
  const { execFileSync } = await import("node:child_process"); const fs = await import("node:fs"); const os = await import("node:os"); const path = await import("node:path");
  const u = "file:///Users/ana/meu-modulo";
  for (const t of ["/Users/ana/meu-modulo", "~/meu-modulo/", "'/Users/ana/meu-modulo'", u]) assert.equal(c.linkDoModulo(t, "/Users/ana"), u, t);
  const estranha = c.linkDoModulo("/Users/ana/Meus módulos/$(id)'; x", "/Users/ana");
  assert.match(estranha, /^file:\/\/\/[A-Za-z0-9._~%/-]+$/, "nada que o shell leia");
  assert.equal(c.pastaLocal(estranha), "/Users/ana/Meus módulos/$(id)'; x");
  for (const ruim of ["file:///a/../b", "file:///a/%2e%2e/b", "file:///a%0ab", "file:///a b", "/Users/ana"]) assert.equal(c.pastaLocal(ruim), null, ruim);
  assert.equal(c.rotuloDaOrigem(u), "/Users/ana/meu-modulo");
  assert.equal(c.pastaDoRepo(u, SHA), `users-ana-meu-modulo-${SHA}`);
  const o = c.parseOrigens(`origem\tcolagem\t${JSON.stringify({ url: u, commit: SHA, em: "2026-12-29T00:00:00Z" })}\n`).get("colagem");
  assert.deepEqual([o.url, o.repositorio], [u, "/Users/ana/meu-modulo"]);
  assert.match(c.origemSh("colagem", { url: u, commit: SHA, em: "2026-12-29T00:00:00Z" }), /file:\/\/\/Users\/ana\/meu-modulo/);
  assert.equal(fonte.repoValido(u), false);
  // O git de verdade baixa dela, com espaço e acento no nome, e só o que está em commit.
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "mod-")); const pasta = path.join(raiz, "Meu módulo"); fs.mkdirSync(pasta);
  try {
    const g = (...a) => execFileSync("git", ["-C", pasta, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { stdio: "pipe" });
    fs.writeFileSync(path.join(pasta, "modulos.json"), "{}"); g("init", "-q"); g("add", "."); g("commit", "-qm", "x"); fs.writeFileSync(path.join(pasta, "solto"), "");
    execFileSync("git", fonte.cloneArgs(c.linkDoModulo(pasta), path.join(raiz, "copia")), { stdio: "pipe" });
    assert.deepEqual(fs.readdirSync(path.join(raiz, "copia")).sort(), [".git", "modulos.json"]);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});
