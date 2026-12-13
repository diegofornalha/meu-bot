import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { resolveVariant, capsFor, anunciaTesteDoPro, temPortaoDoAddon, ADDONS, titleFor, userDataNameFor, PRODUTOS, produtoDe, CAPS_DE_PLATAFORMA, CAPS_SO_WINDOWS, CAPS_JA_NO_WINDOWS } = createRequire(import.meta.url)("../../dist/main/app/variant-core.js");

test("resolveVariant: em dev manda a variável de ambiente; empacotado manda o variant.json", () => {
  assert.equal(resolveVariant({ packaged: false, env: "admin", variantJson: undefined }), "admin");
  assert.equal(resolveVariant({ packaged: false, env: undefined, variantJson: undefined }), "client");
  assert.equal(resolveVariant({ packaged: false, env: "qualquer", variantJson: { variant: "admin" } }), "client");
  assert.equal(resolveVariant({ packaged: true, env: "admin", variantJson: undefined }), "client", "empacotado ignora o ambiente");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: { variant: "admin" } }), "admin");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: { variant: "client" } }), "client");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: "lixo" }), "client");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: null }), "client");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: { variant: 1 } }), "client");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: { variant: "crm" } }), "client", "o antigo meu-bot-crm saiu da tabela");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: { variant: "vendas" } }), "client", "produto que não está na tabela cai no cliente");
});

const BOOLS = ["chat", "pair", "login", "manageWa", "tunnel", "install", "supportClient", "supportAdmin", "navegador"];

test("capsFor: o admin só tem supportAdmin; o cliente tem tudo menos isso (o CRM próprio é pela licença, não por caps)", () => {
  const admin = capsFor("admin");
  const client = capsFor("client");
  assert.equal(admin.variant, "admin");
  assert.equal(client.variant, "client");
  for (const k of BOOLS) {
    assert.equal(admin[k], k === "supportAdmin", `admin.${k}`);
    assert.equal(client[k], k !== "supportAdmin", `client.${k}`);
  }
  assert.equal(client.planoExigido, "free"); assert.equal(admin.planoExigido, "free");
  assert.equal(client.produto, "meu-bot"); assert.equal(admin.produto, "meu-bot-admin");
  assert.deepEqual(Object.keys(admin).sort(), Object.keys(client).sort());
});

// De que capacidade do produto cada uma depende fora do Windows (null = de todos os apps, como os canais IPC comuns dela).
const BASE_DA_PLATAFORMA = { hostLocal: null, terminalLocal: null, atalhosMesa: null, agenteNavegador: "navegador", controleRemoto: null, telaComputador: "chat", semaforoNaBarra: null, teclaCmd: null };

test("capsFor: no macOS (e sem dizer a plataforma) as capacidades de plataforma valem onde o produto já permitia, em todos os produtos", () => {
  assert.deepEqual([...CAPS_DE_PLATAFORMA].sort(), Object.keys(BASE_DA_PLATAFORMA).sort());
  for (const p of PRODUTOS) {
    const mac = capsFor(p.variant, "1.0.0", "darwin");
    assert.deepEqual(capsFor(p.variant, "1.0.0"), mac, `${p.variant}: o padrão é o macOS`);
    assert.deepEqual(capsFor(p.variant, "1.0.0", "linux"), mac, `${p.variant}: o Linux segue o macOS`);
    for (const k of CAPS_DE_PLATAFORMA) {
      const base = BASE_DA_PLATAFORMA[k];
      assert.equal(mac[k], base === null ? true : p.caps[base], `${p.variant}.${k}`);
      assert.equal(k in p.caps, false, `${k} é derivada: não entra na tabela do produto`);
    }
    for (const k of CAPS_SO_WINDOWS) { assert.equal(mac[k], false, `${p.variant}.${k} só no Windows`); assert.equal(k in p.caps, false, `${k} é derivada`); }
    // O resto é a linha do produto, sem mexer.
    for (const [k, v] of Object.entries(p.caps)) assert.deepEqual(mac[k], v, `${p.variant}.${k}`);
  }
});

test("capsFor: no Windows as capacidades do macOS ficam desligadas até serem portadas (CAPS_JA_NO_WINDOWS), o Este Windows (hostWsl) liga onde o produto instala o backend, e o resto é igual", () => {
  assert.deepEqual([...CAPS_SO_WINDOWS], ["hostWsl", "botoesNaBarra"]);
  // Religar uma no Windows é pôr o nome nesta lista (e a prova na mesma PR): hoje, só o controle externo.
  assert.deepEqual([...CAPS_JA_NO_WINDOWS], ["controleRemoto", "telaComputador", "atalhosMesa", "agenteNavegador"]);
  for (const k of CAPS_JA_NO_WINDOWS) assert.ok(CAPS_DE_PLATAFORMA.includes(k), `${k} é de plataforma`);
  const daPlataforma = [...CAPS_DE_PLATAFORMA, ...CAPS_SO_WINDOWS];
  for (const p of PRODUTOS) {
    const mac = capsFor(p.variant, "1.0.0", "darwin"), win = capsFor(p.variant, "1.0.0", "win32");
    for (const k of CAPS_DE_PLATAFORMA) assert.equal(win[k], CAPS_JA_NO_WINDOWS.includes(k) ? mac[k] : false, `${p.variant}.${k}`);
    assert.equal(win.hostWsl, p.caps.install && p.maquinaFixa === null, `${p.variant}.hostWsl`);
    assert.deepEqual({ ...win, ...Object.fromEntries(daPlataforma.map((k) => [k, mac[k]])) }, mac, `${p.variant}: só as de plataforma mudam`);
  }
  assert.equal(capsFor("client-staging", "1.0.0", "win32").hostWsl, true, "o meu-bot-staging do Windows oferece o Este Windows");
  assert.equal(capsFor("admin", "1.0.0", "win32").hostWsl, false, "o admin não instala backend");
  for (const p of PRODUTOS.filter((x) => x.maquinaFixa !== null)) assert.equal(capsFor(p.variant, "1.0.0", "win32").hostWsl, false, `${p.variant}: a máquina fixa dispensa o Este Windows`);
});

test("meu-bot traz as duas extensões e funde a pasta do antigo meu-bot-crm", () => {
  const client = produtoDe("client");
  assert.deepEqual(client.extensoes, ["extensao-crm", "extensao-autenticador"]);
  assert.equal(client.fundeDe, "meu-bot-crm");
  assert.equal(PRODUTOS.some((p) => p.nome === "meu-bot-crm"), false, "o app meu-bot-crm saiu: o CRM vem no meu-bot");
});

test("titleFor e userDataNameFor", () => {
  assert.equal(titleFor("admin"), "meu-bot-admin-gestao");
  assert.equal(titleFor("client"), "meu-bot");
  assert.equal(userDataNameFor("client"), null, "o meu-bot fica na pasta padrão do Electron");
  assert.equal(userDataNameFor("admin"), "meu-bot-admin-gestao");
});

test("PRODUTOS: ids, nomes e bundle ids únicos; bundle id = local.<nome>; ícone .icns", () => {
  const ids = PRODUTOS.map((p) => p.variant), nomes = PRODUTOS.map((p) => p.nome), bundles = PRODUTOS.map((p) => p.bundleId);
  assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(nomes).size, nomes.length); assert.equal(new Set(bundles).size, bundles.length);
  for (const p of PRODUTOS) {
    assert.equal(p.bundleId, p.canal === "staging" ? `local.${p.nome.replace(/-staging$/, "")}.staging` : `local.${p.nome}`);
    assert.match(p.icone, /^assets\/icon(-[a-z]+)*\.icns$/);
    for (const e of p.extensoes) assert.doesNotMatch(e, /[\/]/, "pasta da extensão sem barras");
    assert.equal(produtoDe(p.variant), p);
  }
  assert.throws(() => produtoDe("vendas"));
});

test("canal staging: as linhas saem da estável (nome, bundle, ícone, dados, porta, herança, licença)", () => {
  const st = produtoDe("client-staging");
  assert.deepEqual([st.nome, st.bundleId, st.icone, st.userData, st.herdaDe, st.portaLocal, st.licenca, st.canal], ["meu-bot-staging", "local.meu-bot.staging", "assets/icon-staging.icns", "meu-bot-staging", "meu-bot", 8791, "meu-bot", "staging"]);
  assert.deepEqual(st.extensoes, produtoDe("client").extensoes, "as extensões do estável");
  assert.equal(st.fundeDe, "meu-bot-crm-staging", "funde a pasta do antigo crm-staging");
  assert.equal(PRODUTOS.some((p) => p.variant === "crm-staging"), false, "o crm não tem staging");
  assert.equal(PRODUTOS.some((p) => p.variant === "admin-staging"), false, "o admin é só estável");
  // A licença libera pelo produto do estável; o nome do app e o título são outros.
  const c = capsFor("client-staging", "0.2.0-staging.3");
  assert.deepEqual([c.produto, c.canal, c.nome, c.titulo], ["meu-bot", "staging", "meu-bot-staging", "meu-bot-staging 0.2.0-staging.3"]);
  assert.equal(capsFor("client", "0.2.0").titulo, "meu-bot", "o estável não mostra a versão no título");
  assert.equal(resolveVariant({ packaged: true, env: undefined, variantJson: { variant: "crm-staging" } }), "client", "variante que saiu da tabela cai no cliente");
  assert.equal(resolveVariant({ packaged: false, env: "client-staging", variantJson: undefined }), "client-staging");
  // Portas: os apps que podem abrir juntos com o estável não dividem a dele.
  assert.notEqual(st.portaLocal, produtoDe("client").portaLocal);
});

test("os apps que abrem juntos têm portas diferentes (meu-bot, staging, inspector-staging…)", () => {
  const portas = PRODUTOS.filter((p) => p.caps.chat).map((p) => p.portaLocal);
  assert.equal(new Set(portas).size, portas.length);
  assert.equal(PRODUTOS.some((p) => /finance/.test(p.nome)), false, "o Finanças é módulo (#312): não há app próprio");
});

test("portão do add-on: só o app de um produto pago (com licença) que abre numa máquina fixa", () => {
  const addons = ADDONS.map((a) => ({ nome: a.nome, rotulo: a.rotulo, modulos: a.modulos, semLicenca: a.semLicenca }));
  assert.equal(temPortaoDoAddon({ addon: "meu-bot-compartilhado", maquinaFixa: "meu-box-compartilhado", addons }), true);
  assert.equal(temPortaoDoAddon({ addon: "meu-bot-compartilhado", maquinaFixa: null, addons }), false, "sem máquina fixa: o app tem a lista de máquinas e a página Módulos oferece a assinatura");
  assert.equal(temPortaoDoAddon({ addon: null, maquinaFixa: "meu-box-compartilhado", addons }), false, "sem produto pago não há o que cobrar");
  assert.equal(temPortaoDoAddon({ addon: "meu-bot-diego", maquinaFixa: "meu-box-compartilhado", addons }), false, "add-on sem licença: a licença nunca o traria, e o portão não abriria nunca");
  // Nenhum app do core tem portão.
  for (const p of PRODUTOS) assert.equal(temPortaoDoAddon(capsFor(p.variant)), false, p.nome);
});

test("cartão de login: os 3 dias de teste do Pro só são anunciados no app geral", () => {
  assert.equal(anunciaTesteDoPro({ addon: null, maquinaFixa: null }), true);
  assert.equal(anunciaTesteDoPro({ addon: "meu-bot-video", maquinaFixa: null }), false, "app de um produto: o teste do Pro não libera os módulos dele");
  assert.equal(anunciaTesteDoPro({ addon: null, maquinaFixa: "compartilhado" }), false, "app de máquina fixa: não tem teste grátis");
  assert.equal(anunciaTesteDoPro(capsFor("client")), true);
  for (const p of PRODUTOS) assert.equal(anunciaTesteDoPro(capsFor(p.variant)), p.addon === null && p.maquinaFixa === null, p.nome);
});
