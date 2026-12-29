/**
 * A lista dos MCPs que abre no contador da linha de uso: o que chega da máquina (shared/mcps.ts), o que cada linha diz, os
 * avisos e a sugestão do Conexões (lib/mcps-core.ts), e as ligações que o teste do desenho não alcança. O lado da máquina
 * é o mcps-agora.test.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { MODULO_CONEXOES, REPO_CONEXOES, juntarMcps, lerMcps, lerMcpsAgora } from "../../dist/shared/mcps.js";
import { SITUACOES, abreParaVer, avisoDaConsulta, linhasDosMcps, nomeDoMcp, rotuloDoId, situacaoDoMcp, sugestaoDoConexoes } from "../../dist/renderer/lib/mcps-core.js";
import { buildSegments } from "../../dist/renderer/lib/status-line.js";

const require = createRequire(import.meta.url), ler = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const OPCOES = { rotuloDoModulo: (id) => (id === "claude-code" ? "Claude Code" : id), temModulos: true, temTerminal: true, aindaLigando: false };

test("a resposta da máquina: as duas leituras passam pelo mesmo crivo, e sem resposta é um código, não uma lista vazia", () => {
  const cheio = { nome: "imagem", estado: "connected", origem: "modulo:claude-code", total: 1, ferramentas: [{ nome: "gerar", descricao: "Gera" }] };
  assert.deepEqual(lerMcpsAgora({ mcps: [cheio, { nome: "crm", estado: "failed", erro: "caiu" }], parcial: true, resto: 1 }), { mcps: [cheio, { nome: "crm", estado: "failed", erro: "caiu" }], parcial: true });
  assert.deepEqual(lerMcpsAgora({ mcps: [] }), { mcps: [], parcial: false }, "nenhum MCP é uma resposta");
  for (const v of [null, undefined, 3, {}, { mcps: "x" }, { erro: 7 }]) assert.deepEqual(lerMcpsAgora(v), { erro: "sem_resposta" });
  assert.deepEqual(lerMcpsAgora({ erro: "sem_folga" }), { erro: "sem_folga" });
  // O que veio torto num campo não derruba o MCP: só o campo some.
  assert.deepEqual(lerMcps([{ nome: "a", estado: "connected", origem: 3, total: -1, ferramentas: [null, { nome: "" }, { nome: "x", descricao: 9 }], erro: "" }]), [{ nome: "a", estado: "connected", ferramentas: [{ nome: "x" }] }]);
  assert.deepEqual(lerMcps([{ nome: "a", estado: "connected", total: 1.5, ferramentas: "x" }]), [{ nome: "a", estado: "connected" }]);
});

test("a resposta seguinte não apaga o que a lista já contou, e o que mudou de estado não leva o que era do outro", () => {
  const antes = [{ nome: "a", estado: "connected", origem: "maquina", total: 1, ferramentas: [{ nome: "x" }] }, { nome: "b", estado: "failed", origem: "modulo:m", erro: "caiu" }, { nome: "c", estado: "connected", origem: "app" }];
  assert.deepEqual(juntarMcps(antes, [{ nome: "a", estado: "connected" }, { nome: "b", estado: "connected" }, { nome: "novo", estado: "pending" }]),
    [antes[0], { nome: "b", estado: "connected", origem: "modulo:m" }, { nome: "novo", estado: "pending" }], "o que saiu da lista sai");
  assert.deepEqual(juntarMcps(null, [{ nome: "a", estado: "failed" }]), [{ nome: "a", estado: "failed" }]);
  assert.deepEqual(juntarMcps(antes, []), []);
});

test("as linhas: o que pede atenção primeiro, com o estado em palavras e de onde cada um é", () => {
  const mcps = [
    { nome: "computador", estado: "connected", origem: "modulo:claude-code", total: 3, ferramentas: [{ nome: "bash" }, { nome: "ler" }] },
    { nome: "imagem", estado: "connected", origem: "modulo:claude-code", total: 1, ferramentas: [{ nome: "gerar" }] },
    { nome: "vazio", estado: "connected", origem: "maquina", total: 0, ferramentas: [] }, { nome: "navegador", estado: "connected", origem: "app" },
    { nome: "velho", estado: "disabled", origem: "maquina" }, { nome: "lento", estado: "pending", origem: "pasta" },
    { nome: "claude.ai Notion", estado: "needs-auth", origem: "conta" }, { nome: "plugin:ssh-mcp:ssh", estado: "failed", origem: "plugin", erro: "Connection closed" }, { nome: "misterio", estado: "outro", origem: "de-outro-lugar" },
  ];
  const l = linhasDosMcps(mcps, OPCOES);
  assert.deepEqual(l.map((x) => [x.nome, x.situacao, x.estado, x.origem]), [
    ["ssh", "falhou", "Falhou", "de um plugin do Claude Code"], ["Notion", "login", "Pede login", "conector da conta do Claude"], ["lento", "nao-ligou", "Não ligou", "da pasta de trabalho"], ["misterio", "nao-ligou", "Não ligou", ""],
    ["computador", "ligado", "3 ferramentas", "módulo Claude Code"], ["imagem", "ligado", "1 ferramenta", "módulo Claude Code"], ["vazio", "ligado", "Sem ferramentas", "configurado na máquina"], ["navegador", "ligado", "Ligado", "deste app"],
    ["velho", "desligado", "Desligado", "configurado na máquina"],
  ]);
  const de = (nome) => l.find((x) => x.nome === nome);
  assert.deepEqual([de("computador").ferramentas.length, de("computador").mais], [2, 1], "a lista tem teto: o que passou dele vira contagem");
  assert.deepEqual(l.map((x) => x.chave).sort(), mcps.map((m) => m.nome).sort(), "a chave é o nome da CLI: é por ela que a linha continua aberta");
  assert.equal(de("ssh").explica, "Motivo: Connection closed");
  assert.equal(de("Notion").explica, "Falta entrar com a sua conta neste serviço.");
  // O caminho para resolver: a página do módulo, ou o /mcp do Claude Code. O que é deste app e o que está bem não têm.
  assert.deepEqual(l.map((x) => [x.nome, x.acao?.tipo ?? null, x.acao?.rotulo ?? null]), [["ssh", "terminal", "Ver no terminal"], ["Notion", "terminal", "Entrar pelo terminal"], ["lento", null, null], ["misterio", null, null], ["computador", "modulo", "Abrir o módulo"], ["imagem", "modulo", "Abrir o módulo"], ["vazio", null, null], ["navegador", null, null], ["velho", "terminal", "Ver no terminal"]]);
  assert.deepEqual(l.filter((x) => !abreParaVer(x)).map((x) => x.nome), ["vazio", "navegador"], "linha sem nada embaixo não abre");
  // Sem a página Módulos e sem terminal (o Compartilhado de quem não é super admin), nenhum botão que não abriria nada.
  assert.ok(linhasDosMcps(mcps, { ...OPCOES, temModulos: false, temTerminal: false }).every((x) => x.acao === null));
});

test("ainda ligando não é falha: só depois da resposta a linha diz que não ligou", () => {
  const um = (o) => linhasDosMcps([{ nome: "a", estado: "pending", origem: "maquina" }], { ...OPCOES, ...o })[0];
  assert.deepEqual([um({ aindaLigando: true }).estado, um({ aindaLigando: true }).explica, um({ aindaLigando: true }).acao], ["Ligando…", "", null]);
  assert.deepEqual([um({}).estado, um({}).explica], ["Não ligou", "Ele não ligou a tempo da resposta."]);
  assert.equal(linhasDosMcps([{ nome: "a", estado: "failed" }], { ...OPCOES, aindaLigando: true })[0].estado, "Falhou");
  assert.equal(linhasDosMcps([{ nome: "a", estado: "failed" }], OPCOES)[0].explica, "A máquina não disse o motivo.");
});

test("a dica do contador e a lista usam a mesma ordem e os mesmos nomes", () => {
  const mcps = [["d", "connected"], ["plugin:x:e", "disabled"], ["c", "pending"], ["claude.ai b", "needs-auth"], ["a", "failed"]].map(([nome, estado]) => ({ nome, estado }));
  const dica = buildSegments({ model: "agente", ctx: null, turn: null, account: null, mcps }).find((s) => s.kind === "mcps").title;
  const nomes = linhasDosMcps(mcps, OPCOES).map((l) => l.nome);
  assert.deepEqual(nomes, ["a", "b", "c", "d", "e"]);
  assert.deepEqual([...dica.matchAll(/: (\w)\./g)].map((m) => m[1]), nomes);
  assert.deepEqual(["connected", "failed", "needs-auth", "disabled", "pending", "qualquer"].map(situacaoDoMcp), ["ligado", "falhou", "login", "desligado", "nao-ligou", "nao-ligou"]);
  assert.equal(new Set(SITUACOES).size, 5); assert.equal(nomeDoMcp("claude.ai Google Docs"), "Google Docs");
  assert.deepEqual(["claude-code", "imagem", "-x-"].map(rotuloDoId), ["Claude Code", "Imagem", "X"]);
});

test("a consulta que não deu conta diz o porquê e o que está na tela", () => {
  assert.equal(avisoDaConsulta({ mcps: [], parcial: false }, true), null);
  assert.match(avisoDaConsulta({ mcps: [], parcial: true }, true), /ainda estava ligando/);
  assert.equal(avisoDaConsulta({ erro: "sem_resposta" }, true), "A máquina não respondeu agora. Esta é a última lista que ela informou.");
  assert.equal(avisoDaConsulta({ erro: "prazo" }, false), "A máquina não respondeu agora. Tente de novo daqui a pouco.");
  assert.match(avisoDaConsulta({ erro: "sem_folga" }, true), /^A máquina está sem folga de memória agora\. Esta é/);
  assert.equal(avisoDaConsulta({ erro: "sem_suporte" }, false), "O Claude Code desta máquina é antigo e não responde a esta pergunta. Atualize-o para ver a lista.");
});

test("a sugestão do Conexões: sempre a lista para escolher, com o passo que falta nesta máquina", () => {
  const s = (m, pro = true) => sugestaoDoConexoes(m, pro), ligado = (v) => ({ estado: { ligado: v } });
  assert.deepEqual([s("fora"), s(ligado(false)), s(ligado(true)), s("lendo")].map((x) => x.botao?.acao ?? null), ["instalar", "ligar", "abrir", null]);
  assert.deepEqual([s("fora"), s(ligado(false)), s(ligado(true))].map((x) => x.botao.rotulo), ["Instalar o Conexões", "Ligar o Conexões", "Abrir o Conexões"]);
  for (const m of ["fora", "lendo", ligado(false), ligado(true)]) { assert.match(s(m).texto, /lista/); assert.match(s(m).texto, /Notion, Linear e Sentry/); assert.match(s(m).texto, /Conexões/); assert.doesNotMatch(s(m).texto, /Controle externo/); }
  assert.equal(s("sem-resposta"), null, "sem a máquina, não dá para dizer que falta instalar");
  // Quem não tem o Pro fica sabendo antes: instalar é grátis, e o agente ainda não usaria.
  assert.match(s("fora", false).texto, /Instalar é grátis; o agente usa com o Pro\.$/);
  for (const m of [ligado(false), ligado(true)]) assert.match(s(m, false).texto, /O agente usa com o Pro\.$/);
  for (const m of ["fora", ligado(false), ligado(true)]) assert.doesNotMatch(s(m).texto, /Pro\b/);
  const { MODULOS_DO_PRO } = require("../../backend-colima/licenca.js");
  assert.ok(MODULOS_DO_PRO.includes(REPO_CONEXOES.split("/").at(-1)), "o texto do Pro vale enquanto o Conexões for do Pro");
  assert.equal(MODULO_CONEXOES, "conexoes"); assert.match(REPO_CONEXOES, /^https:\/\/github\.com\/meu-bot-modulos\//);
});

test("as ligações: o canal é só do app da pessoa, a consulta leva as pontes do turno, e o contador é um botão", () => {
  const { CLIENT_CHANNELS, SHARED_CHANNELS, ADMIN_CHANNELS } = require("../../dist/main/ipc/ipc-policy.js");
  assert.ok(CLIENT_CHANNELS.includes("chat:mcps-agora")); assert.ok(![...SHARED_CHANNELS, ...ADMIN_CHANNELS].includes("chat:mcps-agora"));
  assert.match(ler("src/main/ipc/client.ts"), /handleClient\("chat:mcps-agora", async \(event, payload: unknown\) => \{\n\s*const owned = ownedConversation\(event, payload\);\n\s*if \(owned === null\) throw/, "só a conversa desta janela");
  const main = ler("src/main/maquina/backend.ts");
  assert.match(main, /const pontes = cabecalhosDasPontes\(host\);/); assert.match(main, /\/v1\/meu-bot\/mcps\?perfil=\$\{encodeURIComponent\(perfil\)\}`, undefined, 25_000, cabecalhosDasPontes\(host\)\)/);
  const desenho = ler("src/renderer/conversa/linha-de-uso.ts"), renderer = ler("src/renderer/renderer.ts"), css = ler("src/renderer/style.css");
  assert.match(desenho, /g\.chave === "mcps" \? el\("button", /); assert.match(desenho, /setAttribute\("aria-haspopup", "dialog"\)/);
  assert.match(renderer, /tab\.mcps = juntarMcps\(tab\.mcps, mcps\);/);
  assert.match(renderer, /fecharCartaoConversa\(\); fecharListaDeMcps\(\);/, "trocar de conversa fecha a lista da outra");
  assert.match(renderer, /runInTerminal\("claude \/mcp", "bash", true, true\)/, "num terminal novo: no último aberto o comando cairia dentro do que já roda nele");
  assert.match(renderer, /comStatusline\(\) && isClaudeModel\(cur\.model\)\) add\(\{ id: "a:mcps"/, "a lista é da linha de uso");
  assert.match(css, /\.ctx-line \.grp-mcps::after \{[^}]*position: absolute; inset:/, "o alvo do clique é maior que o texto");
  assert.match(css, /body\.duo-fechado \.mcp-linha \{ min-height: 48px; \}/);
});
