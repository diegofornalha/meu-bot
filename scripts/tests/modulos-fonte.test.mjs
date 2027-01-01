import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const F = req("../../dist/main/modulos/modulos-fonte-core.js");

test("fonte dos módulos: URLs aceitas e recusadas (nada que o git leia como opção ou transporte que executa)", () => {
  for (const u of ["https://github.com/diegofornalha/meu-bot-diego.git", "ssh://git@github.com/x/y.git", "git@github.com:x/y.git"]) assert.equal(F.repoValido(u), true, u);
  for (const u of ["-u", "ext::sh -c x", "file:///etc", "/Users/x/repo", "https://github.com/../x", "http://github.com/x/y", "", null]) assert.equal(F.repoValido(u), false, String(u));
  assert.equal(F.repoEfetivo("", "meu-bot-diego"), "https://github.com/diegofornalha/meu-bot-diego.git");
  assert.equal(F.repoEfetivo("ext::sh", "meu-bot-diego"), "https://github.com/diegofornalha/meu-bot-diego.git", "inválida volta à padrão");
  // O Finanças mudou de conta e o repositório antigo foi apagado: o app o baixa do endereço novo, e a cópia que veio do
  // antigo não passa por cópia do novo (sem isso o app ficaria no pull de um endereço que responde "Repository not found").
  assert.equal(F.repoPadrao("meu-bot-finance"), "https://github.com/meu-bot-modulos/meu-bot-finance.git");
  assert.equal(F.repoEfetivo("", "meu-bot-finance"), "https://github.com/meu-bot-modulos/meu-bot-finance.git");
  for (const p of F.MIGRADOS) assert.match(p, /^meu-bot-[a-z0-9-]+$/, p);
  const daAntiga = F.montarFonte({ url: F.repoPadrao("meu-bot-finance"), gravada: { url: "https://github.com/diegofornalha/meu-bot-finance.git", commit: "85499fd", em: "2026-12-01T00:00:00Z" }, temManifesto: true, estado: "nunca", agora: Date.now() });
  assert.deepEqual([daAntiga.baixados, daAntiga.repositorio, daAntiga.commit], [false, "meu-bot-modulos/meu-bot-finance", null]);
  assert.equal(F.mesmoRepo("https://github.com/A/B.git", "https://github.com/a/b/"), true);
  assert.equal(F.rotuloRepo("https://user:senha@github.com/a/b.git"), "a/b", "nunca mostra usuário e senha");
  assert.equal(F.rotuloRepo("git@gitlab.com:a/b.git"), "gitlab.com/a/b");
  assert.deepEqual(F.cloneArgs("https://x/y", "/d").slice(-3), ["--", "https://x/y", "/d"]);
  assert.deepEqual(F.cloneArgs("https://x/y", "/d").slice(-5, -3), ["--config", "core.autocrlf=false"], "a cópia guarda o fim de linha do repositório (no Windows o git trocaria para CRLF)");
});

test("fonte dos módulos: resultado do git (rede antes de acesso) e estados", () => {
  assert.equal(F.lerResultado({ code: 0, stdout: "", stderr: "" }), "ok");
  assert.equal(F.lerResultado({ code: 1, stdout: "", stderr: "", naoAchou: true }), "sem-git");
  assert.equal(F.lerResultado({ code: null, stdout: "", stderr: "" }), "sem-rede");
  assert.equal(F.lerResultado({ code: 128, stdout: "", stderr: "ssh: Could not resolve hostname github.com\nfatal: Could not read from remote repository." }), "sem-rede");
  assert.equal(F.lerResultado({ code: 128, stdout: "", stderr: "remote: Repository not found." }), "sem-acesso");
  assert.equal(F.lerResultado({ code: 1, stdout: "", stderr: "fatal: refusing" }), "erro");
  assert.equal(F.estadoDepois("ok", "abc1", "abc1"), "em-dia");
  assert.equal(F.estadoDepois("ok", null, "abc1"), "atualizado");
  assert.equal(F.mostraModulos("sem-acesso", true), false);
  assert.equal(F.mostraModulos("sem-rede", true), true);
});

test("fonte dos módulos: sem git, o aviso ensina o caminho da plataforma (no Windows não há xcode-select)", () => {
  assert.match(F.mensagemFonte("sem-git", "d/r", false, "", false), /^Este Mac não tem o git.*xcode-select --install/);
  const w = F.mensagemFonte("sem-git", "d/r", true, "", true);
  assert.match(w, /^Este computador não tem o git.*winget install --id Git\.Git -e.*git-scm\.com/);
  assert.doesNotMatch(w, /Mac|xcode/);
  assert.match(w, /Mostrando os módulos já baixados\.$/);
  assert.doesNotMatch(F.mensagemFonte("sem-acesso", "d/r", false, "", true), /Mac/);
});

test("fonte dos módulos: a cópia só vale para a URL de onde veio; linha de origem", () => {
  const gravada = F.parseFonteGravada(JSON.stringify({ url: "https://github.com/a/b.git", commit: "abc1234", em: "2026-11-17T10:00:00Z" }));
  const f = F.montarFonte({ url: "https://github.com/a/b", gravada, temManifesto: true, estado: "em-dia", agora: Date.parse("2026-11-17T10:05:00Z") });
  assert.equal(f.baixados, true); assert.equal(f.linha, "Módulos de a/b · commit abc1234 · atualizado há 5 min");
  const outra = F.montarFonte({ url: "https://github.com/a/c", gravada, temManifesto: true, estado: "nunca", agora: Date.now() });
  assert.equal(outra.baixados, false); assert.equal(outra.visiveis, false);
  assert.equal(F.parseFonteGravada("{lixo"), null); assert.equal(F.parseFonteGravada(JSON.stringify({ url: "ext::x", em: "2026" })), null);
});

test("produtos de módulos da máquina: o fixo do app sempre, depois os add-ons com módulos liberados, sem repetir", () => {
  const addons = [{ nome: "meu-bot-finance", modulos: true }, { nome: "meu-bot-diego", modulos: true }, { nome: "meu-bot-x", modulos: false }];
  const todos = () => true;
  assert.deepEqual(F.produtosDeModulos(null, addons, (n) => n === "meu-bot-finance"), ["meu-bot-finance"]);
  assert.deepEqual(F.produtosDeModulos("meu-bot-diego", addons, () => false), ["meu-bot-diego"], "o fixo aparece sem licença (a página diz como liberar)");
  assert.deepEqual(F.produtosDeModulos("meu-bot-diego", addons, todos), ["meu-bot-diego", "meu-bot-finance"], "o fixo primeiro e sem repetir");
  assert.deepEqual(F.produtosDeModulos(null, addons, todos).includes("meu-bot-x"), false, "add-on sem módulos nunca");
  assert.deepEqual(F.produtosDeModulos(null, [], todos), []);
  assert.equal(F.appTemModulos(null, [{ modulos: false }]), false);
  assert.equal(F.appTemModulos(null, [{ modulos: true }]), true);
  assert.equal(F.appTemModulos("meu-bot-diego", []), true);
});

test("módulo importado de repositório privado: a frase manda deixá-lo público e diz como logar o git deste computador", () => {
  // Deixar público resolve sempre e vem primeiro; a outra saída é um comando, não uma tela que o app pode não ter.
  assert.match(F.FRASE_SEM_ACESSO_LOCAL, /não tem acesso.*deixe-o público no GitHub.*gh auth login.*confira o link/);
  assert.doesNotMatch(F.FRASE_SEM_ACESSO_LOCAL, /conecte o GitHub/, "não manda a pessoa a uma tela de contas");
  // É essa a frase que o garantirRepo devolve (modulos-repos.ts).
  assert.match(readFileSync(new URL("../../src/main/modulos/modulos-repos.ts", import.meta.url), "utf8"), /"sem-acesso": FRASE_SEM_ACESSO_LOCAL,/);
});
