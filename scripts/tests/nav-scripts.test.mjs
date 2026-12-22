import { test } from "node:test";
import assert from "node:assert/strict";
import { DESCREVER_FOCO_SCRIPT, MARCAR_SCRIPT, READ_SCRIPT, alvoDeClique, clicarScript, cliqueDireitoScript, alvoDeDigitacao, codigoDaTecla, comErro, descreverPontoScript, digitarValorScript, readScript, valorOuErro } from "../../dist/main/navegador/nav-scripts.js";

test("leitura: a do Navegador lê a página inteira; a da interface do app pula webviews e terminais", () => {
  assert.equal(READ_SCRIPT, readScript());
  assert.ok(!READ_SCRIPT.includes("closest("), "o Navegador não pula nada");
  const ui = readScript("webview, .xterm");
  assert.ok(ui.includes('if (e.closest("webview, .xterm")) continue;'));
  // O resto do script é o mesmo: uma cópia só para os dois serviços.
  assert.equal(ui.replace('\n    if (e.closest("webview, .xterm")) continue;', ""), READ_SCRIPT);
  // Os dois são expressões JavaScript válidas (uma aspa errada no seletor quebraria só em uso).
  for (const s of [READ_SCRIPT, ui]) assert.doesNotThrow(() => new Function(`return ${s}`));
});

test("alvo do clique: número, seletor ou texto; sem nenhum, recusa", () => {
  assert.match(alvoDeClique({ n: 4 }), /__meuBotEls \|\| \[\]\)\[3\]/);
  assert.match(alvoDeClique({ seletor: "#btn-settings" }), /querySelector\("#btn-settings"\)/);
  // O texto entra como string JSON: aspas no rótulo não fecham o script.
  assert.ok(alvoDeClique({ texto: 'diz "oi"' }).includes(JSON.stringify('diz "oi"')));
  assert.throws(() => alvoDeClique({}), /diga n/);
});

test("alvo da digitação: sem n nem seletor, o campo em foco", () => {
  assert.equal(alvoDeDigitacao({}), "document.activeElement");
  assert.match(alvoDeDigitacao({ n: 1 }), /\[0\]/);
});

test("teclas: nomes conhecidos, um caractere, e recusa do resto", () => {
  assert.equal(codigoDaTecla("enter"), "Return");
  assert.equal(codigoDaTecla("ESC"), "Escape");
  assert.equal(codigoDaTecla("k"), "k");
  assert.throws(() => codigoDaTecla("ctrl+c"), /tecla:/);
  assert.throws(() => codigoDaTecla(undefined), /tecla:/);
});

test("digitar na interface do app: o valor entra como JSON e o campo avisa com input e change", () => {
  const s = digitarValorScript("document.activeElement", 'senha "com" aspas\n');
  assert.ok(s.includes(JSON.stringify('senha "com" aspas\n')), "aspas e quebra de linha não fecham o script");
  assert.match(s, /new Event\("input"/); assert.match(s, /new Event\("change"/);
  assert.doesNotThrow(() => new Function(`return ${s}`));
});

test("marcas: com um <dialog> aberto vão dentro dele (a camada de cima cobre qualquer z-index)", () => {
  assert.match(MARCAR_SCRIPT, /dialog\[open\]/);
  assert.doesNotThrow(() => new Function(`return ${MARCAR_SCRIPT}`));
});

test("erro lançado na página chega com a mensagem dele, não como 'Script failed to execute'", () => {
  const rodar = (script) => new Function(`return ${comErro(script)}`)();
  assert.equal(valorOuErro(rodar("1 + 1")), 2);
  assert.equal(valorOuErro(rodar("undefined")), undefined);
  assert.throws(() => valorOuErro(rodar('(() => { throw new Error("nada com o seletor"); })()')), /nada com o seletor/);
  assert.throws(() => valorOuErro(rodar('(() => { throw "texto solto"; })()')), /texto solto/);
});

test("leitura: campo de senha diz que está preenchido, sem o valor", () => {
  // O trecho roda de verdade, com um documento de mentira: um campo de texto e um de senha.
  const campo = (type, value) => ({
    tagName: "INPUT", value, href: "", labels: null, innerText: "",
    getAttribute: (a) => (a === "type" ? type : a === "aria-label" ? "campo " + type : null),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
    contains: () => false, closest: () => null,
  });
  const els = [campo("text", "visível"), campo("password", "sk-segredo-123"), campo("PASSWORD", "outro-segredo")];
  const document = { querySelectorAll: () => els, elementFromPoint: () => null, body: { innerText: "" }, title: "t" };
  const window = {};
  const lido = new Function("document", "window", "getComputedStyle", "innerWidth", "innerHeight", "location", `return ${READ_SCRIPT}`)(
    document, window, () => ({ visibility: "visible", display: "block" }), 100, 100, { href: "app://x" });
  assert.equal(lido.elements.length, 3);
  assert.match(lido.elements[0], /\(valor: visível\)/);
  assert.match(lido.elements[1], /\(valor: •••\)/);
  assert.match(lido.elements[2], /\(valor: •••\)/);
  assert.ok(!JSON.stringify(lido).includes("segredo"), "o valor da senha não sai na leitura");
});

test("clique: devolve o ponto clicado (centro do elemento, em pixels da página) para quem grava a tela", () => {
  const corpo = clicarScript("document.body");
  const e = { scrollIntoView() {}, getBoundingClientRect: () => ({ left: 10, top: 20, width: 100, height: 40 }), click() { this.clicou = true; } };
  const ponto = new Function("document", "innerWidth", "innerHeight", `return ${corpo};`)({ body: e }, 640, 829);
  assert.deepEqual(ponto, { x: 60, y: 40, vw: 640, vh: 829 });
  assert.equal(e.clicou, true);
});

test("clique direito: também devolve o ponto, e o menu recebe as coordenadas dele", () => {
  let ev = null;
  const e = { scrollIntoView() {}, getBoundingClientRect: () => ({ left: 0, top: 100, width: 50, height: 20 }), dispatchEvent(x) { ev = x; } };
  globalThis.MouseEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  const ponto = new Function("document", "innerWidth", "innerHeight", `return ${cliqueDireitoScript("document.body")};`)({ body: e }, 640, 829);
  delete globalThis.MouseEvent;
  assert.deepEqual(ponto, { x: 25, y: 110, vw: 640, vh: 829 });
  assert.equal(ev.type, "contextmenu"); assert.equal(ev.button, 2); assert.equal(ev.clientX, 25); assert.equal(ev.clientY, 110);
});

test("clique por texto: só acerta o que está na tela; homônimo escondido vira erro que diz o que há", () => {
  const bot = (txt, largura) => ({ innerText: txt, value: "", getAttribute: () => null, getBoundingClientRect: () => ({ width: largura, height: largura ? 20 : 0 }) });
  const achar = (els) => new Function("document", `return ${alvoDeClique({ texto: "Buscar" })}`)({ querySelectorAll: () => els });
  const escondido = bot("Buscar", 0), visivel = bot("Buscar", 80), outro = bot("Configurações", 80);
  // O escondido vem antes no documento (a barra recolhida): antes era ele que levava o clique.
  assert.equal(achar([escondido, visivel, outro]), visivel);
  assert.throws(() => achar([escondido, outro]), /"Buscar" existe, mas está escondido agora; na tela: "Configurações"/);
  assert.throws(() => achar([outro]), /nenhum botão\/link com o texto "Buscar"; na tela: "Configurações"/);
  assert.throws(() => achar([]), /nenhum botão na tela/);
  // "contém" continua valendo, e espaços a mais no rótulo não atrapalham.
  assert.equal(achar([bot("  Buscar   conversas ", 50)]).innerText, "  Buscar   conversas ");
});

test("clique por texto: item da paleta (role=option) também é clicável", () => {
  let seletor = "";
  const item = { innerText: "ação Tour do meu-bot (rever onboarding) começa agora nesta janela", value: "", getAttribute: () => null, getBoundingClientRect: () => ({ width: 300, height: 30 }) };
  const e = new Function("document", `return ${alvoDeClique({ texto: "Tour do meu-bot (rever onboarding)" })}`)({ querySelectorAll: (s) => { seletor = s; return [item]; } });
  assert.equal(e, item);
  assert.match(seletor, /\[role=option\]/, "a busca inclui os itens de lista que agem no clique");
});

test("ajuda da pessoa: descrever o clicado e o campo em foco sem ler conteúdo digitado", () => {
  const ponto = descreverPontoScript(300.5, 140);
  // Expressões JavaScript válidas, com o ponto como número (nada de texto do evento dentro do script).
  for (const s of [ponto, DESCREVER_FOCO_SCRIPT]) assert.doesNotThrow(() => new Function(`return ${s}`));
  assert.ok(ponto.includes("document.elementFromPoint(300.5, 140)"));
  assert.ok(descreverPontoScript(Number.NaN, undefined).includes("elementFromPoint(0, 0)"));
  assert.ok(DESCREVER_FOCO_SCRIPT.includes("document.activeElement"));
  // Campo de senha volta só como { senha: true }, e o valor de um campo nunca é o nome dele: `value` só para botão (input).
  assert.ok(ponto.includes('type === "password") return { senha: true }'));
  assert.ok(ponto.includes('kind === "campo" || kind === "seleção" ? e.getAttribute("name")'));
  // O número é o da última leitura do agente, e o seletor só vale se achar exatamente esse elemento.
  assert.ok(ponto.includes("(window.__meuBotEls || []).indexOf(e) + 1"));
  assert.ok(ponto.includes("l.length === 1 && l[0] === e"));
});
