// O tema personalizado no processo principal (src/main/tema): o que fica guardado, o Desfazer, quando a falta do
// adicional tira o tema de uso (e quando não), e a ligação com as janelas, os canais e os módulos da máquina.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../../dist/main/tema/tema-core.js");
const { temaInicial } = require("../../dist/shared/tema.js");
const ler = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

const ROSA = { nome: "Rosa claro", destaque: "#d6336c", fundo: "#fff5f8", texto: "#2b1a21", lateral: "#fde7ef", contraste: 0.5, fonte: "padrao" };
const g = (o = {}) => ({ ...C.SEM_TEMA, ...o });
const EM_USO = g({ tema: ROSA, ligado: true });

test("guardado: volta inteiro do disco; tema que não confere vira sem tema, e sem tema não há o que ligar", () => {
  const cheio = { tema: ROSA, ligado: true, anterior: { tema: ROSA, ligado: false }, suspenso: true };
  assert.deepEqual(C.normalizarTemaGuardado(JSON.parse(JSON.stringify(cheio))), cheio);
  for (const v of [null, undefined, "rosa", 7, [cheio]]) assert.deepEqual(C.normalizarTemaGuardado(v), C.SEM_TEMA);
  assert.notEqual(C.normalizarTemaGuardado(null), C.SEM_TEMA, "cada arquivo com o seu objeto: ninguém muda o molde");
  assert.deepEqual(C.normalizarTemaGuardado({ tema: { ...ROSA, fundo: "x" }, ligado: true, anterior: { tema: 1, ligado: true } }), g({ anterior: { tema: null, ligado: false } }));
  assert.equal(C.normalizarTemaGuardado({ tema: ROSA, ligado: "sim" }).ligado, false);
});

test("mudar um campo parte do que está na tela: o tema em uso, ou o do app (claro ou escuro)", () => {
  const novo = C.comMudanca(C.SEM_TEMA, { destaque: "#d6336c" }, true);
  assert.deepEqual(novo, g({ tema: { ...temaInicial(true), destaque: "#d6336c" }, ligado: true, anterior: { tema: null, ligado: false } }));
  assert.deepEqual(C.comMudanca(EM_USO, { fundo: "#ffffff" }, true).tema, { ...ROSA, fundo: "#ffffff" });
  // Guardado mas fora de uso não está na tela: "deixe o destaque rosa" muda o que a pessoa vê, e o Desfazer devolve o guardado.
  const fora = C.comMudanca(g({ tema: ROSA }), { fundo: "#ffffff" }, false);
  assert.deepEqual(fora.tema, { ...temaInicial(false), fundo: "#ffffff" }); assert.deepEqual(C.desfeito(fora), g({ tema: ROSA }));
  assert.equal(C.comMudanca(EM_USO, { fundo: ROSA.fundo }, false), EM_USO, "nada mudou: nada a gravar");
});

test("desfazer: volta uma mudança, e um gesto inteiro (arrastar o seletor de cor) é uma mudança só", () => {
  const um = C.comMudanca(EM_USO, { destaque: "#111111" }, false);
  const gesto = C.comMudanca(C.comMudanca(um, { destaque: "#222222" }, false, true), { destaque: "#333333" }, false, true);
  assert.equal(gesto.tema.destaque, "#333333"); assert.deepEqual(C.desfeito(gesto), EM_USO);
  assert.equal(C.desfeito(C.comMudanca(um, { destaque: "#222222" }, false)).tema.destaque, "#111111", "outra mudança, outro Desfazer");
  assert.equal(C.desfeito(EM_USO), EM_USO, "não há refazer");
});

test("usar e voltar ao tema do app: o da pessoa fica guardado, e voltar também se desfaz", () => {
  assert.deepEqual(C.comUso(C.SEM_TEMA, true, true).tema, temaInicial(true), "sem nenhum, nasce igual ao que está na tela");
  const volta = C.comUso(EM_USO, false, false);
  assert.deepEqual([volta.tema, volta.ligado], [ROSA, false]); assert.deepEqual(C.desfeito(volta), EM_USO);
  assert.deepEqual(C.comUso(volta, true, false).tema, ROSA);
  assert.equal(C.comUso(EM_USO, true, false), EM_USO); assert.equal(C.comUso(C.SEM_TEMA, false, false), C.SEM_TEMA);
  assert.deepEqual([EM_USO, volta, { ...EM_USO, suspenso: true }, C.SEM_TEMA].map(C.temaEmUso), [ROSA, null, null, null]);
});

test("o adicional: super admin, a conta ou a licença da máquina; a falta só é certa com tudo lido", () => {
  assert.deepEqual(["ok", "ausente", "expirada", "unknown"].map(C.leituraDoAcesso), ["ok", "sem", "sem", "incerto"]);
  const d = (superAdmin, conta, maquina) => { const r = C.direitoDaJanela({ superAdmin, conta, maquina }); return [r.origem, r.certo]; };
  assert.deepEqual(d(true, "incerto", "incerto"), ["super", true]); assert.deepEqual(d(false, "ok", null), ["conta", true]); assert.deepEqual(d(false, "incerto", "ok"), ["maquina", true]);
  assert.deepEqual(d(false, "sem", null), [null, true], "Este Mac: só há a conta"); assert.deepEqual(d(false, "sem", "sem"), [null, true]);
  assert.deepEqual(d(false, "sem", "incerto"), [null, false], "a máquina não respondeu"); assert.deepEqual(d(false, "incerto", "sem"), [null, false], "sem conta entrada não dá para saber");
});

test("só a falta certa em todas as janelas tira o tema de uso; na dúvida fica como está, e a assinatura o traz de volta", () => {
  const tem = { origem: "conta", certo: true }, falta = { origem: null, certo: true }, duvida = { origem: null, certo: false };
  assert.deepEqual([[], [falta, tem], [falta, falta], [falta, duvida]].map(C.direitoDoApp), ["incerto", "sim", "nao", "incerto"]);
  const suspenso = C.comDireito(EM_USO, "nao");
  assert.deepEqual(suspenso, { ...EM_USO, suspenso: true }); assert.equal(C.temaEmUso(suspenso), null);
  assert.equal(C.comDireito(suspenso, "incerto"), suspenso); assert.deepEqual(C.comDireito(suspenso, "sim"), EM_USO);
  assert.equal(C.comDireito(EM_USO, "incerto"), EM_USO); assert.equal(C.comDireito(C.SEM_TEMA, "nao"), C.SEM_TEMA, "quem nunca usou um tema não ganha marca");
});

test("o módulo na máquina: sai da listagem dela, e máquina que não respondeu não muda o que se sabia", () => {
  const lista = (modulos, erroMaquina = null) => ({ modulos, erroMaquina }), tema = (ligado) => ({ id: "tema", estado: { ligado } });
  assert.equal(C.moduloLigadoNasListas([lista([{ id: "outro", estado: { ligado: true } }]), lista([tema(true)])]), true);
  assert.equal(C.moduloLigadoNasListas([lista([tema(false)])]), false); assert.equal(C.moduloLigadoNasListas([]), false);
  assert.equal(C.moduloLigadoNasListas([lista([tema(true)]), lista([], "sem resposta")]), null);
});

test("a paleta só entra em página do app, e cada janela nasce com o fundo da sua", () => {
  const f = (p) => C.fundoDaPagina(`file:///Applications/meu-bot.app/Contents/Resources/app.asar/dist/renderer/${p}`);
  assert.deepEqual(["index.html", "quick-entry.html", "picker.html", "relief.html?x=1#y"].map(f), ["moldura", "cartao", "fundo", "fundo"]);
  for (const u of ["", "about:blank", "data:text/html,oi", "https://agentesgrok.com/renderer/index.html", "file:///tmp/index.html", "não é url"]) assert.equal(C.fundoDaPagina(u), null, u);
  for (const arq of ["src/main/app/windows.ts", "src/main/app/quickEntry.ts"]) { assert.match(ler(arq), /coresDaJanela\(\)\./, arq); assert.doesNotMatch(ler(arq), /shouldUseDarkColors/, arq); }
});

test("toda mudança passa pelo portão (o adicional e o módulo), e as telas só são avisadas com as cores já no lugar", () => {
  const m = ler("src/main/tema/tema-adicional.ts");
  assert.match(m, /const superAdmin = contaView\(\)\.conta\?\.licenca\.semPrazo === true;/, "o super admin sempre tem");
  assert.doesNotMatch(m, /proOk|testeOk|assertAcesso/, "o Pro e o teste grátis não liberam");
  assert.match(m, /export async function definirTema\([^)]*\): Promise<TemaEstado> \{\s*await exigir\(host\);/);
  assert.match(m, /export async function usarTema\([^)]*\): Promise<TemaEstado> \{\s*if \(usar\) await exigir\(host\);/, "voltar ao tema do app vale sempre");
  assert.match(m, /if \(g\.anterior\?\.ligado === true\) await exigir\(host\);/);
  assert.match(m, /setTemaGuardado\(novo\);\s*await aplicarTema\(\);\s*broadcast\("tema:changed", \{\}\);/);
});

test("os canais e o aviso existem dos três lados, e ligar o módulo chega a Configurações sem reiniciar", () => {
  const politica = ler("src/main/ipc/ipc-policy.ts"), preload = ler("src/preload/preload.ts"), cliente = ler("src/main/ipc/client.ts");
  for (const canal of ["tema:estado", "tema:conferir", "tema:assinar", "tema:definir", "tema:usar", "tema:desfazer"]) { assert.ok(politica.includes(`"${canal}"`), canal); assert.ok(preload.includes(`"${canal}"`), canal); assert.ok(cliente.includes(`handleClient("${canal}"`), canal); }
  assert.ok(preload.includes('"tema:changed"'));
  for (const canal of ["modulos:listar", "modulos:atualizar-fonte"]) assert.match(cliente, new RegExp(`handleClient\\("${canal}"[^\\n]*return comTema\\(h\\.host, `), canal);
  // Os três avisam por um lugar só (mudouModulo), e a primeira coisa que ele faz é contar ao Tema: quem mais depende
  // de um módulo ligado na máquina (os módulos do app e os adicionais com repositório) entra depois, na mesma linha.
  assert.match(cliente, /const mudouModulo = \(host: string, id: string, ligado: boolean\): void => \{ moduloMudou\(host, id, ligado\);/, "o aviso ao Tema");
  for (const [canal, ligado] of [["ligar", "true"], ["desligar", "false"], ["remover", "false"]]) assert.match(cliente, new RegExp(`handleClient\\("modulos:${canal}"[^\\n]*if \\(r\\.ok\\)[^\\n]*mudouModulo\\(h\\.host, id, ${ligado}\\)`), canal);
  // Configurações não grava o tema da pessoa pelo canal comum: só os canais acima passam pelo portão.
  assert.doesNotMatch(ler("src/main/ipc/shared.ts"), /temaPersonalizado/);
});
