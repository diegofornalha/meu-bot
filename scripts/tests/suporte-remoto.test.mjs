// "Permitir suporte" (suporte remoto): o link do chat, o estado nas Configurações, a entrada do suporte no controle do app e as
// ferramentas novas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const req = createRequire(import.meta.url);
const { LINK_PERMITIR_SUPORTE, SUPORTE_DESLIGADO, SUPORTE_REGISTRO_MS, SUPORTE_RENOVA_MS, SUPORTE_TENTA_MS, SUPORTE_FALHAS_MAX, aposRenovar, ehLinkDoSuporte, suporteNasConfiguracoes, avisoDoSuporte, AVISO_PERMITIR_SUPORTE, TITULO_PERMITIR_SUPORTE } = req("../../dist/shared/suporte-remoto.js");
const { ficaDepoisDoSuporte, DONO_SUPORTE, FERRAMENTAS, ROTA_SUPORTE_VIVO, entradaDoControle, ferramenta, pedidoDoSuporte, pedidoOk, roteador } = req("../../dist/main/controle-remoto/controle-remoto-core.js");
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("link do chat: só o endereço exato liga o suporte", () => {
  assert.equal(ehLinkDoSuporte(LINK_PERMITIR_SUPORTE), true);
  assert.equal(ehLinkDoSuporte("https://agentesgrok.com/app/suporte/?permitir=1"), true);
  for (const u of ["http://agentesgrok.com/app/suporte?permitir=1", "https://agentesgrok.com.evil.com/app/suporte?permitir=1", "https://agentesgrok.com/app/suporte", "https://agentesgrok.com/app/suporte?permitir=0", "https://agentesgrok.com/app/suporte?permitir=1&x=2", "https://agentesgrok.com/app/suporte?permitir=1#a", "https://u@agentesgrok.com/app/suporte?permitir=1", "https://agentesgrok.com:8443/app/suporte?permitir=1", "https://agentesgrok.com/app/este-computador?acesso=completo", "não é url"])
    assert.equal(ehLinkDoSuporte(u), false, u);
});

test("sem prazo e sem nada flutuando: o estado e o botão ficam em Configurações › Suporte, e a mudança vira aviso na conversa", () => {
  // O registro na conta é que vence (e o app o renova antes): cabe no teto de 2 h que a conta aceita.
  assert.ok(SUPORTE_RENOVA_MS < SUPORTE_REGISTRO_MS && SUPORTE_REGISTRO_MS <= 2 * 3600000);
  assert.deepEqual(SUPORTE_DESLIGADO, { fase: "desligado", desde: null, erro: null });
  const d = suporteNasConfiguracoes(SUPORTE_DESLIGADO);
  assert.deepEqual([d.botao, d.acao, d.erro], ["Permitir suporte…", "ligar", false]);
  const desde = new Date(2026, 11, 11, 15, 48).toISOString();
  const l = suporteNasConfiguracoes({ fase: "ligado", desde, erro: null });
  assert.deepEqual([l.botao, l.acao], ["Desligar", "desligar"]);
  assert.match(l.texto, /^Suporte conectado desde as 15:48\./);
  assert.deepEqual([suporteNasConfiguracoes({ fase: "ligando", desde: null, erro: null }).botao, suporteNasConfiguracoes({ fase: "ligando", desde: null, erro: null }).acao], ["Cancelar", "desligar"]);
  const e = suporteNasConfiguracoes({ fase: "erro", desde: null, erro: "O suporte não ligou: sem conta" });
  assert.deepEqual([e.texto, e.erro, e.acao], ["O suporte não ligou: sem conta", true, "ligar"]);
  // Nenhum texto promete prazo nem faixa.
  for (const t of [AVISO_PERMITIR_SUPORTE, TITULO_PERMITIR_SUPORTE, d.texto, l.texto]) assert.doesNotMatch(t, /2 horas|2 h\b|faixa|sozinho/, t);
  assert.match(AVISO_PERMITIR_SUPORTE, /tela deste computador/);
  assert.match(AVISO_PERMITIR_SUPORTE, /até você desligar em Configurações › Suporte, ou até fechar o app/);
  // Aviso na conversa: ligou, não ligou, desligou; "ligando" e estado repetido não dizem nada.
  assert.deepEqual(avisoDoSuporte("ligando", { fase: "ligado", desde, erro: null }), { texto: "Suporte ligado. Para desligar: Configurações › Suporte, ou feche o app.", tom: "info" });
  assert.deepEqual(avisoDoSuporte("ligando", { fase: "erro", desde: null, erro: "O suporte não ligou: x" }), { texto: "O suporte não ligou: x", tom: "warn" });
  // Caiu com o suporte ligado (a conta parou de aceitar o registro): a pessoa fica sabendo, na conversa e nas Configurações.
  const caiu = { fase: "erro", desde: null, erro: "O suporte foi desligado: a conta parou de aceitar o registro dele. HTTP 500 Ligue de novo quando precisar." };
  assert.deepEqual(avisoDoSuporte("ligado", caiu), { texto: caiu.erro, tom: "warn" });
  assert.deepEqual([suporteNasConfiguracoes(caiu).texto, suporteNasConfiguracoes(caiu).botao], [caiu.erro, "Permitir suporte…"]);
  assert.deepEqual(avisoDoSuporte("ligado", SUPORTE_DESLIGADO), { texto: "Suporte desligado.", tom: "info" });
  assert.equal(avisoDoSuporte("desligado", { fase: "ligando", desde: null, erro: null }), null);
  assert.equal(avisoDoSuporte("ligando", SUPORTE_DESLIGADO), null, "cancelou antes de ligar: nada a dizer");
  assert.equal(avisoDoSuporte("ligado", { fase: "ligado", desde, erro: null }), null);
  // No app: nenhum temporizador desliga o suporte; a renovação do registro é o único relógio. Nada de faixa na janela.
  const sr = readFileSync(join(raiz, "src", "main", "suporte-remoto", "suporte-remoto.ts"), "utf8");
  assert.doesNotMatch(sr, /setTimeout\(\(\) => \{ void desligarSuporteRemoto/);
  assert.match(sr, /agendarRenovacao\(s, SUPORTE_RENOVA_MS\);/);
  assert.match(sr, /expiraEm: new Date\(Date\.now\(\) \+ SUPORTE_REGISTRO_MS\)/);
  const janela = readFileSync(join(raiz, "src", "renderer", "agente", "suporte-remoto.ts"), "utf8") + readFileSync(join(raiz, "src", "renderer", "style.css"), "utf8");
  assert.doesNotMatch(janela, /suporte-faixa/);
  // Nem ponto no botão Configurações: o estado só aparece em Configurações › Suporte e no aviso da conversa.
  assert.doesNotMatch(janela, /suporte-ligado|settingsBtn/);
  assert.match(readFileSync(join(raiz, "src", "renderer", "index.html"), "utf8"), /data-group="suporte"[\s\S]{0,400}id="suporte-remoto-body"/);
});

test("renovação do registro que falha: tenta de novo a cada minuto e, com o registro vencido, desliga dizendo por quê", () => {
  assert.equal(aposRenovar(true, 0), "seguir");
  assert.equal(aposRenovar(true, 29), "seguir", "voltou a renovar: segue ligado");
  assert.equal(aposRenovar(false, 1), "tentar-logo");
  assert.equal(aposRenovar(false, SUPORTE_FALHAS_MAX - 1), "tentar-logo");
  assert.equal(aposRenovar(false, SUPORTE_FALHAS_MAX), "desligar");
  // Só desliga depois que o registro venceu de fato: as tentativas cobrem a validade dele.
  assert.ok(SUPORTE_FALHAS_MAX * SUPORTE_TENTA_MS >= SUPORTE_REGISTRO_MS);
  const sr = readFileSync(join(raiz, "src", "main", "suporte-remoto", "suporte-remoto.ts"), "utf8");
  // Na falha: conta, tenta logo; no limite derruba e o estado vira erro com a frase (não fica "Suporte conectado").
  assert.match(sr, /s\.falhas \+= 1;[\s\S]{0,200}aposRenovar\(false, s\.falhas\) === "tentar-logo"\) \{ agendarRenovacao\(s, SUPORTE_TENTA_MS\); return; \}[\s\S]{0,200}derrubar\(\);\n\s+mudar\(\{ fase: "erro", desde: null, erro: `O suporte foi desligado: /);
  assert.match(sr, /s\.falhas = 0;\n\s+agendarRenovacao\(s, SUPORTE_RENOVA_MS\);/);
});

test("tela inteira no macOS sem a permissão de Gravação de Tela: o erro diz o que pedir à pessoa", () => {
  const termApi = readFileSync(join(raiz, "src", "main", "terminal", "term-api.ts"), "utf8");
  assert.match(termApi, /getMediaAccessStatus\("screen"\)/);
  assert.match(termApi, /Gravação de Tela e Áudio do Sistema/);
});

const reqHttp = (h = {}, o = {}) => ({ method: "POST", url: "/mcp", headers: { host: "127.0.0.1:51234", authorization: "Bearer " + "s".repeat(64), "content-type": "application/json", ...h }, ...o });
test("entrada do suporte: o token da sessão, de qualquer porta do loopback; nada de página, de outro host ou de outro token", () => {
  const T = "s".repeat(64);
  assert.equal(pedidoDoSuporte(reqHttp(), T), true);
  assert.equal(pedidoDoSuporte(reqHttp({ host: "localhost:7830" }), T), true);
  assert.equal(pedidoDoSuporte(reqHttp(), ""), false, "suporte desligado: nada entra por ele");
  assert.equal(pedidoDoSuporte(reqHttp({ authorization: "Bearer " + "x".repeat(64) }), T), false);
  assert.equal(pedidoDoSuporte(reqHttp({ host: "evil.com:51234" }), T), false);
  assert.equal(pedidoDoSuporte(reqHttp({ host: "127.0.0.1" }), T), false);
  assert.equal(pedidoDoSuporte(reqHttp({ origin: "https://evil.com" }), T), false);
  assert.equal(pedidoDoSuporte(reqHttp({ "content-type": "text/plain" }), T), false);
  assert.equal(pedidoDoSuporte(reqHttp({}, { method: "GET" }), T), false);
  assert.equal(pedidoDoSuporte(reqHttp({}, { url: "/outra" }), T), false);
  // O pedido do suporte, com a porta de lá, não passa pela entrada normal (que exige a porta deste app).
  assert.equal(pedidoOk(reqHttp(), 7830, T).ok, false);
  assert.equal(DONO_SUPORTE.rotulo, "Suporte");
});

test("ferramentas do suporte: tela inteira, ponte e diagnóstico vão às rotas do app; só leitura", () => {
  for (const [nome, rota] of [["tela_print", "tela"], ["ponte_estado", "ponte"], ["diagnostico", "diagnostico"]]) {
    assert.ok(ferramenta(nome), nome);
    assert.equal(ferramenta(nome).annotations.readOnlyHint, true, nome);
    assert.deepEqual(roteador(nome, {}), { alvo: "terminal", rota, corpo: {} });
  }
  assert.equal(new Set(FERRAMENTAS.map((f) => f.name)).size, FERRAMENTAS.length);
  // A tela inteira só responde com o suporte ligado (term-api.ts confere antes de capturar).
  const termApi = readFileSync(join(raiz, "src", "main", "terminal", "term-api.ts"), "utf8");
  assert.match(termApi, /case "\/tela": \{\n[^\n]*\n\s+if \(!suporteLigado\(\)\) throw/);
});

test("o controle do app chega às rotas no próprio processo (sem socket Unix: também no Windows)", () => {
  const cr = readFileSync(join(raiz, "src", "main", "controle-remoto", "controle-remoto.ts"), "utf8");
  assert.match(cr, /if \(d\.alvo === "terminal"\) \{\n\s+const r = await atenderNoApp\(/);
  assert.match(cr, /const entrada = entradaDoControle\(req, portaAtiva, c, tokenSuporte, tokenInterno, inspector\);/);
});

test("depois do suporte o servidor só fica de pé onde subiria sozinho: a pessoa ligou e o app tem o controle externo", () => {
  assert.equal(ficaDepoisDoSuporte(true, true), true);
  assert.equal(ficaDepoisDoSuporte(false, true), false);
  // Chave gravada num app sem o controle externo (o Windows de antes): a porta não fica aberta, e a chave não entra.
  assert.equal(ficaDepoisDoSuporte(true, false), false);
  const cr = readFileSync(join(raiz, "src", "main", "controle-remoto", "controle-remoto.ts"), "utf8");
  // O Inspector ou um derivado usando o controle (cada um com a sua chave) também o mantêm de pé.
  assert.match(cr, /const usoInterno = \(\): boolean => tokenInterno !== "" \|\| tokenInspector !== "";/);
  assert.match(cr, /if \(!ficaDepoisDoSuporte\(getControleRemoto\(\)\.ligado, caps\(\)\.controleRemoto\) && !usoInterno\(\)\) stopControleRemoto\(\);/);
  assert.match(cr, /const c = \{ \.\.\.gravado, ligado: gravado\.ligado && caps\(\)\.controleRemoto, liberado: controleExternoLiberado\(\) \};/);
  // O socket Unix do controle local não sobe no Windows.
  const main = readFileSync(join(raiz, "src", "main", "main.ts"), "utf8");
  assert.match(main, /if \(controle && process\.platform !== "win32"\) void startTermApi\(\)/);
});

test("quem entra no controle: a sonda do túnel (200 só com o suporte ligado), o suporte, a pessoa; o resto é recusado", () => {
  const T = "s".repeat(64), P = "p".repeat(64);
  const sonda = { method: "GET", url: ROTA_SUPORTE_VIVO, headers: { host: "127.0.0.1:19123" } };
  const daPessoa = reqHttp({ host: "127.0.0.1:7830", authorization: "Bearer " + P });
  // Controle da pessoa desligado (o caso comum) e suporte ligado: a sonda passa, o suporte entra, o token dela não.
  assert.deepEqual(entradaDoControle(sonda, 7830, { ligado: false, token: P }, T), { tipo: "vivo" });
  assert.deepEqual(entradaDoControle(reqHttp(), 7830, { ligado: false, token: P }, T), { tipo: "suporte" });
  assert.equal(entradaDoControle(daPessoa, 7830, { ligado: false, token: P }, T).status, 401);
  // Suporte desligado: a rota de vida não existe (não diz nada a quem sonda), e o token antigo do suporte não entra.
  assert.equal(entradaDoControle(sonda, 7830, { ligado: false, token: P }, "").status, 401);
  assert.equal(entradaDoControle(sonda, 7830, { ligado: true, token: P }, "").status, 404);
  assert.equal(entradaDoControle(reqHttp(), 7830, { ligado: true, token: P }, "").tipo, "recusa");
  // Os dois ligados: cada um entra com o seu.
  assert.deepEqual(entradaDoControle(daPessoa, 7830, { ligado: true, token: P }, T), { tipo: "pessoa" });
  assert.deepEqual(entradaDoControle(reqHttp(), 7830, { ligado: true, token: P }, T), { tipo: "suporte" });
  // A rota de vida só por GET; e é a que o suporte-remoto.ts pede ao túnel (precisa ser 200: a sonda sem curl só aceita sucesso).
  assert.notEqual(entradaDoControle({ ...sonda, method: "POST" }, 7830, { ligado: false, token: P }, T).tipo, "vivo");
  const sr = readFileSync(join(raiz, "src", "main", "suporte-remoto", "suporte-remoto.ts"), "utf8");
  assert.match(sr, /sonda: \{ tipo: "http", rota: ROTA_SUPORTE_VIVO \}/);
  const { pedidoReverso, sondaReversa } = req("../../dist/main/maquina/tunel-reverso-core.js");
  const q = pedidoReverso({ porta: 7830 }, { tipo: "http", rota: ROTA_SUPORTE_VIVO });
  assert.equal(sondaReversa(19123, q.sonda).pronto("200"), true);
  assert.match(sondaReversa(19123, q.sonda).comando, /http:\/\/127\.0\.0\.1:19123\/suporte-vivo/);
});

test("fora do chat: o suporte também liga pelo menu Ajuda e pela paleta (a conversa pode ser justamente o que não responde)", () => {
  const menu = readFileSync(join(raiz, "src", "main", "app", "menu.ts"), "utf8");
  assert.match(menu, /label: "Permitir suporte…", click: \(\) => deps\.permitirSuporte\(\)/);
  const main = readFileSync(join(raiz, "src", "main", "main.ts"), "utf8");
  // Pelo menu, só com a janela de uma máquina remota em foco: é por ela que o suporte chega.
  assert.match(main, /permitirSuporte: \(\) => \{[\s\S]{0,400}host === LOCAL_HOST\) \{ void dialog\.showMessageBox/);
  assert.match(main, /ligarSuporteRemoto\(win, host\)\.catch\([\s\S]{0,200}message: "O suporte não ligou\."/, "erro inesperado pelo menu aparece para a pessoa");
  const renderer = readFileSync(join(raiz, "src", "renderer", "renderer.ts"), "utf8");
  assert.match(renderer, /id: "a:suporte", kind: "action", label: "Permitir suporte"/);
});
