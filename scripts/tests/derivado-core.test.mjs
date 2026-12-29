// App derivado: a ficha vem do repositório dele (produto.json), não da tabela PRODUTOS. Aqui, o contrato da ficha
// (o que aceita e o que recusa) e o caminho até as capacidades, que é o que o app faz ao abrir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { releasesUrl, UPDATE_REPO } = createRequire(import.meta.url)("../../dist/main/atualizacao/updater-core.js");
const { ferramentasDoApp } = createRequire(import.meta.url)("../../dist/main/controle-remoto/controle-remoto-core.js");
const { parseFichaExterna, fichaEmbutida, registrarDerivado, produtoDe, capsFor, titleFor, userDataNameFor, resolveVariant, produtosDoCore, PRODUTOS, esquemaDe, ESQUEMA_RE } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");

const FICHA = { nome: "meu-bot-vendas-staging", bundleId: "local.meu-bot-vendas.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840, herdaDe: "meu-bot-staging", abreEm: "modulos", modulos: "meu-bot-vendas", descricao: "O meu-bot das vendas." };
const erro = (f) => { const r = parseFichaExterna(f); assert.equal(r.ok, false, JSON.stringify(f)); return r.erro; };

test("ficha de derivado: vira um app da pessoa com nome, bundle, dados e portas próprios", () => {
  const r = parseFichaExterna(FICHA);
  assert.equal(r.ok, true, r.erro);
  const p = r.produto;
  assert.equal(p.variant, "derivado");
  assert.deepEqual([p.nome, p.bundleId, p.userData, p.canal, p.herdaDe, p.abreEm], ["meu-bot-vendas-staging", "local.meu-bot-vendas.staging", "meu-bot-vendas-staging", "staging", "meu-bot-staging", "modulos"]);
  assert.deepEqual([p.portaLocal, p.portaWsl, p.portaMcp], [8840, 2340, 7840]);
  // O que não é da ficha vem do meu-bot: as extensões e a licença. Sem .dmg, sem Windows, sem fundir pasta antiga.
  const base = PRODUTOS.find((x) => x.variant === "client");
  assert.deepEqual(p.extensoes, base.extensoes);
  assert.deepEqual([p.licenca, p.fundeDe, p.instalador, p.windows, p.icone], ["meu-bot", null, false, false, "assets/icon.icns"]);
  assert.deepEqual({ ...p.caps }, { ...base.caps, modulos: "meu-bot-vendas" });
  assert.match(esquemaDe(p), ESQUEMA_RE, "o nome serve de esquema do deep link");
  // Só o obrigatório: o resto tem padrão.
  const minimo = parseFichaExterna({ nome: "meu-bot-x", bundleId: "local.meu-bot-x", canal: "staging", portaLocal: 8841, portaWsl: 2341, portaMcp: 7841 });
  assert.equal(minimo.ok, true, minimo.erro);
  assert.deepEqual([minimo.produto.herdaDe, minimo.produto.abreEm, minimo.produto.caps.modulos, minimo.produto.caps.inspector, minimo.produto.caps.extensao, minimo.produto.addon, minimo.produto.descricao], [null, null, null, false, null, null, ""]);
});

test("ficha de derivado: recusa o que colide com o core ou não é do contrato, dizendo o campo", () => {
  for (const ruim of [null, "x", [], 7]) assert.match(erro(ruim), /objeto/);
  assert.match(erro({ ...FICHA, portaMpc: 1 }), /campo desconhecido "portaMpc"/, "nome de campo trocado não passa calado");
  for (const nome of ["vendas", "meu-bot-", "meu-bot-Vendas", "meu-bot-vendas staging", "meu-bot--x", "meu-bot-a-b-c-d-e-f-g", `meu-bot-${"x".repeat(31)}`, "../meu-bot-x", 7]) assert.match(erro({ ...FICHA, nome }), /^nome:/);
  // Nome, licença, add-on e bundle id do core são do core.
  for (const nome of ["meu-bot-staging", "meu-bot-admin-gestao", "meu-bot-admin", "meu-bot-crm", "meu-bot-finance"]) assert.match(erro({ ...FICHA, nome }), /já é de um app do core/);
  assert.match(erro({ ...FICHA, nome: "meu-bot" }), /^nome:/);
  assert.match(erro({ ...FICHA, bundleId: "local.meu-bot.staging" }), /bundleId: .* já é de um app do core/);
  assert.match(erro({ ...FICHA, bundleId: "meu bot" }), /^bundleId:/);
  for (const canal of ["beta", undefined]) assert.match(erro({ ...FICHA, canal }), /^canal:/, "só os dois canais");
  assert.match(erro({ ...FICHA, canal: "estavel" }), /^canal estavel:/, "ficha de teste não vira estável trocando só o canal");
  // Portas: número válido e nenhuma das do core no mesmo papel (dois apps abertos juntos não dividem porta).
  for (const campo of ["portaLocal", "portaWsl", "portaMcp"]) {
    for (const v of [80, 70000, 8840.5, "8840", undefined]) assert.match(erro({ ...FICHA, [campo]: v }), new RegExp(`^${campo}:`));
    for (const p of produtosDoCore()) assert.match(erro({ ...FICHA, [campo]: p[campo] }), new RegExp(`^${campo}: .* já é de um app do core`), `${campo} do ${p.nome}`);
  }
  assert.match(erro({ ...FICHA, herdaDe: "meu-bot-admin-gestao" }), /^herdaDe:/, "só de um app da pessoa");
  assert.match(erro({ ...FICHA, herdaDe: "outro-app" }), /^herdaDe:/);
  assert.match(erro({ ...FICHA, abreEm: "config" }), /^abreEm:/);
  assert.match(erro({ ...FICHA, modulos: "vendas" }), /^modulos:/);
  assert.match(erro({ ...FICHA, inspector: "sim" }), /^inspector:/);
  assert.match(erro({ ...FICHA, addon: "meu-bot-nao-existe" }), /^addon:/);
  assert.match(erro({ ...FICHA, descricao: "x".repeat(301) }), /^descricao:/);
});

test("derivado ao abrir: a ficha embutida no pacote é registrada e dela saem título, pasta de dados e capacidades", () => {
  try {
    for (const sem of [undefined, null]) assert.equal(fichaEmbutida(sem), null, "app da tabela: não há ficha no pacote");
    assert.equal(fichaEmbutida({ ...FICHA, portaMcp: 7830 }), null, "ficha recusada não abre como derivado");
    for (const lixo of ["x", 3, []]) assert.equal(fichaEmbutida(lixo), null);
    // "derivado" não é uma variante que o app aceite pelo variant.json nem pelo ambiente: só a ficha embutida no asar faz um derivado.
    assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: { variant: "derivado" } }), "client");
    assert.equal(resolveVariant({ packaged: false, env: "derivado", variantJson: undefined }), "client");
    assert.throws(() => produtoDe("derivado"), /sem ficha/);

    const p = fichaEmbutida(FICHA);
    assert.equal(p.nome, "meu-bot-vendas-staging");
    registrarDerivado(p);
    assert.equal(produtoDe("derivado"), p);
    assert.equal(titleFor("derivado", "1.2.3-staging.4"), "meu-bot-vendas-staging 1.2.3-staging.4");
    assert.equal(userDataNameFor("derivado"), "meu-bot-vendas-staging");
    const c = capsFor("derivado", "1.2.3-staging.4", "darwin");
    assert.deepEqual([c.variant, c.nome, c.produto, c.canal, c.abreEm, c.modulos, c.chat, c.install, c.controleRemoto], ["derivado", "meu-bot-vendas-staging", "meu-bot", "staging", "modulos", "meu-bot-vendas", true, true, true]);
    // As capacidades do derivado são as do meu-bot-staging, fora o que a ficha escolhe.
    const base = capsFor("client-staging", "1.2.3-staging.4", "darwin");
    for (const k of Object.keys(base)) if (!["variant", "nome", "titulo", "abreEm", "modulos", "addon"].includes(k)) assert.deepEqual(c[k], base[k], k);
  } finally { registrarDerivado(null); }
});

test("a tabela não tem mais derivado antigo: o app do Inspector saiu (virou módulo) e o nome dele não volta numa ficha", () => {
  assert.deepEqual(PRODUTOS.filter((p) => !produtosDoCore().includes(p)), []);
  assert.equal(PRODUTOS.some((p) => /inspector/.test(`${p.nome} ${p.variant} ${p.bundleId} ${p.icone}`)), false);
  assert.match(erro({ ...FICHA, nome: "meu-bot-inspector-staging", bundleId: "local.meu-bot-inspector.staging" }), /^nome: "meu-bot-inspector-staging" é de um app aposentado/);
});

test("releases do derivado: a ficha diz o repositório, e é nele que o atualizador procura; sem dizer, vale o do core", () => {
  // Todo app da tabela publica no repositório do core.
  for (const p of PRODUTOS) assert.equal(p.repoReleases, null, p.nome);
  assert.equal(parseFichaExterna(FICHA).produto.repoReleases, null);
  const r = parseFichaExterna({ ...FICHA, releases: "diegofornalha/meu-bot-vendas-app" });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.produto.repoReleases, "diegofornalha/meu-bot-vendas-app");
  // Só "dono/repositório": nada que mude o caminho da URL da API.
  for (const ruim of ["meu-bot-vendas", "https://github.com/a/b", "a/b/c", "a/..", "../b", "a/b?x=1", "a /b", "a/b#c", "-a/b", "", 7, {}]) assert.match(erro({ ...FICHA, releases: ruim }), /^releases:/, String(ruim));

  assert.equal(releasesUrl("staging"), `https://api.github.com/repos/${UPDATE_REPO}/releases?per_page=30`);
  assert.equal(releasesUrl("staging", null), releasesUrl("staging"));
  assert.equal(releasesUrl("estavel", null), `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`);
  assert.equal(releasesUrl("staging", r.produto.repoReleases), "https://api.github.com/repos/diegofornalha/meu-bot-vendas-app/releases?per_page=30");
  assert.equal(releasesUrl("estavel", r.produto.repoReleases), "https://api.github.com/repos/diegofornalha/meu-bot-vendas-app/releases/latest");
});

test("contrato da ficha: a ficha do modelo público e a de um derivado publicado continuam valendo (mudar o core não pode quebrá-las)", () => {
  // Cópias exatas do produto.json de github.com/diegofornalha/meu-bot-derivado-modelo e de um derivado já publicado.
  // Os derivados moram fora deste repositório e são reempacotados a cada staging do core: se uma mudança aqui fizer
  // estas fichas serem recusadas, a release deles para (ficam na versão anterior). Este teste falha antes disso. Para
  // mudar o contrato, a ficha antiga tem de continuar aceita, ou a mudança tem de chegar junto aos repositórios deles.
  const modelo = { nome: "meu-bot-exemplo-staging", bundleId: "local.meu-bot-exemplo.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840, herdaDe: null, abreEm: null, modulos: null, addon: null, releases: "diegofornalha/meu-bot-derivado-modelo", descricao: "Troque esta frase pelo que o seu app é, em até 300 caracteres." };
  const publicado = { nome: "meu-bot-diego-staging", bundleId: "local.meu-bot-diego.staging", canal: "staging", portaLocal: 8794, portaWsl: 2294, portaMcp: 7836, herdaDe: "meu-bot-staging", abreEm: "modulos", modulos: "meu-bot-diego", addon: "meu-bot-diego", releases: "diegofornalha/meu-bot-diego-app", descricao: "O meu-bot em teste com os módulos do Diego na frente." };
  for (const ficha of [modelo, publicado]) {
    const r = parseFichaExterna(ficha);
    assert.equal(r.ok, true, `${ficha.nome}: ${r.erro}`);
    assert.deepEqual([r.produto.nome, r.produto.bundleId, r.produto.userData, r.produto.repoReleases], [ficha.nome, ficha.bundleId, ficha.nome, ficha.releases]);
    assert.deepEqual([r.produto.portaLocal, r.produto.portaWsl, r.produto.portaMcp], [ficha.portaLocal, ficha.portaWsl, ficha.portaMcp]);
  }
});

test("página única e só Este Mac: a ficha aceita, recusa o que não é do contrato e leva até as capacidades", () => {
  // Padrão em todo app da tabela e em toda ficha que não pede: nenhum app existente muda de comportamento.
  for (const p of PRODUTOS) assert.deepEqual([p.paginaUnica, p.soEsteMac], [null, false], p.nome);
  for (const v of ["client", "client-staging", "admin", "admin-mac"]) { const c = capsFor(v, "1.0.0", "darwin"); assert.deepEqual([c.paginaUnica, c.soEsteMac], [null, false], v); }
  assert.deepEqual([parseFichaExterna(FICHA).produto.paginaUnica, parseFichaExterna(FICHA).produto.soEsteMac], [null, false]);

  // O pedido do meu-bot-video-staging: só a página Módulos, e sem a lista de máquinas.
  const video = parseFichaExterna({ ...FICHA, paginaUnica: "modulos", soEsteMac: true });
  assert.equal(video.ok, true, video.erro);
  assert.deepEqual([video.produto.paginaUnica, video.produto.soEsteMac, video.produto.abreEm], ["modulos", true, "modulos"]);
  // Sem abreEm, a página única é a que abre; repetir o mesmo valor também vale.
  const { abreEm: _a, ...semAbreEm } = FICHA;
  const so = parseFichaExterna({ ...semAbreEm, paginaUnica: "modulos" });
  assert.equal(so.ok, true, so.erro);
  assert.equal(so.produto.abreEm, "modulos");
  // Inspector como página única pede a capacidade; com ela, vale.
  assert.match(erro({ ...semAbreEm, paginaUnica: "inspector" }), /^paginaUnica: "inspector" só vale numa ficha com "inspector": true$/);
  assert.equal(parseFichaExterna({ ...semAbreEm, paginaUnica: "inspector", inspector: true }).ok, true);
  // Recusas, cada uma dizendo o campo.
  for (const ruim of ["conversa", "tutoriais", "", 1, true, {}]) assert.match(erro({ ...FICHA, paginaUnica: ruim }), /^paginaUnica: null ou uma destas: inspector, modulos, extensao$/, String(ruim));
  assert.match(erro({ ...semAbreEm, paginaUnica: "extensao" }), /^paginaUnica: "extensao" só vale numa ficha que tem o campo extensao$/);
  assert.match(erro({ ...FICHA, abreEm: "inspector", inspector: true, paginaUnica: "modulos" }), /^abreEm: "inspector" contradiz paginaUnica "modulos"/, "dois valores diferentes: recusa com o motivo");
  for (const ruim of ["sim", 1, "true", {}]) assert.match(erro({ ...FICHA, soEsteMac: ruim }), /^soEsteMac: true ou false$/, String(ruim));
  assert.equal(parseFichaExterna({ ...FICHA, soEsteMac: false }).produto.soEsteMac, false);
  assert.equal(parseFichaExterna({ ...FICHA, paginaUnica: null }).produto.paginaUnica, null);

  // Até as capacidades: só esses dois campos (e o que a ficha já mudava) diferem do meu-bot-staging.
  try {
    registrarDerivado(video.produto);
    const c = capsFor("derivado", "1.2.3-staging.4", "darwin");
    assert.deepEqual([c.paginaUnica, c.soEsteMac, c.abreEm, c.hostLocal], ["modulos", true, "modulos", true]);
    const base = capsFor("client-staging", "1.2.3-staging.4", "darwin");
    for (const k of Object.keys(base)) if (!["variant", "nome", "titulo", "abreEm", "modulos", "addon", "paginaUnica", "soEsteMac"].includes(k)) assert.deepEqual(c[k], base[k], k);
    // No Windows não há Este Mac: o soEsteMac fica na ficha, mas a abertura cai no seletor (so-este-mac-core).
    assert.equal(capsFor("derivado", "1.2.3-staging.4", "win32").hostLocal, false);
  } finally { registrarDerivado(null); }
});

test("ficha: \"windows\" liga o instalador do Windows do derivado; só true ou false", () => {
  const base = { nome: "meu-bot-vendas-staging", bundleId: "local.meu-bot-vendas.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840 };
  assert.equal(parseFichaExterna(base).produto.windows, false, "sem o campo: só Mac");
  assert.equal(parseFichaExterna({ ...base, windows: true }).produto.windows, true);
  const r = parseFichaExterna({ ...base, windows: "sim" });
  assert.equal(r.ok, false); assert.match(r.erro, /windows: true ou false/);
});

test("app estável de um derivado: a ficha de teste traz o bloco estavel e a do estável é gerada dela", () => {
  const { fichaEstavelDe, ICONE_DO_ESTAVEL } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");
  const teste = { nome: "meu-bot-video-staging", bundleId: "local.meu-bot-video.staging", canal: "staging", portaLocal: 8850, portaWsl: 2350, portaMcp: 7850, herdaDe: null, abreEm: "modulos", paginaUnica: "modulos", soEsteMac: true, modulos: "meu-bot-video", addon: "meu-bot-video", releases: "diegofornalha/meu-bot-video-app", windows: true, descricao: "Vídeos.", estavel: { portaLocal: 8851, portaWsl: 2351, portaMcp: 7851 } };
  // A ficha do repositório continua sendo a do app de teste, agora com o bloco.
  const t = parseFichaExterna(teste);
  assert.equal(t.ok, true, t.erro);
  assert.deepEqual([t.produto.nome, t.produto.canal, t.produto.windows, t.produto.icone], ["meu-bot-video-staging", "staging", true, "assets/icon.icns"]);
  // A do estável: o nome do add-on, sem staging, as portas do bloco, o Windows da ficha de teste, o ícone próprio, as mesmas páginas.
  const f = fichaEstavelDe(teste);
  assert.deepEqual(f, { windows: true, nome: "meu-bot-video", bundleId: "local.meu-bot-video", canal: "estavel", portaLocal: 8851, portaWsl: 2351, portaMcp: 7851, herdaDe: null, abreEm: "modulos", paginaUnica: "modulos", soEsteMac: true, modulos: "meu-bot-video", addon: "meu-bot-video", releases: "diegofornalha/meu-bot-video-app", descricao: "Vídeos." });
  const e = parseFichaExterna(f);
  assert.equal(e.ok, true, e.erro);
  const p = e.produto;
  assert.deepEqual([p.nome, p.bundleId, p.userData, p.canal, p.windows, p.icone, p.repoReleases], ["meu-bot-video", "local.meu-bot-video", "meu-bot-video", "estavel", true, ICONE_DO_ESTAVEL, "diegofornalha/meu-bot-video-app"]);
  assert.deepEqual([p.portaLocal, p.portaWsl, p.portaMcp, p.abreEm, p.paginaUnica, p.soEsteMac, p.caps.modulos], [8851, 2351, 7851, "modulos", "modulos", true, "meu-bot-video"]);
  assert.match(esquemaDe(p), ESQUEMA_RE);
  // Quem herda do meu-bot-staging no teste herda do meu-bot no estável; sem o bloco não há estável.
  assert.equal(fichaEstavelDe({ ...teste, herdaDe: "meu-bot-staging" }).herdaDe, "meu-bot");
  const { estavel: _e, ...semBloco } = teste;
  assert.equal(fichaEstavelDe(semBloco), null);
  assert.equal(fichaEstavelDe(null), null);
});

test("app estável de um derivado: o que a ficha recusa", () => {
  const teste = { nome: "meu-bot-vendas-staging", bundleId: "local.meu-bot-vendas.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840, estavel: { portaLocal: 8841, portaWsl: 2341, portaMcp: 7841 } };
  assert.equal(parseFichaExterna(teste).ok, true);
  assert.match(erro({ ...teste, estavel: "sim" }), /estavel: null ou \{ portaLocal, portaWsl, portaMcp \}/);
  assert.match(erro({ ...teste, estavel: { ...teste.estavel, nome: "x" } }), /estavel: campo desconhecido "nome"/);
  assert.match(erro({ ...teste, estavel: { ...teste.estavel, portaMcp: 7840 } }), /estavel: portaMcp 7840 é a do app de teste/);
  assert.match(erro({ ...teste, estavel: { ...teste.estavel, portaLocal: 80 } }), /estavel: portaLocal: um número inteiro de 1024 a 65535/);
  assert.match(erro({ ...teste, estavel: { ...teste.estavel, portaLocal: 8790 } }), /estavel: portaLocal: 8790 já é de um app do core/);
  assert.match(erro({ ...teste, nome: "meu-bot-vendas-teste" }), /estavel: o app de teste tem de se chamar <nome>-staging/);
  // O estável de um produto qualquer não pode tomar o nome de um add-on que não é o dele, nem o de um app do core.
  assert.match(erro({ ...teste, nome: "meu-bot-finance-staging", bundleId: "local.meu-bot-finance.staging" }), /estavel: nome: "meu-bot-finance" já é de um app do core, de uma licença ou de um add-on/);
  assert.equal(parseFichaExterna({ ...teste, nome: "meu-bot-finance-staging", bundleId: "local.meu-bot-finance.staging", addon: "meu-bot-finance" }).ok, true, "com o add-on dele, o estável leva o nome do add-on");
  // A ficha com canal estavel é a gerada: não traz o bloco e não leva staging no nome. Sai para Windows, como o de teste.
  const est = { nome: "meu-bot-vendas", bundleId: "local.meu-bot-vendas", canal: "estavel", portaLocal: 8841, portaWsl: 2341, portaMcp: 7841 };
  assert.equal(parseFichaExterna(est).ok, true);
  assert.match(erro({ ...est, estavel: teste.estavel }), /estavel: o bloco é da ficha de teste/);
  assert.match(erro({ ...est, nome: "meu-bot-vendas-staging" }), /não levam staging/);
  assert.equal(parseFichaExterna({ ...est, windows: true }).ok, true, "o estável sai para Windows (desde 9 dez 2026)");
  assert.match(erro({ ...est, canal: "beta" }), /canal: "staging" \(a ficha do repositório\) ou "estavel"/);
});

// A ficha publicada do meu-bot-compartilhado-staging (Claude Code Compartilhado), como está no produto.json do
// repositório dele: uma mudança no core não pode passar a recusá-la calada. É a casca normal do meu-bot (lateral,
// tutoriais, conversa; sem paginaUnica) que abre direto na máquina compartilhada (maquinaFixa) e mostra só os tutoriais
// 1 e 2 (tutoriais). O produto é pago: o add-on meu-bot-compartilhado, que dá o nome ao app estável (como o
// meu-bot-video) e, com a máquina fixa, fecha a janela no portão até a assinatura estar liberada (temPortaoDoAddon).
test("ficha do meu-bot-compartilhado: o core aceita a ficha publicada e gera a do estável", async () => {
  const { fichaEstavelDe, ADDONS, temPortaoDoAddon } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");
  const { produtoSoDoApp } = await import("../../dist/renderer/lib/pagina-unica.js");
  const ficha = { nome: "meu-bot-compartilhado-staging", bundleId: "local.meu-bot-compartilhado.staging", canal: "staging", portaLocal: 8870, portaWsl: 2370, portaMcp: 7870, herdaDe: null, maquinaFixa: "meu-box-compartilhado", ponteLocal: true, custoNaConversa: true, semSessaoNaLinha: true, tutoriais: ["claude-login", "contas-claude", "este-computador", "acesso-completo"], semPaginas: ["computador", "gmail", "conta-google", "acervo", "whatsapp", "navegador", "modo-gratis"], modulos: "meu-bot-compartilhado", addon: "meu-bot-compartilhado", releases: "diegofornalha/meu-bot-compartilhado-app", windows: true, estavel: { portaLocal: 8871, portaWsl: 2371, portaMcp: 7871 }, descricao: "Claude Code Compartilhado (CCC): o meu-bot na máquina compartilhada, onde cada participante entra com uma conta do Claude e todos usam o rodízio de todas." };
  const t = parseFichaExterna(ficha);
  assert.equal(t.ok, true, t.erro);
  const p = t.produto;
  assert.deepEqual([p.nome, p.bundleId, p.canal, p.portaLocal, p.portaWsl, p.portaMcp], ["meu-bot-compartilhado-staging", "local.meu-bot-compartilhado.staging", "staging", 8870, 2370, 7870]);
  assert.deepEqual([p.paginaUnica, p.abreEm, p.soEsteMac, p.maquinaFixa, p.windows, p.caps.modulos, p.addon], [null, null, false, "meu-box-compartilhado", true, "meu-bot-compartilhado", "meu-bot-compartilhado"]);
  const TUTORIAIS = ["claude-login", "contas-claude", "este-computador", "acesso-completo"];
  assert.deepEqual(p.tutoriais, TUTORIAIS);
  // As páginas que o dono tirou do app: Computador, E-mail, Conta Google (da máquina), Acervo, o WhatsApp do agente, o Navegador e o modo grátis.
  const SEM = ["computador", "gmail", "conta-google", "acervo", "whatsapp", "navegador", "modo-gratis"];
  assert.deepEqual(p.semPaginas, SEM);
  assert.equal(p.ponteLocal, true);
  assert.deepEqual([p.custoNaConversa, p.semSessaoNaLinha], [true, true], "o custo no cartão da conversa; a linha de uso só com o Semanal");
  const { semPaginas: _s, ...comTodas } = ficha;
  assert.deepEqual(parseFichaExterna(comTodas).produto.semPaginas, [], "sem o campo, o app tem todas as páginas");
  // Sem a lista (a ficha como está publicada até o app ganhar o campo), o app mostra todos os tutoriais.
  const { tutoriais: _t, ...semLista } = ficha;
  assert.equal(parseFichaExterna(semLista).produto.tutoriais, null);
  // Nas capacidades da janela: a lista dos tutoriais e o portão do add-on (produto pago + máquina fixa), nas duas plataformas.
  registrarDerivado(p);
  try {
    for (const plataforma of ["darwin", "win32"]) {
      const c = capsFor("derivado", "1.0.0", plataforma);
      assert.deepEqual([c.tutoriais, c.addon, c.maquinaFixa, c.paginaUnica], [TUTORIAIS, "meu-bot-compartilhado", "meu-box-compartilhado", null], plataforma);
      assert.equal(temPortaoDoAddon(c), true, plataforma);
      // Página Módulos: só os módulos do produto do app, sem o "Já incluído" (CRM) nem add-ons de outros produtos.
      assert.equal(produtoSoDoApp(c), "meu-bot-compartilhado", plataforma);
      assert.deepEqual(c.semPaginas, SEM, plataforma);
      // O controle externo (MCP) deste app: a lista sai da ficha, sem o core citar o app. Sem Navegador, uma máquina
      // só (abrir a janela não pede o nome dela), só as páginas que ele tem, e o "Este computador" (ponteLocal).
      const lista = ferramentasDoApp({ caps: c, execucao: true, suporte: false, windows: plataforma === "win32" });
      const nomes = lista.map((f) => f.name), de = (n) => lista.find((f) => f.name === n);
      assert.deepEqual(nomes.filter((n) => n.startsWith("nav_") || n === "tela_print"), [], plataforma);
      for (const n of ["app", "estado", "ui_ler", "print_janela", "conversa_enviar", "terminal_abrir", "ponte_estado", "diagnostico", "janela_abrir", "pagina_abrir"]) assert.ok(nomes.includes(n), `${plataforma}: ${n}`);
      assert.deepEqual(de("janela_abrir").inputSchema.properties, {}, plataforma);
      assert.deepEqual(de("pagina_abrir").inputSchema.properties.pagina.enum, ["tutoriais", "modulos"], plataforma);
      assert.doesNotMatch(de("estado").description, /WhatsApp|Ollama|Conta Google/, plataforma);
    }
  } finally { registrarDerivado(null); }
  const doCatalogo = ADDONS.find((a) => a.nome === p.addon);
  assert.deepEqual([doCatalogo.rotulo, doCatalogo.modulos, doCatalogo.semLicenca], ["Claude Code Compartilhado", true, false], "pago, com módulos: a licença é que libera");
  assert.equal(p.repoReleases, "diegofornalha/meu-bot-compartilhado-app");
  assert.match(esquemaDe(p), ESQUEMA_RE);
  // O estável sai da mesma ficha: o nome sem -staging, as portas do bloco, as mesmas páginas.
  const e = parseFichaExterna(fichaEstavelDe(ficha));
  assert.equal(e.ok, true, e.erro);
  const s = e.produto;
  assert.deepEqual([s.custoNaConversa, s.semSessaoNaLinha], [true, true]);
  assert.deepEqual([s.nome, s.bundleId, s.canal, s.portaLocal, s.portaWsl, s.portaMcp], ["meu-bot-compartilhado", "local.meu-bot-compartilhado", "estavel", 8871, 2371, 7871]);
  assert.deepEqual([s.paginaUnica, s.abreEm, s.soEsteMac, s.maquinaFixa, s.caps.modulos, s.addon], [null, null, false, "meu-box-compartilhado", "meu-bot-compartilhado", "meu-bot-compartilhado"]);
  assert.deepEqual(s.tutoriais, TUTORIAIS, "o estável mostra os mesmos tutoriais");
  assert.deepEqual(s.semPaginas, SEM, "o estável não tem as mesmas páginas");
  // O nome do estável é o do add-on, que é reservado: só passa na ficha que declara esse add-on. Sem o campo `addon`
  // (a ficha como era antes de o produto entrar no catálogo), o estável é recusado, e a de teste com ele (pelo bloco).
  const { addon: _a, ...semAddon } = ficha;
  assert.match(erro(fichaEstavelDe(semAddon)), /nome: "meu-bot-compartilhado" já é de um app do core, de uma licença ou de um add-on/);
  assert.match(erro(semAddon), /^estavel: nome: "meu-bot-compartilhado" já é/);
  assert.match(erro({ ...ficha, addon: "meu-bot-video" }), /^estavel: nome: "meu-bot-compartilhado" já é/, "o add-on de outro produto não dá direito ao nome");
  const { estavel: _b, ...soTeste } = semAddon;
  assert.equal(parseFichaExterna(soTeste).ok, true, "sem o bloco estavel, o app de teste não disputa o nome do add-on");
});

test("ficha de derivado: maquinaFixa é o alias da máquina em que o app abre direto, e não combina com soEsteMac", () => {
  assert.equal(parseFichaExterna(FICHA).produto.maquinaFixa, null);
  for (const p of PRODUTOS) assert.equal(p.maquinaFixa, null, p.nome);
  const r = parseFichaExterna({ ...FICHA, paginaUnica: "modulos", maquinaFixa: "meu-box-compartilhado" });
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual([r.produto.maquinaFixa, r.produto.soEsteMac, r.produto.paginaUnica], ["meu-box-compartilhado", false, "modulos"]);
  try {
    registrarDerivado(r.produto);
    for (const plataforma of ["darwin", "win32"]) assert.equal(capsFor("derivado", "1.0.0", plataforma).maquinaFixa, "meu-box-compartilhado", plataforma);
  } finally { registrarDerivado(null); }
  assert.equal(capsFor("client", "1.0.0", "darwin").maquinaFixa, null);
  for (const ruim of ["", "local", "com espaço", "-comeca-com-hifen", "a".repeat(64), "curinga*", "suporte-maria-a1b2", 7, true, {}]) assert.match(erro({ ...FICHA, maquinaFixa: ruim }), /^maquinaFixa: null ou o alias/, String(ruim));
  assert.match(erro({ ...FICHA, maquinaFixa: "meu-box-compartilhado", soEsteMac: true }), /^maquinaFixa: não combina com soEsteMac/);
  // O app estável do mesmo produto abre na mesma máquina.
  const { fichaEstavelDe } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");
  const est = parseFichaExterna(fichaEstavelDe({ ...FICHA, maquinaFixa: "meu-box-compartilhado", estavel: { portaLocal: 8841, portaWsl: 2341, portaMcp: 7841 } }));
  assert.equal(est.ok, true, est.erro); assert.equal(est.produto.maquinaFixa, "meu-box-compartilhado");
});

test("ficha de derivado: tutoriais é a lista dos tutoriais que o app mostra (null = todos)", () => {
  assert.equal(parseFichaExterna(FICHA).produto.tutoriais, null);
  for (const p of PRODUTOS) assert.equal(p.tutoriais, null, p.nome);
  assert.equal(parseFichaExterna({ ...FICHA, tutoriais: null }).produto.tutoriais, null);
  const r = parseFichaExterna({ ...FICHA, tutoriais: ["claude-login", "contas-claude"] });
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual(r.produto.tutoriais, ["claude-login", "contas-claude"]);
  registrarDerivado(r.produto);
  try { assert.deepEqual(capsFor("derivado", "1.0.0").tutoriais, ["claude-login", "contas-claude"]); } finally { registrarDerivado(null); }
  assert.equal(capsFor("client").tutoriais, null, "o app do core mostra todos");
  // Lista vazia, que não é lista, id fora do formato, repetido, ou comprida demais: recusa com o motivo.
  for (const ruim of [[], "claude-login", {}, 7, true, [""], ["Claude-Login"], ["claude login"], ["-claude"], ["claude-"], [7], [null], ["claude-login", "claude-login"], ["a".repeat(41)], Array.from({ length: 41 }, (_, i) => `t${i}`)]) assert.match(erro({ ...FICHA, tutoriais: ruim }), /^tutoriais: null \(todos\) ou a lista dos ids/, JSON.stringify(ruim));
  // O app de uma página só não tem a página Tutoriais.
  assert.match(erro({ ...FICHA, paginaUnica: "modulos", tutoriais: ["claude-login"] }), /^tutoriais: não combina com paginaUnica/);
});

test("ficha de derivado: custoNaConversa liga o custo estimado no cartão da conversa; nos apps de casa fica desligado", () => {
  assert.equal(parseFichaExterna(FICHA).produto.custoNaConversa, false);
  for (const p of PRODUTOS) { assert.equal(p.custoNaConversa, false, p.nome); assert.equal(capsFor(p.variant, "1.0.0").custoNaConversa, false, p.nome); }
  assert.equal(parseFichaExterna({ ...FICHA, custoNaConversa: false }).produto.custoNaConversa, false);
  const r = parseFichaExterna({ ...FICHA, custoNaConversa: true });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.produto.custoNaConversa, true);
  registrarDerivado(r.produto);
  try { for (const plataforma of ["darwin", "win32", "linux"]) assert.equal(capsFor("derivado", "1.0.0", plataforma).custoNaConversa, true, plataforma); }
  finally { registrarDerivado(null); }
  for (const ruim of ["sim", 1, [], {}]) assert.match(erro({ ...FICHA, custoNaConversa: ruim }), /^custoNaConversa: true ou false$/, JSON.stringify(ruim));
});

test("ficha de derivado: semSessaoNaLinha faz a linha de uso começar só com o Semanal; nos apps de casa fica desligado", () => {
  assert.equal(parseFichaExterna(FICHA).produto.semSessaoNaLinha, false);
  for (const p of PRODUTOS) { assert.equal(p.semSessaoNaLinha, false, p.nome); assert.equal(capsFor(p.variant, "1.0.0").semSessaoNaLinha, false, p.nome); }
  assert.equal(parseFichaExterna({ ...FICHA, semSessaoNaLinha: false }).produto.semSessaoNaLinha, false);
  const r = parseFichaExterna({ ...FICHA, semSessaoNaLinha: true });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.produto.semSessaoNaLinha, true);
  registrarDerivado(r.produto);
  try { for (const plataforma of ["darwin", "win32", "linux"]) assert.equal(capsFor("derivado", "1.0.0", plataforma).semSessaoNaLinha, true, plataforma); }
  finally { registrarDerivado(null); }
  for (const ruim of ["sim", 1, [], {}]) assert.match(erro({ ...FICHA, semSessaoNaLinha: ruim }), /^semSessaoNaLinha: true ou false$/, JSON.stringify(ruim));
});

test("ficha de derivado: ponteLocal liga a ponte para este computador, só com máquina fixa, no macOS e no Windows", () => {
  assert.equal(parseFichaExterna(FICHA).produto.ponteLocal, false);
  for (const p of PRODUTOS) { assert.equal(p.ponteLocal, false, p.nome); const c = capsFor(p.variant, "1.0.0"); assert.deepEqual([c.ponteLocal, c.ponteLocalPedida], [false, false], p.nome); }
  const { abreEm: _a, ...semAbrir } = FICHA;
  const comMaquina = { ...semAbrir, maquinaFixa: "meu-box-compartilhado" };
  assert.equal(parseFichaExterna({ ...comMaquina, ponteLocal: false }).produto.ponteLocal, false);
  const r = parseFichaExterna({ ...comMaquina, ponteLocal: true });
  assert.equal(r.ok, true, r.erro);
  assert.equal(r.produto.ponteLocal, true);
  registrarDerivado(r.produto);
  try {
    // No Mac a ponte pode ligar; no Windows (e no Linux) a ficha vale, a ponte fica desligada e a janela sabe que foi pedida.
    assert.deepEqual([capsFor("derivado", "1.0.0", "darwin").ponteLocal, capsFor("derivado", "1.0.0", "darwin").ponteLocalPedida], [true, true]);
    assert.deepEqual([capsFor("derivado", "1.0.0").ponteLocal, capsFor("derivado", "1.0.0").ponteLocalPedida], [true, true], "sem dizer a plataforma é o macOS");
    assert.deepEqual([capsFor("derivado", "1.0.0", "win32").ponteLocal, capsFor("derivado", "1.0.0", "win32").ponteLocalPedida], [true, true], "Windows: a ponte da distro WSL própria");
    assert.deepEqual([capsFor("derivado", "1.0.0", "linux").ponteLocal, capsFor("derivado", "1.0.0", "linux").ponteLocalPedida], [false, true], "linux");
  } finally { registrarDerivado(null); }
  for (const ruim of ["sim", 1, [], {}]) assert.match(erro({ ...comMaquina, ponteLocal: ruim }), /^ponteLocal: true ou false$/, JSON.stringify(ruim));
  assert.match(erro({ ...FICHA, ponteLocal: true }), /^ponteLocal: pede maquinaFixa/);
  assert.match(erro({ ...semAbrir, soEsteMac: true, ponteLocal: true }), /^ponteLocal: pede maquinaFixa/);
  assert.match(erro({ ...comMaquina, modulos: "meu-bot-vendas", paginaUnica: "modulos", ponteLocal: true }), /^ponteLocal: não combina com paginaUnica/);
  // O estável gerado da ficha de teste leva a ponte junto.
  const { fichaEstavelDe } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");
  const est = parseFichaExterna(fichaEstavelDe({ ...comMaquina, ponteLocal: true, estavel: { portaLocal: 8841, portaWsl: 2341, portaMcp: 7841 } }));
  assert.equal(est.ok, true, est.erro); assert.equal(est.produto.ponteLocal, true);
});
