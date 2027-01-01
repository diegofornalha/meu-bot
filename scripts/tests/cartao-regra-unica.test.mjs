// A regra única dos cartões da página Módulos (decisão do dono em 31 dez 2026): com o módulo ligado nesta máquina o
// cartão tem "Desligar"; desligado, tem "Ligar"; faltando instalar, tem "Instalar"; e "Desligar" quer dizer sempre o
// módulo. Cada cartão tinha o seu caminho para desligar, e quem tentava se perdia. Este teste percorre todas as vistas
// em todos os estados, para um cartão novo (ou uma mudança num antigo) não fugir do padrão.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { DESLIGAR_MODULO } = await import("../../dist/renderer/lib/cartao-adicional.js");
const { cartaoTema } = await import("../../dist/renderer/modulos/modulos-tema-core.js");
const { cartaoSugestoes } = await import("../../dist/renderer/modulos/modulos-sugestoes-core.js");
const { cartaoAcessoWeb } = await import("../../dist/renderer/lib/acesso-web-core.js");
const { cartaoCobrinha } = await import("../../dist/renderer/modulos/modulos-cobrinha.js");
const { vistaDoAdicional, comConfigurar } = await import("../../dist/renderer/recursos/adicional-core.js");
const { cartaoControleExterno } = await import("../../dist/renderer/lib/controle-externo-core.js");
const { cartaoMaisContas } = await import("../../dist/renderer/lib/contas-claude-adicional-core.js");
const { acoesDoItem, ligaDireto, situacao } = await import("../../dist/renderer/modulos/modulos-ficha.js");

/* ---------- os estados do módulo na máquina da janela (shared/modulos-listagem.ts › NaJanela) ---------- */
const ficha = (patch) => ({ id: "x", versao: "1.0.0", estado: { ligado: true }, desatualizado: false, testar: null, teste: null, ...patch });
const LIGADOS = [
  ["ligado", ficha({})],
  ["ligado, com teste por fazer", ficha({ testar: "testar.sh" })],
  ["ligado e conectado", ficha({ testar: "testar.sh", teste: { ok: true } })],
  ["ligado, com o teste falhando", ficha({ testar: "testar.sh", teste: { ok: false } })],
  ["ligado, com atualização", ficha({ desatualizado: true })],
];
const DESLIGADO = ["desligado", ficha({ estado: { ligado: false } })];
const SEM_FICHA = [["fora", "fora"], ["lendo", "lendo"], ["sem-resposta", "sem-resposta"], ["ligado-sem-ficha", "ligado-sem-ficha"], ["desligado-sem-ficha", "desligado-sem-ficha"]];
const ESTADOS = [...LIGADOS, DESLIGADO, ...SEM_FICHA];

/* ---------- as contas: quem tem o direito, por onde, e quem não tem ---------- */
const base = { liberado: false, incluido: false, ligado: false, conectado: false, logado: true, aVenda: { slug: "x", centavos: 9700 }, endereco: "console.exemplo/remoto", navegadores: [] };
const CONTAS = [
  ["super admin", { ...base, liberado: true, incluido: true }],
  ["assinado", { ...base, liberado: true }],
  ["pela máquina", { ...base, liberado: true, pelaMaquina: true }],
  ["pelo Pro", { ...base, liberado: true, peloPro: true }],
  ["pelo teste", { ...base, liberado: true, peloTeste: true }],
  ["sem o adicional, à venda", base],
  ["sem o adicional, sem conta", { ...base, logado: false }],
];
const FRASES = { genero: "o", falta: "Instale nesta máquina.", ligado: "Nesta máquina, está valendo.", desligado: "Ligue o módulo para valer.", venda: "O que muda para quem assina." };

/**
 * Todas as vistas de cartão que têm módulo de repositório. Cada uma devolve as variações dela para um estado do
 * módulo e uma conta: [nome da variação, vista]. Cartão novo entra aqui (o teste do fim cobra).
 */
const VISTAS = {
  cartaoTema: (naMaquina, conta) => [["", cartaoTema(conta, naMaquina)], ["o app já sabia ligado", cartaoTema({ ...conta, ligado: true }, naMaquina)]],
  cartaoSugestoes: (naMaquina, conta) => [["", cartaoSugestoes(conta, naMaquina)]],
  vistaDoAdicional: (naMaquina, conta) => [false, true].flatMap((sabia) => [false, true].flatMap((pro) => {
    const e = { ...conta, ligado: sabia }, regra = { slug: "x", pro };
    const v = vistaDoAdicional(e, naMaquina, FRASES, regra);
    return [[`sabia=${sabia} pro=${pro}`, v], [`sabia=${sabia} pro=${pro}, com configurar`, v === null ? null : comConfigurar(v, e, naMaquina, "Escolher o que aparece")]];
  })),
  cartaoAcessoWeb: (naMaquina, conta) => [
    ["acesso bloqueado", cartaoAcessoWeb(conta, naMaquina)],
    ["acesso permitido", cartaoAcessoWeb({ ...conta, ligado: true, conectado: true }, naMaquina)],
    ["acesso permitido, sem conexão", cartaoAcessoWeb({ ...conta, ligado: true, conectado: false }, naMaquina)],
  ],
  // O controle (o interruptor de Configurações) ligado ou não, com e sem a seção neste app: o Desligar é sempre o do módulo.
  cartaoControleExterno: (naMaquina, conta) => [false, true].flatMap((ligado) => [false, true].map((pode) => [`controle ligado=${ligado} seção=${pode}`, cartaoControleExterno({ ...conta, ligado: conta.liberado && ligado, peloPro: false, pedeModulo: true }, naMaquina, pode)])),
  cartaoMaisContas: (naMaquina, conta) => [["", cartaoMaisContas({ ...conta, peloPro: false, pedeModulo: true }, naMaquina)], ...(conta.liberado ? [["fora de venda", cartaoMaisContas({ ...conta, peloPro: false, pedeModulo: true, aVenda: null }, naMaquina)]] : [])],
  // A cobrinha é grátis: não depende da conta.
  cartaoCobrinha: (naMaquina) => [false, true].flatMap((sabia) => [null, "Outro módulo"].map((noLugar) => [`sabia=${sabia} noLugar=${noLugar}`, { caminho: "", ...cartaoCobrinha(naMaquina, sabia, noLugar) }])),
};
/**
 * Os cartões no estado em que não há módulo: só o rótulo é cobrado. O do Controle externo, no app que não pede o
 * módulo (o de administração, ou sem a página Módulos), continua "Liberado" e leva a Configurações; o do Mais contas,
 * na máquina do root (as contas atendem os outros usuários) ou com o backend de antes, também. Desde jan 2027 todo cartão tem módulo.
 */
const SEM_MODULO_AINDA = {
  cartaoControleExterno: (conta) => [false, true].flatMap((ligado) => [false, true].flatMap((pode) => ESTADOS.map(([, naMaquina]) => cartaoControleExterno({ ...conta, ligado, peloPro: false, pedeModulo: false }, naMaquina, pode)))),
  cartaoMaisContas: (conta) => ESTADOS.map(([, naMaquina]) => cartaoMaisContas({ ...conta, peloPro: false, pedeModulo: false, aVenda: null }, naMaquina)),
};

const SELO_LIGADO = /^(Ligado|Conectado|Falhou no teste|Atualização disponível)/;
const acoesDe = (v, acao) => v.acoes.filter((x) => x.acao === acao);
const LIGAR = new Set(["ligar", "ligar-modulo"]);
/** Toda combinação, com um nome que diz qual quebrou. */
function* todas() {
  for (const [nome, vistas] of Object.entries(VISTAS)) for (const [nomeEstado, naMaquina] of ESTADOS) for (const [nomeConta, conta] of CONTAS)
    for (const [variacao, v] of vistas(naMaquina, conta)) if (v !== null) yield { onde: `${nome}, módulo ${nomeEstado}, conta ${nomeConta}${variacao === "" ? "" : `, ${variacao}`}`, nome, naMaquina, conta, v, permitido: nome === "cartaoAcessoWeb" && variacao.startsWith("acesso permitido") };
}

test("o botão comum é um só: Desligar, do módulo", () => {
  assert.deepEqual(DESLIGAR_MODULO, { acao: "desligar-modulo", rotulo: "Desligar", principal: false });
});

test("módulo ligado nesta máquina: o cartão tem Desligar, e só um", () => {
  let n = 0;
  for (const { onde, naMaquina, conta, nome, v } of todas()) {
    if (typeof naMaquina !== "object" || !naMaquina.estado.ligado || (!conta.liberado && nome !== "cartaoCobrinha")) continue;
    n += 1;
    assert.deepEqual(acoesDe(v, "desligar-modulo"), [DESLIGAR_MODULO], onde);
    assert.equal(v.acoes.some((x) => x.rotulo === "Ligar" || x.acao === "instalar"), false, `${onde}: ligado não oferece Ligar nem Instalar`);
  }
  assert.ok(n >= 50, `poucas combinações conferidas: ${n}`);
});

test("módulo desligado nesta máquina: o cartão tem Ligar, com o selo Desligado", () => {
  let n = 0;
  for (const { onde, naMaquina, conta, nome, v, permitido } of todas()) {
    if (typeof naMaquina !== "object" || naMaquina.estado.ligado || (!conta.liberado && nome !== "cartaoCobrinha")) continue;
    // O acesso pela web é do app inteiro: permitido pelo módulo de outra máquina, o cartão daqui fala do acesso.
    if (permitido) { assert.notEqual(v.selo.texto, "Desligado", onde); assert.equal(acoesDe(v, "desligar-modulo").length, 0, onde); continue; }
    n += 1;
    const ligar = v.acoes.filter((x) => x.rotulo === "Ligar");
    assert.equal(ligar.length, 1, onde);
    assert.ok(LIGAR.has(ligar[0].acao) && ligar[0].principal, onde);
    assert.equal(v.selo.texto, "Desligado", onde);
    assert.equal(acoesDe(v, "desligar-modulo").length, 0, onde);
  }
  assert.ok(n >= 10, `poucas combinações conferidas: ${n}`);
});

test("módulo fora da máquina: o cartão tem Instalar, com o selo Desligado", () => {
  let n = 0;
  for (const { onde, naMaquina, conta, nome, v, permitido } of todas()) {
    if (naMaquina !== "fora" || (!conta.liberado && nome !== "cartaoCobrinha")) continue;
    if (permitido) { assert.equal(acoesDe(v, "instalar").length, 0, onde); continue; }
    n += 1;
    assert.deepEqual(acoesDe(v, "instalar"), [{ acao: "instalar", rotulo: "Instalar", principal: true }], onde);
    // A cobrinha é grátis e diz isso no selo; os outros dizem "Desligado": só há ligado ou desligado.
    assert.equal(v.selo.texto, nome === "cartaoCobrinha" ? "Grátis" : "Desligado", onde);
  }
  assert.ok(n >= 10, `poucas combinações conferidas: ${n}`);
});

test("os rótulos não mentem: Desligar, Ligar e Instalar são sempre do módulo, em qualquer estado", () => {
  for (const { onde, naMaquina, v } of todas()) {
    for (const x of v.acoes) {
      assert.equal(x.rotulo === "Desligar", x.acao === "desligar-modulo", `${onde}: "${x.rotulo}" com a ação ${x.acao}`);
      assert.equal(x.rotulo === "Instalar", x.acao === "instalar", `${onde}: "${x.rotulo}" com a ação ${x.acao}`);
      if (x.rotulo === "Ligar") assert.ok(LIGAR.has(x.acao) && typeof naMaquina === "object" && !naMaquina.estado.ligado, `${onde}: Ligar fora do módulo desligado`);
      if (x.acao === "desligar-modulo") assert.ok(typeof naMaquina === "object" && naMaquina.estado.ligado, `${onde}: Desligar sem o módulo ligado aqui`);
      if (x.acao === "instalar") assert.equal(naMaquina, "fora", `${onde}: Instalar com o módulo na máquina`);
      // O botão que leva à ficha do módulo tem um nome só (o do Tema dizia "Abrir").
      if (x.acao === "abrir") assert.equal(x.rotulo, "Abrir o módulo", `${onde}: o botão da ficha se chama "${x.rotulo}"`);
    }
  }
});

test("o selo não promete o que o cartão não tem", () => {
  for (const { onde, naMaquina, v } of todas()) {
    const comFicha = typeof naMaquina === "object";
    if (v.selo.texto === "Desligado") {
      // Sem a ficha neste computador não há como ligar daqui: o cartão diz isso e não oferece nada.
      if (naMaquina === "desligado-sem-ficha") assert.deepEqual(v.acoes, [], onde);
      // Fora da máquina o botão é Instalar; já nela, Ligar.
      else if (naMaquina === "fora") assert.equal(acoesDe(v, "instalar").length, 1, `${onde}: selo Desligado sem Instalar`);
      else assert.ok(comFicha && !naMaquina.estado.ligado && v.acoes.some((x) => x.rotulo === "Ligar"), `${onde}: selo Desligado sem Ligar`);
    }
    assert.doesNotMatch(v.selo.texto, /falta instalar/i, `${onde}: são dois estados, ligado ou desligado`);
    // "Ligado" sem Desligar só quando este computador não tem a ficha ou a lista da máquina: aí não há o que desligar daqui.
    if (SELO_LIGADO.test(v.selo.texto) && acoesDe(v, "desligar-modulo").length === 0) assert.ok(!comFicha && naMaquina !== "fora" && naMaquina !== "desligado-sem-ficha", `${onde}: selo ${v.selo.texto} sem Desligar`);
  }
});

test("sem o adicional, o cartão é a oferta: nenhum botão do módulo, mesmo com ele ligado na máquina", () => {
  for (const { onde, conta, nome, v } of todas()) {
    if (conta.liberado || nome === "cartaoCobrinha") continue;
    assert.equal(v.acoes.some((x) => ["desligar-modulo", "instalar", "abrir", "ligar", "ligar-modulo", "desligar"].includes(x.acao)), false, onde);
  }
});

test("Acesso pela web: o acesso tem o par dele, Permitir e Bloquear, e o Desligar continua sendo o módulo", () => {
  const conta = CONTAS[0][1], [, ligado] = LIGADOS[0];
  const bloqueado = cartaoAcessoWeb(conta, ligado), permitido = cartaoAcessoWeb({ ...conta, ligado: true, conectado: true }, ligado);
  assert.deepEqual(bloqueado.acoes.map((x) => `${x.acao}:${x.rotulo}`), ["ligar:Permitir acesso pela web", "desligar-modulo:Desligar", "abrir:Abrir o módulo"]);
  assert.deepEqual(permitido.acoes.map((x) => `${x.acao}:${x.rotulo}`), ["desligar:Bloquear acesso pela web", "desligar-modulo:Desligar", "abrir:Abrir o módulo"]);
  assert.equal(bloqueado.selo.texto, "Ligado"); assert.match(bloqueado.linha, /O acesso está bloqueado/);
  assert.equal(permitido.selo.texto, "Ligado");
  // Permitido pelo módulo de outra máquina do app: daqui só dá para bloquear, e o selo não diz "Ligado".
  const deFora = cartaoAcessoWeb({ ...conta, ligado: true, conectado: true }, "fora");
  assert.equal(deFora.selo.texto, "Acesso permitido"); assert.deepEqual(deFora.acoes.map((x) => x.rotulo), ["Bloquear acesso pela web"]);
});

test("no estado em que não há módulo, o cartão não usa os rótulos do módulo para outra coisa", () => {
  for (const [nome, vistas] of Object.entries(SEM_MODULO_AINDA)) for (const [nomeConta, conta] of CONTAS) for (const v of vistas(conta))
    for (const x of v.acoes) assert.equal(["Desligar", "Ligar", "Instalar"].includes(x.rotulo), false, `${nome}, conta ${nomeConta}: "${x.rotulo}"`);
});

test("a página desliga pelo cartão pelo mesmo caminho da ficha, com a confirmação no botão", () => {
  const pagina = readFileSync(path.join(raiz, "src/renderer/modulos/modulos-page.ts"), "utf8");
  const caminho = pagina.slice(pagina.indexOf("function desligarPeloCartao("), pagina.indexOf("async function testar("));
  assert.match(caminho, /acao\(id, \(\) => deps\.api\.modulosDesligar\(id\)\)/);
  // Os dois lugares que desenham cartões com módulo pedem a confirmação no clique e só então desligam.
  const cliques = pagina.split("\n").filter((l) => l.includes('x.acao === "desligar-modulo"'));
  assert.equal(cliques.length, 3, "o cartão dos adicionais, o da cobrinha e o item de Meus módulos");
  for (const l of cliques) assert.match(l, /deps\.armConfirm\([bd], "Confirmar desligar\?", \(\) => \{ desligarPeloCartao\(/);
  assert.equal(pagina.split('saindo ? "Desligando na máquina…"').length - 1, 2);
  assert.equal(pagina.split('if (saindo) item.append(el("span", "hint", "Desligando na máquina…"))').length - 1, 1);
});

test("o módulo de um produto e o importado seguem a mesma regra; o importado tem ainda Atualizar e Remover", () => {
  for (const importado of [true, false]) for (const [nome, m] of [...LIGADOS, DESLIGADO]) {
    const acoes = acoesDoItem(m, importado), selo = situacao(m).texto;
    assert.deepEqual(acoes.slice(1).map((x) => x.rotulo), importado ? ["Atualizar", "Remover"] : [], nome);
    if (m.estado.ligado) { assert.deepEqual(acoes[0], DESLIGAR_MODULO, `${nome}: selo ${selo} sem Desligar`); assert.notEqual(selo, "Desligado"); }
    else { assert.deepEqual(acoes[0], { acao: "ligar", rotulo: "Ligar", principal: true }, nome); assert.equal(selo, "Desligado"); }
    assert.equal(acoes.filter((x) => x.rotulo === "Desligar" || x.rotulo === "Ligar").length, 1, `${nome}: um interruptor só`);
  }
  // A página desenha os botões a partir desta lista: um botão escrito à mão ao lado dela fugiria da regra.
  const pagina = readFileSync(path.join(raiz, "src/renderer/modulos/modulos-page.ts"), "utf8");
  const trecho = (de, ate) => { const i = pagina.indexOf(de), f = pagina.indexOf(ate, i + 1); assert.ok(i >= 0 && f > i, `não achei ${de}`); return pagina.slice(i, f); };
  assert.match(trecho("function itemDoModulo(", "function blocoMeus("), /for \(const x of acoesDoItem\(m, importado\)\)/);
  // Os dois blocos que listam módulos passam pelo mesmo item: o do produto só tinha o cartão, e "Conectado" não tinha Desligar.
  for (const [nome, bloco] of [["Meus módulos", trecho("function blocoMeus(", "/* ---------- peças ---------- */")], ["o bloco do produto", trecho("function blocoDoProduto(", "function render(")]])
    assert.match(bloco, /for \(const m of l\.modulos\) grade\.append\(itemDoModulo\(m, l\)\);/, `${nome} não usa itemDoModulo`);
  assert.equal((pagina.match(/cartaoDaLista\(/g) ?? []).length, 2, "cartaoDaLista desenhado fora de itemDoModulo: o módulo fica sem o interruptor");
  for (const r of ["Atualizar", "Remover", "Ligar"]) assert.equal(trecho("function itemDoModulo(", "/* ---------- peças ---------- */").includes(`btn("${r}"`), false, "botão do item escrito fora de acoesDoItem");
});

test("na lista, o Ligar liga direto só quando a ficha deixaria; senão abre a ficha, que diz o que falta", () => {
  const m = { estado: { ligado: false, preenchidas: ["CHAVE"] }, credenciais: [{ chave: "CHAVE", rotulo: "Chave" }], indisponivel: null };
  const l = { liberado: true, erroMaquina: null };
  assert.equal(ligaDireto(m, l, true), true);
  assert.equal(ligaDireto({ ...m, estado: { ligado: false, preenchidas: [] } }, l, true), false, "falta a credencial");
  assert.equal(ligaDireto(m, l, false), false, "o motor do WhatsApp não é o do módulo");
  assert.equal(ligaDireto({ ...m, indisponivel: "precisa da ponte" }, l, true), false);
  assert.equal(ligaDireto(m, { liberado: false, erroMaquina: null }, true), false, "a licença não libera o produto");
  assert.equal(ligaDireto(m, { liberado: true, erroMaquina: "sem resposta" }, true), false);
  // As travas são as do botão Ligar da ficha: se ela ganhar outra, esta função tem de ganhar também.
  const pagina = readFileSync(path.join(raiz, "src/renderer/modulos/modulos-page.ts"), "utf8");
  assert.ok(pagina.includes('!l.liberado || l.erroMaquina !== null || !gwOk || faltam.length > 0 || m.indisponivel !== null));'), "o Ligar da ficha mudou de travas: acerte ligaDireto (modulos-ficha.ts)");
});

test("toda vista de cartão do app está nesta tabela", () => {
  const arquivos = (dir) => readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? arquivos(p) : p.endsWith(".ts") ? [p] : []; });
  const achadas = new Set();
  for (const arq of arquivos(path.join(raiz, "src/renderer")))
    for (const m of readFileSync(arq, "utf8").matchAll(/export function (\w+)\([^)]*\): (?:VistaDoCartao|CobrinhaCartaoVista)(?: \| null)? \{/g)) achadas.add(m[1]);
  // `comConfigurar` só acrescenta o botão de configurar à vista de um adicional da tabela; ele é conferido junto dela.
  const conhecidas = new Set([...Object.keys(VISTAS), ...Object.keys(SEM_MODULO_AINDA), "comConfigurar"]);
  assert.deepEqual([...achadas].sort(), [...conhecidas].sort(), "vista nova de cartão: ponha-a em VISTAS, com os estados do módulo, para a regra única valer nela");
});

test("os estados e a oferta são escritos uma vez só: as vistas usam o montador (modulos/cartao-do-modulo.ts)", () => {
  // Frases que só o montador escreve. Um cartão que as repete refez os estados à mão, e é assim que eles se separam.
  const SO_DO_MONTADOR = [/texto: "Desligado"/, /"Abrir o módulo"/, /rotulo: "Instalar"/, /rotulo: "Ligar"/, /"Já assinei: conferir"/, /`Assinar · \$\{/, /Vendo se o módulo já está nesta máquina/];
  const MONTADOR = "src/renderer/modulos/cartao-do-modulo.ts";
  const VISTAS_EM = ["src/renderer/recursos/adicional-core.ts", "src/renderer/modulos/modulos-tema-core.ts", "src/renderer/modulos/modulos-sugestoes-core.ts", "src/renderer/modulos/modulos-cobrinha.ts", "src/renderer/lib/acesso-web-core.ts", "src/renderer/lib/controle-externo-core.ts", "src/renderer/lib/contas-claude-adicional-core.ts"];
  const ler = (rel) => readFileSync(path.join(raiz, rel), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  for (const r of SO_DO_MONTADOR) assert.match(ler(MONTADOR), r, `o montador escreve ${r}`);
  for (const rel of VISTAS_EM) {
    const codigo = ler(rel);
    assert.match(codigo, /estadoDoModulo(<[^(]*>)?\(naMaquina, /, `${rel} monta os estados pelo montador`);
    for (const r of SO_DO_MONTADOR) assert.doesNotMatch(codigo, r, `${rel}: ${r} é do montador`);
  }
});
