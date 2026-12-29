// A cortesia paga no D1: o pedido que nasce em /cortesia (tabela `cortesia_paga_pedidos`, migração 0033) e a compra que
// o webhook recebeu (tabela `cortesias_pagas`, migração 0032), aplicada na conta do e-mail do pedido, na hora ou no
// primeiro login. As regras estão em cortesia-paga-core.ts.
import type { ContaLinha } from "./tipos.js";
import type { OfertaAddon } from "./pagamento-core.js";
import { AVISO_POR, enderecoDeAssinar, momentoDoAviso, recadoDoAviso } from "./cortesia-paga-aviso-core.js";
import { auditar, contaPorEmail, gravarCortesia } from "./db.js";
import { uuid } from "./sessao-core.js";
import { CORTESIA_PAGA_ESPERA_DIAS, CORTESIA_PAGA_POR, cortesiaPagaEntra, cortesiaPagaRecusa, emailMascarado, fimDaCortesiaPaga, motivoDaCortesiaPaga, nomeDoAddonDaOferta, type CompraDeCortesia, type OfertaCortesiaPaga } from "./cortesia-paga-core.js";

const esperaDesde = (agora: string): string => new Date(Date.parse(agora) - CORTESIA_PAGA_ESPERA_DIAS * 24 * 60 * 60 * 1000).toISOString();

/** Abre o pedido de uma pessoa: o `ref` é o externalId do checkout que vai ser criado para ela. */
export async function abrirPedidoDeCortesia(db: D1Database, p: { ref: string; email: string; produto: string; agora: string }): Promise<void> {
  await db.prepare("INSERT INTO cortesia_paga_pedidos (ref, email, produto, checkout_id, criado_em) VALUES (?1, ?2, ?3, NULL, ?4)").bind(p.ref, p.email, p.produto, p.agora).run();
}
/** Guarda o `bill_…` que a AbacatePay devolveu para o pedido. */
export async function ligarCheckoutDoPedido(db: D1Database, ref: string, checkoutId: string | null): Promise<void> {
  await db.prepare("UPDATE cortesia_paga_pedidos SET checkout_id = ?2 WHERE ref = ?1").bind(ref, checkoutId).run();
}
/** O checkout não abriu: o pedido sai, para a tabela não juntar linhas de quem nunca chegou a poder pagar. */
export async function desfazerPedidoDeCortesia(db: D1Database, ref: string): Promise<void> {
  await db.prepare("DELETE FROM cortesia_paga_pedidos WHERE ref = ?1 AND checkout_id IS NULL").bind(ref).run();
}
/** O pedido com este externalId (o e-mail digitado e o add-on da oferta); null = não é um pedido de /cortesia. */
export async function pedidoDeCortesia(db: D1Database, ref: string): Promise<{ email: string; produto: string } | null> {
  return await db.prepare("SELECT email, produto FROM cortesia_paga_pedidos WHERE ref = ?1").bind(ref).first<{ email: string; produto: string }>();
}
/**
 * Antes de criar o checkout: por que este e-mail não pode comprar a oferta (`cortesiaPagaRecusa`); null = pode. Olha
 * as compras já aplicadas (do e-mail ou da conta dele), as pagas que ainda esperam o primeiro login e o add-on pago.
 */
export async function recusaDaCortesiaPaga(db: D1Database, email: string, oferta: OfertaCortesiaPaga, agora: string): Promise<string | null> {
  const conta = await contaPorEmail(db, email);
  const [usadas, esperando, pago] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS n FROM cortesias_pagas WHERE (email = ?1 OR conta_id = ?2) AND produto = ?3 AND estado = 'aplicada'").bind(email, conta?.id ?? "", oferta.addon).first<{ n: number }>(),
    db.prepare("SELECT COUNT(*) AS n FROM cortesias_pagas WHERE email = ?1 AND produto = ?2 AND estado = 'pendente' AND paga_em > ?3").bind(email, oferta.addon, esperaDesde(agora)).first<{ n: number }>(),
    conta === null ? null : db.prepare("SELECT 1 AS x FROM addons_pagos WHERE conta_id = ?1 AND produto = ?2 AND expires_at > ?3").bind(conta.id, oferta.addon, agora).first(),
  ]);
  return cortesiaPagaRecusa({ jaAplicadas: usadas?.n ?? 0, esperando: esperando?.n ?? 0, addonPagoValendo: pago !== null }, oferta.dias, nomeDoAddonDaOferta(oferta.addon));
}

interface CompraLinha { id: string; email: string; produto: string; dias: number; valor_centavos: number; checkout_id: string | null }

/**
 * Aplica uma compra pendente na conta: grava a cortesia do add-on (os dias contam de agora) e marca a compra como
 * aplicada. A compra é reservada antes (pendente → aplicada), para o webhook e o login não a aplicarem duas vezes; se
 * a cortesia não gravar, a reserva volta e o erro sobe. Compra que não entra sozinha (`cortesiaPagaEntra`) vira pedido
 * de revisão na conta. Devolve uma linha curta para o resultado do webhook e a auditoria.
 */
async function aplicarNaConta(db: D1Database, conta: ContaLinha, c: CompraLinha, quem: string, agora: string): Promise<string> {
  const [usadas, pago] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS n FROM cortesias_pagas WHERE (conta_id = ?1 OR email = ?2) AND produto = ?3 AND estado = 'aplicada'").bind(conta.id, c.email, c.produto).first<{ n: number }>(),
    db.prepare("SELECT 1 AS x FROM addons_pagos WHERE conta_id = ?1 AND produto = ?2 AND expires_at > ?3").bind(conta.id, c.produto, agora).first(),
  ]);
  const entra = cortesiaPagaEntra({ jaAplicadas: usadas?.n ?? 0, addonPagoValendo: pago !== null });
  if (!entra.entra) {
    const r = await db.prepare("UPDATE cortesias_pagas SET estado = 'revisar', conta_id = ?2, resolvida_em = ?3, detalhe = ?4 WHERE id = ?1 AND estado = 'pendente'").bind(c.id, conta.id, agora, entra.motivo).run();
    if ((r.meta.changes ?? 0) === 0) return "cortesia paga já resolvida";
    const detalhe = `cortesia paga de ${c.produto} (${c.valor_centavos} centavos${c.checkout_id !== null ? `, ${c.checkout_id}` : ""}): ${entra.motivo}`;
    await db.prepare("INSERT INTO pedidos (id, conta_id, tipo, detalhe, maquina_id, criado_em) VALUES (?1, ?2, 'pagamento.revisar', ?3, NULL, ?4)").bind(uuid(), conta.id, detalhe.slice(0, 200), agora).run();
    await auditar(db, quem, "pagamento.revisar", conta.id, detalhe.slice(0, 500), agora);
    return `revisar: ${entra.motivo}`;
  }
  const reserva = await db.prepare("UPDATE cortesias_pagas SET estado = 'aplicada', conta_id = ?2, resolvida_em = ?3 WHERE id = ?1 AND estado = 'pendente'").bind(c.id, conta.id, agora).run();
  if ((reserva.meta.changes ?? 0) === 0) return "cortesia paga já resolvida";
  const fim = fimDaCortesiaPaga(Date.parse(agora), c.dias), motivo = motivoDaCortesiaPaga(c.dias, c.valor_centavos, c.checkout_id);
  try {
    const cortesia = await gravarCortesia(db, conta.id, { tipo: "addon", produto: c.produto, orgId: null, quantidade: 1, fim, motivo }, CORTESIA_PAGA_POR, agora);
    await db.prepare("UPDATE cortesias_pagas SET cortesia_id = ?2 WHERE id = ?1").bind(c.id, cortesia.id).run();
  } catch (e) {
    await db.prepare("UPDATE cortesias_pagas SET estado = 'pendente', conta_id = NULL, resolvida_em = NULL WHERE id = ?1 AND cortesia_id IS NULL").bind(c.id).run().catch(() => undefined);
    throw e;
  }
  await auditar(db, quem, "cortesia.dada", conta.id, `addon ${c.produto} até ${fim.slice(0, 10)} · ${motivo}`.slice(0, 500), agora);
  return `cortesia de ${c.dias} dias de ${c.produto} até ${fim}`;
}

/**
 * O webhook recebeu a compra da oferta (`compraDeCortesia` já disse que é): registra uma vez (o id do evento é o mesmo
 * em toda retentativa) e, com a conta do e-mail já existindo, aplica na hora. Sem conta, a compra fica pendente e a
 * auditoria guarda o e-mail, para o admin achar quem pagou com um e-mail diferente do da conta. Devolve o resultado.
 */
export async function receberCortesiaPaga(db: D1Database, p: { eventoId: string; compra: Exclude<CompraDeCortesia, { acao: "ignorar" }>; oferta: OfertaCortesiaPaga; checkoutId: string | null; cliente: string | null; quem: string; agora: string }): Promise<string> {
  const { compra, oferta, agora } = p;
  const email = compra.email ?? "";
  const linha: CompraLinha = { id: p.eventoId, email, produto: oferta.addon, dias: oferta.dias, valor_centavos: compra.valor, checkout_id: p.checkoutId };
  const novo = await db.prepare("INSERT OR IGNORE INTO cortesias_pagas (id, email, produto, dias, valor_centavos, checkout_id, cliente, paga_em, estado, resolvida_em, detalhe) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)")
    .bind(linha.id, email, linha.produto, linha.dias, linha.valor_centavos, linha.checkout_id, p.cliente, agora, compra.acao === "revisar" ? "revisar" : "pendente", compra.acao === "revisar" ? agora : null, compra.acao === "revisar" ? compra.motivo : null).run();
  // Evento que falhou no meio e voltou: a linha já existe, e a aplicação abaixo só anda se ela ainda estiver pendente.
  if (compra.acao === "revisar") {
    if ((novo.meta.changes ?? 0) === 0) return `revisar: ${compra.motivo}`;
    // Com a conta do e-mail existindo, a revisão vira pedido nela (console › Suporte), como a compra repetida; sem
    // conta (ou sem e-mail), fica só na auditoria, que guarda o e-mail do pagamento.
    const dona = email === "" ? null : await contaPorEmail(db, email);
    const detalhe = `${compra.motivo} · ${email === "" ? "sem e-mail" : email}${p.checkoutId !== null ? ` · ${p.checkoutId}` : ""}`;
    if (dona !== null) {
      await db.prepare("UPDATE cortesias_pagas SET conta_id = ?2 WHERE id = ?1").bind(linha.id, dona.id).run();
      await db.prepare("INSERT INTO pedidos (id, conta_id, tipo, detalhe, maquina_id, criado_em) VALUES (?1, ?2, 'pagamento.revisar', ?3, NULL, ?4)").bind(uuid(), dona.id, `${compra.motivo} · ${oferta.addon}${p.checkoutId !== null ? ` · ${p.checkoutId}` : ""}`.slice(0, 200), agora).run();
    }
    await auditar(db, p.quem, "pagamento.revisar", dona?.id ?? null, detalhe.slice(0, 500), agora);
    return `revisar: ${compra.motivo}`;
  }
  const conta = await contaPorEmail(db, email);
  if (conta === null) {
    if ((novo.meta.changes ?? 0) > 0) await auditar(db, p.quem, "cortesia-paga.pendente", null, `${email} · ${oferta.addon} por ${oferta.dias} dias · espera o primeiro login${p.checkoutId !== null ? ` · ${p.checkoutId}` : ""}`.slice(0, 500), agora);
    return `cortesia paga de ${emailMascarado(email)} esperando o primeiro login`;
  }
  return aplicarNaConta(db, conta, linha, p.quem, agora);
}

/**
 * No login: as compras pagas com o e-mail desta conta que ainda esperavam por ela (até CORTESIA_PAGA_ESPERA_DIAS dias)
 * entram agora, a mais antiga primeiro. Devolve quantas foram resolvidas (a segunda em diante vai para revisão).
 */
export async function aplicarCortesiasPagasPendentes(db: D1Database, conta: ContaLinha, agora: string): Promise<number> {
  const desde = esperaDesde(agora);
  const pendentes = (await db.prepare("SELECT id, email, produto, dias, valor_centavos, checkout_id FROM cortesias_pagas WHERE email = ?1 AND estado = 'pendente' AND paga_em > ?2 ORDER BY paga_em LIMIT 10").bind(conta.email.trim().toLowerCase(), desde).all<CompraLinha>()).results;
  for (const c of pendentes) await aplicarNaConta(db, conta, c, CORTESIA_PAGA_POR, agora);
  return pendentes.length;
}

/**
 * Os avisos do fim da cortesia paga desta conta (cortesia-paga-aviso-core.ts), criados quando o app dela busca os
 * recados: na véspera e depois do fim, um recado só para ela, com o botão de assinar. Quem já assina o add-on não é
 * avisado, e o aviso que ainda estava no app dela é cancelado (não faz sentido pedir para assinar a quem assinou).
 * Respeita quem desligou os recados de oferta. `addons` é o catálogo à venda no ambiente: add-on fora dele não tem
 * preço nem onde assinar, então não gera aviso. Devolve quantos recados criou.
 */
export async function avisarFimDaCortesiaPaga(db: D1Database, conta: ContaLinha, p: { addons: readonly OfertaAddon[]; consoleOrigin: string; agora: string }): Promise<number> {
  const compras = (await db.prepare(
    "SELECT p.id, p.produto, p.avisada_vespera, p.avisada_fim, c.fim AS fim_da_compra, c.encerrada_em, " +
    "(SELECT MAX(x.fim) FROM cortesias x WHERE x.conta_id = p.conta_id AND x.tipo = 'addon' AND x.produto = p.produto AND x.encerrada_em IS NULL) AS fim_vigente " +
    "FROM cortesias_pagas p JOIN cortesias c ON c.id = p.cortesia_id WHERE p.conta_id = ?1 AND p.estado = 'aplicada' ORDER BY p.paga_em DESC LIMIT 3",
  ).bind(conta.id).all<{ id: string; produto: string; avisada_vespera: string | null; avisada_fim: string | null; fim_da_compra: string; encerrada_em: string | null; fim_vigente: string | null }>()).results;
  let criados = 0;
  const vistos = new Set<string>();
  // Tira do app os avisos deste add-on que ainda estavam lá: aviso novo substitui o anterior, e quem assinou não vê mais
  // nenhum. O aviso de outro add-on fica: quem o identifica é o botão, que leva à página do item no Marketplace.
  const cancelar = async (addon: string): Promise<void> => { await db.prepare("UPDATE recados SET cancelado_em = ?3 WHERE criado_por = ?1 AND alvo_tipo = 'conta' AND alvo = ?2 AND botao_url = ?4 AND cancelado_em IS NULL AND expira_em > ?3").bind(AVISO_POR, conta.id, p.agora, enderecoDeAssinar(addon, p.consoleOrigin) ?? "").run(); };
  for (const c of compras) {
    if (vistos.has(c.produto)) continue;
    vistos.add(c.produto);
    const pago = await db.prepare("SELECT 1 AS x FROM addons_pagos WHERE conta_id = ?1 AND produto = ?2 AND expires_at > ?3").bind(conta.id, c.produto, p.agora).first();
    if (pago !== null) { await cancelar(c.produto); continue; }
    if (conta.recados_ofertas === 0) continue;
    // Até quando a pessoa tem o add-on por cortesia: o fim mais tarde entre as cortesias dela que ninguém encerrou (o
    // admin pode ter dado mais dias) e a hora em que a da compra parou de valer (encerrada antes do prazo: a hora do
    // encerramento; encerrada depois de vencida: o prazo dela, senão o "acabou" sairia de novo com a hora errada).
    const daCompra = c.encerrada_em !== null && Date.parse(c.encerrada_em) < Date.parse(c.fim_da_compra) ? c.encerrada_em : c.fim_da_compra;
    const fim = c.fim_vigente !== null && Date.parse(c.fim_vigente) > Date.parse(daCompra) ? c.fim_vigente : daCompra;
    const agoraMs = Date.parse(p.agora);
    const momento = momentoDoAviso({ fim, agoraMs, avisadaVespera: c.avisada_vespera, avisadaFim: c.avisada_fim });
    // A cortesia foi esticada depois do aviso da véspera: o "acaba em…" do prazo antigo sai do app.
    if (momento === null && agoraMs < Date.parse(fim) && c.avisada_vespera !== null && c.avisada_vespera !== fim) await cancelar(c.produto);
    const oferta = p.addons.find((a) => a.nome === c.produto);
    if (momento === null || oferta === undefined) continue;
    const recado = recadoDoAviso(momento, { addon: c.produto, fim, centavos: oferta.centavos, consoleOrigin: p.consoleOrigin });
    if (recado === null) continue;
    // Tudo numa transação só (db.batch): o aviso anterior sai, o recado entra e a marca anda juntos, ou nada acontece e a
    // próxima busca tenta de novo. Cada passo só vale se este fim ainda não foi avisado; a marca é o último, então duas
    // buscas ao mesmo tempo não criam dois recados (a segunda já encontra a marca).
    const coluna = momento === "vespera" ? "avisada_vespera" : "avisada_fim";
    const falta = `EXISTS (SELECT 1 FROM cortesias_pagas WHERE id = ?1 AND (${coluna} IS NULL OR ${coluna} <> ?2))`;
    const id = uuid();
    const feito = await db.batch([
      db.prepare(`UPDATE recados SET cancelado_em = ?5 WHERE criado_por = ?3 AND alvo_tipo = 'conta' AND alvo = ?4 AND botao_url = ?6 AND cancelado_em IS NULL AND expira_em > ?5 AND ${falta}`).bind(c.id, fim, AVISO_POR, conta.id, p.agora, recado.botaoUrl),
      db.prepare(`INSERT INTO recados (id, texto, botao_rotulo, botao_url, alvo_tipo, alvo, criado_por, criado_em, expira_em) SELECT ?3, ?4, ?5, ?6, 'conta', ?7, ?8, ?9, ?10 WHERE ${falta}`).bind(c.id, fim, id, recado.texto, recado.botaoRotulo, recado.botaoUrl, conta.id, AVISO_POR, p.agora, recado.expiraEm),
      db.prepare("INSERT INTO recados_entrega (recado_id, conta_id, criado_em) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM recados WHERE id = ?1)").bind(id, conta.id, p.agora),
      db.prepare(`UPDATE cortesias_pagas SET ${coluna} = ?2 WHERE id = ?1 AND (${coluna} IS NULL OR ${coluna} <> ?2)`).bind(c.id, fim),
    ]);
    if ((feito[3]?.meta.changes ?? 0) === 0) continue;
    await auditar(db, AVISO_POR, "recado.enviado", conta.id, `conta · fim da cortesia de ${c.produto} (${momento === "vespera" ? "véspera" : "acabou"}) · ${recado.texto.slice(0, 60)}`, p.agora);
    criados++;
  }
  return criados;
}
