import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const core = require("../../dist/main/modulos/modulos-core.js");
const mb = require("../../backend-colima/modulos.js");
const { capsFor, parseFichaExterna, ADDONS } = require("../../dist/main/app/variant-core.js");
const { produtosDeModulos } = require("../../dist/main/modulos/modulos-fonte-core.js");

const MANIFESTO = {
  produto: "meu-bot-diego",
  modulos: [
    { id: "buffer-mcp", rotulo: "Buffer", versao: "1.0.0", credenciais: [{ chave: "BUFFER_API_KEY", rotulo: "Chave do Buffer" }], opcoes: [{ chave: "perfis", rotulo: "Perfis", tipo: "texto", padrao: "whatsapp" }, { chave: "ligado", tipo: "booleano", padrao: true }, { chave: "hora", tipo: "numero", padrao: 9 }] },
    { id: "whatsapp-rene", rotulo: "Agente do WhatsApp (rene)", versao: "0.2.1", pasta: "whatsapp-rene", gateways: ["hermes", "telegram"], requisitos: ["WhatsApp pelo Hermes"] },
  ],
};

test("parseManifesto: completa padrões, filtra lixo e recusa o que quebraria a máquina", () => {
  const m = core.parseManifesto(MANIFESTO);
  assert.equal(m.produto, "meu-bot-diego");
  const [b, w] = m.modulos;
  assert.deepEqual([b.pasta, b.instalar, b.desinstalar], ["buffer-mcp", "instalar.sh", "desinstalar.sh"]);
  assert.deepEqual(b.opcoes.map((o) => [o.chave, o.tipo, o.padrao]), [["perfis", "texto", "whatsapp"], ["ligado", "booleano", true], ["hora", "numero", 9]]);
  assert.deepEqual(w.gateways, ["hermes"], "gateway desconhecido fica de fora");
  const ruim = (patch, re) => assert.throws(() => core.parseManifesto({ ...MANIFESTO, modulos: [{ ...MANIFESTO.modulos[0], ...patch }] }), re);
  ruim({ id: "../x" }, /id inválido/);
  ruim({ versao: "1.0" }, /x\.y\.z/);
  ruim({ pasta: "../fora" }, /pasta inválida/);
  ruim({ instalar: "rm -rf.sh" }, /instalar\/desinstalar/);
  assert.throws(() => core.parseManifesto({ ...MANIFESTO, produto: "diego" }), /meu-bot-<nome>/);
  assert.throws(() => core.parseManifesto({ ...MANIFESTO, modulos: [MANIFESTO.modulos[0], MANIFESTO.modulos[0]] }), /repetido/);
  assert.throws(() => core.parseManifesto({ ...MANIFESTO, modulos: [] }), /nenhum módulo/);
});

test("backend: bloqueadas do turno.json viram a união dos módulos do perfil; o que não é nome de ferramenta fica de fora", () => {
  const base = mkdtempSync(join(tmpdir(), "modulos-bloq-")); const conf = mkdtempSync(join(tmpdir(), "modulos-bloq-conf-"));
  const mod = (id, turno, ligado = true) => { mkdirSync(join(base, id), { recursive: true }); writeFileSync(join(base, id, "turno.json"), JSON.stringify(turno)); if (ligado) writeFileSync(join(base, id, "ligado"), ""); };
  const ok = (p) => p === "meu-bot-compartilhado";
  mod("claude-code", { produto: "meu-bot-compartilhado", perfis: ["agente"], mcp: { computador: { command: "ssh-mcp-stdio" } }, bloqueadas: ["Bash", "Write", "Edit", "Bash", "mcp__navegador__click", "Bash(rm *)", "a,b", "com espaço", "", 7, null, "--flag"] });
  mod("outro", { produto: "meu-bot-compartilhado", perfis: ["*"], bloqueadas: ["Task", "Write"] });
  mod("desligado", { produto: "meu-bot-compartilhado", perfis: ["agente"], bloqueadas: ["Read"] }, false);
  mod("sem-licenca", { produto: "meu-bot-outro", perfis: ["agente"], bloqueadas: ["Glob"] });
  mod("torto", { produto: "meu-bot-compartilhado", perfis: ["agente"], bloqueadas: "Bash,Grep" });
  mod("zz-grande", { produto: "meu-bot-compartilhado", perfis: ["agente"], bloqueadas: Array.from({ length: 60 }, (_, i) => `F${i}`) });
  const a = mb.paraPerfil("agente", ok, { base, conf });
  assert.deepEqual(a.ids, ["claude-code", "outro", "torto", "zz-grande"]);
  assert.deepEqual(a.bloqueadas.slice(0, 5), ["Bash", "Write", "Edit", "mcp__navegador__click", "Task"], "união na ordem dos módulos, sem repetir, sem padrão nem lixo");
  assert.equal(a.bloqueadas.length, 5 + 40, "cada módulo entra com no máximo 40 nomes");
  assert.ok(!a.bloqueadas.includes("Read") && !a.bloqueadas.includes("Glob") && !a.bloqueadas.includes("Grep"), "desligado, sem licença e campo torto não bloqueiam nada");
  assert.deepEqual(a.bloqueadasRecusadas, ["claude-code: 7 de 12 não são nomes de ferramenta (nome inteiro, sem parênteses, vírgula ou espaço)", "torto: bloqueadas não é lista", "zz-grande: só os 40 primeiros de 60 valem"], "o que não valeu vai para o log, por módulo");
  const w = mb.paraPerfil("whatsapp", ok, { base, conf });
  assert.deepEqual([w.bloqueadas, w.bloqueadasRecusadas], [["Task", "Write"], []], "só os módulos daquele perfil; lista inteira não gera aviso");
  assert.deepEqual(mb.paraPerfil("agente", () => false, { base, conf }).bloqueadas, []);
  assert.deepEqual(mb.paraPerfil("agente", ok, { base: join(base, "nao-existe"), conf }).bloqueadas, []);
  // A lista do nível do WhatsApp e a do módulo vão juntas em --disallowedTools: um argumento só, separado por vírgula.
  const juntas = mb.unirBloqueadas(["Bash", "BashOutput", "KillShell", "Task"], ["Task", "Write"]);
  assert.deepEqual(juntas, ["Bash", "BashOutput", "KillShell", "Task", "Write"]);
  assert.deepEqual(mb.unirBloqueadas([], undefined, "Bash", [null, "Edit"]), ["Edit"]);
  assert.ok(!/[\s()]/.test(juntas.join(",")));
  // A união filtra pelo formato de nome: as listas do nível do WhatsApp têm de passar inteiras (um padrão posto lá sumiria calado).
  const nivel = require("../../backend-colima/nivel-ferramentas.js");
  for (const n of ["conversa", "consulta", "age"]) assert.deepEqual(mb.unirBloqueadas(nivel.ferramentasBloqueadas(n)), nivel.ferramentasBloqueadas(n), `nível ${n}`);
  assert.ok(nivel.ferramentasBloqueadas("conversa").length > 0);
});

test("backend: o server.js une as bloqueadas do nível às dos módulos antes de chamar o Claude", () => {
  const src = readFileSync(new URL("../../backend-colima/server.js", import.meta.url), "utf8");
  const iModulos = src.indexOf("doModulo = modulosDoPerfil(name, nivelTurno)");
  const iUniao = src.indexOf("const bloqueadas = modulos.unirBloqueadas(bloqueadasNivel, doModulo.bloqueadas)");
  const iChamada = src.indexOf("const call = () => runClaude(");
  assert.ok(iModulos > 0 && iUniao > iModulos && iChamada > iUniao, "a união vem depois de modulosDoPerfil e antes de runClaude");
  assert.match(src.slice(iChamada, iChamada + 400), /\bbloqueadas\b/);
  assert.match(src, /args\.push\('--disallowedTools', bloqueadas\.join\(','\)\)/);
  assert.match(src, /bloqueadas recusadas no turno \$\{name\}: \$\{doModulo\.bloqueadasRecusadas\.join/, "o que foi recusado vai para o log");
});

test("estado: só os nomes das chaves saem da máquina; opções corrompidas viram vazio; versão compara", () => {
  const op = Buffer.from(JSON.stringify({ perfis: "whatsapp", hora: 9, x: { y: 1 } })).toString("base64");
  const e = core.parseEstado(`mod=buffer-mcp ligado=1 versao=1.0.0 preenchidas=BUFFER_API_KEY,lixo, opcoes=${op}\nmod=whatsapp-rene ligado=0 versao= preenchidas= opcoes=\nmod=../x ligado=1 versao=1 preenchidas= opcoes=\n`);
  assert.deepEqual(e["buffer-mcp"], { ligado: true, versao: "1.0.0", preenchidas: ["BUFFER_API_KEY"], opcoes: { perfis: "whatsapp", hora: 9 } });
  assert.deepEqual(e["whatsapp-rene"], { ligado: false, versao: null, preenchidas: [], opcoes: {} });
  assert.equal(Object.keys(e).length, 2);
  assert.equal(core.desatualizado("1.0.0", "1.0.1"), true);
  assert.equal(core.desatualizado("1.10.0", "1.9.9"), false);
  assert.equal(core.desatualizado(null, "1.0.0"), false, "nunca instalado não é desatualizado");
});

test("opções: padrões + o que havia + o patch, com tipo conferido", () => {
  const [b] = core.parseManifesto(MANIFESTO).modulos;
  assert.deepEqual(core.mesclarOpcoes(b, { hora: 7 }, { perfis: " whatsapp,agente " }), { perfis: "whatsapp,agente", ligado: true, hora: 7 });
  assert.deepEqual(core.mesclarOpcoes(b, {}, { hora: "10" }), { perfis: "whatsapp", ligado: true, hora: 10 });
  assert.throws(() => core.mesclarOpcoes(b, {}, { ligado: "sim" }), /sim ou não/);
  assert.throws(() => core.mesclarOpcoes(b, {}, { outra: 1 }), /desconhecida/);
});

const semPython = spawnSync("python3", ["--version"]).status !== 0 ? "sem python3" : false;
test("credenciais: grava 0600 na máquina, valor vazio apaga, só chaves do manifesto, nada impresso", { skip: semPython }, () => {
  const home = mkdtempSync(join(tmpdir(), "modulos-home-"));
  const [b] = core.parseManifesto(MANIFESTO).modulos;
  const run = (sh) => spawnSync("bash", ["-c", sh], { env: { ...process.env, HOME: home }, encoding: "utf8" });
  const segredo = "sk-a=b c#'\"$x";
  let r = run(core.credenciaisSh(b, { BUFFER_API_KEY: segredo }));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), "cred=ok", "o valor nunca aparece na saída");
  const f = join(home, ".config", "meu-bot", "modulos", "buffer-mcp.env");
  assert.equal(statSync(f).mode & 0o777, 0o600);
  assert.equal(mb.lerEnv(f).BUFFER_API_KEY, segredo, "o backend lê o mesmo valor, cru");
  r = run(core.estadoSh(["buffer-mcp"]));
  assert.deepEqual(core.parseEstado(r.stdout)["buffer-mcp"].preenchidas, ["BUFFER_API_KEY"]);
  run(core.credenciaisSh(b, { BUFFER_API_KEY: "" }));
  assert.deepEqual(mb.lerEnv(f), {});
  assert.throws(() => core.credenciaisSh(b, { OUTRA: "x" }), /desconhecida/);
  assert.throws(() => core.credenciaisSh(b, { BUFFER_API_KEY: "a\nb" }), /uma linha/);
});

test("backend: só módulos ligados, do perfil e liberados pela licença; ${VAR} das chaves só no arquivo do turno", () => {
  const base = mkdtempSync(join(tmpdir(), "modulos-base-")); const conf = mkdtempSync(join(tmpdir(), "modulos-conf-"));
  const mod = (id, turno, ligado = true) => { mkdirSync(join(base, id), { recursive: true }); writeFileSync(join(base, id, "turno.json"), JSON.stringify(turno)); if (ligado) writeFileSync(join(base, id, "ligado"), ""); };
  mod("buffer-mcp", { produto: "meu-bot-diego", perfis: ["whatsapp", "agente"], mcp: { buffer: { type: "http", url: "https://mcp.buffer.com/mcp", headers: { Authorization: "Bearer ${BUFFER_API_KEY}" } }, "nome ruim": {} } });
  mod("whatsapp-rene", { produto: "meu-bot-diego", perfis: ["whatsapp"], regras: "regras.md", acao: { padroes: ["^(pode |)(cria|faz)", "[invalida"], maxTurns: 50, adendo: "Execute em silêncio." } });
  writeFileSync(join(base, "whatsapp-rene", "regras.md"), "Responda curto.\n");
  mod("desligado", { produto: "meu-bot-diego", perfis: ["whatsapp"], regras: "regras.md" }, false);
  mod("de-outro", { produto: "meu-bot-outro", perfis: ["*"], mcp: { x: { command: "x" } } });
  writeFileSync(join(conf, "buffer-mcp.env"), "BUFFER_API_KEY=sk-123\n");
  const ok = (p) => p === "meu-bot-diego";
  const w = mb.paraPerfil("whatsapp", ok, { base, conf });
  assert.deepEqual(w.ids, ["buffer-mcp", "whatsapp-rene"]);
  assert.deepEqual(Object.keys(w.mcp), ["buffer"]);
  assert.equal(w.mcp.buffer.headers.Authorization, "Bearer sk-123");
  assert.deepEqual(w.regras, ["Responda curto."]);
  assert.equal(w.acoes.length, 1);
  assert.deepEqual(mb.ajusteDaAcao(w.acoes, "Pode criar a planilha?"), { maxTurns: 50, adendo: "Execute em silêncio." });
  assert.equal(mb.ajusteDaAcao(w.acoes, "tudo bem?"), null);
  assert.deepEqual(mb.paraPerfil("agente", ok, { base, conf }).ids, ["buffer-mcp"]);
  assert.deepEqual(mb.paraPerfil("whatsapp", () => false, { base, conf }).ids, [], "sem o add-on na licença, nada entra");
  const f = mb.arquivoMcp(w.mcp, { base });
  assert.equal(statSync(f).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(readFileSync(f, "utf8")).mcpServers.buffer.url, "https://mcp.buffer.com/mcp");
  assert.deepEqual(mb.paraPerfil("whatsapp", ok, { base: join(base, "nao-existe"), conf }).ids, []);
  assert.ok(existsSync(f));
});

test("backend: provedores de um módulo só entram com o módulo ligado e liberado pela licença; só endpoints compatíveis com OpenAI", () => {
  const base = mkdtempSync(join(tmpdir(), "modulos-prov-"));
  const mod = (id, produto, provedores, ligado = true) => { mkdirSync(join(base, id), { recursive: true }); writeFileSync(join(base, id, "turno.json"), JSON.stringify({ produto, perfis: [] })); if (provedores !== undefined) writeFileSync(join(base, id, "provedores.json"), typeof provedores === "string" ? provedores : JSON.stringify(provedores)); if (ligado) writeFileSync(join(base, id, "ligado"), ""); };
  mod("motor-x", "meu-bot-x", [{ name: "motor-x", type: "openai", base_url: "http://127.0.0.1:8646/v1", model: "x-1" }, { name: "agente", type: "claude" }, null, "lixo"]);
  mod("desligado", "meu-bot-x", [{ name: "d", type: "openai", base_url: "http://127.0.0.1:1/v1" }], false);
  mod("sem-licenca", "meu-bot-outro", [{ name: "o", type: "openai", base_url: "http://127.0.0.1:1/v1" }]);
  mod("quebrado", "meu-bot-x", "{lixo");
  mod("sem-arquivo", "meu-bot-x", undefined);
  const ok = (p) => p === "meu-bot-x";
  assert.deepEqual(mb.provedores(ok, { base }), [{ name: "motor-x", type: "openai", base_url: "http://127.0.0.1:8646/v1", model: "x-1", modulo: "motor-x" }]);
  assert.deepEqual(mb.provedores(() => false, { base }), []);
  // Chave: só a das credenciais do próprio módulo; literal no arquivo e nome de variável sem valor ali não valem.
  const conf = mkdtempSync(join(tmpdir(), "modulos-prov-conf-"));
  mod("com-chave", "meu-bot-x", [{ name: "nuvem", type: "openai", base_url: "https://api.exemplo.invalid/v1", key_env: "NUVEM_KEY", key: "literal" }, { name: "outra", type: "openai", base_url: "https://b.invalid/v1", key_env: "XAI_API_KEY" }]);
  writeFileSync(join(conf, "com-chave.env"), "NUVEM_KEY=sk-do-modulo\n");
  const comChave = mb.provedores(ok, { base, conf }).filter((p) => p.modulo === "com-chave");
  assert.deepEqual(comChave, [{ name: "nuvem", type: "openai", base_url: "https://api.exemplo.invalid/v1", key: "sk-do-modulo", modulo: "com-chave" }, { name: "outra", type: "openai", base_url: "https://b.invalid/v1", modulo: "com-chave" }]);
  assert.deepEqual(mb.provedores(ok, { base: join(base, "nao-existe") }), []);
});

test("produto de módulos fixo: nenhum app do core tem (é de app derivado, pela ficha); o add-on está no catálogo e na cópia do backend", () => {
  for (const v of ["client", "client-staging", "admin"]) assert.equal(capsFor(v).modulos, null, v);
  // Uma ficha de fora liga o produto fixo. O exemplo é a do meu-bot-diego-staging, app aposentado em 29 dez 2026 (os
  // módulos dele hoje entram pela licença); a ficha continua servindo de caso de teste.
  const diego = parseFichaExterna({ nome: "meu-bot-diego-staging", bundleId: "local.meu-bot-diego.staging", canal: "staging", portaLocal: 8794, portaWsl: 2294, portaMcp: 7836, herdaDe: "meu-bot-staging", abreEm: "modulos", modulos: "meu-bot-diego", addon: "meu-bot-diego" });
  assert.equal(diego.ok, true, diego.erro);
  assert.deepEqual([diego.produto.caps.modulos, diego.produto.abreEm], ["meu-bot-diego", "modulos"]);
  assert.ok(ADDONS.some((a) => a.nome === "meu-bot-diego"));
  // Add-ons com módulos por licença: o Financeiro, do repositório público meu-bot-finance (issue #312), e o Grok (xAI),
  // do repositório privado meu-bot-grok (o Grok saiu do produto base e virou módulo opcional). O meu-bot-diego também:
  // com o add-on na licença, o Sendfy e o Salvy aparecem na página Módulos de qualquer app de cliente, sem o app derivado.
  assert.deepEqual(ADDONS.filter((a) => a.modulos).map((a) => a.nome), ["meu-bot-finance", "meu-bot-diego", "meu-bot-grok", "meu-bot-video", "meu-bot-compartilhado"]);
  assert.deepEqual(produtosDeModulos(null, ADDONS, (n) => n === "meu-bot-diego"), ["meu-bot-diego"], "no meu-bot comum (sem produto fixo), o add-on na licença basta");
  assert.deepEqual(produtosDeModulos(null, ADDONS, () => false), [], "sem o add-on na licença, o produto não aparece");
  assert.deepEqual(produtosDeModulos("meu-bot-compartilhado", ADDONS, (n) => n === "meu-bot-diego"), ["meu-bot-compartilhado", "meu-bot-diego"], "no Compartilhado, depois do produto fixo dele");
  for (const v of ["client", "client-staging"]) assert.deepEqual(capsFor(v).addons.map((a) => [a.nome, a.modulos]), ADDONS.map((a) => [a.nome, a.modulos]), v);
  assert.ok(require("../../backend-colima/licenca.js").produtoOk({ plan: "free", status: "active", produtos: ["meu-bot-diego"] }, "meu-bot-diego"));
});

test("ficha do módulo no manifesto: categoria, exemplos, guia (só https), testar e passos válidos; o resto cai", () => {
  const { parseManifesto, lerTeste } = require("../../dist/main/modulos/modulos-core.js");
  const { modulos: [m] } = parseManifesto({ produto: "meu-bot-diego", modulos: [{
    id: "salvy-mcp", versao: "1.0.0", categoria: "Telefonia", exemplos: ["Quanto está a fatura?", "", 3], testar: "testar.sh",
    opcoes: [{ chave: "retornoLogin", tipo: "texto" }],
    guia: { paraQue: "Linhas e faturas", cuidados: ["Confirme antes"], completo: "https://docs.salvy.com.br/mcp-guide" },
    passos: [
      { id: "ligar", titulo: "Ligar", conclui: "ligado" },
      { id: "colar", titulo: "Colar o endereço", conclui: "opcao:retornoLogin" },
      { id: "x", conclui: "rodar-script" }, { id: "ligar", conclui: "manual" }, { id: "y", conclui: "opcao:naoexiste" },
      { id: "perguntar", titulo: "Primeira pergunta", conclui: "manual", pergunta: "Quanto está a fatura?" },
    ],
  }] });
  assert.equal(m.categoria, "Telefonia"); assert.deepEqual(m.exemplos, ["Quanto está a fatura?"]); assert.equal(m.testar, "testar.sh");
  assert.equal(m.guia.completo, "https://docs.salvy.com.br/mcp-guide");
  assert.deepEqual(m.passos.map((p) => p.id), ["ligar", "colar", "perguntar"], "conclui desconhecido, id repetido e opção inexistente caem");
  assert.equal(m.passos[2].botao, "Feito");
  const sem = parseManifesto({ produto: "meu-bot-diego", modulos: [{ id: "a-b", versao: "1.0.0", guia: { completo: "javascript:alert(1)" } }] }).modulos[0];
  assert.equal(sem.guia.completo, null); assert.equal(sem.testar, null); assert.deepEqual(sem.passos, []);
  assert.throws(() => parseManifesto({ produto: "meu-bot-diego", modulos: [{ id: "a-b", versao: "1.0.0", testar: "../x.sh" }] }), /testar/);
  // Saída do testar.sh
  const t = lerTeste(["Testando…", "ferramenta\tlist_phone_accounts\tLista as linhas", "ferramenta\tget_invoice", "ferramenta\tlist_phone_accounts\tdup", "teste=ok"], "2026-11-17T10:00:00Z");
  assert.equal(t.ok, true); assert.deepEqual(t.ferramentas.map((f) => f.nome), ["list_phone_accounts", "get_invoice"]);
  assert.deepEqual(lerTeste(["teste=erro o login venceu"], "x"), { ok: false, em: "x", ferramentas: [], erro: "o login venceu" });
  assert.equal(lerTeste(["caiu no meio"], "x").erro, "caiu no meio", "sem a linha final conta como erro");
});

test("ficha do módulo (renderer): selo, tempo e passos pelo estado", async () => {
  const { situacao, tempoDesde, passoFeito } = await import("../../dist/renderer/modulos/modulos-ficha.js");
  const base = { versao: "1.0.0", desatualizado: false, testar: "testar.sh", teste: null, credenciais: [{ chave: "K" }], estado: { ligado: false, versao: null, preenchidas: [], opcoes: {} } };
  assert.equal(situacao(base).texto, "Desligado");
  const ligado = { ...base, estado: { ...base.estado, ligado: true, versao: "1.0.0", preenchidas: ["K"] } };
  assert.deepEqual(situacao(ligado), { texto: "Ligado", classe: "pill-on" }, "sem teste feito também é ligado");
  assert.equal(situacao({ ...ligado, teste: { ok: true, em: "", ferramentas: [], erro: null } }).texto, "Ligado");
  assert.equal(situacao({ ...ligado, teste: { ok: false, em: "", ferramentas: [], erro: "x" } }).classe, "pill-off");
  assert.equal(situacao({ ...ligado, desatualizado: true, versao: "1.1.0" }).texto, "Atualização disponível (1.1.0)");
  assert.equal(tempoDesde("2026-11-17T10:00:00Z", Date.parse("2026-11-17T13:00:00Z")), "há 3 h");
  assert.equal(passoFeito({ id: "a", conclui: "credenciais" }, base, []), false);
  assert.equal(passoFeito({ id: "a", conclui: "credenciais" }, ligado, []), true);
  assert.equal(passoFeito({ id: "a", conclui: "testado" }, ligado, []), false);
  assert.equal(passoFeito({ id: "a", conclui: "opcao:x" }, { ...ligado, estado: { ...ligado.estado, opcoes: { x: "" } } }, []), false);
  assert.equal(passoFeito({ id: "m", conclui: "manual" }, base, ["m"]), true);
});

test("página Módulos (renderer): abre com produto de módulos, em máquina por SSH ou no app com abas (o módulo da cobrinha); página única sem produto fica de fora", async () => {
  const { paginaModulos } = await import("../../dist/renderer/modulos/modulos-crm.js");
  assert.deepEqual(paginaModulos({ produtoFixo: true, addonEmVigor: false, remoto: false, cobrinha: false }), { visivel: true, temProdutos: true }, "produto fixo do app, até em Este Mac");
  assert.deepEqual(paginaModulos({ produtoFixo: false, addonEmVigor: true, remoto: true, cobrinha: true }), { visivel: true, temProdutos: true }, "add-on com módulos em vigor");
  assert.deepEqual(paginaModulos({ produtoFixo: false, addonEmVigor: false, remoto: true, cobrinha: false }), { visivel: true, temProdutos: false }, "só o CRM: máquina por SSH sem produto");
  assert.deepEqual(paginaModulos({ produtoFixo: false, addonEmVigor: false, remoto: false, cobrinha: true }), { visivel: true, temProdutos: false }, "Este Mac sem produto: a página existe pelo módulo da cobrinha (e é a tela sem abas)");
  assert.deepEqual(paginaModulos({ produtoFixo: false, addonEmVigor: false, remoto: false, cobrinha: false }), { visivel: false, temProdutos: false }, "página única sem produto");
});

test("módulo Jogo da cobrinha (renderer): a tela sem abas é a página Módulos por padrão; a cobrinha só com o módulo ligado ou onde não há Módulos", async () => {
  const { telaVazia, cartaoCobrinha, COBRINHA } = await import("../../dist/renderer/modulos/modulos-cobrinha.js");
  assert.equal(telaVazia({ cobrinha: false, temModulos: true, modulo: false }), "modulos", "o padrão: fechar todas as abas traz Módulos");
  assert.equal(telaVazia({ cobrinha: true, temModulos: true, modulo: false }), "cobrinha", "a pessoa ligou o módulo");
  assert.equal(telaVazia({ cobrinha: false, temModulos: false, modulo: false }), "cobrinha", "app sem a página Módulos: não há onde escolher, fica como sempre foi");
  assert.equal(telaVazia({ cobrinha: true, temModulos: false, modulo: false }), "cobrinha");
  assert.equal(telaVazia({ cobrinha: null, temModulos: true, modulo: false }), "nada", "configurações ainda não lidas: nem uma nem outra");
  assert.equal(telaVazia({ cobrinha: false, temModulos: null, modulo: false }), "nada", "janela abrindo: ainda não se sabe se há Módulos");
  assert.equal(telaVazia({ cobrinha: true, temModulos: null, modulo: false }), "cobrinha", "ligado, é a cobrinha com ou sem Módulos");
  // O cartão começa em Instalar (o módulo se instala, como o Tema pelo chat); instalado, a ficha liga e desliga e "Meus módulos" remove.
  const mod = (o = {}) => ({ estado: { ligado: true }, desatualizado: false, testar: null, teste: null, versao: "0.1.0", ...o });
  const acoes = (v) => v.acoes.map((a) => [a.acao, a.rotulo, a.principal]);
  const fora = cartaoCobrinha("fora", false);
  assert.deepEqual(fora.selo, { texto: "Grátis", classe: "" }); assert.deepEqual(acoes(fora), [["instalar", "Instalar", true]]);
  assert.match(fora.linha, /esta página \(o padrão\)/); assert.match(fora.linha, /o módulo já sai ligado/);
  const on = cartaoCobrinha(mod(), true);
  assert.deepEqual(on.selo, { texto: "Ligado", classe: "pill-on" }); assert.deepEqual(acoes(on), [["desligar-modulo", "Desligar", false], ["abrir", "Abrir o módulo", false]]);
  assert.match(on.linha, /a cobrinha/); assert.match(on.linha, /desligue aqui ou remova em Meus módulos/);
  const off = cartaoCobrinha(mod({ estado: { ligado: false } }), false);
  assert.deepEqual(off.selo, { texto: "Desligado", classe: "" }); assert.deepEqual(acoes(off), [["ligar", "Ligar", true], ["abrir", "Abrir o módulo", false]]); assert.match(off.linha, /esta página \(o padrão\)/);
  assert.equal(cartaoCobrinha(mod({ desatualizado: true, versao: "0.2.0" }), true).selo.texto, "Atualização disponível (0.2.0)");
  // Sem a lista da máquina vale o que o app já sabia; o que ele não sabe, não oferece instalar por cima.
  for (const m of ["lendo", "sem-resposta"]) { assert.deepEqual(cartaoCobrinha(m, false).acoes, [], m); assert.deepEqual(cartaoCobrinha(m, true).selo, { texto: "Ligado", classe: "pill-on" }, m); assert.deepEqual(cartaoCobrinha(m, true).acoes, [], m); }
  assert.match(cartaoCobrinha("lendo", false).linha, /Vendo se o módulo já está nesta máquina/); assert.match(cartaoCobrinha("sem-resposta", false).linha, /Não consegui ver/);
  const { TUTORIAIS } = await import("../../dist/renderer/lib/tutoriais.js");
  assert.ok(TUTORIAIS.some((t) => t.id === COBRINHA.tutorial), "o \"Como funciona\" do cartão abre um tutorial que existe");
});

test("tela sem abas com a página de um módulo (renderer): a escolha da ficha vem antes da cobrinha e cai se o módulo for desligado", async () => {
  const { telaVazia, cartaoCobrinha, chaveDaTelaVazia, lerTelaVazia, telaVaziaVale } = await import("../../dist/renderer/modulos/modulos-cobrinha.js");
  for (const cobrinha of [false, true, null]) assert.equal(telaVazia({ cobrinha, temModulos: true, modulo: true }), "modulo");
  assert.equal(telaVazia({ cobrinha: false, temModulos: null, modulo: true }), "nada", "janela abrindo: espera");
  assert.equal(telaVazia({ cobrinha: false, temModulos: false, modulo: true }), "cobrinha", "app sem a página Módulos: não abre módulo");
  const jogo = { id: "mario-realism", rotulo: "Jogo" };
  assert.deepEqual(lerTelaVazia(JSON.stringify([jogo])), jogo);
  for (const ruim of [null, "", "{", "[]", '[{"id":"../x"}]']) assert.equal(lerTelaVazia(ruim), null);
  assert.notEqual(chaveDaTelaVazia("a"), chaveDaTelaVazia("b"), "a escolha é por máquina");
  assert.equal(telaVaziaVale(jogo, [{ id: jogo.id, ligado: true }]), true);
  assert.equal(telaVaziaVale(jogo, [{ id: jogo.id, ligado: false }]), false, "desligado: a tela volta ao que era");
  assert.equal(telaVaziaVale(jogo, []), true, "não veio na lista: a máquina pode só não ter respondido");
  const instalado = { estado: { ligado: true }, desatualizado: false, testar: null, teste: null, versao: "0.1.0" };
  const c = cartaoCobrinha(instalado, true, "Jogo");
  assert.match(c.linha, /Jogo/); assert.deepEqual(c.acoes.map((a) => [a.acao, a.rotulo, a.principal]), [["usar", "Usar a cobrinha", true], ["desligar-modulo", "Desligar", false], ["abrir", "Abrir o módulo", false]], "com a cobrinha instalada, um clique a põe no lugar do módulo");
  const semEla = cartaoCobrinha("fora", false, "Jogo");
  assert.match(semEla.linha, /Ao fechar todas as abas: Jogo\./); assert.deepEqual(semEla.acoes.map((a) => a.acao), ["instalar"], "sem o módulo, o cartão segue em Instalar e diz o que a tela mostra hoje");
});

test("abrir ao fechar todas as abas: marcado por padrão no módulo ligado pela primeira vez", async () => {
  const { telaVaziaPadrao, telaVaziaEhPadrao, guardarTelaVazia, lerTelaVazia } = await import("../../dist/renderer/modulos/modulos-cobrinha.js");
  const mod = (id, x = {}) => ({ id, rotulo: id.toUpperCase(), ligado: true, temPagina: true, ...x });
  const e = { vistos: [], daPessoa: false, cobrinha: false, modulos: [mod("a")] };
  assert.deepEqual(telaVaziaPadrao(e), { vistos: ["a"], marcar: { id: "a", rotulo: "A" } });
  assert.deepEqual(telaVaziaPadrao({ ...e, vistos: ["a"] }), { vistos: ["a"], marcar: null }, "quem desmarcou não o vê voltar");
  assert.deepEqual(telaVaziaPadrao({ ...e, vistos: null }), { vistos: ["a"], marcar: null }, "o que já estava ligado antes do padrão fica como está");
  assert.deepEqual(telaVaziaPadrao({ ...e, vistos: ["a"], modulos: [mod("a"), mod("b")] }).marcar, { id: "b", rotulo: "B" }, "o mais novo troca o que era só o padrão");
  assert.deepEqual(telaVaziaPadrao({ ...e, daPessoa: true }), { vistos: ["a"], marcar: null }, "a escolha da pessoa fica");
  assert.equal(telaVaziaPadrao({ ...e, cobrinha: true }).marcar, null, "a cobrinha ligada fica");
  for (const x of [{ ligado: false }, { temPagina: false }]) assert.deepEqual(telaVaziaPadrao({ ...e, modulos: [mod("a", x)] }), { vistos: [], marcar: null });
  const m = { id: "a", rotulo: "A" };
  assert.deepEqual(lerTelaVazia(guardarTelaVazia(m, true)), m);
  assert.equal(telaVaziaEhPadrao(guardarTelaVazia(m, true)), true);
  for (const raw of [guardarTelaVazia(m, false), JSON.stringify([m]), null, "{"]) assert.equal(telaVaziaEhPadrao(raw), false);
});

test("cartão do CRM em Já incluído (renderer): situação, plano, Este Mac e números", async () => {
  const { cartaoCrm } = await import("../../dist/renderer/modulos/modulos-crm.js");
  const info = { available: true, installed: true, configured: false, streakKey: false, motor: null, pipelineKey: null, pipelineName: null, silencioMin: 10, criarSemPerguntar: false, savedAt: null };
  const base = { remoto: true, acesso: "ok", produto: "meu-bot", info, local: null, erroConsulta: null, instalando: false, log: [], erroInstalacao: null };
  // Este Mac: o CRM não funciona aqui, então não há cartão, mesmo que sobre estado de outra consulta.
  assert.equal(cartaoCrm({ ...base, remoto: false }), null);
  // Não instalado: oferece instalar, e só isso.
  const fora = cartaoCrm({ ...base, info: { ...info, installed: false } });
  assert.equal(fora.selo.texto, "Não instalado");
  assert.deepEqual(fora.acoes, ["instalar"]);
  assert.equal(fora.aviso, null);
  const falhou = cartaoCrm({ ...base, info: { ...info, installed: false }, erroInstalacao: "sem espaço em disco" });
  assert.deepEqual(falhou.aviso, { texto: "A instalação falhou: sem espaço em disco", ruim: true });
  assert.deepEqual(falhou.acoes, ["instalar"], "dá para tentar de novo");
  // Instalando: o progresso do instalador, sem botão.
  const inst = cartaoCrm({ ...base, info: { ...info, installed: false }, instalando: true, log: ["copiando", "instalando a skill"] });
  assert.equal(inst.selo.texto, "Instalando…");
  assert.deepEqual(inst.log, ["copiando", "instalando a skill"]);
  assert.deepEqual(inst.acoes, []);
  // Sem o plano: diz por quê e não oferece instalar (nem com o CRM fora da máquina).
  for (const [acesso, re] of [["free", /plano Pro/], ["expired", /venceu/], ["unknown", /ler o plano/], ["assinatura", /assinatura do meu-bot/]]) {
    const v = cartaoCrm({ ...base, acesso, info: { ...info, installed: false } });
    assert.match(v.aviso.texto, re, acesso);
    assert.deepEqual(v.acoes, [], acesso);
    assert.equal(v.selo.texto, "Não instalado", acesso);
  }
  // Licença ou máquina ainda não responderam: nada de botão; a consulta que falhou aparece.
  assert.deepEqual(cartaoCrm({ ...base, acesso: null }).acoes, []);
  assert.equal(cartaoCrm({ ...base, info: null }).selo.texto, "Verificando…");
  assert.deepEqual(cartaoCrm({ ...base, info: null, erroConsulta: "ssh caiu" }).aviso, { texto: "Não deu para consultar a máquina: ssh caiu", ruim: true });
  // Instalado: abrir e configurar; os números só quando existem.
  const ok = cartaoCrm(base);
  assert.equal(ok.selo.texto, "Instalado");
  assert.equal(ok.selo.classe, "pill-on");
  assert.deepEqual(ok.acoes, ["gmail", "configurar"]);
  assert.deepEqual(ok.linhas, [], "sem pipelines lidos, sem números inventados");
  assert.deepEqual(cartaoCrm({ ...base, info: { ...info, pipelineName: "Vendas" } }).linhas, ["Pipeline padrão: Vendas"], "Streak: só o nome gravado");
  const local = { padrao: "p1", pipelines: [{ key: "p1", name: "Leads do site", boxes: 1 }, { key: "p2", name: "Parceiros", boxes: 6 }] };
  assert.deepEqual(cartaoCrm({ ...base, local }).linhas, ["Pipeline padrão: Leads do site", "2 pipelines · 7 caixas"]);
  assert.deepEqual(cartaoCrm({ ...base, local: { padrao: null, pipelines: [local.pipelines[0]] } }).linhas, ["Nenhum pipeline padrão: escolha um em Configurar.", "1 pipeline · 1 caixa"]);
  assert.deepEqual(cartaoCrm({ ...base, local: { padrao: null, pipelines: [] } }).linhas, ["Nenhum pipeline ainda: crie o primeiro em Configurar."]);
});

test("módulos sem licença: o meu-bot-diego vale sem o add-on (a trava é o repositório privado); o Financeiro continua pedindo", () => {
  const lic = require("../../backend-colima/licenca.js");
  const vazia = { plan: "free", status: "free", produtos: [] };
  assert.equal(lic.moduloOk(vazia, "meu-bot-diego"), true);
  assert.equal(lic.moduloOk(vazia, "meu-bot-finance"), false);
  assert.equal(lic.moduloOk({ ...vazia, produtos: ["meu-bot-finance"] }, "meu-bot-finance"), true);
  assert.equal(lic.moduloOk({ ...vazia, status: "expired", produtos: ["meu-bot-finance"] }, "meu-bot-finance"), false);
  assert.deepEqual(ADDONS.filter((a) => a.semLicenca).map((a) => a.nome), ["meu-bot-diego"]);
  // O Grok (xAI) é módulo com licença: sem o add-on meu-bot-grok, o modelo dele não entra (turno e provedores).
  assert.equal(lic.moduloOk(vazia, "meu-bot-grok"), false);
  assert.equal(lic.moduloOk({ ...vazia, produtos: ["meu-bot-grok"] }, "meu-bot-grok"), true);
  // Vídeos (meu-bot-video): módulo com licença, como o Grok; é o produto do app derivado meu-bot-video-staging.
  assert.equal(lic.moduloOk(vazia, "meu-bot-video"), false);
  assert.equal(lic.moduloOk({ ...vazia, produtos: ["meu-bot-video"] }, "meu-bot-video"), true);
  // Claude Code Compartilhado (meu-bot-compartilhado): pago, com licença; é o produto do app meu-bot-compartilhado-staging.
  assert.equal(lic.moduloOk(vazia, "meu-bot-compartilhado"), false);
  assert.equal(lic.moduloOk({ ...vazia, plan: "pro", status: "active" }, "meu-bot-compartilhado"), false, "o Pro sozinho não libera");
  assert.equal(lic.moduloOk({ ...vazia, produtos: ["meu-bot-compartilhado"] }, "meu-bot-compartilhado"), true);
  // No turno do agente: o módulo do Diego entra sem o add-on na licença; um módulo de produto pago, não.
  const base = mkdtempSync(join(tmpdir(), "mod-sem-lic-"));
  for (const [id, produto] of [["sendfy-mcp", "meu-bot-diego"], ["financas", "meu-bot-finance"]]) {
    mkdirSync(join(base, id), { recursive: true });
    writeFileSync(join(base, id, "ligado"), "");
    writeFileSync(join(base, id, "turno.json"), JSON.stringify({ produto, perfis: ["*"], mcp: { [id]: { type: "http", url: "https://x" } } }));
  }
  const r = mb.paraPerfil("agente", (p) => lic.moduloOk(vazia, p), { base, conf: base });
  assert.deepEqual(r.ids, ["sendfy-mcp"]);
});

test("passoLocalSh: neste Mac o passo roda na pasta do módulo, entre aspas, e recusa pasta relativa ou com quebra", () => {
  const raiz = mkdtempSync(join(tmpdir(), "modulo local "));
  const pasta = join(raiz, "fonte d'o produto", "modulo");
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, "instalar.sh"), 'echo "dir=$(pwd)"; echo "id=$MODULO_ID"; echo erro >&2\n');
  const cmd = core.passoLocalSh(pasta, `${core.ambienteSh("video-cartoon", "meu-bot-video", "0.1.0")} && bash ./instalar.sh`);
  const r = spawnSync("/bin/bash", ["-c", cmd], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^dir=.*fonte d'o produto\/modulo$/m, "roda dentro da pasta, mesmo com espaço e aspas no caminho");
  assert.match(r.stdout, /^id=video-cartoon$/m, "recebe o ambiente do contrato");
  assert.match(r.stdout, /^erro$/m, "a saída de erro vem junto, como no SSH");
  assert.throws(() => core.passoLocalSh("relativa/modulo", "true"), /pasta do módulo inválida/);
  assert.throws(() => core.passoLocalSh("/tmp/a\n; rm -rf ~", "true"), /pasta do módulo inválida/);
});

test("precisaPonte: só liga onde o app tem o Este computador (no Windows não tem)", () => {
  const base = MANIFESTO.modulos[0];
  const [sem] = core.parseManifesto(MANIFESTO).modulos;
  const [com] = core.parseManifesto({ ...MANIFESTO, modulos: [{ ...base, precisaPonte: true }] }).modulos;
  assert.equal(sem.precisaPonte, false);
  assert.equal(com.precisaPonte, true);
  assert.equal(core.parseManifesto({ ...MANIFESTO, modulos: [{ ...base, precisaPonte: "sim" }] }).modulos[0].precisaPonte, false, "só true liga");
  assert.equal(core.indisponivelAqui(sem, { tem: false, pedida: true }), null);
  assert.equal(core.indisponivelAqui(com, { tem: true, pedida: true }), null);
  assert.match(core.indisponivelAqui(com, { tem: false, pedida: true }), /só existe no app do Mac/, "a ficha pede a ponte: falta por ser Windows");
  assert.equal(core.indisponivelAqui(com, { tem: false, pedida: false }), "Este módulo trabalha pelo Este computador, que este app não tem.");
});

test("semCrSh: tira o CR dos scripts copiados do Windows, sem mexer em binário", () => {
  const dir = mkdtempSync(join(tmpdir(), "semcr-"));
  writeFileSync(join(dir, "instalar.sh"), "#!/bin/sh\r\nset -eu\r\necho ok\r\n");
  writeFileSync(join(dir, "icone.png"), "a\r\nb");
  writeFileSync(join(dir, "com espaço.md"), "x\r\n");
  const r = spawnSync("bash", ["-c", core.semCrSh(dir)], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(dir, "instalar.sh"), "utf8"), "#!/bin/sh\nset -eu\necho ok\n");
  assert.equal(readFileSync(join(dir, "icone.png"), "utf8"), "a\r\nb");
  assert.equal(readFileSync(join(dir, "com espaço.md"), "utf8"), "x\n");
  assert.equal(existsSync(join(dir, "instalar.sh.semcr")), false, "sem sobra");
  assert.equal(spawnSync("sh", [join(dir, "instalar.sh")], { encoding: "utf8" }).stdout, "ok\n");
  assert.ok(core.semCrSh("~/.meu-bot-install/modulo-claude-code").startsWith("find ~/.meu-bot-install/modulo-claude-code "));
  assert.throws(() => core.semCrSh("~/x; rm -rf /"), /inválida/);
});

test("módulo do Pro (MCP): vale com o Pro em vigor, nunca pelo catálogo de add-ons", () => {
  const lic = require("../../backend-colima/licenca.js");
  const l = (x) => ({ plan: "pro", status: "active", produtos: [], ...x });
  assert.deepEqual(lic.MODULOS_DO_PRO, ["meu-bot-mcp", "meu-bot-agenda", "meu-bot-conexoes"]);
  assert.ok(!ADDONS.some((a) => lic.MODULOS_DO_PRO.includes(a.nome)), "não se compra avulso");
  assert.equal(lic.moduloOk(l({}), "meu-bot-mcp"), true);
  assert.equal(lic.moduloOk(l({ status: "trialing" }), "meu-bot-mcp"), true);
  for (const x of [{ plan: "free", status: "free" }, { status: "expired" }, { expiresAt: "2020-01-01T00:00:00Z" }]) assert.equal(lic.moduloOk(l(x), "meu-bot-mcp"), false, JSON.stringify(x));
  assert.equal(lic.moduloOk(l({}), "meu-bot-finance"), false, "o Pro não passa a liberar os outros módulos");
});

test("módulo Conexões: é do Pro, e o que ele grava chega só ao chat do agente, com o token do login no lugar da variável", () => {
  const lic = require("../../backend-colima/licenca.js");
  const l = (x) => ({ plan: "pro", status: "active", produtos: [], ...x });
  assert.equal(lic.moduloOk(l({}), "meu-bot-conexoes"), true);
  assert.equal(lic.moduloOk(l({ status: "trialing" }), "meu-bot-conexoes"), true);
  assert.equal(lic.moduloOk(l({ plan: "free", status: "free" }), "meu-bot-conexoes"), false, "não é módulo livre");
  assert.ok(!lic.MODULOS_LIVRES.includes("meu-bot-conexoes") && !ADDONS.some((a) => a.nome === "meu-bot-conexoes"));
  // O formato do `turno()` do módulo (conexoes/servidores.mjs): só `mcp`, só o perfil `agente`, o token numa variável do .env.
  const base = mkdtempSync(join(tmpdir(), "conexoes-"));
  mkdirSync(join(base, "conexoes")); writeFileSync(join(base, "conexoes", "ligado"), "");
  writeFileSync(join(base, "conexoes.env"), "C_0A1B=token-do-login\nC_2C3D=chave\n");
  writeFileSync(join(base, "conexoes", "turno.json"), JSON.stringify({ produto: "meu-bot-conexoes", perfis: ["agente"], mcp: {
    notion: { type: "http", url: "https://mcp.notion.com/mcp", headers: { Authorization: "Bearer ${C_0A1B}" } },
    context7: { type: "http", url: "https://mcp.context7.com/mcp" },
    exa: { type: "http", url: "https://mcp.exa.ai/mcp?${C_2C3D}" } } }));
  const de = (perfil, produtoOk) => mb.paraPerfil(perfil, produtoOk, { base, conf: base, nivel: "age" }).mcp;
  const pro = (nome) => lic.moduloOk(l({}), nome), gratis = (nome) => lic.moduloOk(l({ plan: "free", status: "free" }), nome);
  assert.deepEqual(de("agente", pro), {
    notion: { type: "http", url: "https://mcp.notion.com/mcp", headers: { Authorization: "Bearer token-do-login" } },
    context7: { type: "http", url: "https://mcp.context7.com/mcp" },
    exa: { type: "http", url: "https://mcp.exa.ai/mcp?chave" } });
  assert.deepEqual(de("whatsapp", pro), {}, "nada no WhatsApp: quem escreve ali não é a pessoa");
  assert.deepEqual(de("agente", gratis), {}, "sem o Pro, nada chega ao agente");
});

test("mcpPorPerfil: cada MCP só no lugar dele; no WhatsApp, só no nível \"age\"", () => {
  const base = mkdtempSync(join(tmpdir(), "mcp-perfil-"));
  mkdirSync(join(base, "mcp")); writeFileSync(join(base, "mcp", "ligado"), "");
  writeFileSync(join(base, "mcp.env"), "M_1=segredo\n");
  const c = { type: "http", url: "https://x", headers: { Authorization: "${M_1}" } };
  writeFileSync(join(base, "mcp", "turno.json"), JSON.stringify({ produto: "meu-bot-mcp", perfis: ["agente", "whatsapp"], mcpPorPerfil: { agente: { a: c, dois: c }, whatsapp: { w: c, dois: c, "nome ruim": c } } }));
  const nomes = (perfil, nivel, ok = true) => Object.keys(mb.paraPerfil(perfil, () => ok, { base, conf: base, nivel }).mcp);
  assert.deepEqual(nomes("agente", "age"), ["a", "dois"]);
  assert.deepEqual(nomes("whatsapp", "age"), ["w", "dois"]);
  for (const n of ["consulta", "conversa", undefined]) assert.deepEqual(nomes("whatsapp", n), [], `WhatsApp, nível ${n}`);
  assert.deepEqual(nomes("agente", "conversa"), ["a", "dois"], "o nível é só do WhatsApp");
  assert.deepEqual(nomes("agente", "age", false), [], "sem o Pro, nada");
  assert.deepEqual(nomes("claudecode", "age"), []);
  assert.equal(mb.paraPerfil("agente", () => true, { base, conf: base }).mcp.a.headers.Authorization, "segredo");
  writeFileSync(join(base, "mcp", "turno.json"), JSON.stringify({ produto: "meu-bot-mcp", perfis: ["*"], mcpPorPerfil: "torto" }));
  assert.deepEqual(nomes("agente", "age"), []);
  const servidor = readFileSync(new URL("../../backend-colima/server.js", import.meta.url), "utf8");
  assert.match(servidor, /modulos\.paraPerfil\(profile\.modulosDe \|\| nome, .*\{ nivel: nivelDoTurno \}\)/); assert.match(servidor, /doModulo = modulosDoPerfil\(name, nivelTurno\)/);
});
