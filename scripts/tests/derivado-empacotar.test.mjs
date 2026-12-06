// O caminho de empacotamento de um app derivado (scripts/produtos.mjs): `--produto <pasta>` lê a ficha e o ícone do
// repositório dele. Cada recusa sai com 64 e uma frase que diz o que falta; aqui o process.exit vira um throw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { derivadoFromArgv, produtoFromArgv, alvoDe, PRODUTOS } = await import("../produtos.mjs");

const FICHA = { nome: "meu-bot-vendas-staging", bundleId: "local.meu-bot-vendas.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840 };
/** Roda `f` com process.exit e console.error trocados: devolve o código de saída e o que foi dito (ou o valor, se não saiu). */
function semSair(f) {
  const exit = process.exit, error = console.error; const dito = [];
  process.exit = (c) => { throw Object.assign(new Error("saiu"), { codigo: c }); };
  console.error = (...a) => { dito.push(a.join(" ")); };
  try { return { valor: f(), dito }; } catch (e) { if (e?.message !== "saiu") throw e; return { codigo: e.codigo, dito: dito.join("\n") }; } finally { process.exit = exit; console.error = error; }
}
function pasta({ ficha = FICHA, icone = true } = {}) {
  const d = mkdtempSync(join(tmpdir(), "meu-bot-derivado-"));
  if (ficha !== null) writeFileSync(join(d, "produto.json"), typeof ficha === "string" ? ficha : JSON.stringify(ficha));
  if (icone) { mkdirSync(join(d, "assets")); writeFileSync(join(d, "assets", "icon.icns"), "icns"); }
  return d;
}

test("--produto <pasta>: devolve o produto da ficha, com o ícone e a pasta do derivado, e leva o mesmo alvo aos outros scripts", () => {
  const d = pasta();
  try {
    const r = semSair(() => derivadoFromArgv(["node", "x", "--produto", d]));
    assert.equal(r.codigo, undefined, r.dito);
    const p = r.valor;
    assert.deepEqual([p.variant, p.nome, p.bundleId, p.portaMcp], ["derivado", "meu-bot-vendas-staging", "local.meu-bot-vendas.staging", 7840]);
    assert.equal(p.icone, join(p.pasta, "assets", "icon.icns"), "ícone em caminho absoluto, dentro da pasta do derivado");
    assert.deepEqual(p.ficha, FICHA, "a ficha crua vai para o asar");
    assert.deepEqual(alvoDe(p), ["--produto", p.pasta]);
    // produtoFromArgv dá preferência ao derivado; sem --produto, a tabela continua como era.
    assert.equal(semSair(() => produtoFromArgv(["node", "x", "--produto", d])).valor.nome, "meu-bot-vendas-staging");
  } finally { rmSync(d, { recursive: true, force: true }); }
  assert.equal(derivadoFromArgv(["node", "x", "--variant", "admin"]), null);
  const admin = produtoFromArgv(["node", "x", "--variant", "admin"]);
  assert.equal(admin, PRODUTOS.find((x) => x.variant === "admin"));
  assert.deepEqual(alvoDe(admin), ["--variant", "admin"]);
});

test("--produto: cada recusa sai com 64 e diz o que falta", () => {
  for (const argv of [["node", "x", "--produto"], ["node", "x", "--produto", ""], ["node", "x", "--produto", "--plataforma", "darwin"]]) {
    const r = semSair(() => derivadoFromArgv(argv));
    assert.equal(r.codigo, 64); assert.match(r.dito, /falta a pasta depois de --produto/);
  }
  const casos = [
    [{ ficha: null }, /não li a ficha do derivado em .*produto\.json/],
    [{ ficha: "{ isto não é json" }, /não li a ficha do derivado/],
    [{ ficha: { ...FICHA, portaMcp: 7830 } }, /ficha recusada .*portaMcp: 7830 já é de um app do core/],
    [{ ficha: { ...FICHA, nome: "vendas" } }, /ficha recusada .*nome:/],
    [{ icone: false }, /falta o ícone do derivado: .*assets\/icon\.icns/],
  ];
  for (const [opcoes, frase] of casos) {
    const d = pasta(opcoes);
    try { const r = semSair(() => derivadoFromArgv(["node", "x", "--produto", d])); assert.equal(r.codigo, 64, JSON.stringify(opcoes)); assert.match(r.dito, frase); } finally { rmSync(d, { recursive: true, force: true }); }
  }
});

test("--produto com \"windows\": true: exige o assets/icon.ico ao lado do .icns; com ele, o produto sai para Windows", () => {
  const semIco = pasta({ ficha: { ...FICHA, windows: true } });
  try {
    const r = semSair(() => derivadoFromArgv(["node", "x", "--produto", semIco]));
    assert.equal(r.codigo, 64); assert.match(r.dito, /"windows": true, mas falta o ícone do Windows: .*icon\.ico/);
    writeFileSync(join(semIco, "assets", "icon.ico"), "ico");
    const ok = semSair(() => derivadoFromArgv(["node", "x", "--produto", semIco]));
    assert.equal(ok.valor.windows, true);
  } finally { rmSync(semIco, { recursive: true, force: true }); }
  // Sem o campo, o derivado não sai para Windows, e pedir --plataforma win32 diz o que pôr na ficha.
  const d = pasta();
  try {
    assert.equal(derivadoFromArgv(["node", "x", "--produto", d]).windows, false);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("exigeWindows: derivado sem \"windows\" na ficha é recusado com o que pôr nela", async () => {
  const { exigeWindows } = await import("../produtos.mjs");
  const d = pasta();
  try {
    const p = derivadoFromArgv(["node", "x", "--produto", d]);
    const r = semSair(() => exigeWindows(p, "win32"));
    assert.equal(r.codigo, 64); assert.match(r.dito, /ponha "windows": true na ficha \(produto\.json\) e o assets\/icon\.ico/);
    assert.equal(semSair(() => exigeWindows(p, "darwin")).codigo, undefined);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("--produto com --canal estavel: o app estável do derivado, com a ficha gerada e o ícone dele", () => {
  const ficha = { ...FICHA, estavel: { portaLocal: 8841, portaWsl: 2341, portaMcp: 7841 } };
  const d = pasta({ ficha });
  try {
    // Sem o ícone do estável, recusa dizendo qual falta; o app de teste continua empacotando.
    const sem = semSair(() => derivadoFromArgv(["node", "x", "--produto", d, "--canal", "estavel"]));
    assert.equal(sem.codigo, 64); assert.match(sem.dito, /falta o ícone do derivado: .*icon-estavel\.icns/);
    assert.equal(derivadoFromArgv(["node", "x", "--produto", d]).nome, "meu-bot-vendas-staging");
    writeFileSync(join(d, "assets", "icon-estavel.icns"), "icns");
    const p = derivadoFromArgv(["node", "x", "--produto", d, "--canal", "estavel"]);
    assert.deepEqual([p.nome, p.bundleId, p.canal, p.portaLocal, p.windows], ["meu-bot-vendas", "local.meu-bot-vendas", "estavel", 8841, false]);
    assert.ok(p.icone.endsWith("assets/icon-estavel.icns"));
    // A ficha que vai dentro do asar é a do estável (é dela que o app tira o nome e o canal ao abrir).
    assert.deepEqual([p.ficha.nome, p.ficha.canal, p.ficha.estavel], ["meu-bot-vendas", "estavel", undefined]);
    // Os outros scripts recebem o mesmo alvo, com o canal.
    assert.deepEqual(alvoDe(p), ["--produto", p.pasta, "--canal", "estavel"]);
    const r = semSair(() => derivadoFromArgv(["node", "x", "--produto", d, "--canal", "beta"]));
    assert.equal(r.codigo, 64); assert.match(r.dito, /canal desconhecido "beta"/);
  } finally { rmSync(d, { recursive: true, force: true }); }
  // Ficha sem o bloco: o produto não tem app estável.
  const s = pasta();
  try {
    const r = semSair(() => derivadoFromArgv(["node", "x", "--produto", s, "--canal", "estavel"]));
    assert.equal(r.codigo, 64); assert.match(r.dito, /não tem app estável: falta o bloco "estavel"/);
  } finally { rmSync(s, { recursive: true, force: true }); }
});
