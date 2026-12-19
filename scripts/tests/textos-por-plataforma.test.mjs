// Textos por plataforma: o que a tela escreve para o macOS ("Cmd+K", "neste Mac") chega ao Windows como "Ctrl+K" e
// "neste Windows". As regras são puras; a varredura garante que texto novo com tecla do Mac passa por elas.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { rotuloTeclas, dicaTeclas } = await import("../../dist/renderer/lib/teclas-core.js");
const { textoDaPlataforma, porPlataforma } = await import("../../dist/renderer/lib/plataforma.js");
const { esteComputador, nesteComputador, desteComputador } = await import("../../dist/main/app/computador.js");
const { ATALHOS } = await import("../../dist/renderer/lib/busca-core.js");

test("dica de tecla: Cmd vira Ctrl com ou sem espaços, Option vira Alt, e no Mac nada muda", () => {
  assert.equal(dicaTeclas("Nova aba (Cmd+T)", false), "Nova aba (Ctrl+T)");
  assert.equal(dicaTeclas("Aperte Cmd + K DUAS vezes", false), "Aperte Ctrl + K DUAS vezes");
  assert.equal(dicaTeclas("Option+clique: abre ao lado", false), "Alt+clique: abre ao lado");
  assert.equal(dicaTeclas("Zoom (Cmd+= aumenta, Cmd+- diminui, Cmd+0 volta)", false), "Zoom (Ctrl+= aumenta, Ctrl+- diminui, Ctrl+0 volta)");
  assert.equal(dicaTeclas("Aperte Cmd + K, ou Option+clique", true), "Aperte Cmd + K, ou Option+clique");
});

test("com o foco no terminal e sem a ⌘, o atalho do app pede o Shift (a Ctrl sozinha é do shell)", () => {
  assert.equal(dicaTeclas("Buscar no terminal (Cmd+F)", false, true), "Buscar no terminal (Ctrl+Shift+F)");
  assert.equal(dicaTeclas("Mais um terminal (Cmd+Shift+J)", false, true), "Mais um terminal (Ctrl+Shift+J)");
  assert.equal(dicaTeclas("Buscar no terminal (Cmd+F)", true, true), "Buscar no terminal (Cmd+F)");
  assert.equal(rotuloTeclas("⌘F", false, true), "Ctrl+Shift+F");
  assert.equal(rotuloTeclas("⌘⇧J", false, true), "Ctrl+Shift+J");
  assert.equal(rotuloTeclas("⌘F", false), "Ctrl+F");
  assert.equal(rotuloTeclas("⌘F", true, true), "⌘F");
  // Na folha de atalhos, só a busca do terminal é apertada com o foco nele.
  assert.deepEqual(ATALHOS.flatMap((g) => g.atalhos).filter((a) => a.noTerminal === true).map((a) => a.o_que), ["Buscar dentro do terminal (com ele em foco)"]);
});

test("texto escrito para o Mac: no Windows troca o nome do computador, o Finder, o macOS e o Keychain", () => {
  assert.equal(textoDaPlataforma("Você ainda não entrou com sua conta meu-bot neste Mac.", true), "Você ainda não entrou com sua conta meu-bot neste Windows.");
  assert.equal(textoDaPlataforma("Este Mac aguarda a liberação do admin", true), "Este Windows aguarda a liberação do admin");
  assert.equal(textoDaPlataforma("Abrir esta página no navegador do Mac", true), "Abrir esta página no navegador do Windows");
  assert.equal(textoDaPlataforma("pasta aberta no Finder", true), "pasta aberta no Explorador de Arquivos");
  assert.equal(textoDaPlataforma("aqui ele vai para o Keychain deste Mac e nunca sai do app.", true), "aqui ele vai para o cofre de senhas deste Windows e nunca sai do app.");
  assert.equal(textoDaPlataforma("Se o macOS pedir permissão, permita.", true), "Se o Windows pedir permissão, permita.");
  // No Mac nada muda; e a frase que já cita o Windows foi escrita para os dois.
  assert.equal(textoDaPlataforma("pasta aberta no Finder", false), "pasta aberta no Finder");
  const dosDois = "Abra a pasta (no Finder, no Mac; no Explorador de Arquivos, no Windows).";
  assert.equal(textoDaPlataforma(dosDois, true), dosDois);
  // Palavra que só começa com Mac não é o computador.
  assert.equal(textoDaPlataforma("Macro do Machado", true), "Macro do Machado");
  assert.equal(porPlataforma("a", "b", false), "a");
  assert.equal(porPlataforma("a", "b", true), "b");
});

test("main: o nome do computador nos textos que a pessoa lê", () => {
  assert.deepEqual([esteComputador("darwin"), nesteComputador("darwin"), desteComputador("darwin")], ["este Mac", "neste Mac", "deste Mac"]);
  assert.deepEqual([esteComputador("win32"), nesteComputador("win32"), desteComputador("win32")], ["este Windows", "neste Windows", "deste Windows"]);
});

/** Os .ts de uma pasta, com o caminho relativo a ela. */
function fontes(pasta) {
  const achados = [];
  (function anda(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) anda(p); else if (e.name.endsWith(".ts")) achados.push(p); } })(pasta);
  return achados;
}

test("todo texto do renderer que cita tecla do Mac passa por dica(), rotulo() ou porPlataforma() na hora em que é criado", () => {
  const pasta = path.join(raiz, "src/renderer");
  // Onde a tecla do Mac é dado, não texto pronto: a regra em si e a tabela da folha de atalhos (desenhada por rotulo()).
  const livres = new Set(["lib/teclas-core.ts", "lib/busca-core.ts"]);
  const soltos = [];
  for (const arq of fontes(pasta)) {
    const rel = path.relative(pasta, arq);
    if (livres.has(rel)) continue;
    fs.readFileSync(arq, "utf8").split("\n").forEach((linha, i) => {
      const t = linha.trim();
      if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
      const codigo = linha.replace(/\/\/ .*$/, "").replace(/\/\*.*?\*\//g, "");
      if (!/Cmd ?\+|Option\+|⌘|⌥/.test(codigo)) return;
      // A paleta de comandos passa o `detail` de todo item por dica() num lugar só (o `add` de buildPalette).
      if (rel === "renderer.ts" && /\badd\(\{ id: "a:/.test(codigo)) return;
      if (/\b(?:dica|rotulo|porPlataforma)\(/.test(codigo)) return;
      soltos.push(`${rel}:${i + 1}: ${t.slice(0, 120)}`);
    });
  }
  assert.deepEqual(soltos, []);
  const renderer = fs.readFileSync(path.join(pasta, "renderer.ts"), "utf8");
  assert.match(renderer, /const item = cru\.detail === undefined \? cru : \{ \.\.\.cru, detail: dica\(cru\.detail\) \};/);
});

/** O texto sem os trechos entre `abre` e `fecha` (comentários, scripts e estilos do HTML do próprio app: não é texto de tela). */
function semTrechos(texto, abre, fecha) {
  let fora = "";
  for (let i = 0; ;) {
    const a = texto.indexOf(abre, i);
    if (a < 0) return fora + texto.slice(i);
    fora += texto.slice(i, a);
    const f = texto.indexOf(fecha, a + abre.length);
    if (f < 0) return fora;
    i = f + fecha.length;
  }
}

test("HTML: texto fixo que cita o Mac ou uma tecla dele está num title, num placeholder ou num elemento data-do-mac", () => {
  for (const nome of ["index.html", "picker.html", "relief.html"]) {
    const arq = path.join(raiz, "src/renderer", nome);
    if (!fs.existsSync(arq)) continue;
    const html = semTrechos(semTrechos(semTrechos(fs.readFileSync(arq, "utf8"), "<!--", "-->"), "<script", "</script>"), "<style", "</style>");
    const soltos = [];
    // Cada texto entre tags, com a tag que o abre: ou ela é data-do-mac, ou é a aba "Este Mac" do seletor (picker.ts troca o rótulo).
    for (const m of html.matchAll(/<([a-z0-9]+)([^>]*)>([^<]+)/gi)) {
      const texto = m[3] ?? "";
      if (!/\bMac\b|\bmacOS\b|Cmd ?\+|Option\+|⌘|\bKeychain\b|\bFinder\b/.test(texto)) continue;
      if (/\bdata-do-mac\b/.test(m[2] ?? "") || /data-tipo="mac"/.test(m[2] ?? "")) continue;
      soltos.push(`${nome}: <${m[1]}> ${texto.trim().slice(0, 100)}`);
    }
    assert.deepEqual(soltos, [], nome);
  }
  // As três janelas passam os textos fixos pela mesma função ao abrir.
  for (const nome of ["renderer.ts", "picker.ts"]) assert.match(fs.readFileSync(path.join(raiz, "src/renderer", nome), "utf8"), /textosDaPagina\(\)/);
});

test("o seletor não lista as teclas no cabeçalho (elas continuam valendo: setas, Enter e Esc)", () => {
  const ler = (nome) => fs.readFileSync(path.join(raiz, "src/renderer", nome), "utf8");
  assert.doesNotMatch(ler("picker.html"), /<kbd|class="teclas/);
  assert.doesNotMatch(ler("picker.css") + ler("admin.css"), /\.teclas\b|\bkbd\b/, "nenhuma regra sobrando para a linha que saiu");
  // O teclado do seletor não mudou: quem conhece as teclas segue usando.
  for (const tecla of ['"Escape"', '"Enter"', '"ArrowDown"', '"ArrowUp"']) assert.ok(ler("picker.ts").includes(`ev.key === ${tecla}`), tecla);
});
