import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AVISO_DO_CUSTO, FOLGA_DO_DUPLO_CLIQUE_MS, cliqueForaFecha, dataCompleta, linhasDoCartao, pontoDoMenuDoCartao, sessaoCurta, tempoRelativo } from "../../dist/renderer/lib/cartao-conversa-core.js";

const ler = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const agora = new Date(2026, 11, 29, 15, 0, 0);
const ha = (ms) => new Date(agora.getTime() - ms).toISOString();
const MIN = 60_000, HORA = 60 * MIN, DIA = 24 * HORA;
const conversa = (extra = {}) => ({ id: "c1", model: "agente", host: "colima", messages: [], createdAt: ha(26 * MIN), updatedAt: ha(26 * MIN), order: 0, archived: false, openAsTab: true, ...extra });
const chaves = (linhas) => linhas.map((l) => l.chave);

test("tempo relativo: do agora à data, como a pessoa diria", () => {
  assert.equal(tempoRelativo(ha(20_000), agora), "agora");
  assert.equal(tempoRelativo(ha(26 * MIN), agora), "há 26 min");
  assert.equal(tempoRelativo(ha(3 * HORA), agora), "há 3 h");
  assert.equal(tempoRelativo(ha(14 * HORA + 59 * MIN), agora), "há 14 h", "ainda hoje, de madrugada");
  assert.equal(tempoRelativo(ha(20 * HORA), agora), "ontem");
  assert.equal(tempoRelativo(ha(5 * DIA), agora), "há 5 dias");
  assert.equal(tempoRelativo(ha(45 * DIA), agora), "14/11/2026");
  assert.equal(tempoRelativo("não é data", agora), "");
});

test("tempo relativo: poucas horas atrás não vira \"ontem\" só porque passou da meia-noite", () => {
  const madrugada = new Date(2026, 11, 29, 1, 0, 0);
  assert.equal(tempoRelativo(new Date(2026, 11, 28, 23, 0, 0).toISOString(), madrugada), "há 2 h");
  assert.equal(tempoRelativo(new Date(2026, 11, 28, 10, 0, 0).toISOString(), madrugada), "ontem");
});

test("data completa: dia, mês por extenso, ano e hora", () => {
  assert.match(dataCompleta(new Date(2026, 11, 29, 1, 5, 0).toISOString()), /^29 de dezembro de 2026 às 01:05$/);
  assert.equal(dataCompleta(""), "");
});

test("conversa nova: máquina, modo e criada; sem mensagens, sem atividade e sem origem", () => {
  const linhas = linhasDoCartao(conversa(), { rotuloDaMaquina: "colima", agora });
  assert.deepEqual(chaves(linhas), ["maquina", "modo", "criada"]);
  assert.equal(linhas[0].valor, "colima");
  assert.equal(linhas[0].dica, "", "o rótulo já é o host: a dica não o repete");
  assert.equal(linhas[1].valor, "agente");
  assert.equal(linhas[2].valor, "há 26 min");
  assert.match(linhas[2].dica, /de dezembro de 2026 às/);
});

test("máquina com apelido: o apelido na linha e o host na dica", () => {
  const [maquina] = linhasDoCartao(conversa(), { rotuloDaMaquina: "Servidor da Ana", agora });
  assert.equal(maquina.valor, "Servidor da Ana");
  assert.equal(maquina.dica, "colima");
});

test("conversa em uso: última atividade e a contagem das mensagens por autor", () => {
  const messages = [{ role: "user", content: "oi" }, { role: "assistant", content: "olá" }, { role: "user", content: "e aí" }];
  const linhas = linhasDoCartao(conversa({ createdAt: ha(3 * DIA), updatedAt: ha(5 * MIN), messages }), { rotuloDaMaquina: "colima", agora });
  assert.deepEqual(chaves(linhas), ["maquina", "modo", "criada", "atividade", "mensagens"]);
  assert.equal(linhas[2].valor, "há 3 dias");
  assert.equal(linhas[3].valor, "há 5 min");
  assert.equal(linhas[4].valor, "3");
  assert.equal(linhas[4].dica, "2 suas e 1 do bot");
});

test("origem: a conversa trazida do WhatsApp diz de quem; a ramificada, de qual", () => {
  const wa = linhasDoCartao(conversa({ fromWhatsapp: { number: "5516999990000", name: "Ana", count: 4, until: ha(DIA) } }), { rotuloDaMaquina: "colima", agora }).at(-1);
  assert.equal(wa.chave, "origem");
  assert.equal(wa.valor, "WhatsApp · Ana");
  assert.match(wa.dica, /^Trazida do WhatsApp: 4 mensagens até /);
  const ramo = { branchedFrom: { id: "c0", index: 2 } };
  const comTitulo = linhasDoCartao(conversa(ramo), { rotuloDaMaquina: "colima", agora, tituloDe: (id) => (id === "c0" ? "Plano de viagem" : undefined) }).at(-1);
  assert.equal(comTitulo.valor, "Ramificada de Plano de viagem");
  assert.equal(comTitulo.dica, "A partir da mensagem 3");
  const semTitulo = linhasDoCartao(conversa(ramo), { rotuloDaMaquina: "colima", agora }).at(-1);
  assert.equal(semTitulo.valor, "Ramificada de outra conversa", "a de origem já foi excluída");
});

test("aba nova que ainda não entrou na lista: sem datas, o cartão mostra só máquina e modo", () => {
  assert.deepEqual(chaves(linhasDoCartao(conversa({ createdAt: "", updatedAt: "" }), { rotuloDaMaquina: "colima", agora })), ["maquina", "modo"]);
});

test("sessão do Claude Code: só o começo do id na linha", () => {
  assert.equal(sessaoCurta("0f8c2a1e-77aa-4b1c-9d2e-123456789abc"), "0f8c2a1e…");
  assert.equal(sessaoCurta("curta"), "curta");
});

test("duplo clique de quem renomeava assim: o segundo clique não fecha o cartão que acabou de abrir", () => {
  assert.equal(cliqueForaFecha(120), false);
  assert.equal(cliqueForaFecha(FOLGA_DO_DUPLO_CLIQUE_MS), true);
  assert.equal(cliqueForaFecha(5000), true);
});

test("a aba: o clique na que já está na frente abre o cartão, e o duplo clique não renomeia mais", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /if \(activeId === conversationId && tabEl\.querySelector\("input"\) === null\) abrirCartao\(tab\); else activate\(conversationId\)/);
  assert.doesNotMatch(r, /tabEl\.addEventListener\("dblclick"/);
  assert.match(r, /id: "a:info", kind: "action", label: "Informações da conversa atual"/, "a paleta (e o controle externo, por ela) também abre");
});

test("o cartão fecha quando outra aba ou uma página toma a frente", () => {
  assert.match(ler("src/renderer/renderer.ts"), /function activate\(id: string, opts: \{ lida\?: boolean \} = \{\}\): void \{[\s\S]{0,220}fecharCartaoConversa\(\);/);
  assert.match(ler("src/renderer/app/paginas.ts"), /export function activatePage\(page: PageTab\): void \{[\s\S]{0,120}fecharCartaoConversa\(\);/);
});

test("iPhone Duo first: no Duo fechado o cartão é uma folha de baixo para cima, na largura da tela", () => {
  const css = ler("src/renderer/style.css");
  assert.match(css, /body\.duo-fechado \.cartao-conversa \{\s*left: 0; right: 0; bottom: 0; top: auto; width: auto;/);
  assert.match(ler("src/renderer/conversa/cartao.ts"), /if \(!document\.body\.classList\.contains\(CLASSE_DUO_FECHADO\)\)/, "na folha, a posição é só do CSS");
});

test("apagar o nome de uma conversa sem mensagem: a dica do título sai junto, e o cartão não fica com o nome antigo", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /else \{ tab\.titleEl\.textContent = "Nova conversa"; tab\.titleEl\.title = ""; \}/);
  assert.match(r, /titulo: \(\) => tab\.titleEl\.title \|\| tab\.titleEl\.textContent \|\| "Nova conversa"/, "o cartão lê o nome da aba");
});

test("o ⋯ abre o menu por cima e o cartão continua aberto", () => {
  const c = ler("src/renderer/conversa/cartao.ts");
  const clique = c.match(/menu\.addEventListener\("click", \(\) => \{[\s\S]*?\n  \}\);/)?.[0] ?? "";
  assert.match(clique, /deps\.aoMenu\(cartaoAberto, ponto\)/);
  assert.doesNotMatch(clique, /fecharCartaoConversa\(/, "o clique no ⋯ não fecha o cartão");
  assert.match(clique, /if \(menuAberto\) return;/, "um segundo clique com o menu aberto não abre outro");
  assert.match(ler("src/renderer/style.css"), /\.cc-menu:hover, \.cc-menu:focus-visible, \.cc-menu\.ativo \{/, "o ⋯ segue marcado enquanto o menu está aberto");
});

test("menu do ⋯: renomear e copiar o ID acontecem no cartão; o resto roda como no clique direito", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /if \(acao === "rename" && cartao\.renomear\(\)\) return;/);
  assert.match(r, /if \(acao === "copy-ref"\) \{ await copiarIdDaConversa\(tab\.id, cartao\.copiado\); return; \}/);
  assert.match(ler("src/renderer/conversa/cartao.ts"), /renomear: \(\) => \{ if \(aberto !== atual\) return false; editarNome\(\); return true; \}/, "cartão que já fechou devolve false e a aba renomeia do jeito dela");
});

test("a aba que sai da tela (fechar, arquivar, excluir) leva o cartão dela, mesmo sendo a última", () => {
  assert.match(ler("src/renderer/renderer.ts"), /function detachTab\(id: string\): void \{[\s\S]{0,200}fecharCartaoConversa\(tab\.tabEl\);[^\n]*\n\s*tab\.tabEl\.remove\(\);/);
  assert.match(ler("src/renderer/conversa/cartao.ts"), /if \(aberto === null \|\| \(ancora !== undefined && aberto\.ancora !== ancora\)\) return;/, "só fecha o cartão daquela aba");
});

test("o menu do ⋯ abre ao lado do cartão, na altura do botão; na folha do Duo fechado, desce do botão", () => {
  const cartao = { left: 20, top: 80, right: 340, bottom: 400 }, botao = { left: 300, top: 96, right: 328, bottom: 124 };
  assert.deepEqual(pontoDoMenuDoCartao(cartao, botao, false), { x: 346, y: 96 }, "à direita do cartão: as linhas dele ficam à vista");
  const folha = { left: 0, top: 500, right: 360, bottom: 800 }, botaoDaFolha = { left: 304, top: 516, right: 344, bottom: 556 };
  assert.deepEqual(pontoDoMenuDoCartao(folha, botaoDaFolha, true), { x: 304, y: 560 }, "a folha ocupa a largura toda: não há lado");
  assert.match(ler("src/renderer/renderer.ts"), /const acao = await pedirMenuDaAba\(tab, ponto\);/);
});

test("uso: Tokens aparece nos dois apps depois do primeiro turno, com a divisão na dica", () => {
  const opcoes = { rotuloDaMaquina: "este Mac", agora };
  assert.ok(!chaves(linhasDoCartao(conversa(), opcoes)).includes("tokens"), "conversa antiga, sem histórico de uso: a linha não aparece");
  const uso = { entrada: 20, saida: 1000, cache: 177_884, turnos: 2, custoUsd: 0.2764 };
  const linhas = linhasDoCartao(conversa({ uso, messages: [{ role: "user", content: "oi" }, { role: "assistant", content: "olá" }] }), opcoes);
  const tokens = linhas.find((l) => l.chave === "tokens");
  assert.deepEqual([tokens.rotulo, tokens.valor, tokens.dica], ["Tokens", "178,9 mil", "20 de entrada, 1 mil de saída e 177,9 mil de cache, em 2 respostas"]);
  assert.ok(!chaves(linhas).includes("custo"), "sem a ficha ligar, o custo não aparece (meu-bot: assinatura própria)");
  assert.ok(chaves(linhas).indexOf("tokens") > chaves(linhas).indexOf("mensagens"), "logo depois das mensagens");
  const semCache = linhasDoCartao(conversa({ uso: { entrada: 300, saida: 50, cache: 0, turnos: 1, custoUsd: 0 } }), opcoes).find((l) => l.chave === "tokens");
  assert.deepEqual([semCache.valor, semCache.dica], ["350", "300 de entrada e 50 de saída, em 1 resposta"]);
});

test("uso: o custo estimado só onde a ficha liga, só quando houve custo, e sempre com o aviso", () => {
  const opcoes = { rotuloDaMaquina: "este Mac", agora, custo: true };
  const linhas = linhasDoCartao(conversa({ uso: { entrada: 20, saida: 1000, cache: 177_884, turnos: 2, custoUsd: 0.2764 } }), opcoes);
  const custo = linhas.find((l) => l.chave === "custo");
  assert.deepEqual([custo.rotulo, custo.valor], ["Custo estimado", "US$ 0,28"]);
  assert.deepEqual(custo.info, { titulo: "Custo estimado da conversa", texto: AVISO_DO_CUSTO });
  assert.match(AVISO_DO_CUSTO, /a preço de API/); assert.match(AVISO_DO_CUSTO, /não é a fatura/);
  assert.deepEqual(chaves(linhas).slice(-2), ["tokens", "custo"]);
  const semCusto = linhasDoCartao(conversa({ uso: { entrada: 300, saida: 50, cache: 0, turnos: 1, custoUsd: 0 } }), opcoes);
  assert.ok(!chaves(semCusto).includes("custo"), "provedor que não informa custo: a linha some, como no Conductor");
});

test("uso: o cartão pergunta à ficha se mostra o custo, e o ⓘ abre o aviso", () => {
  assert.match(ler("src/renderer/renderer.ts"), /custo: caps\.custoNaConversa,/);
  const cartao = ler("src/renderer/conversa/cartao.ts");
  assert.match(cartao, /mais\.addEventListener\("click", \(\) => infoBalloon\(info\.titulo, info\.texto\)\);/);
  assert.match(cartao, /rotulo\.append\(mais\);/, "o ⓘ fica no rótulo: os valores seguem alinhados à direita");
  assert.match(cartao, /if \(document\.querySelector\("\.info-veil"\) !== null\) return;/, "com o balão aberto, o Esc fecha só o balão");
  assert.match(ler("src/renderer/style.css"), /body\.duo-fechado \.cc-info \{ width: var\(--h-2\); height: var\(--h-2\); \}/, "no Duo fechado o ⓘ tem a altura da linha como alvo de toque");
});
