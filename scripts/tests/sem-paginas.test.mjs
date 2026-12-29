// Páginas que um app derivado não tem (`semPaginas` da ficha): o que a ficha aceita e recusa, o caminho até as
// capacidades da janela, e a decisão que a lateral, as abas, a paleta e o controle externo consultam.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PAGINAS_ESCONDIVEIS, conferirSemPaginas, paginaDoApp, linhasEscondidas, paginaDoComando, comandoDoApp, temWhatsapp, temModoGratis, modeloDoApp, MODELO_GRATIS, TUTORIAL_GRATIS, SEM_MODO_GRATIS_MSG } from "../../dist/shared/sem-paginas.js";
const { parseFichaExterna, registrarDerivado, capsFor, PRODUTOS, fichaEstavelDe } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");
const { PAGINAS_APP } = createRequire(import.meta.url)("../../dist/main/controle-remoto/controle-remoto-core.js");
const fonte = (arquivo) => readFileSync(new URL(`../../src/${arquivo}`, import.meta.url), "utf8");

const FICHA = { nome: "meu-bot-vendas-staging", bundleId: "local.meu-bot-vendas.staging", canal: "staging", portaLocal: 8840, portaWsl: 2340, portaMcp: 7840, herdaDe: null, maquinaFixa: "meu-box-vendas", descricao: "O meu-bot das vendas." };
const erro = (f) => { const r = parseFichaExterna(f); assert.equal(r.ok, false, JSON.stringify(f)); return r.erro; };
const IDS = PAGINAS_ESCONDIVEIS.map((p) => p.id);

test("semPaginas: as páginas que podem sair são as da lateral, e nunca a conversa nem as Configurações", () => {
  assert.deepEqual(IDS, ["tutoriais", "acervo", "conta-google", "gmail", "computador", "modulos", "navegador", "whatsapp", "modo-gratis"]);
  const html = fonte("renderer/index.html");
  for (const p of PAGINAS_ESCONDIVEIS) {
    assert.ok(html.includes(`id="${p.linha}"`), `a linha ${p.linha} existe na lateral`);
    // O WhatsApp é uma linha de estado do grupo Agente (o texto dela é pintado pelo estado), não uma página de aba.
    if (p.tipo === "agente") { assert.ok(["whatsapp wa-line", "modo-gratis ollama-line"].includes(`${p.id} ${p.linha}`), p.id); continue; }
    assert.equal(p.linha, `${p.id}-line`, p.id);
    assert.ok(new RegExp(`id="${p.linha}"[^>]*>.*<span class="grow">${p.rotulo}</span>`).test(html), `o rótulo de ${p.id} é o da tela`);
    assert.ok(PAGINAS_APP.includes(p.id), `${p.id} é uma página que o pagina_abrir conhece (e o main recusa quando sai)`);
  }
  for (const fica of ["conversa", "configuracoes", "terminal", "inspector", "extensao"]) assert.equal(IDS.includes(fica), false, fica);
});

test("semPaginas na ficha: ausente ou null = todas as páginas; a lista chega às capacidades da janela", () => {
  assert.deepEqual(parseFichaExterna(FICHA).produto.semPaginas, []);
  assert.deepEqual(parseFichaExterna({ ...FICHA, semPaginas: null }).produto.semPaginas, []);
  for (const p of PRODUTOS) assert.deepEqual(p.semPaginas, [], p.nome);
  assert.deepEqual(capsFor("client").semPaginas, [], "o app do core tem todas");
  const r = parseFichaExterna({ ...FICHA, semPaginas: ["computador"] });
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual(r.produto.semPaginas, ["computador"]);
  registrarDerivado(r.produto);
  try { for (const plataforma of ["darwin", "win32"]) assert.deepEqual(capsFor("derivado", "1.0.0", plataforma).semPaginas, ["computador"], plataforma); } finally { registrarDerivado(null); }
  // Cada página aceita vale sozinha (a Conta Google leva o E-mail junto), e todas juntas também.
  for (const id of IDS) { const lista = id === "conta-google" ? [id, "gmail"] : [id]; const um = parseFichaExterna({ ...FICHA, semPaginas: lista }); assert.equal(um.ok, true, `${id}: ${um.erro}`); }
  assert.equal(parseFichaExterna({ ...FICHA, semPaginas: IDS }).ok, true);
  // A ficha do estável (gerada da de teste) não tem as mesmas páginas.
  const est = parseFichaExterna(fichaEstavelDe({ ...FICHA, semPaginas: ["computador", "gmail"], estavel: { portaLocal: 8841, portaWsl: 2341, portaMcp: 7841 } }));
  assert.equal(est.ok, true, est.erro);
  assert.deepEqual(est.produto.semPaginas, ["computador", "gmail"]);
});

test("semPaginas na ficha: o que é recusado, com o motivo", () => {
  // Não é lista, lista vazia, item que não é texto.
  for (const ruim of [[], "computador", {}, 7, true, [7], [null], [["computador"]]]) assert.match(erro({ ...FICHA, semPaginas: ruim }), /^semPaginas: null \(todas as páginas\) ou a lista dos ids/, JSON.stringify(ruim));
  // Id que não é de uma página que pode sair: o que o app precisa para funcionar e o que nem existe.
  for (const ruim of ["conversa", "configuracoes", "terminal", "inspector", "extensao", "Computador", "computador-line", "tut-claude-login", ""]) assert.match(erro({ ...FICHA, semPaginas: [ruim] }), /^semPaginas: ".*" não é uma página que pode sair \(aceitos: tutoriais, acervo, conta-google, gmail, computador, modulos, navegador, whatsapp, modo-gratis;/, ruim);
  assert.match(erro({ ...FICHA, semPaginas: ["computador", "computador"] }), /^semPaginas: não repita/);
  // O app de uma página só já resolve isso de outro jeito.
  assert.match(erro({ ...FICHA, modulos: "meu-bot-vendas", paginaUnica: "modulos", semPaginas: ["computador"] }), /^semPaginas: não combina com paginaUnica/);
  // A ficha que escolhe os tutoriais do app não pode tirar a página deles; nem a que tem módulos, a página Módulos.
  assert.match(erro({ ...FICHA, tutoriais: ["claude-login"], semPaginas: ["tutoriais"] }), /^semPaginas: "tutoriais" contradiz o campo tutoriais/);
  assert.match(erro({ ...FICHA, modulos: "meu-bot-vendas", semPaginas: ["modulos"] }), /^semPaginas: "modulos" contradiz o campo modulos/);
  assert.equal(parseFichaExterna({ ...FICHA, tutoriais: ["claude-login"], modulos: "meu-bot-vendas", semPaginas: ["computador"] }).ok, true, "as outras páginas seguem podendo sair");
  // A página em que o app abre.
  assert.match(erro({ ...FICHA, abreEm: "modulos", semPaginas: ["modulos"] }), /^semPaginas: "modulos" é a página em que o app abre/);
  // A Conta Google da máquina sem o E-mail junto deixaria o E-mail apontando para uma página que não abre.
  assert.match(erro({ ...FICHA, semPaginas: ["conta-google"] }), /^semPaginas: "conta-google" pede "gmail" junto/);
  assert.equal(parseFichaExterna({ ...FICHA, semPaginas: ["gmail"] }).ok, true, "o E-mail sai sozinho");
  // O core puro diz o mesmo, sem a ficha inteira.
  const resto = { tutoriais: null, paginaUnica: null, abreEm: null, modulos: null };
  assert.equal(conferirSemPaginas(["computador", "gmail", "conta-google", "acervo"], resto), null);
  assert.match(conferirSemPaginas(["conversa"], resto), /não é uma página que pode sair/);
});

test("página que saiu do app: não abre, some da lateral e da paleta; as outras seguem", () => {
  const sem = ["computador", "gmail", "conta-google", "acervo"];
  for (const id of sem) assert.equal(paginaDoApp(sem, id), false, id);
  for (const id of ["wa-5511999990000", "wag-123@g.us"]) assert.equal(paginaDoApp(sem, id), true, id);
  for (const id of ["tutoriais", "modulos", "modulo-crm", "navegador", "term-1", "tut-claude-login", "atividade", "vazia-1", "extensao", "inspector"]) assert.equal(paginaDoApp(sem, id), true, id);
  // Sem a lista, tudo como sempre.
  for (const id of ["computador", "gmail", "conta-google", "acervo", "modulos", "navegador", "tutoriais"]) assert.equal(paginaDoApp([], id), true, id);
  // As filhas seguem a mãe: a página de um módulo sai com a Módulos. Os guias de tutorial ficam (o login do Claude Code passa por eles).
  assert.equal(paginaDoApp(["modulos"], "modulo-crm"), false);
  assert.equal(paginaDoApp(["tutoriais"], "tutoriais"), false);
  assert.equal(paginaDoApp(["tutoriais"], "tut-claude-login"), true);
  // Lateral: só as linhas das páginas que saíram.
  assert.deepEqual(linhasEscondidas(sem), ["acervo-line", "conta-google-line", "gmail-line", "computador-line"]);
  assert.deepEqual(linhasEscondidas(["computador"]), ["computador-line"]);
  assert.deepEqual(linhasEscondidas([]), []);
  // Paleta: o item da página que saiu não é listado.
  assert.deepEqual(["a:acervo", "a:gmail", "a:navegador", "a:favs", "a:tutoriais", "a:tut:claude-login", "a:new", "a:settings", "a:terminal"].map(paginaDoComando), ["acervo", "gmail", "navegador", "navegador", "tutoriais", "tutoriais", null, null, null]);
  assert.equal(comandoDoApp(sem, "a:acervo"), false);
  assert.equal(comandoDoApp(sem, "a:gmail"), false);
  for (const fica of ["a:new", "a:settings", "a:terminal", "a:navegador", "a:tutoriais", "a:tut:claude-login", "a:claude-login"]) assert.equal(comandoDoApp(sem, fica), true, fica);
  assert.equal(comandoDoApp([], "a:acervo"), true);
});

test("WhatsApp fora do app: sem linha no grupo Agente, sem conversa nem grupo em aba, sem item na paleta e sem consulta à máquina", () => {
  assert.equal(temWhatsapp([]), true);
  assert.equal(temWhatsapp(["computador"]), true);
  const sem = ["computador", "gmail", "conta-google", "acervo", "whatsapp"];
  assert.equal(temWhatsapp(sem), false);
  assert.deepEqual(linhasEscondidas(["whatsapp"]), ["wa-line"]);
  for (const id of ["wa-5511999990000", "wag-123@g.us"]) assert.equal(paginaDoApp(sem, id), false, id);
  for (const id of ["tutoriais", "tut-claude-login", "term-1", "modulos"]) assert.equal(paginaDoApp(sem, id), true, id);
  assert.equal(paginaDoComando("a:whatsapp"), "whatsapp");
  assert.equal(comandoDoApp(sem, "a:whatsapp"), false);
  assert.equal(comandoDoApp([], "a:whatsapp"), true);
  // A consulta do estado (o `[whatsapp] status de <máquina>` do log) nasce toda no refreshWhatsapp: é ele que para, antes
  // de qualquer chamada ao main, e sem estado não há linha, espelho das conversas nem o botão ao lado da caixa.
  const wa = fonte("renderer/whatsapp/agente-whatsapp.ts");
  const corpo = wa.slice(wa.indexOf("export function refreshWhatsapp("));
  const portao = corpo.indexOf("if (!temWhatsapp(ctx.caps.semPaginas)) {");
  assert.ok(portao > 0 && portao < corpo.indexOf("window.meuBot.whatsappStatus("), "o portão vem antes da consulta");
  assert.match(corpo.slice(portao, portao + 260), /ctx\.waStatus = null; paintWhatsapp\(\); return Promise\.resolve\(\);/);
  assert.equal(wa.split("window.meuBot.whatsappStatus(").length, 2, "uma consulta só, a do refreshWhatsapp");
  assert.match(wa, /export function openWhatsapp\(\): void \{\n  if \(!temWhatsapp\(ctx\.caps\.semPaginas\)\) return;/);
  // O estado lembrado da última abertura também não entra.
  assert.match(fonte("renderer/renderer.ts"), /if \(temWhatsapp\(caps\.semPaginas\)\) \{ const c = cacheRead<WhatsappStatus>\("waStatus", true\);/);
  // O botão ao lado da caixa e o alternador da lista só existem com o espelho, que só existe com estado.
  assert.match(fonte("renderer/whatsapp/conversas.ts"), /const waMirrorAvailable = \(\): boolean => ctx\.waStatus\?\.capacidades\.listarConversas === true;/);
  assert.match(fonte("renderer/whatsapp/conversas.ts"), /listModeBtn\.hidden = !waMirrorAvailable\(\);/);
  // O `hidden` do botão só esconde se o CSS deixar: `.mode-btn` tem `display` próprio, que ganha do atributo.
  const css = fonte("renderer/style.css");
  assert.match(css, /\.mode-btn\[hidden\] \{ display: none; \}/);
  assert.match(fonte("renderer/index.html"), /<button type="button" id="list-mode-btn" class="mode-btn list-mode-btn"[^>]* hidden>/, "o botão nasce escondido");
  assert.match(css, /\.list-mode\[hidden\] \{ display: none; \}/);
});

// A decisão só vale se todo caminho de abrir passar por ela. Aqui, o que o código-fonte tem de continuar dizendo.
test("ponto único: abrir, ativar e pôr ao lado perguntam ao paginaAbre; a paleta, o Navegador e o pagina_abrir também", () => {
  const paginas = fonte("renderer/app/paginas.ts");
  assert.match(paginas, /export const paginaAbre = \(id: string\): boolean => paginaPermitida\(ctx\.caps\.paginaUnica, id\) && paginaDoApp\(ctx\.caps\.semPaginas, id\);/);
  for (const fn of ["activatePage(page: PageTab): void", "openPage(page: PageTab, activateIt = true): void", 'splitOn(page: PageTab, modo: "coluna" | "trocar" = "coluna"): void']) {
    const corpo = paginas.slice(paginas.indexOf(`export function ${fn}`));
    assert.ok(corpo.length < paginas.length && corpo.slice(0, 500).includes("if (!paginaAbre(page.id)) return;"), fn);
  }
  // Fora do paginas.ts ninguém mostra o painel de uma página por conta própria (seria um caminho por fora).
  assert.match(fonte("renderer/renderer.ts"), /if \(!comandoDoApp\(caps\.semPaginas, item\.id\)\) return; items\.push\(item\)/);
  assert.match(fonte("renderer/renderer.ts"), /for \(const linha of linhasEscondidas\(caps\.semPaginas\)\)/);
  assert.match(fonte("renderer/navegador/navegador.ts"), /if \(!paginaDoApp\(ctx\.caps\.semPaginas, "navegador"\)\) return;/);
  assert.match(fonte("main/terminal/term-api.ts"), /if \(!paginaDoApp\(caps\(\)\.semPaginas, pagina\)\) throw new Error/);
  // A lateral toda: as linhas de página ficam em #atalhos e as de estado do agente no pé (fora dele).
  assert.match(fonte("renderer/style.css"), /#sidebar \[data-sem-pagina\] \{ display: none !important; \}/);
});

test("modo grátis fora do app: sem linha do Ollama, sem a opção no menu de modos, sem tutorial, sem consulta e sem turno", () => {
  assert.equal(temModoGratis([]), true);
  assert.equal(temModoGratis(["whatsapp", "computador"]), true);
  const sem = ["computador", "gmail", "conta-google", "acervo", "whatsapp", "modo-gratis"];
  assert.equal(temModoGratis(sem), false);
  assert.deepEqual(linhasEscondidas(["modo-gratis"]), ["ollama-line"]);
  assert.deepEqual(linhasEscondidas(sem), ["acervo-line", "conta-google-line", "gmail-line", "computador-line", "wa-line", "ollama-line"]);
  // Nenhuma página de aba sai com ele.
  for (const id of ["tutoriais", "tut-claude-login", "term-1", "modulos", "navegador"]) assert.equal(paginaDoApp(["modo-gratis"], id), true, id);
  // O modelo: só o do modo grátis sai, e só no app sem ele.
  assert.deepEqual([MODELO_GRATIS, TUTORIAL_GRATIS], ["ollama-local", "ollama-local"]);
  assert.equal(modeloDoApp(sem, "ollama-local"), false);
  for (const m of ["agente", "claudecode", "rene", "nuvem"]) assert.equal(modeloDoApp(sem, m), true, m);
  assert.equal(modeloDoApp([], "ollama-local"), true, "no meu-bot nada muda");
  assert.equal(modeloDoApp(["whatsapp"], "ollama-local"), true);
  // Paleta: "usar o modelo" e o tutorial dele saem; os outros modelos e tutoriais ficam.
  assert.equal(comandoDoApp(sem, "a:model:ollama-local"), false);
  assert.equal(comandoDoApp(sem, "a:tut:ollama-local"), false);
  for (const fica of ["a:model:agente", "a:model:claudecode", "a:tut:claude-login", "a:tutoriais", "a:new"]) assert.equal(comandoDoApp(sem, fica), true, fica);
  assert.equal(comandoDoApp([], "a:model:ollama-local"), true);
  assert.equal(comandoDoApp(["whatsapp"], "a:tut:ollama-local"), true);
  // Ficha: vale sozinho e junto dos outros; contradiz a lista de tutoriais que pede o do modo grátis.
  assert.equal(parseFichaExterna({ ...FICHA, tutoriais: ["claude-login", "contas-claude"], semPaginas: sem }).ok, true);
  assert.match(erro({ ...FICHA, tutoriais: ["claude-login", "ollama-local"], semPaginas: ["modo-gratis"] }), /^semPaginas: "modo-gratis" contradiz o campo tutoriais/);
  // Renderer: a consulta nasce toda no refreshOllamaLine, e o portão vem antes dela; sem estado não há linha, menu nem tutorial.
  const guia = fonte("renderer/agente/ollama-guia.ts");
  const corpo = guia.slice(guia.indexOf("export async function refreshOllamaLine("));
  const portao = corpo.indexOf("if (!temModoGratis(ctx.caps.semPaginas)) ollamaStatus = null;");
  assert.ok(portao > 0 && portao < corpo.indexOf("window.meuBot.ollamaStatus("), "o portão vem antes da consulta");
  assert.equal(guia.split("window.meuBot.ollamaStatus(").length, 2, "uma consulta só, a do refreshOllamaLine");
  assert.match(guia, /const doApp = \(\): boolean => ctx\.caps\.canal === "staging" && temModoGratis\(ctx\.caps\.semPaginas\);/);
  assert.match(guia, /const oferecido = \(\): boolean => doApp\(\) && ollamaStatus\?\.possivel === true;/);
  assert.match(guia, /possible: !doApp\(\) \? false :/, "a fonte do guia diz que não é possível: o tutorial 16 e a oferta da primeira abertura somem");
  assert.match(guia, /export function enterOllama\(\): void \{ if \(!temModoGratis\(ctx\.caps\.semPaginas\)\) return;/);
  // Main: o turno nesse modelo é recusado, a conversa não muda para ele, e os pedidos do Ollama não passam.
  const main = fonte("main/ipc/client.ts");
  assert.match(main.slice(main.indexOf('handleClient("chat:send"'), main.indexOf('handleClient("chat:reference"')), /await mandarNaConversa\(conv, text, caminhos,/, "a janela manda pelo caminho único");
  const envio = fonte("main/conversa/envio.ts");
  const recusa = envio.indexOf("if (!modeloDoApp(caps().semPaginas, conv.model)) {");
  assert.ok(recusa > 0 && recusa < envio.indexOf("runBackendTurn("), "a recusa vem antes do turno");
  assert.match(envio.slice(recusa, recusa + 260), /message: SEM_MODO_GRATIS_MSG \}\); return; \}/);
  assert.match(main, /isBackendModel\(p\?\.model\) && modeloDoApp\(caps\(\)\.semPaginas, p\.model\)\) setConversationModel/);
  const ollama = main.slice(main.indexOf('handleClient("ollama:status"'), main.indexOf('handleClient("contas:entrar"'));
  assert.match(ollama, /if \(!temModoGratis\(caps\(\)\.semPaginas\)\) return null;/);
  assert.equal(ollama.split("exigeModoGratis();").length, 4, "preparar, ligar e remover recusam");
  assert.match(SEM_MODO_GRATIS_MSG, /não tem o modo grátis/);
  // O seletor: "Usar o modo grátis" segue o modoGratisLocal, que diz "não é oferecido" no app sem ele.
  assert.match(fonte("main/agente/ollamaLocal.ts"), /!temModoGratis\(caps\(\)\.semPaginas\) \? null : modoGratisDoMac\(/);
});
