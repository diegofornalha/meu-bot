// "Mostrar na lateral" de cada módulo: a regra pura (src/renderer/modulos/modulos-lateral-core.ts) e onde a tela a usa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../../dist/renderer/modulos/modulos-lateral-core.js";
import { linhaDaPagina } from "../../dist/renderer/lib/casca.js";

const fonte = (rel) => readFileSync(new URL(`../../src/${rel}`, import.meta.url), "utf8");

test("lateral: o que está guardado é lido com cuidado (id válido, nome curto, sem repetir)", () => {
  assert.deepEqual(L.lerDaLateral(null), []);
  assert.deepEqual(L.lerDaLateral("{estragado"), []);
  assert.deepEqual(L.lerDaLateral('{"id":"x"}'), []);
  assert.deepEqual(L.lerDaLateral(JSON.stringify([{ id: "video-biblia", rotulo: "  Vídeo   bíblico " }, { id: "video-biblia", rotulo: "outro" }, { id: "../x", rotulo: "mau" }, { id: "crm" }])),
    [{ id: "video-biblia", rotulo: "Vídeo bíblico" }, { id: "crm", rotulo: "crm" }]);
  const muitos = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, rotulo: `M${i}` }));
  assert.equal(L.lerDaLateral(JSON.stringify(muitos)).length, L.MAX_NA_LATERAL);
  assert.equal(L.chaveDaLateral("meu-box-compartilhado"), "modulos:lateral:meu-box-compartilhado");
  assert.equal(L.idDaLinha("video-biblia"), "modulo-video-biblia-line");
});

test("lateral: marcar, desmarcar e acertar o nome pelo manifesto", () => {
  let l = L.marcarNaLateral([], { id: "a", rotulo: "A" }, true);
  l = L.marcarNaLateral(l, { id: "b", rotulo: "B" }, true);
  assert.deepEqual(l.map((x) => x.id), ["a", "b"]);
  assert.ok(L.estaNaLateral(l, "a"));
  l = L.marcarNaLateral(l, { id: "a", rotulo: "A" }, false);
  assert.deepEqual(l, [{ id: "b", rotulo: "B" }]);
  assert.deepEqual(L.renomearNaLateral(l, [{ id: "b", rotulo: "Bê" }]), [{ id: "b", rotulo: "Bê" }]);
  assert.deepEqual(L.renomearNaLateral(l, []), l, "módulo que não veio na lista fica, com o nome de antes");
});

test("lateral: módulo removido da máquina sai, e a escolha é esquecida (instalado de novo, volta ao padrão)", () => {
  const lista = [{ id: "video-biblia", rotulo: "Vídeo bíblico" }, { id: "b", rotulo: "B" }];
  const r = L.esquecerModulo(lista, ["video-biblia", "b"], "video-biblia");
  assert.deepEqual(r, { lista: [{ id: "b", rotulo: "B" }], decididos: ["b"] });
  const volta = L.incluirLigados(r.lista, r.decididos, [{ id: "video-biblia", rotulo: "Vídeo bíblico", ligado: true }]);
  assert.deepEqual(volta.lista.map((x) => x.id), ["b", "video-biblia"]);
  assert.match(fonte("renderer/modulos/modulos-page.ts"), /modulosRemover\(m\.id\);\s*if \(r\.ok\) \{ const sem = esquecerModulo\(/, "só esquece quando a remoção deu certo");
});

test("lateral: cada linha tem um × que a tira dali, fora do botão da linha e sem depender do hover", () => {
  const r = fonte("renderer/renderer.ts");
  assert.match(r, /x\.setAttribute\("aria-label", `Tirar \$\{m\.rotulo\} da lateral`\);/);
  assert.match(r, /pg\.tirarDaLateral\(m\.id\)/);
  assert.match(r, /item\.append\(b, x\);/, "botão irmão: botão dentro de botão não vale");
  const regra = /\n\.modulo-lateral-x \{([^}]*)\}/.exec(fonte("renderer/style.css"))?.[1] ?? "";
  assert.notEqual(regra, "");
  assert.doesNotMatch(regra, /opacity|visibility|display: none/);
});

test("lateral: módulo ligado entra marcado da primeira vez; quem desmarcou não volta", () => {
  const mods = [{ id: "video-biblia", rotulo: "Vídeo bíblico", ligado: true }, { id: "financas", rotulo: "Finanças", ligado: false }];
  const r = L.incluirLigados([], [], mods);
  assert.deepEqual(r.lista, [{ id: "video-biblia", rotulo: "Vídeo bíblico" }]);
  assert.deepEqual(r.decididos, ["video-biblia"]);
  assert.equal(r.mudou, true);
  // Desmarcou: fica decidido e fora.
  const sem = L.marcarNaLateral(r.lista, mods[0], false);
  const de2 = L.incluirLigados(sem, r.decididos, mods);
  assert.deepEqual(de2.lista, []);
  assert.equal(de2.mudou, false);
  // Ligou outro depois: entra.
  const de3 = L.incluirLigados(de2.lista, de2.decididos, [...mods.slice(0, 1), { ...mods[1], ligado: true }]);
  assert.deepEqual(de3.lista.map((x) => x.id), ["financas"]);
  assert.deepEqual(L.lerDecididos(JSON.stringify(["a", "a", "../x", 3])), ["a"]);
});

test("lateral: o módulo que só liga um recurso do app não ganha linha sozinho; quem tem o que abrir, ganha", () => {
  // Os módulos do app que se instalam e o módulo de um adicional da tabela: não têm página, e o recurso de cada um
  // aparece em outro lugar (a tela sem abas, a linha Inspector, o cartão, acima da caixa de escrever).
  for (const id of ["cobrinha", "inspector", "acesso-web", "fila"]) assert.equal(L.ganhaLinhaSozinho(id), false, id);
  for (const id of ["video-biblia", "claude", "agenda", "tema", "sugestoes", "", "__proto__"]) assert.equal(L.ganhaLinhaSozinho(id), true, id);
  // É a página que filtra antes de marcar: ligada, a Fila não entra na lateral nem passa a "decidida" (se um dia ganhar
  // página, entra), e o módulo com página ao lado dela entra como sempre.
  const mods = [{ id: "fila", rotulo: "Fila de mensagens", ligado: true }, { id: "video-biblia", rotulo: "Vídeo bíblico", ligado: true }];
  const r = L.incluirLigados([], [], mods.filter((m) => L.ganhaLinhaSozinho(m.id)));
  assert.deepEqual(r.lista, [{ id: "video-biblia", rotulo: "Vídeo bíblico" }]);
  assert.deepEqual(r.decididos, ["video-biblia"]);
  // Quem já tinha a linha (ou a marcou na ficha) continua com ela: a regra é só a do padrão.
  const ja = L.incluirLigados([{ id: "fila", rotulo: "Fila de mensagens" }], ["fila"], mods.filter((m) => L.ganhaLinhaSozinho(m.id)));
  assert.deepEqual(ja.lista.map((x) => x.id), ["fila", "video-biblia"]);
  assert.match(fonte("renderer/modulos/modulos-page.ts"), /todos\.filter\(\(m\) => ganhaLinhaSozinho\(m\.id\)\)\.map\(/);
});

test("lateral: a linha abre a página do módulo quando pode; senão a ficha; sumiu, a lista", () => {
  assert.equal(L.destinoDaLinha({ pagina: { rotulo: "Estúdio" }, ligado: true }, true), "pagina");
  assert.equal(L.destinoDaLinha({ pagina: { rotulo: "Estúdio" }, ligado: false }, true), "ficha");
  assert.equal(L.destinoDaLinha({ pagina: { rotulo: "Estúdio" }, ligado: true }, false), "ficha");
  assert.equal(L.destinoDaLinha({ pagina: null, ligado: true }, true), "ficha");
  assert.equal(L.destinoDaLinha(null, true), "lista");
});

test("lateral: a página do módulo realça a linha dele, se existe; senão a de Módulos", () => {
  assert.equal(linhaDaPagina("modulo-video-biblia", (id) => id === "modulo-video-biblia-line"), "modulo-video-biblia-line");
  assert.equal(linhaDaPagina("modulo-video-biblia", () => false), "modulos-line");
  assert.equal(linhaDaPagina("modulo-crm"), "modulos-line");
});

test("página do módulo: o window.open dela chega ao main (allowpopups), que nega toda janela", () => {
  assert.match(fonte("renderer/modulos/modulos-page.ts"), /v\.setAttribute\("allowpopups", ""\);/);
  assert.match(fonte("main/app/windows.ts"), /lerAcao\(url, reg\.origem\)[\s\S]{0,3000}return \{ action: "deny" \};/);
  // o áudio vai para a janela do app (a caixa do modulos-audio.ts), nunca de volta para a página
  assert.match(fonte("main/app/windows.ts"), /a\?\.acao === "audio"[\s\S]{0,800}void audioParaTocar\(a\.caminho, os\.homedir\(\)\)\.then\([\s\S]{0,300}win\.webContents\.send\("modulos:acao"/);
  // a pasta que não abre vira aviso na janela do app (texto do app), e a janela mostra
  assert.match(fonte("main/app/windows.ts"), /p\.fazer === "avisar"[^\n]*win\.webContents\.send\("modulos:acao", \{ id: reg\.id, rotulo: reg\.rotulo, acao: "aviso", \.\.\.AVISO_PASTA \}\)/);
  assert.match(fonte("renderer/renderer.ts"), /a\.acao === "aviso"\) showTextToast\(a\.titulo, a\.texto\)/);
  assert.match(fonte("renderer/renderer.ts"), /a\.acao === "audio"\) abrirAudioDoModulo\(a,[^\n]*modulosPage\?\.responderPagina\(a\.id, a\.ref\)/);
  assert.match(fonte("renderer/index.html"), /media-src 'self' blob:;/);
});

test("resposta à página do módulo: só a ação, a referência que ela mandou e o clique da pessoa", async () => {
  const R = await import("../../dist/renderer/modulos/modulos-resposta-core.js");
  assert.equal(R.codigoDaResposta("audio", "v005", "aprovado"), 'window.dispatchEvent(new CustomEvent("meu-bot:resposta",{detail:{"acao":"audio","ref":"v005","resultado":"aprovado"}}))');
  for (const r of ["", "a b", 'x"y', "v005;alert(1)", "</script>", "a".repeat(61)]) assert.equal(R.codigoDaResposta("audio", r, "aprovado"), null, r);
});

test("lateral: o checkbox fica ao lado do Testar conexão e a lateral desenha as linhas", () => {
  const pg = fonte("renderer/modulos/modulos-page.ts");
  assert.match(pg, /"↻ Testar conexão"[^\n]*\n[^\n]*\n\s*const escolhas = el\("div", "modulo-escolhas"\); escolhas\.append\(caixaDaLateral\(m\)\);/);
  assert.match(pg, /"Mostrar na lateral"/);
  const r = fonte("renderer/renderer.ts");
  assert.match(r, /aoMudarLateral: \(lista\) => pintarModulosNaLateral\(lista\)/);
  assert.match(r, /pintarModulosNaLateral\(modulosPage\.naLateral\(\)\);/);
});

test("aba aberta pela página do módulo: id por tela, nome com o módulo e a linha do módulo realçada", () => {
  assert.equal(L.idDaAba("video-flovatar", "/temas"), "modulo-video-flovatar@temas");
  assert.equal(L.idDaAba("video-flovatar", "/etapas/tema_v2.html"), "modulo-video-flovatar@etapas-tema-v2-html");
  assert.equal(L.idDaAba("financas", "/"), "modulo-financas@inicio");
  assert.equal(L.idDaAba("financas", "/temas"), L.idDaAba("financas", "/temas"), "o mesmo caminho dá o mesmo id");
  assert.notEqual(L.idDaAba("financas", "/temas"), L.idDaAba("financas", "/textos"));
  assert.equal(L.tituloDaAba("Temas", "Estúdio Flovatar · Curtos"), "Temas · Estúdio Flovatar · Curtos");
  assert.ok(L.ABAS_POR_MODULO >= 2 && L.ABAS_POR_MODULO <= 10);
  const tem = (id) => id === "modulo-video-flovatar-line";
  assert.equal(linhaDaPagina("modulo-video-flovatar@temas", tem), "modulo-video-flovatar-line", "a aba realça a mesma linha da página do módulo");
  assert.equal(linhaDaPagina("modulo-outro@temas", tem), "modulos-line", "módulo fora da lateral: a linha de Módulos, como a página dele");
});
