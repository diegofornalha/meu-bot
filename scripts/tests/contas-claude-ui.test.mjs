import { test } from "node:test";
import assert from "node:assert/strict";
import { LOGIN_PENDENTE_NAO_PAROU, botaoDeAdicionar, AVISO_DO_RODIZIO, DICA_DO_PARTICIPANTE, DICA_SUPER_TIRA, rodizioParaQuem, avisoContaExigidaNoChat, avisoLimiteNoChat, avisoSemConta, classeDoRecado, estadoTexto, faltaAContaPropria, linhasDoRodizio, nomeConta, regrasDoRodizio, sairEConferir, situacaoNoRodizio, textoDaConferencia, textoDaEntrega, textoDaRetirada, usoTexto, cartoesDeConta, contagemDasContas, explicacoesDoRodizio, iniciaisDaConta, resumoDasContas } from "../../dist/renderer/lib/contas-claude.js";

const NOW = 1_800_000_000_000;
const conta = (over = {}) => ({ id: "c-00000001", rotulo: "Conta 2", email: "b@x.y", padrao: false, home: "/h", ordem: 1, ativa: true, logada: true, uso: { sessao: { pct: 42, resets: NOW / 1000 + 4800 }, semanal: { pct: 10, resets: NOW / 1000 + 3 * 86400 + 7200 }, estado: "ok", motivo: null, ate: null, vistoEm: null }, ...over });

test("estadoTexto: desligada, não logada, bloqueada, no limite com volta, aviso, em uso, pronta", () => {
  assert.deepEqual(estadoTexto(conta({ ativa: false }), null, NOW), { text: "desligada", tone: "muted" });
  assert.deepEqual(estadoTexto(conta({ logada: false }), null, NOW), { text: "não logada", tone: "err" });
  assert.deepEqual(estadoTexto(conta({ uso: { ...conta().uso, estado: "bloqueada", motivo: "login vencido" } }), null, NOW), { text: "bloqueada: login vencido", tone: "err" });
  assert.deepEqual(estadoTexto(conta({ uso: { ...conta().uso, estado: "esgotada", ate: NOW / 1000 + 600 } }), null, NOW), { text: "no limite · volta em 10min", tone: "err" });
  assert.deepEqual(estadoTexto(conta({ uso: { ...conta().uso, estado: "aviso" } }), "c-00000001", NOW), { text: "acima do limiar", tone: "warn" });
  assert.deepEqual(estadoTexto(conta(), "c-00000001", NOW), { text: "em uso", tone: "ok" });
  assert.deepEqual(estadoTexto(conta(), "padrao", NOW), { text: "pronta", tone: "ok" });
});

test("usoTexto e nomeConta", () => {
  assert.equal(usoTexto(conta(), NOW), "Sessão 42% · 1h20m · Semanal 10% · 3d2h");
  assert.equal(usoTexto(conta({ uso: { ...conta().uso, sessao: null, semanal: { pct: 7, resets: null } } }), NOW), "Semanal 7%");
  assert.equal(usoTexto(conta({ uso: { ...conta().uso, sessao: null, semanal: null } }), NOW), "");
  // Deslogada: o uso guardado é de um login que não existe mais, e não aparece.
  assert.equal(usoTexto(conta({ logada: false }), NOW), "");
  assert.equal(usoTexto(conta({ id: "padrao", rotulo: "Login padrão", padrao: true, home: null, logada: false, ativa: false }), NOW), "");
  assert.equal(nomeConta(conta()), "Conta 2 · b@x.y");
  assert.equal(nomeConta(conta({ rotulo: "Claude · b@x.y" })), "Claude · b@x.y");
  assert.equal(nomeConta(conta({ email: null })), "Conta 2");
  // A global é do admin: nunca com e-mail, nem o que um backend de antes ainda manda.
  assert.equal(nomeConta(conta({ id: "global", rotulo: "Claude Code Global", global: true, email: "admin@x.com" })), "Claude Code Global");
});

test("avisoSemConta: só quando nenhuma serve; diz a hora da volta", () => {
  assert.equal(avisoSemConta({ contas: [conta()], limiares: { sessao: 90, semanal: 95 }, atual: "c-00000001", proximaEm: null }), null);
  assert.match(avisoSemConta({ contas: [conta({ logada: false })], limiares: { sessao: 90, semanal: 95 }, atual: null, proximaEm: null }), /Nenhuma conta logada/);
  const noLimite = { contas: [conta()], limiares: { sessao: 90, semanal: 95 }, atual: null, proximaEm: NOW / 1000 + 600 };
  assert.match(avisoSemConta(noLimite), /no limite de uso\. A próxima volta às \d\d:\d\d; até lá o agente não responde\./);
  // só promete resposta quando a corrente desta máquina tem uma reserva; diz qual
  assert.match(avisoSemConta(noLimite, "nuvem"), /até lá quem responde é a reserva \(nuvem\)\./);
  assert.match(avisoSemConta(noLimite, null), /até lá o agente não responde\./);
});

test("eventoTexto: quando · origem · de → para (motivo); sem conta livre e origens traduzidas", async () => {
  const { eventoTexto } = await import("../../dist/renderer/lib/contas-claude.js");
  const t = eventoTexto({ em: NOW / 1000, origem: "whatsapp", de: "Segunda", para: "Login padrão", motivo: "limite de uso", resets: null });
  assert.match(t, /^\d\d\/\d\d \d\d:\d\d · WhatsApp · Segunda → Login padrão \(limite de uso\)$/);
  assert.match(eventoTexto({ em: NOW / 1000, origem: "terminal", de: "A", para: null, motivo: "", resets: null }), /Terminal · A → nenhuma conta livre$/);
});

test("avisoLimiteNoChat: limite de uso vira o motivo em português; outros erros ficam como estão", () => {
  for (const code of ["model_limit", "conta_limite"]) {
    const a = avisoLimiteNoChat(code);
    assert.match(a.title, /limite de uso/); assert.match(a.text, /Não é falha do meu-bot/);
  }
  for (const code of [undefined, "auth", "cli_failed", "device_pending"]) assert.equal(avisoLimiteNoChat(code), null, String(code));
});

test("sairEConferir: o logout que não sai da conta vira erro e nada mais roda", async () => {
  // Deu certo: sai, e a releitura das contas é o resultado.
  const passos = [];
  let logada = true;
  const ok = await sairEConferir({ sair: async () => { passos.push("sair"); logada = false; }, aindaLogada: () => logada, conferir: async () => { passos.push("conferir"); return "contas" } });
  assert.equal(ok, "contas");
  assert.deepEqual(passos, ["sair", "conferir"]);

  // O logout rodou mas a conta continua logada: erro com frase para a pessoa, sem reler as contas.
  const falha = [];
  await assert.rejects(sairEConferir({ sair: async () => { falha.push("sair"); }, aindaLogada: () => true, conferir: async () => { falha.push("conferir"); return "contas"; } }), /não saiu da conta/);
  assert.deepEqual(falha, ["sair"]);

  // O próprio logout falhou (máquina fora do ar): o erro dele sobe como veio, e a releitura não roda.
  const caiu = [];
  await assert.rejects(sairEConferir({ sair: async () => { throw new Error("ssh: connection refused"); }, aindaLogada: () => true, conferir: async () => { caiu.push("conferir"); return "contas"; } }), /connection refused/);
  assert.deepEqual(caiu, []);
});

test("linhasDoRodizio: uma linha por conta do admin, pelo número, com o uso e o estado; nunca o texto que veio", () => {
  // O rótulo que veio nunca chega à tela (pode ter nome ou e-mail). O campo `email` tem o teste dele, abaixo.
  const S = NOW / 1000;
  const l = linhasDoRodizio([
    { n: 1, rotulo: "dono@empresa.com", estado: "esgotada", sessao: { pct: 12, resets: S + 4800 }, semanal: { pct: 98.4, resets: S + 3 * 86400 + 7200 }, ate: S + 600, atual: false },
    { n: 2, estado: "ok", sessao: { pct: 32, resets: S + 4800 }, semanal: { pct: 53, resets: null }, ate: null, atual: true },
    { n: 3, estado: "aviso", sessao: null, semanal: { pct: 91, resets: null } },
    { n: 4, estado: "bloqueada", sessao: { pct: 5, resets: null }, semanal: null },
    { n: 5, estado: "ok", sessao: null, semanal: null },
    { n: 6, estado: "coisa nova", sessao: { pct: 1, resets: null } },
  ], NOW);
  assert.deepEqual(l.map((x) => [x.nome, x.uso, x.estado, x.tone, x.atual]), [
    ["Conta 1", "Sessão 12% · 1h20m · Semanal 98% · 3d2h", "no limite · volta em 10min", "err", false],
    ["Conta 2", "Sessão 32% · 1h20m · Semanal 53%", "em uso", "ok", true],
    ["Conta 3", "Semanal 91%", "quase no limite", "warn", false],
    ["Conta 4", "", "fora do rodízio", "err", false],
    ["Conta 5", "", "pronta", "ok", false],
    ["Conta 6", "Sessão 1%", "pronta", "ok", false],
  ]);
  assert.doesNotMatch(JSON.stringify(l), /@|empresa/);
});

test("linhasDoRodizio: o e-mail que a máquina mandou vira a segunda linha da conta; o que não tem forma de e-mail fica de fora", () => {
  const l = linhasDoRodizio([
    { n: 1, estado: "ok", email: "root@empresa.com" },
    { n: 5, estado: "ok", sua: true, email: "ana@exemplo.com" },
    { n: 6, estado: "ok", sua: true, email: "Conta da Ana <ana@exemplo.com>" },
    { n: 7, estado: "ok", email: "a@b.com\noutra linha" },
    { n: 8, estado: "ok", email: 12 },
    { n: 9, estado: "ok" },
  ], NOW);
  assert.deepEqual(l.map((x) => x.email), ["root@empresa.com", "ana@exemplo.com", null, null, null, null]);
  assert.deepEqual(l.map((x) => x.nome), ["Conta 1", "Conta 5 · sua", "Conta 6 · sua", "Conta 7", "Conta 8", "Conta 9"], "o nome segue sem o e-mail: ele tem a linha dele");
});

test("botão de adicionar conta: só o trabalho do próprio cartão o apaga; login pendente em outro lugar é cancelado pelo clique", () => {
  // O caso de 16 dez 2026: um "Entrar" do tutorial 1 esperando o código deixava o botão apagado, sem motivo à vista.
  const pendente = botaoDeAdicionar({ ocupado: false, loginPendente: true });
  assert.equal(pendente.travado, false); assert.equal(pendente.cancelaLogin, true);
  assert.match(pendente.dica, /esperando o código/); assert.match(pendente.dica, /cancela esse login/);
  assert.deepEqual(botaoDeAdicionar({ ocupado: false, loginPendente: false }), { travado: false, cancelaLogin: false, dica: null });
  // Ação do cartão em andamento (ou o login que o próprio botão abriu): aí sim espera, e não cancela nada.
  for (const loginPendente of [true, false]) assert.deepEqual(botaoDeAdicionar({ ocupado: true, loginPendente }), { travado: true, cancelaLogin: false, dica: null });
  assert.match(LOGIN_PENDENTE_NAO_PAROU, /Cancelar/);
});

test("linhasDoRodizio: dado fora do formato não vira linha (backend de antes, intermediário de antes)", () => {
  for (const fora of [null, undefined, "x", {}, 3]) assert.deepEqual(linhasDoRodizio(fora, NOW), []);
  assert.deepEqual(linhasDoRodizio([null, "x", { n: 0 }, { n: 1.5 }, { n: "2" }, { n: 1000 }, { n: 7 }, { n: 7 }], NOW).map((x) => x.nome), ["Conta 7"], "número inválido ou repetido fica de fora");
  assert.equal(linhasDoRodizio(Array.from({ length: 60 }, (_, i) => ({ n: i + 1 })), NOW).length, 40, "o teto do rodízio com as contas dos participantes");
  assert.deepEqual(linhasDoRodizio([{ n: 1, estado: "ok", sessao: { pct: 250, resets: null }, semanal: { pct: -4, resets: null } }], NOW)[0].uso, "Sessão 100% · Semanal 0%");
});

// ---- Claude Code Compartilhado: a conta de cada participante no rodízio de todos.
const visao = (regras, extra = []) => ({ contas: [{ id: "global", rotulo: "Claude Code Global", global: true, regras }, ...extra], ativaId: "global" });

test("linhasDoRodizio: a conta que a própria pessoa pôs vem marcada; só `true` marca", () => {
  const l = linhasDoRodizio([{ n: 1, estado: "ok", sua: false }, { n: 3, estado: "ok", sua: true, semanal: { pct: 20, resets: null } }, { n: 4, estado: "ok", sua: "sim" }], NOW);
  assert.deepEqual(l.map((x) => [x.nome, x.sua]), [["Conta 1", false], ["Conta 3 · sua", true], ["Conta 4", false]]);
});

test("regrasDoRodizio: lê da conta global; sem regras a tela segue como era; quem não é exigido está em dia", () => {
  assert.equal(regrasDoRodizio(null), null);
  assert.equal(regrasDoRodizio({ contas: [{ id: "padrao", rotulo: "Login padrão" }], ativaId: "padrao" }), null, "sem a conta global");
  assert.equal(regrasDoRodizio(visao(undefined)), null, "backend ou intermediário de antes");
  assert.equal(regrasDoRodizio(visao("x")), null);
  assert.deepEqual(regrasDoRodizio(visao({ aceitaContas: true, exige: true, emDia: false, suas: 0, cortesiaAte: null })), { aceitaContas: true, exige: true, emDia: false, suas: 0, cortesiaAte: null });
  // O dado é da máquina: só `true` liga, número fora da faixa vira 0, data que não é data some.
  assert.deepEqual(regrasDoRodizio(visao({ aceitaContas: "sim", exige: 1, emDia: false, suas: -3, cortesiaAte: "amanhã" })), { aceitaContas: false, exige: false, emDia: true, suas: 0, cortesiaAte: null });
  assert.deepEqual(regrasDoRodizio(visao({ aceitaContas: true, exige: false, suas: 2, cortesiaAte: "2026-12-18T23:59:59.000Z" })), { aceitaContas: true, exige: false, emDia: true, suas: 2, cortesiaAte: "2026-12-18T23:59:59.000Z" });
  assert.equal(faltaAContaPropria(null), false);
  assert.equal(faltaAContaPropria({ aceitaContas: true, exige: true, emDia: false, suas: 0, cortesiaAte: null }), true);
  assert.equal(faltaAContaPropria({ aceitaContas: true, exige: true, emDia: true, suas: 1, cortesiaAte: null }), false);
  assert.equal(faltaAContaPropria({ aceitaContas: true, exige: false, emDia: true, suas: 0, cortesiaAte: null }), false);
});

test("situacaoNoRodizio: falta a conta, a conta caiu, em cortesia até a data, em dia, convite; nada quando a máquina não aceita", () => {
  const r = (p) => ({ aceitaContas: true, exige: false, emDia: true, suas: 0, cortesiaAte: null, ...p });
  assert.equal(situacaoNoRodizio(null, NOW), null);
  const falta = situacaoNoRodizio(r({ exige: true, emDia: false }), NOW);
  assert.equal(falta.tone, "warn"); assert.match(falta.text, /^Falta a sua conta do Claude no rodízio.*\(Pro, Max ou Team\)/);
  const caiu = situacaoNoRodizio(r({ exige: true, emDia: false, suas: 1 }), NOW);
  assert.equal(caiu.tone, "warn"); assert.match(caiu.text, /^A sua conta saiu do rodízio.*Entre de novo/);
  // Cortesia: a data no fuso deste computador (o teste só confere que é dia/mês e que diz o que vem depois).
  const depois = new Date(NOW + 6 * 86400_000).toISOString();
  const cortesia = situacaoNoRodizio(r({ cortesiaAte: depois }), NOW);
  assert.equal(cortesia.tone, "muted"); assert.match(cortesia.text, /^Você está em cortesia até \d{2}\/\d{2}: por enquanto usa o rodízio sem conta própria\. Depois dessa data, entre com a sua conta/);
  assert.match(situacaoNoRodizio(r({ cortesiaAte: depois, suas: 1 }), NOW).text, /sem conta própria \(1 conta sua está no rodízio\)/);
  // Cortesia vencida que a máquina ainda não trocou por "exige": não promete data que já passou.
  assert.match(situacaoNoRodizio(r({ cortesiaAte: new Date(NOW - 1000).toISOString() }), NOW).text, /^Você pode pôr uma conta/);
  assert.deepEqual(situacaoNoRodizio(r({ exige: true, suas: 1 }), NOW), { tone: "ok", text: "1 conta sua está no rodízio e atende você e os outros participantes." });
  assert.equal(situacaoNoRodizio(r({ exige: true, suas: 2 }), NOW).text, "2 contas suas estão no rodízio e atendem você e os outros participantes.");
  assert.equal(situacaoNoRodizio(r({ aceitaContas: false }), NOW), null, "a máquina não aceita contas e ninguém é exigido: nada a dizer");
  assert.match(situacaoNoRodizio(r({ aceitaContas: false, suas: 1 }), NOW).text, /^1 conta sua está no rodízio/, "interruptor desligado depois: a conta dela segue lá");
});

test("o aviso antes do login diz para quem a conta vale, quem a tira e quem vê o e-mail", () => {
  const t = AVISO_DO_RODIZIO.join(" ");
  assert.match(t, /atender você e os outros participantes/); assert.match(t, /O uso de todos conta no limite dela/);
  assert.match(t, /só o administrador tira a conta do rodízio/); assert.match(t, /O administrador vê o e-mail da conta; os outros participantes veem só o número/);
  assert.match(t, /Pro, Max ou Team/);
  assert.doesNotMatch(t, /termos/i, "o aviso não fala de termos de uso");
});

test("textoDaEntrega: o número que a conta ganhou, o aviso, ou o motivo da recusa e o login descartado", () => {
  assert.deepEqual(textoDaEntrega({ ok: true, n: 7, aviso: null, contas: null }), { ok: true, text: "✓ A sua conta entrou no rodízio como Conta 7." });
  assert.equal(textoDaEntrega({ ok: true, n: null, aviso: null, contas: null }).text, "✓ A sua conta entrou no rodízio.");
  assert.equal(textoDaEntrega({ ok: true, n: 7, aviso: "ela entrou no rodízio, mas não consegui tirá-la desta lista", contas: null }).text, "✓ A sua conta entrou no rodízio como Conta 7. Atenção: ela entrou no rodízio, mas não consegui tirá-la desta lista.");
  assert.deepEqual(textoDaEntrega({ ok: false, codigo: "plano", mensagem: "esta conta não tem um plano pago", descartada: true, contas: null }), { ok: false, text: "✗ A conta não entrou no rodízio: esta conta não tem um plano pago. O login feito aqui foi descartado." });
  assert.equal(textoDaEntrega({ ok: false, codigo: "rede", mensagem: "a máquina não respondeu; tente de novo", descartada: false, contas: null }).text, "✗ A conta não entrou no rodízio: a máquina não respondeu; tente de novo.");
});

test("avisoContaExigidaNoChat: só para o erro conta_exigida, e diz o que continua funcionando", () => {
  assert.equal(avisoContaExigidaNoChat(undefined), null);
  assert.equal(avisoContaExigidaNoChat("usage_limit"), null);
  const a = avisoContaExigidaNoChat("conta_exigida");
  assert.equal(a.title, "Falta a sua conta do Claude no rodízio");
  assert.match(a.text, /Configurações, «Permitir suporte» e «Este computador» continuam funcionando/);
});

test("entregaDaResposta: o que a máquina respondeu ao pedido de pôr a conta no rodízio, sem confiar no corpo", async () => {
  const { createRequire } = await import("node:module");
  const { entregaDaResposta } = createRequire(import.meta.url)("../../dist/main/maquina/contas-entrega-core.js");
  const relidas = { contas: [], ativaId: null };
  assert.deepEqual(entregaDaResposta(null, relidas), { ok: false, codigo: "sem-resposta", mensagem: "a máquina não respondeu; tente de novo", descartada: false, contas: relidas });
  const lista = { contas: [{ id: "global" }], ativaId: "global" };
  assert.deepEqual(entregaDaResposta({ status: 200, corpo: { ...lista, entregue: { n: 7 } } }, null), { ok: true, n: 7, aviso: null, contas: { ...lista, entregue: { n: 7 } } });
  const comAviso = entregaDaResposta({ status: 200, corpo: { entregue: { n: 0, aviso: "  não saiu da lista  " } } }, relidas);
  assert.equal(comAviso.n, null, "número fora da faixa não vira Conta 0"); assert.equal(comAviso.aviso, "não saiu da lista"); assert.equal(comAviso.contas, relidas);
  assert.deepEqual(entregaDaResposta({ status: 422, corpo: { error: { code: "plano", message: "esta conta não tem um plano pago", descartada: true } } }, relidas), { ok: false, codigo: "plano", mensagem: "esta conta não tem um plano pago", descartada: true, contas: relidas });
  // 404 sem o nosso código: backend de antes da rota. Com o código (a conta sumiu), vale o motivo da máquina.
  const antigo = entregaDaResposta({ status: 404, corpo: "Not found" }, relidas);
  assert.equal(antigo.codigo, "backend-antigo"); assert.match(antigo.mensagem, /atualize o backend/);
  assert.equal(entregaDaResposta({ status: 404, corpo: { error: { code: "conta", message: "conta não encontrada" } } }, relidas).codigo, "conta");
  // Corpo estranho: nem código nem texto de fora, e nunca "descartada" sem o código da máquina.
  assert.deepEqual(entregaDaResposta({ status: 500, corpo: { error: { code: "<b>", message: "x", descartada: true } } }, null), { ok: false, codigo: "erro", mensagem: "a máquina respondeu 500", descartada: false, contas: null });
});

test("classeDoRecado: o que deu certo sai em verde, o erro em vermelho e o andamento sem cor", () => {
  const ok = textoDaEntrega({ ok: true, n: 5, aviso: null, contas: null });
  assert.equal(classeDoRecado(ok.ok ? "ok" : "bad"), "hint audio-ok");
  const recusa = textoDaEntrega({ ok: false, mensagem: "esta conta já está no rodízio desta máquina: entre com outra", descartada: true, contas: null });
  assert.equal(classeDoRecado(recusa.ok ? "ok" : "bad"), "hint guide-pair-note");
  assert.equal(classeDoRecado("andamento"), "hint");
});

test("super admin tira conta do rodízio: a linha leva o número e a marca da máquina; o recado diz o que houve", async () => {
  const l = linhasDoRodizio([{ n: 1, estado: "ok" }, { n: 3, estado: "bloqueada", tira: true }, { n: 4, estado: "ok", tira: "sim" }, { n: 5, estado: "ok", sua: true, tira: 1 }], NOW);
  assert.deepEqual(l.map((x) => [x.n, x.nome, x.estado, x.tira]), [[1, "Conta 1", "pronta", false], [3, "Conta 3", "fora do rodízio", true], [4, "Conta 4", "pronta", false], [5, "Conta 5 · sua", "pronta", false]], "só `true` vale como marca");
  assert.deepEqual(textoDaRetirada({ ok: true, n: 3, contas: null }), { ok: true, text: "✓ Conta 3 removida do rodízio." });
  assert.deepEqual(textoDaRetirada({ ok: false, codigo: "so_super", mensagem: "só um super admin tira uma conta do rodízio desta máquina", contas: null }), { ok: false, text: "✗ A conta não saiu do rodízio: só um super admin tira uma conta do rodízio desta máquina." });
  assert.match(DICA_SUPER_TIRA, /super admin/); assert.match(DICA_SUPER_TIRA, /entra de novo/);
  // O botão é só do super admin: a tela e o main usam a mesma regra.
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const { tiraContaDoRodizio } = require("../../dist/shared/conta-claude-trava.js");
  assert.deepEqual(["super", "admin", null, undefined].map((p) => tiraContaDoRodizio(p)), [true, false, false, false]);
  // O que a máquina respondeu ao pedido, sem confiar no corpo.
  const { retiradaDaResposta } = require("../../dist/main/maquina/contas-entrega-core.js");
  const relidas = { contas: [], limiares: { sessao: 90, semanal: 95 }, atual: null, proximaEm: null };
  assert.deepEqual(retiradaDaResposta(3, null, relidas), { ok: false, codigo: "sem-resposta", mensagem: "a máquina não respondeu; tente de novo", contas: relidas });
  const veio = { contas: [{ id: "global" }], limiares: { sessao: 90, semanal: 95 }, atual: "global", proximaEm: null, tirada: { n: 3 } };
  assert.deepEqual(retiradaDaResposta(3, { status: 200, corpo: veio }, null), { ok: true, n: 3, contas: veio });
  assert.deepEqual(retiradaDaResposta(3, { status: 200, corpo: "ok" }, relidas), { ok: true, n: 3, contas: relidas }, "200 sem a lista: vale a relida");
  assert.deepEqual(retiradaDaResposta(3, { status: 403, corpo: { error: { message: " só um super admin tira uma conta do rodízio desta máquina ", code: "so_super" } } }, relidas), { ok: false, codigo: "so_super", mensagem: "só um super admin tira uma conta do rodízio desta máquina", contas: relidas });
  assert.deepEqual(retiradaDaResposta(3, { status: 404, corpo: { error: { message: "conta inválida" } } }, null), { ok: false, codigo: "backend-antigo", mensagem: "o backend desta máquina ainda não sabe tirar contas do rodízio (atualize o backend no seletor)", contas: null });
  assert.deepEqual(retiradaDaResposta(3, { status: 500, corpo: { error: { message: "<b>x</b>", code: "CÓDIGO RUIM" } } }, null), { ok: false, codigo: "erro", mensagem: "a máquina respondeu 500", contas: null }, "código fora da régua: o texto que veio não vai para a tela");
});

test("rodízio no Compartilhado: a lista conta a conta e os limiares são só do super admin; o participante vê só a conta dele", () => {
  const l = linhasDoRodizio([{ n: 1, estado: "ok" }, { n: 3, estado: "bloqueada", tira: true }, { n: 5, estado: "ok", sua: true }], NOW);
  const sup = rodizioParaQuem(l, { compartilhado: true, superAdmin: true });
  assert.deepEqual([sup.completo, sup.limiares, sup.tutorial.map((x) => x.n)], [true, true, [1, 3, 5]]);
  // Participante: só a conta dele, sem limiares.
  const comum = rodizioParaQuem(l, { compartilhado: true, superAdmin: false });
  assert.deepEqual([comum.completo, comum.limiares, comum.tutorial.map((x) => x.n)], [false, false, [5]]);
  assert.deepEqual(rodizioParaQuem(l.filter((x) => !x.sua), { compartilhado: true, superAdmin: false }).tutorial, [], "sem conta dele, nenhuma linha");
  // Fora do Compartilhado a máquina é de quem a usa: nada muda, com ou sem papel na conta.
  for (const superAdmin of [true, false]) {
    const fora = rodizioParaQuem(l, { compartilhado: false, superAdmin });
    assert.deepEqual([fora.completo, fora.limiares, fora.tutorial.length], [true, true, 3]);
  }
  assert.match(DICA_DO_PARTICIPANTE(1), /só a sua/); assert.doesNotMatch(DICA_DO_PARTICIPANTE(0), /só a sua/);
  for (const n of [0, 1]) assert.match(DICA_DO_PARTICIPANTE(n), /administrador/);
});

test("lateral: a lista do rodízio não é mais desenhada embaixo do Claude Code (fica só no tutorial Contas)", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../../src/renderer/index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /cl-line-rodizio/);
  assert.equal("curta" in l0(), false);
  function l0() { return linhasDoRodizio([{ n: 1, estado: "ok" }], NOW)[0]; }
});

// ---- Tutorial 2 no desenho de 19 dez 2026: um cartão por conta, com avatar, selos, barras e botões.
const SEG = NOW / 1000;
const USO = { sessao: null, semanal: null, estado: "ok", motivo: null, ate: null, vistoEm: null };
const REGRAS = { aceitaContas: true, exige: true, emDia: true, suas: 2, cortesiaAte: null };
const globalCom = (rodizio, regras) => ({ id: "global", rotulo: "Claude Code Global", email: null, padrao: false, global: true, home: null, ordem: 0, ativa: true, logada: true, uso: USO, rodizio, ...(regras === undefined ? {} : { regras }) });
const vista = (contas, atual = "global") => ({ contas, limiares: { sessao: 90, semanal: 95 }, atual, proximaEm: null });
// A tela da imagem: quatro contas no rodízio do Compartilhado, vistas pelo super admin. E-mails de exemplo.
const RODIZIO = [
  { n: 1, estado: "ok", sessao: { pct: 62, resets: SEG + 4800 }, semanal: { pct: 96, resets: SEG + 3 * 86400 + 7200 }, atual: false, email: "admin@exemplo.com" },
  { n: 2, estado: "ok", sessao: { pct: 1, resets: SEG + 4800 }, semanal: { pct: 12, resets: null }, atual: true, sua: true, tira: true, email: "ana@exemplo.com" },
  { n: 3, estado: "aviso", sessao: { pct: 84, resets: null }, semanal: null, atual: false, sua: true, tira: true, email: "ana.b@exemplo.com" },
  { n: 4, estado: "esgotada", sessao: { pct: 100, resets: SEG + 600 }, semanal: { pct: 40, resets: null }, ate: SEG + 600, tira: true, email: "rui@exemplo.com" },
];
const SUPER = { superAdmin: true, tiraDoRodizio: true, travada: false };
const COMUM = { superAdmin: false, tiraDoRodizio: false, travada: true };

test("cartoesDeConta · super admin no Compartilhado: um cartão por conta, com e-mail, selos, barras e o Remover só onde a máquina deixa", () => {
  const t = cartoesDeConta(vista([globalCom(RODIZIO, REGRAS)]), SUPER, NOW);
  assert.deepEqual([t.completo, t.compartilhado, t.proprias.length], [true, true, 0]);
  assert.deepEqual(t.rodizio.map((k) => [k.tipo, k.n, k.iniciais, k.titulo, k.sub]), [
    ["rodizio", 1, "AD", "admin@exemplo.com", "Conta 1 · admin"],
    ["rodizio", 2, "AN", "ana@exemplo.com", "Conta 2"],
    ["rodizio", 3, "AN", "ana.b@exemplo.com", "Conta 3"],
    ["rodizio", 4, "RU", "rui@exemplo.com", "Conta 4"],
  ]);
  // A conta do admin não tem botão: no lugar dele, a nota. As outras, só "tirar".
  assert.deepEqual(t.rodizio.map((k) => [k.acoes, k.nota]), [[[], "conta do admin"], [["tirar"], null], [["tirar"], null], [["tirar"], null]]);
  assert.deepEqual(t.rodizio.map((k) => k.selos), [
    [{ texto: "pronta", tom: "neutro" }],
    [{ texto: "em uso", tom: "ok" }, { texto: "sua", tom: "neutro" }],
    [{ texto: "quase no limite", tom: "aviso" }, { texto: "sua", tom: "neutro" }],
    [{ texto: "no limite · volta em 10min", tom: "erro" }],
  ]);
  assert.deepEqual(t.rodizio.map((k) => k.emUso), [false, true, false, false]);
  // As barras: percentual, cor a partir de 80% (âmbar) e 95% (vermelha) e o prazo quando ainda não passou.
  assert.deepEqual(t.rodizio[0].sessao, { pct: 62, nivel: null, prazo: "1h20m" });
  assert.deepEqual(t.rodizio[0].semanal, { pct: 96, nivel: "bad", prazo: "3d2h" });
  assert.deepEqual(t.rodizio[2].sessao, { pct: 84, nivel: "warn", prazo: null });
  assert.equal(t.rodizio[2].semanal, null);
  assert.deepEqual(contagemDasContas(t), ["4 contas", "2 suas", "1 em uso"]);
  assert.match(t.dica, /Você é super admin/); assert.match(t.dica, /«sua»/);
  // Conta em uso que também está perto do limite: os dois selos, o "em uso" primeiro.
  const perto = cartoesDeConta(vista([globalCom([{ n: 1, estado: "aviso", atual: true }], REGRAS)]), SUPER, NOW);
  assert.deepEqual(perto.rodizio[0].selos, [{ texto: "em uso", tom: "ok" }, { texto: "quase no limite", tom: "aviso" }]);
});

test("cartoesDeConta · participante do Compartilhado: só as contas dele, sem botão e sem o e-mail de mais ninguém", () => {
  const t = cartoesDeConta(vista([globalCom(RODIZIO.map((x) => (x.sua === true ? x : { ...x, email: undefined })), REGRAS)]), COMUM, NOW);
  assert.deepEqual(t.rodizio.map((k) => [k.n, k.titulo, k.acoes, k.nota]), [[2, "ana@exemplo.com", [], null], [3, "ana.b@exemplo.com", [], null]]);
  assert.equal(t.completo, false);
  assert.doesNotMatch(JSON.stringify(t), /admin@|rui@/);
  assert.deepEqual(contagemDasContas(t), ["2 suas", "1 em uso"], "sem total: o participante não vê o rodízio inteiro");
  assert.equal(t.dica, DICA_DO_PARTICIPANTE(2));
  // Mesmo que a máquina marcasse `tira`, quem não é super admin não ganha o botão.
  assert.ok(cartoesDeConta(vista([globalCom(RODIZIO, REGRAS)]), COMUM, NOW).rodizio.every((k) => k.acoes.length === 0 && k.nota === null));
  // Sem conta dele: o Claude Code Global inteiro, com o estado, e a frase de quem cuida.
  const sem = cartoesDeConta(vista([globalCom(RODIZIO.filter((x) => x.sua !== true), { ...REGRAS, suas: 0 })]), COMUM, NOW);
  assert.deepEqual(sem.rodizio.map((k) => [k.tipo, k.iniciais, k.titulo, k.sub, k.selos, k.acoes]), [["global", "CG", "Claude Code Global", "do administrador", [{ texto: "em uso", tom: "ok" }], []]]);
  assert.deepEqual(contagemDasContas(sem), []);
  assert.equal(sem.dica, DICA_DO_PARTICIPANTE(0));
});

test("cartoesDeConta · Claude Code Global sem Compartilhado: as contas do admin pelo número, sem e-mail; as da pessoa embaixo, como reserva", () => {
  const admin = [{ n: 1, estado: "ok", atual: true, sessao: { pct: 10, resets: null } }, { n: 2, estado: "bloqueada", sessao: { pct: 5, resets: null } }];
  const minha = conta({ id: "c-1", rotulo: "Conta 2", email: "eu@exemplo.com" });
  const t = cartoesDeConta(vista([globalCom(admin), minha]), { superAdmin: false, tiraDoRodizio: false, travada: false }, NOW);
  assert.deepEqual(t.rodizio.map((k) => [k.iniciais, k.titulo, k.sub, k.acoes, k.nota]), [["C1", "Conta 1", "admin", [], null], ["C2", "Conta 2", "admin", [], null]]);
  assert.deepEqual(t.rodizio[1].selos, [{ texto: "fora do rodízio", tom: "erro" }]);
  assert.deepEqual([t.rodizio[1].sessao, t.rodizio[1].semanal], [null, null], "conta fora do rodízio não mostra uso");
  assert.match(t.dica, /^Do admin: respondem primeiro/); assert.match(t.dica, /suas contas abaixo/);
  assert.deepEqual(t.proprias.map((k) => [k.tipo, k.id, k.iniciais, k.titulo, k.sub, k.acoes]), [["propria", "c-1", "EU", "eu@exemplo.com", "Conta 2", ["conferir", "desligar", "remover"]]]);
  assert.deepEqual(contagemDasContas(t), ["3 contas", "1 sua", "1 em uso"]);
  // Uma conta só do admin: a frase no singular.
  assert.match(cartoesDeConta(vista([globalCom([admin[0]])]), COMUM, NOW).dica, /^Do admin: responde primeiro/);
  // Intermediário de antes (não conta as contas): o global inteiro, sem número.
  const antigo = cartoesDeConta(vista([globalCom(null)]), COMUM, NOW);
  assert.deepEqual(antigo.rodizio.map((k) => [k.tipo, k.titulo]), [["global", "Claude Code Global"]]);
});

test("cartoesDeConta · contas da pessoa: os botões seguem o estado de cada uma, na ordem de sempre", () => {
  const livre = { superAdmin: false, tiraDoRodizio: false, travada: false };
  const padrao = conta({ id: "padrao", rotulo: "Login padrão", padrao: true, home: null, email: "eu@exemplo.com" });
  const casos = [
    [padrao, ["conferir", "desligar", "sair"]],
    [conta({ logada: false }), ["entrar", "conferir", "desligar", "remover"]],
    [conta({ uso: { ...conta().uso, estado: "bloqueada", motivo: "login vencido" } }), ["entrar", "conferir", "desligar", "remover"]],
    [conta({ uso: { ...conta().uso, estado: "esgotada", ate: SEG + 600 } }), ["usar-agora", "conferir", "desligar", "remover"]],
    [conta({ ativa: false }), ["conferir", "ligar", "remover"]],
  ];
  for (const [c, acoes] of casos) assert.deepEqual(cartoesDeConta(vista([c], "padrao"), livre, NOW).proprias[0].acoes, acoes, c.rotulo);
  // Máquina do produto (travada): "Sair" do login padrão e "Remover" da conta isolada são só do super admin.
  const presa = cartoesDeConta(vista([padrao, conta()], "padrao"), { ...livre, travada: true }, NOW);
  assert.deepEqual(presa.proprias.map((k) => k.acoes), [["conferir", "desligar"], ["conferir", "desligar"]]);
  // Em uso, com as barras e o selo; deslogada, sem uso (era de um login que não existe mais).
  const t = cartoesDeConta(vista([padrao, conta({ logada: false })], "padrao"), livre, NOW);
  assert.deepEqual([t.proprias[0].emUso, t.proprias[0].selos, t.proprias[0].sessao], [true, [{ texto: "em uso", tom: "ok" }], { pct: 42, nivel: null, prazo: "1h20m" }]);
  assert.deepEqual([t.proprias[1].selos, t.proprias[1].sessao, t.proprias[1].semanal], [[{ texto: "não logada", tom: "erro" }], null, null]);
  assert.deepEqual(contagemDasContas(t), ["2 contas", "1 em uso"], "na máquina da pessoa todas são dela: o número de «suas» não aparece");
  assert.equal(t.dica, null);
  // Compartilhado: o login da máquina deslogado não aparece; a conta que está aqui e ainda não foi para o rodízio pede a entrega.
  const comp = cartoesDeConta(vista([globalCom([], REGRAS), { ...padrao, logada: false }, conta(), conta({ id: "c-2", logada: false })]), COMUM, NOW);
  assert.deepEqual(comp.proprias.map((k) => [k.id, k.selos[0].texto, k.selos[0].tom, k.acoes, k.emUso]), [
    ["c-00000001", "ainda fora do rodízio", "aviso", ["por-no-rodizio", "conferir"], false],
    ["c-2", "login não concluído", "aviso", ["entrar-no-rodizio", "conferir"], false],
  ]);
});

test("iniciaisDaConta: duas letras do e-mail; sem e-mail, a inicial e o número do rótulo", () => {
  assert.equal(iniciaisDaConta("ana@exemplo.com", "Conta 2"), "AN");
  assert.equal(iniciaisDaConta("j.silva@exemplo.com", "Conta 2"), "JS");
  assert.equal(iniciaisDaConta("a@exemplo.com", "Conta 2"), "A");
  assert.equal(iniciaisDaConta(null, "Conta 3"), "C3");
  assert.equal(iniciaisDaConta(null, "Conta 12"), "C12");
  assert.equal(iniciaisDaConta(null, "Login padrão"), "LP");
  assert.equal(iniciaisDaConta("...@exemplo.com", "Segunda"), "S");
  assert.equal(iniciaisDaConta(null, "  "), "?");
});

test("explicacoesDoRodizio: só os cartões que valem para a máquina", () => {
  const titulos = (v) => explicacoesDoRodizio(v).map((e) => e.titulo);
  assert.deepEqual(titulos(null), ["Responde a conta com mais folga"]);
  assert.deepEqual(titulos(vista([conta()], "padrao")), ["Responde a conta com mais folga"]);
  assert.deepEqual(titulos(vista([globalCom([])])), ["Responde a conta com mais folga", "Claude Code Global"]);
  assert.deepEqual(titulos(vista([globalCom([], REGRAS)])), ["Responde a conta com mais folga", "Claude Code Global", "Claude Code Compartilhado"]);
  // No Compartilhado o texto não fala de WhatsApp nem de reserva: o app dele não tem um nem outra.
  const comp = JSON.stringify(explicacoesDoRodizio(vista([globalCom([], REGRAS)])));
  assert.doesNotMatch(comp, /WhatsApp|Terminal|reserva/);
  assert.match(JSON.stringify(explicacoesDoRodizio(vista([globalCom([])]))), /reserva/);
  for (const e of explicacoesDoRodizio(vista([globalCom([], REGRAS)]))) assert.ok(["arrow-right-left", "globe", "users-round"].includes(e.icone));
});

test("resumoDasContas: a linha do passo concluído diz quantas contas a pessoa pôs", () => {
  assert.equal(resumoDasContas({ contasExtras: 2, global: true }), "2 contas suas no rodízio");
  assert.equal(resumoDasContas({ contasExtras: 1, global: true }), "1 conta sua no rodízio");
  assert.equal(resumoDasContas({ contasExtras: 1, global: false }), "1 conta além da principal");
  assert.equal(resumoDasContas({ contasExtras: 3, global: false }), "3 contas além da principal");
  for (const n of [0, -1, 1.5, Number.NaN]) assert.equal(resumoDasContas({ contasExtras: n, global: true }), null);
});

test("linhasDoRodizio: as duas janelas vêm prontas para a barra, com o teto de 100% e sem prazo vencido", () => {
  const l = linhasDoRodizio([{ n: 1, estado: "ok", sessao: { pct: 250, resets: SEG - 60 }, semanal: { pct: -4, resets: SEG + 600 } }, { n: 2, estado: "ok" }], NOW);
  assert.deepEqual([l[0].sessao, l[0].semanal], [{ pct: 100, nivel: "bad", prazo: null }, { pct: 0, nivel: null, prazo: "10min" }]);
  assert.deepEqual([l[1].sessao, l[1].semanal], [null, null]);
});

test("ocultar: a chave do cartão, a leitura do guardado e a separação das ocultas", async () => {
  const { chaveDoCartao, lerOcultas, separarOcultas } = await import("../../dist/renderer/lib/contas-claude.js");
  const k = (tipo, n, id) => ({ tipo, n, id, iniciais: "XX", titulo: "x", sub: null, selos: [], emUso: false, sua: false, sessao: null, semanal: null, acoes: [], nota: null });
  assert.equal(chaveDoCartao(k("rodizio", 3, null)), "rodizio:3");
  assert.equal(chaveDoCartao(k("propria", null, "c2")), "propria:c2");
  assert.equal(chaveDoCartao(k("global", null, null)), null, "o Claude Code Global inteiro não se oculta");
  assert.deepEqual([...lerOcultas('["rodizio:3","propria:c2",7,"outra"]')], ["rodizio:3", "propria:c2"]);
  assert.equal(lerOcultas("{lixo").size, 0);
  assert.equal(lerOcultas(null).size, 0);
  const tela = { rodizio: [k("rodizio", 1, null), k("rodizio", 3, null)], dica: null, proprias: [k("propria", null, "c2")], completo: true, compartilhado: true };
  const r = separarOcultas(tela, new Set(["rodizio:3", "propria:c2"]));
  assert.deepEqual(r.tela.rodizio.map((c) => c.n), [1]);
  assert.equal(r.tela.proprias.length, 0);
  assert.deepEqual(r.ocultas.map(chaveDoCartao), ["rodizio:3", "propria:c2"]);
  assert.equal(tela.rodizio.length, 2, "não mexe na tela original (a contagem do topo segue com todas)");
});

test("Conferir tudo: o botão pede o papel de super admin e a marca da máquina; o recado diz quantas contas foram lidas", async () => {
  const COM = { ...REGRAS, confere: true };
  const SUPER_CONFERE = { ...SUPER, confere: true };
  assert.deepEqual(regrasDoRodizio(vista([globalCom(RODIZIO, COM)])), COM);
  for (const ruim of ["sim", 1, null, false]) assert.equal("confere" in regrasDoRodizio(vista([globalCom(RODIZIO, { ...REGRAS, confere: ruim })])), false, "só `true` liga");
  // As duas coisas juntas, como o "Remover": o papel na conta e a marca que a máquina manda.
  assert.equal(cartoesDeConta(vista([globalCom(RODIZIO, COM)]), SUPER_CONFERE, NOW).confereTudo, true);
  assert.equal(cartoesDeConta(vista([globalCom(RODIZIO, REGRAS)]), SUPER_CONFERE, NOW).confereTudo, false, "máquina de antes (sem a marca): sem botão");
  assert.equal(cartoesDeConta(vista([globalCom(RODIZIO, COM)]), SUPER, NOW).confereTudo, false, "sem o papel de super admin");
  assert.equal(cartoesDeConta(vista([globalCom(RODIZIO, COM)]), { ...COMUM, confere: false }, NOW).confereTudo, false, "participante");
  assert.equal(cartoesDeConta(vista([conta({ id: "padrao", padrao: true })], "padrao"), SUPER_CONFERE, NOW).confereTudo, false, "máquina sem o Claude Code Global");
  // O "Ocultar" não leva o botão embora: a vista filtrada guarda a marca.
  const { separarOcultas } = await import("../../dist/renderer/lib/contas-claude.js");
  assert.equal(separarOcultas(cartoesDeConta(vista([globalCom(RODIZIO, COM)]), SUPER_CONFERE, NOW), new Set(["rodizio:2"])).tela.confereTudo, true);
  // A tela e o main usam a mesma regra de papel.
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const { confereContasDoRodizio, SO_SUPER_CONFERE_CONTAS } = require("../../dist/shared/conta-claude-trava.js");
  assert.deepEqual(["super", "admin", null, undefined].map((p) => confereContasDoRodizio(p)), [true, false, false, false]);
  assert.match(SO_SUPER_CONFERE_CONTAS, /super admin/);
  // O recado.
  assert.deepEqual(textoDaConferencia({ ok: true, conferidas: 10, falhas: 0, contas: null }), { ok: true, text: "✓ Limites atualizados: 10 contas." });
  assert.deepEqual(textoDaConferencia({ ok: true, conferidas: 1, falhas: 0, contas: null }), { ok: true, text: "✓ Limites atualizados: 1 conta." });
  assert.deepEqual(textoDaConferencia({ ok: true, conferidas: 9, falhas: 1, contas: null }), { ok: true, text: "✓ Limites atualizados em 9 de 10 contas; 1 não respondeu e ficou como estava." });
  assert.deepEqual(textoDaConferencia({ ok: true, conferidas: 7, falhas: 3, contas: null }), { ok: true, text: "✓ Limites atualizados em 7 de 10 contas; 3 não responderam e ficaram como estavam." });
  assert.deepEqual(textoDaConferencia({ ok: true, conferidas: 0, falhas: 4, contas: null }), { ok: false, text: "✗ Nenhuma conta respondeu agora (4 contas): os limites ficaram como estavam." });
  assert.deepEqual(textoDaConferencia({ ok: true, conferidas: 0, falhas: 0, contas: null }), { ok: false, text: "✗ Nenhuma conta com login para conferir." });
  assert.deepEqual(textoDaConferencia({ ok: false, codigo: "cedo", mensagem: "as contas acabaram de ser conferidas; tente de novo em 12 s", contas: null }), { ok: false, text: "✗ Os limites não foram conferidos: as contas acabaram de ser conferidas; tente de novo em 12 s." });
  // O que a máquina respondeu ao pedido, sem confiar no corpo.
  const { conferenciaDaResposta } = require("../../dist/main/maquina/contas-entrega-core.js");
  const relidas = { contas: [], limiares: { sessao: 90, semanal: 95 }, atual: null, proximaEm: null };
  assert.deepEqual(conferenciaDaResposta(null, relidas), { ok: false, codigo: "sem-resposta", mensagem: "a máquina não respondeu; tente de novo", contas: relidas });
  const veio = { contas: [{ id: "global" }], limiares: { sessao: 90, semanal: 95 }, atual: "global", proximaEm: null, conferido: { conferidas: 9, falhas: 1 } };
  assert.deepEqual(conferenciaDaResposta({ status: 200, corpo: veio }, null), { ok: true, conferidas: 9, falhas: 1, contas: veio });
  assert.deepEqual(conferenciaDaResposta({ status: 200, corpo: { conferido: { conferidas: "9", falhas: -2 } } }, relidas), { ok: true, conferidas: 0, falhas: 0, contas: relidas }, "contagem fora da régua vira zero; sem a lista, vale a relida");
  assert.deepEqual(conferenciaDaResposta({ status: 403, corpo: { error: { message: "só um super admin confere as contas do rodízio desta máquina", code: "so_super" } } }, relidas), { ok: false, codigo: "so_super", mensagem: "só um super admin confere as contas do rodízio desta máquina", contas: relidas });
  assert.deepEqual(conferenciaDaResposta({ status: 404, corpo: { error: { message: "conta inválida" } } }, null), { ok: false, codigo: "backend-antigo", mensagem: "o backend desta máquina ainda não confere todas as contas de uma vez (atualize o backend no seletor)", contas: null });
  assert.deepEqual(conferenciaDaResposta({ status: 500, corpo: { error: { message: "<b>x</b>", code: "CÓDIGO RUIM" } } }, null), { ok: false, codigo: "erro", mensagem: "a máquina respondeu 500", contas: null });
});
