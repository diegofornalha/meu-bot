// Janela Contas do meu-bot-admin-gestao: as abas por sistema, a busca, os textos (renderer/lib/contas-admin-view.ts)
// e o parse da lista do admin (main/conta/conta-core.ts). A regra de sistema é um porte da do console: confere a paridade.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { ABAS_CONTAS, ROTULO_PONTE, ROTULO_WSL, blocosDoDiagnostico, comProblema, seloDiagnostico, contaCombina, contaNaAba, contarContas, deviceTexto, filtrarContas, maquinasSemPessoa, pessoasDaConta, quantasMaquinas, rotuloSistema, semMaquina, semMaquinaNoSuporte, sistemaDoDevice, usoDeDevices } from "../../dist/renderer/lib/contas-admin-view.js";
import { ABAS_SISTEMA, sistemaDoDevice as doConsole, rotuloSistema as rotuloDoConsole } from "../../conta-api/public/console/admin-core.js";

const { caminhoDaFicha, destinoDoRetorno, novoLogin, parseDiagnosticosDoAdmin, parseVisaoAdmin, rotaDoDiagnostico } = createRequire(import.meta.url)("../../dist/main/conta/conta-core.js");

const dev = (platform, extra = {}) => ({ id: "d-" + platform, name: "", platform, user: "", status: "active", lastSeen: null, apps: "", diagnostico: null, ...extra });
const conta = (email, devices, extra = {}) => ({ id: email, email, nome: null, plano: "Free", admin: null, criadaEm: "", devices, deviceLimit: 2, maquinas: 0, maquinasIds: [], pedidos: 0, ...extra });
const jack = conta("jack@exemplo.com", [dev("win32", { name: "DESKTOP-F4H90AI", user: "Silver", apps: "meu-bot-staging 1.3.0-staging.8" })], { nome: "Jack" });
const ana = conta("ana@exemplo.com", [dev("darwin"), dev("linux")], { maquinas: 1 });
const leo = conta("leo@exemplo.com", [dev("")], { maquinas: 2 });
const nova = conta("nova@exemplo.com", []);

test("sistema do device: o mesmo que o console decide, plataforma por plataforma", () => {
  for (const p of ["darwin", "win32", "linux", "WIN32", "", null, undefined, "freebsd"]) assert.equal(sistemaDoDevice(p), doConsole(p), String(p));
  for (const p of ["darwin", "win32", "linux", "freebsd"]) assert.equal(rotuloSistema(p), rotuloDoConsole(p), p);
  // As abas de sistema são as do console, mais a "Sem máquina" que só a janela do admin tem.
  assert.deepEqual(ABAS_CONTAS.map(([id]) => id), [...ABAS_SISTEMA.map(([id]) => id), "sem-maquina", "com-problema"]);
});

test("abas: a conta entra pelo sistema de qualquer device dela; sem máquina é quem não tem máquina do agente", () => {
  const todas = [jack, ana, leo, nova];
  assert.deepEqual(contarContas(todas), { todos: 4, mac: 1, windows: 1, linux: 1, "sem-maquina": 2, "com-problema": 0 });
  assert.deepEqual(filtrarContas(todas, "windows", "").map((c) => c.email), ["jack@exemplo.com"]);
  assert.deepEqual(filtrarContas(todas, "sem-maquina", "").map((c) => c.email), ["jack@exemplo.com", "nova@exemplo.com"]);
  assert.equal(contaNaAba(ana, "mac"), true); assert.equal(contaNaAba(ana, "linux"), true, "uma conta pode estar em duas abas");
  assert.equal(contaNaAba(leo, "mac"), false, "device sem sistema só em Todos");
  // Box atribuída pelo admin não usa a licença da conta (maquinas 0), mas é máquina: a conta não está "sem máquina".
  const comBox = conta("box@exemplo.com", [], { maquinasIds: ["5d2c1c0a-3f1b-4a52-8b8e-1f2a3b4c5d6e"] });
  assert.equal(semMaquina(comBox), false); assert.equal(quantasMaquinas(comBox), 1);
  assert.equal(semMaquina(jack), true); assert.equal(quantasMaquinas(ana), 1, "API de antes dos uuids: vale a contagem");
});

test("busca: e-mail, nome, computador e usuário do computador, sem acento e em qualquer ordem", () => {
  assert.equal(contaCombina(jack, "desktop jack"), true);
  assert.equal(contaCombina(jack, "SILVER"), true);
  assert.equal(contaCombina(jack, "ana"), false);
  assert.equal(contaCombina(conta("jo@exemplo.com", [], { nome: "João" }), "joao"), true);
  assert.equal(filtrarContas([jack, ana], "todos", "  ").length, 2, "busca vazia mostra tudo");
  assert.equal(filtrarContas([jack, ana], "mac", "jack").length, 0, "aba e busca juntas");
});

test("linha: o computador por extenso e o uso de devices", () => {
  assert.equal(deviceTexto(jack.devices[0]), "DESKTOP-F4H90AI · Windows · Silver · meu-bot-staging 1.3.0-staging.8");
  assert.equal(deviceTexto({ ...dev(""), id: "0123456789abcdef" }), "01234567", "sem nome: o começo do id");
  assert.equal(usoDeDevices(jack), "1/2");
  assert.equal(usoDeDevices(conta("p@exemplo.com", [dev("darwin"), dev("win32", { status: "pending" })])), "1/2", "pendente não conta");
  assert.equal(usoDeDevices(conta("s@exemplo.com", [dev("darwin")], { deviceLimit: null })), "1", "sem limite");
});

test("parse da lista do admin: reduz ao que a tela usa e não confia no formato", () => {
  const M = "5d2c1c0a-3f1b-4a52-8b8e-1f2a3b4c5d6e";
  const corpo = { contas: [
    { id: "1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22", email: "jack@exemplo.com", nome: " Jack ", admin: null, criadaEm: "2026-11-30T10:00:00.000Z", origemDoPro: "cortesia", licenca: { plan: "pro", deviceLimit: 2 },
      devices: [{ id: "abc", name: "DESKTOP-F4H90AI", platform: "win32", user: "Silver", status: "active", lastSeen: "2026-12-01T21:00:00.000Z", apps: { "meu-bot-staging": { version: "1.3.0-staging.8" }, lixo: 3 } }, null, { name: "sem id" }],
      maquinas: 1, maquinasIds: [M, "rm -rf", 7], pedidos: 2 },
    { id: "a", email: "dona@exemplo.com", nome: "", admin: "super", licenca: { plan: "pro", deviceLimit: 2 }, devices: "x", maquinas: -3 },
    { id: "sem e-mail" }, null, { id: "com espaço", email: "x@exemplo.com" },
  ] };
  const v = parseVisaoAdmin(200, corpo, "estavel", Date.parse("2026-12-01T22:00:00.000Z"));
  assert.equal(v.estado, "ok"); assert.equal(v.ambiente, "estavel"); assert.deepEqual(v.pessoas, [], "as pessoas quem põe é a janela"); assert.equal(parseVisaoAdmin(200, { contas: [] }, "staging").ambiente, "staging"); assert.equal(v.lidaEm, "2026-12-01T22:00:00.000Z");
  assert.deepEqual(v.contas.map((c) => c.email), ["jack@exemplo.com", "dona@exemplo.com"]);
  const [j, d] = v.contas;
  assert.deepEqual([j.nome, j.plano, j.deviceLimit, j.maquinas, j.pedidos], ["Jack", "Pro cortesia", 2, 1, 2]);
  assert.deepEqual(j.maquinasIds, [M], "só uuid");
  assert.deepEqual(j.devices, [{ id: "abc", name: "DESKTOP-F4H90AI", platform: "win32", user: "Silver", status: "active", lastSeen: "2026-12-01T21:00:00.000Z", apps: "meu-bot-staging 1.3.0-staging.8", diagnostico: null }]);
  assert.deepEqual([d.nome, d.plano, d.admin, d.deviceLimit, d.maquinas, d.devices.length, d.maquinasIds.length], [null, "Pro", "super", null, 0, 0, 0], "API de antes dos uuids: lista vazia");
  assert.match(parseVisaoAdmin(403, { erro: "só admin" }, "estavel").motivo, /não é de admin/);
  assert.equal(parseVisaoAdmin(0, { erro: "sem resposta da API da conta (tempo esgotado)" }, "estavel").estado, "sem-resposta");
  assert.match(parseVisaoAdmin(200, { contas: "x" }, "estavel").motivo, /fora do formato/);
});

test("ficha no console: só id de conta vira caminho", () => {
  assert.equal(caminhoDaFicha("1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22"), "/account/plan/1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22");
  for (const x of ["", "a/b", "a?b=1", "../x", "a".repeat(41), null, 7]) assert.equal(caminhoDaFicha(x), null, String(x));
});

test("casar conta com a pessoa do suporte: pela conta da licença ou pelo uuid da máquina", () => {
  const M1 = "5d2c1c0a-3f1b-4a52-8b8e-1f2a3b4c5d6e", M2 = "7e3d2d1b-4a2c-4b63-9c9f-2a3b4c5d6e7f";
  const pessoa = (alias, extra = {}) => ({ alias, nome: alias, on: true, maquinaId: null, contaId: null, ...extra });
  const bia = conta("bia@exemplo.com", [], { id: "conta-bia", maquinas: 1, maquinasIds: [M1, M2] });
  const pessoas = [pessoa("suporte-bia-1", { maquinaId: M1 }), pessoa("suporte-bia-2", { contaId: "conta-bia", maquinaId: "00000000-0000-4000-8000-000000000000" }), pessoa("suporte-outra", { maquinaId: "11111111-1111-4111-8111-111111111111" }), pessoa("suporte-nunca-aberta")];
  assert.deepEqual(pessoasDaConta(bia, pessoas).map((p) => p.alias), ["suporte-bia-1", "suporte-bia-2"]);
  assert.equal(maquinasSemPessoa(bia, pessoas), 0);
  assert.equal(maquinasSemPessoa(bia, [pessoas[0]]), 1, "duas máquinas, uma pessoa: sobra uma não vista");
  assert.deepEqual(pessoasDaConta(jack, pessoas), [], "pessoa sem vínculo em cache não casa com ninguém");
  // Conta sem máquina na API, mas com alguém da lista usando a licença dela: não está "sem máquina".
  const leo2 = conta("leo2@exemplo.com", [], { id: "conta-leo" });
  assert.equal(semMaquina(leo2), true);
  assert.equal(semMaquinaNoSuporte(leo2, [pessoa("suporte-leo", { contaId: "conta-leo" })]), false);
  assert.equal(contarContas([leo2, jack], [pessoa("suporte-leo", { contaId: "conta-leo" })])["sem-maquina"], 1);
  assert.deepEqual(filtrarContas([leo2, jack], "sem-maquina", "", [pessoa("suporte-leo", { contaId: "conta-leo" })]).map((c) => c.email), ["jack@exemplo.com"]);
});

test("diagnóstico: o selo e a regra de problema são os do console (paridade com admin-core.js)", async () => {
  const console_ = await import("../../conta-api/public/console/admin-core.js");
  assert.deepEqual({ ...ROTULO_WSL }, console_.ROTULO_WSL);
  const casos = [null, undefined, { wsl: "sem-sshd", preparoOk: false, erros: 3 }, { wsl: "estado-novo", preparoOk: null, erros: 0 }, { wsl: "pronto", preparoOk: false, erros: 0 }, { wsl: null, preparoOk: null, erros: 1 }, { wsl: "pronto", preparoOk: true, erros: 4 }, { wsl: null, preparoOk: null, erros: 0 }];
  for (const c of casos) {
    assert.deepEqual(seloDiagnostico(c), console_.seloDiagnostico(c), JSON.stringify(c));
    assert.equal(comProblema(c), console_.comProblema(c), JSON.stringify(c));
  }
  assert.deepEqual(seloDiagnostico({ wsl: "sem-wsl", preparoOk: null, erros: 0 }), { texto: "Este Windows: falta instalar o WSL", tom: "mau" });
});

test("diagnóstico: a aba Com problema junta as contas com um computador parado no Este Windows", () => {
  const dev = (id, diagnostico) => ({ id, name: id, platform: "win32", user: "", status: "active", lastSeen: null, apps: "", diagnostico });
  const conta = (email, devices) => ({ id: email, email, nome: null, plano: "Free", admin: null, criadaEm: "", devices, deviceLimit: 2, maquinas: 0, maquinasIds: [], pedidos: 0 });
  const jack = conta("jack@exemplo.com", [dev("pc", { em: null, app: "meu-bot-staging", versao: "1", wsl: "sem-sshd", preparoOk: false, erros: 2 })]);
  const ana = conta("ana@exemplo.com", [dev("mac", { em: null, app: "meu-bot", versao: "1", wsl: null, preparoOk: null, erros: 9 })]);
  const rui = conta("rui@exemplo.com", [dev("velho", null)]);
  assert.equal(contarContas([jack, ana, rui])["com-problema"], 1);
  assert.deepEqual(filtrarContas([jack, ana, rui], "com-problema", "").map((c) => c.email), ["jack@exemplo.com"]);
});

test("diagnóstico: o painel sai em blocos de texto, com o Este Windows só quando veio", () => {
  const d = { app: "meu-bot-staging", em: null, versao: "1.3.0-staging.10", commit: "abc1234", origem: "release", plataforma: "win32", arch: "x64", so: "10.0.26100", empacotado: true, wsl: { estado: "sem-sshd", texto: "Falta preparar", preparo: { ok: false, estado: "sem-sshd", erro: "apt falhou", log: ["l1", "l2"] } }, atualizacao: "versão 1.3.0-staging.11 baixada, esperando para entrar", erros: ["e1"], ambiente: [] };
  assert.deepEqual(blocosDoDiagnostico(d, "há 2 min"), [
    { titulo: "Computador", linhas: ["meu-bot-staging 1.3.0-staging.10 · commit abc1234 · release", "Windows 10.0.26100 · x64", "recebido há 2 min", "atualização: versão 1.3.0-staging.11 baixada, esperando para entrar"] },
    { titulo: "Este Windows", linhas: ["falta preparar o Ubuntu · Falta preparar", 'último preparo: parou em "sem-sshd" · apt falhou', "l1", "l2"] },
    { titulo: "Erros no log (1)", linhas: ["e1"] },
  ]);
  const mac = blocosDoDiagnostico({ ...d, plataforma: "darwin", wsl: null, atualizacao: null, erros: [], empacotado: false });
  assert.deepEqual(mac.map((b) => b.titulo), ["Computador", "Erros no log"]);
  assert.deepEqual(mac[0].linhas, ["meu-bot-staging 1.3.0-staging.10 · commit abc1234 · release · não empacotado", "Mac 10.0.26100 · x64"]);
  assert.deepEqual(mac[1].linhas, ["nenhum nas últimas linhas"]);
  assert.deepEqual(blocosDoDiagnostico({ ...d, wsl: { estado: "pronto", texto: "", preparo: null } })[1].linhas, ["pronto", "o preparo ainda não rodou neste computador"]);
  const pt = blocosDoDiagnostico({ ...d, ponte: { fase: "erro", acesso: "completo", pasta: true, detalhe: "", erro: "WSL ausente", log: ["p1"] } });
  assert.deepEqual(pt.find((b) => b.titulo === "Este computador").linhas, ["não ligou · acesso completo", "não ligou: WSL ausente", "p1"]);
});

test("diagnóstico: a ponte Este computador sai igual no app e no console da conta", async () => {
  const console_ = await import("../../conta-api/public/console/admin-core.js");
  assert.deepEqual({ ...ROTULO_PONTE }, console_.ROTULO_PONTE);
  const d = { app: "meu-bot-compartilhado", em: null, versao: "1.9.0", commit: "", origem: "", plataforma: "win32", arch: "x64", so: "", empacotado: true, wsl: null, atualizacao: null, erros: [], ambiente: [] };
  for (const ponte of [null, { fase: "ligada", acesso: "pasta", pasta: true, detalhe: "", erro: null, log: [] }, { fase: "erro", acesso: "completo", pasta: false, detalhe: "x", erro: "y", log: ["l"] }])
    assert.deepEqual(blocosDoDiagnostico({ ...d, ponte }), console_.blocosDoDiagnostico({ ...d, ponte }), JSON.stringify(ponte));
  // Rede e sono: o mesmo bloco, no mesmo lugar, nos dois; a leitura trata o campo como dado de fora.
  const rs = { ...d, ponte: null, erros: ["e1"], ambiente: ["sem internet", "falhou após acordar"] };
  assert.deepEqual(blocosDoDiagnostico(rs), console_.blocosDoDiagnostico(rs));
  assert.deepEqual(blocosDoDiagnostico(rs).slice(-2), [{ titulo: "Erros no log (1)", linhas: ["e1"] }, { titulo: "Rede e sono (2)", linhas: ["sem internet", "falhou após acordar"] }]);
  const comAmbiente = parseDiagnosticosDoAdmin(200, { diagnosticos: [{ app: "meu-bot", em: null, corpo: { erros: ["e1"], ambiente: ["sem internet", 3, "", "dormiu"] } }, { app: "meu-bot", em: null, corpo: { ambiente: "sem internet" } }] });
  assert.deepEqual(comAmbiente.diagnosticos.map((x) => x.ambiente), [["sem internet", "dormiu"], []]);
  const lido = parseDiagnosticosDoAdmin(200, { diagnosticos: [{ app: "meu-bot", em: null, corpo: { ponte: { fase: "erro", acesso: "root", pasta: 1, detalhe: 7, erro: "WSL ausente", log: ["a", 3, "b"] } } }] });
  assert.deepEqual(lido.diagnosticos[0].ponte, { fase: "erro", acesso: "pasta", pasta: false, detalhe: "", erro: "WSL ausente", log: ["a", "b"] });
});

test("diagnóstico: a visão traz o resumo de cada device, e a leitura do conteúdo trata tudo como dado de fora", () => {
  const corpo = { contas: [{ id: "conta-jack", email: "jack@exemplo.com", licenca: { plan: "free", deviceLimit: 2 }, devices: [
    { id: "a1b2c3d4e5f6", name: "PC", platform: "win32", status: "active", apps: {}, diagnostico: { em: "2026-12-02T03:10:00.000Z", app: "meu-bot-staging", versao: "1.3.0-staging.10", wsl: "sem-sshd", preparoOk: false, erros: 2, extra: "x" } },
    { id: "b1b2c3d4e5f6", name: "velho", platform: "win32", status: "active", apps: {}, diagnostico: null },
    { id: "c1b2c3d4e5f6", name: "api-antiga", platform: "darwin", status: "active", apps: {} },
    { id: "d1b2c3d4e5f6", name: "torto", platform: "darwin", status: "active", apps: {}, diagnostico: { em: "ontem", wsl: "", preparoOk: "sim", erros: -3 } },
  ] }] };
  const ds = parseVisaoAdmin(200, corpo, "staging").contas[0].devices.map((d) => d.diagnostico);
  assert.deepEqual(ds, [{ em: "2026-12-02T03:10:00.000Z", app: "meu-bot-staging", versao: "1.3.0-staging.10", wsl: "sem-sshd", preparoOk: false, erros: 2 }, null, null, { em: null, app: "", versao: "", wsl: null, preparoOk: null, erros: 0 }]);

  assert.equal(rotaDoDiagnostico("conta-jack", "a1b2c3d4e5f6"), "/admin/contas/conta-jack/devices/a1b2c3d4e5f6/diagnostico");
  assert.equal(rotaDoDiagnostico("conta-jack", "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11"), "/admin/contas/conta-jack/devices/0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11/diagnostico");
  for (const [c, d] of [["conta/../x", "a1b2c3d4e5f6"], ["conta-jack", "../visao"], [null, "a1b2c3d4e5f6"], ["conta-jack", 7]]) assert.equal(rotaDoDiagnostico(c, d), null);

  const lido = parseDiagnosticosDoAdmin(200, { diagnosticos: [
    { app: "meu-bot-staging", em: "2026-12-02T03:10:00.000Z", corpo: { v: 1, versao: "1.3.0-staging.10", commit: "abc1234", origem: "release", plataforma: "win32", arch: "x64", so: "10.0.26100", empacotado: true, wsl: { estado: "sem-sshd", texto: "Falta", preparo: { ok: false, estado: "sem-sshd", erro: "apt falhou", log: ["a", 7, "", "b"] } }, atualizacao: null, erros: Array.from({ length: 60 }, (_, i) => `e${i}`) } },
    { app: "meu-bot", em: "x", corpo: null },
    "lixo",
  ] });
  assert.equal(lido.estado, "ok");
  assert.equal(lido.diagnosticos.length, 2);
  assert.deepEqual(lido.diagnosticos[0].wsl, { estado: "sem-sshd", texto: "Falta", preparo: { ok: false, estado: "sem-sshd", erro: "apt falhou", log: ["a", "b"] } });
  assert.equal(lido.diagnosticos[0].erros.length, 40);
  assert.equal(lido.diagnosticos[0].erros[0], "e20");
  assert.deepEqual(lido.diagnosticos[1], { app: "meu-bot", em: null, versao: "", commit: "", origem: "", plataforma: "", arch: "", so: "", empacotado: true, wsl: null, ponte: null, atualizacao: null, erros: [], ambiente: [] });
  assert.match(parseDiagnosticosDoAdmin(404, null).motivo, /ainda não tem o diagnóstico/);
  assert.match(parseDiagnosticosDoAdmin(403, { erro: "só admin" }).motivo, /não é de admin/);
  assert.match(parseDiagnosticosDoAdmin(200, { diagnosticos: "x" }).motivo, /fora do formato/);
});

test("staging do admin: o retorno do login vai para quem pediu, pelo state", () => {
  const stg = novoLogin(), conta = novoLogin();
  assert.equal(destinoDoRetorno(stg.state, stg), "staging");
  // O login da conta (produção) com um de staging pendente: segue o caminho de sempre.
  assert.equal(destinoDoRetorno(conta.state, stg), "conta");
  // Sem login de staging em curso, nada vai para lá, nem um state qualquer.
  assert.equal(destinoDoRetorno(stg.state, null), "conta");
  assert.equal(destinoDoRetorno("", stg), "conta");
  // A lista de staging diz de onde veio, para a tela não misturar os ambientes.
  assert.equal(parseVisaoAdmin(200, { contas: [] }, "staging").ambiente, "staging");
});
