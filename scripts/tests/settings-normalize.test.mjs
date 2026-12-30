import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { normalizeSettings, defaultSettings, ehDeAntesDaVistaSimples, desligaControleDeAntes } = createRequire(import.meta.url)("../../dist/main/app/settings-normalize.js");

test("arquivo v2 migra sshHost para lastHost e descarta sshHost", () => {
  const s = normalizeSettings({ version: 1, sshHost: "colima", backendModel: "rene-dm", backendPort: 8080 });
  assert.equal(s.lastHost, "colima");
  assert.equal("sshHost" in s, false);
  assert.equal(s.backendModel, "rene-dm");
});

test("lastHost explícito vence sshHost; inválido vira null", () => {
  assert.equal(normalizeSettings({ lastHost: "local", sshHost: "colima" }).lastHost, "local");
  assert.equal(normalizeSettings({ sshHost: "bad host!" }).lastHost, null);
  assert.equal(normalizeSettings(null).lastHost, null);
});

test("defaults e modelo por máquina; a posição antiga das janelas (windowBounds) é descartada", () => {
  const s = normalizeSettings({ defaultModelByHost: { colima: "agente", "x y": "agente", local: "Nome Ruim" }, windowBounds: { colima: { x: 1, y: 2, width: 800, height: 600 } } });
  assert.deepEqual(s.defaultModelByHost, { colima: "agente" });
  assert.equal("windowBounds" in s, false, "as janelas nascem no canto (app/janela-core.ts), sem memória de posição");
  assert.deepEqual(normalizeSettings({}), defaultSettings());
});

test("porta por máquina: só hosts válidos com porta válida; padrão continua a global", () => {
  const s = normalizeSettings({ backendPort: 8080, backendPortByHost: { "agente-openclaw": 8081, "x y": 8082, colima: 0, vm: "8083", outra: 70000 } });
  assert.deepEqual(s.backendPortByHost, { "agente-openclaw": 8081 });
  assert.equal(s.backendPort, 8080);
  assert.deepEqual(normalizeSettings({ backendPortByHost: "nope" }).backendPortByHost, {});
  assert.deepEqual(defaultSettings().backendPortByHost, {});
});

test("onboarding: pendente por padrão, inválido vira pendente, done/skipped ficam", () => {
  assert.equal(normalizeSettings({}).onboarding, "pending");
  assert.equal(normalizeSettings({ onboarding: "x" }).onboarding, "pending");
  assert.equal(normalizeSettings({ onboarding: "done" }).onboarding, "done");
  assert.equal(normalizeSettings({ onboarding: "skipped" }).onboarding, "skipped");
});

test("openDirect: true por padrão, respeita false", () => {
  assert.equal(normalizeSettings({}).openDirect, true);
  assert.equal(normalizeSettings({ openDirect: false }).openDirect, false);
  assert.equal(normalizeSettings({ openDirect: "x" }).openDirect, true);
});

test("módulos do app que se instalam: nascem sem máquina nenhuma (a tela sem abas é a página Módulos); só o que o main anotou vale", () => {
  assert.deepEqual(defaultSettings().modulosDoAppHosts, {});
  assert.deepEqual(normalizeSettings({}).modulosDoAppHosts, {});
  // Só os módulos da tabela, com máquinas válidas e sem repetir; o que sobra vazio some.
  assert.deepEqual(normalizeSettings({ modulosDoAppHosts: { cobrinha: ["local", "local", "vm-1", "", 7, "tem espaço"], inspector: [], "acesso-web": "local", outro: ["local"] } }).modulosDoAppHosts, { cobrinha: ["local", "vm-1"] });
  for (const v of ["sim", 1, null, [], ["cobrinha"]]) assert.deepEqual(normalizeSettings({ modulosDoAppHosts: v }).modulosDoAppHosts, {});
  // As escolhas de antes (o Ligar do cartão) não viram módulo instalado: quem tinha a cobrinha ou o Inspector ligados instala uma vez.
  const antigo = normalizeSettings({ cobrinha: true, inspector: true });
  assert.equal("cobrinha" in antigo, false); assert.equal("inspector" in antigo, false); assert.deepEqual(antigo.modulosDoAppHosts, {});
});

test("abaFixa: padrão até escolher (Tutoriais ou a do produto); conversa desafixa; lixo volta ao padrão", () => {
  assert.equal(normalizeSettings({}).abaFixa, "padrao");
  assert.equal(defaultSettings().abaFixa, "padrao");
  for (const v of ["conversa", "tutoriais", "acervo", "conta-google", "inspector", "extensao", "navegador"]) assert.equal(normalizeSettings({ abaFixa: v }).abaFixa, v);
  assert.equal(normalizeSettings({ abaFixa: "terminal" }).abaFixa, "padrao");
  assert.equal(normalizeSettings({ abaFixa: 3 }).abaFixa, "padrao");
});

test("hostNames: apelidos válidos por host; lixo fora", async () => {
  const { normalizeHostNames } = await import("../../dist/main/app/settings-normalize.js");
  assert.deepEqual(normalizeHostNames({ colima: "  VM de  teste ", "a b": "x", agente: "", n: 3 }), { colima: "VM de teste" });
  assert.deepEqual(normalizeHostNames(["colima"]), {});
  assert.equal(normalizeHostNames({ vm: "x".repeat(80) }).vm.length, 40);
  assert.deepEqual(normalizeSettings({}).hostNames, {});
});

test("navFavoritos: por máquina válida; url http(s), título ≤ 60, url repetida fica com a primeira, id ruim ganha outro", () => {
  const s = normalizeSettings({ navFavoritos: { colima: [
    { id: "ok1", titulo: "  Pipeline   X ", url: "https://a.com/p" },
    { id: "ok2", titulo: "repetido", url: "https://a.com/p" },
    { id: "bad id!", titulo: "x".repeat(80), url: "http://b.com" },
    { id: "ok3", titulo: "sem esquema", url: "ftp://c" },
  ], "x y": [{ id: "z", titulo: "", url: "https://d.com" }] } });
  assert.deepEqual(Object.keys(s.navFavoritos), ["colima"]);
  assert.equal(s.navFavoritos.colima.length, 2);
  assert.deepEqual(s.navFavoritos.colima[0], { id: "ok1", titulo: "Pipeline X", url: "https://a.com/p" });
  assert.equal(s.navFavoritos.colima[1].titulo.length, 60);
  assert.notEqual(s.navFavoritos.colima[1].id, "bad id!");
  assert.deepEqual(normalizeSettings({ navFavoritos: [] }).navFavoritos, {});
});

test("navEspacos: ids e nomes válidos, urls http(s), ícone http(s)/data, ativo existente; lixo cai fora", () => {
  const { normalizeNavWorkspaces } = createRequire(import.meta.url)("../../dist/main/app/settings-normalize.js");
  const w = normalizeNavWorkspaces({ ativo: "nope", lista: [
    { id: "w1", nome: "  ACME  ", servicos: [{ id: "s1", nome: "", url: "https://mail.google.com/", icone: "javascript:x" }, { id: "s1", nome: "dup", url: "https://a.com" }, { id: "s2", nome: "ftp", url: "ftp://x" }] },
    { id: "bad id!", nome: "x", servicos: [] },
    { id: "w2", nome: "", servicos: [] },
  ] });
  assert.deepEqual(w, { ativo: "w1", lista: [{ id: "w1", nome: "ACME", servicos: [{ id: "s1", nome: "mail.google.com", url: "https://mail.google.com/", icone: null }] }] });
  assert.deepEqual(normalizeNavWorkspaces("nope"), { ativo: null, lista: [] });
  const s = normalizeSettings({ navEspacos: { colima: { ativo: "a", lista: [{ id: "a", nome: "Site", servicos: [] }] }, "x y": { lista: [] }, vazio: { lista: [] } } });
  assert.deepEqual(Object.keys(s.navEspacos), ["colima"]);
  assert.equal(s.navEspacos.colima.ativo, "a");
  // Oculto: fica na lista (nada se apaga), mas nunca é o ativo; sem visível, ativo é null.
  const h = normalizeNavWorkspaces({ ativo: "x", lista: [{ id: "x", nome: "Oculto", servicos: [], oculto: true }, { id: "y", nome: "Vivo", servicos: [] }] });
  assert.deepEqual(h, { ativo: "y", lista: [{ id: "x", nome: "Oculto", servicos: [], oculto: true }, { id: "y", nome: "Vivo", servicos: [] }] });
  assert.equal(normalizeNavWorkspaces({ lista: [{ id: "x", nome: "Oculto", servicos: [], oculto: true }] }).ativo, null);
});

test("zoomLevel: inteiro -8..8 fica; o resto vira 0", () => {
  assert.equal(normalizeSettings({ zoomLevel: 3 }).zoomLevel, 3);
  assert.equal(normalizeSettings({ zoomLevel: -8 }).zoomLevel, -8);
  for (const bad of [9, -9, 1.5, "2", null]) assert.equal(normalizeSettings({ zoomLevel: bad }).zoomLevel, 0, String(bad));
  assert.equal(defaultSettings().zoomLevel, 0);
});

test("atualizarOcioso: ligado por padrão (como o Grok Bot); só um boolean muda", () => {
  assert.equal(normalizeSettings({}).atualizarOcioso, true);
  assert.equal(normalizeSettings({ atualizarOcioso: false }).atualizarOcioso, false);
  assert.equal(normalizeSettings({ atualizarOcioso: "nao" }).atualizarOcioso, true);
});

test("notificações e som: ligados por padrão; só um boolean muda", () => {
  for (const k of ["notifications", "notificacaoSom"]) {
    assert.equal(defaultSettings()[k], true, k);
    assert.equal(normalizeSettings({})[k], true, k);
    assert.equal(normalizeSettings({ [k]: false })[k], false, k);
    assert.equal(normalizeSettings({ [k]: "nao" })[k], true, k);
  }
});

test("agente do Gmail: ligado por padrão; só a lista de desligados é lembrada; a lista antiga de ligados é ignorada", () => {
  assert.deepEqual(defaultSettings().gmailAgentDesligados, []);
  const s = normalizeSettings({ version: 1, gmailAgentHosts: ["meu-root-root"], gmailAgentDesligados: ["box-2", "box-2", 7, "inválido host"] });
  assert.deepEqual(s.gmailAgentDesligados, ["box-2"]);
  assert.equal("gmailAgentHosts" in s, false);
});

test("modo de depuração: null por padrão (a variante decide); true/false gravados; lixo vira null", () => {
  assert.equal(defaultSettings().depuracao, null);
  assert.equal(normalizeSettings({ version: 1, depuracao: true }).depuracao, true);
  assert.equal(normalizeSettings({ version: 1, depuracao: false }).depuracao, false);
  assert.equal(normalizeSettings({ version: 1, depuracao: "sim" }).depuracao, null);
});

test("instagramavel: desligado por padrão; só true liga", () => {
  assert.equal(defaultSettings().instagramavel, false);
  assert.equal(normalizeSettings({ instagramavel: true }).instagramavel, true);
  for (const v of [false, "true", 1, null, undefined]) assert.equal(normalizeSettings({ instagramavel: v }).instagramavel, false);
});

test("modelo padrão por máquina aceita o ollama-local (modo grátis, tutorial 16)", () => {
  const s = normalizeSettings({ defaultModelByHost: { local: "ollama-local", colima: "outro-motor" } });
  assert.deepEqual(s.defaultModelByHost, { local: "ollama-local", colima: "outro-motor" });
});

test("modelo gravado: vale qualquer nome de provedor bem formado (um módulo pode trazer o seu); o malformado cai no padrão", () => {
  const s = normalizeSettings({ backendModel: "motor-de-modulo", defaultModelByHost: { colima: "motor-de-modulo", outra: "Com Espaço", mais: "../x", vazia: "", num: 4 } });
  assert.equal(s.backendModel, "motor-de-modulo");
  assert.deepEqual(s.defaultModelByHost, { colima: "motor-de-modulo" });
  for (const ruim of ["", "Maiúscula", "-comeca-com-hifen", "a".repeat(42), "com espaço", 7, null]) assert.equal(normalizeSettings({ backendModel: ruim }).backendModel, "agente");
});

test("recursos avançados: desligado por padrão (vista simples); só true liga", () => {
  assert.equal(defaultSettings().recursosAvancados, false);
  assert.equal(normalizeSettings({}).recursosAvancados, false);
  assert.equal(normalizeSettings({ recursosAvancados: true }).recursosAvancados, true);
  assert.equal(normalizeSettings({ recursosAvancados: "sim" }).recursosAvancados, false);
});

test("recursos avançados: arquivo de antes da chave é de quem já usava o app e segue com tudo à vista", () => {
  // Sem a chave: usuário antigo. É o que o settings.ts usa para ligar e gravar na leitura.
  assert.equal(ehDeAntesDaVistaSimples({ version: 1, lastHost: "local" }), true);
  assert.equal(ehDeAntesDaVistaSimples({}), true);
  // Com a chave, ligada ou não, a escolha gravada vale: quem desligou não é religado a cada abertura.
  assert.equal(ehDeAntesDaVistaSimples({ recursosAvancados: false }), false);
  assert.equal(ehDeAntesDaVistaSimples({ recursosAvancados: true }), false);
  // Arquivo que não é um objeto cai nos padrões (vista simples), não na regra de usuário antigo.
  for (const lixo of [null, undefined, "x", 3, []]) assert.equal(ehDeAntesDaVistaSimples(lixo), false);
});

test("controle externo no Windows: arquivo de antes dele existir lá desliga uma vez; no Mac e em arquivo já marcado, fica como está", () => {
  // Instalação do Windows de antes da 1.11.0: gravou mcpLigado: true sem a pessoa nunca ter visto o interruptor.
  const antigo = { version: 1, mcpLigado: true, mcpToken: "a".repeat(64) };
  assert.equal(desligaControleDeAntes(antigo, "win32"), true);
  assert.equal(desligaControleDeAntes({}, "win32"), true);
  // No Mac a escolha sempre foi da pessoa.
  assert.equal(desligaControleDeAntes(antigo, "darwin"), false);
  assert.equal(desligaControleDeAntes(antigo, "linux"), false);
  // O que o app grava traz a marca (ligado ou não): a segunda abertura não desliga de novo.
  for (const gravado of [normalizeSettings(antigo), defaultSettings(), { ...defaultSettings(), mcpLigado: true }]) {
    assert.equal(gravado.mcpRevisto, true);
    assert.equal(desligaControleDeAntes(JSON.parse(JSON.stringify(gravado)), "win32"), false);
  }
  assert.equal(normalizeSettings(antigo).mcpLigado, true, "normalizar não desliga: quem decide é o settings.ts, uma vez");
  for (const lixo of [null, undefined, "x", 3, []]) assert.equal(desligaControleDeAntes(lixo, "win32"), false);
});

test("tema personalizado: nasce sem nenhum; o que não confere cai fora, e as máquinas do módulo só entram válidas e uma vez", () => {
  const vazio = { tema: null, ligado: false, anterior: null, suspenso: false };
  assert.deepEqual(defaultSettings().temaPersonalizado, vazio); assert.deepEqual(defaultSettings().temaHosts, []);
  const tema = { nome: "Rosa", destaque: "#d6336c", fundo: "#fff5f8", texto: "#2b1a21", lateral: "#fde7ef", contraste: 0.5, fonte: "padrao" };
  assert.deepEqual(normalizeSettings({ temaPersonalizado: { tema, ligado: true } }).temaPersonalizado, { ...vazio, tema, ligado: true });
  assert.deepEqual(normalizeSettings({ temaPersonalizado: { tema: { ...tema, fundo: "rosa" }, ligado: true } }).temaPersonalizado, vazio);
  assert.deepEqual(normalizeSettings({ temaHosts: ["local", "x y", 7, "colima", "local"] }).temaHosts, ["local", "colima"]);
  assert.deepEqual(normalizeSettings({ temaPersonalizado: "rosa", temaHosts: "local" }).temaHosts, []);
});
