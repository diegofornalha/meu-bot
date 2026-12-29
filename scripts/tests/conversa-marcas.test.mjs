// Fixar, não lida e o link da conversa (molde do Conductor): a regra pura e a ligação entre main, menu e janela.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fixadaGuardada, itensDeMarca, separarFixadas } from "../../dist/shared/conversa-marcas.js";
const { parseLinkConversa, linkDaConversa, parseLinkConfiguracoes, parseRetornoAuth } = createRequire(import.meta.url)("../../dist/main/conta/deep-link-core.js");
const { CLIENT_CHANNELS } = createRequire(import.meta.url)("../../dist/main/ipc/ipc-policy.js");

const ler = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("fixadas: sobem para um grupo próprio, na ordem em que foram fixadas, e o resto segue como veio", () => {
  const rows = [
    { id: "a", updatedAt: "2026-12-29T10:00:00.000Z" },
    { id: "b", updatedAt: "2026-12-01T10:00:00.000Z", pinnedAt: "2026-12-20T09:00:00.000Z" },
    { id: "c", updatedAt: "2026-12-28T10:00:00.000Z", pinnedAt: undefined },
    { id: "d", updatedAt: "2026-12-29T11:00:00.000Z", pinnedAt: "2026-12-10T09:00:00.000Z" },
  ];
  const { fixadas, resto } = separarFixadas(rows);
  assert.deepEqual(fixadas.map((r) => r.id), ["d", "b"], "a primeira fixada fica em cima, mesmo que a outra tenha resposta mais nova");
  assert.deepEqual(resto.map((r) => r.id), ["a", "c"]);
  assert.deepEqual(rows.map((r) => r.id), ["a", "b", "c", "d"], "não mexe na lista recebida");
  assert.deepEqual(separarFixadas([]), { fixadas: [], resto: [] });
  const mesmaHora = separarFixadas([{ id: "z", pinnedAt: "2026-12-10T09:00:00.000Z" }, { id: "y", pinnedAt: "2026-12-10T09:00:00.000Z" }]);
  assert.deepEqual(mesmaHora.fixadas.map((r) => r.id), ["y", "z"], "empate na data: ordem estável pelo id");
});

test("a data de fixar que vem do disco: só data de verdade", () => {
  assert.equal(fixadaGuardada("2026-12-20T09:00:00.000Z"), "2026-12-20T09:00:00.000Z");
  for (const ruim of [undefined, null, true, 1766000000000, "", "ontem", "x".repeat(60), {}]) assert.equal(fixadaGuardada(ruim), undefined, JSON.stringify(ruim));
});

test("menu: os dois itens de marca mudam com o estado, e arquivada não se fixa", () => {
  assert.deepEqual(itensDeMarca({ pinned: false, unread: false, archived: false }), [{ rotulo: "Marcar como não lida", acao: "mark-unread", ligado: true }, { rotulo: "Fixar", acao: "pin", ligado: true }]);
  assert.deepEqual(itensDeMarca({ pinned: true, unread: true, archived: false }), [{ rotulo: "Marcar como lida", acao: "mark-read", ligado: true }, { rotulo: "Desafixar", acao: "unpin", ligado: true }]);
  assert.deepEqual(itensDeMarca({ pinned: false, unread: false, archived: true })[1], { rotulo: "Fixar", acao: "pin", ligado: false });
  const client = ler("src/main/ipc/client.ts");
  assert.match(client, /\.\.\.marcas\.map\(\(m\) => item\(m\.rotulo, m\.acao, m\.ligado\)\),\n\s+\{ type: "separator" \},\n\s+item\("Renomear", "rename"\)/, "as marcas abrem o menu, como no Conductor");
  assert.match(client, /item\("Copiar ID {2}ⓘ", "copy-ref"\),\n\s+item\("Copiar link", "copy-link"\)/);
});

test("link da conversa: vai e volta, nos dois formatos, e só com id na forma dos ids do app", () => {
  const id = "2026-12-29T05-23-07-229Z-2";
  const link = linkDaConversa("meu-bot-compartilhado", id);
  assert.equal(link, "meu-bot-compartilhado://app/v1/conversa?id=2026-12-29T05-23-07-229Z-2");
  assert.deepEqual(parseLinkConversa(link, "meu-bot-compartilhado"), { id });
  assert.deepEqual(parseLinkConversa(`meu-bot://conversa?id=${id}`, "meu-bot"), { id }, "o formato curto");
  assert.deepEqual(parseLinkConversa(`MEU-BOT:///App/V1/Conversa/?id=${id}`, "meu-bot"), { id }, "caixa e barras a mais");
  assert.equal(parseLinkConversa(link, "meu-bot"), null, "link de outro app (outro esquema) não é deste");
  assert.equal(parseLinkConversa("meu-bot://app/v1/settings?id=sobre", "meu-bot"), null, "Configurações não é conversa");
  assert.equal(parseLinkConversa(`meu-bot://auth?code=${"a".repeat(43)}&state=${"b".repeat(43)}`, "meu-bot"), null, "o retorno do login segue para o login");
  for (const ruim of ["", "../../etc/passwd", "a b", "a/b", "x".repeat(81), "-começa-com-traço", "id;rm -rf", "%00"]) {
    assert.deepEqual(parseLinkConversa(`meu-bot://app/v1/conversa?id=${encodeURIComponent(ruim)}`, "meu-bot"), { id: null }, JSON.stringify(ruim));
  }
  assert.deepEqual(parseLinkConversa("meu-bot://app/v1/conversa", "meu-bot"), { id: null }, "sem id: o app só vem à frente");
  assert.equal(parseLinkConfiguracoes(link.replace("meu-bot-compartilhado", "meu-bot"), "meu-bot"), null, "e o link da conversa não abre as Configurações");
  assert.equal(parseRetornoAuth(`meu-bot://app/v1/conversa?id=${id}`, "meu-bot").ok, false, "nem passa por retorno de login");
});

test("main: o link só navega para conversa que existe aqui, com conta entrada, e é tratado antes do login", () => {
  const main = ler("src/main/main.ts");
  const i = main.indexOf("const conversa = parseLinkConversa(url, ESQUEMA);"), j = main.indexOf("const cfg = parseLinkConfiguracoes(url, ESQUEMA);"), k = main.indexOf("void aoRetornarAuth(url)");
  assert.ok(i > 0 && i < j && j < k, "conversa, depois Configurações, depois o retorno do login");
  const bloco = main.slice(i, j);
  assert.match(bloco, /const conv = conversa\.id === null \? undefined : getConversation\(conversa\.id\);/, "o id só é procurado na lista local");
  assert.match(bloco, /if \(conv === undefined \|\| !caps\(\)\.chat \|\| !podeAbrirMaquina\(\)\) \{/, "sem a conversa, sem chat ou sem conta: nenhuma janela de máquina abre");
  assert.match(bloco, /const win = openMainWindow\(conv\.host, "shortcut"\);[\s\S]{0,200}sendWhenLoaded\(win, "ui:focus-conversation", \{ conversationId: conv\.id \}\);/, "abre a janela da máquina da conversa e a põe na frente");
});

test("main: fixar e não lida ficam gravados; arquivar solta o alfinete; a cópia começa sem marcas", () => {
  for (const c of ["chat:pin", "chat:unread", "chat:link"]) assert.ok(CLIENT_CHANNELS.includes(c), c);
  const conv = ler("src/main/conversa/conversation.ts");
  assert.match(conv, /\.\.\.\(c\.pinnedAt === undefined \? \{\} : \{ pinnedAt: c\.pinnedAt \}\),\n\s+\.\.\.\(c\.unread === true \? \{ unread: true \} : \{\}\),/, "vão para o disco e para a lista da janela");
  assert.match(conv, /const em = fixadaGuardada\(item\.pinnedAt\); return em === undefined \|\| item\.archived === true \? \{\} : \{ pinnedAt: em \};/);
  assert.match(conv, /if \(archived\) \{ conv\.openAsTab = false; delete conv\.pinnedAt; \}/);
  assert.match(conv, /if \(pinned\) conv\.pinnedAt \?\?= new Date\(\)\.toISOString\(\); else delete conv\.pinnedAt;/, "fixar de novo não muda a ordem");
  const marcar = conv.slice(conv.indexOf("export function markConversationUnread("), conv.indexOf("export function markConversationUnread(") + 400);
  assert.ok(!/updatedAt|touchConversation/.test(marcar), "marcar não é atividade: a data da conversa não muda");
  const clone = conv.slice(conv.indexOf("function cloneFrom("), conv.indexOf("function cloneFrom(") + 900);
  assert.ok(clone.length > 200 && !/pinnedAt|unread/.test(clone), "duplicar e ramificar não herdam as marcas");
  const client = ler("src/main/ipc/client.ts");
  for (const canal of ["chat:pin", "chat:unread", "chat:link"]) assert.match(client, new RegExp(`handleClient\\("${canal}", \\(event, payload: unknown\\) => \\{\\n\\s+const owned = ownedConversation\\(event, payload\\);`), `${canal}: só a conversa da máquina desta janela`);
});

test("janela: a lista tem o grupo Fixadas, o ponto de não lida é o gravado, e abrir a conversa apaga", () => {
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /const \{ fixadas, resto \} = separarFixadas\(rows\);\n\s+for \(const group of \[\.\.\.\(fixadas\.length > 0 \? \[\{ label: "Fixadas", items: fixadas \}\] : \[\]\), \.\.\.groupByDate\(resto\)\]\) \{/);
  assert.match(r, /if \(row\.view\.unread === true\) \{ const ponto = el\("span", "si-naolida"\);/);
  assert.match(r, /dotEl\.hidden = restored\?\.unread !== true;/, "a aba restaurada já nasce com o ponto que estava gravado");
  assert.match(r, /activeId = id;\n(\s+\/\/[^\n]*\n)+\s+if \(opts\.lida !== false\) marcarNaoLida\(id, false\);/, "abrir é ler");
  assert.match(r, /activate\(latest\?\.id \?\? asTabs\[asTabs\.length - 1\]!\.id, \{ lida: false \}\);/, "a janela pôr a conversa na frente ao abrir não é a pessoa lendo: a marca fica");
  assert.doesNotMatch(r, /if \(on\) t\.dotEl\.hidden = true;/, "o ponto da aba só apaga por marcarNaoLida");
  assert.match(ler("src/renderer/conversa/envio.ts"), /desmarcarRetomada\(tab, null\);\n\s+\/\/[^\n]*\n\s+ctx\.marcarNaoLida\(tab\.id, false\);/, "quem escreve na conversa já a leu");
  assert.match(r, /patchIndex\(id, \{ unread: naoLida, updatedAt: cur\.updatedAt \}\);\n\s+void window\.meuBot\.markConversationUnread\(id, naoLida\);/, "sem mexer na data");
  assert.match(r, /patchIndex\(id, \{ pinnedAt: fixada \? new Date\(\)\.toISOString\(\) : undefined, updatedAt: cur\.updatedAt \}\);\n\s+void window\.meuBot\.pinConversation\(id, fixada\);/);
  assert.match(r, /\.\.\.\(archived \? \{ pinnedAt: undefined \} : \{\}\) \}\);/, "arquivar tira das Fixadas na hora");
  for (const caso of ['case "copy-link": await copiarLinkDaConversa(id); break;', 'case "pin": fixarConversa(id, true); break;', 'case "unpin": fixarConversa(id, false); break;', 'case "mark-unread": marcarNaoLida(id, true); break;', 'case "mark-read": marcarNaoLida(id, false); break;']) assert.ok(r.includes(caso), caso);
  for (const id of ["a:fixar", "a:nao-lida", "a:link"]) assert.ok(r.includes(`id: "${id}", kind: "action"`), `paleta: ${id}`);
  assert.match(ler("src/renderer/conversa/envio.ts"), /const markUnread = \(tab: Tab\): void => \{ if \(tab\.id !== ctx\.activeId\) ctx\.marcarNaoLida\(tab\.id, true\); \};/, "a resposta que chega por trás grava a marca");
  assert.match(ler("src/renderer/style.css"), /\.si-naolida \{ flex: none; width: 8px; height: 8px;/);
});
