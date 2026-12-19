// Ponte local: o texto da linha "Este computador" do grupo Agente em cada estado, e o aviso de antes de escolher a pasta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linhaDaPonte, chaveDaPonte, SEGMENTOS_DE_ACESSO, nomeDaPasta, AVISO_DA_PONTE, AVISO_ACESSO_COMPLETO, TITULO_ACESSO_COMPLETO, NOTA_ACESSO_COMPLETO, NOTA_SO_A_PASTA, PONTE_INDISPONIVEL } from "../../dist/shared/ponte-local.js";

const BASE = { disponivel: true, soNoMac: false, pasta: "/Users/ana/Projetos/site", fase: "desligada", detalhe: "", erro: null, linksDuros: null, acesso: "pasta" };

test("sem a ponte na ficha a linha não existe; no Windows ela só avisa", () => {
  assert.equal(linhaDaPonte(PONTE_INDISPONIVEL).visivel, false);
  const win = linhaDaPonte({ ...PONTE_INDISPONIVEL, soNoMac: true });
  assert.deepEqual([win.visivel, win.texto, win.botao, win.trocarPasta, win.tom], [true, "Este computador · ainda não neste sistema", null, false, "off"]);
  assert.match(win.dica, /só funciona no app do Mac e do Windows/);
});

test("sem pasta: pede a escolha; com pasta: diz a pasta e se está ligado", () => {
  const sem = linhaDaPonte({ ...BASE, pasta: null });
  assert.equal(sem.texto, "Este computador"); assert.deepEqual(sem.botao, { rotulo: "Escolher pasta", acao: "escolher", desligado: false }); assert.equal(sem.trocarPasta, false);
  const desl = linhaDaPonte(BASE);
  assert.equal(desl.texto, "Este computador", "a bolinha e o botão dizem o estado"); assert.deepEqual([desl.acesso.nivel, desl.acesso.pasta, desl.acesso.mostrarPasta], ["pasta", "site", true], "o seletor marca só a pasta e o nome dela fica logo abaixo"); assert.equal(desl.tom, "off"); assert.equal(desl.botao.acao, "ligar"); assert.equal(desl.trocarPasta, true);
  assert.match(desl.dica, /Pasta: \/Users\/ana\/Projetos\/site/);
  const lig = linhaDaPonte({ ...BASE, fase: "ligada" });
  assert.equal(lig.texto, "Este computador"); assert.equal(lig.tom, "on"); assert.equal(lig.botao.acao, "desligar");
  // O interruptor: ligado quando o clique desliga (também subindo); sem pasta não há interruptor, há "Escolher pasta".
  assert.deepEqual(chaveDaPonte(lig), { ligada: true, rotulo: "Desligar Este computador" });
  assert.deepEqual(chaveDaPonte(desl), { ligada: false, rotulo: "Ligar Este computador" });
  assert.equal(chaveDaPonte(linhaDaPonte({ ...BASE, fase: "subindo" })).ligada, true);
  assert.equal(chaveDaPonte(sem), null); assert.equal(chaveDaPonte(linhaDaPonte({ ...PONTE_INDISPONIVEL, soNoMac: true })), null);
  assert.match(lig.dica, /só nela/); assert.match(lig.dica, /Quem administra a máquina compartilhada também alcança/);
  const sub = linhaDaPonte({ ...BASE, fase: "subindo", detalhe: "Testando o isolamento da pasta…" });
  assert.equal(sub.texto, "Este computador · ligando…"); assert.equal(sub.botao.acao, "desligar", "dá para desistir no meio"); assert.match(sub.dica, /Testando o isolamento/);
});

test("não ligou: o motivo e o que fazer vão na dica, e o botão tenta de novo", () => {
  const e = linhaDaPonte({ ...BASE, fase: "erro", erro: { motivo: "O macOS não deixou o app mexer na pasta escolhida.", oQueFazer: "Abra Ajustes do Sistema.", tcc: true } });
  assert.equal(e.texto, "Este computador · não ligou"); assert.equal(e.tom, "warn"); assert.equal(e.botao.acao, "ligar"); assert.equal(e.trocarPasta, true);
  assert.match(e.dica, /não deixou o app mexer/); assert.match(e.dica, /Abra Ajustes do Sistema/);
});

test("links duros: a linha avisa quantos arquivos da pasta têm outro nome fora dela", () => {
  assert.equal(linhaDaPonte({ ...BASE, linksDuros: 0 }).dica.includes("link duro"), false);
  assert.match(linhaDaPonte({ ...BASE, linksDuros: 1 }).dica, /1 arquivo desta pasta tem link duro/);
  assert.match(linhaDaPonte({ ...BASE, fase: "ligada", linksDuros: 3 }).dica, /3 arquivos desta pasta têm link duro/);
});

test("nome da pasta e o aviso de antes de escolher (o que a pessoa precisa saber)", () => {
  assert.equal(nomeDaPasta("/Users/ana/Projetos/site/"), "site"); assert.equal(nomeDaPasta("/a"), "a");
  assert.equal(nomeDaPasta("C:\\Users\\Konac\\Documents\\Teste meu bot"), "Teste meu bot", "no Windows o caminho vem com barra invertida");
  assert.equal(nomeDaPasta("D:\\trabalho\\"), "trabalho");
  for (const dito of [/só dentro desta pasta/, /Quem administra a máquina compartilhada alcança/, /link duro/, /se você abrir ou executar/, /corta o acesso na hora/]) assert.match(AVISO_DA_PONTE, dito);
});

test("a lateral tem a linha no grupo Agente, com o interruptor, o seletor de acesso e a nota", () => {
  const html = readFileSync(new URL("../../src/renderer/index.html", import.meta.url), "utf8");
  const grupo = html.slice(html.indexOf('id="agente-linhas"'), html.indexOf('id="sidebar-status"'));
  for (const id of ["ponte-line", "ponte-line-text", "ponte-line-chave", "ponte-escolher", "ponte-line-btn", "ponte-line-pasta", "ponte-line-nota", "ponte-line-ajustes", "ponte-acesso", "ponte-acesso-completo", "ponte-acesso-pasta", "ponte-acesso-pasta-linha", "ponte-acesso-texto"]) assert.ok(grupo.includes(`id="${id}"`), id);
  assert.match(readFileSync(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8"), /LINHAS_AGENTE = \[[^\]]*"ponte-line"/);
  // Na linha só o nome e o interruptor (um botão role="switch"; a posição vem do estado, não do clique).
  assert.match(html, /id="ponte-line-text" class="grow"><\/span><button type="button" id="ponte-line-chave" class="chave" role="switch" aria-checked="false" hidden>/);
  // O seletor é um grupo com rótulo; "Escolher pasta" fica ao lado do nome da pasta, abaixo dele.
  assert.match(html, /<div class="segmentos" role="group" aria-labelledby="ponte-acesso-rotulo"><button type="button" id="ponte-acesso-completo" aria-pressed="false"><\/button><button type="button" id="ponte-acesso-pasta" aria-pressed="false"><\/button><\/div>/);
  assert.match(html, /<span id="ponte-acesso-texto" class="grow"><\/span><button type="button" id="ponte-line-pasta"/);
  const css = readFileSync(new URL("../../src/renderer/style.css", import.meta.url), "utf8");
  assert.match(css, /\.ponte-acesso\[hidden\], \.ponte-acesso \[hidden\], \.ponte-nota \[hidden\] \{ display: none; \}/);
  assert.match(css, /\.chave\[aria-checked="true"\] \{ background: var\(--accent\); \}/);
  const dono = readFileSync(new URL("../../src/renderer/agente/ponte-local.ts", import.meta.url), "utf8");
  // O clique na linha abre o tutorial (19, ou 20 com o acesso completo) em vez de despejar a explicação na lateral.
  assert.match(dono, /estado\.acesso === "completo" \? "acesso-completo" : "este-computador"/);
  // O interruptor pede o contrário do que o estado mostra; o seletor só pede quando muda, e o acesso completo passa pela confirmação do main.
  assert.match(dono, /void pedir\(\(\) => \(pos\.ligada \? window\.meuBot\.ponteDesligar\(\) : window\.meuBot\.ponteLigar\(\)\)\);/);
  assert.match(dono, /if \(estado\.acesso !== seg\.nivel\) void pedir\(\(\) => window\.meuBot\.ponteDefinirAcesso\(seg\.nivel\)\);/);
  assert.match(dono, /chave\.addEventListener\("click", \(ev\) => \{\n\s+ev\.stopPropagation\(\);/);
});

test("nível de acesso: o padrão é só a pasta; com acesso completo a linha nunca diz \"só nela\" e fica em negrito", () => {
  assert.equal(PONTE_INDISPONIVEL.acesso, "pasta");
  // Sem a linha, ou sem pasta escolhida, não há o que trocar.
  for (const e of [PONTE_INDISPONIVEL, { ...PONTE_INDISPONIVEL, soNoMac: true }, { ...BASE, pasta: null }, { ...BASE, pasta: null, acesso: "completo" }]) assert.equal(linhaDaPonte(e).acesso, null);
  // Só a pasta: o seletor marca "Só a pasta" e o nome da pasta aparece abaixo dele.
  for (const fase of ["desligada", "subindo", "ligada"]) {
    const l = linhaDaPonte({ ...BASE, fase });
    assert.deepEqual([l.acesso.nivel, l.acesso.pasta, l.acesso.mostrarPasta], ["pasta", "site", true], fase);
    assert.equal(l.acesso.dica, `${NOTA_SO_A_PASTA}\n\nPasta: /Users/ana/Projetos/site`, "a explicação fica na dica, não na lateral");
  }
  // Acesso completo: em negrito quando ligado; o seletor marca "Acesso completo" em todos os estados e a pasta só fica na dica.
  const C = { ...BASE, acesso: "completo" };
  const lig = linhaDaPonte({ ...C, fase: "ligada" });
  assert.equal(lig.texto, "Este computador"); assert.equal(lig.tom, "alerta");
  assert.deepEqual(lig.botao, { rotulo: "desligar", acao: "desligar", desligado: false }); assert.equal(lig.trocarPasta, false, "com acesso completo a pasta é só onde ele começa: não há o que trocar ali");
  assert.match(lig.dica, /qualquer comando neste computador, com os seus poderes/); assert.match(lig.dica, /Quem administra a máquina compartilhada também alcança/);
  assert.match(lig.dica, /Começa na pasta: \/Users\/ana\/Projetos\/site/);
  assert.equal(linhaDaPonte(C).texto, "Este computador"); assert.equal(linhaDaPonte(C).tom, "off");
  assert.equal(linhaDaPonte({ ...C, fase: "subindo" }).texto, "Este computador · ligando…");
  assert.equal(linhaDaPonte({ ...C, fase: "erro", erro: { motivo: "m", oQueFazer: "f", tcc: false } }).texto, "Este computador · não ligou");
  for (const e of [C, { ...C, fase: "subindo" }, { ...C, fase: "ligada" }, { ...C, fase: "erro", erro: { motivo: "m", oQueFazer: "f", tcc: false } }]) {
    const l = linhaDaPonte(e);
    assert.deepEqual([l.acesso.nivel, l.acesso.mostrarPasta], ["completo", false], e.fase);
    assert.equal(l.acesso.dica, `${NOTA_ACESSO_COMPLETO}\n\nComeça na pasta: /Users/ana/Projetos/site`);
    assert.doesNotMatch(`${l.texto}\n${l.dica}\n${l.acesso.dica}`, /só nela|só nesta pasta|só alcança essa pasta/, `${e.fase}: nada promete o limite da pasta`);
  }
  // Acesso completo que não ligou: o nome da pasta sai da vista, mas "Escolher pasta" continua ao alcance.
  assert.equal(linhaDaPonte({ ...C, fase: "erro", erro: { motivo: "m", oQueFazer: "f", tcc: false } }).trocarPasta, true);
  const donoPintar = readFileSync(new URL("../../src/renderer/agente/ponte-local.ts", import.meta.url), "utf8");
  assert.match(donoPintar, /acessoPastaLinha\.hidden = !l\.acesso\.mostrarPasta && !l\.trocarPasta;\s*acessoTexto\.hidden = !l\.acesso\.mostrarPasta;/);
  // Valor estranho no estado não vira acesso completo na tela.
  const estranho = linhaDaPonte({ ...BASE, fase: "ligada", acesso: "tudo" }); assert.deepEqual([estranho.tom, estranho.acesso.nivel, estranho.acesso.mostrarPasta], ["on", "pasta", true]);
  // Os dois segmentos do seletor, na ordem da tela; o do acesso completo avisa que o sistema pede confirmação.
  assert.deepEqual(SEGMENTOS_DE_ACESSO.map((x) => [x.nivel, x.rotulo]), [["completo", "Acesso completo"], ["pasta", "Só a pasta"]]);
  assert.match(SEGMENTOS_DE_ACESSO[0].dica, /o sistema pede a sua confirmação/);
});

test("a confirmação do acesso completo diz o que libera, quem mais alcança, o macOS e o limite de desligar", () => {
  assert.match(TITULO_ACESSO_COMPLETO, /acesso completo a este computador\?/);
  for (const dito of [/rodar qualquer comando neste computador, com os seus poderes: abrir aplicativos, ler e alterar qualquer arquivo seu/, /Quem administra a máquina compartilhada também alcança/, /Desligue quando não precisar/, /"só a pasta" deixa de valer/, /O macOS pode pedir permissão/, /aplicativo que ele abriu continua aberto/, /desligado da sessão de propósito pode continuar rodando/]) assert.match(AVISO_ACESSO_COMPLETO, dito);
  assert.match(NOTA_ACESSO_COMPLETO, /qualquer comando neste computador/);
  // O main pede a confirmação com Cancelar como padrão, recusa por fora do portão do add-on, e a troca religa a ponte.
  const ponte = readFileSync(new URL("../../src/main/ponte-local/ponte.ts", import.meta.url), "utf8");
  assert.match(ponte, /buttons: \["Dar acesso completo", "Cancelar"\], defaultId: 1, cancelId: 1, message: TITULO_ACESSO_COMPLETO, detail: AVISO_ACESSO_COMPLETO/);
  assert.match(ponte, /derrubar\("o nível de acesso mudou"\);\n\s+await emFila\(\(\) => ligar\(host\)\);/);
  assert.match(ponte, /guardar\(\{ pasta: real, porta: g\.porta, ligada: false, acesso: "pasta" \}\)/, "pasta nova volta para só a pasta");
  const ipc = readFileSync(new URL("../../src/main/ipc/client.ts", import.meta.url), "utf8");
  assert.match(ipc, /handleClient\("ponte:acesso", async \(event, p: unknown\) => \{ const h = ctxOf\(event\); await assertAddonDoApp\(h\.host\)/);
  assert.match(ipc, /\.nivel === "completo" \? "completo" : "pasta"/);
});

test("link do chat que troca o nível de acesso: só o endereço exato vale, e o clique pede a troca no app", async () => {
  const { acessoDoLink, LINK_ACESSO_COMPLETO, LINK_SO_A_PASTA } = await import("../../dist/shared/ponte-local.js");
  assert.equal(acessoDoLink(LINK_ACESSO_COMPLETO), "completo"); assert.equal(acessoDoLink(LINK_SO_A_PASTA), "pasta");
  assert.equal(acessoDoLink("https://agentesgrok.com/app/este-computador/?acesso=completo"), "completo", "barra no fim não muda");
  for (const outro of ["https://agentesgrok.com/app/este-computador", "https://agentesgrok.com/app/este-computador?acesso=tudo", "https://agentesgrok.com/app/este-computador?acesso=completo&x=1",
    "http://agentesgrok.com/app/este-computador?acesso=completo", "https://agentesgrok.com.evil.io/app/este-computador?acesso=completo", "https://x@agentesgrok.com/app/este-computador?acesso=completo",
    "https://agentesgrok.com:8443/app/este-computador?acesso=completo", "https://agentesgrok.com/app/este-computador?acesso=completo#x", "https://agentesgrok.com/outra?acesso=completo", "não é url", ""]) assert.equal(acessoDoLink(outro), null, outro);
  // O texto do agente só vira link com http(s): por isso o link é https, e o markdown do chat o aceita.
  assert.match(readFileSync(new URL("../../src/renderer/lib/markdown.ts", import.meta.url), "utf8"), /const SAFE_HREF = \/\^https\?:\\\/\\\/\/i;/);
  // O clique no chat passa primeiro por aqui; só age no app que tem a ponte, e a troca é a mesma do tutorial 20
  // (o main pede a confirmação do sistema para o acesso completo).
  assert.match(readFileSync(new URL("../../src/renderer/renderer.ts", import.meta.url), "utf8"), /if \(trocarAcessoPeloLink\(link\.href\)\) return;\n(?:\s+\/\/[^\n]*\n)?\s+if \(ligarSuportePeloLink\(link\.href\)\) return;\n\s+void abrirLinkDoChat\(/);
  const dono = readFileSync(new URL("../../src/renderer/agente/ponte-local.ts", import.meta.url), "utf8");
  assert.match(dono, /if \(nivel === null \|\| !ctx\.caps\.ponteLocalPedida\) return false;/);
  assert.match(dono, /void pedir\(\(\) => window\.meuBot\.ponteDefinirAcesso\(nivel\)\)/);
});

test("aviso depois do clique no link: diz o que ficou valendo, nunca o contrário do pedido", async () => {
  const { avisoDaTrocaDeAcesso } = await import("../../dist/shared/ponte-local.js");
  assert.deepEqual(avisoDaTrocaDeAcesso("completo", "completo").tom, "info"); assert.match(avisoDaTrocaDeAcesso("completo", "completo").texto, /^Acesso completo escolhido/);
  assert.deepEqual(avisoDaTrocaDeAcesso("pasta", "pasta"), { texto: "Acesso de volta para só a pasta.", tom: "info" });
  // Cancelou a confirmação (ou o main recusou): continua em só a pasta.
  assert.deepEqual(avisoDaTrocaDeAcesso("completo", "pasta"), { texto: "O acesso continua em só a pasta.", tom: "warn" });
  // Pediu só a pasta e a troca não aconteceu: o aviso não pode dizer "Acesso completo escolhido".
  assert.deepEqual(avisoDaTrocaDeAcesso("pasta", "completo"), { texto: "O acesso continua em acesso completo.", tom: "warn" });
  assert.match(readFileSync(new URL("../../src/renderer/agente/ponte-local.ts", import.meta.url), "utf8"), /avisoDaTrocaDeAcesso\(nivel, estado\.acesso\)/);
});

test("Windows (só no Mac): a dica diz o que fazer aqui, e o clique na linha não abre o tutorial do Escolher pasta", () => {
  const win = linhaDaPonte({ ...PONTE_INDISPONIVEL, soNoMac: true });
  assert.match(win.dica, /só funciona no app do Mac e do Windows/);
  assert.match(win.dica, /máquina compartilhada/);
  const fonte = readFileSync(new URL("../../src/renderer/agente/ponte-local.ts", import.meta.url), "utf8");
  assert.match(fonte, /if \(estado\.soNoMac\) \{ recado = linhaDaPonte\(estado\)\.dica; pintar\(\); return; \}/);
});
