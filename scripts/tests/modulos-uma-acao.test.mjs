// Duas ações no mesmo módulo ao mesmo tempo. Em 29 dez 2026 a tela sem abas pediu a página do Admin dos módulos outra
// vez enquanto a primeira tentativa ainda religava o serviço. As duas usam ~/.meu-bot-install/modulo-<id> na máquina: a
// segunda apagou a pasta da primeira, que não achou mais o instalar.sh e saiu com código 127, sem dizer o motivo.
// Aqui o `ssh` e o `scp` são de mentira e a "máquina" é uma pasta temporária; o enviarModulo é o de verdade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import Module, { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HOST = "maquina-de-teste";
const raiz = mkdtempSync(join(tmpdir(), "modulo-acao-"));
const maq = join(raiz, "maquina"), bin = join(raiz, "bin"), feito = join(raiz, "feito.txt");
for (const d of [maq, bin]) mkdirSync(d);
const executavel = (nome, corpo) => { writeFileSync(join(bin, nome), `#!/bin/bash\nwhile [ "$1" != "--" ]; do shift; done; shift\n${corpo}\n`); chmodSync(join(bin, nome), 0o755); };
// O comando roda com o HOME da "máquina". O scp demora para conectar e leva um arquivo por vez, na ordem do nome, como
// o de verdade: é nesse tempo que a pasta sumia debaixo da primeira tentativa.
executavel("ssh", `shift; HOME='${maq}' exec bash -c "$1"`);
executavel("scp", `d='${maq}'/"\${2#*:~/}"; sleep 0.6; for f in "\${1%/.}"/*; do sleep 0.1; cp "$f" "$d" || exit 1; done`);
process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;

const carregar = Module._load;
const electron = { app: { getPath: () => raiz, getAppPath: () => raiz, isPackaged: false }, shell: {} };
Module._load = function (nome, ...r) { return nome === "electron" ? electron : carregar.call(this, nome, ...r); };
const { enviarModulo } = require("../../dist/main/maquina/hostProbe.js");
Module._load = carregar;
const core = require("../../dist/main/modulos/modulos-core.js");
const pagina = require("../../dist/main/modulos/modulos-pagina-core.js");
const { importadosNaoMostrados, pastaLocal } = require("../../dist/main/modulos/modulos-importar-core.js");
test.after(() => rmSync(raiz, { recursive: true, force: true }));

/** Um módulo com os scripts dados e mais quatro arquivos, que o scp leva depois deles. */
function modulo(id, scripts) {
  const pasta = join(raiz, `modulo-${id}`);
  mkdirSync(pasta);
  for (const [nome, corpo] of Object.entries(scripts)) writeFileSync(join(pasta, nome), corpo);
  for (const n of [1, 2, 3, 4]) writeFileSync(join(pasta, `x${n}.mjs`), "");
  return pasta;
}
/** Espera o arquivo chegar ao stage do módulo na "máquina": a primeira tentativa está no meio da cópia. */
async function noStage(id, arquivo) {
  for (let i = 0; i < 1000 && !existsSync(join(maq, ".meu-bot-install", `modulo-${id}`, arquivo)); i++) await new Promise((ok) => setTimeout(ok, 10));
}
const anotado = (quem) => (existsSync(feito) ? readFileSync(feito, "utf8").trim().split("\n") : []).filter((l) => l.endsWith(` ${quem}`));

test("o mesmo pedido de novo, no meio do primeiro: acompanha o que está rodando, e o instalador roda uma vez só", async () => {
  const pasta = modulo("admin", { "instalar.sh": `echo "subiu admin" >> '${feito}'\n` });
  const cmd = 'bash ./instalar.sh && echo "✓ ligado"';
  const primeiro = enviarModulo(HOST, "admin", pasta, cmd);
  await noStage("admin", "x1.mjs");
  const andamento = [];
  const [a, b] = await Promise.all([primeiro, enviarModulo(HOST, "admin", pasta, cmd, (l) => andamento.push(l))]);
  assert.deepEqual([a, b], [{ ok: true, log: ["✓ ligado"] }, { ok: true, log: ["✓ ligado"] }]);
  assert.deepEqual(anotado("admin"), ["subiu admin"], "religar de novo derrubaria a página que acabou de subir");
  assert.equal(andamento.at(-1), "✓ ligado", "quem chegou depois também vê o andamento");
});

test("outra ação no mesmo módulo espera a vez, em vez de apagar os arquivos da que está rodando", async () => {
  const pasta = modulo("vez", { "instalar.sh": `echo "instalou vez" >> '${feito}'\n`, "testar.sh": `[ -f x4.mjs ] && echo "testou vez" >> '${feito}'\n` });
  const ligar = enviarModulo(HOST, "vez", pasta, "bash ./instalar.sh");
  await noStage("vez", "x1.mjs");
  const avisos = [];
  const [a, b] = await Promise.all([ligar, enviarModulo(HOST, "vez", pasta, "bash ./testar.sh", (l) => avisos.push(l))]);
  assert.deepEqual([a.ok, b.ok], [true, true], JSON.stringify([a.log, b.log]));
  assert.deepEqual(anotado("vez"), ["instalou vez", "testou vez"], "na ordem em que foram pedidas");
  assert.match(avisos[0], /esta começa quando ela terminar/, "a pessoa sabe por que está esperando");
});

test("módulos diferentes seguem ao mesmo tempo: um não espera o outro", async () => {
  const sinal = join(raiz, "b-chegou");
  const a = modulo("lado-a", { "instalar.sh": `for i in $(seq 200); do [ -f '${sinal}' ] && exit 0; sleep 0.05; done; exit 9\n` });
  const b = modulo("lado-b", { "instalar.sh": `touch '${sinal}'\n` });
  const [ra, rb] = await Promise.all([enviarModulo(HOST, "lado-a", a, "bash ./instalar.sh"), enviarModulo(HOST, "lado-b", b, "bash ./instalar.sh")]);
  assert.deepEqual([ra, rb], [{ ok: true, log: [] }, { ok: true, log: [] }], "o primeiro só termina se o segundo rodar junto");
});

test("a falha diz o motivo: o erro do instalador chega ao log mesmo com outros comandos depois dele", async () => {
  // O comando de verdade grava a versão e a marca de ligado depois do instalador: o `2>&1` valia só para o último.
  const depois = " && printf 1 > VERSION && touch ligado && echo ligado";
  const [some, cheio] = await Promise.all([
    enviarModulo(HOST, "some", modulo("some", { "outro.sh": "" }), `bash ./instalar.sh${depois}`),
    enviarModulo(HOST, "cheio", modulo("cheio", { "instalar.sh": "echo copiando; echo 'disco cheio' >&2; exit 4\n" }), `bash ./instalar.sh${depois}`),
  ]);
  assert.equal(some.ok, false);
  assert.match(some.log[0], /instalar\.sh/, `o arquivo que faltou: ${JSON.stringify(some.log)}`);
  assert.equal(some.log.at(-1), "o instalador do módulo saiu com código 127");
  assert.match(pagina.fraseDaFalha(some.log), /instalar\.sh.*\(o instalador do módulo saiu com código 127\)$/);
  assert.deepEqual(cheio.log, ["copiando", "disco cheio", "o instalador do módulo saiu com código 4"], "na ordem em que saíram");
});

test("neste Mac também: a pasta que sumiu aparece no erro, e o `||` do teste de conexão não responde por ela", () => {
  const passo = '[ -f ligado ] || { echo "teste=erro ligue o módulo antes de testar"; exit 0; }; echo rodou';
  const rodar = (pasta, cmd) => spawnSync("/bin/bash", ["-c", core.passoLocalSh(pasta, cmd)], { encoding: "utf8" });
  const sumiu = rodar(join(raiz, "nao-existe"), passo);
  assert.notEqual(sumiu.status, 0);
  assert.match(sumiu.stdout, /nao-existe/, "o erro do cd vem na saída, com o caminho");
  assert.doesNotMatch(sumiu.stdout, /teste=|rodou/, "nada do passo roda fora da pasta dele");
  const la = modulo("local", { "instalar.sh": "echo 'sem permissão' >&2; exit 3\n" });
  assert.equal(rodar(la, passo).stdout, "teste=erro ligue o módulo antes de testar\n", "na pasta certa, o passo segue como antes");
  const falhou = rodar(la, "bash ./instalar.sh && touch ligado && echo ligado");
  assert.deepEqual([falhou.status, falhou.stdout, falhou.stderr], [3, "sem permissão\n", ""]);
});

test("fraseDaFalha: a última linha, e junto do código de saída o que veio antes dele", () => {
  assert.equal(pagina.fraseDaFalha(["instalando", "npm: sem rede"]), "npm: sem rede");
  assert.equal(pagina.fraseDaFalha(["falta o Node 20", "", "o instalador do módulo saiu com código 2"]), "falta o Node 20 (o instalador do módulo saiu com código 2)");
  assert.equal(pagina.fraseDaFalha(["o instalador do módulo saiu com código 1"]), "o instalador do módulo saiu com código 1", "sem nada antes, não inventa");
  assert.equal(pagina.fraseDaFalha([]), "o instalador falhou");
  assert.ok(pagina.fraseDaFalha(["x".repeat(5000), "o instalador do módulo saiu com código 1"]).length < 400, "cabe na aba");
});

test("teste de conexão: o script que cai sem a linha final conta com o que disse e com o código", () => {
  assert.equal(core.lerTeste(["ferramenta\tler", "sem resposta do serviço", "o instalador do módulo saiu com código 7"], "x").erro, "sem resposta do serviço (o instalador do módulo saiu com código 7)");
  assert.equal(core.lerTeste(["ferramenta\tler"], "x").erro, "o teste não terminou");
});

/** O modulos.ts de verdade com a máquina, a licença e a cópia do repositório de mentira: um módulo, já instalado e ligado. */
function comModulo(t, { enviarModulo: enviar, noAr = () => true, log = () => {} }) {
  const m = { id: "admin", rotulo: "Admin", versao: "1.0.0", pasta: ".", instalar: "instalar.sh", desinstalar: "desinstalar.sh", testar: "testar.sh", credenciais: [], opcoes: [], gateways: [], requisitos: [], requer: [], repo: null, pagina: { rotulo: "Admin", porta: 8896, caminho: "/" } };
  const copia = mkdtempSync(join(raiz, "copia-"));
  for (const f of [m.instalar, m.testar]) writeFileSync(join(copia, f), "");
  const origem = { url: "https://github.com/dono/meu-bot-admin.git", commit: "a".repeat(40), em: "2026-12-29T22:15:00Z", origem: "link" };
  const responder = (sh) => (sh.includes("pagina token=") ? `pagina token=${"t".repeat(48)} rodando=${noAr() ? 1 : 0} ligado=1` : `origem\tadmin\t${JSON.stringify(origem)}\nFIM=1`);
  const falsos = {
    "../app/variant": { caps: () => ({ addons: [], modulos: null, ponteLocal: false, ponteLocalPedida: false }) }, "../app/settings": { getModulosRepo: () => "" },
    "../licenca/licenca-maquina": { lerLicenca: async () => null }, "../maquina/backend": { log }, "../maquina/tunnel": { ensureForwardExtra: async () => 50001 },
    "../google/planilha": {}, "../whatsapp/whatsapp": { runSsh: async (_h, sh) => ({ code: 0, stdout: responder(sh), stderr: "" }) }, "../maquina/hostProbe": { enviarModulo: enviar },
    "./modulos-repos": { copiaExiste: () => true, garantirRepo: async () => ({ ok: true }), moduloDaCopia: () => ({ produto: "meu-bot-admin", modulo: m }), pastaRepo: () => copia, fraseRepo: () => "", git: async () => ({}), ultimaLinha: () => "" },
    "./modulos-importar-core": { importadosNaoMostrados, pastaLocal, ordemDeLigar: () => ({ ordem: [m.id] }), origensSh: () => "origens", parseOrigens: () => new Map([[m.id, { ...origem, repositorio: "dono/meu-bot-admin" }]]) },
  };
  const alvo = require.resolve("../../dist/main/modulos/modulos.js");
  Module._load = function (nome, pai, ...r) { return nome === "electron" ? electron : pai?.filename === alvo && Object.hasOwn(falsos, nome) ? falsos[nome] : carregar.call(this, nome, pai, ...r); };
  t.after(() => { Module._load = carregar; delete require.cache[alvo]; });
  delete require.cache[alvo];
  return require(alvo);
}

test("a página pedida de novo enquanto religa: um religar só, e as duas abas recebem a mesma página", async (t) => {
  let noAr = false, religou = 0, comecou, soltar;
  const religando = new Promise((ok) => { comecou = ok; }), espera = new Promise((ok) => { soltar = ok; }), log = [];
  const { abrirPaginaModulo } = comModulo(t, {
    noAr: () => noAr, log: (l) => log.push(l),
    enviarModulo: async () => { religou++; comecou(); await espera; noAr = true; return { ok: true, log: ["texto do módulo", "✓ ligado"] }; },
  });
  const primeira = abrirPaginaModulo(HOST, "admin");
  await religando;
  const segunda = abrirPaginaModulo(HOST, "admin");
  await new Promise((ok) => setTimeout(ok, 30)); soltar();
  const [a, b] = await Promise.all([primeira, segunda]);
  assert.equal(religou, 1, "um segundo religar derrubaria a página que acabou de subir");
  assert.deepEqual(a, b);
  assert.match(a.url, /^http:\/\/127\.0\.0\.1:50001\/\?token=t{48}$/);
  assert.match(log.join("\n"), /^\[modulos\] maquina-de-teste: a página de admin tinha parado; religando\n\[modulos\] maquina-de-teste: admin religado em \d+ s$/, "o log conta que parou e que voltou");
  await abrirPaginaModulo(HOST, "admin");
  assert.equal(religou, 1, "no ar, abre sem religar");
});

test("não religou: a aba diz o motivo; o log do app só leva o fim, porque segue no diagnóstico da conta", async (t) => {
  const log = [];
  const { abrirPaginaModulo } = comModulo(t, { noAr: () => false, log: (l) => log.push(l), enviarModulo: async () => ({ ok: false, log: ["falta /Users/fulano/chave", "o instalador do módulo saiu com código 2"] }) });
  await assert.rejects(abrirPaginaModulo(HOST, "admin"), /não consegui religar: falta \/Users\/fulano\/chave \(o instalador do módulo saiu com código 2\)$/);
  assert.match(log.at(-1), /admin não religou: o instalador do módulo saiu com código 2$/);
  assert.doesNotMatch(log.join("\n"), /fulano/);
});

test("testar a conexão: quem entra num teste já em andamento recebe o resultado inteiro, não só o que ouviu", async (t) => {
  const { testarModulo } = comModulo(t, { enviarModulo: async (_h, _id, _pasta, _cmd, onLine) => { onLine("teste=ok"); return { ok: true, log: ["ferramenta\tler\tLê as mensagens", "teste=ok"] }; } });
  const r = await testarModulo(HOST, "admin");
  assert.deepEqual([r.ok, r.ferramentas.length], [true, 1]);
});
