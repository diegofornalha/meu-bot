import { test } from "node:test";
import assert from "node:assert/strict";
import { LOGIN_PENDENTE_NAO_PAROU, botaoDeAdicionar, AVISO_DO_RODIZIO, DICA_DO_PARTICIPANTE, DICA_SUPER_TIRA, rodizioParaQuem, avisoContaExigidaNoChat, avisoLimiteNoChat, avisoSemConta, classeDoRecado, estadoTexto, faltaAContaPropria, linhasDoRodizio, nomeConta, regrasDoRodizio, sairEConferir, situacaoNoRodizio, textoDaEntrega, textoDaRetirada, usoTexto } from "../../dist/renderer/lib/contas-claude.js";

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
  assert.match(situacaoNoRodizio(r({ exige: true, suas: 2 }), NOW).text, /^2 contas suas estão no rodízio/);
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
