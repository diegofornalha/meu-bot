/**
 * Cortesia paga, o lado do site: `POST /cortesia/checkout` no próprio host do site (mesma origem, sem CORS e sem login).
 * A pessoa chega da página de vendas, digita o e-mail da conta dela em /cortesia e o site cria na AbacatePay um
 * checkout só para ela, com o nosso externalId; a resposta é o endereço do checkout. Quando o pagamento cai, o
 * webhook (rotas/pagamentos.ts) acha o e-mail pelo externalId e dá a cortesia (cortesia-paga-db.ts).
 * Limite por IP por minuto. Quem já usou a oferta, já pagou e ainda não entrou, ou já assina o add-on é avisado ANTES
 * de pagar (409), em vez de pagar e cair na revisão.
 */
import type { Env } from "../tipos.js";
import { contarLimite } from "../db.js";
import { agoraIso, janelaMinuto, uuid } from "../sessao-core.js";
import { json } from "../http.js";
import { emailDoCheckout } from "../pagamento-core.js";
import { lerCortesiaPaga, pedidoDaCortesiaPaga, type OfertaCortesiaPaga } from "../cortesia-paga-core.js";
import { abrirPedidoDeCortesia, ligarCheckoutDoPedido, recusaDaCortesiaPaga } from "../cortesia-paga-db.js";
import { API_ABACATE, pagamentosLigados } from "./pagamentos.js";

/** Quantos checkouts por IP por minuto (cada clique em "Pagar" cria um). */
const LIMITE_POR_MIN = 5;

/** A oferta deste ambiente, se dá para vender agora: pagamentos ligados e `ABACATEPAY_CORTESIA_PAGA` na forma. */
export const cortesiaPagaLigada = (env: Env): OfertaCortesiaPaga | null => (pagamentosLigados(env) ? lerCortesiaPaga(env.ABACATEPAY_CORTESIA_PAGA) : null);

export async function postCortesiaCheckout(req: Request, env: Env): Promise<Response> {
  const oferta = cortesiaPagaLigada(env);
  if (oferta === null) return json({ erro: "esta oferta não está disponível agora" }, 404);
  const ip = req.headers.get("cf-connecting-ip") ?? "sem-ip";
  if (await contarLimite(env.DB, `cortesia-paga:${ip}`, janelaMinuto()) > LIMITE_POR_MIN) return json({ erro: "muitas tentativas; espere um minuto" }, 429);
  const texto = await req.text();
  if (texto.length > 2000) return json({ erro: "corpo grande demais" }, 413);
  let corpo: Record<string, unknown> | null = null;
  try { const j: unknown = JSON.parse(texto); if (j !== null && typeof j === "object") corpo = j as Record<string, unknown>; } catch { corpo = null; }
  const email = emailDoCheckout(corpo?.email);
  if (email === null) return json({ erro: "escreva o e-mail da sua conta Google" }, 400);
  const agora = agoraIso();
  const recusa = await recusaDaCortesiaPaga(env.DB, email, oferta, agora);
  if (recusa !== null) return json({ erro: recusa }, 409);
  const ref = `mb_${uuid()}`;
  await abrirPedidoDeCortesia(env.DB, { ref, email, produto: oferta.addon, agora });
  const pagina = `${env.SITE_ORIGIN}/cortesia`;
  type Resposta = { data?: { id?: unknown; url?: unknown; amount?: unknown }; error?: unknown } | null;
  let r: Response; let resp: Resposta;
  try {
    r = await fetch(`${API_ABACATE}/checkouts/create`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.ABACATEPAY_KEY}`, "content-type": "application/json" },
      body: JSON.stringify(pedidoDaCortesiaPaga(oferta, ref, { concluiu: `${pagina}?pago=1`, desistiu: pagina })),
    });
    resp = (await r.json().catch(() => null)) as Resposta;
  } catch (e) { console.log(`[cortesia-paga] AbacatePay fora: ${e instanceof Error ? e.message : String(e)}`); return json({ erro: "o pagamento não respondeu; tente de novo" }, 502); }
  const url = typeof resp?.data?.url === "string" && /^https:\/\/([a-z0-9-]+\.)*abacatepay\.com\//.test(resp.data.url) ? resp.data.url : null;
  const bill = typeof resp?.data?.id === "string" && resp.data.id.length <= 100 ? resp.data.id : null;
  // O produto tem de custar pelo menos o combinado: se o cadastro na AbacatePay diz menos, não abre o pagamento (a
  // pessoa pagaria um valor que o webhook mandaria para a revisão).
  const total = typeof resp?.data?.amount === "number" ? resp.data.amount : null;
  if (!r.ok || url === null || (total !== null && total < oferta.centavos)) {
    console.log(`[cortesia-paga] criar checkout recusado: HTTP ${r.status} ${JSON.stringify(resp?.error ?? null).slice(0, 200)}${total !== null && total < oferta.centavos ? ` · total ${total}, mínimo ${oferta.centavos}` : ""}`);
    return json({ erro: "não deu para abrir o pagamento agora; tente de novo em instantes" }, 502);
  }
  await ligarCheckoutDoPedido(env.DB, ref, bill);
  return json({ url });
}
