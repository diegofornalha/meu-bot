// A conversa muda o tema (módulo Tema pelo chat): o bloco ```tema da resposta, que o processo principal aplica quando
// fecha; a nota que conta ao agente o tema em uso; e o cartão que o bloco vira na conversa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const T = require("../../dist/shared/tema.js");
const C = require("../../dist/main/tema/tema-core.js");
const B = await import("../../dist/renderer/lib/tema-bloco-core.js");
const ler = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

const F = "```";
const ROSA = { nome: "Rosa claro", destaque: "#d6336c", fundo: "#fff5f8", texto: "#2b1a21", lateral: "#fde7ef", contraste: 0.5, fonte: "padrao" };
const OFERTA = { rotulo: "Tema pelo chat", centavos: 9700, slug: "tema-pelo-chat" };
const bloco = (json, rotulo = "tema") => `${F}${rotulo}\n${json}\n${F}`;
const g = (o = {}) => ({ ...C.SEM_TEMA, ...o });
const estado = (o = {}) => ({ liberado: true, ligado: true, incluido: false, pelaMaquina: false, logado: true, aVenda: null, tema: null, escolhido: false, suspenso: false, desfazer: null, escuro: false, ...o });

test("o bloco só conta depois de fechar: a resposta chega aos pedaços, e nenhum pedaço antes da cerca final muda o tema", () => {
  const json = '{"destaque":"#d6336c"}';
  const inteiro = `Aqui está:\n\n${F}tema\n${json}\n${F}\n\nMudei o destaque.`;
  const fechou = inteiro.indexOf(`\n${F}\n\nMudei`) + 1 + F.length;
  for (let i = 0; i <= inteiro.length; i++) assert.deepEqual(T.blocosDeTema(inteiro.slice(0, i)), i >= fechou ? [json] : [], `até a letra ${i}`);
  // A cerca que fecha na última linha, sem a quebra depois, já conta: é assim que o último pedaço chega.
  assert.deepEqual(T.blocosDeTema(`${F}tema\n${json}\n${F}`), [json]);
  assert.deepEqual(T.blocosDeTema(""), []);
});

test("só o bloco tema, na ordem; outra linguagem e exemplo dentro de uma cerca maior são código, não pedido", () => {
  const a = '{"destaque":"#111111"}', b = '{"fundo":"#222222"}';
  assert.deepEqual(T.blocosDeTema(`${bloco(a)}\n\ntexto\n\n${bloco('{"x":1}', "json")}\n\n${bloco(b)}`), [a, b]);
  // O rótulo como o agente escrever: maiúscula, espaço sobrando, recuo de item de lista, fim de linha do Windows, til.
  assert.deepEqual(T.blocosDeTema(`${F}Tema \n${a}\n${F}`), [a]);
  assert.deepEqual(T.blocosDeTema(`  ${F}tema\r\n${a}\r\n  ${F}\r\n`), [a]);
  assert.deepEqual(T.blocosDeTema(`~~~tema\n${a}\n~~~`), [a]);
  assert.deepEqual(T.blocosDeTema(bloco(a, "tema claro")), [], "rótulo com mais de uma palavra não é o bloco do tema");
  // "Para mudar o tema, o formato é este": o exemplo vem dentro de uma cerca de quatro crases.
  const exemplo = `${F}\`markdown\n${bloco(a)}\n${F}\``;
  assert.deepEqual(T.blocosDeTema(exemplo), []);
  assert.deepEqual(T.blocosDeTema(`${exemplo}\n\n${bloco(b)}`), [b]);
  // Cerca de três com outro rótulo: a linha ```tema lá dentro é conteúdo, e a primeira cerca nua fecha a de fora.
  assert.deepEqual(T.blocosDeTema(`${F}markdown\n${F}tema\n${a}\n${F}\n`), []);
  // Só fecha a cerca do mesmo sinal e com pelo menos o mesmo tamanho; a menor fica dentro do bloco.
  assert.deepEqual(T.blocosDeTema(`${F}\`tema\n${a}\n${F}\n${F}\``), [`${a}\n${F}`]);
  assert.deepEqual(T.blocosDeTema(`${F}tema\n${a}\n~~~\n${F}`), [`${a}\n~~~`]);
});

test("o pedido de um bloco: o tema inteiro, só o que muda, a volta ao tema do app e o que veio errado", () => {
  assert.deepEqual(T.pedidoDoTexto(T.textoDoTema(ROSA)), { acao: "usar", parcial: ROSA, erros: [] });
  assert.deepEqual(T.pedidoDoTexto('{"destaque":"#D6336C","contraste":0.756}'), { acao: "usar", parcial: { destaque: "#d6336c", contraste: 0.76 }, erros: [] });
  assert.deepEqual(T.pedidoDoTexto('{"padrao":true}'), { acao: "padrao" });
  // Com a cerca em volta (o que a pessoa copia da conversa e cola em "Colar tema") dá no mesmo.
  assert.deepEqual(T.pedidoDoTexto(bloco('{"fonte":"mono"}')), { acao: "usar", parcial: { fonte: "mono" }, erros: [] });
  // O que veio certo vale; o resto é dito.
  const misto = T.pedidoDoTexto('{"destaque":"#d6336c","fundo":"azul"}');
  assert.deepEqual([misto.acao, misto.parcial, misto.erros], ["usar", { destaque: "#d6336c" }, ["fundo: use uma cor no formato #rrggbb"]]);
  for (const ruim of ["{quebrado", "[1,2]", '"rosa"', '{"cor":"rosa"}', '{"destaque":"rosa"}', ""]) {
    const p = T.pedidoDoTexto(ruim);
    assert.equal(p.acao, "nada", ruim); assert.ok(Array.isArray(p.erros), ruim);
  }
});

test("o app aplica um bloco por resposta: o primeiro fechado que peça alguma coisa", () => {
  assert.equal(T.primeiroPedido("Posso deixar rosa, se quiser."), null);
  assert.equal(T.primeiroPedido(`${F}tema\n{"destaque":"#d6336c"}`), null, "ainda chegando");
  // Duas opções na mesma resposta: entra a primeira, e a outra fica na conversa com o "Usar".
  assert.deepEqual(T.primeiroPedido(`${bloco('{"destaque":"#d6336c"}')}\n\nOu este:\n\n${bloco('{"destaque":"#2f9e44"}')}`), { acao: "usar", parcial: { destaque: "#d6336c" }, erros: [] });
  // Bloco que não se lê não gasta a vez.
  assert.deepEqual(T.primeiroPedido(`${bloco("{quebrado")}\n\n${bloco('{"padrao":true}')}`), { acao: "padrao" });
  assert.equal(T.primeiroPedido(bloco('{"cor":"rosa"}')), null);
  assert.equal(T.primeiroPedido(bloco('{"destaque":"#d6336c"}', "json")), null, "tema num bloco json é só código");
});

test("a nota conta ao agente o tema que a pessoa está vendo e o formato que o app lê", () => {
  const nota = C.notaDoTema(g({ tema: ROSA, ligado: true }), false, "deixe um pouco mais escuro", []);
  assert.match(nota, /^\[Nota do app meu-bot, não é fala do usuário: Tema do app agora: /);
  assert.ok(nota.includes(`Tema do app agora: ${T.textoDoTema(ROSA)}.`));
  assert.ok(nota.includes('{"padrao":true}')); assert.ok(nota.endsWith("]"));
  // O exemplo que a nota ensina é um bloco que o próprio app lê sem erro.
  const exemplo = T.primeiroPedido(nota);
  assert.equal(exemplo.acao, "usar"); assert.deepEqual(exemplo.erros, []); assert.ok(Object.keys(exemplo.parcial).length >= 4);
  // Sem tema em uso: o do próprio app, no claro ou no escuro, que é de onde "deixe o destaque rosa" parte.
  for (const escuro of [false, true]) {
    const doApp = C.notaDoTema(C.SEM_TEMA, escuro, "oi", []);
    assert.ok(doApp.includes(`o do próprio meu-bot, no ${escuro ? "escuro" : "claro"}: `), doApp);
    assert.ok(doApp.includes(`"fundo":"${T.temaInicial(escuro).fundo}"`)); assert.ok(!doApp.includes("guardado"));
  }
  // Guardado mas fora de uso, por escolha ou porque o adicional deixou de valer: a tela mostra o tema do app.
  for (const fora of [g({ tema: ROSA }), g({ tema: ROSA, ligado: true, suspenso: true })]) {
    const n = C.notaDoTema(fora, false, "oi", []);
    assert.ok(n.includes("o do próprio meu-bot, no claro: ")); assert.ok(n.includes(`A pessoa tem um tema guardado, fora de uso: ${T.textoDoTema(ROSA)}.`));
  }
});

test("a nota só vai quando o tema mudou desde a última que o modelo ainda vê", () => {
  const emUso = g({ tema: ROSA, ligado: true });
  const nota = C.notaDoTema(emUso, false, "oi", []);
  const historico = [{ role: "user", content: "oi", note: nota }, { role: "assistant", content: "olá" }];
  assert.equal(C.notaDoTema(emUso, false, "e agora?", historico), undefined);
  // Na mesma mensagem de outra nota (o trecho trazido do WhatsApp, a troca de modelo).
  assert.equal(C.notaDoTema(emUso, false, "e agora?", [{ note: `Trecho do WhatsApp…\n\n${nota}` }]), undefined);
  // A pessoa mexeu em Configurações: a mensagem seguinte leva o valor novo, e "mais escuro" parte dele.
  const mexido = C.comMudanca(emUso, { contraste: 0.8 }, false);
  const nova = C.notaDoTema(mexido, false, "um pouco mais escuro", historico);
  assert.ok(nova.includes('"contraste":0.8'));
  // Voltou ao que uma nota antiga dizia: o que conta é a última, não qualquer uma.
  assert.equal(C.notaDoTema(emUso, false, "oi", [...historico, { role: "user", content: "x", note: nova }]), nota);
  assert.equal(C.notaDoTema(mexido, false, "oi", [...historico, { role: "user", content: "x", note: nova }]), undefined);
  // O claro e o escuro do app são temas diferentes para o agente.
  const claro = C.notaDoTema(C.SEM_TEMA, false, "oi", []);
  assert.equal(C.notaDoTema(C.SEM_TEMA, false, "oi", [{ note: claro }]), undefined);
  assert.equal(typeof C.notaDoTema(C.SEM_TEMA, true, "oi", [{ note: claro }]), "string");
  // O agente pôs outro tema e a pessoa desfez no cartão: a tela voltou ao que a última nota dizia, mas o agente conta
  // com o tema dele. A nota vai de novo, e depois dela (resposta sem tema) para outra vez.
  const comTema = [...historico, { role: "user", content: "mais escuro" }, { role: "assistant", content: `${bloco('{"nome":"Rosa médio","fundo":"#fbdde7"}')}\n\nEscureci.` }];
  assert.equal(C.notaDoTema(emUso, false, "um pouco mais claro", comTema), nota);
  assert.equal(C.notaDoTema(emUso, false, "obrigado", [...comTema, { role: "user", content: "um pouco mais claro", note: nota }, { role: "assistant", content: "Pronto." }]), undefined);
  // Exemplo de bloco dentro de uma cerca maior é código, não tema posto: não acorda a nota. Fala da pessoa também não.
  const soExemplo = [...historico, { role: "assistant", content: `${F}${F}md\n${bloco("{}")}\n${F}${F}` }, { role: "user", content: bloco('{"fundo":"#000000"}') }];
  assert.equal(C.notaDoTema(emUso, false, "e agora?", soExemplo), undefined);
  // Mensagem sem nota no histórico não atrapalha, e comando do agente chega limpo.
  assert.equal(C.notaDoTema(emUso, false, "oi", [{ role: "user", content: "sem nota" }, ...historico]), undefined);
  for (const comando of ["/compact", "  /clear"]) assert.equal(C.notaDoTema(emUso, false, comando, []), undefined, comando);
});

test("o turno leva a nota e ouve a resposta, pelo mesmo portão das Configurações", () => {
  const backend = ler("src/main/maquina/backend.ts"), adicional = ler("src/main/tema/tema-adicional.ts");
  // A nota olha só o histórico que o modelo ainda vê: depois do resumo, ela vai de novo.
  assert.ok(backend.includes("notaDoTemaPara(host, userText, conv.backendMessages.slice(conv.summary?.coveredUntil ?? 0))"));
  assert.ok(backend.indexOf("notaDoTemaPara(host") < backend.indexOf("conv.backendMessages.push(userMsg)"), "a mensagem que está saindo não entra no histórico da nota");
  // Ao vivo (só nos pedaços que trazem uma cerca, e nunca numa conversa fechada) e no fim, para a resposta que não veio aos pedaços.
  assert.match(backend, /const temaDaResposta = ouvirTema\(host\);/);
  assert.match(backend, /if \(cancelled\(\)\) return;\s+out\.send\("chat:delta", \{ conversationId, text: delta \}\);\s+if \(delta\.includes\("`"\)\) temaDaResposta\(partial\);/);
  assert.match(backend, /if \(cancelled\(\)\) return null;[\s\S]{0,700}?temaDaResposta\(text\);/);
  // Sem o adicional ou com o módulo desligado, o agente nem fica sabendo do bloco, e um bloco na resposta não muda nada.
  assert.match(adicional, /export function notaDoTemaPara\([^)]*\): string \| undefined \{\s+if \(!temTema\(caps\(\)\) \|\| !isTemaHost\(host\) \|\| \(lidos\.get\(host\)\?\.origem \?\? null\) === null\) return undefined;/);
  assert.match(adicional, /async function aplicarDoChat\([^)]*\): Promise<void> \{\s+try \{\s+await exigir\(host\);/);
  // Um por resposta: aplicado o primeiro, os seguintes ficam para o "Usar" do cartão.
  assert.match(adicional, /const pedido = primeiroPedido\(texto\);\s+if \(pedido === null\) return;\s+feito = true;\s+void aplicarDoChat\(host, pedido\);/);
});

test("o cartão do bloco: em uso com Desfazer, tema antigo com Usar e Aplicando enquanto o app aplica", () => {
  const p = T.pedidoDoTexto(T.textoDoTema(ROSA));
  // A conversa acabou de aplicar: em uso, e o Desfazer volta ao tema do app.
  const emUso = B.vistaDoBloco(estado({ tema: ROSA, escolhido: true, desfazer: { tema: null } }), p);
  assert.deepEqual([emUso.titulo, emUso.selo, emUso.acao, emUso.recado], ["Rosa claro", { texto: "Em uso", classe: "pill-on" }, "desfazer", ""]);
  assert.deepEqual(emUso.tema, ROSA);
  assert.equal(emUso.resumo, "Destaque, fundo, texto, barra lateral, contraste em 50% e fonte padrão");
  // Nada a desfazer (o app foi reaberto): segue em uso, sem botão.
  assert.equal(B.vistaDoBloco(estado({ tema: ROSA, escolhido: true }), p).acao, null);
  // Depois de um ajuste à mão em outro campo, o Desfazer voltaria o ajuste, não este bloco: sem botão.
  const soDestaque = { acao: "usar", parcial: { destaque: ROSA.destaque }, erros: [] };
  assert.equal(B.vistaDoBloco(estado({ tema: { ...ROSA, fundo: "#ffffff" }, escolhido: true, desfazer: { tema: ROSA } }), soDestaque).acao, null);
  // Outro tema na tela: o bloco antigo oferece Usar, com a prévia de como o app ficaria (só o campo dele muda).
  const antigo = B.vistaDoBloco(estado({ tema: { ...ROSA, destaque: "#2f9e44" }, escolhido: true, desfazer: { tema: ROSA } }), soDestaque);
  assert.deepEqual([antigo.selo, antigo.acao, antigo.titulo, antigo.resumo], [null, "usar", "Ajuste no tema", "Destaque"]);
  assert.deepEqual(antigo.tema, ROSA);
  // Com o tema do app na tela, a prévia parte dele (claro ou escuro).
  assert.deepEqual(B.vistaDoBloco(estado({ escuro: true }), soDestaque).tema, { ...T.temaInicial(true), destaque: ROSA.destaque });
  // O tema guardado e fora de uso não é o que a pessoa vê: não conta como em uso.
  assert.equal(B.vistaDoBloco(estado({ tema: ROSA }), p).selo, null);
  assert.equal(B.vistaDoBloco(estado({ tema: ROSA, escolhido: true, suspenso: true }), p).selo, null);
  // A resposta ainda chegando e o app aplicando: sem botão, para ninguém clicar em Usar por cima.
  const esperando = B.vistaDoBloco(estado(), p, true);
  assert.deepEqual([esperando.selo, esperando.acao], [{ texto: "Aplicando…", classe: "" }, null]);
  // Passou a espera sem entrar em uso, ou é um bloco de resposta antiga: Usar.
  assert.equal(B.vistaDoBloco(estado(), p, false).acao, "usar");
  // Entrou em uso com a resposta ainda chegando: já mostra Em uso.
  assert.deepEqual(B.vistaDoBloco(estado({ tema: ROSA, escolhido: true, desfazer: { tema: null } }), p, true).selo, { texto: "Em uso", classe: "pill-on" });
});

test("o cartão do bloco sem o adicional ou sem o módulo, a volta ao tema do app e o bloco que não se lê", () => {
  const p = T.pedidoDoTexto(T.textoDoTema(ROSA)), padrao = { acao: "padrao" };
  const semModulo = B.vistaDoBloco(estado({ ligado: false }), p, true);
  assert.deepEqual([semModulo.acao, semModulo.selo, semModulo.recado], ["modulos", null, "Para usar este tema, ligue o módulo Tema pelo chat nesta máquina."]);
  const semAdicional = B.vistaDoBloco(estado({ liberado: false, aVenda: OFERTA }), p);
  assert.deepEqual([semAdicional.acao, semAdicional.recado], ["modulos", "Para usar este tema, falta o adicional Tema pelo chat."]);
  // Voltar ao tema do app vale sempre, mesmo com o módulo desligado.
  const volta = B.vistaDoBloco(estado({ ligado: false, tema: ROSA, escolhido: true }), padrao);
  assert.deepEqual([volta.titulo, volta.resumo, volta.tema, volta.selo, volta.acao, volta.recado], ["Tema padrão do app", "As cores e a fonte do próprio meu-bot", null, null, "usar", ""]);
  // Já no tema do app: em uso; e o Desfazer devolve o tema da pessoa, se ela ainda pode usá-lo.
  assert.deepEqual([B.vistaDoBloco(estado(), padrao).selo?.texto, B.vistaDoBloco(estado(), padrao).acao], ["Em uso", null]);
  assert.equal(B.vistaDoBloco(estado({ tema: ROSA, desfazer: { tema: ROSA } }), padrao).acao, "desfazer");
  assert.equal(B.vistaDoBloco(estado({ ligado: false, tema: ROSA, desfazer: { tema: ROSA } }), padrao).acao, null);
  // O que ficou de fora é dito, e o que veio certo vale.
  const comErro = B.vistaDoBloco(estado(), T.pedidoDoTexto('{"destaque":"#d6336c","fundo":"azul"}'));
  assert.deepEqual([comErro.acao, comErro.recado], ["usar", "Ficou de fora: fundo: use uma cor no formato #rrggbb."]);
  // Em uso com uma cor que não se lia: o cartão conta o que o app ajustou, como as Configurações.
  const ilegivel = { ...ROSA, texto: "#fff0f5" };
  const ajustado = B.vistaDoBloco(estado({ tema: ilegivel, escolhido: true }), T.pedidoDoTexto(T.textoDoTema(ilegivel)));
  assert.notEqual(ajustado.recado, ""); assert.equal(ajustado.recado, T.fraseDosAjustes(T.derivarTema(ilegivel).ajustes));
  // Bloco que não se lê: diz o motivo, sem botão.
  const ruim = B.vistaDoBloco(estado(), T.pedidoDoTexto('{"destaque":"rosa"}'));
  assert.deepEqual([ruim.titulo, ruim.acao, ruim.tema, ruim.selo], ["O app não entendeu este tema", null, null, null]);
  assert.equal(ruim.recado, "Motivo: destaque: use uma cor no formato #rrggbb. Peça ao agente para tentar de novo.");
  // Sem o adicional e fora de venda não há o que oferecer: o bloco continua código.
  assert.deepEqual([estado(), estado({ liberado: false, aVenda: OFERTA }), estado({ liberado: false }), estado({ liberado: false, tema: ROSA })].map((e) => B.blocoViraCartao(e)), [true, true, false, false]);
});

test("na tela: o cartão nasce onde a resposta é desenhada, só no bloco fechado, e Pedir na conversa não apaga o rascunho", () => {
  const janela = ler("src/renderer/renderer.ts"), lateral = ler("src/renderer/conversa/lateral.ts"), ponte = ler("src/renderer/conversa/ponte-chat.ts");
  const tela = ler("src/renderer/configuracoes/tema-personalizado.ts"), cartao = ler("src/renderer/conversa/tema-bloco.ts");
  assert.match(janela, /body\.replaceChildren\(pronto\);\s+desenharTemas\(body\);/);
  assert.ok(lateral.includes("desenharTemas(corpo)"));
  assert.ok(cartao.includes(`'.code-block[data-inteiro][data-lang="tema"]'`));
  assert.match(cartao, /if \(c === undefined\) \{ if \(!blocoViraCartao\(e\)\) continue; c = montar\(bloco\);/);
  // O cartão muda o tema pelos mesmos canais das Configurações: quem decide é o processo principal.
  assert.match(tela, /export const usarPedido = [^\n]*window\.meuBot\.temaUsar\(false\) : window\.meuBot\.temaDefinir\(\{ parcial: p\.parcial \}\)/);
  assert.match(tela, /export const desfazerTema = [^\n]*window\.meuBot\.temaDesfazer\(\)/);
  assert.ok(ponte.includes('if (!manterRascunho || ctx.inputEl.value.trim() === "") ctx.inputEl.value = message;'));
  assert.match(tela, /botao\("Pedir na conversa", "btn-ghost", \(\) => \{\s+ctx\.dialog\.close\(\);\s+void preencherChat\("Mude o tema do app: ", "[^"]+", true\);/);
  // O estilo do cartão existe, e no Duo fechado o botão desce com a altura de toque.
  const css = ler("src/renderer/style.css");
  for (const classe of [".tema-bloco", ".tema-cartao", ".tema-previa"]) assert.ok(css.includes(`${classe} {`), classe);
  assert.ok(css.includes("body.duo-fechado .tema-cartao .btn { flex: 1 0 100%; min-height: var(--h-3); }"));
});
