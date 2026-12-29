// A casca (lateral, abas, caixa de mensagem): a lógica pura e as amarras de HTML/CSS que o resto do código usa por id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resumoAgente, grupoAgente, paginasAbertas, CHAVE_PAGINAS, linhaDaPagina, etiquetaPro, contagemNavegador, placeholderDaCaixa, textoNovaConversa, partesNovaConversa, iconeDoModo, SEM_MODO, SEM_MODO_RE } from "../../dist/renderer/lib/casca.js";

const ler = (arquivo) => readFileSync(new URL(`../../src/renderer/${arquivo}`, import.meta.url), "utf8");
const l = (visivel, pronto) => ({ visivel, pronto });

test("resumo do Agente: conta só as linhas à mostra e fica verde só com tudo pronto", () => {
  const r = resumoAgente([l(true, false), l(true, true), l(true, true)]);
  assert.deepEqual([r.modo, r.texto, r.tom, r.total, r.prontos], ["resumo", "2 de 3 prontos", "warn", 3, 2]);
  const todas = resumoAgente([l(true, true), l(true, true), l(false, false)]);
  assert.deepEqual([todas.modo, todas.texto, todas.tom], ["resumo", "2 de 2 prontos", "ok"]);
  assert.equal(resumoAgente([l(true, true), l(true, false)]).texto, "1 de 2 pronto");
  assert.equal(resumoAgente([l(true, false), l(true, false)]).texto, "0 de 2 prontos");
});

test("resumo do Agente: uma linha só aparece direto; nenhuma esconde o grupo", () => {
  const uma = resumoAgente([l(false, true), l(true, true), l(false, false)]);
  assert.deepEqual([uma.modo, uma.texto, uma.tom], ["linha", "", "ok"]);
  assert.equal(resumoAgente([l(true, false)]).tom, "warn");
  assert.equal(resumoAgente([l(false, true), l(false, true)]).modo, "grupo-vazio");
  assert.equal(resumoAgente([]).modo, "grupo-vazio");
});

test("linha da lateral da página na frente", () => {
  assert.equal(linhaDaPagina("gmail"), "gmail-line");
  assert.equal(linhaDaPagina("conta-google"), "conta-google-line");
  assert.equal(linhaDaPagina("tut-whatsapp"), "tutoriais-line");
  assert.equal(linhaDaPagina("term-2"), "terminal-line");
  assert.equal(linhaDaPagina("modulo-crm"), "modulos-line");
  for (const sem of [null, "atividade", "wa-5511999999999", "vazia-1"]) assert.equal(linhaDaPagina(sem), null);
});

test("toda linha que linhaDaPagina devolve existe no index.html", () => {
  const html = ler("index.html");
  for (const id of ["tutoriais", "acervo", "conta-google", "gmail", "computador", "inspector", "modulos", "extensao", "navegador", "suporte", "auditoria", "preparar", "usuarios", "claude-global", "link-publico", "term-1"]) {
    assert.ok(html.includes(`id="${linhaDaPagina(id)}"`), `falta a linha de ${id}`);
  }
});

test("etiqueta Pro: só no produto free e só para quem não tem o acesso", () => {
  assert.equal(etiquetaPro("free", "ok"), "");
  for (const a of ["free", "expired", "unknown"]) assert.equal(etiquetaPro("free", a), "Pro");
  assert.equal(etiquetaPro("free", null), "", "licença ainda não lida: em branco, sem piscar");
  assert.equal(etiquetaPro("pro", "assinatura"), "");
});

test("linha do Navegador: abas abertas; sem nenhuma, a etiqueta do plano", () => {
  assert.equal(contagemNavegador(0, "Pro"), "Pro");
  assert.equal(contagemNavegador(0, ""), "");
  assert.equal(contagemNavegador(1, "Pro"), "1 aba");
  assert.equal(contagemNavegador(4, ""), "4 abas");
});

test("texto de exemplo da caixa segue a janela", () => {
  assert.equal(placeholderDaCaixa("local"), "Pergunte algo ou peça uma tarefa neste Mac…");
  assert.equal(placeholderDaCaixa("local", "neste Windows"), "Pergunte algo ou peça uma tarefa neste Windows…");
  assert.equal(placeholderDaCaixa("grokbot-1"), "Pergunte algo ou peça uma tarefa…");
  assert.doesNotMatch(placeholderDaCaixa("grokbot-1"), /VM|máquina|comando|Enter/);
  // Antes de a janela dizer de quem é: o mesmo texto neutro que o HTML traz.
  assert.ok(ler("index.html").includes(`placeholder="${placeholderDaCaixa("")}"`));
});

test("o grupo Agente guarda as linhas de estado, com os ids de sempre, num cartão no alto do meio que rola", () => {
  const html = ler("index.html");
  const pe = /<div class="lateral-agente">([\s\S]*?)<!-- O título "Páginas"/.exec(html);
  assert.ok(pe, ".lateral-agente existe, antes das páginas");
  assert.ok(html.indexOf('class="lateral-rola"') < html.indexOf('class="lateral-agente"'), "dentro do meio que rola");
  assert.match(pe[1], /<div class="agente-cartao">\s*<button[^>]*id="agente-resumo"/);
  const linhas = /<div id="agente-linhas"[^>]*>([\s\S]*?)\n {14}<\/div>/.exec(pe[1]);
  assert.ok(linhas, "#agente-linhas existe dentro do cartão");
  for (const id of ["wa-line", "cl-line", "ollama-line", "cl-line-btn", "ollama-line-btn"]) assert.ok(linhas[1].includes(`id="${id}"`), `${id} no grupo Agente`);
  assert.match(pe[1], /<button[^>]*id="agente-resumo"[^>]*aria-controls="agente-linhas"/);
  // As páginas ficam fora do grupo recolhível: nenhuma linha de navegação some atrás do resumo.
  assert.ok(!linhas[1].includes("acervo-line"));
  // Fora do .sidebar-foot: paintArquivadas esconde o rodapé inteiro quando não há conversa arquivada, e levaria o cartão junto.
  const rodape = /<div class="sidebar-foot">([\s\S]*?)\n {6}<\/div>/.exec(html);
  assert.ok(rodape && rodape[1].includes('id="sidebar-archived"') && !rodape[1].includes("agente-grupo"));
  // E fora de #atalhos, que recolhe com o título "Páginas".
  const atalhos = /<div id="atalhos"[^>]*>([\s\S]*?)<div id="sidebar-list"/.exec(html);
  assert.ok(atalhos && !atalhos[1].includes("agente-grupo") && atalhos[1].includes('id="tutoriais-line"'));
});

test("o título do grupo fica acima do cartão; o resumo é só a contagem", () => {
  assert.match(ler("renderer.ts"), /texto\.textContent = r\.texto;/);
  assert.match(ler("index.html"), /<div id="agente-titulo" class="sidebar-group">Agente<\/div>\s*<div class="agente-cartao">/);
  // O "Claude Code · global" vira nome e etiqueta; o texto corrido segue o mesmo (o separador só some na lateral nova).
  assert.match(ler("agente/contas-agente.ts"), /clLineText\.replaceChildren\("Claude Code", el\("span", "linha-sep", " · "\), el\("span", "linha-etiqueta", "global"\)\)/);
  assert.match(ler("style.css"), /body\.lateral-nova \.linha-sep \{ display: none; \}/);
});

test("páginas da lateral: a nova nasce aberta e tem a chave dela; a de antes nasce recolhida", () => {
  assert.equal(paginasAbertas(null, true), true);
  assert.equal(paginasAbertas("1", true), true);
  assert.equal(paginasAbertas("0", true), false);
  assert.equal(paginasAbertas(null, false), false);
  assert.equal(paginasAbertas("0", false), false);
  assert.equal(paginasAbertas("1", false), true);
  // A chave antiga não vale de escolha na lateral nova: o app a gravava sozinho ("0") a cada abertura.
  assert.notEqual(CHAVE_PAGINAS.nova, CHAVE_PAGINAS.antiga);
  assert.equal(CHAVE_PAGINAS.antiga, "atalhosAbertos");
  const fonte = ler("renderer.ts");
  // O arranque aplica a preferência sem gravá-la: padrão gravado viraria escolha.
  assert.match(fonte, /setAtalhosAbertos\(atalhosLembrado\(\), \{ lembrar: false \}\);/);
  assert.ok(!fonte.includes('localStorage.setItem("atalhosAbertos"'));
});

test("os botões só de ícone da caixa têm nome para leitor de tela", () => {
  const html = ler("index.html");
  for (const id of ["mode-btn", "claude-model-btn", "list-mode-btn", "composer-toggle", "btn-new"]) assert.match(html, new RegExp(`<button[^>]*id="${id}"[^>]*aria-label="[^"]+"`));
});

test("cada modo tem o seu ícone de traço; modo que o app não conhece (de módulo) ganha a faísca", () => {
  assert.equal(iconeDoModo("claudecode"), "message-square");
  assert.equal(iconeDoModo("agente"), "bot");
  assert.equal(iconeDoModo("ollama-local"), "cpu");
  for (const outro of ["rene", "rene-dm", "modo-de-modulo", "", "toString", "constructor"]) assert.equal(iconeDoModo(outro), "sparkles", outro);
});

test("a caixa de escrever é um cartão só: o campo em cima; embaixo, os modos à esquerda e Novo antes de Enviar", () => {
  const html = ler("index.html");
  const caixa = /<footer class="composer">([\s\S]*?)<\/footer>/.exec(html);
  assert.ok(caixa, "a caixa existe");
  const ordem = ['class="composer-caixa"', 'id="input"', 'class="composer-barra"', 'class="composer-modos"', 'id="mode-btn"', 'id="claude-model-btn"', 'id="list-mode-btn"', 'class="composer-acoes"', 'id="btn-new"', 'id="btn-send"'].map((t) => caixa[1].indexOf(t));
  assert.ok(ordem.every((i) => i >= 0), "todas as peças estão na caixa");
  assert.deepEqual(ordem, [...ordem].sort((a, b) => a - b), "na ordem em que a pessoa lê e o Tab percorre");
  // O texto dos dois botões fica num span próprio: quem troca o rótulo (Parar, "Enviando em 3") não apaga o ícone.
  for (const id of ["btn-new", "btn-send"]) assert.match(caixa[1], new RegExp(`<button[^>]*id="${id}"[^>]*>(?:(?!</button>)[\\s\\S])*<span class="rot">`));
  assert.doesNotMatch(ler("renderer.ts") + ler("conversa/ponte-chat.ts"), /sendBtn\.textContent\s*=/, "o rótulo do Enviar entra por rotular()");
  // A seta de recolher mora no fim da linha de uso, fora da caixa: recolhida a caixa, ela continua no mesmo lugar.
  assert.match(html, /<div class="ctx-row">\s*<div id="ctx-line"[^>]*><\/div>\s*<button[^>]*id="composer-toggle"/);
  assert.ok(!caixa[1].includes("composer-toggle"));
});

test("movimento sóbrio: sem brilho correndo no Enviar e no Novo, sem mascotes saltando; o retorno do clique fica", () => {
  const css = ler("style.css"), ts = ler("renderer.ts") + ler("conversa/ponte-chat.ts") + ler("inicio/inicio.ts");
  for (const fora of [/send-shine/, /new-shine/, /burst-m/, /burst-pop/, /\.shine\b/]) assert.doesNotMatch(css, fora);
  assert.doesNotMatch(ts, /"shine"|burst-m/);
  for (const fica of [/@keyframes new-press/, /#btn-send\.is-sending/, /#btn-send\.is-done/, /#btn-send\.countdown/, /prefers-reduced-motion: reduce\) \{ \.composer \.btn-new\.pressed/]) assert.match(css, fica);
});

test("a faixa de depuração é a barra de status do rodapé, no macOS e no Windows", () => {
  const css = ler("style.css");
  assert.match(css, /\.depuracao-bar \{ grid-row: 9; \}/);
  assert.doesNotMatch(css, /\.botoes-na-barra \.depuracao-bar/, "no Windows nenhuma regra a leva de volta ao topo");
  assert.match(css, /grid-template-rows: auto auto auto auto auto 1fr auto auto auto;/);
  assert.doesNotMatch(ler("index.html") + ler("renderer.ts") + ler("depuracao/faixa.ts"), /faixa no topo/);
});

test("a janela fala a língua de quem conversa: sem jargão nos textos fixos nem nos avisos da conversa", () => {
  const html = ler("index.html");
  // Fora das Configurações (onde "Avançado" e "Controle externo" guardam os termos de quem dá suporte ou programa).
  const casca = html.slice(0, html.indexOf('id="settings-dialog"')) + html.slice(html.indexOf("</dialog>", html.indexOf('id="settings-dialog"')));
  const visivel = [...casca.matchAll(/(?:title|placeholder|aria-label)="([^"]*)"|>([^<>{}]+)</g)].map((m) => m[1] ?? m[2] ?? "").join("\n");
  for (const termo of [/bypass/i, /chat puro/i, /\bbackend\b/i, /\bSSH\b/, /\bVM\b/, /\bdevices?\b/i]) assert.doesNotMatch(visivel, termo);
  // Dica de tecla só onde a linha já é de quem programa (o Terminal); o resto está na folha de atalhos.
  const comTecla = [...casca.matchAll(/<[^>]*title="[^"]*\b(?:Cmd|Ctrl)\+[^"]*"[^>]*>/g)].map((m) => m[0]).filter((t) => !t.includes('id="terminal-line"'));
  assert.deepEqual(comTecla, []);
  assert.equal(textoNovaConversa(null), "Nova conversa. O seu bot responde daqui, neste Mac.");
  assert.equal(textoNovaConversa(null, "neste Windows"), "Nova conversa. O seu bot responde daqui, neste Windows.");
  assert.equal(textoNovaConversa("box-1"), "Nova conversa com o seu bot (box-1).");
  assert.equal(`Agente${SEM_MODO}`.replace(SEM_MODO_RE, ""), "Agente");
});

test("barra do topo: os selos antes do Buscar, a conta no fim, depois de Configurações (nas duas barras)", () => {
  const html = ler("index.html");
  const pos = (id) => { const i = html.indexOf(`id="${id}"`); assert.notEqual(i, -1, `falta #${id}`); return i; };
  const ordem = ["topbar-host", "update-check-dot", "app-version", "plan-badge", "dep-badge", "btn-palette", "btn-settings", "conta-btn", "btn-topbar-hide"];
  assert.deepEqual([...ordem].sort((a, b) => pos(a) - pos(b)), ordem);
  const mini = ["mini-text", "mini-version", "mini-plan", "mini-dep", "conta-btn-mini", "btn-topbar-show"];
  assert.deepEqual([...mini].sort((a, b) => pos(a) - pos(b)), mini);
  // O menu da conta acha os dois botões pelo id (conta/conta.ts): a ordem mudou, os ids não.
  assert.match(readFileSync(new URL("../../src/renderer/conta/conta.ts", import.meta.url), "utf8"), /\["conta-btn", "conta-btn-mini"\]/);
  assert.match(ler("style.css"), /\.topbar \.topbar-host \{[^}]*font-size: var\(--t-3\)/, "o nome da máquina em 14 px");
});

test("aba: o modo numa pílula tingida da cor dele; na linha de uso o modelo é texto neutro", () => {
  const css = ler("style.css");
  const tinta = (sel) => css.match(new RegExp(`${sel} \\{[^}]*background: (hsl\\([^;]+\\)); color: (hsl\\([^;]+\\));`));
  const aba = tinta("\\.tab-model");
  assert.ok(aba !== null);
  assert.match(aba[1], /var\(--hue/); assert.match(aba[2], /var\(--hue/);
  // A linha de uso é limpa (29 dez 2026): a cor do modo fica só aqui na aba, e lá o modelo não tem pílula nem matiz.
  assert.equal(tinta("\\.ctx-line \\.seg-model"), null);
  assert.doesNotMatch(css.split("\n").filter((l) => l.includes(".ctx-line")).join("\n"), /--hue/);
  const renderer = ler("renderer.ts");
  assert.match(renderer, /el\("span", "tab-model", model\); modelEl\.style\.setProperty\("--hue", String\(matizDoModelo\(model\)\)\)/, "nasce com a cor do modo");
  assert.match(renderer, /t\.modelEl\.textContent = rotuloDoModelo\(t\.model, account\?\.providers \?\? null\); t\.modelEl\.style\.setProperty\("--hue", String\(matizDoModelo\(t\.model\)\)\)/, "trocou o modo, troca a cor");
  // O modo gravação e a vista simples seguem achando a aba de conversa por .tab-model.
  assert.match(css, /body\.gravando \.tab:has\(\.tab-model\) \.tab-title/);
});

test("conversa vazia: o aviso de abertura em partes, centrado só enquanto é a única coisa na conversa", () => {
  assert.deepEqual(partesNovaConversa("box-1"), { frase: "Nova conversa com o seu bot", bot: "box-1" });
  assert.deepEqual(partesNovaConversa(null), { frase: "Nova conversa. O seu bot responde daqui, neste Mac.", bot: null });
  assert.deepEqual(partesNovaConversa(null, "neste Windows"), { frase: "Nova conversa. O seu bot responde daqui, neste Windows.", bot: null }, "sem bot, sem etiqueta");
  for (const [bot, neste] of [["box-1", undefined], [null, undefined], [null, "neste Windows"]]) {
    const p = partesNovaConversa(bot, neste);
    assert.equal(textoNovaConversa(bot, neste), p.bot === null ? p.frase : `${p.frase} (${p.bot}).`, "o texto corrido sai das mesmas partes");
  }
  const css = ler("style.css"), renderer = ler("renderer.ts");
  assert.match(css, /\.messages:has\(> \.notice-nova:only-child\) \{ justify-content: center; \}/);
  assert.match(css, /\.notice-nova-ic \{ display: none; \}/, "com mensagens, o ícone some e o aviso é a linha discreta");
  assert.match(css, /\.notice-nova:only-child \.notice-nova-ic \{ display: grid;/);
  assert.match(renderer, /addNoticeNova\(tab, partesNovaConversa\(host === "local" \? null : hostLabel\(host\), nesteComputador\(\)\)\)/);
  assert.match(renderer, /el\("code", undefined, partes\.bot\)/, "o nome do bot entra como texto, numa etiqueta");
  assert.match(ler("lib/icones.ts"), /"message-square-more":/);
});

test("grupo de estado da lateral: \"Agente\" no meu-bot, \"Claude Code\" no app da ponte local, e a dica só cita o que o app tem", () => {
  // O meu-bot: tudo como sempre (o texto que estava fixo no index.html).
  const comum = grupoAgente({ whatsapp: true, modoGratis: true, ponte: false });
  assert.deepEqual(comum, { titulo: "Agente", dica: "Mostrar ou recolher o que o seu bot usa: WhatsApp, Claude Code e modo grátis" });
  const html = ler("index.html");
  assert.ok(html.includes(`<div id="agente-titulo" class="sidebar-group">${comum.titulo}</div>`), "o título do HTML é o do meu-bot");
  assert.ok(html.includes(`id="agente-resumo" class="wa-line agente-resumo" aria-expanded="false" aria-controls="agente-linhas" title="${comum.dica}"`), "a dica do HTML é a do meu-bot");
  // Claude Code Compartilhado: sem WhatsApp, sem modo grátis, com a ponte.
  const comp = grupoAgente({ whatsapp: false, modoGratis: false, ponte: true });
  assert.deepEqual(comp, { titulo: "Claude Code", dica: "Mostrar ou recolher o que este app usa: Claude Code e este computador" });
  assert.doesNotMatch(comp.dica, /WhatsApp|grátis|bot/);
  // Derivado sem a ponte segue "Agente", citando só o que tem.
  assert.deepEqual(grupoAgente({ whatsapp: false, modoGratis: false, ponte: false }), { titulo: "Agente", dica: "Mostrar ou recolher o que o seu bot usa: Claude Code" });
  assert.equal(grupoAgente({ whatsapp: false, modoGratis: true, ponte: true }).dica, "Mostrar ou recolher o que este app usa: Claude Code, modo grátis e este computador");
  // O resumo "N de N prontos" não conta a linha que a ficha tirou (display: none pelo data-sem-pagina, mesmo sem `hidden`).
  const r = ler("renderer.ts");
  assert.match(r, /visivel: l !== null && !l\.hidden && !l\.hasAttribute\("data-sem-pagina"\)/);
  assert.match(r, /grupoAgente\(\{ whatsapp: temWhatsapp\(caps\.semPaginas\), modoGratis: temModoGratis\(caps\.semPaginas\), ponte: caps\.ponteLocalPedida \}\)/);
  // No Compartilhado sobram duas linhas: a conta do Claude e "Este computador".
  assert.equal(resumoAgente([l(false, false), l(true, true), l(false, false), l(true, false)]).texto, "1 de 2 pronto");
  assert.equal(resumoAgente([l(false, false), l(true, true), l(false, false), l(true, true)]).texto, "2 de 2 prontos");
});
