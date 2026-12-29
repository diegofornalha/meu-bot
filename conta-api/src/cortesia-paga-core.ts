// Cortesia paga (decisão do dono, 23 dez 2026): a compra avulsa de alguns dias de um add-on feita fora do console, a
// partir da página de vendas do Claude Code Compartilhado (3 dias por R$ 3,00). A cortesia entra sozinha assim que o
// pagamento chega. Quem liga o pagamento à pessoa é o PEDIDO que nasce no site: em /cortesia ela digita o e-mail da
// conta, o site cria um checkout só para ela com o nosso externalId (tabela `cortesia_paga_pedidos`) e o
// `checkout.completed` volta com ele. Conta que já existe ganha a cortesia na hora; a que ainda não existe (a página
// manda pagar antes de baixar o app) ganha no primeiro login com esse e-mail.
// O link de pagamento fixo, que a página usava antes, não serve para isso: o aviso de cada venda dele chega com
// `customer` vazio (só o nome e o CPF do pagador do Pix), então a venda vai para a revisão do admin, que libera à mão.
// Puro (sem D1): a gravação fica em cortesia-paga-db.ts.
import { EVENTO_AVULSO, refValida, type EventoAssinatura } from "./pagamento-core.js";

/** A oferta do ambiente (`ABACATEPAY_CORTESIA_PAGA`): o produto da AbacatePay, o add-on que ele libera, por quantos dias e o menor valor aceito. */
export interface OfertaCortesiaPaga {
  produto: string; addon: string; dias: number; centavos: number;
  /** Para onde a AbacatePay manda a pessoa depois de pagar (a página de obrigado da página de vendas); null = a /cortesia do site. */
  obrigado: string | null;
  /** O desconto no Pix do checkout, em centésimos de porcento (100 = 1%: R$ 3,00 sai por R$ 2,97); null = sem desconto. */
  descontoPix: number | null;
}
/** Quantos dias uma compra pode dar, no máximo. */
export const CORTESIA_PAGA_DIAS_MAX = 30;
/** Quanto tempo a compra paga espera a conta aparecer (o primeiro login com o e-mail do checkout). */
export const CORTESIA_PAGA_ESPERA_DIAS = 30;
/** Quem "deu" a cortesia, na ficha da conta e na auditoria. */
export const CORTESIA_PAGA_POR = "sistema";
const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Lê `ABACATEPAY_CORTESIA_PAGA`: `{"produto":"prod_…","addon":"meu-bot-compartilhado","dias":3,"centavos":297}`, com
 * os opcionais `obrigado` (URL https) e `descontoPix` (centésimos de porcento, de 1 a 9000). `centavos` é o menor
 * valor que libera (o do Pix, que sai mais barato que o cartão). Vazio, ilegível ou fora da forma = null: sem oferta,
 * a página /cortesia não existe e o webhook segue ignorando o evento, como antes. Opcional fora da forma também
 * desliga a oferta: melhor a página fora do ar do que um checkout diferente do combinado.
 */
export function lerCortesiaPaga(v: string | undefined): OfertaCortesiaPaga | null {
  if (v === undefined || v.trim() === "") return null;
  let o: unknown; try { o = JSON.parse(v); } catch { return null; }
  if (o === null || typeof o !== "object" || Array.isArray(o)) return null;
  const { produto, addon, dias, centavos, obrigado, descontoPix } = o as Record<string, unknown>;
  if (typeof produto !== "string" || !/^prod_[A-Za-z0-9]{1,60}$/.test(produto)) return null;
  if (typeof addon !== "string" || !/^meu-bot-[a-z0-9-]{1,30}$/.test(addon)) return null;
  if (typeof dias !== "number" || !Number.isInteger(dias) || dias < 1 || dias > CORTESIA_PAGA_DIAS_MAX) return null;
  if (typeof centavos !== "number" || !Number.isInteger(centavos) || centavos < 1) return null;
  if (obrigado !== undefined && (typeof obrigado !== "string" || !urlHttps(obrigado))) return null;
  if (descontoPix !== undefined && (typeof descontoPix !== "number" || !Number.isInteger(descontoPix) || descontoPix < 1 || descontoPix > 9000)) return null;
  return { produto, addon, dias, centavos, obrigado: obrigado ?? null, descontoPix: descontoPix ?? null };
}

/** As ofertas de cortesia paga do site: o nome que a página manda no pedido, a página de compra e a variável do ambiente. */
export const OFERTAS_DE_CORTESIA = {
  compartilhado: { caminho: "/cortesia", variavel: "ABACATEPAY_CORTESIA_PAGA" },
  videos: { caminho: "/cortesia/videos", variavel: "ABACATEPAY_CORTESIA_PAGA_VIDEO" },
} as const;
export type NomeDaOferta = keyof typeof OFERTAS_DE_CORTESIA;
/** O nome da oferta que veio no corpo do pedido: ausente = a do Compartilhado (a primeira que existiu); desconhecido = null. */
export const nomeDaOferta = (v: unknown): NomeDaOferta | null => (v === undefined ? "compartilhado" : typeof v === "string" && Object.hasOwn(OFERTAS_DE_CORTESIA, v) ? (v as NomeDaOferta) : null);
type VarsDeCortesia = { ABACATEPAY_CORTESIA_PAGA?: string; ABACATEPAY_CORTESIA_PAGA_VIDEO?: string };
/** A oferta com este nome no ambiente. A do Vídeos só vale para o add-on dele: a página dela não descreve outro. */
export function ofertaDoAmbiente(env: VarsDeCortesia, nome: NomeDaOferta): OfertaCortesiaPaga | null {
  const o = lerCortesiaPaga(env[OFERTAS_DE_CORTESIA[nome].variavel]);
  return nome === "videos" && o !== null && o.addon !== "meu-bot-video" ? null : o;
}
/** A oferta de que este checkout é a compra, pelos produtos dele; null = nenhuma. */
export const ofertaDosItens = (env: VarsDeCortesia, itens: readonly string[]): OfertaCortesiaPaga | null =>
  (Object.keys(OFERTAS_DE_CORTESIA) as NomeDaOferta[]).map((n) => ofertaDoAmbiente(env, n)).find((o) => o !== null && itens.includes(o.produto)) ?? null;

/** Como as páginas de compra chamam o add-on da oferta. */
export const nomeDoAddonDaOferta = (addon: string): string => (addon === "meu-bot-video" ? "meu-bot-video" : "Claude Code Compartilhado");

const urlHttps = (u: string): boolean => { if (u.length > 300) return false; try { const x = new URL(u); return x.protocol === "https:" && x.username === "" && x.password === ""; } catch { return false; } };

/**
 * O corpo de `POST /checkouts/create` do pedido de uma pessoa: o produto da oferta, Pix e cartão, o nosso externalId
 * (é por ele que o aviso de pagamento acha o e-mail) e para onde voltar. O e-mail não vai à AbacatePay.
 */
export function pedidoDaCortesiaPaga(oferta: OfertaCortesiaPaga, ref: string, volta: { concluiu: string; desistiu: string }): Record<string, unknown> {
  return {
    items: [{ id: oferta.produto, quantity: 1 }], methods: ["PIX", "CARD"], externalId: ref, completionUrl: oferta.obrigado ?? volta.concluiu, returnUrl: volta.desistiu,
    ...(oferta.descontoPix === null ? {} : { pix: { discount: { kind: "PERCENTAGE", value: oferta.descontoPix, stackWithCoupons: false } } }),
    metadata: { produto: "cortesia-paga", addon: oferta.addon },
  };
}
/** O preço da oferta como a página o mostra: "R$ 3,00". */
export const reais = (centavos: number): string => `R$ ${(centavos / 100).toFixed(2).replace(".", ",")}`;

export type CompraDeCortesia =
  | { acao: "ignorar"; motivo: string }
  | { acao: "revisar"; motivo: string; email: string | null; valor: number }
  | { acao: "liberar"; email: string; valor: number };
/**
 * O evento é a compra da oferta? null = não é (segue o caminho de sempre do webhook): sem oferta no ambiente, outro
 * evento, sem o produto da oferta entre os itens, ou checkout com o nosso externalId que não é um pedido de /cortesia
 * (é do console). `emailDoPedido` é o e-mail que a pessoa digitou no site, achado pelo externalId; null = não há pedido.
 * `addonDoPedido` é o add-on desse pedido, que tem de ser o da oferta.
 * Sendo: o canal recusa o modo errado, checkout não pago é ignorado, e valor abaixo do combinado ou venda sem e-mail
 * vão para a revisão do admin, sem liberar.
 *
 * Duas formas de venda chegam aqui:
 * - o PEDIDO do site (checkout de uso único, com o nosso externalId): `status: "PAID"`, `paidAmount` com o que entrou,
 *   e o e-mail é o do pedido. É o caminho que libera sozinho.
 * - o LINK DE PAGAMENTO fixo (sem externalId): o aviso de cada venda chega com `status: "ACTIVE"` (o link segue aberto
 *   para a próxima pessoa), `paidAmount: null` e `customer` vazio. O que diz que houve pagamento é o próprio
 *   `checkout.completed`, o valor é o `amount`, e não há como saber de quem é: vai para a revisão, com esse motivo.
 *   Foi assim que a venda real e a compra de teste de 23 dez 2026 chegaram.
 */
export function compraDeCortesia(e: EventoAssinatura, canal: "producao" | "staging", oferta: OfertaCortesiaPaga | null, emailDoPedido: string | null = null, addonDoPedido: string | null = null): CompraDeCortesia | null {
  if (oferta === null || e.evento !== EVENTO_AVULSO || e.checkout === null || !e.itens.includes(oferta.produto)) return null;
  const doSite = refValida(e.checkout.ref);
  if (doSite && emailDoPedido === null) return null;
  if (canal === "producao" && e.devMode) return { acao: "ignorar", motivo: "evento do Modo Teste em produção" };
  if (canal === "staging" && !e.devMode) return { acao: "ignorar", motivo: "evento real no staging" };
  const link = !doSite && e.checkout.status === "ACTIVE";
  if (e.checkout.status !== "PAID" && !link) return { acao: "ignorar", motivo: `checkout ${e.checkout.status || "sem status"}` };
  const valor = e.checkout.pago ?? (link ? e.checkout.valor : null) ?? 0;
  const email = doSite ? emailDoPedido : e.email;
  if (valor < oferta.centavos) return { acao: "revisar", motivo: `cortesia paga: pago ${valor} centavos, abaixo de ${oferta.centavos}`, email, valor };
  if (email === null) return { acao: "revisar", motivo: link ? "cortesia paga: venda pelo link fixo, que não diz quem pagou; ache o comprador no painel da AbacatePay e libere à mão" : "cortesia paga: checkout sem e-mail", email: null, valor };
  // O pedido foi aberto para outro add-on (a oferta mudou de produto no meio): não dá para saber o que a pessoa comprou.
  if (doSite && addonDoPedido !== null && addonDoPedido !== oferta.addon) return { acao: "revisar", motivo: `cortesia paga: o pedido era de ${addonDoPedido} e o checkout é de ${oferta.addon}`, email, valor };
  return { acao: "liberar", email, valor };
}

/**
 * Antes de cobrar: este e-mail ainda pode comprar a oferta? null = pode. A oferta vale uma vez por pessoa, e quem já
 * paga o add-on não precisa dela; cobrar para depois mandar à revisão seria tirar dinheiro de quem não vai receber.
 * O motivo daqui é para o log: a página pública mostra só `RECUSA_DA_CORTESIA_PAGA`, igual nos três casos, para a rota
 * sem login não dizer a um estranho se um e-mail tem conta, assinatura ou cortesia usada.
 */
export const recusaDaCortesiaPagaNaPagina = (dias: number, nome = "Claude Code Compartilhado"): string => `este e-mail não pode comprar esta oferta: ela vale uma vez por pessoa e não é para quem já assina o ${nome}. Se você já pagou os ${dias} dias, baixe o app e entre com ele`;
export function cortesiaPagaRecusa(p: { jaAplicadas: number; esperando: number; addonPagoValendo: boolean }, dias: number, nome = "Claude Code Compartilhado"): string | null {
  if (p.addonPagoValendo) return `esta conta já assina o ${nome}; não precisa da cortesia`;
  if (p.jaAplicadas > 0) return `este e-mail já usou os ${dias} dias; a oferta vale uma vez por pessoa`;
  if (p.esperando > 0) return `este e-mail já pagou os ${dias} dias: baixe o app e entre com ele que a cortesia entra sozinha`;
  return null;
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
  `paga na página de vendas: ${dias} dia${dias === 1 ? "" : "s"} por ${reais(valorCentavos)}${checkoutId !== null ? ` (${checkoutId})` : ""}`;
/** O e-mail sem o miolo ("ma***@exemplo.com"), para o resultado do webhook: o e-mail inteiro fica só na auditoria. */
export function emailMascarado(email: string): string {
  const i = email.indexOf("@");
  return i < 1 ? "***" : `${email.slice(0, Math.min(2, i))}***${email.slice(i)}`;
}
