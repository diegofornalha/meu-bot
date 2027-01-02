// Controle externo (MCP) como adicional pago (add-on meu-bot-controle-externo): Pro OU o adicional, super admin tem tudo,
// o teste grátis inclui. O que se vende é o cliente MCP da pessoa, com o que ele vê escolhido por grupo de ferramentas;
// o "Permitir suporte", o Inspector e a página própria dos derivados (chave interna da sessão) continuam de todos.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const core = require("../../dist/main/controle-remoto/controle-externo-adicional-core.js");
const cr = require("../../dist/main/controle-remoto/controle-remoto-core.js");
const { acessoAddonNaLicenca, proOk } = require("../../dist/main/licenca/licenca.js");
const { ADDONS, capsFor } = require("../../dist/main/app/variant-core.js");
const { normalizeSettings, defaultSettings } = require("../../dist/main/app/settings-normalize.js");
const be = require("../../backend-colima/licenca.js");
const shared = require("../../dist/shared/controle-externo.js");
const janela = await import("../../dist/renderer/lib/controle-externo-core.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const HOJE = Date.parse("2026-12-20T12:00:00Z");
const lic = (over) => ({ license: { plan: "free", status: "free", interval: null, memberSince: "2026-10-18T00:00:00Z", trialEnd: null, expiresAt: null, deviceLimit: 1, produtos: [], updatedAt: "2026-10-18T00:00:00Z", updatedBy: "admin", ...over }, devices: [] });
/** A regra inteira pela conta, como o main a monta (controle-externo-adicional.ts › origemPelaConta). */
const origem = (view, superAdmin = false) => core.origemDoControleExterno(acessoAddonNaLicenca(view, core.ADDON_CONTROLE_EXTERNO, HOJE), view !== null && proOk(view.license, HOJE), superAdmin);

test("o add-on existe no app e na cópia do backend, sem módulos e com licença", () => {
  assert.equal(core.ADDON_CONTROLE_EXTERNO, "meu-bot-controle-externo");
  assert.equal(core.SLUG_CONTROLE_EXTERNO, "controle-externo");
  assert.ok(ADDONS.some((a) => a.nome === "meu-bot-controle-externo" && a.rotulo === "Controle externo (MCP)" && a.modulos === false && a.semLicenca === false));
  assert.ok(be.ADDONS.includes("meu-bot-controle-externo"));
  assert.deepEqual(be.parseProdutos(["meu-bot-controle-externo"]), ["meu-bot-controle-externo"]);
});

test("o portão pela conta: adicional em dia, Pro, teste grátis e super admin liberam; vencido, Free e outro adicional, não", () => {
  assert.equal(origem(lic({ produtos: ["meu-bot-controle-externo"], status: "active", expiresAt: "2027-01-20T00:00:00Z" })), "adicional");
  assert.equal(origem(lic({ produtos: ["meu-bot-controle-externo"], status: "expired" })), null, "adicional vencido não libera");
  assert.equal(origem(lic({ plan: "pro", status: "active" })), "pro", "quem paga o Pro não perde nada");
  assert.equal(origem(lic({ plan: "pro", status: "trialing", trialEnd: "2026-12-22T00:00:00Z", expiresAt: "2026-12-22T00:00:00Z" })), "pro", "o teste grátis de 3 dias inclui");
  assert.equal(origem(lic({ plan: "pro", status: "trialing", trialEnd: "2026-12-18T00:00:00Z", expiresAt: "2026-12-18T00:00:00Z" })), null, "teste vencido volta ao Free");
  assert.equal(origem(lic({})), null, "Free sem nada");
  assert.equal(origem(lic({ produtos: ["meu-bot-statusline", "meu-bot-fila"] })), null, "outro adicional não abre este");
  assert.equal(origem(null), null, "sem conta lida, sem o controle da pessoa");
  assert.equal(origem(null, true), "super", "o super admin tem, mesmo sem o produto no catálogo");
  assert.equal(origem(lic({}), true), "super");
});

const TOKEN = "p".repeat(64), SUPORTE = "s".repeat(64), INTERNO = "i".repeat(64);
const pedido = (token, h = {}) => ({ method: "POST", url: "/mcp", headers: { host: "127.0.0.1:7830", authorization: `Bearer ${token}`, "content-type": "application/json", ...h } });

test("a entrada: sem o adicional, a chave certa da pessoa recebe a recusa clara (403); a errada segue 401", () => {
  const semAdicional = { ligado: true, token: TOKEN, liberado: false };
  const r = cr.entradaDoControle(pedido(TOKEN), 7830, semAdicional, "");
  assert.equal(r.tipo, "recusa"); assert.equal(r.status, 403);
  assert.equal(r.erro, cr.ERRO_SEM_ADICIONAL);
  assert.match(r.erro, /agora é um adicional/); assert.match(r.erro, /Configurações › Controle externo \(MCP\)/); assert.match(r.erro, /R\$ 97/);
  assert.match(r.erro, /esta mesma chave volta a valer/, "quem assinar volta com a mesma chave, sem reinstalar");
  assert.equal(cr.entradaDoControle(pedido("x".repeat(64)), 7830, semAdicional, "").status, 401, "chave errada não fica sabendo do adicional");
  assert.equal(cr.entradaDoControle(pedido(TOKEN), 7830, { ...semAdicional, ligado: false }, "").status, 401, "desligado continua desligado");
  assert.deepEqual(cr.entradaDoControle(pedido(TOKEN), 7830, { ...semAdicional, liberado: true }, ""), { tipo: "pessoa" });
  assert.deepEqual(cr.entradaDoControle(pedido(TOKEN), 7830, { ligado: true, token: TOKEN }, ""), { tipo: "pessoa" }, "sem dizer, vale como antes");
});

test("a chave interna (a página própria dos derivados) entra sem a pessoa ter ligado e sem o adicional; o suporte segue intacto", () => {
  const pessoaFree = { ligado: false, token: TOKEN, liberado: false };
  assert.deepEqual(cr.entradaDoControle(pedido(INTERNO), 7830, pessoaFree, "", INTERNO), { tipo: "interno" });
  assert.deepEqual(cr.entradaDoControle(pedido(INTERNO), 7830, { ...pessoaFree, ligado: true }, "", INTERNO), { tipo: "interno" });
  assert.equal(cr.entradaDoControle(pedido(INTERNO), 7830, pessoaFree, "", "").tipo, "recusa", "sem chave interna aberta, ela não vale");
  assert.equal(cr.entradaDoControle(pedido(INTERNO, { host: "evil.com:7830" }), 7830, pessoaFree, "", INTERNO).status, 421, "a chave interna tem as mesmas defesas (Host no loopback)");
  // Quem traz a chave interna recebe a recusa do próprio pedido (o 405 do GET de SSE), não o "desligado" da pessoa.
  assert.equal(cr.entradaDoControle({ ...pedido(INTERNO), method: "GET" }, 7830, pessoaFree, "", INTERNO).status, 405);
  assert.equal(cr.entradaDoControle({ ...pedido(TOKEN), method: "GET" }, 7830, pessoaFree, "", INTERNO).status, 401);
  assert.equal(cr.entradaDoControle(pedido(TOKEN), 7830, pessoaFree, "", INTERNO).status, 401, "a chave da pessoa não vira interna");
  // O suporte: o -R chega de outra porta do loopback; vale com a pessoa Free e desligada.
  assert.deepEqual(cr.entradaDoControle(pedido(SUPORTE, { host: "127.0.0.1:51234" }), 7830, pessoaFree, SUPORTE, INTERNO), { tipo: "suporte" });
  assert.deepEqual(cr.entradaDoControle({ method: "GET", url: cr.ROTA_SUPORTE_VIVO, headers: {} }, 7830, pessoaFree, SUPORTE), { tipo: "vivo" });
});

const CAPS = { ...capsFor("client-staging", "1.0.0", "darwin"), ponteLocal: true };
const APP = (extra = {}) => ({ caps: CAPS, execucao: true, suporte: false, windows: false, ...extra });
const nomes = (app) => cr.ferramentasDoApp(app).map((f) => f.name);

test("os grupos: cada ferramenta do catálogo tem um, menos o básico e as de regra própria; 5 grupos com 4, 13, 11, 7 e 6", () => {
  const sem = cr.FERRAMENTAS.map((f) => f.name).filter((n) => cr.GRUPO_DA_FERRAMENTA[n] === undefined).sort();
  assert.deepEqual(sem, ["app", "nota", "suporte_enviar", "suporte_mensagens", "tela_print", "uso"]);
  for (const n of Object.keys(cr.GRUPO_DA_FERRAMENTA)) assert.ok(cr.ferramenta(n) !== undefined, `${n} existe no catálogo`);
  const conta = (g) => Object.values(cr.GRUPO_DA_FERRAMENTA).filter((x) => x === g).length;
  assert.deepEqual(shared.GRUPOS_MCP.map((g) => [g.id, conta(g.id)]), [["conversas", 4], ["interface", 13], ["navegador", 11], ["terminais", 7], ["estado", 6]]);
});

test("os grupos no tools/list: só o que está ligado, o básico sempre; null (o padrão) mostra tudo como antes", () => {
  assert.deepEqual(nomes(APP({ grupos: null })), nomes(APP()), "null = todos: ninguém perde nada ao atualizar");
  const soNav = nomes(APP({ grupos: ["navegador"] }));
  for (const n of ["app", "uso", "nota"]) assert.ok(soNav.includes(n), `${n} fica sempre`);
  assert.ok(soNav.includes("nav_ler") && soNav.includes("nav_js"));
  for (const n of ["conversa_ler", "ui_clicar", "terminal_digitar", "estado", "log_ler", "depuracao"]) assert.ok(!soNav.includes(n), `${n} some com o grupo desligado`);
  assert.deepEqual(nomes(APP({ grupos: [] })).sort(), ["app", "nota", "uso"], "tudo desligado: só o básico");
  // O suporte e a chave interna não passam pela escolha (o servidor manda grupos null para eles).
  assert.ok(nomes(APP({ suporte: true, grupos: null })).includes("tela_print"));
});

test("os grupos no tools/call: a ferramenta desligada responde um erro claro em pt-BR e não chega ao app", async () => {
  const chamadas = [];
  const chamar = async (nome) => { chamadas.push(nome); return { ok: true }; };
  const info = { nome: "meu-bot", versao: "1.0.0", app: APP({ grupos: ["estado"] }) };
  const r = await cr.responderJsonRpc({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "conversa_ler", arguments: { id: "x" } } }, chamar, info);
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /^Erro: conversa_ler não está disponível: o grupo "Conversas" está desligado; a pessoa liga em Configurações › Controle externo \(MCP\)\.$/);
  assert.deepEqual(chamadas, []);
  const ok = await cr.responderJsonRpc({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "estado", arguments: {} } }, chamar, info);
  assert.equal(ok.result.isError, false); assert.deepEqual(chamadas, ["estado"]);
  const basico = await cr.responderJsonRpc({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "app", arguments: {} } }, chamar, { ...info, app: APP({ grupos: [] }) });
  assert.equal(basico.result.isError, false, "o básico responde com tudo desligado");
  const lista = await cr.responderJsonRpc({ jsonrpc: "2.0", id: 10, method: "tools/list" }, chamar, info);
  assert.ok(!lista.result.tools.some((t) => t.name === "conversa_ler"));
  // O que o app não tem continua dizendo o motivo do app, não o do grupo.
  assert.match(cr.motivoDaFalta("tela_print", APP({ grupos: [] })), /Permitir suporte/);
});

test("a escolha gravada: null = todos; lista limpa e na ordem; todos de volta a null; instalação nova nasce desligada", () => {
  assert.equal(shared.normalizarGruposMcp(undefined), null);
  assert.equal(shared.normalizarGruposMcp("navegador"), null);
  assert.deepEqual(shared.normalizarGruposMcp(["estado", "lixo", "conversas", "estado"]), ["conversas", "estado"]);
  assert.deepEqual(shared.normalizarGruposMcp([]), []);
  assert.equal(shared.normalizarGruposMcp(shared.GRUPOS_MCP.map((g) => g.id)), null);
  assert.equal(normalizeSettings({}).mcpGrupos, null);
  assert.deepEqual(normalizeSettings({ mcpGrupos: ["navegador"] }).mcpGrupos, ["navegador"]);
  assert.equal(defaultSettings().mcpGrupos, null);
  assert.equal(defaultSettings().mcpLigado, false);
  // Quem já estava ligado segue gravado assim (a porta, a chave e o ligado não mudam).
  const antigo = normalizeSettings({ mcpLigado: true, mcpToken: TOKEN.replace(/p/g, "a"), mcpPorta: 7999 });
  assert.equal(antigo.mcpLigado, true); assert.equal(antigo.mcpPorta, 7999); assert.equal(antigo.mcpToken, "a".repeat(64));
  const s = ler("src/main/app/settings.ts");
  assert.doesNotMatch(s, /mcpLigado: true/, "instalação nova não nasce mais ligada");
});

test("o main: o portão é lido a cada pedido; ligar pede o adicional; o Inspector e o derivado usam a chave interna sem gravar ligado", () => {
  const servidor = ler("src/main/controle-remoto/controle-remoto.ts");
  assert.match(servidor, /liberado: controleExternoLiberado\(\)/);
  assert.match(servidor, /grupos: todas \? null : c\.grupos/);
  const ipc = ler("src/main/ipc/shared.ts");
  const ligar = ipc.slice(ipc.indexOf('handleShared("controle-remoto:ligar"'), ipc.indexOf('handleShared("controle-remoto:grupos"'));
  assert.match(ligar, /if \(!controleExternoLiberado\(\)\) throw/);
  // Ligar pede também o módulo ligado em alguma máquina deste app; o servidor não o confere a cada pedido (o que já
  // estava ligado continua), e quando ele sai da última máquina o controle desliga e as janelas ficam sabendo.
  assert.match(ligar, /if \(faltaOModulo\(\)\) throw new Error\(ERRO_SEM_MODULO_DO_CONTROLE\);/);
  assert.doesNotMatch(servidor.slice(servidor.indexOf("async function handle(")), /faltaOModulo|moduloDoAppEmAlguma/, "o portão do pedido é só a licença");
  assert.match(servidor, /export function desligarSemModulo\(\): void \{\n  if \(!pedeModulo\(\) \|\| !getControleRemoto\(\)\.ligado\) return;\n.*\n  desligarPelaPessoa\(\);\n  broadcast\("controle-remoto:changed", estadoControleRemoto\(\)\);/);
  assert.match(ler("src/main/modulos/modulos-do-app.ts"), /if \(mudaram\.includes\(MODULO_CONTROLE_EXTERNO\) && !moduloDoAppEmAlguma\(mapa, MODULO_CONTROLE_EXTERNO\)\) desligarSemModulo\(\);/);
  const adicional = ler("src/main/controle-remoto/controle-externo-adicional.ts");
  assert.match(adicional, /export const faltaOModulo = \(\): boolean => pedeModulo\(\) && !moduloDoAppEmAlguma\(getModulosDoAppHosts\(\), MODULO_CONTROLE_EXTERNO\);/);
  assert.match(adicional, /ligado: getControleRemoto\(\)\.ligado && caps\(\)\.controleRemoto/, "o estado diz o interruptor da pessoa");
  assert.match(ligar, /else desligarPelaPessoa\(\);/, "desligar vale sempre");
  // A página própria de um derivado usa a chave interna; o Inspector, a dele (scripts/tests/inspector-modulo.test.mjs).
  for (const [f, abre] of [["src/main/controle-remoto/garantir.ts", /abrirParaUsoInterno\(\)/], ["src/main/inspector/inspector.ts", /abrirParaOInspector\(pararInspector\)/]]) {
    const t = ler(f);
    assert.match(t, abre, f);
    assert.doesNotMatch(t, /setControleRemoto|getControleRemoto\(\)\.token/, `${f}: não grava ligado nem entrega a chave da pessoa`);
  }
  // A prova do "Permitir suporte" aceita a recusa do adicional numa conta sem ele.
  assert.match(ler("src/main/suporte-remoto/suporte-remoto.ts"), /if \(!controleExternoLiberado\(\)\) \{\n\s+if \(ligado\.status !== 403\)/);
  // O meu-bot-admin é ferramenta de quem administra: conta como super admin.
  assert.match(ler("src/main/controle-remoto/controle-externo-adicional.ts"), /semPrazo === true \|\| caps\(\)\.supportAdmin/);
});

const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, peloPro: false, pedeModulo: true, logado: true, aVenda: { rotulo: "Controle externo (MCP)", centavos: 9700, slug: "controle-externo" }, ...o });
/** O módulo do Controle externo como a página o vê nesta máquina (sem teste nem página: só liga e desliga). */
const ficha = (ligado) => ({ id: "controle-externo", rotulo: "Controle externo (MCP)", testar: null, desatualizado: false, estado: { ligado, teste: null } });

test("o portão do módulo: só onde dá para instalar; o app de administração e o sem a página Módulos ficam de fora", () => {
  const pede = core.pedeModuloDoControle;
  assert.equal(pede({ supportAdmin: false, paginaUnica: null, semPaginas: [] }), true, "o meu-bot");
  assert.equal(pede({ supportAdmin: true, paginaUnica: null, semPaginas: [] }), false, "o app de administração não instala módulo na máquina do cliente");
  assert.equal(pede({ supportAdmin: false, paginaUnica: null, semPaginas: ["modulos"] }), false, "sem a página Módulos não há como instalar");
  assert.equal(pede({ supportAdmin: false, paginaUnica: "modulos", semPaginas: [] }), true, "o app de uma página só, que é a Módulos");
  assert.equal(pede({ supportAdmin: false, paginaUnica: "navegador", semPaginas: [] }), false);
  assert.match(core.ERRO_SEM_MODULO_DO_CONTROLE, /página Módulos, clique em Instalar no cartão Controle externo \(MCP\)\.$/);
  // A tabela dos módulos do app leva o dele, na conta dos módulos.
  const tabela = require("../../dist/shared/modulos-do-app.js");
  assert.deepEqual(tabela.MODULOS_DO_APP.find((m) => m.modulo === "controle-externo"), { modulo: "controle-externo", repo: "https://github.com/meu-bot-modulos/meu-bot-controle-externo" });
});

test("a janela: a oferta com preço e Assinar; com o direito, o cartão é o do módulo (Instalar, Ligar, Desligar) e leva a Configurações; os grupos seguem o app", () => {
  const oferta = janela.cartaoControleExterno(estado(), "fora");
  assert.equal(oferta.selo.texto, "R$ 97/mês");
  assert.deepEqual(oferta.acoes.map((a) => a.acao), ["assinar", "conferir"]);
  assert.match(oferta.linha, /o Pro também o libera/);
  assert.match(oferta.linha, /assinou, é só instalar aqui\.$/);
  assert.match(janela.cartaoControleExterno(estado({ pedeModulo: false }), "fora").linha, /assinou, é só ligar em Configurações\.$/);
  assert.match(oferta.caminho, /controle-externo/);
  assert.deepEqual(janela.cartaoControleExterno(estado({ logado: false }), "fora").acoes.map((a) => a.acao), ["marketplace"]);
  // Sem o direito, o módulo ligado na máquina não muda a oferta.
  assert.deepEqual(janela.cartaoControleExterno(estado(), ficha(true)), oferta);
  const CONFIGURAR = { acao: "configurar", rotulo: "Escolher o que ele vê", principal: false }, ABRIR = { acao: "abrir", rotulo: "Abrir o módulo", principal: false }, DESLIGAR = { acao: "desligar-modulo", rotulo: "Desligar", principal: false };
  for (const [o, texto] of [[{ incluido: true }, /super admin/], [{ peloPro: true }, /plano Pro/], [{}, /Assinado/]]) {
    const tem = (mais = {}) => estado({ liberado: true, aVenda: null, ...o, ...mais });
    // O app que não pede o módulo: o cartão de antes.
    const antigo = janela.cartaoControleExterno(tem({ pedeModulo: false, ligado: true }), "fora", true);
    assert.equal(antigo.selo.texto, "Liberado"); assert.match(antigo.linha, texto);
    assert.deepEqual(antigo.acoes, [CONFIGURAR]);
    // Falta instalar: só o Instalar; quem já tinha o controle ligado lê que ele continua.
    const falta = janela.cartaoControleExterno(tem(), "fora", true);
    assert.equal(falta.selo.texto, "Falta instalar"); assert.match(falta.linha, texto);
    assert.deepEqual(falta.acoes, [{ acao: "instalar", rotulo: "Instalar", principal: true }]);
    assert.match(falta.linha, /Instale nesta máquina; depois ligue e escolha o que o cliente vê em Configurações › Controle externo \(MCP\)\.$/);
    const jaLigado = janela.cartaoControleExterno(tem({ ligado: true }), "fora", true);
    assert.equal(jaLigado.selo.texto, "Falta instalar");
    assert.match(jaLigado.linha, /já está ligado e continua valendo/);
    // Módulo desligado: Ligar (o do módulo) e a ficha.
    const desligado = janela.cartaoControleExterno(tem(), ficha(false), true);
    assert.equal(desligado.selo.texto, "Desligado");
    assert.deepEqual(desligado.acoes, [{ acao: "ligar", rotulo: "Ligar", principal: true }, ABRIR]);
    // Módulo ligado: o selo é o dele, a linha diz do controle, e o Desligar é o do módulo.
    for (const [ligado, frase] of [[false, /O controle está desligado: ligue e escolha/], [true, /O controle está ligado: escolha/]]) {
      const v = janela.cartaoControleExterno(tem({ ligado }), ficha(true), true);
      assert.equal(v.selo.texto, "Ligado"); assert.match(v.linha, frase);
      assert.deepEqual(v.acoes, [CONFIGURAR, DESLIGAR, ABRIR]);
      assert.deepEqual(janela.cartaoControleExterno(tem({ ligado }), ficha(true)).acoes, [DESLIGAR, ABRIR], "sem a seção neste app, sem o botão dela");
    }
    // A máquina ainda não respondeu, ou tem o módulo sem a ficha neste computador.
    assert.deepEqual(janela.cartaoControleExterno(tem(), "lendo", true).acoes, []);
    assert.deepEqual(janela.cartaoControleExterno(tem(), "sem-resposta", true).acoes, []);
    assert.deepEqual([janela.cartaoControleExterno(tem(), "desligado-sem-ficha", true).selo.texto, janela.cartaoControleExterno(tem(), "desligado-sem-ficha", true).acoes], ["Desligado", []]);
    assert.deepEqual([janela.cartaoControleExterno(tem(), "ligado-sem-ficha", true).selo.texto, janela.cartaoControleExterno(tem(), "ligado-sem-ficha", true).acoes], ["Ligado", [CONFIGURAR]]);
  }
  // Na seção, a oferta tem frase própria (sem repetir "adicional" nem mandar a Configurações) e o subtítulo diz que é adicional.
  const secao = janela.ofertaDaSecao(estado());
  assert.equal((secao.match(/adicional/gi) ?? []).length, 1);
  assert.doesNotMatch(secao, /Configurações/);
  assert.match(secao, /R\$ 97 por mês/);
  assert.match(janela.ofertaDaSecao(estado({ logado: false })), /Entre na sua conta/);
  assert.equal(janela.resumoDaOferta(estado()), "adicional · R$ 97/mês");
  assert.equal(janela.resumoDaOferta(estado({ aVenda: null })), "adicional");
  const secaoJs = ler("src/renderer/configuracoes/controle-remoto.ts");
  assert.match(secaoJs, /if \(e !== null && !e\.liberado\) \{ sumEl\.textContent = resumoDaOferta\(e\); return; \}/, "sem o adicional, o subtítulo não diz 'ligado em'");
  assert.match(secaoJs, /avisoTimer = null; avisoEl\.hidden = true;/, "a linha de retorno de antes some quando a oferta entra");
  assert.match(ler("src/renderer/style.css"), /#settings-dialog \.mcp-grupos \.switch-row \{ display: flex; width: 100%; \}/, "os grupos na linha inteira, como a da execução");
  assert.match(ler("src/renderer/style.css"), /#settings-dialog #mcp-aviso\[hidden\] \{ display: none; \}/, "o hidden da linha de retorno vence o display das explicações do grupo");
  assert.deepEqual(janela.gruposDoApp(CAPS).map((g) => g.id), ["conversas", "interface", "navegador", "terminais", "estado"]);
  const enxuto = { ...CAPS, semPaginas: ["navegador"] };
  assert.deepEqual(janela.gruposDoApp(enxuto).map((g) => g.id), ["conversas", "interface", "terminais", "estado"], "sem o Navegador, sem o grupo");
  assert.deepEqual(janela.gruposDoApp({ ...CAPS, chat: false, paginaUnica: "modulos" }).map((g) => g.id), ["interface", "estado"]);
  for (const g of shared.GRUPOS_MCP) assert.ok(g.libera.length > 20, `${g.id} diz o que libera`);
  assert.equal(shared.AVISO_RECONECTAR, "Depois de mudar, reconecte o Claude Code ou o Cursor para ele ver a lista nova.");
  const html = ler("src/renderer/index.html");
  assert.match(html, /id="mcp-oferta"/); assert.match(html, /id="mcp-controles"/); assert.match(html, /id="mcp-grupos"/);
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /deps\.controleExterno === null \? null : novoAdicional\("Controle externo \(MCP\)"/);
  // O cartão segue o caminho comum dos que têm módulo (instalar, ligar, desligar e abrir pelo `ad.modulo`), e a seção só usa a oferta.
  assert.match(ler("src/renderer/modulos/modulos-page.ts"), /if \(cx !== null\) cx\.modulo = \{ id: MODULO_CONTROLE_EXTERNO, repo: REPO_CONTROLE_EXTERNO \};/);
  assert.match(secaoJs, /const v = cartaoControleExterno\(e, "fora"\);/);
  assert.match(ler("src/renderer/configuracoes/controle-externo.ts"), /window\.meuBot\.on\("controle-remoto:changed", \(\) => \{ void relerControleExterno\(\); \}\);/);
  assert.match(ler("src/renderer/renderer.ts"), /configurar: \(\) => abrirConfiguracoesEm\("mcp"\)/);
});
