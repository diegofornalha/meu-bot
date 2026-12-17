// O diagnóstico que o app manda à conta: o que entra, o que é cortado, o que não sai do computador, e a paridade dos
// limites com o Worker (conta-api/src/diagnostico-core.ts), que valida de novo do outro lado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { DIAG_MAX_AMBIENTE, DIAG_MAX_LINHA, DIAG_MAX_LINHAS, FASES_PONTE, desisteDoEnvio, ehLinhaDeAmbiente, ehLinhaDeErro, juntarRepetidas, limparLinha, montarDiagnostico, textoDaAtualizacao } = require("../../dist/main/conta/diagnostico-core.js");
const { ESTADOS_WSL } = require("../../dist/main/maquina/wsl-core.js");
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const base = { app: "meu-bot-staging", versao: "1.3.0-staging.10", commit: "abc1234", origem: "release", plataforma: "win32", arch: "x64", so: "10.0.26100", empacotado: true, home: "C:\\Users\\Silver", wsl: null, ponte: null, atualizacao: null, log: [] };

test("monta só com as linhas de erro, as últimas 40, sem o Este Windows fora do Windows", () => {
  const log = ["2026-12-02T03:00:00.000Z [tunnel] aberto", "2026-12-02T03:00:01.000Z [wsl] ✗ apt falhou", "2026-12-02T03:00:02.000Z [backend] erro: porta ocupada", "2026-12-02T03:00:03.000Z [diagnostico] não foi (HTTP 500): tento de novo no próximo ciclo"];
  const d = montarDiagnostico({ ...base, plataforma: "darwin", log });
  assert.deepEqual(d, { v: 1, app: "meu-bot-staging", versao: "1.3.0-staging.10", commit: "abc1234", origem: "release", plataforma: "darwin", arch: "x64", so: "10.0.26100", empacotado: true, wsl: null, ponte: null, atualizacao: null, erros: [log[1], log[2]], ambiente: [] });
  assert.equal(ehLinhaDeErro(log[3]), false, "a falha do próprio envio não vira erro do envio seguinte");
  const muitas = Array.from({ length: 100 }, (_, i) => `linha ${i} erro`);
  const m = montarDiagnostico({ ...base, log: muitas });
  assert.equal(m.erros.length, DIAG_MAX_LINHAS);
  assert.equal(m.erros[0], "linha 60 erro");
});

test("o Este Windows vai com o estado e o fim do último preparo", () => {
  const wsl = { estado: "sem-sshd", texto: "Falta preparar", preparo: { ok: false, estado: "sem-sshd", erro: "falhou em C:\\Users\\Silver\\AppData\\x", em: "2026-12-02T03:00:00.000Z", log: ["um", "C:/Users/Silver/.ssh/config gravado", ""] } };
  const d = montarDiagnostico({ ...base, wsl });
  assert.deepEqual(d.wsl, { estado: "sem-sshd", texto: "Falta preparar", preparo: { ok: false, estado: "sem-sshd", erro: "falhou em ~\\AppData\\x", em: "2026-12-02T03:00:00.000Z", log: ["um", "~/.ssh/config gravado"] } });
  assert.equal(montarDiagnostico({ ...base, wsl: { estado: "pronto", texto: "", preparo: null } }).wsl.preparo, null);
});

test("não sai do computador: a pasta pessoal vira ~, token vira reticências, controle some, linha longa é cortada", () => {
  assert.equal(limparLinha("erro em /Users/ana/Library/x e /users/ANA/y", "/Users/ana"), "erro em ~/Library/x e ~/y");
  assert.equal(limparLinha("erro C:\\Users\\Silver\\a e C:/Users/Silver/b", "C:\\Users\\Silver"), "erro ~\\a e ~/b");
  assert.equal(limparLinha(`erro Bearer ${"a".repeat(39)} ok`, "/Users/ana"), `erro Bearer ${"a".repeat(39)} ok`);
  assert.equal(limparLinha(`erro Bearer eyJhbGciOiJIUzI1NiJ9.${"A1_-".repeat(20)} fim`, "/Users/ana"), "erro Bearer eyJhbGciOiJIUzI1NiJ9.… fim");
  assert.equal(limparLinha("erro\u0000com\u001b[31mcor", ""), "erro com [31mcor");
  assert.equal(limparLinha("erro " + "x ".repeat(400), "").length, DIAG_MAX_LINHA);
  // Pasta pessoal curta demais (raiz) não vira ~: trocaria todo "/" da linha.
  assert.equal(limparLinha("erro em /a/b", "/"), "erro em /a/b");
});

test("o atualizador só aparece quando há o que dizer", () => {
  assert.equal(textoDaAtualizacao({ ready: null, error: null, phase: "idle" }), null);
  assert.equal(textoDaAtualizacao({ ready: "1.3.0-staging.11", error: null, phase: "ready" }), "versão 1.3.0-staging.11 baixada, esperando para entrar");
  assert.equal(textoDaAtualizacao({ ready: null, error: "assinatura não confere", phase: "error" }), "erro: assinatura não confere");
  assert.equal(textoDaAtualizacao({ ready: null, error: "antigo", phase: "idle" }), null);
});

test("404 e 405 (site sem a rota, ou device fora da conta) não insistem; o resto tenta no próximo ciclo", () => {
  assert.deepEqual([404, 405, 0, 401, 403, 429, 500].map(desisteDoEnvio), [true, true, false, false, false, false, false]);
});

test("paridade com o Worker: os mesmos limites, e os estados do Este Windows que ele aceita são os do app", () => {
  const worker = readFileSync(join(raiz, "conta-api", "src", "diagnostico-core.ts"), "utf8");
  const num = (nome) => Number(new RegExp(`export const ${nome} = (\\d+)`).exec(worker)?.[1]);
  assert.equal(num("DIAG_MAX_LINHAS"), DIAG_MAX_LINHAS);
  assert.equal(num("DIAG_MAX_LINHA"), DIAG_MAX_LINHA);
  const estados = JSON.parse(/export const ESTADOS_WSL = (\[[^\]]*\])/.exec(worker)[1]);
  assert.deepEqual(estados, [...ESTADOS_WSL]);
  const fases = JSON.parse(/export const FASES_PONTE = (\[[^\]]*\])/.exec(worker)[1]);
  assert.deepEqual(fases, [...FASES_PONTE]);
  // E as fases são as do PonteEstado que a ponte usa (src/shared/ponte-local.ts).
  const tipo = /fase: ((?:"[a-z]+"(?: \| )?)+);/.exec(readFileSync(join(raiz, "src", "shared", "ponte-local.ts"), "utf8"))[1];
  assert.deepEqual(tipo.split(" | ").map((x) => JSON.parse(x)), [...FASES_PONTE]);
});

test("a mesma falha repetida vira uma linha, a mais nova, com a contagem", () => {
  const ls = ["2026-12-02T02:05:32.805Z [guarda] box: instalação falhou", "2026-12-02T02:06:00.000Z [backend] erro: porta ocupada", "2026-12-02T03:22:23.326Z [guarda] box: instalação falhou", "2026-12-02T16:08:41.771Z [guarda] box: instalação falhou"];
  assert.deepEqual(juntarRepetidas(ls), ["2026-12-02T02:06:00.000Z [backend] erro: porta ocupada", "2026-12-02T16:08:41.771Z [guarda] box: instalação falhou (×3)"]);
  assert.deepEqual(juntarRepetidas([]), []);
  const longa = "2026-12-02T02:05:32.805Z erro " + "x".repeat(400);
  assert.ok(juntarRepetidas([longa.slice(0, DIAG_MAX_LINHA), longa.slice(0, DIAG_MAX_LINHA)])[0].length <= DIAG_MAX_LINHA);
  const d = montarDiagnostico({ ...base, log: ls });
  assert.deepEqual(d.erros, juntarRepetidas(ls));
});

test("diagnóstico: o MCP negado e o aviso de máquina adiado, como o app os escreve, não são erro; um ERRO de verdade é", async () => {
  const req = createRequire(import.meta.url);
  const { ehLinhaDeErro } = req("../../dist/main/conta/diagnostico-core.js");
  const { linhaDoEvento } = req("../../dist/main/app/depuracao-core.js");
  const { idComUmaTentativaAMais, linhaAvisoAdiado } = req("../../dist/main/licenca/licenca-conta-core.js");
  const ev = { origem: "mcp", dono: null, rota: "/mcp", ok: false, ms: 1, resumo: "401: token inválido; copie o token em Configurações › Controle externo (MCP)" };
  assert.match(linhaDoEvento({ ...ev, negado: true }), /^mcp \/mcp negado 1 ms: 401/);
  assert.equal(ehLinhaDeErro(`2026-12-10T00:23:41.247Z [depuracao] ${linhaDoEvento({ ...ev, negado: true })}`), false);
  assert.match(linhaDoEvento(ev), / ERRO 1 ms/);
  assert.equal(ehLinhaDeErro(`2026-12-10T00:23:41.247Z [depuracao] ${linhaDoEvento(ev)}`), true, "sem o negado, continua erro");
  assert.match(linhaDoEvento({ ...ev, ok: true, negado: true }), / ok 1 ms/, "ok vale mais que negado");
  // O id da máquina: a segunda tentativa salva; duas falhas devolvem o erro, e a linha do log não é erro.
  let n = 0, esperas = 0;
  const falhaUma = () => (++n === 1 ? Promise.reject(new Error("sem resposta")) : Promise.resolve("id-1"));
  assert.equal(await idComUmaTentativaAMais(falhaUma, async () => { esperas++; }), "id-1");
  assert.equal(esperas, 1);
  const r = await idComUmaTentativaAMais(() => Promise.reject(new Error("não consegui ler o identificador desta máquina (ela está no ar?)")), async () => {});
  assert.ok(r instanceof Error);
  assert.equal(ehLinhaDeErro(`2026-12-10T00:18:49.401Z [tunnel] [licenca] ${linhaAvisoAdiado("meu-box-compartilhado", r.message)}`), false);
  assert.equal(await idComUmaTentativaAMais(() => Promise.resolve("id-2"), async () => { throw new Error("não devia esperar"); }), "id-2", "na primeira: sem espera");
});

test("a ponte Este computador vai com a fase, o acesso, o motivo e o caminho das linhas [ponte], sem a pasta pessoal", () => {
  const log = [
    "2026-12-11T17:00:00.000Z [tunnel] aberto",
    "2026-12-11T17:00:01.000Z [ponte] sshd da ponte em 127.0.0.1:52100, pasta C:\\Users\\Silver\\Projetos (no Linux da ponte: /pasta), acesso pasta",
    "2026-12-11T17:00:09.000Z [ponte] não ligou: O WSL não está instalado neste Windows.",
  ];
  const ponte = { fase: "erro", acesso: "completo", pasta: true, detalhe: "", erro: "Falhou em C:\\Users\\Silver\\AppData\\x" };
  const d = montarDiagnostico({ ...base, ponte, log });
  assert.deepEqual(d.ponte, { fase: "erro", acesso: "completo", pasta: true, detalhe: "", erro: "Falhou em ~\\AppData\\x", log: [
    "2026-12-11T17:00:01.000Z [ponte] sshd da ponte em 127.0.0.1:52100, pasta ~\\Projetos (no Linux da ponte: /pasta), acesso pasta",
    "2026-12-11T17:00:09.000Z [ponte] não ligou: O WSL não está instalado neste Windows.",
  ] });
  // O "não ligou" é erro: entra na contagem do selo.
  assert.deepEqual(d.erros, [log[2]]);
  assert.equal(montarDiagnostico({ ...base, log }).ponte, null, "sem a ponte neste app: null");
});

// As linhas são as que dois Macs de staging mandaram em 14–16 dez 2026 (console › Devices), mais as que o túnel
// passou a escrever depois da correção do "backend parado" falso.
const T = "2026-12-16T16:04:58.512Z ";
const DE_FORA = [
  "[tunnel] [meu-box-compartilhado] state connecting→error (VM inacessível pelo SSH após 3 tentativas. Falha ao ler a chave do backend (255): ssh: connect to host 2.24.31.253 port 22: Network is unreachable)",
  "[tunnel] [conta] renovar falhou (0): sem resposta da API da conta (fetch failed); a sessão continua até a próxima tentativa",
  "[tunnel] [conta] renovar falhou (0): sem resposta da API da conta (tempo esgotado); a sessão continua até a próxima tentativa",
  "[depuracao] atualizacao verificar ERRO: sem internet",
  "[depuracao] atualizacao verificar ERRO: fetch failed",
  "[depuracao] atualizacao verificar ERRO: o GitHub limitou as consultas deste IP; libera por volta das 14:56",
  "[tunnel] [meu-box-compartilhado] reverso ponte: ssh -R encerrou (255): Connection reset by 2.24.31.253 port 22",
  "[tunnel] [meu-box-compartilhado] rebuild do forward falhou: Túnel SSH encerrou (255): ssh: connect to host 2.24.31.253 port 22: Network is unreachable",
  "[tunnel] [meu-box-compartilhado] state ready→degraded (falhou após acordar)",
  "[tunnel] [meu-box-compartilhado] check: exec pelo mux falhou (timeout)",
  "[depuracao] main backend/log meu-box-compartilhado ERRO 10012 ms: sem conexão com a máquina: não li o log do backend",
  "[meu-box-compartilhado] preflight falhou (1ª vez): sem resposta na porta 19104 em 8 s; conferindo a conexão com a máquina; nova tentativa em 3000 ms",
];
const DO_APP = [
  "[tunnel] [meu-box-compartilhado] rebuild do forward falhou: Cannot set properties of undefined (setting 'forward')",
  "[depuracao] main backend/log meu-box-compartilhado ERRO 4274 ms: backend parado: sem erro reconhecido nas últimas linhas do log",
  "[meu-box-compartilhado] preflight falhou (2ª vez): o backend desta máquina não respondeu na porta 19104 em 8 s (travado, ou a VM pausada); nova tentativa em 5000 ms",
  "[tunnel] [meu-box-compartilhado] reverso ponte não voltou: o túnel reverso não respondeu em 20 s",
  "[tunnel] [meu-box-compartilhado] check: exec pelo mux falhou (255)",
];

test("rede e sono: a linha que nomeia a causa de fora sai dos erros; falha sem causa conhecida continua erro", () => {
  for (const l of DE_FORA) { assert.equal(ehLinhaDeErro(T + l), true, l); assert.equal(ehLinhaDeAmbiente(T + l), true, l); }
  for (const l of DO_APP) { assert.equal(ehLinhaDeErro(T + l), true, l); assert.equal(ehLinhaDeAmbiente(T + l), false, l); }
  // Linha que não é erro não vira ambiente só por falar de rede; a do próprio diagnóstico continua de fora.
  assert.equal(ehLinhaDeAmbiente(T + "[rede] voltou: sem internet por 40 s"), false);
  assert.equal(ehLinhaDeAmbiente(T + "[diagnostico] não foi (HTTP 0): fetch failed"), false);
  const d = montarDiagnostico({ ...base, plataforma: "darwin", log: [...DE_FORA, ...DO_APP].map((l) => T + l) });
  assert.deepEqual(d.erros, DO_APP.map((l) => T + l));
  assert.deepEqual(d.ambiente, DE_FORA.map((l) => T + l));
});

test("rede e sono: repetidas se juntam, ficam as 20 mais novas, e a pasta pessoal não sai do computador", () => {
  const rep = Array.from({ length: 25 }, (_, i) => `2026-12-16T0${i % 10}:00:00.000Z [tunnel] [box] state ready→degraded (falhou após acordar)`);
  assert.deepEqual(montarDiagnostico({ ...base, log: rep }).ambiente, [`${rep.at(-1)} (×25)`]);
  const muitas = Array.from({ length: 60 }, (_, i) => `linha ${i} erro: sem internet`);
  const m = montarDiagnostico({ ...base, log: muitas });
  assert.equal(m.ambiente.length, DIAG_MAX_AMBIENTE);
  assert.equal(m.ambiente.at(-1), "linha 59 erro: sem internet");
  assert.deepEqual(m.erros, []);
  assert.deepEqual(montarDiagnostico({ ...base, log: ["erro ao ler C:\\Users\\Silver\\x: fetch failed"] }).ambiente, ["erro ao ler ~\\x: fetch failed"]);
});

test("o túnel saindo do erro (state error→connecting) é a volta: não conta como erro nem como rede e sono", () => {
  const l = "2026-12-14T20:44:05.625Z [tunnel] [meu-box-compartilhado] state error→connecting (abrindo)";
  assert.equal(ehLinhaDeErro(l), false);
  assert.equal(ehLinhaDeAmbiente(l), false);
  assert.equal(ehLinhaDeErro("2026-12-14T20:44:00.722Z [tunnel] [box] state connecting→error (SSH não conectou)"), true, "entrar no erro continua erro");
});
