// Painel do admin no console (public/console/admin-core.js): quando a lista é relida e o que o aviso diz.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ABAS_SISTEMA, contaDoCaminho, VISAO_VELHA_MS, contarPorSistema, naAba, rotuloSistema, sistemaDoDevice, pessoalAberto, avisoDepoisDo404, cortesiasDaFicha, diaDaqui, estadoCortesia, fimDoDia, oQueACortesiaDa, pedeReleitura, rotuloMotivo, seloDoPlano, visaoVelha, ROTULO_PONTE, ROTULO_WSL, blocosDoDiagnostico, comProblema, seloDiagnostico } from "../public/console/admin-core.js";

test("só o 404 de uma ação do admin pede a releitura da lista", () => {
  assert.equal(pedeReleitura(404), true);
  for (const s of [400, 401, 403, 409, 500, 501, 502]) assert.equal(pedeReleitura(s), false, String(s));
});

test("conta que saiu da lista relida: o aviso diz que foi removida, sem repetir o erro cru da API", () => {
  const aviso = avisoDepoisDo404("conta não existe", "a", [{ id: "b" }]);
  assert.match(aviso, /não existe mais/);
  assert.match(aviso, /lista foi atualizada/);
});

test("404 de outra coisa (um device) com a conta ainda na lista: mantém o erro da API", () => {
  assert.equal(avisoDepoisDo404("device não existe nesta conta", "a", [{ id: "a" }]), "device não existe nesta conta. A lista foi atualizada.");
});

test("releitura falhou: não afirma que a conta foi removida", () => {
  const aviso = avisoDepoisDo404("conta não existe", "a", null);
  assert.doesNotMatch(aviso, /foi removida/);
  assert.match(aviso, /recarregue/);
});

test("a lista fica velha depois de um minuto; sem leitura não há o que reler", () => {
  assert.equal(visaoVelha(null, 10 * VISAO_VELHA_MS), false);
  assert.equal(visaoVelha(1000, 1000 + VISAO_VELHA_MS), false);
  assert.equal(visaoVelha(1000, 1001 + VISAO_VELHA_MS), true);
});

test("ficha da conta: selo do plano pela origem, o que a cortesia dá, situação e ordem das cortesias", () => {
  assert.deepEqual(seloDoPlano({ origemDoPro: "pago", licenca: { plan: "pro" } }), { texto: "Pro pago", tom: "ok" });
  assert.deepEqual(seloDoPlano({ origemDoPro: "cortesia", licenca: { plan: "pro" } }), { texto: "Pro cortesia", tom: "aviso" });
  assert.equal(seloDoPlano({ origemDoPro: "teste", licenca: { plan: "pro" } }).texto, "Pro em teste");
  assert.deepEqual(seloDoPlano({ origemDoPro: null, licenca: { plan: "free" } }), { texto: "Free", tom: "" });
  const rot = (p) => ({ "meu-bot-finance": "Finanças" })[p] ?? p, org = (id) => ({ o1: "acme" })[id];
  assert.equal(oQueACortesiaDa({ tipo: "pro" }), "Pro");
  assert.equal(oQueACortesiaDa({ tipo: "addon", produto: "meu-bot-finance" }, rot), "Finanças");
  assert.equal(oQueACortesiaDa({ tipo: "maquina", quantidade: 1 }), "1 máquina");
  assert.equal(oQueACortesiaDa({ tipo: "device", quantidade: 2 }), "2 devices");
  assert.equal(oQueACortesiaDa({ tipo: "assento", quantidade: 3, orgId: "o1" }, rot, org), "3 usuários na acme");
  const agora = Date.parse("2026-11-20T12:00:00Z"), d = (n) => new Date(agora + n * 86400000).toISOString();
  assert.equal(estadoCortesia({ fim: d(1), encerradaEm: null }, agora), "vale");
  assert.equal(estadoCortesia({ fim: d(-1), encerradaEm: null }, agora), "venceu");
  assert.equal(estadoCortesia({ fim: d(5), encerradaEm: d(-1) }, agora), "encerrada");
  const cs = [{ id: "a", fim: d(20), encerradaEm: null }, { id: "b", fim: d(3), encerradaEm: null }, { id: "c", fim: d(-2), encerradaEm: null }, { id: "e", fim: d(9), encerradaEm: d(-1) }, { id: "v", fim: d(-200), encerradaEm: null }];
  const f = cortesiasDaFicha(cs, agora);
  assert.deepEqual(f.vale.map((x) => x.id), ["b", "a"], "a que acaba antes no topo");
  assert.deepEqual(f.antigas.map((x) => x.id), ["e", "c"], "as dos últimos 90 dias, a mais recente primeiro");
  assert.equal(fimDoDia("2026-12-01"), "2026-12-01T23:59:59.000Z"); assert.equal(fimDoDia(""), null);
  assert.equal(diaDaqui(30, agora), "2026-12-20");
  assert.equal(rotuloMotivo("reembolso"), "Reembolso pedido pela pessoa"); assert.equal(rotuloMotivo("x"), "x");
});

test("visão de admin recolhe o pessoal em Minha conta, menos no Marketplace (que não tem visão de admin)", () => {
  for (const secao of ["overview", "profile", "devices", "plan", "support"]) assert.equal(pessoalAberto(true, secao), false, secao);
  assert.equal(pessoalAberto(true, "marketplace"), true);
  for (const secao of ["overview", "plan", "marketplace", undefined]) assert.equal(pessoalAberto(false, secao), true, String(secao));
});

test("devices do admin: as abas separam Mac, Windows e Linux pelo platform que o app manda", () => {
  assert.deepEqual(ABAS_SISTEMA.map(([id]) => id), ["todos", "mac", "windows", "linux"]);
  assert.equal(sistemaDoDevice("darwin"), "mac");
  assert.equal(sistemaDoDevice("win32"), "windows");
  assert.equal(sistemaDoDevice("linux"), "linux");
  for (const p of ["", null, undefined, "freebsd"]) assert.equal(sistemaDoDevice(p), "outro", String(p));
  const ds = [{ platform: "darwin" }, { platform: "darwin" }, { platform: "win32" }, { platform: "linux" }, { platform: "" }];
  // O device sem sistema (conta que desligou os dados de uso) conta só em Todos e não some da tabela.
  assert.deepEqual(contarPorSistema(ds), { todos: 5, mac: 2, windows: 1, linux: 1 });
  assert.deepEqual(ds.filter((d) => naAba(d, "windows")), [{ platform: "win32" }]);
  assert.equal(ds.filter((d) => naAba(d, "todos")).length, 5);
  assert.equal(naAba({ platform: "" }, "mac"), false);
  assert.equal(rotuloSistema("win32"), "Windows");
  assert.equal(rotuloSistema("darwin"), "Mac");
  assert.equal(rotuloSistema("freebsd"), "freebsd");
});

test("ficha pelo endereço: /account/plan/<id> dá o id da conta; o resto não", () => {
  const id = "1c1f7d2f-7e2f-4c8f-8d66-1e7b4f2d3f22";
  assert.equal(contaDoCaminho(`/account/plan/${id}`), id);
  assert.equal(contaDoCaminho(`/account/plan/${id}/`), id);
  for (const p of ["/account/plan", "/account/plan/", "/account/devices/" + id, `/account/plan/${id}/x`, "/account/plan/a?b", "/account/plan/" + "a".repeat(41), null]) assert.equal(contaDoCaminho(p), null, String(p));
});

test("diagnóstico do device: o selo diz primeiro o que impede o Este Windows, depois os erros", () => {
  assert.deepEqual(seloDiagnostico(null), { texto: "sem diagnóstico", tom: "" });
  assert.deepEqual(seloDiagnostico(undefined), { texto: "sem diagnóstico", tom: "" });
  assert.deepEqual(seloDiagnostico({ wsl: "sem-sshd", preparoOk: false, erros: 3 }), { texto: "Este Windows: falta preparar o Ubuntu", tom: "mau" });
  assert.deepEqual(seloDiagnostico({ wsl: "novo-estado", preparoOk: null, erros: 0 }), { texto: "Este Windows: novo-estado", tom: "mau" });
  assert.deepEqual(seloDiagnostico({ wsl: "pronto", preparoOk: false, erros: 0 }), { texto: "Este Windows: o preparo falhou", tom: "mau" });
  assert.deepEqual(seloDiagnostico({ wsl: null, preparoOk: null, erros: 1 }), { texto: "1 erro no log", tom: "aviso" });
  assert.deepEqual(seloDiagnostico({ wsl: "pronto", preparoOk: true, erros: 4 }), { texto: "4 erros no log", tom: "aviso" });
  assert.deepEqual(seloDiagnostico({ wsl: null, preparoOk: null, erros: 0 }), { texto: "em ordem", tom: "ok" });
  // Erro no log sozinho não é "com problema": todo app tem linhas de erro; o que pede ajuda é o Este Windows parado.
  assert.deepEqual([null, { wsl: null, erros: 9 }, { wsl: "pronto", preparoOk: true, erros: 0 }, { wsl: "sem-wsl", erros: 0 }, { wsl: "pronto", preparoOk: false, erros: 0 }].map(comProblema), [false, false, false, true, true]);
  assert.equal(Object.keys(ROTULO_WSL).length, 6);
});

test("diagnóstico do device: o painel sai em blocos de texto, com o Este Windows só quando veio", () => {
  const c = { v: 1, app: "meu-bot-staging", versao: "1.3.0-staging.10", commit: "abc1234", origem: "release", plataforma: "win32", arch: "x64", so: "10.0.26100", empacotado: true, wsl: { estado: "sem-sshd", texto: "Falta preparar", preparo: { ok: false, estado: "sem-sshd", erro: "apt falhou", em: null, log: ["l1", "l2"] } }, atualizacao: "1.3.0-staging.11 baixada", erros: ["e1"] };
  assert.deepEqual(blocosDoDiagnostico(c, "02/12, 03:00"), [
    { titulo: "Computador", linhas: ["meu-bot-staging 1.3.0-staging.10 · commit abc1234 · release", "Windows 10.0.26100 · x64", "recebido em 02/12, 03:00", "atualização: 1.3.0-staging.11 baixada"] },
    { titulo: "Este Windows", linhas: ["falta preparar o Ubuntu · Falta preparar", 'último preparo: parou em "sem-sshd" · apt falhou', "l1", "l2"] },
    { titulo: "Erros no log (1)", linhas: ["e1"] },
  ]);
  const mac = blocosDoDiagnostico({ ...c, plataforma: "darwin", wsl: null, atualizacao: null, erros: [], empacotado: false });
  assert.deepEqual(mac.map((b) => b.titulo), ["Computador", "Erros no log"]);
  assert.equal(mac[0].linhas[0].endsWith("· não empacotado"), true);
  assert.deepEqual(mac[1].linhas, ["nenhum nas últimas linhas"]);
  assert.deepEqual(blocosDoDiagnostico({ ...c, wsl: { estado: "pronto", texto: "", preparo: null } })[1].linhas, ["pronto", "o preparo ainda não rodou neste computador"]);
  assert.equal(blocosDoDiagnostico(null).length, 1);
  const pt = blocosDoDiagnostico({ ...c, ponte: { fase: "erro", acesso: "completo", pasta: true, detalhe: "", erro: "WSL ausente", log: ["p1"] } });
  assert.deepEqual(pt.find((b) => b.titulo === "Este computador").linhas, ["não ligou · acesso completo", "não ligou: WSL ausente", "p1"]);
  assert.deepEqual(blocosDoDiagnostico({ ...c, ponte: { fase: "subindo", acesso: "pasta", pasta: false, detalhe: "Preparando…", erro: null, log: [] } }).find((b) => b.titulo === "Este computador").linhas, ["ligando · só a pasta · nenhuma pasta escolhida · Preparando…"]);
  assert.equal(Object.keys(ROTULO_PONTE).length, 4);
  // Rede e sono: bloco à parte, depois dos erros, só quando veio; a contagem dos erros não muda.
  const rs = blocosDoDiagnostico({ ...c, wsl: null, atualizacao: null, erros: ["e1"], ambiente: ["sem internet", "falhou após acordar"] });
  assert.deepEqual(rs.slice(-2), [{ titulo: "Erros no log (1)", linhas: ["e1"] }, { titulo: "Rede e sono (2)", linhas: ["sem internet", "falhou após acordar"] }]);
  assert.deepEqual(blocosDoDiagnostico({ ...c, erros: [], ambiente: ["sem internet"] }).slice(-2).map((b) => b.titulo), ["Erros no log", "Rede e sono (1)"]);
  for (const semNada of [[], undefined, "sem internet", null]) assert.equal(blocosDoDiagnostico({ ...c, ambiente: semNada }).some((b) => b.titulo.startsWith("Rede e sono")), false);
});
