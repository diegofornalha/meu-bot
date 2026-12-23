// Acesso à máquina compartilhada (src/acesso-core.ts): quem tem direito, o que o app lê e o que o provisionador faz.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARENCIA_MS, CORTESIA_AO_PAGAR_DIAS, MAQUINAS_DE_ACESSO, aplicarResultado, cortesiaAoPagar, chavePublica, concessaoVale, conexaoDe, estadoParaOApp, maquinaDeAcesso, regraDoRodizio, tarefaDoAcesso, temDireito, validaResultado } from "../dist/acesso-core.js";

const M = "meu-box-compartilhado", CCC = "meu-bot-compartilhado";
const corpo = (n) => Buffer.concat([Buffer.from([0, 0, 0, 11]), Buffer.from("ssh-ed25519"), Buffer.from([0, 0, 0, 32]), Buffer.alloc(32, n)]).toString("base64");
const CHAVE = `ssh-ed25519 ${corpo(7)}`, HOST = `ssh-ed25519 ${corpo(9)}`;
const DEV = "0b0f6c1e-6d1f-4b7e-9c55-0d6a3f1c2e11";
const pedido = { estado: "pedido", usuario: null, endereco: null, porta: null, portaBackend: null, chaveHost: null, semDireitoDesde: null };
const pronto = { estado: "pronto", usuario: "box-7", endereco: "vps.exemplo.com", porta: 22, portaBackend: 8087, chaveHost: HOST, semDireitoDesde: null };

test("chave pública: só ssh-ed25519 de verdade, devolvida sem o comentário", () => {
  assert.equal(chavePublica(CHAVE), CHAVE);
  assert.equal(chavePublica(`${CHAVE} meu-bot-compartilhado`), CHAVE, "o comentário sai");
  assert.equal(chavePublica(`  ${CHAVE}\n`), CHAVE);
  const rsa = `ssh-rsa ${"A".repeat(372)}`;
  for (const ruim of [null, 7, "", rsa, `ssh-ed25519 ${"A".repeat(68)}`, `ssh-ed25519 ${corpo(7).slice(0, 60)}`, `restrict ${CHAVE}`, `command="x" ${CHAVE}`, `${CHAVE}\nssh-ed25519 ${corpo(8)}`, `${CHAVE} com espaço no comentário`, `ssh-ed25519 ${corpo(7)}==`, `${CHAVE} ${"a".repeat(300)}`]) assert.equal(chavePublica(ruim), null, String(ruim).slice(0, 40));
});

test("máquina: só as que este fluxo conhece, pelo alias da ficha", () => {
  assert.equal(maquinaDeAcesso(M), M);
  assert.equal(MAQUINAS_DE_ACESSO[M].addon, CCC);
  for (const ruim of [null, "", "local", "meu-box-1", "toString", "__proto__", 3]) assert.equal(maquinaDeAcesso(ruim), null, String(ruim));
});

test("direito: super admin, ou quem tem o add-on; igual no staging e na produção", () => {
  const d = (canal, papel, produtos) => temDireito({ canal, papel, produtos, maquina: M });
  for (const canal of ["staging", "producao"]) {
    assert.equal(d(canal, "super", []), true, `${canal}: super admin`);
    assert.equal(d(canal, null, [CCC]), true, `${canal}: pagou (ou cortesia): entra`);
    assert.equal(d(canal, "admin", [CCC]), true, `${canal}: admin com o add-on`);
    assert.equal(d(canal, "admin", []), false, `${canal}: ser admin não basta`);
    assert.equal(d(canal, null, ["meu-bot-finance"]), false);
    assert.equal(d(canal, null, []), false);
  }
  assert.equal(temDireito({ canal: "producao", papel: "super", produtos: [CCC], maquina: "outra" }), false);
});

test("o que o app lê: do pedido ao pronto, por computador", () => {
  const e = (o) => estadoParaOApp({ canal: "producao", direito: true, acesso: null, chaveDesteDevice: null, ...o });
  assert.deepEqual(e({ direito: false }), { estado: "sem-addon" });
  assert.deepEqual(e({ canal: "staging", direito: false }), { estado: "sem-addon" }, "no staging também falta o add-on");
  assert.deepEqual(e({ canal: "staging", direito: false, acesso: pedido, chaveDesteDevice: { aplicada: false } }), { estado: "sem-addon" }, "pediu e não tem direito: continua faltando o direito");
  assert.deepEqual(e({}), { estado: "sem-pedido" });
  assert.deepEqual(e({ acesso: pedido }), { estado: "sem-pedido" }, "outro computador da conta pediu; este ainda não");
  assert.deepEqual(e({ acesso: pedido, chaveDesteDevice: { aplicada: false } }), { estado: "aguardando" });
  assert.deepEqual(e({ acesso: { ...pedido, estado: "sem-vaga" }, chaveDesteDevice: { aplicada: false } }), { estado: "sem-vaga" });
  assert.deepEqual(e({ acesso: pronto, chaveDesteDevice: { aplicada: false } }), { estado: "aguardando" }, "o usuário existe, mas a chave deste computador ainda não foi gravada");
  assert.deepEqual(e({ acesso: pronto, chaveDesteDevice: { aplicada: true } }), { estado: "pronto", endereco: "vps.exemplo.com", porta: 22, usuario: "box-7", chaveHost: HOST, portaBackend: 8087 });
  assert.deepEqual(e({ acesso: { ...pronto, portaBackend: null }, chaveDesteDevice: { aplicada: true } }), { estado: "aguardando" }, "dado faltando não vira pronto");
  // Perdeu o direito com o usuário pronto: a carência deixa entrar; suspenso, não.
  assert.equal(e({ direito: false, acesso: pronto, chaveDesteDevice: { aplicada: true } }).estado, "pronto");
  assert.deepEqual(e({ direito: false, acesso: { ...pronto, estado: "suspenso" }, chaveDesteDevice: { aplicada: false } }), { estado: "suspenso" });
  assert.deepEqual(e({ direito: true, acesso: { ...pronto, estado: "suspenso" }, chaveDesteDevice: { aplicada: false } }), { estado: "aguardando" }, "pagou de novo: espera reativar");
  assert.equal(conexaoDe(pedido), null);
});

test("o que o provisionador faz: criar, gravar chaves, suspender depois da carência, reativar", () => {
  const AGORA = Date.parse("2026-12-09T12:00:00.000Z");
  const t = (o) => tarefaDoAcesso({ direito: true, acesso: pedido, chaves: [{ aplicada: false }], agoraMs: AGORA, ...o });
  assert.equal(t({}).acao, "criar");
  assert.equal(t({ acesso: { ...pedido, estado: "sem-vaga" } }).acao, "criar", "máquina cheia: tenta de novo");
  assert.equal(t({ chaves: [] }).acao, null, "sem chave não há o que criar");
  assert.equal(t({ direito: false }).acao, null, "sem direito e sem usuário: nada");
  assert.equal(t({ acesso: pronto, chaves: [{ aplicada: true }] }).acao, null);
  assert.equal(t({ acesso: pronto, chaves: [{ aplicada: true }, { aplicada: false }] }).acao, "chaves", "computador novo da mesma conta");
  // Perdeu o direito: marca o começo da carência, espera, e só então suspende.
  assert.deepEqual(t({ direito: false, acesso: pronto, chaves: [{ aplicada: true }] }), { acao: null, marcarSemDireito: true, limparSemDireito: false });
  const desde = (ms) => ({ ...pronto, semDireitoDesde: new Date(AGORA - ms).toISOString() });
  assert.equal(t({ direito: false, acesso: desde(CARENCIA_MS - 1000) }).acao, null, "dentro da carência");
  assert.equal(t({ direito: false, acesso: desde(CARENCIA_MS) }).acao, "suspender");
  assert.equal(t({ direito: false, acesso: desde(1000), carenciaMs: 0 }).acao, "suspender", "conta apagada: sem carência");
  // O direito voltou dentro da carência: a marca sai e nada acontece.
  assert.deepEqual(t({ acesso: desde(1000), chaves: [{ aplicada: true }] }), { acao: null, marcarSemDireito: false, limparSemDireito: true });
  assert.equal(t({ acesso: { ...pronto, estado: "suspenso" } }).acao, "reativar");
  assert.equal(t({ direito: false, acesso: { ...pronto, estado: "suspenso" } }).acao, null);
});

test("resultado do provisionador: formato estrito, e só o que cabe no estado", () => {
  const ok = { resultado: "pronto", usuario: "box-7", endereco: "vps.exemplo.com", porta: 22, portaBackend: 8087, chaveHost: `${HOST} root@vps`, chaves: [{ device: DEV, chave: CHAVE }] };
  assert.deepEqual(validaResultado(ok), { ...ok, chaveHost: HOST });
  assert.deepEqual(validaResultado({ resultado: "chaves", chaves: [{ device: DEV, chave: CHAVE }] }), { resultado: "chaves", chaves: [{ device: DEV, chave: CHAVE }] });
  assert.deepEqual(validaResultado({ resultado: "sem-vaga" }), { resultado: "sem-vaga" });
  assert.deepEqual(validaResultado({ resultado: "suspenso", usuario: "root" }), { resultado: "suspenso" });
  assert.deepEqual(validaResultado({ resultado: "erro", motivo: "useradd\nfalhou" }), { resultado: "erro", motivo: "useradd falhou" });
  for (const ruim of [null, [], "x", {}, { resultado: "apagar" }, { ...ok, usuario: "root" }, { ...ok, usuario: "box-7; rm -rf /" }, { ...ok, endereco: "-oProxyCommand=x" }, { ...ok, endereco: "a b" }, { ...ok, porta: 0 }, { ...ok, porta: "22" }, { ...ok, portaBackend: 70000 }, { ...ok, chaveHost: "ssh-rsa AAAA" }, { ...ok, chaves: "todas" }, { ...ok, chaves: [{ device: "x", chave: CHAVE }] }, { ...ok, chaves: [{ device: DEV, chave: "ssh-rsa AAAA" }] }, { ...ok, chaves: Array.from({ length: 6 }, () => ({ device: DEV, chave: CHAVE })) }]) assert.ok("erro" in validaResultado(ruim), JSON.stringify(ruim).slice(0, 80));

  const r = validaResultado(ok);
  assert.deepEqual(aplicarResultado(pedido, r), { estado: "pronto" });
  assert.deepEqual(aplicarResultado(pronto, r), { estado: "pronto" }, "repetir o mesmo aviso é aceito");
  assert.deepEqual(aplicarResultado({ ...pronto, estado: "suspenso" }, r), { estado: "pronto" }, "reativou");
  assert.match(aplicarResultado({ ...pronto, usuario: "box-3" }, r).erro, /já é do usuário box-3/, "o usuário de um acesso não troca");
  assert.deepEqual(aplicarResultado(pedido, { resultado: "sem-vaga" }), { estado: "sem-vaga" });
  assert.ok("erro" in aplicarResultado(pronto, { resultado: "sem-vaga" }));
  assert.deepEqual(aplicarResultado(pronto, { resultado: "suspenso" }), { estado: "suspenso" });
  assert.ok("erro" in aplicarResultado(pedido, { resultado: "suspenso" }));
  assert.ok("erro" in aplicarResultado(pedido, { resultado: "chaves", chaves: [] }));
  assert.deepEqual(aplicarResultado(pedido, { resultado: "erro", motivo: "x" }), { estado: "pedido" }, "o erro não muda o estado: o pedido continua na fila");
});

test("cortesia ao pagar: 3 dias na primeira cobrança do add-on da máquina compartilhada, e só nela", () => {
  const agoraMs = Date.parse("2026-12-23T12:00:00.000Z"), em = (dias) => new Date(agoraMs + dias * 86400000).toISOString();
  const cort = (fim, extra = {}) => ({ tipo: "addon", produto: CCC, fim, encerradaEm: null, ...extra });
  assert.equal(CORTESIA_AO_PAGAR_DIAS, 3);
  assert.deepEqual(cortesiaAoPagar({ produto: CCC, primeira: true, agoraMs, cortesias: [] }), { fim: "2026-12-26T12:00:00.000Z" });
  assert.equal(cortesiaAoPagar({ produto: CCC, primeira: false, agoraMs, cortesias: [] }), null, "renovação não dá outra");
  for (const produto of ["meu-bot-finance", "meu-bot-modelo-avancado", "extra-maquina"]) assert.equal(cortesiaAoPagar({ produto, primeira: true, agoraMs, cortesias: [] }), null, `${produto} não é o add-on de uma máquina compartilhada`);
  assert.equal(cortesiaAoPagar({ produto: CCC, primeira: true, agoraMs, cortesias: [cort(em(30))] }), null, "quem já tem cortesia até mais longe não ganha outra por cima");
  assert.equal(cortesiaAoPagar({ produto: CCC, primeira: true, agoraMs, cortesias: [cort(em(3))] }), null, "até o mesmo dia também não");
  assert.deepEqual(cortesiaAoPagar({ produto: CCC, primeira: true, agoraMs, cortesias: [cort(em(1))] }), { fim: em(3) }, "cortesia que acaba antes dos 3 dias é coberta pela nova");
  // O que não vale não segura a cortesia nova: encerrada, de outro add-on, de outro tipo.
  for (const c of [cort(em(30), { encerradaEm: em(-1) }), cort(em(30), { produto: "meu-bot-finance" }), cort(em(30), { tipo: "pro", produto: null })]) assert.deepEqual(cortesiaAoPagar({ produto: CCC, primeira: true, agoraMs, cortesias: [c] }), { fim: em(3) });
});

test("regra do rodízio: cortesia válida dispensa até o prazo; o super admin nunca é exigido e tira contas; os demais são exigidos e não tiram", () => {
  const agoraMs = Date.parse("2026-12-12T12:00:00.000Z");
  assert.deepEqual(regraDoRodizio({ superAdmin: false, cortesiaAte: null, agoraMs }), { exige: true, cortesiaAte: null }, "pagante: os dois pré-requisitos");
  assert.deepEqual(regraDoRodizio({ superAdmin: false, cortesiaAte: "2026-12-18", agoraMs }), { exige: false, cortesiaAte: "2026-12-18T00:00:00.000Z" });
  assert.deepEqual(regraDoRodizio({ superAdmin: false, cortesiaAte: "2026-12-12T11:59:59.000Z", agoraMs }), { exige: true, cortesiaAte: null }, "acabou o prazo");
  assert.deepEqual(regraDoRodizio({ superAdmin: false, cortesiaAte: "amanhã", agoraMs }), { exige: true, cortesiaAte: null }, "data que não se lê não dispensa");
  assert.deepEqual(regraDoRodizio({ superAdmin: true, cortesiaAte: null, agoraMs }), { exige: false, cortesiaAte: null, tiraContas: true });
  assert.deepEqual(regraDoRodizio({ superAdmin: true, cortesiaAte: "2026-12-18", agoraMs }), { exige: false, cortesiaAte: null, tiraContas: true }, "a cortesia de um super admin não muda nada");
  for (const cortesiaAte of [null, "2026-12-18", "2026-12-12T11:59:59.000Z"]) assert.equal("tiraContas" in regraDoRodizio({ superAdmin: false, cortesiaAte, agoraMs }), false, "pagante ou por cortesia: o campo nem vai");
});

test("regra do rodízio: o modelo mais avançado só vai quando quem chama diz se a conta o tem; o super admin sempre tem", () => {
  const agoraMs = Date.parse("2026-12-17T12:00:00.000Z");
  for (const modeloAvancado of [undefined, null]) for (const superAdmin of [true, false]) assert.equal("modeloAvancado" in regraDoRodizio({ superAdmin, cortesiaAte: null, agoraMs, modeloAvancado }), false, "adicional fora do catálogo: o campo não vai");
  assert.deepEqual(regraDoRodizio({ superAdmin: false, cortesiaAte: null, agoraMs, modeloAvancado: false }), { exige: true, cortesiaAte: null, modeloAvancado: false });
  assert.deepEqual(regraDoRodizio({ superAdmin: false, cortesiaAte: null, agoraMs, modeloAvancado: true }), { exige: true, cortesiaAte: null, modeloAvancado: true });
  assert.deepEqual(regraDoRodizio({ superAdmin: false, cortesiaAte: "2026-12-18", agoraMs, modeloAvancado: false }), { exige: false, cortesiaAte: "2026-12-18T00:00:00.000Z", modeloAvancado: false }, "a cortesia do Compartilhado não dá o modelo");
  assert.deepEqual(regraDoRodizio({ superAdmin: true, cortesiaAte: null, agoraMs, modeloAvancado: false }), { exige: false, cortesiaAte: null, tiraContas: true, modeloAvancado: true });
});

test("o adicional do modelo é da máquina do Compartilhado, e os catálogos batem", async () => {
  const { ADICIONAIS, baseDoAdicional } = await import("../dist/pagamento-core.js");
  const { FICHAS, itensDoMarketplace } = await import("../dist/marketplace-core.js");
  const m = MAQUINAS_DE_ACESSO[M];
  assert.equal(m.modeloAvancado, "meu-bot-modelo-avancado");
  assert.deepEqual(ADICIONAIS[m.modeloAvancado], { base: m.addon }, "o adicional da máquina é adicional do add-on que dá acesso a ela");
  assert.equal(baseDoAdicional(m.modeloAvancado), CCC);
  for (const p of [null, CCC, "meu-bot-finance", "extra-device", "toString"]) assert.equal(baseDoAdicional(p), null);
  for (const [nome, a] of Object.entries(ADICIONAIS)) { assert.equal(FICHAS[nome]?.tipo, "app", `${nome}: ficha de app`); assert.equal(FICHAS[a.base]?.tipo, "app", `${nome}: a base tem ficha`); }
  const itens = itensDoMarketplace({ precoPro: 9700, addons: [{ nome: CCC, produto: "prod_x", centavos: 24900, rotulo: "Claude Code Compartilhado" }, { nome: m.modeloAvancado, produto: "prod_y", centavos: 9700, rotulo: "Modelo mais avançado" }], extras: [] });
  assert.deepEqual(itens.find((i) => i.id === m.modeloAvancado).adicionalDe, { id: CCC, nome: "Claude Code Compartilhado" });
  assert.equal("adicionalDe" in itens.find((i) => i.id === CCC), false);
});

test("concessão do admin: vale com a licença em dia; vencida, com prazo passado ou teste acabado, não", () => {
  const agoraMs = Date.parse("2026-12-17T12:00:00.000Z"), ontem = "2026-12-16T12:00:00.000Z", amanha = "2026-12-18T12:00:00.000Z";
  assert.equal(concessaoVale({ status: "free", expiresAt: null, trialEnd: null }, agoraMs), true);
  assert.equal(concessaoVale({ status: "active", expiresAt: amanha, trialEnd: null }, agoraMs), true);
  assert.equal(concessaoVale({ status: "active", expiresAt: ontem, trialEnd: null }, agoraMs), false);
  assert.equal(concessaoVale({ status: "expired", expiresAt: null, trialEnd: null }, agoraMs), false);
  assert.equal(concessaoVale({ status: "trialing", expiresAt: null, trialEnd: ontem }, agoraMs), false);
  assert.equal(concessaoVale({ status: "trialing", expiresAt: null, trialEnd: amanha }, agoraMs), true);
  assert.equal(concessaoVale({ status: "active", expiresAt: "sem data", trialEnd: null }, agoraMs), true, "data que não se lê não derruba (a regra de contasPorAddon)");
});
