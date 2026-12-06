// Portão do add-on: no app de um produto pago que abre direto numa máquina remota (Claude Code Compartilhado: ficha
// com `addon` e `maquinaFixa`), a janela fica fechada na oferta até o add-on estar liberado na máquina. Aqui, a decisão
// (quando fecha, quando abre) e o que a tela escreve em cada estado. Tudo puro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { ATALHOS_TRAVADOS, portaoDoAddon, portaoTrava, rotuloDoPortao, temPortao, textoDaEsperaNoPortao, vistaDoPortao } from "../../dist/renderer/lib/portao-addon-core.js";
const req = createRequire(import.meta.url);
const { ADDONS, temPortaoDoAddon } = req("../../dist/main/app/variant-core.js");
const { acessoAddon, portaoDoAddonFechado } = req("../../dist/main/licenca/licenca.js");

const P = "meu-bot-compartilhado";
const HOST = "meu-box-compartilhado";
const addons = ADDONS.map((a) => ({ nome: a.nome, rotulo: a.rotulo, modulos: a.modulos, semLicenca: a.semLicenca }));
const CCC = { addon: P, maquinaFixa: HOST, addons };
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", pagamento: null, ...over }, devices: [] });
const portao = (o = {}) => portaoDoAddon({ caps: CCC, host: HOST, licencaLida: true, licenca: lic({}), ...o });
const FECHADO = { estado: "fechado", produto: P, venceu: false };
const aVenda = { rotulo: "Claude Code Compartilhado", centavos: 24900 };
const vista = (o = {}) => vistaDoPortao({ portao: FECHADO, rotulo: rotuloDoPortao(CCC), oferta: { naConta: false, aVenda }, espera: null, ...o });
/** Nenhum texto do portão promete teste grátis, manda ao admin ou ao suporte, nem usa travessão. */
const honesto = (t) => { assert.doesNotMatch(t, /gr[áa]tis|teste do Pro|3 dias|admin|suporte|fale com a gente/i, t); assert.doesNotMatch(t, /—|–/, t); };

test("quem tem portão: produto pago com licença + máquina fixa; a regra da janela e a do main são a mesma", () => {
  const casos = [CCC, { ...CCC, maquinaFixa: null }, { ...CCC, addon: null }, { ...CCC, addon: "meu-bot-diego" }, { ...CCC, addon: "meu-bot-video" }, { addon: null, maquinaFixa: null, addons }];
  assert.deepEqual(casos.map(temPortao), [true, false, false, false, true, false]);
  for (const c of casos) assert.equal(temPortao(c), temPortaoDoAddon(c), JSON.stringify([c.addon, c.maquinaFixa]));
  assert.equal(rotuloDoPortao(CCC), "Claude Code Compartilhado");
  assert.equal(rotuloDoPortao({ ...CCC, addons: [] }), P, "sem rótulo no catálogo, o nome do produto");
});

test("decisão: sem portão é livre; com portão, fecha até a licença da máquina trazer o add-on em dia", () => {
  // App sem portão: livre em qualquer situação, mesmo sem a licença lida.
  for (const caps of [{ ...CCC, maquinaFixa: null }, { ...CCC, addon: null }, { addon: null, maquinaFixa: null, addons }]) {
    for (const licencaLida of [false, true]) assert.deepEqual(portaoDoAddon({ caps, host: HOST, licencaLida, licenca: null }), { estado: "livre" });
  }
  // A licença ainda não foi lida: a janela espera fechada, mesmo que uma antiga diga "ok".
  assert.deepEqual(portao({ licencaLida: false, licenca: null }), { estado: "conferindo" });
  assert.deepEqual(portao({ licencaLida: false, licenca: lic({ produtos: [P] }) }), { estado: "conferindo" });
  // A máquina não respondeu: fechada, sem oferta (pagar não resolve conexão).
  assert.deepEqual(portao({ licenca: null }), { estado: "sem-leitura" });
  // Sem o add-on: fechado, com a oferta. O Pro sozinho não abre, nem o add-on de outro produto.
  assert.deepEqual(portao({}), FECHADO);
  assert.deepEqual(portao({ licenca: lic({ plan: "pro", status: "active" }) }), FECHADO);
  assert.deepEqual(portao({ licenca: lic({ produtos: ["meu-bot-video"] }) }), FECHADO);
  // Add-on na licença, vencida: fechado, e a tela diz que venceu.
  assert.deepEqual(portao({ licenca: lic({ produtos: [P], expiresAt: "2020-01-01T00:00:00Z" }) }), { ...FECHADO, venceu: true });
  assert.deepEqual(portao({ licenca: lic({ produtos: [P], status: "expired" }) }), { ...FECHADO, venceu: true });
  // Add-on em dia: livre, com ou sem o Pro.
  assert.deepEqual(portao({ licenca: lic({ produtos: [P] }) }), { estado: "livre" });
  assert.deepEqual(portao({ licenca: lic({ plan: "pro", status: "active", produtos: [P, "meu-bot-video"] }) }), { estado: "livre" });
  // Só "livre" destrava a janela.
  assert.deepEqual([{ estado: "livre" }, { estado: "conferindo" }, { estado: "sem-leitura" }, FECHADO].map(portaoTrava), [false, true, true, true]);
});

test("segunda camada (main): recusa a conversa e o terminal quando o add-on falta ou venceu; máquina que não respondeu não é recusa", () => {
  assert.equal(portaoDoAddonFechado(acessoAddon(lic({}), HOST, P)), true);
  assert.equal(portaoDoAddonFechado(acessoAddon(lic({ produtos: [P], expiresAt: "2020-01-01T00:00:00Z" }), HOST, P)), true);
  assert.equal(portaoDoAddonFechado(acessoAddon(lic({ produtos: [P] }), HOST, P)), false);
  assert.equal(portaoDoAddonFechado(acessoAddon(null, HOST, P)), false);
  // A janela e o main concordam em quando há recusa (o "sem-leitura" da janela é só tela: sem a máquina nada abre mesmo).
  for (const l of [lic({}), lic({ produtos: [P] }), lic({ produtos: [P], status: "expired" })]) {
    assert.equal(portao({ licenca: l }).estado === "fechado", portaoDoAddonFechado(acessoAddon(l, HOST, P)));
  }
});

test("tela: conferindo e sem leitura não mostram oferta", () => {
  const c = vistaDoPortao({ portao: { estado: "conferindo" }, rotulo: "Claude Code Compartilhado", oferta: undefined, espera: null });
  assert.deepEqual(c, { titulo: "Claude Code Compartilhado", texto: "Conferindo a sua assinatura nesta máquina…", principal: null, marketplace: null, voltar: null, esperando: true });
  const s = vistaDoPortao({ portao: { estado: "sem-leitura" }, rotulo: "Claude Code Compartilhado", oferta: { naConta: false, aVenda }, espera: null });
  assert.deepEqual([s.principal, s.marketplace, s.esperando], [{ rotulo: "Tentar de novo", acao: "reler" }, null, false]);
  assert.match(s.texto, /Não consegui ler a licença desta máquina/);
});

test("tela fechada: Assinar com o preço do catálogo; já pago, Liberar nesta máquina; fora de venda, o texto honesto", () => {
  // A oferta ainda não chegou do main: a tela espera, sem botão nem preço inventado.
  const lendo = vista({ oferta: undefined });
  assert.deepEqual([lendo.principal, lendo.marketplace, lendo.esperando], [null, null, true]);
  // À venda: o botão leva o preço do catálogo (R$ 249/mês), sem preço fixo no app.
  const o = vista();
  assert.deepEqual(o.principal, { rotulo: "Assinar Claude Code Compartilhado · R$ 249/mês", acao: "assinar" });
  assert.equal(o.marketplace, "Ver no Marketplace");
  assert.match(o.texto, /^Para usar este app, assine o "Claude Code Compartilhado"\. O pagamento abre no navegador\./);
  assert.match(o.texto, /o app abre sozinho\.$/);
  assert.equal(vista({ oferta: { naConta: false, aVenda: { ...aVenda, centavos: 19750 } } }).principal.rotulo, "Assinar Claude Code Compartilhado · R$ 197,50/mês");
  // O add-on já está na conta (comprado antes, ou em outro lugar): não cobra de novo, só libera na máquina.
  for (const venda of [aVenda, null]) {
    const n = vista({ oferta: { naConta: true, aVenda: venda } });
    assert.deepEqual(n.principal, { rotulo: "Liberar nesta máquina", acao: "conferir" });
    assert.match(n.texto, /já está na sua conta meu-bot\. Falta liberar nesta máquina/);
    assert.doesNotMatch(n.texto, /assine|pagamento/i);
  }
  // Não está à venda no ambiente (pagamentos desligados, produto fora do catálogo, catálogo fora do ar): diz isso.
  const f = vista({ oferta: { naConta: false, aVenda: null } });
  assert.deepEqual(f.principal, { rotulo: "Conferir minha conta", acao: "conferir" });
  assert.equal(f.marketplace, "Ver no Marketplace");
  assert.match(f.texto, /ele não está à venda pelo app agora\. Veja no Marketplace\./);
  assert.doesNotMatch(f.texto, /R\$/);
  // Venceu: a tela diz, e a oferta é a mesma.
  const v = vista({ portao: { ...FECHADO, venceu: true } });
  assert.match(v.texto, /^A assinatura do "Claude Code Compartilhado" nesta máquina venceu\. Para usar este app, assine/);
  assert.equal(v.principal.acao, "assinar");
  for (const x of [lendo, o, f, v, vista({ oferta: { naConta: true, aVenda } })]) { honesto(x.texto); honesto(x.titulo); if (x.principal !== null) honesto(x.principal.rotulo); }
});

test("tela depois do Assinar: espera o pagamento, com \"Já paguei, conferir\" e a volta à oferta", () => {
  const a = vista({ espera: { fase: "aguardando", desde: 0 } });
  assert.deepEqual([a.principal, a.voltar, a.marketplace, a.esperando], [{ rotulo: "Já paguei, conferir", acao: "conferir" }, "Voltar à oferta", null, true]);
  assert.equal(a.texto, textoDaEsperaNoPortao({ fase: "aguardando", desde: 0 }, "Claude Code Compartilhado"));
  assert.match(a.texto, /^Aguardando o pagamento do "Claude Code Compartilhado"… Assim que ele for confirmado, o app abre sozinho\.$/);
  const e = vista({ espera: { fase: "esgotada" } });
  assert.equal(e.esperando, false, "a espera automática parou: sem giro");
  assert.match(e.texto, /Ainda não vi o pagamento .* Se você já pagou, toque em "Já paguei, conferir"\.$/);
  for (const x of [a, e]) honesto(x.texto);
});

test("atalhos travados com o portão fechado: terminal, paleta, conversa nova e tela dividida", () => {
  assert.deepEqual([...ATALHOS_TRAVADOS].sort(), ["\\", "j", "k", "n"]);
});
