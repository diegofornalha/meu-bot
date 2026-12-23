// A cortesia paga no D1 (tabela `cortesias_pagas`, migração 0032): registra a compra que o webhook recebeu e a aplica
// na conta do e-mail do checkout, na hora ou no primeiro login. As regras estão em cortesia-paga-core.ts.
import type { ContaLinha } from "./tipos.js";
import { auditar, contaPorEmail, gravarCortesia } from "./db.js";
import { uuid } from "./sessao-core.js";
import { CORTESIA_PAGA_ESPERA_DIAS, CORTESIA_PAGA_POR, cortesiaPagaEntra, emailMascarado, fimDaCortesiaPaga, motivoDaCortesiaPaga, type CompraDeCortesia, type OfertaCortesiaPaga } from "./cortesia-paga-core.js";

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
  const desde = new Date(Date.parse(agora) - CORTESIA_PAGA_ESPERA_DIAS * 24 * 60 * 60 * 1000).toISOString();
  const pendentes = (await db.prepare("SELECT id, email, produto, dias, valor_centavos, checkout_id FROM cortesias_pagas WHERE email = ?1 AND estado = 'pendente' AND paga_em > ?2 ORDER BY paga_em LIMIT 10").bind(conta.email.trim().toLowerCase(), desde).all<CompraLinha>()).results;
  for (const c of pendentes) await aplicarNaConta(db, conta, c, CORTESIA_PAGA_POR, agora);
  return pendentes.length;
}
