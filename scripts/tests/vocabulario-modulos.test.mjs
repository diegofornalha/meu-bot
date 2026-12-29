// O que é um módulo, o catálogo e onde mora cada lista estão em docs/guia/modulos.md; o CLAUDE.md, o índice dos guias
// e a skill novo-modulo apontam para lá. Este teste impede o guia de envelhecer: guia ou título citado que não existe,
// nome numa lista do código sem linha no catálogo, lista nova (ou que mudou de arquivo) fora do mapa e número diferente
// do código reprovam aqui, com a frase do que falta. Em 29 dez 2026 o guia dizia três coisas que o código já não fazia,
// e o índice citava sete seções que não existiam mais. As duas últimas regras seguram o vocabulário do lado do código:
// ninguém volta a escrever "módulo Pro", e o passo da skill novo-modulo que o código cita tem de existir na skill.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { MODULOS_GRATIS } from "../../dist/renderer/modulos/modulos-gratis-core.js";
import { PAGINAS_DE_ADICIONAL } from "../../dist/shared/paginas-de-adicional.js";

const req = createRequire(import.meta.url);
const RAIZ = join(import.meta.dirname, "..", "..");
const V = req("../../dist/main/app/variant-core.js");
const B = req("../../backend-colima/licenca.js");
const I = req("../../dist/main/modulos/modulos-importar-core.js");
const P = req("../../dist/main/modulos/modulos-pagina-core.js");

const GUIA = "docs/guia/modulos.md";
const ler = (rel) => readFileSync(join(RAIZ, rel), "utf8");
const guia = ler(GUIA);
/** Os arquivos de uma pasta com uma das extensões (caminhos a partir da raiz), sem entrar em node_modules. */
const arquivos = (dir, exts) => (!existsSync(join(RAIZ, dir)) ? [] : readdirSync(join(RAIZ, dir)).flatMap((f) => {
  const rel = `${dir}/${f}`;
  if (statSync(join(RAIZ, rel)).isDirectory()) return f === "node_modules" ? [] : arquivos(rel, exts);
  return exts.some((e) => f.endsWith(e)) ? [rel] : [];
}));
/** O texto de uma seção de nível 2 do guia: do título até o próximo "## ". */
function secao(titulo) {
  const linhas = guia.split("\n");
  const i = linhas.findIndex((l) => l === `## ${titulo}`);
  assert.notEqual(i, -1, `${GUIA}: falta a seção "## ${titulo}"`);
  const fim = linhas.findIndex((l, k) => k > i && l.startsWith("## "));
  return linhas.slice(i, fim === -1 ? undefined : fim).join("\n");
}
const titulos = guia.split("\n").filter((l) => /^#{2,3} /.test(l)).map((l) => l.replace(/^#+ /, ""));
/** As âncoras que o GitHub dá aos títulos de um guia: minúsculas, sem pontuação, espaço vira hífen; o repetido ganha -1, -2. */
function ancoras(md) {
  const vistas = new Map(), todas = new Set();
  let emBloco = false;
  for (const l of md.split("\n")) {
    if (l.startsWith("```")) { emBloco = !emBloco; continue; }
    const m = emBloco ? null : /^#{1,6} (.+)$/.exec(l);
    if (m === null) continue;
    const base = m[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
    const n = vistas.get(base) ?? 0;
    vistas.set(base, n + 1);
    todas.add(n === 0 ? base : `${base}-${n}`);
  }
  return todas;
}
const semEscape = (a) => { try { return decodeURIComponent(a); } catch { return a; } };

test("todo guia citado como docs/guia/<nome>.md existe, e o link com âncora aponta um título que o guia tem", () => {
  const textos = ["CLAUDE.md", "README.md", ...arquivos("docs", [".md"]), ...arquivos(".claude/skills", [".md"]), ...arquivos("src", [".ts"]), ...arquivos("scripts", [".mjs", ".sh"]), ...arquivos("backend-colima", [".js", ".mjs"]), ...arquivos("conta-api/src", [".ts"])];
  const quebrados = new Set(), ancorasDe = new Map();
  let citacoes = 0;
  for (const rel of textos) {
    const txt = ler(rel);
    // Cada citação é [guia, âncora ou undefined].
    const citados = [...txt.matchAll(/docs\/guia\/([A-Za-z0-9._-]+\.md)(?:#([^)\s"'`\]]+))?/g)].map((m) => [m[1], m[2]]);
    // Dentro de docs/, o link é relativo: "(guia/x.md)" no índice, "(x.md)" entre os guias e "(#título)" no próprio guia.
    if (/^docs\/[^/]+\.md$/.test(rel)) for (const m of txt.matchAll(/\]\(guia\/([A-Za-z0-9._-]+\.md)(?:#([^)\s]+))?\)/g)) citados.push([m[1], m[2]]);
    if (rel.startsWith("docs/guia/")) {
      for (const m of txt.matchAll(/\]\(([A-Za-z0-9._-]+\.md)(?:#([^)\s]+))?\)/g)) citados.push([m[1], m[2]]);
      for (const m of txt.matchAll(/\]\(#([^)\s]+)\)/g)) citados.push([rel.slice("docs/guia/".length), m[1]]);
    }
    citacoes += citados.length;
    for (const [nome, ancora] of citados) {
      if (!existsSync(join(RAIZ, "docs", "guia", nome))) { quebrados.add(`${rel} cita docs/guia/${nome}, que não existe`); continue; }
      if (ancora === undefined) continue;
      if (!ancorasDe.has(nome)) ancorasDe.set(nome, ancoras(ler(`docs/guia/${nome}`)));
      if (!ancorasDe.get(nome).has(semEscape(ancora))) quebrados.add(`${rel} aponta docs/guia/${nome}#${ancora}, e o guia não tem título com essa âncora`);
    }
  }
  assert.ok(citacoes > 50, `o teste perdeu as citações: achou só ${citacoes}`);
  assert.deepEqual([...quebrados], [], "guia renomeado ou apagado: acerte a citação, ou deixe no nome antigo um arquivo curto que aponte o novo. Título renomeado: acerte a âncora de quem aponta para ele");
});

test("o CLAUDE.md, o índice dos guias e a skill novo-modulo apontam o guia dos módulos; o índice só cita seções que existem", () => {
  assert.ok(ler("CLAUDE.md").includes(GUIA), `o CLAUDE.md tem de apontar ${GUIA}: é onde uma sessão nova descobre o que é módulo`);
  assert.ok(ler(".claude/skills/novo-modulo/SKILL.md").includes(GUIA), `a skill novo-modulo tem de apontar ${GUIA} (o contrato e os caminhos)`);
  const linha = ler("docs/GUIA.md").split("\n").find((l) => l.includes("](guia/modulos.md)"));
  assert.ok(linha, "docs/GUIA.md: falta a linha do guia/modulos.md no índice");
  const secoes = linha.slice(linha.indexOf(") | ") + 4).replace(/\s*\|\s*$/, "").split(";").map((s) => s.trim()).filter((s) => s !== "");
  assert.ok(secoes.length >= 5, "docs/GUIA.md: a linha do guia/modulos.md lista as seções dele, separadas por ponto e vírgula");
  for (const s of secoes) assert.ok(titulos.some((t) => t === s || t.startsWith(`${s} (`)), `docs/GUIA.md cita a seção "${s}", que não é título de ${GUIA}`);
});

test("todo nome das listas de add-ons, módulos e páginas de adicional tem linha no Catálogo, e o Catálogo não guarda nome que saiu", () => {
  const catalogo = secao("Catálogo");
  const naTabela = catalogo.split("\n").filter((l) => l.startsWith("|"));
  const temLinha = (nome) => naTabela.some((l) => l.includes(`\`${nome}\``));
  const listas = {
    "ADDONS (src/main/app/variant-core.ts)": V.ADDONS.map((a) => a.nome),
    "MODULOS_SEM_LICENCA (backend-colima/licenca.js)": B.MODULOS_SEM_LICENCA,
    "MODULOS_DO_PRO (backend-colima/licenca.js)": B.MODULOS_DO_PRO,
    "MODULOS_LIVRES (backend-colima/licenca.js)": B.MODULOS_LIVRES,
    "MODULOS_GRATIS (src/renderer/modulos/modulos-gratis-core.ts)": MODULOS_GRATIS.map((g) => g.repositorio.replace(/\.git$/, "").split("/").pop()),
    "PAGINAS_DE_ADICIONAL (src/shared/paginas-de-adicional.ts)": PAGINAS_DE_ADICIONAL,
  };
  for (const [lista, nomes] of Object.entries(listas)) {
    assert.ok(nomes.length > 0, `${lista} veio vazia: o teste perdeu a lista`);
    for (const nome of nomes) assert.ok(temLinha(nome), `\`${nome}\`, de ${lista}, não tem linha no Catálogo de ${GUIA}: acrescente uma, dizendo o que é, quem libera e onde aparece`);
  }
  const conhecidos = new Set([...V.ADDONS.map((a) => a.nome), ...V.NAO_ADDON, ...B.MODULOS_DO_PRO, ...B.MODULOS_LIVRES]);
  for (const m of catalogo.matchAll(/`(meu-bot-[a-z0-9-]+)`/g)) assert.ok(conhecidos.has(m[1]), `o Catálogo de ${GUIA} cita \`${m[1]}\`, que não está em ADDONS, MODULOS_DO_PRO, MODULOS_LIVRES nem NAO_ADDON: tire a linha ou acerte o nome`);
});

test("toda lista de add-ons e de módulos do código tem linha em \"Onde mora cada lista\", com o arquivo certo, e o mapa não aponta lista que sumiu", () => {
  // Constantes com cara de lista que não são lista de nomes: ficam de fora do mapa, cada uma com o motivo.
  const FORA_DO_MAPA = new Map([
    ["MODULOS_DIR", "a pasta dos módulos na máquina"],
    ["MODULOS_CONF", "a pasta das credenciais dos módulos na máquina"],
    ["MODULOS_KEY", "a chave que os módulos usam para falar com o backend"],
    ["NAO_ADDON_SET", "o NAO_ADDON como conjunto, para a consulta"],
  ]);
  // As listas do site que o mapa também guarda (os nomes delas não têm os começos de nome que a busca abaixo pega).
  const TAMBEM_NO_MAPA = ["FICHAS", "ABACATEPAY_ADDONS", "APPS_DO_SITE", "TEXTOS_DOS_APPS"];
  // No console do site só os *-core.js (regra pura) guardam lista; o console.js lê as dele da configuração da página.
  const fontes = [...arquivos("src", [".ts"]), ...arquivos("backend-colima", [".js", ".mjs"]), ...arquivos("conta-api/src", [".ts"]), ...arquivos("conta-api/public", ["-core.js"])];
  const palavras = new Set();
  /** Lista → os arquivos que a declaram no topo (`const NOME` ou `export const NOME`). */
  const noCodigo = new Map();
  for (const rel of fontes) {
    const txt = ler(rel);
    for (const m of txt.matchAll(/\b[A-Z][A-Z0-9_]{3,}\b/g)) palavras.add(m[0]);
    for (const m of txt.matchAll(/^(?:export\s+)?const\s+((?:ADDONS|ADICIONA|MODULOS_|NAO_ADDON|PAGINAS_DE_ADICIONAL|PAGINAS_DO_ADDON)[A-Z0-9_]*|APPS_APOSENTADOS|PLANOS_ADDON|IDS_DE_MODULO)\b/gm)) noCodigo.set(m[1], [...(noCodigo.get(m[1]) ?? []), rel]);
  }
  assert.ok(noCodigo.has("ADDONS") && noCodigo.has("MODULOS_DO_PRO"), "o teste perdeu as listas: a busca não achou ADDONS nem MODULOS_DO_PRO");
  const linhas = secao("Onde mora cada lista").split("\n").filter((l) => l.startsWith("| `"));
  const nomesDa = (l) => [...l.split(" | ")[0].matchAll(/`([A-Z][A-Z0-9_]+)`/g)].map((m) => m[1]);
  const linhaDe = (nome) => linhas.find((l) => nomesDa(l).includes(nome));
  assert.ok(linhas.length >= 15, "\"Onde mora cada lista\" perdeu a tabela");
  for (const [nome, onde] of noCodigo) {
    if (FORA_DO_MAPA.has(nome)) continue;
    const linha = linhaDe(nome);
    assert.ok(linha, `${nome} (${onde.join(", ")}) não tem linha em "Onde mora cada lista" de ${GUIA}: acrescente uma com o arquivo e o que ela decide (ou ponha em FORA_DO_MAPA, neste teste, com o motivo)`);
    for (const rel of onde) assert.ok(linha.includes(`\`${rel}\``), `${nome} é declarada em ${rel}, e a linha dela em "Onde mora cada lista" de ${GUIA} não cita esse arquivo: acerte a coluna "Arquivo"`);
  }
  for (const nome of TAMBEM_NO_MAPA) assert.ok(linhaDe(nome), `${nome} não tem mais linha em "Onde mora cada lista" de ${GUIA}: devolva a linha (ou tire o nome de TAMBEM_NO_MAPA, neste teste, se a lista acabou)`);
  for (const nome of FORA_DO_MAPA.keys()) assert.ok(noCodigo.has(nome), `FORA_DO_MAPA guarda ${nome}, que não existe mais no código: tire daqui`);
  for (const nome of linhas.flatMap(nomesDa)) assert.ok(palavras.has(nome), `"Onde mora cada lista" de ${GUIA} aponta ${nome}, que não existe mais no código: tire a linha ou acerte o nome`);
});

test("os limites que o guia diz são os do código", () => {
  const importar = /acima de (\d+) arquivos ou (\d+) MB/.exec(guia);
  assert.ok(importar, `${GUIA}: não achei "acima de N arquivos ou N MB" na seção de importar`);
  assert.equal(Number(importar[1]), I.MODULO_MAX_ARQUIVOS, `${GUIA} diz ${importar[1]} arquivos; MODULO_MAX_ARQUIVOS é ${I.MODULO_MAX_ARQUIVOS}`);
  assert.equal(Number(importar[2]), I.MODULO_MAX_BYTES / 1024 / 1024, `${GUIA} diz ${importar[2]} MB; MODULO_MAX_BYTES dá ${I.MODULO_MAX_BYTES / 1024 / 1024} MB`);
  const copia = /repositório com mais de (\d+)\s+arquivos é recusado/.exec(guia);
  assert.ok(copia, `${GUIA}: não achei "repositório com mais de N arquivos é recusado"`);
  assert.equal(Number(copia[1]), I.COPIA_MAX_ARQUIVOS, `${GUIA} diz ${copia[1]} arquivos no download; COPIA_MAX_ARQUIVOS é ${I.COPIA_MAX_ARQUIVOS}`);
  const chat = /caixa do chat \(até (\d+) caracteres/.exec(guia);
  assert.ok(chat, `${GUIA}: não achei "caixa do chat (até N caracteres" no contrato`);
  assert.equal(Number(chat[1]), P.TEXTO_DO_CHAT_MAX, `${GUIA} diz ${chat[1]} caracteres; TEXTO_DO_CHAT_MAX é ${P.TEXTO_DO_CHAT_MAX}`);
});

// Este arquivo escreve os termos que as duas regras abaixo procuram, para explicá-los: fica de fora das duas buscas.
const ESTE = "scripts/tests/vocabulario-modulos.test.mjs";

test("o código do app, os scripts e o Worker não chamam de \"módulo Pro\" o que o Pro libera", () => {
  // O Pro libera páginas de adicional, o CRM e módulos do app, e nenhum deles é "módulo Pro": até 29 dez 2026 eram 26
  // comentários em src/ e 5 linhas nos testes, e quem lia concluía que o Navegador era um módulo. A quebra de linha do
  // comentário pode cair no meio do termo, por isso a busca é no texto inteiro. O backend-colima/ entra aqui quando os
  // comentários de lá forem trocados (mexer lá obriga a subir a versão do backend).
  const termo = () => /m[óo]dulos?(?:[ \t]+|[ \t]*\r?\n[ \t]*(?:\*|\/\/|#)?[ \t]*)pro(?![\p{L}\p{N}_-])/giu;
  for (const exemplo of ["Navegador (módulo Pro)", "a regra dos módulos\n * Pro (browserAccess)", "# MÓDULOS PRO"]) assert.ok(termo().test(exemplo), `a busca deixou de achar ${JSON.stringify(exemplo)}`);
  for (const exemplo of ["os módulos do Pro", "o módulo produto", "o módulo provê a página"]) assert.ok(!termo().test(exemplo), `a busca passou a acusar ${JSON.stringify(exemplo)}`);
  const fontes = [...arquivos("src", [".ts", ".mts", ".html", ".css"]), ...arquivos("scripts", [".mjs", ".cjs", ".sh", ".ts"]), ...arquivos("conta-api/src", [".ts"])].filter((rel) => rel !== ESTE);
  assert.ok(fontes.length > 800, `o teste perdeu os arquivos: achou só ${fontes.length}`);
  const achados = fontes.flatMap((rel) => { const txt = ler(rel); return [...txt.matchAll(termo())].map((m) => `${rel}:${txt.slice(0, m.index).split("\n").length} diz "${m[0].replace(/[\s*/#]+/g, " ")}"`); });
  assert.deepEqual(achados, [], `"módulo Pro" não existe no vocabulário (${GUIA}): escreva o que a coisa é e quem libera, como "página de adicional: Pro ou o adicional dela", "pede o Pro ou o adicional CRM" ou "o que é do Pro". O módulo de repositório que vem com o Pro é "módulo do Pro" (MODULOS_DO_PRO)`);
});

test("o passo da skill novo-modulo que o código cita existe na skill", () => {
  // Em 29 dez 2026 a skill ganhou três caminhos (A, B e C) e os passos mudaram de nome; o checklist de Produtos, no
  // admin (src/main/admin/produtos-core.ts), continuou mandando para um "passo 5" que já não existia.
  const SKILL = ".claude/skills/novo-modulo/SKILL.md";
  const passos = new Set([...ler(SKILL).matchAll(/^#{2,3} (?:Passo )?([A-Z]?\d+):/gm)].map((m) => m[1]));
  assert.ok(passos.has("0") && passos.has("A1") && passos.size >= 8, `o teste perdeu os passos de ${SKILL}: os títulos são "## Passo 0:", "### A1:", "### C1:"`);
  const citacao = () => /skill `?novo-modulo`?,? (?:no )?passo ([A-Z]?\d+)|passo ([A-Z]?\d+) da skill `?novo-modulo/gi;
  for (const exemplo of ["(skill novo-modulo, passo C5)", "a skill `novo-modulo`, passo 0", "o passo A3 da skill novo-modulo"]) assert.ok(citacao().test(exemplo), `a busca deixou de achar ${JSON.stringify(exemplo)}`);
  const textos = ["CLAUDE.md", ...arquivos(".claude/skills", [".md"]), ...arquivos("src", [".ts"]), ...arquivos("scripts", [".mjs", ".sh"]), ...arquivos("conta-api/src", [".ts"])].filter((rel) => rel !== ESTE && rel !== SKILL);
  for (const rel of textos) for (const m of ler(rel).matchAll(citacao())) {
    const passo = (m[1] ?? m[2]).toUpperCase();
    assert.ok(passos.has(passo), `${rel} cita o passo ${passo} da skill novo-modulo, e ${SKILL} não tem título "${passo}:" (os passos de hoje: ${[...passos].join(", ")}): acerte a citação`);
  }
});
