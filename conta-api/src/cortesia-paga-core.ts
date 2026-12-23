// Cortesia paga (decisão do dono, 23 dez 2026): a compra avulsa de alguns dias de um add-on feita fora do console, num
// link fixo da AbacatePay (a página de vendas do Claude Code Compartilhado: 3 dias por R$ 3,00). Antes o webhook
// ignorava esse `checkout.completed` e o admin dava a cortesia à mão; agora ela entra sozinha assim que o pagamento
// chega. O checkout não é criado aqui (não traz o nosso externalId), então quem liga o pagamento à conta é o e-mail do
// checkout: a LP pede o mesmo da conta Google. Conta que já existe ganha a cortesia na hora; a que ainda não existe
// (a LP manda pagar antes de baixar o app) ganha no primeiro login com esse e-mail. Puro (sem D1): a gravação fica em
// cortesia-paga-db.ts.
import { EVENTO_AVULSO, refValida, type EventoAssinatura } from "./pagamento-core.js";

/** A oferta do ambiente (`ABACATEPAY_CORTESIA_PAGA`): o produto da AbacatePay, o add-on que ele libera, por quantos dias e o menor valor aceito. */
export interface OfertaCortesiaPaga { produto: string; addon: string; dias: number; centavos: number }
/** Quantos dias uma compra pode dar, no máximo. */
export const CORTESIA_PAGA_DIAS_MAX = 30;
/** Quanto tempo a compra paga espera a conta aparecer (o primeiro login com o e-mail do checkout). */
export const CORTESIA_PAGA_ESPERA_DIAS = 30;
/** Quem "deu" a cortesia, na ficha da conta e na auditoria. */
export const CORTESIA_PAGA_POR = "sistema";
const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Lê `ABACATEPAY_CORTESIA_PAGA`: `{"produto":"prod_…","addon":"meu-bot-compartilhado","dias":3,"centavos":297}`.
 * `centavos` é o menor valor que libera (o do Pix, que sai mais barato que o cartão). Vazio, ilegível ou fora da forma
 * = null: sem oferta, o webhook segue ignorando o evento, como antes.
 */
export function lerCortesiaPaga(v: string | undefined): OfertaCortesiaPaga | null {
  if (v === undefined || v.trim() === "") return null;
  let o: unknown; try { o = JSON.parse(v); } catch { return null; }
  if (o === null || typeof o !== "object" || Array.isArray(o)) return null;
  const { produto, addon, dias, centavos } = o as Record<string, unknown>;
  if (typeof produto !== "string" || !/^prod_[A-Za-z0-9]{1,60}$/.test(produto)) return null;
  if (typeof addon !== "string" || !/^meu-bot-[a-z0-9-]{1,30}$/.test(addon)) return null;
  if (typeof dias !== "number" || !Number.isInteger(dias) || dias < 1 || dias > CORTESIA_PAGA_DIAS_MAX) return null;
  if (typeof centavos !== "number" || !Number.isInteger(centavos) || centavos < 1) return null;
  return { produto, addon, dias, centavos };
}

export type CompraDeCortesia =
  | { acao: "ignorar"; motivo: string }
  | { acao: "revisar"; motivo: string; email: string | null; valor: number }
  | { acao: "liberar"; email: string; valor: number };
/**
 * O evento é a compra da oferta? null = não é (segue o caminho de sempre do webhook): sem oferta no ambiente, outro
 * evento, checkout criado pelo console (traz o nosso externalId) ou sem o produto da oferta entre os itens. Sendo:
 * o canal recusa o modo errado, checkout não pago é ignorado, e valor abaixo do combinado ou checkout sem e-mail vão
 * para a revisão do admin, sem liberar.
 */
export function compraDeCortesia(e: EventoAssinatura, canal: "producao" | "staging", oferta: OfertaCortesiaPaga | null): CompraDeCortesia | null {
  if (oferta === null || e.evento !== EVENTO_AVULSO || e.checkout === null || refValida(e.checkout.ref) || !e.itens.includes(oferta.produto)) return null;
  if (canal === "producao" && e.devMode) return { acao: "ignorar", motivo: "evento do Modo Teste em produção" };
  if (canal === "staging" && !e.devMode) return { acao: "ignorar", motivo: "evento real no staging" };
  if (e.checkout.status !== "PAID") return { acao: "ignorar", motivo: `checkout ${e.checkout.status || "sem status"}` };
  const valor = e.checkout.pago ?? 0;
  if (valor < oferta.centavos) return { acao: "revisar", motivo: `cortesia paga: pago ${valor} centavos, abaixo de ${oferta.centavos}`, email: e.email, valor };
  if (e.email === null) return { acao: "revisar", motivo: "cortesia paga: checkout sem e-mail", email: null, valor };
  return { acao: "liberar", email: e.email, valor };
}

/**
 * A compra entra sozinha nesta conta? Uma por conta (e por e-mail): quem paga os dias de novo não emenda um período no
 * outro pagando centavos em vez da assinatura, e quem já paga o add-on não precisa dela. Esses casos vão para o admin.
 */
export function cortesiaPagaEntra(p: { jaAplicadas: number; addonPagoValendo: boolean }): { entra: true } | { entra: false; motivo: string } {
  if (p.jaAplicadas > 0) return { entra: false, motivo: "esta conta já usou a cortesia paga; a compra repetida não entra sozinha" };
  if (p.addonPagoValendo) return { entra: false, motivo: "esta conta já paga o add-on; a cortesia paga não muda nada" };
  return { entra: true };
}

/** Até quando vale a cortesia de uma compra aplicada agora: os dias contam da liberação, não do pagamento. */
export const fimDaCortesiaPaga = (agoraMs: number, dias: number): string => new Date(agoraMs + dias * DIA_MS).toISOString();
/** O motivo gravado na cortesia (a ficha da conta mostra "por sistema: …"). */
export const motivoDaCortesiaPaga = (dias: number, valorCentavos: number, checkoutId: string | null): string =>
  `paga na página de vendas: ${dias} dia${dias === 1 ? "" : "s"} por R$ ${(valorCentavos / 100).toFixed(2).replace(".", ",")}${checkoutId !== null ? ` (${checkoutId})` : ""}`;
/** O e-mail sem o miolo ("ma***@exemplo.com"), para o resultado do webhook: o e-mail inteiro fica só na auditoria. */
export function emailMascarado(email: string): string {
  const i = email.indexOf("@");
  return i < 1 ? "***" : `${email.slice(0, Math.min(2, i))}***${email.slice(i)}`;
}
