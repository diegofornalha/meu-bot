// Recursos do app, parte pura do processo principal (src/main/recursos/recursos-core.ts): o recurso.json, o que o
// código de um recurso declara no `ativar`, o despacho do canal `recurso:invoke` e quem ativar ou encerrar.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const m = createRequire(import.meta.url)("../../dist/main/recursos/recursos-core.js");
const lanca = (f, frase) => assert.rejects(f, (e) => { assert.match(e.message, frase); return true; });
const MANIFESTO = { id: "baixar-midia", api: 1, rotulo: "Baixar vídeo e áudio", descricao: "Um ⬇ na barra do Navegador.", versao: "0.1.0" };

test("recurso.json: aceita o manifesto inteiro e diz o que falta em cada recusa", () => {
  assert.deepEqual(m.parseManifesto({ ...MANIFESTO, rotulo: "  Baixar vídeo e áudio  ", outro: 1 }), { ok: true, manifesto: MANIFESTO }, "apara os textos e larga o que não conhece");
  const casos = [
    [null, /tem de ser um objeto/], [[], /tem de ser um objeto/], ["x", /tem de ser um objeto/],
    [{ ...MANIFESTO, id: "Baixar" }, /"id" em minúsculas/], [{ ...MANIFESTO, id: "a" }, /"id" em minúsculas/], [{ ...MANIFESTO, id: "../fora" }, /"id" em minúsculas/], [{ ...MANIFESTO, id: 7 }, /"id" em minúsculas/],
    [{ ...MANIFESTO, api: 4 }, /"api" tem de ser 1 ou 2 ou 3 .* veio 4/], [{ ...MANIFESTO, api: "1" }, /"api" tem de ser 1 ou 2/], [{ ...MANIFESTO, api: undefined }, /"api" tem de ser 1 ou 2/], [{ ...MANIFESTO, api: 0 }, /"api" tem de ser 1 ou 2/],
    [{ ...MANIFESTO, rotulo: "" }, /falta "rotulo"/], [{ ...MANIFESTO, rotulo: "x".repeat(61) }, /falta "rotulo"/],
    [{ ...MANIFESTO, descricao: "   " }, /falta "descricao"/], [{ ...MANIFESTO, descricao: "x".repeat(301) }, /falta "descricao"/],
    [{ ...MANIFESTO, versao: 1 }, /falta "versao"/],
  ];
  for (const [raw, frase] of casos) { const r = m.parseManifesto(raw); assert.equal(r.ok, false, JSON.stringify(raw)); assert.match(r.erro, frase); }
  // O contrato 2 só acrescenta: o recurso comum que o fala segue sem a chave `adicional`, com o interruptor em Configurações.
  const comum2 = m.parseManifesto({ ...MANIFESTO, api: 2 });
  assert.deepEqual(comum2, { ok: true, manifesto: { ...MANIFESTO, api: 2 } });
  assert.equal(Object.hasOwn(comum2.manifesto, "adicional"), false);
  // O 3 também (os arquivos das mensagens e o aviso na conversa): quem fala 1 ou 2 segue valendo.
  assert.deepEqual(m.parseManifesto({ ...MANIFESTO, api: 3 }), { ok: true, manifesto: { ...MANIFESTO, api: 3 } });
});

const ADICIONAL = { addon: "meu-bot-fila", icone: "message-square-more", area: "Conversa", genero: "a", falta: "Instale nesta máquina: o módulo já sai ligado, e o que você manda durante a resposta espera acima da caixa.", ligado: "Nesta máquina, o que você manda enquanto o agente responde espera acima da caixa.", desligado: "Ligue o módulo para escrever a próxima mensagem sem esperar.", venda: "Com o adicional, você escreve a próxima mensagem sem esperar a resposta acabar." };
const DA_FILA = { id: "fila", api: 2, rotulo: "Fila de mensagens", descricao: "As próximas mensagens entram na fila.", versao: "0.1.0", adicional: ADICIONAL };

test("recurso.json de um adicional: o add-on é da tabela do core, o recurso é o dela, e o cartão vem conferido", () => {
  assert.deepEqual(m.APIS_DE_RECURSO, [1, 2, 3]);
  assert.deepEqual(m.parseManifesto({ ...DA_FILA, adicional: { ...ADICIONAL, area: "  Conversa ", preco: 1, liberado: true } }), { ok: true, manifesto: DA_FILA }, "apara os textos e larga o que não conhece: o manifesto não diz preço nem quem tem");
  const casos = [
    [{ ...DA_FILA, api: 1 }, /"adicional" pede "api": 2 \(o manifesto diz 1\)/],
    [{ ...DA_FILA, adicional: null }, /"adicional": tem de ser um objeto com addon, icone, area, genero, falta, ligado, desligado e venda/],
    [{ ...DA_FILA, adicional: "meu-bot-fila" }, /"adicional": tem de ser um objeto/], [{ ...DA_FILA, adicional: [ADICIONAL] }, /"adicional": tem de ser um objeto/],
    // Quem libera é o core: add-on que a tabela dele não tem não vira adicional, nem o Pro nem um add-on de verdade de outra coisa.
    [{ ...DA_FILA, adicional: { ...ADICIONAL, addon: "meu-bot-inventado" } }, /"addon" tem de ser um adicional da tabela do core \(src\/shared\/adicionais\.ts: .*meu-bot-fila.*\); veio "meu-bot-inventado"/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, addon: "meu-bot-finance" } }, /"addon" tem de ser um adicional da tabela do core/],
    // Nem o add-on de outro adicional da tabela: o dos Anexos é do recurso "anexos".
    [{ ...DA_FILA, adicional: { ...ADICIONAL, addon: "meu-bot-anexos" } }, /o adicional meu-bot-anexos é do recurso "anexos" \(src\/shared\/adicionais\.ts\); este se chama "fila"/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, addon: undefined } }, /"addon" tem de ser um adicional da tabela do core/], [{ ...DA_FILA, adicional: { ...ADICIONAL, addon: 7 } }, /"addon" tem de ser um adicional da tabela do core/],
    // Outro recurso não se passa pelo da Fila para ganhar o cartão e o portão dela.
    [{ ...DA_FILA, id: "baixar-midia" }, /o adicional meu-bot-fila é do recurso "fila" \(src\/shared\/adicionais\.ts\); este se chama "baixar-midia"/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, icone: "Seta" } }, /"icone" é o nome de um ícone do app/], [{ ...DA_FILA, adicional: { ...ADICIONAL, icone: "<svg>" } }, /"icone" é o nome de um ícone do app/], [{ ...DA_FILA, adicional: { ...ADICIONAL, icone: undefined } }, /"icone" é o nome de um ícone do app/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, area: "" } }, /falta "area"/], [{ ...DA_FILA, adicional: { ...ADICIONAL, area: "x".repeat(41) } }, /falta "area"/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, genero: "e" } }, /"genero" é "o" ou "a"/], [{ ...DA_FILA, adicional: { ...ADICIONAL, genero: undefined } }, /"genero" é "o" ou "a"/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, ligado: "  " } }, /falta "ligado"/], [{ ...DA_FILA, adicional: { ...ADICIONAL, ligado: "x".repeat(201) } }, /falta "ligado"/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, desligado: 7 } }, /falta "desligado"/],
    // As frases do padrão do Tema: a de quem ainda não instalou o módulo na máquina e a da oferta.
    [{ ...DA_FILA, adicional: { ...ADICIONAL, falta: undefined } }, /falta "falta" \(até 200 caracteres: a frase do cartão quando o módulo ainda não está na máquina\)/], [{ ...DA_FILA, adicional: { ...ADICIONAL, falta: "x".repeat(201) } }, /falta "falta"/],
    [{ ...DA_FILA, adicional: { ...ADICIONAL, venda: "" } }, /falta "venda" \(até 300 caracteres: o que muda para quem assina, antes do preço\)/], [{ ...DA_FILA, adicional: { ...ADICIONAL, venda: "x".repeat(301) } }, /falta "venda"/],
  ];
  for (const [raw, frase] of casos) { const r = m.parseManifesto(raw); assert.equal(r.ok, false, JSON.stringify(raw)); assert.match(r.erro, frase); }
  // O dos Anexos, no contrato 3, com o add-on e o recurso dele.
  const DOS_ANEXOS = { id: "anexos", api: 3, rotulo: "Anexos na conversa", descricao: "Anexe arquivos à conversa.", versao: "0.1.0", adicional: { ...ADICIONAL, addon: "meu-bot-anexos", icone: "paperclip", genero: "o" } };
  assert.deepEqual(m.parseManifesto(DOS_ANEXOS), { ok: true, manifesto: DOS_ANEXOS });
});

test("o módulo do adicional: o repositório leva um só, do add-on e com o id que a tabela do core espera", () => {
  const doRepo = { produto: "meu-bot-fila", modulos: [{ id: "fila" }], repos: [] };
  assert.equal(m.erroNoModuloDoAdicional(ADICIONAL, doRepo), null);
  // O cartão procura na máquina o módulo da tabela: com outro id, ele diria "Falta instalar" para sempre.
  assert.match(m.erroNoModuloDoAdicional(ADICIONAL, { ...doRepo, modulos: [{ id: "filas" }] }), /^o módulo do adicional meu-bot-fila se chama "fila" \(src\/shared\/adicionais\.ts\); este se chama "filas"$/);
  // O produto é o add-on: é pelo nome dele que a licença da máquina reconhece o módulo.
  assert.match(m.erroNoModuloDoAdicional(ADICIONAL, { ...doRepo, produto: "meu-bot-anexos" }), /^"produto" tem de ser o add-on do adicional, meu-bot-fila; veio "meu-bot-anexos"$/);
  // Um módulo só, com a pasta dele: é o que o importar pelo link aceita.
  for (const torto of [{ ...doRepo, modulos: [] }, { ...doRepo, modulos: [{ id: "fila" }, { id: "outro" }] }, { ...doRepo, repos: [{ url: "https://github.com/dono/nome" }] }, { ...doRepo, modulos: [], repos: [{ url: "https://github.com/dono/nome" }] }]) {
    assert.match(m.erroNoModuloDoAdicional(ADICIONAL, torto), /^o repositório de um adicional leva um módulo só/, JSON.stringify(torto));
  }
  assert.match(m.erroNoModuloDoAdicional({ addon: "meu-bot-inventado" }, doRepo), /^o adicional meu-bot-inventado não está na tabela do core/);
});

test("quem roda: o recurso comum pela lista de Configurações; o adicional só pelo add-on liberado e ligado", () => {
  const presentes = [{ id: "baixar-midia" }, { id: "fila", adicional: ADICIONAL }];
  const ativo = (quais) => (addon) => quais.includes(addon);
  assert.deepEqual(m.recursosQueRodam(presentes, [], ativo([])), []);
  assert.deepEqual(m.recursosQueRodam(presentes, ["baixar-midia"], ativo([])), ["baixar-midia"]);
  assert.deepEqual(m.recursosQueRodam(presentes, [], ativo(["meu-bot-fila"])), ["fila"]);
  assert.deepEqual(m.recursosQueRodam(presentes, ["baixar-midia"], ativo(["meu-bot-fila"])), ["baixar-midia", "fila"], "na ordem do pacote");
  // O id do adicional escrito à mão no settings.json não o liga: quem decide é a conta, com o módulo dele em alguma máquina.
  assert.deepEqual(m.recursosQueRodam(presentes, ["fila", "baixar-midia"], ativo([])), ["baixar-midia"]);
  // E o add-on liberado não liga o recurso comum, nem um que o app não leva.
  assert.deepEqual(m.recursosQueRodam([{ id: "baixar-midia" }], ["outro"], ativo(["meu-bot-fila"])), []);
});

test("registro: canais e inscrições só durante o ativar, com nome e tipos conferidos", () => {
  const r = m.criarRegistroDeRecurso();
  const h = async () => 1;
  r.canal("baixar", h);
  assert.equal(r.handler("baixar"), h);
  assert.equal(r.handler("constructor"), undefined, "nada herdado vira canal");
  assert.throws(() => r.canal("baixar", h), /registrado duas vezes/);
  for (const nome of ["", "Baixar", "a:b", "../x", "__proto__", 7, undefined]) assert.throws(() => r.canal(nome, h), /nome de canal inválido/);
  assert.throws(() => r.canal("outro"), /falta o handler/);
  for (const tipos of [[], ["other"], ["media", "script"], "media", undefined]) assert.throws(() => r.aoResponder(tipos, () => {}), /tipos aceitos: media, xhr/);
  assert.throws(() => r.aoResponder(["media"]), /falta o ouvinte/);
  assert.throws(() => r.aoNavegar(), /falta o ouvinte/);
  assert.throws(() => r.aoFechar("x"), /falta o ouvinte/);
  assert.deepEqual(r.tipos(), []);
  r.aoResponder(["xhr"], () => {});
  assert.deepEqual(r.tipos(), ["xhr"]);
  r.aoResponder(["xhr", "media"], () => {});
  assert.deepEqual(r.tipos(), ["media", "xhr"]);
  r.fechar();
  assert.throws(() => r.canal("tarde", h), /só pode ser chamado durante o ativar/);
  assert.throws(() => r.aoResponder(["media"], () => {}), /só pode ser chamado durante o ativar/);
  assert.throws(() => r.aoNavegar(() => {}), /só pode ser chamado durante o ativar/);
  assert.throws(() => r.aoFechar(() => {}), /só pode ser chamado durante o ativar/);
  assert.deepEqual(r.nomes(), ["baixar"]);
});

test("registro: cada resposta vai só a quem pediu o tipo dela, e o ouvinte que lança não cala os outros", () => {
  const r = m.criarRegistroDeRecurso();
  const visto = [], erros = [];
  r.aoResponder(["media"], (x) => { visto.push(`a:${x.url}`); });
  r.aoResponder(["xhr"], () => { throw new Error("quebrou"); });
  r.aoResponder(["media", "xhr"], (x) => { visto.push(`c:${x.url}`); });
  r.aoNavegar(() => { throw new Error("navegar quebrou"); });
  r.aoNavegar((a) => { visto.push(`nav:${a.maquina}:${a.aba}`); });
  r.aoFechar((a) => { visto.push(`fim:${a.aba}`); });
  r.fechar();
  const resp = (tipo, url) => ({ maquina: "pod", aba: 3, url, status: 200, tipo, cabecalhos: {}, pagina: null });
  r.entregarResposta(resp("media", "v"), (e) => erros.push(e.message));
  r.entregarResposta(resp("xhr", "x"), (e) => erros.push(e.message));
  r.entregarNavegou({ maquina: "pod", aba: 3 }, (e) => erros.push(e.message));
  r.entregarFechou({ maquina: "pod", aba: 3 }, (e) => erros.push(e.message));
  assert.deepEqual(visto, ["a:v", "c:v", "c:x", "nav:pod:3", "fim:3"]);
  assert.deepEqual(erros, ["quebrou", "navegar quebrou"]);
});

test("recurso:invoke: recusa payload torto, recurso que o app não tem, desligado, que não carregou e canal desconhecido", async () => {
  const registro = m.criarRegistroDeRecurso();
  const visto = [];
  registro.canal("eco", async (ctx, p) => { visto.push([ctx, p]); return p; });
  registro.canal("quebra", async () => { throw new Error("o handler recusou"); });
  registro.fechar();
  const estados = new Map([["ativo", { kind: "ativo", registro }], ["parado", { kind: "desligado" }], ["torto", { kind: "falhou" }]]);
  const de = (id) => estados.get(id);
  for (const torto of [undefined, null, "eco", 7, [], ["ativo", "eco"]]) await lanca(() => m.despacharRecursoInvoke(de, "pod", torto), /payload inválido/);
  for (const recurso of [undefined, 7, "", "Ativo", "../ativo", "__proto__", { toString: () => "ativo" }]) await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso, nome: "eco" }), /id de recurso inválido/);
  for (const nome of [undefined, 7, "", "Eco", "eco:x", "__proto__"]) await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "ativo", nome }), /nome de canal inválido/);
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "outro", nome: "eco" }), new RegExp(`^${m.ERRO_RECURSO_DESCONHECIDO}$`));
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "constructor", nome: "eco" }), new RegExp(`^${m.ERRO_RECURSO_DESCONHECIDO}$`));
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "parado", nome: "eco" }), /está desligado \(Configurações › Recursos\)/);
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "torto", nome: "eco" }), /não carregou/);
  for (const nome of ["outro", "constructor", "ec"]) await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "ativo", nome }), new RegExp(`o recurso ativo não tem o canal "${nome}"`));
  assert.deepEqual(visto, [], "nenhuma recusa chegou a um handler");
  // A máquina é a de quem chamou, mesmo que o payload traga outra; o payload vai cru e a resposta volta como veio.
  assert.deepEqual(await m.despacharRecursoInvoke(de, "pod-da-janela", { recurso: "ativo", nome: "eco", payload: { maquina: "outra", a: [1] }, maquina: "outra" }), { maquina: "outra", a: [1] });
  assert.equal(await m.despacharRecursoInvoke(de, "pod-da-janela", { recurso: "ativo", nome: "eco" }), undefined);
  await lanca(() => m.despacharRecursoInvoke(de, "pod", { recurso: "ativo", nome: "quebra" }), /^o handler recusou$/);
  assert.deepEqual(visto, [[{ maquina: "pod-da-janela" }, { maquina: "outra", a: [1] }], [{ maquina: "pod-da-janela" }, undefined]]);
});

test("quem ativar e quem encerrar: só o que o app leva, e o que já foi tentado não é tentado de novo sozinho", () => {
  assert.deepEqual(m.decidirRecursos([], ["a"], []), { ativar: [], encerrar: [] }, "ligado em outro app, este não leva");
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], [], []), { ativar: [], encerrar: [] }, "vem desligado");
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], ["bb", "zz"], []), { ativar: ["bb"], encerrar: [] });
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], ["bb"], ["bb"]), { ativar: [], encerrar: [] }, "ativo ou falhou: fica como está");
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], ["aa"], ["bb"]), { ativar: ["aa"], encerrar: ["bb"] });
  assert.deepEqual(m.decidirRecursos(["aa", "bb"], [], ["aa", "bb"]), { ativar: [], encerrar: ["aa", "bb"] });
});

test("o aviso às janelas compara com o último retrato avisado, não com o de um instante antes", () => {
  // O adicional já roda por causa de uma máquina, e o módulo dele é ligado em outra. Quem anota a mudança mexe nas
  // máquinas antes de pedir a conferência: o "antes" lido dentro dela era igual ao "depois", e a janela da segunda
  // máquina ficava sem o recurso até ser reaberta.
  const estado = { pe: "ativo", maquinas: ["pod-a"] };
  const retrato = () => `fila:${estado.pe}@${[...estado.maquinas].sort().join("|")}`;
  const anuncio = m.criarAnuncio(retrato);
  assert.equal(anuncio.mudou(), true, "antes do primeiro aviso, qualquer retrato é novidade");
  anuncio.marcar();
  assert.equal(anuncio.mudou(), false, "a abertura do app não avisa ninguém");
  estado.maquinas.push("pod-b");
  const antes = retrato();
  assert.equal(retrato(), antes, "o processo já estava ativo: o antes e o depois da conferência são iguais");
  assert.equal(anuncio.mudou(), true, "mas as janelas ainda não receberam a segunda máquina");
  anuncio.marcar();
  assert.equal(anuncio.mudou(), false, "o mesmo retrato não avisa duas vezes");
  estado.maquinas = ["pod-a"];
  assert.equal(anuncio.mudou(), true, "desligado na segunda: a janela dela perde o recurso, com o processo ainda ativo");
  anuncio.marcar();
  estado.pe = "desligado"; estado.maquinas = [];
  assert.equal(anuncio.mudou(), true);
  // O carregador usa o anúncio: marca na abertura e a cada aviso, e a conferência não lê mais o "antes" dela mesma.
  const fonte = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..", "src", "main", "recursos", "recursos.ts"), "utf8");
  const conferencia = fonte.slice(fonte.indexOf("export function reaplicarRecursos("), fonte.indexOf("export function iniciarRecursos("));
  assert.match(conferencia, /try \{ aplicar\(\); \} catch [^\n]*\n  if \(anuncio\.mudou\(\)\) avisarJanelas\(\);/);
  assert.doesNotMatch(conferencia, /const antes = retrato\(\)/);
  assert.match(fonte, /const anuncio = criarAnuncio\(retrato\);/);
  assert.match(fonte, /function avisarJanelas\(\): void \{\n  anuncio\.marcar\(\);/);
  const abertura = fonte.slice(fonte.indexOf("export function iniciarRecursos("), fonte.indexOf("export function recursosInfo("));
  assert.match(abertura, /try \{ aplicar\(\); \} catch [^\n]*\n[^\n]*\n  anuncio\.marcar\(\);/);
});

test("mostrar arquivo: só o que está dentro das pastas do recurso", () => {
  const pastas = ["/Users/ana/Downloads", "/Users/ana/Library/app/recursos/x/"];
  assert.equal(m.dentroDe("/Users/ana/Downloads/a.mp4", pastas, "/"), true);
  assert.equal(m.dentroDe("/Users/ana/Library/app/recursos/x/a/b.txt", pastas, "/"), true);
  assert.equal(m.dentroDe("/Users/ana/Downloads", pastas, "/"), false, "a própria pasta não é um arquivo dentro dela");
  assert.equal(m.dentroDe("/Users/ana/Downloads-outra/a.mp4", pastas, "/"), false, "prefixo do nome não é estar dentro");
  assert.equal(m.dentroDe("/Users/ana/.ssh/id_rsa", pastas, "/"), false);
  assert.equal(m.dentroDe("/qualquer", [""], "/"), false, "pasta vazia não libera o disco inteiro");
  assert.equal(m.dentroDe("C:\\Users\\ana\\Downloads\\a.mp4", ["C:\\Users\\ana\\Downloads"], "\\"), true);
});
