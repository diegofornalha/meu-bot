#!/usr/bin/env node
// Recursos do app (docs/guia/recursos.md): funções que moram cada uma no seu repositório e entram no app no
// empacotamento. Os fuses só deixam o app carregar código de dentro do asar, então não existe recurso instalado em
// tempo de execução: o que cada app leva é decidido aqui, e a pessoa só liga ou desliga em Configurações › Recursos.
//
// O repositório de um recurso tem `recurso.json` (id, api, rotulo, descricao, versao) e a pasta `codigo/`, com
// `main.ts` (processo principal, exporta `ativar`), `pagina.ts` (janela, exporta `montar`) e, se quiser, `estilo.css`.
// O de um adicional (`adicional` no `recurso.json`) leva também o módulo que o cartão instala na máquina: o
// `modulos.json` com um módulo só e a pasta dele, conferidos aqui (`conferirModuloDoAdicional`).
// O `recursos.json` da raiz deste repositório diz, para cada id, o repositório e o COMMIT aprovado: trocar de versão é
// um PR que troca o hash. Este script busca esse commit (cópia guardada em build/recursos/), confere que o que está
// na pasta é ele e compila com o mesmo compilador do código de um derivado (scripts/derivado-codigo.mjs) para
// dist/main/recursos-codigo/<id>/ (index.js e recurso.json) e dist/renderer/recursos-codigo/<id>/ (pagina.js e
// estilo.css), de onde o asar os leva.
//
//   node scripts/recursos.mjs                  busca e compila todos os da lista (em dev, depois do `npm run build`)
//   node scripts/recursos.mjs <id>…            só esses
//   node scripts/recursos.mjs --pasta <dir>    compila um recurso de uma pasta deste Mac (quem está escrevendo um)
//
// No empacotamento quem chama é o scripts/package.mjs, com os recursos do produto (`Produto.recursos`).
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compilarCodigo } from "./derivado-codigo.mjs";
import { validar as validarNoMbp } from "./mbp/validar.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LISTA = "recursos.json";
const MANIFESTO = "recurso.json";
const MODULOS = "modulos.json";
const ESTILO = "estilo.css";
/** Os dois arquivos de entrada de um recurso e o nome com que cada um importa (só `import type`) o contrato do core. */
export const LADOS_DO_RECURSO = {
  main: { fonte: "main.ts", alias: "meu-bot/recurso-main", contrato: join("src", "shared", "ipc", "recurso.ts"), exporta: "ativar", tipo: "AtivarRecurso", saida: "index.js" },
  renderer: { fonte: "pagina.ts", alias: "meu-bot/recurso-pagina", contrato: join("src", "renderer", "recursos", "api.ts"), exporta: "montar", tipo: "MontarRecurso", saida: "pagina.js" },
};
const COMMIT_RE = /^[0-9a-f]{40}$/;
/** Repositório público no GitHub: é de onde o build do Windows, no CI, também consegue buscar, sem credencial. */
const REPO_RE = /^https:\/\/github\.com\/[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9_.-]+$/;

// O dono da leitura do `recurso.json` e do formato do id é o core (src/main/recursos/recursos-core.ts): o app aberto
// e o empacotamento têm de recusar as mesmas coisas. Lido do compilado, como o scripts/produtos.mjs lê a tabela.
function nucleo(raiz = RAIZ) {
  const arquivo = join(raiz, "dist", "main", "recursos", "recursos-core.js");
  if (!existsSync(arquivo)) throw new Error("falta dist/main/recursos/recursos-core.js: rode `npm run build:main` antes");
  return createRequire(import.meta.url)(arquivo);
}

/** Onde o código compilado dos recursos fica em dist/ (e, dali, no asar): uma pasta por lado, com uma por recurso dentro. */
export const destinosDosRecursos = (dist = join(RAIZ, "dist")) => ({ main: join(dist, "main", "recursos-codigo"), renderer: join(dist, "renderer", "recursos-codigo") });

/** Tira de dist/ os recursos compilados. O package.mjs chama antes de empacotar qualquer app e de novo ao sair: o asar leva dist/ inteiro. */
export function limparRecursos(dist = join(RAIZ, "dist")) {
  for (const d of Object.values(destinosDosRecursos(dist))) rmSync(d, { recursive: true, force: true });
}

/** Lê o conteúdo do `recursos.json` (qualquer JSON): `{ ok, lista }` ou `{ ok: false, erro }`. `idRe` é o formato de id do core. */
export function parseLista(raw, idRe) {
  if (!Array.isArray(raw)) return { ok: false, erro: `${LISTA} tem de ser uma lista` };
  const lista = [];
  for (const [n, item] of raw.entries()) {
    const onde = `${LISTA}, item ${n + 1}`;
    if (typeof item !== "object" || item === null || Array.isArray(item)) return { ok: false, erro: `${onde}: tem de ser um objeto com id, repo e commit` };
    const { id, repo, commit } = item;
    if (typeof id !== "string" || !idRe.test(id)) return { ok: false, erro: `${onde}: "id" em minúsculas, dígitos e hífen, começando por letra` };
    if (lista.some((x) => x.id === id)) return { ok: false, erro: `${onde}: o id "${id}" já apareceu` };
    if (typeof repo !== "string" || !REPO_RE.test(repo)) return { ok: false, erro: `${onde} (${id}): "repo" é o endereço do repositório público no GitHub, como https://github.com/dono/nome` };
    // O hash inteiro: uma tag ou um nome de ramo pode passar a apontar para outro código sem ninguém aprovar.
    if (typeof commit !== "string" || !COMMIT_RE.test(commit)) return { ok: false, erro: `${onde} (${id}): "commit" é o hash inteiro do commit aprovado (40 caracteres, de 0 a f), não uma tag nem um ramo` };
    lista.push({ id, repo, commit });
  }
  return { ok: true, lista };
}

/** A lista de recursos aprovados deste checkout. Lança com o motivo se o arquivo falta ou está errado. */
export function lerLista(raiz = RAIZ) {
  const arquivo = join(raiz, LISTA);
  let raw;
  try { raw = JSON.parse(readFileSync(arquivo, "utf8")); } catch (e) { throw new Error(`não li ${arquivo}: ${e instanceof Error ? e.message : String(e)}`); }
  const r = parseLista(raw, nucleo(raiz).ID_DE_RECURSO_RE);
  if (!r.ok) throw new Error(r.erro);
  return r.lista;
}

function git(args, cwd) {
  // Sem as variáveis que apontariam o git para outro repositório (quando isto roda de dentro de um hook) e sem pedir senha.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  for (const v of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[v];
  const r = spawnSync("git", args, { cwd, env, encoding: "utf8", timeout: 180_000 });
  return { ok: r.status === 0, saida: (r.stdout ?? "").trim(), erro: `${r.stderr ?? ""}${r.error ? r.error.message : ""}`.trim() || `git saiu com ${r.status}` };
}

/** A pasta é exatamente o commit pedido? O HEAD é ele e nada foi mexido, acrescentado nem escondido por um .gitignore. */
function ehOCommit(pasta, commit) {
  const head = git(["rev-parse", "HEAD"], pasta);
  if (!head.ok || head.saida !== commit) return false;
  const estado = git(["status", "--porcelain", "--untracked-files=all", "--ignored"], pasta);
  return estado.ok && estado.saida === "";
}

/**
 * Busca o commit aprovado de um recurso e devolve a pasta com ele. A cópia fica em `cache` (build/recursos/, fora do
 * git) e é reaproveitada enquanto for exatamente o commit; mexida ou de outro commit, é apagada e buscada de novo.
 * O git confere o conteúdo pelo próprio hash ao buscar, então a pasta que sai daqui é o que foi aprovado.
 */
export function buscarRecurso({ id, repo, commit }, cache = join(RAIZ, "build", "recursos")) {
  if (!COMMIT_RE.test(commit)) throw new Error(`recurso ${id}: "${commit}" não é um hash inteiro de commit`);
  const pasta = join(cache, `${id}-${commit}`);
  if (existsSync(pasta)) {
    if (ehOCommit(pasta, commit)) return pasta;
    rmSync(pasta, { recursive: true, force: true });
  }
  mkdirSync(pasta, { recursive: true });
  try {
    for (const [args, oQue] of [
      [["init", "-q"], "preparar a pasta"],
      [["fetch", "-q", "--depth", "1", "--no-tags", "--", repo, commit], `buscar o commit ${commit} em ${repo}`],
      [["-c", "advice.detachedHead=false", "checkout", "-q", "--detach", "FETCH_HEAD"], "abrir o commit buscado"],
    ]) {
      const r = git(args, pasta);
      if (!r.ok) throw new Error(`recurso ${id}: não consegui ${oQue}: ${r.erro}`);
    }
    if (!ehOCommit(pasta, commit)) throw new Error(`recurso ${id}: o que veio de ${repo} não é o commit ${commit}`);
  } catch (e) {
    rmSync(pasta, { recursive: true, force: true });
    throw e;
  }
  return pasta;
}

/** O `recurso.json` de uma pasta de recurso, conferido pelo core. Lança com o motivo. */
export function lerManifesto(pasta, raiz = RAIZ) {
  const arquivo = join(pasta, MANIFESTO);
  let raw;
  try { raw = JSON.parse(readFileSync(arquivo, "utf8")); } catch (e) { throw new Error(`não li ${arquivo}: ${e instanceof Error ? e.message : String(e)}`); }
  const r = nucleo(raiz).parseManifesto(raw);
  if (!r.ok) throw new Error(`${arquivo}: ${r.erro}`);
  return r.manifesto;
}

/**
 * O repositório de um adicional leva também o módulo que o cartão instala na máquina (docs/guia/recursos.md › "Recurso
 * que é um adicional"): o `modulos.json`, lido pelo mesmo leitor do app, com um módulo só, do add-on e com o id da
 * tabela do core, e os dois scripts na pasta dele. O código do módulo não entra no app: só é conferido. Lança com o motivo.
 */
function conferirModuloDoAdicional(pasta, manifesto, raiz = RAIZ) {
  const arquivo = join(pasta, MODULOS);
  if (!existsSync(arquivo)) throw new Error(`falta ${arquivo}: o repositório de um adicional leva também o módulo dele, que o cartão instala na máquina`);
  let raw;
  try { raw = JSON.parse(readFileSync(arquivo, "utf8")); } catch (e) { throw new Error(`não li ${arquivo}: ${e instanceof Error ? e.message : String(e)}`); }
  const leitor = join(raiz, "dist", "main", "modulos", "modulos-core.js");
  if (!existsSync(leitor)) throw new Error("falta dist/main/modulos/modulos-core.js: rode `npm run build:main` antes");
  let lido;
  try { lido = createRequire(import.meta.url)(leitor).parseManifesto(raw); } catch (e) { throw new Error(`${arquivo}: ${e instanceof Error ? e.message : String(e)}`); }
  const erro = nucleo(raiz).erroNoModuloDoAdicional(manifesto.adicional, lido);
  if (erro !== null) throw new Error(`${arquivo}: ${erro}`);
  const m = lido.modulos[0];
  for (const script of [m.instalar, m.desinstalar]) if (!existsSync(join(pasta, m.pasta, script))) throw new Error(`${arquivo}: falta ${m.pasta}/${script} (o script do módulo)`);
  // O cartão instala este repositório pelo link: o que o validador público do MBP recusa (atalho que sai da pasta,
  // `testar` sem o script, `recurso.json` e `modulos.json` que não se casam) a prévia do app também recusaria.
  const mbp = validarNoMbp(pasta);
  if (!mbp.ok) throw new Error(`${pasta} está fora do MBP ${mbp.mbp} (scripts/mbp/validar.mjs): ${mbp.erros.join("; ")}`);
}

/**
 * Compila o recurso que está em `pasta` para dentro de `dist` e devolve o manifesto dele. `id`, quando dado, é o que
 * a lista espera: um repositório que diz outro id no `recurso.json` é recusado. Ou sai tudo (os dois lados, o
 * manifesto e o estilo), ou nada.
 */
export function compilarRecurso({ pasta, id, dist = join(RAIZ, "dist"), raiz = RAIZ }) {
  const manifesto = lerManifesto(pasta, raiz);
  if (id !== undefined && manifesto.id !== id) throw new Error(`${join(pasta, MANIFESTO)} diz "${manifesto.id}", mas a lista pede "${id}"`);
  if (manifesto.adicional != null) conferirModuloDoAdicional(pasta, manifesto, raiz);
  const base = destinosDosRecursos(dist);
  const destinos = { main: join(base.main, manifesto.id), renderer: join(base.renderer, manifesto.id) };
  try {
    compilarCodigo({ pasta, destinos, raiz, lados: LADOS_DO_RECURSO, dono: "recurso" });
    // O app aberto lê o manifesto ao lado do código (src/main/recursos/recursos.ts): o conferido, não o texto do repositório.
    writeFileSync(join(destinos.main, MANIFESTO), `${JSON.stringify(manifesto, null, 2)}\n`);
    const estilo = join(pasta, "codigo", ESTILO);
    if (existsSync(estilo)) copyFileSync(estilo, join(destinos.renderer, ESTILO));
  } catch (e) {
    for (const d of Object.values(destinos)) rmSync(d, { recursive: true, force: true });
    throw new Error(`recurso ${manifesto.id}: ${e instanceof Error ? e.message : String(e)}`);
  }
  return manifesto;
}

/**
 * Deixa em `dist` os recursos de ids `ids`, cada um do commit aprovado na lista, mais os de `pastas` (pastas deste
 * Mac, de quem está escrevendo um recurso: a pasta ganha da lista quando o id é o mesmo). Devolve, por recurso,
 * `{ id, versao, origem }`. Lança no primeiro que não der, sem deixar nenhum para trás. `lista` é a de recursos
 * aprovados; sem ela, a do `recursos.json` deste checkout, lida só se algum id depender dela.
 */
export function prepararRecursos({ ids, pastas = [], lista, raiz = RAIZ, dist = join(raiz, "dist"), cache = join(raiz, "build", "recursos") }) {
  limparRecursos(dist);
  const feitos = [];
  try {
    const locais = new Map();
    for (const p of pastas) {
      const m = lerManifesto(p, raiz);
      if (locais.has(m.id)) throw new Error(`duas pastas trazem o recurso "${m.id}": ${locais.get(m.id)} e ${p}`);
      locais.set(m.id, p);
    }
    const pedidos = [...new Set([...ids, ...locais.keys()])];
    const aprovados = lista ?? (pedidos.some((id) => !locais.has(id)) ? lerLista(raiz) : []);
    for (const id of pedidos) {
      const local = locais.get(id);
      if (local !== undefined) { const m = compilarRecurso({ pasta: local, id, dist, raiz }); feitos.push({ id, versao: m.versao, origem: `pasta ${local}` }); continue; }
      const item = aprovados.find((x) => x.id === id);
      if (item === undefined) throw new Error(`o recurso "${id}" não está em ${LISTA} (lá estão: ${aprovados.map((x) => x.id).join(", ") || "nenhum"})`);
      const m = compilarRecurso({ pasta: buscarRecurso(item, cache), id, dist, raiz });
      feitos.push({ id, versao: m.versao, origem: `${item.repo} @ ${item.commit.slice(0, 12)}` });
    }
  } catch (e) {
    limparRecursos(dist);
    throw e;
  }
  return feitos;
}

/** `--recurso <pasta>` (pode repetir) na linha de comando do package.mjs; `--pasta <dir>` na deste script. Sai com 64 se faltar a pasta. */
export function pastasFromArgv(argv, opcao) {
  const pastas = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== opcao) continue;
    const dita = argv[i + 1];
    if (dita === undefined || dita === "" || dita.startsWith("--")) { console.error(`✗ falta a pasta depois de ${opcao} (a do repositório do recurso, com o ${MANIFESTO})`); process.exit(64); }
    pastas.push(resolve(dita));
    i++;
  }
  return pastas;
}

// Linha de comando (dev): compila para o dist/ deste checkout.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2);
  const pastas = pastasFromArgv(argv, "--pasta");
  const ids = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--pasta");
  if (!existsSync(join(RAIZ, "dist", "main"))) { console.error("✗ falta dist/: rode `npm run build` antes (ele apaga dist/, então os recursos são compilados depois)"); process.exit(1); }
  try {
    const pedidos = ids.length > 0 || pastas.length > 0 ? ids : lerLista().map((x) => x.id);
    const feitos = prepararRecursos({ ids: pedidos, pastas });
    if (feitos.length === 0) console.log(`${LISTA} está vazio: nenhum recurso a compilar`);
    for (const f of feitos) console.log(`✓ recurso ${f.id} ${f.versao} (${f.origem}) em ${relative(RAIZ, destinosDosRecursos().main)}/${f.id}`);
  } catch (e) { console.error(`✗ ${e instanceof Error ? e.message : String(e)}`); process.exit(64); }
}
