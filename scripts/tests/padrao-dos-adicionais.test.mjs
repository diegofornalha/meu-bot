// O padrão dos adicionais (decisão do dono em 31 dez 2026): todo adicional com cartão em Módulos › Adicionais instala
// um módulo de repositório que mora em github.com/meu-bot-modulos, no MBP. Dois jeitos de fugir disso passavam sem
// ninguém ver: um cartão novo com o código solto no app, sem módulo para desligar, e um repositório citado em outra
// conta, que a pessoa não consegue importar pelo padrão. Este teste fecha os dois, e o CLAUDE.md diz onde está a regra.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const req = createRequire(import.meta.url);
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ler = (rel) => readFileSync(path.join(raiz, rel), "utf8");
const { ADDONS } = req("../../dist/main/app/variant-core.js");
const { ADICIONAIS_DO_APP } = req("../../dist/shared/adicionais.js");
const { MODULO_ACESSO_WEB, MODULO_CONTAS_CLAUDE, MODULO_CONTROLE_EXTERNO, MODULOS_DO_APP } = req("../../dist/shared/modulos-do-app.js");
const { REPO_TEMA } = req("../../dist/shared/tema.js");
const { REPO_SUGESTOES } = req("../../dist/shared/perguntas.js");

const CONTA = "https://github.com/meu-bot-modulos/";
/**
 * Os cartões do bloco "Adicionais", na ordem da página (modulos-page.ts › blocoAdicionais), com o add-on e o
 * repositório do módulo que o cartão instala. null = ainda sem módulo de repositório.
 */
const doApp = (addon) => ADICIONAIS_DO_APP.find((a) => a.addon === addon)?.repo;
const CARTOES = {
  ax: ["meu-bot-anexos", doApp("meu-bot-anexos")],
  fx: ["meu-bot-fila", doApp("meu-bot-fila")],
  ex: ["meu-bot-esforco", doApp("meu-bot-esforco")],
  mx: ["meu-bot-contas-claude", MODULOS_DO_APP.find((m) => m.modulo === MODULO_CONTAS_CLAUDE)?.repo],
  sx: ["meu-bot-statusline", doApp("meu-bot-statusline")],
  cx: ["meu-bot-controle-externo", MODULOS_DO_APP.find((m) => m.modulo === MODULO_CONTROLE_EXTERNO)?.repo],
  tx: ["meu-bot-tema", REPO_TEMA],
  gx: ["meu-bot-sugestoes", REPO_SUGESTOES],
  wx: ["meu-bot-acesso-web", MODULOS_DO_APP.find((m) => m.modulo === MODULO_ACESSO_WEB)?.repo],
};
/**
 * Os que ainda não têm módulo: o cartão deles não tem o que desligar. A lista só encolhe, e está vazia desde jan 2027
 * (o Controle externo e o Mais contas do Claude ganharam os deles). Cartão novo não entra aqui: nasce com o módulo.
 */
const SEM_MODULO_AINDA = [];

test("todo cartão de Adicionais está nesta tabela, com o add-on dele", () => {
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  const m = /const lista = \[([^\]]+)\]\.filter\(\(a\): a is Adicional => a !== null\);/.exec(pagina);
  assert.ok(m, "a lista dos cartões de Adicionais mudou de forma (modulos-page.ts › blocoAdicionais): acerte este teste");
  const nomes = m[1].split(",").map((x) => x.trim()).filter((x) => x !== "...recursos.values()").map((x) => (/\? (\w+) : null$/.exec(x)?.[1] ?? x));
  assert.deepEqual(nomes, Object.keys(CARTOES), "cartão novo em Adicionais: ponha-o em CARTOES, com o add-on e o repositório do módulo que ele instala");
  for (const [addon] of Object.values(CARTOES)) assert.ok(ADDONS.some((a) => a.nome === addon), `${addon} não está em ADDONS (variant-core.ts)`);
  // O recurso que é um adicional entra pelo `...recursos`: a tabela do core tem de ser só a dos quatro daqui.
  assert.deepEqual(ADICIONAIS_DO_APP.map((a) => a.addon).sort(), Object.values(CARTOES).map(([a]) => a).filter((a) => doApp(a) !== undefined).sort(), "adicional novo em ADICIONAIS_DO_APP: ponha o cartão dele em CARTOES");
});

test("o módulo de cada adicional mora em meu-bot-modulos, num repositório com o nome do add-on", () => {
  for (const [addon, repo] of Object.values(CARTOES)) {
    if (repo === null) { assert.ok(SEM_MODULO_AINDA.includes(addon), `${addon}: cartão sem módulo de repositório. Adicional novo nasce com o módulo dele em ${CONTA}`); continue; }
    assert.equal(repo, `${CONTA}${addon}`, `${addon}: o repositório do módulo é ${CONTA}${addon}`);
    assert.ok(!SEM_MODULO_AINDA.includes(addon), `${addon} ganhou módulo: tire-o de SEM_MODULO_AINDA`);
  }
  for (const a of ADICIONAIS_DO_APP) assert.equal(a.repo, `${CONTA}${a.addon}`, a.addon);
  for (const m of MODULOS_DO_APP) assert.ok(m.repo.startsWith(`${CONTA}meu-bot-`), m.modulo);
});

/** Os arquivos de código do app e a lista dos recursos aprovados. */
function fontes(dir) {
  return readdirSync(path.join(raiz, dir)).flatMap((n) => { const rel = `${dir}/${n}`; return statSync(path.join(raiz, rel)).isDirectory() ? fontes(rel) : /\.(ts|json|html)$/.test(n) ? [rel] : []; });
}
test("nenhum endereço de módulo no código do app aponta para fora de meu-bot-modulos", () => {
  /** O que ainda não migrou, com o motivo. A lista só encolhe: exceção que ninguém mais cita reprova. */
  const POR_MIGRAR = { "diegofornalha/meu-bot-recurso-baixar-midia": "recurso comum (não é adicional nem módulo); está na fila da migração" };
  const achados = new Map();
  for (const arq of [...fontes("src"), "recursos.json"]) for (const m of ler(arq).matchAll(/github\.com[/:]([A-Za-z0-9_-]+)\/(meu-bot-[a-z0-9-]+)/g)) {
    // O repositório do próprio app e os dos apps derivados (-app) não são módulos.
    if (m[1] === "meu-bot-modulos" || m[2].endsWith("-app")) continue;
    achados.set(`${m[1]}/${m[2]}`, arq);
  }
  for (const [repo, arq] of achados) assert.ok(repo in POR_MIGRAR, `${arq} cita ${repo}: repositório de módulo mora em github.com/meu-bot-modulos (ou entra em POR_MIGRAR, com o motivo)`);
  for (const repo of Object.keys(POR_MIGRAR)) assert.ok(achados.has(repo), `${repo} já não é citado: tire-o de POR_MIGRAR`);
});

test("a regra está escrita onde a próxima sessão lê", () => {
  const claude = ler("CLAUDE.md");
  for (const trecho of ["Módulo e adicional seguem o MBP", "github.com/meu-bot-modulos/meu-bot-protocol", "cartao-regra-unica.test.mjs", "mbp-validador.test.mjs", "padrao-dos-adicionais.test.mjs"]) assert.ok(claude.includes(trecho), `CLAUDE.md sem "${trecho}"`);
  const skill = ler(".claude/skills/novo-modulo/SKILL.md");
  for (const trecho of ["meu-bot-protocol", "scripts/mbp/validar.mjs", "ciclo.mjs", "mbp.yml"]) assert.ok(skill.includes(trecho), `a skill novo-modulo sem "${trecho}"`);
  assert.ok(ler("docs/PRODUTO.md").includes("MBP"), "docs/PRODUTO.md sem o MBP");
});
