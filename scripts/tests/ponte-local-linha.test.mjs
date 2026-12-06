// Ponte local: o texto da linha "Este computador" do grupo Agente em cada estado, e o aviso de antes de escolher a pasta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linhaDaPonte, nomeDaPasta, AVISO_DA_PONTE, PONTE_INDISPONIVEL } from "../../dist/shared/ponte-local.js";

const BASE = { disponivel: true, soNoMac: false, pasta: "/Users/ana/Projetos/site", fase: "desligada", detalhe: "", erro: null, linksDuros: null };

test("sem a ponte na ficha a linha não existe; no Windows ela só avisa", () => {
  assert.equal(linhaDaPonte(PONTE_INDISPONIVEL).visivel, false);
  const win = linhaDaPonte({ ...PONTE_INDISPONIVEL, soNoMac: true });
  assert.deepEqual([win.visivel, win.texto, win.botao, win.trocarPasta, win.tom], [true, "Este computador · ainda só no Mac", null, false, "off"]);
  assert.match(win.dica, /só existe no app para Mac/);
});

test("sem pasta: pede a escolha; com pasta: diz a pasta e se está ligado", () => {
  const sem = linhaDaPonte({ ...BASE, pasta: null });
  assert.equal(sem.texto, "Este computador · escolha uma pasta"); assert.deepEqual(sem.botao, { rotulo: "escolher…", acao: "escolher", desligado: false }); assert.equal(sem.trocarPasta, false);
  const desl = linhaDaPonte(BASE);
  assert.equal(desl.texto, "Este computador · site · desligado"); assert.equal(desl.tom, "off"); assert.equal(desl.botao.acao, "ligar"); assert.equal(desl.trocarPasta, true);
  assert.match(desl.dica, /Pasta: \/Users\/ana\/Projetos\/site/);
  const lig = linhaDaPonte({ ...BASE, fase: "ligada" });
  assert.equal(lig.texto, "Este computador · site · ligado"); assert.equal(lig.tom, "on"); assert.equal(lig.botao.acao, "desligar");
  assert.match(lig.dica, /só nela/); assert.match(lig.dica, /Quem administra a máquina compartilhada também alcança/);
  const sub = linhaDaPonte({ ...BASE, fase: "subindo", detalhe: "Testando o isolamento da pasta…" });
  assert.equal(sub.texto, "Este computador · site · ligando…"); assert.equal(sub.botao.acao, "desligar", "dá para desistir no meio"); assert.match(sub.dica, /Testando o isolamento/);
});

test("não ligou: o motivo e o que fazer vão na dica, e o botão tenta de novo", () => {
  const e = linhaDaPonte({ ...BASE, fase: "erro", erro: { motivo: "O macOS não deixou o app mexer na pasta escolhida.", oQueFazer: "Abra Ajustes do Sistema.", tcc: true } });
  assert.equal(e.texto, "Este computador · site · não ligou"); assert.equal(e.tom, "warn"); assert.equal(e.botao.acao, "ligar"); assert.equal(e.trocarPasta, true);
  assert.match(e.dica, /não deixou o app mexer/); assert.match(e.dica, /Abra Ajustes do Sistema/);
});

test("links duros: a linha avisa quantos arquivos da pasta têm outro nome fora dela", () => {
  assert.equal(linhaDaPonte({ ...BASE, linksDuros: 0 }).dica.includes("link duro"), false);
  assert.match(linhaDaPonte({ ...BASE, linksDuros: 1 }).dica, /1 arquivo desta pasta tem link duro/);
  assert.match(linhaDaPonte({ ...BASE, fase: "ligada", linksDuros: 3 }).dica, /3 arquivos desta pasta têm link duro/);
});

test("nome da pasta e o aviso de antes de escolher (o que a pessoa precisa saber)", () => {
  assert.equal(nomeDaPasta("/Users/ana/Projetos/site/"), "site"); assert.equal(nomeDaPasta("/a"), "a");
  for (const dito of [/só dentro desta pasta/, /Quem administra a máquina compartilhada alcança/, /link duro/, /se você abrir ou executar/, /corta o acesso na hora/]) assert.match(AVISO_DA_PONTE, dito);
});

test("a lateral tem a linha no grupo Agente, com os dois botões e a nota", () => {
  const html = readFileSync(new URL("../../src/renderer/index.html", import.meta.url), "utf8");
  const grupo = html.slice(html.indexOf('id="agente-linhas"'), html.indexOf('<div class="sidebar-group">Páginas</div>'));
  for (const id of ["ponte-line", "ponte-line-text", "ponte-line-pasta", "ponte-line-btn", "ponte-line-nota", "ponte-line-ajustes"]) assert.ok(grupo.includes(`id="${id}"`), id);
  assert.match(readFileSync(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8"), /LINHAS_AGENTE = \[[^\]]*"ponte-line"/);
});
