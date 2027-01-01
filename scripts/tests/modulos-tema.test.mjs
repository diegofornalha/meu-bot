// O adicional Tema pelo chat (meu-bot-tema) na página Módulos: o único que é também um módulo com repositório próprio.
// O cartão soma duas leituras (quem tem o adicional, e o módulo nesta máquina) e só oferece instalar quando sabe que falta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const T = require("../../dist/shared/tema.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const be = require("../../backend-colima/licenca.js");
const { DESCRICAO_TEMA, cartaoTema } = await import("../../dist/renderer/modulos/modulos-tema-core.js");
const ler = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

const OFERTA = { rotulo: "Tema pelo chat", centavos: 9700, slug: "tema-pelo-chat" };
const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, pelaMaquina: false, logado: true, aVenda: OFERTA, tema: null, escolhido: false, suspenso: false, desfazer: null, escuro: false, ...o });
const modulo = (o = {}) => ({ estado: { ligado: true }, desatualizado: false, testar: "testar.sh", teste: null, versao: "0.1.0", ...o });
const acoes = (v) => v.acoes.map((a) => [a.acao, a.rotulo, a.principal]);

test("o add-on existe no app e na cópia do backend, e o Pro não o inclui", () => {
  assert.deepEqual([T.ADDON_TEMA, T.MODULO_TEMA, T.SLUG_TEMA, T.REPO_TEMA], ["meu-bot-tema", "tema", "tema-pelo-chat", "https://github.com/meu-bot-modulos/meu-bot-tema"]);
  const a = ADDONS.find((x) => x.nome === T.ADDON_TEMA);
  assert.ok(a !== undefined && a.rotulo === OFERTA.rotulo && !a.modulos && !a.semLicenca);
  assert.match(a.descricao, /O Pro NÃO o inclui/); assert.match(a.descricao, /o super admin sempre tem/);
  assert.deepEqual(be.parseProdutos([T.ADDON_TEMA]), [T.ADDON_TEMA]);
});

test("sem o adicional: a oferta, a conta que falta, e nada onde ele não está à venda", () => {
  const oferta = cartaoTema(estado(), "fora");
  assert.deepEqual(oferta.selo, { texto: "R$ 97/mês", classe: "" }); assert.ok(oferta.caminho.endsWith("tema-pelo-chat"));
  assert.deepEqual(acoes(oferta), [["assinar", "Assinar · R$ 97/mês", true], ["conferir", "Já assinei: conferir", false]]);
  assert.match(oferta.linha, /em todas as janelas/); assert.match(oferta.linha, /à parte do plano \(o Pro não inclui\)/); assert.match(oferta.linha, /assinou, é só instalar aqui\.$/);
  const semConta = cartaoTema(estado({ logado: false }), "fora");
  assert.deepEqual(acoes(semConta), [["marketplace", "Ver no Marketplace", true]]); assert.match(semConta.linha, /Entre na sua conta/);
  assert.equal(cartaoTema(estado({ aVenda: null }), "fora"), null, "antes de ir à venda, quem não o tem não vê nada");
  assert.notEqual(cartaoTema(estado({ aVenda: null, liberado: true, incluido: true }), "fora"), null, "o super admin o vê mesmo assim");
});

test("com o adicional: instalar, ligar e personalizar, conforme o módulo nesta máquina", () => {
  const tem = (o, m) => cartaoTema(estado({ liberado: true, ...o }), m);
  const fora = tem({}, "fora");
  assert.equal(fora.selo.texto, "Falta instalar"); assert.deepEqual(acoes(fora), [["instalar", "Instalar", true]]); assert.match(fora.linha, /o módulo já sai ligado, e Configurações › Aparência ganha a seção do tema/);
  const desligado = tem({}, modulo({ estado: { ligado: false } }));
  assert.equal(desligado.selo.texto, "Desligado"); assert.deepEqual(acoes(desligado), [["ligar", "Ligar", true], ["abrir", "Abrir o módulo", false]]);
  const ligado = tem({ ligado: true }, modulo());
  assert.equal(ligado.selo.texto, "Ligado · não testado"); assert.deepEqual(acoes(ligado), [["configurar", "Personalizar", true], ["desligar-modulo", "Desligar", false], ["abrir", "Abrir o módulo", false]]); assert.match(ligado.linha, /Peça na conversa/);
  assert.deepEqual(tem({ ligado: true }, modulo({ teste: { ok: false } })).selo, { texto: "Falhou no teste", classe: "pill-off" }, "o selo é o da ficha do módulo");
  for (const [o, frase] of [[{ incluido: true }, /^Incluído na sua conta de super admin\./], [{ pelaMaquina: true }, /^Liberado pela licença desta máquina\./], [{}, /^Assinado na sua conta\./]]) assert.match(tem(o, "fora").linha, frase);
});

test("sem a lista da máquina, o cartão diz o que sabe e nunca oferece instalar no escuro", () => {
  for (const m of ["lendo", "sem-resposta"]) {
    const sabia = cartaoTema(estado({ liberado: true, ligado: true }), m), naoSabe = cartaoTema(estado({ liberado: true }), m);
    assert.deepEqual(sabia.selo, { texto: "Ligado", classe: "pill-on" }); assert.deepEqual(acoes(sabia), [["configurar", "Personalizar", true]]);
    assert.equal(naoSabe.selo.texto, "Adicional"); assert.deepEqual(acoes(naoSabe), []); assert.match(naoSabe.linha, m === "lendo" ? /Vendo se o módulo/ : /Não consegui ver/);
  }
});

test("a página Módulos: instalar passa pela prévia do repositório, ligar e abrir pela ficha, personalizar por Configurações", () => {
  const p = ler("src/renderer/modulos/modulos-page.ts"), r = ler("src/renderer/renderer.ts");
  assert.match(p, /deps\.tema === null \? null : novoAdicional\("Tema pelo chat", "palette", "modulo-cartao-tema", DESCRICAO_TEMA, /);
  assert.match(p, /if \(ad === tx && acao === "instalar"\) \{ instalarDe\(REPO_TEMA\); return; \}/);
  assert.match(p, /if \(ad === tx && \(acao === "abrir" \|\| acao === "ligar"\)\) \{ abrirFicha\(MODULO_TEMA, acao === "ligar"\); return; \}/);
  assert.match(p, /temaAparece\(\) \? tx : null/, "cartão vazio não ocupa lugar");
  assert.match(r, /tema: !temTema\(caps\) \? null : \{[^\n]*configurar: \(\) => abrirConfiguracoesEm\("aparencia"\) \}/, "só no app que muda de tema");
  assert.match(DESCRICAO_TEMA, /"deixe o app rosa"/);
});
