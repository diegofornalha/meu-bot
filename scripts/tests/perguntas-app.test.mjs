// Perguntas com opções para clicar (módulo Sugestões, add-on meu-bot-sugestoes), o lado do app: o que o main e a janela
// combinam com o backend da máquina (scripts/tests/perguntas.test.mjs prova o backend com a CLI de mentira), as regras
// do cartão da conversa, o cartão do adicional na página Módulos e os pontos em que tudo isso se liga.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const regra = require("../../dist/shared/perguntas.js");
const { ADDONS } = require("../../dist/main/app/variant-core.js");
const web = require("../../dist/main/acesso-web/acesso-web-core.js");
const be = require("../../backend-colima/licenca.js");
const pg = require("../../backend-colima/perguntas.js");
const core = await import("../../dist/renderer/lib/perguntas-core.js");
const adicional = await import("../../dist/renderer/modulos/modulos-sugestoes-core.js");
const ferramentas = await import("../../dist/renderer/conversa/ferramentas-core.js");
const { ehIcone } = await import("../../dist/renderer/lib/icones.js");
const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

const ID = "0123456789abcdef01234567";
const COR = { pergunta: "Qual cor você prefere?", cabecalho: "Cor", opcoes: [{ rotulo: "Azul (Recomendado)", descricao: "Combina com o tema" }, { rotulo: "Verde", descricao: "" }], multipla: false };
const FRUTAS = { pergunta: "Quais frutas você quer?", cabecalho: "Frutas", opcoes: [{ rotulo: "Maçã", descricao: "" }, { rotulo: "Banana", descricao: "" }, { rotulo: "Uva", descricao: "" }], multipla: true };
const cartao = (...perguntas) => ({ id: ID, perguntas });

test("o add-on existe no app e na cópia do backend, o Pro não o inclui e ele não lista módulos", () => {
  assert.equal(regra.ADDON_SUGESTOES, "meu-bot-sugestoes"); assert.equal(regra.ADDON_SUGESTOES, pg.PRODUTO);
  assert.equal(regra.CABECALHO_PERGUNTAS, "X-Meu-Bot-Perguntas");
  const a = ADDONS.find((x) => x.nome === regra.ADDON_SUGESTOES);
  assert.ok(a !== undefined && a.rotulo === "Sugestões" && !a.modulos && !a.semLicenca);
  assert.match(a.descricao, /O Pro NÃO o inclui/);
  assert.deepEqual(be.parseProdutos([regra.ADDON_SUGESTOES]), [regra.ADDON_SUGESTOES]);
});

test("tudo o que o backend manda no stream o app lê, nos mesmos tetos; o que não se entende não vira cartão", () => {
  // No limite de cada teto do backend: 6 perguntas, 8 opções, textos inteiros, cabeçalho e descrição cortados por ele.
  const grande = { questions: Array.from({ length: 6 }, (_, i) => ({ question: `${"p".repeat(1990)} ${i}?`, header: "c".repeat(200), multiSelect: i % 2 === 1, options: Array.from({ length: 8 }, (_, k) => ({ label: `${"r".repeat(290)} ${k}`, description: "d".repeat(3000) })) })) };
  const n = pg.normalizar(grande);
  assert.ok(n !== null);
  assert.deepEqual(regra.lerPerguntaDoStream({ id: ID, perguntas: n.perguntas }), { tipo: "nova", pergunta: { id: ID, perguntas: n.perguntas } });
  assert.deepEqual(regra.lerPerguntaDoStream({ id: ID, perguntas: [COR, FRUTAS] }), { tipo: "nova", pergunta: cartao(COR, FRUTAS) });
  assert.deepEqual(regra.lerPerguntaDoStream({ id: ID, fim: true }), { tipo: "fim", id: ID });
  // O id é o que a rota da resposta aceita: só o formato sorteado pelo backend.
  for (const id of [undefined, "", "abc", "X".repeat(24), `${ID}/../x`, 12]) assert.equal(regra.lerPerguntaDoStream({ id, perguntas: [COR] }), null, `id ${String(id)}`);
  for (const ruim of [null, undefined, "x", {}, { id: ID }, { id: ID, perguntas: [] }, { id: ID, perguntas: Array(7).fill(COR) }, { id: ID, perguntas: [COR, COR] },
    { id: ID, perguntas: [{ ...COR, pergunta: "  " }] }, { id: ID, perguntas: [{ ...COR, opcoes: [] }] }, { id: ID, perguntas: [{ ...COR, opcoes: Array.from({ length: 9 }, (_, i) => ({ rotulo: `o${i}`, descricao: "" })) }] },
    { id: ID, perguntas: [{ ...COR, opcoes: [{ rotulo: "A", descricao: "" }, { rotulo: "A", descricao: "" }] }] }, { id: ID, perguntas: [{ ...COR, opcoes: [{ rotulo: "", descricao: "" }] }] }, { id: ID, perguntas: [{ ...COR, opcoes: "x" }] }, { id: ID, perguntas: [null] }])
    assert.equal(regra.lerPerguntaDoStream(ruim), null, JSON.stringify(ruim)?.slice(0, 80));
  // Campo a mais ou tipo torto num campo opcional não derruba: vira o padrão.
  assert.deepEqual(regra.lerPerguntaDoStream({ id: ID, perguntas: [{ pergunta: "Sim?", opcoes: [{ rotulo: "Sim" }], multipla: "sim", extra: 1 }] }).pergunta.perguntas, [{ pergunta: "Sim?", cabecalho: "", opcoes: [{ rotulo: "Sim", descricao: "" }], multipla: false }]);
});

test("a fila do main: um cartão por vez em cada conversa, e só quem espera pode ser respondido", () => {
  const f = regra.criarFilaDePerguntas();
  const a = cartao(COR), b = { id: "ffffffffffffffffffffffff", perguntas: [FRUTAS] };
  assert.equal(f.daVez("c1"), null); assert.equal(f.espera("c1", a.id), false); assert.equal(f.limpar("c1"), false);
  assert.equal(f.chegou("c1", a), a);
  assert.equal(f.chegou("c1", a), a, "o mesmo cartão de novo não entra duas vezes");
  assert.equal(f.chegou("c1", b), a, "o segundo espera a vez");
  assert.equal(f.espera("c1", b.id), true); assert.equal(f.espera("c2", a.id), false, "cartão de outra conversa não passa");
  assert.equal(f.acabou("c1", a.id), b); assert.equal(f.daVez("c1"), b); assert.equal(f.espera("c1", a.id), false);
  assert.equal(f.acabou("c1", "nao-existe"), b);
  assert.equal(f.acabou("c1", b.id), null); assert.equal(f.daVez("c1"), null);
  f.chegou("c1", a); f.chegou("c2", b);
  assert.equal(f.limpar("c1"), true); assert.equal(f.daVez("c1"), null); assert.equal(f.daVez("c2"), b, "o fim de um turno não mexe na outra conversa");
});

test("as respostas da janela são conferidas no main antes de irem à máquina", () => {
  const c = cartao(COR, FRUTAS);
  assert.deepEqual(regra.lerRespostas(["Verde", ["Maçã", "Uva"]], c), ["Verde", ["Maçã", "Uva"]]);
  assert.deepEqual(regra.lerRespostas(["algo meu", "uma só"], c), ["algo meu", "uma só"], "o texto do Outro passa como veio");
  for (const ruim of [null, "Verde", [], ["Verde"], ["Verde", [], "x"], ["Verde", []], ["", ["Maçã"]], ["   ", ["Maçã"]], [3, ["Maçã"]], ["Verde", ["Maçã", 3]], ["Verde", Array(13).fill("x")], ["x".repeat(2001), ["Maçã"]], [{ a: 1 }, ["Maçã"]]])
    assert.equal(regra.lerRespostas(ruim, c), null, JSON.stringify(ruim)?.slice(0, 60));
  assert.equal(regra.lerRespostas(["Verde"], null), null, "sem cartão esperando, nada vai");
});

test("o cartão: escolha única, múltipla e o Outro, com a resposta no formato que a máquina aceita", () => {
  const c = cartao(COR, FRUTAS);
  let e = core.novoCartao(c);
  assert.deepEqual(e, { id: ID, atual: 0, marcas: [{ opcoes: [], outro: false, texto: "" }, { opcoes: [], outro: false, texto: "" }] });
  assert.equal(core.respostasDoCartao(c, e), null);
  // Escolha única: a última marcada fica sozinha; índice fora da lista não muda nada.
  e = core.marcarOpcao(e, COR, 0); e = core.marcarOpcao(e, COR, 1);
  assert.deepEqual(e.marcas[0].opcoes, [1]); assert.equal(core.respostaDe(COR, e.marcas[0]), "Verde");
  for (const fora of [-1, 2, 1.5, Number.NaN]) assert.equal(core.marcarOpcao(e, COR, fora), e);
  // O Outro toma o lugar da opção; sem texto ainda não é resposta; com texto, é o texto aparado.
  let o = core.marcarOutro(e, COR);
  assert.deepEqual(o.marcas[0], { opcoes: [], outro: true, texto: "" }); assert.equal(core.respostaDe(COR, o.marcas[0]), null);
  o = core.escreverOutro(e, COR, "  roxo, que não está na lista  ");
  assert.equal(core.respostaDe(COR, o.marcas[0]), "roxo, que não está na lista"); assert.deepEqual(o.marcas[0].opcoes, [], "escrever desmarca a opção");
  // Voltar a uma opção desmarca o Outro, e o que foi escrito fica guardado para a volta.
  const volta = core.marcarOpcao(o, COR, 0);
  assert.equal(core.respostaDe(COR, volta.marcas[0]), "Azul (Recomendado)"); assert.equal(volta.marcas[0].texto, "  roxo, que não está na lista  ");
  assert.equal(core.escreverOutro(e, COR, "x".repeat(5000)).marcas[0].texto.length, core.MAX_TEXTO_DO_OUTRO);
  // Múltipla: entra e sai; a resposta sai na ordem das opções, com o texto do Outro por último e sem repetir.
  let m = core.andar(c, e, 1);
  assert.equal(m.atual, 1);
  m = core.marcarOpcao(m, FRUTAS, 2); m = core.marcarOpcao(m, FRUTAS, 0); m = core.marcarOpcao(m, FRUTAS, 1); m = core.marcarOpcao(m, FRUTAS, 1);
  assert.deepEqual(m.marcas[1].opcoes, [0, 2]); assert.deepEqual(core.respostaDe(FRUTAS, m.marcas[1]), ["Maçã", "Uva"]);
  m = core.escreverOutro(m, FRUTAS, " Manga ");
  assert.deepEqual(m.marcas[1].opcoes, [0, 2], "na múltipla, escrever soma"); assert.deepEqual(core.respostaDe(FRUTAS, m.marcas[1]), ["Maçã", "Uva", "Manga"]);
  assert.deepEqual(core.respostaDe(FRUTAS, core.escreverOutro(m, FRUTAS, "Uva").marcas[1]), ["Maçã", "Uva"], "o que já está marcado não repete");
  const semOutro = core.marcarOutro(m, FRUTAS);
  assert.equal(semOutro.marcas[1].outro, false); assert.deepEqual(core.respostaDe(FRUTAS, semOutro.marcas[1]), ["Maçã", "Uva"], "desmarcado, o texto não vai");
  assert.equal(core.respostaDe(FRUTAS, { opcoes: [], outro: true, texto: "   " }), null); assert.equal(core.respostaDe(FRUTAS, undefined), null);
  // O que o cartão monta é exatamente o que o main deixa passar e o backend entrega à CLI.
  const respostas = core.respostasDoCartao(c, m);
  assert.deepEqual(respostas, ["Verde", ["Maçã", "Uva", "Manga"]]);
  assert.deepEqual(regra.lerRespostas(respostas, c), respostas);
  assert.deepEqual(pg.montar(c.perguntas, respostas), { "Qual cor você prefere?": "Verde", "Quais frutas você quer?": ["Maçã", "Uva", "Manga"] });
});

test("o rodapé: a próxima só com a pergunta respondida, o Enviar só com todas, e as teclas de atalho", () => {
  const c = cartao(COR, FRUTAS);
  let e = core.novoCartao(c);
  assert.deepEqual(core.passoDoCartao(c, e), { atual: 0, total: 2, posicao: "1 de 2", anterior: false, principal: "proxima", pode: false });
  assert.equal(core.andar(c, e, 1), e, "sem resposta, não anda"); assert.equal(core.andar(c, e, -1), e, "antes da primeira não há nada");
  e = core.marcarOpcao(e, COR, 0);
  assert.equal(core.passoDoCartao(c, e).pode, true);
  e = core.andar(c, e, 1);
  assert.deepEqual(core.passoDoCartao(c, e), { atual: 1, total: 2, posicao: "2 de 2", anterior: true, principal: "enviar", pode: false });
  assert.equal(core.andar(c, e, 1), e, "na última, a próxima não existe");
  e = core.marcarOpcao(e, FRUTAS, 1);
  assert.equal(core.passoDoCartao(c, e).pode, true);
  assert.equal(core.andar(c, e, -1).atual, 0);
  const um = cartao(COR);
  assert.deepEqual(core.passoDoCartao(um, core.novoCartao(um)), { atual: 0, total: 1, posicao: "", anterior: false, principal: "enviar", pode: false });
  // 1 a 9 pela ordem, só as que existem; 0 é o Outro; o resto não é do cartão.
  assert.equal(core.opcaoDaTecla("1", 3), 0); assert.equal(core.opcaoDaTecla("3", 3), 2); assert.equal(core.opcaoDaTecla("4", 3), null);
  assert.equal(core.opcaoDaTecla("0", 3), "outro");
  for (const t of ["a", "Enter", " ", "10", "", "١"]) assert.equal(core.opcaoDaTecla(t, 8), null, t);
});

test("o cartão da vez que chega de novo conserva o que a pessoa marcou; outro cartão começa limpo", () => {
  const c = cartao(COR);
  const e = core.marcarOpcao(core.novoCartao(c), COR, 1);
  assert.equal(core.estadoPara(e, c), e);
  assert.deepEqual(core.estadoPara(e, { id: "ffffffffffffffffffffffff", perguntas: [COR] }).marcas, [{ opcoes: [], outro: false, texto: "" }]);
  assert.deepEqual(core.estadoPara(e, cartao(COR, FRUTAS)).marcas.length, 2, "mesmo id com outras perguntas não reaproveita marcas tortas");
  assert.deepEqual(core.estadoPara(undefined, c), core.novoCartao(c));
  assert.equal(core.avisoDaPergunta(c), "Pergunta para você: Qual cor você prefere?");
});

test("cartão de Módulos: a oferta para quem não tem; para quem tem, a situação do módulo na máquina", () => {
  const OFERTA = { rotulo: "Sugestões", centavos: 9700, slug: "sugestoes" };
  const estado = (o = {}) => ({ liberado: false, ligado: false, incluido: false, pelaMaquina: false, logado: true, aVenda: OFERTA, ...o });
  const tem = estado({ liberado: true, ligado: true });
  // O módulo na lista da página (o que a ficha dele lê): ligado, sem teste rodado e na versão do catálogo.
  const modulo = (o = {}) => ({ estado: { ligado: true }, desatualizado: false, teste: null, testar: null, versao: "0.1.0", ...o });
  const ligado = adicional.cartaoSugestoes({ ...tem, incluido: true }, modulo());
  assert.deepEqual(ligado.selo, { texto: "Ligado", classe: "pill-on" }); assert.match(ligado.linha, /^Incluído na sua conta de super admin\. Nesta máquina o agente já pergunta com opções/);
  assert.deepEqual(ligado.acoes, [{ acao: "abrir", rotulo: "Abrir o módulo", principal: false }]);
  const desligado = adicional.cartaoSugestoes(tem, modulo({ estado: { ligado: false } }));
  assert.equal(desligado.selo.texto, "Desligado"); assert.match(desligado.linha, /^Assinado na sua conta\. Ligue o módulo para o agente perguntar com opções nesta máquina\.$/);
  assert.deepEqual(desligado.acoes.map((a) => [a.acao, a.rotulo, a.principal]), [["ligar", "Ligar", true], ["abrir", "Abrir o módulo", false]]);
  assert.match(adicional.cartaoSugestoes({ ...tem, pelaMaquina: true }, modulo()).linha, /^Liberado pela licença desta máquina\./, "o direito que vem da máquina não vira \"assinado na sua conta\"");
  assert.equal(adicional.cartaoSugestoes(tem, modulo({ desatualizado: true })).selo.texto, "Atualização disponível (0.1.0)", "o selo é o da ficha do módulo");
  // Falta instalar: com o repositório no ar, Instalar (a prévia de Meus módulos); antes disso, nenhum botão que falharia.
  const instalar = adicional.cartaoSugestoes(tem, "fora", true);
  assert.equal(instalar.selo.texto, "Falta instalar"); assert.deepEqual(instalar.acoes, [{ acao: "instalar", rotulo: "Instalar", principal: true }]);
  const semRepo = adicional.cartaoSugestoes(tem, "fora", false);
  assert.deepEqual(semRepo.acoes, []); assert.match(semRepo.linha, /ainda não foi publicado.*cola o caminho em Meus módulos/);
  assert.deepEqual(adicional.cartaoSugestoes(tem, "fora"), adicional.cartaoSugestoes(tem, "fora", adicional.SUGESTOES_PUBLICADO));
  assert.match(regra.REPO_SUGESTOES, /^https:\/\/github\.com\/meu-bot-modulos\/meu-bot-sugestoes$/);
  // Sem a lista da máquina o cartão não inventa: nem "falta instalar", nem "ligado".
  for (const [como, frase] of [["lendo", /Vendo se o módulo já está nesta máquina…$/], ["sem-resposta", /Não consegui ver se o módulo está nesta máquina\.$/]]) {
    const v = adicional.cartaoSugestoes(tem, como, true);
    assert.equal(v.selo.texto, "Adicional"); assert.match(v.linha, frase); assert.deepEqual(v.acoes, []);
  }
  // Sem o direito: fora de venda o cartão nem aparece (não é "liberado para todos"); à venda, a oferta de R$ 97.
  assert.equal(adicional.cartaoSugestoes(estado({ aVenda: null }), "fora"), null);
  assert.equal(adicional.cartaoSugestoes(estado({ aVenda: null }), modulo()), null, "o módulo na máquina não dá o direito");
  assert.deepEqual(adicional.cartaoSugestoes(estado({ logado: false }), "fora").acoes.map((a) => a.acao), ["marketplace"]);
  const oferta = adicional.cartaoSugestoes(estado(), modulo());
  assert.equal(oferta.selo.texto, "R$ 97/mês"); assert.match(oferta.linha, /o Pro não inclui/); assert.equal(oferta.caminho.endsWith("sugestoes"), true);
  assert.deepEqual(oferta.acoes.map((a) => [a.acao, a.rotulo]), [["assinar", "Assinar · R$ 97/mês"], ["conferir", "Já assinei: conferir"]], "com o módulo ligado e sem o adicional, o cartão ainda é a oferta");
});

test("na conversa, a pergunta é uma linha própria; e o celular fica sabendo onde responder", () => {
  const r = ferramentas.rotuloDaFerramenta("AskUserQuestion", "Qual cor você prefere?");
  assert.deepEqual([r.verbo, r.alvo, r.icone, r.categoria], ["Perguntou", "Qual cor você prefere?", "message-circle-question", "pergunta"]);
  assert.equal(ehIcone(r.icone), true);
  assert.equal(ferramentas.verboAoVivo(r.verbo), "Perguntando");
  assert.equal(ferramentas.resumoDoGrupo(["leu", "pergunta"]), "leu 1 arquivo · fez 1 pergunta"); assert.equal(ferramentas.resumoDoGrupo(["pergunta", "pergunta"]), "fez 2 perguntas");
  assert.deepEqual(web.sinalAoVivo("chat:pergunta", { conversationId: "c1", pergunta: cartao(COR) }), { conversa: "c1", s: "aviso", texto: web.AVISO_DA_PERGUNTA });
  assert.equal(web.sinalAoVivo("chat:pergunta", { conversationId: "c1", pergunta: null }), null, "o cartão que saiu não vira aviso");
  assert.match(web.AVISO_DA_PERGUNTA, /Responda no meu-bot do computador/);
});

test("o main: o direito é da conta, o cabeçalho só vai com ele e o cartão não sobra depois do turno", () => {
  const m = ler("src/main/conversa/perguntas.ts");
  assert.match(m, /if \(contaView\(\)\.conta\?\.licenca\.semPrazo === true\) return "super";/, "o super admin sempre tem");
  assert.match(m, /acessoAddonNaLicenca\(licencaDaConta\(\), ADDON_SUGESTOES\) === "ok"/);
  assert.match(m, /acessoModulos\(await lerLicenca\(host\), host, ADDON_SUGESTOES\) === "ok" \? "maquina" : null;/, "a licença da máquina também libera, e o cartão diz de onde veio");
  assert.doesNotMatch(m, /proOk|testeOk|assertAcesso/, "o Pro e o teste grátis não liberam");
  assert.match(m, /if \(pelaWeb \|\| caps\(\)\.maquinaFixa !== null\) return false;/, "pelo celular e no Compartilhado o turno não pede o cartão");
  assert.match(m, /return novo \?\? guardado\?\.tem \?\? false;/, "sem direito conhecido, o recurso pago não abre no escuro");
  assert.match(m, /setTimeout\(\(\) => ok\(null\), ESPERA_DO_TURNO_MS\)/, "o turno não fica esperando a rede");
  assert.match(m, /if \(!perguntasPendentes\.espera\(conv\.id, id\)\) return \{ ok: false, erro: /, "resposta a cartão que não espera nem vai à máquina");
  const b = ler("src/main/maquina/backend.ts");
  assert.match(b, /const dasPerguntas = perguntasParaOTurno\(host, pelaWeb\);/);
  assert.match(b, /\.\.\.\(comPerguntas \? \{ \[CABECALHO_PERGUNTAS\]: "1" \} : \{\}\)/);
  assert.match(b, /const daVez = p\.tipo === "nova" \? perguntasPendentes\.chegou\(conversationId, p\.pergunta\) : perguntasPendentes\.acabou\(conversationId, p\.id\);/);
  assert.match(b, /if \(perguntasPendentes\.limpar\(conversationId\) && !cancelled\(\)\) out\.send\("chat:pergunta", \{ conversationId, pergunta: null \}\);/);
  const cliente = ler("src/main/ipc/client.ts");
  assert.match(cliente, /if \(cartao === null \|\| cartao\.id !== p\.id\) return \{ ok: false as const, erro: /, "só o cartão da vez é respondido");
  assert.match(cliente, /if \(p\.respostas === null\) return responderPergunta\(owned\.conv, p\.id, null\);/, "fechar no X é pular");
  const politica = ler("src/main/ipc/ipc-policy.ts"), preload = ler("src/preload/preload.ts");
  for (const canal of ["perguntas:estado", "perguntas:conferir", "perguntas:assinar", "chat:pergunta-responder", "chat:pergunta-pendente"]) { assert.ok(politica.includes(`"${canal}"`), canal); assert.ok(preload.includes(`"${canal}"`), canal); assert.ok(cliente.includes(`handleClient("${canal}"`), canal); }
  assert.match(preload, /"chat:pergunta",/, "a janela ouve o cartão da vez");
});

test("a janela: o cartão mora em cima do campo, primeiro para o Duo fechado, e a página Módulos conhece o adicional", () => {
  const html = ler("src/renderer/index.html");
  const caixa = html.slice(html.indexOf('class="composer-caixa"'));
  const ordem = ['id="plano-faixa"', 'id="pergunta-cartao"', 'id="input"', 'class="composer-barra"'].map((t) => caixa.indexOf(t));
  assert.ok(ordem.every((n) => n > 0) && ordem.every((n, i) => i === 0 || n > ordem[i - 1]), `o cartão entra antes do campo e da barra: ${ordem.join(",")}`);
  const css = ler("src/renderer/style.css");
  assert.match(css, /\.composer-caixa\.com-pergunta > textarea \{ display: none; \}/, "enquanto o cartão espera, o campo sai da frente");
  assert.match(css, /\.pergunta-cartao \{[^}]*flex-direction: column;[^}]*max-height: min\(56vh, 440px\)/, "uma coluna, com teto de altura");
  assert.match(css, /\.pergunta-rolagem \{[^}]*overflow-y: auto/, "só a pergunta e as opções rolam");
  assert.match(css, /\.pergunta-opcao \{[^}]*min-height: 44px/, "cada opção é um alvo de toque inteiro");
  assert.match(css, /body\.composer-hidden:has\(#pergunta-cartao:not\(\[hidden\]\)\) \.composer \{ display: block; \}/, "com a barra recolhida, a pergunta não fica escondida");
  assert.match(css, /\.pergunta-fechar \{ position: relative;[^}]*width: var\(--h-2\); height: var\(--h-2\);/);
  assert.match(css, /\.pergunta-fechar::before \{ content: ""; position: absolute; inset: -6px; \}/, "o X desenha 32 px e aceita o toque em 44");
  assert.match(css, /\.tab\.pergunta \.tab-title::before \{ content: "\? ";/, "a marca vem antes do título: no fim, o corte do título comprido a escondia");
  assert.match(css, /\.tab\.pergunta \.tab-title::after \{ content: none; \}/, "e as reticências de ocupada saem");
  assert.ok(!/@media[^{]*(min|max)-width[^{]*\{[^}]*\.pergunta-/.test(css), "nenhuma regra de largura: a de base já é a do Duo fechado");
  const r = ler("src/renderer/renderer.ts");
  assert.match(r, /paintPlano\(\);\n {2}paintPergunta\(\);/, "a caixa repinta o cartão junto");
  assert.match(r, /limparAnexos\(id\);\n {2}esquecerPergunta\(id\);/);
  assert.match(r, /\nligarPerguntas\(\);\n/); assert.match(r, /\nligarSugestoes\(\);\n/);
  assert.match(r, /sugestoes: !caps\.chat \|\| caps\.maquinaFixa !== null \? null : \{ estado: estadoDasSugestoes,/);
  const t = ler("src/renderer/conversa/perguntas.ts");
  assert.match(t, /campo\.addEventListener\("pointerdown", /, "clicar no campo escolhe o Outro");
  assert.doesNotMatch(t, /campo\.addEventListener\("focus"/, "passar pelo campo com o Tab não troca a opção marcada");
  assert.match(t, /if \(montado === null \|\| ev\.metaKey \|\| ev\.ctrlKey \|\| ev\.altKey \|\| ev\.isComposing\) return;/, "os atalhos do app seguem com o cartão aberto");
  assert.doesNotMatch(t, /"Escape"/, "o Esc não fecha a pergunta: fechar é no X, de propósito");
  const pagina = ler("src/renderer/modulos/modulos-page.ts");
  assert.match(pagina, /novoAdicional\("Sugestões", "message-circle-question", "modulo-cartao-sugestoes", DESCRICAO_SUGESTOES, /);
  assert.match(pagina, /sugestoesAparece\(\) \? gx : null/, "sem o direito e fora de venda, o cartão não aparece");
  // O mesmo caminho do Tema pelo chat: instalar pela prévia de Meus módulos, ligar e abrir na ficha do módulo.
  assert.match(pagina, /if \(ad === gx && acao === "instalar"\) \{ instalarDe\(REPO_SUGESTOES\); return; \}/);
  assert.match(pagina, /if \(ad === gx && \(acao === "abrir" \|\| acao === "ligar"\)\) \{ abrirFicha\(MODULO_SUGESTOES, acao === "ligar"\); return; \}/);
  assert.match(pagina, /temaAparece\(\) \? tx : null, sugestoesAparece\(\) \? gx : null/, "os dois adicionais que são módulos ficam lado a lado");
});
