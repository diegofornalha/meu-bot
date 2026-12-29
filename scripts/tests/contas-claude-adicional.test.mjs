// Mais contas do Claude como adicional (add-on meu-bot-contas-claude): no plano gratuito, só a conta da pessoa; as que
// entram pelo teste grátis, pelo Pro ou pelo adicional ficam pausadas quando o direito acaba e voltam com ele.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const regra = require("../../dist/shared/contas-claude-adicional.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const contasClaude = require("../../backend-colima/contas-claude.js");
const be = require("../../backend-colima/licenca.js");
const janela = await import("../../dist/renderer/lib/contas-claude-adicional-core.js");
const { cartoesDeConta } = await import("../../dist/renderer/lib/contas-claude.js");
const { TUTORIAIS, visibleTutorials, emptyContext } = await import("../../dist/renderer/lib/tutoriais.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const conta = (id, o = {}) => ({ id, rotulo: id, email: null, padrao: id === "padrao", global: false, home: null, ordem: 1, ativa: true, logada: true, uso: { sessao: null, semanal: null, estado: "ok", motivo: null, ate: null, vistoEm: null }, ...o });
const ADMIN = conta("global", { global: true, ordem: 0 });

test("o add-on existe no app e na cópia do backend", () => {
  assert.equal(regra.ADDON_CONTAS_CLAUDE, "meu-bot-contas-claude");
  assert.ok(ADDONS.some((a) => a.nome === regra.ADDON_CONTAS_CLAUDE && a.rotulo === "Mais contas do Claude" && !a.modulos && !a.semLicenca));
  assert.deepEqual(be.parseProdutos([regra.ADDON_CONTAS_CLAUDE]), [regra.ADDON_CONTAS_CLAUDE]);
});

test("adicionar: a primeira é livre; a segunda pede o adicional só onde ele está à venda", () => {
  const v = (o) => regra.vereditoDaNovaConta({ compartilhado: false, aVenda: true, liberado: false, contas: [conta("padrao")], ...o });
  assert.equal(v({}), "assinar");
  assert.equal(v({ liberado: true }), "do-plano");
  assert.equal(v({ aVenda: false }), "livre", "fora de venda, ou catálogo sem resposta: como antes");
  assert.equal(v({ compartilhado: true }), "livre", "no Compartilhado a pessoa precisa pôr a conta dela");
  assert.equal(v({ contas: [conta("padrao", { logada: false })] }), "livre", "sem o login da máquina, a primeira adicionada é a dela");
  assert.equal(v({ contas: [ADMIN] }), "livre", "a conta do admin não é a da pessoa");
  assert.equal(v({ contas: [conta("c-1", { logada: false })] }), "assinar", "a que ficou sem login se termina, não se soma");
});

test("acabou o teste: pausa só as que entraram pelo plano, e sempre sobra uma", () => {
  const extra = conta("c-1", { ordem: 1, doPlano: true }), outra = conta("c-2", { ordem: 2, doPlano: true }), antiga = conta("c-3", { ordem: 3 });
  assert.deepEqual(regra.pausasDevidas([conta("padrao"), extra, outra, antiga], false), ["c-1", "c-2"], "as de antes da venda ficam");
  assert.deepEqual(regra.pausasDevidas([conta("padrao"), extra], true), [], "assinou: voltam");
  assert.deepEqual(regra.pausasDevidas([conta("padrao", { logada: false }), outra, extra], false), ["c-2"], "sem o login da máquina, a mais antiga continua");
  assert.deepEqual(regra.pausasDevidas([ADMIN, extra], false), [], "a conta do admin não conta como a da pessoa");
  assert.equal(regra.pausasEmDia([{ ...extra, pausada: true }], ["c-1"]), true);
  assert.equal(regra.pausasEmDia([extra], ["c-1"]), false);
});

test("na máquina: a conta pausada sai do rodízio, guarda o login e volta; a que não é do plano não se pausa", (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "meu-bot-mais-contas-")); t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const claudeHome = path.join(home, ".claude"); fs.mkdirSync(claudeHome, { recursive: true });
  fs.writeFileSync(path.join(home, ".claude.json"), "{}");
  const abrir = () => contasClaude.abrir({ base: path.join(home, "base"), claudeHome, claudeJson: path.join(home, ".claude.json"), agora: () => 1_800_000_000, temCredencial: () => false });
  const reg = abrir();
  const logar = (c) => { const f = path.join(c.home, ".claude.json"); fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, "utf8")), oauthAccount: { emailAddress: "x@y.z" } })); };
  const extra = reg.criar("Extra", { doPlano: true }), antiga = reg.criar("Antiga"); logar(extra); logar(antiga);
  assert.equal(reg.pausar([extra.id, antiga.id]), 1);
  const lida = abrir().listar().contas.find((c) => c.id === extra.id);
  assert.deepEqual([lida.pausada, lida.ativa, lida.logada], [true, true, true], "vale depois de reabrir, com o login guardado");
  assert.equal(abrir().escolher().id, antiga.id);
  assert.equal(abrir().escolher({ excluir: [antiga.id] }), null, "pausada não responde nem como reserva");
  assert.equal(abrir().listar().contas.find((c) => c.id === antiga.id).pausada, undefined);
  reg.pausar([]);
  assert.equal(abrir().escolher({ excluir: [antiga.id] }).id, extra.id);
});

const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, peloPro: false, logado: true, aVenda: { rotulo: "Mais contas do Claude", centavos: 9700, slug: "mais-contas-do-claude" }, ...o });
const acoes = (v) => v.acoes.map((a) => a.acao);

test("o cartão de Módulos: oferta, liberado por cada caminho, e livre antes da venda", () => {
  const oferta = janela.cartaoMaisContas(estado());
  assert.equal(oferta.selo.texto, "R$ 97/mês"); assert.deepEqual(acoes(oferta), ["assinar", "conferir", "configurar"]);
  assert.match(oferta.caminho, /mais-contas-do-claude/);
  assert.deepEqual(acoes(janela.cartaoMaisContas(estado({ logado: false }))), ["marketplace"]);
  const antes = janela.cartaoMaisContas(estado({ aVenda: null }));
  assert.equal(antes.selo.texto, "Liberado"); assert.deepEqual(acoes(antes), ["configurar"]);
  for (const [o, texto] of [[{ incluido: true }, /super admin/], [{ peloPro: true }, /plano Pro/], [{ peloPro: true, peloTeste: true }, /teste grátis.*pausadas/], [{}, /Assinado/]]) {
    const v = janela.cartaoMaisContas(estado({ liberado: true, ligado: true, ...o }));
    assert.deepEqual(acoes(v), ["configurar"]); assert.match(v.linha, texto);
  }
});

test("a lista de contas: a oferta no lugar do botão, o aviso no teste, e as pausadas só com Remover", () => {
  const v = (...contas) => ({ contas, limiares: { sessao: 90, semanal: 90 }, atual: "padrao", proximaEm: null });
  const uma = v(conta("padrao"));
  assert.match(janela.adicionarNaLista(estado(), uma, false).oferta.botao, /R\$ 97\/mês/);
  for (const [e, lista, comp] of [[null, uma, false], [estado({ aVenda: null }), uma, false], [estado({ liberado: true, peloPro: true }), uma, false], [estado(), uma, true], [estado(), v(conta("padrao", { logada: false })), false]]) {
    assert.deepEqual(janela.adicionarNaLista(e, lista, comp), { oferta: null, aviso: null });
  }
  const teste = janela.adicionarNaLista(estado({ liberado: true, peloPro: true, peloTeste: true }), uma, false);
  assert.equal(teste.oferta, null); assert.match(teste.aviso, /teste grátis/);
  const pausada = conta("c-1", { doPlano: true, pausada: true });
  assert.match(janela.adicionarNaLista(estado(), v(conta("padrao"), pausada), false).oferta.titulo, /1 conta pausada/);
  const k = cartoesDeConta(v(conta("padrao"), pausada), { superAdmin: false, tiraDoRodizio: false, travada: false }).proprias.find((x) => x.id === "c-1");
  assert.deepEqual(k.acoes, ["remover"]); assert.equal(k.selos[0].texto, "pausada");
});

test("o tutorial 2 some de quem só pode usar a própria conta, menos se já tem outras ou se a ficha o pede", () => {
  const c = emptyContext(), ve = (claude, filtro = null) => visibleTutorials({ ...c, claude: { ...c.claude, ...claude } }, () => true, filtro).some((t) => t.id === "contas-claude");
  assert.equal(TUTORIAIS.find((t) => t.id === "contas-claude").needsMaisContas, true);
  assert.equal(ve({}), true); assert.equal(ve({ umaConta: true }), false);
  assert.equal(ve({ umaConta: true, contasExtras: 1 }), true);
  assert.equal(ve({ umaConta: true }, ["claude-login", "contas-claude"]), true);
});

test("o main: criar passa pela trava, a lista ajusta as pausas, e só pausa com a conta confirmada no servidor", () => {
  const c = ler("src/main/ipc/client.ts");
  assert.match(c, /const \{ doPlano \} = await autorizarNovaConta\([^\n]+\n\s+const r = await criarContaClaude\(h\.host, rotulo, doPlano\)/);
  assert.match(c, /"contas-claude:listar"[^\n]+ajustarAoPlano/);
  const a = ler("src/main/agente/contas-claude-adicional.ts");
  assert.ok(a.indexOf("papelConfirmado()) === null) return v;") > 0 && a.indexOf("papelConfirmado()) === null") < a.indexOf("await pausarContasClaude("));
  assert.match(ler("src/renderer/renderer.ts"), /maisContas: !caps\.chat \|\| caps\.maquinaFixa !== null \? null/);
});
