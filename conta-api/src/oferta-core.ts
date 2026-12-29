/**
 * A promoção mensal (parte pura): todo mês, do dia `deDia` ao dia `ateDia` do mês seguinte (28 a 3), o que custa
 * `preco` sai com desconto na PRIMEIRA cobrança, para a conta que ainda não assinou aquele item. O desconto é um cupom
 * fixo da AbacatePay (PROMO90, 90%), sem validade lá: quem abre e fecha a janela é este servidor, pelo dia de São
 * Paulo. A AbacatePay aplica o cupom só na primeira cobrança; as renovações saem pelo preço cheio.
 */

/** `percentual` é o desconto do cupom (90 = 90%); `preco`, em centavos, diz quais itens entram: só os que custam isso. */
export interface OfertaMensal { cupom: string; percentual: number; preco: number; deDia: number; ateDia: number }

const inteiro = (v: unknown, min: number, max: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null);

/**
 * Lê `OFERTA_MENSAL` (`{"cupom":"PROMO90","percentual":90,"preco":9700,"deDia":28,"ateDia":3}`). Vazio ou fora da forma:
 * desligada, em vez de valer uma regra que não é a escrita. A janela sempre vira o mês: `deDia` vai até 28 (todo mês
 * tem) e `ateDia` é menor que ele.
 */
export function lerOfertaMensal(bruto: string | undefined): OfertaMensal | null {
  let o: unknown;
  try { o = JSON.parse(bruto ?? ""); } catch { return null; }
  if (o === null || typeof o !== "object" || Array.isArray(o)) return null;
  const x = o as Record<string, unknown>;
  const cupom = typeof x.cupom === "string" && /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(x.cupom) ? x.cupom : null;
  const percentual = inteiro(x.percentual, 1, 99), preco = inteiro(x.preco, 100, 1e8), deDia = inteiro(x.deDia, 2, 28), ateDia = inteiro(x.ateDia, 1, 27);
  if (cupom === null || percentual === null || preco === null || deDia === null || ateDia === null || ateDia >= deDia) return null;
  const oferta = { cupom, percentual, preco, deDia, ateDia };
  return precoNaOferta(oferta, preco) === null ? null : oferta;
}

/** São Paulo é UTC-3 o ano inteiro (sem horário de verão desde 2019). */
const FUSO_MS = 3 * 60 * 60 * 1000;
/** Até quando a promoção aberta agora vale (o último segundo do `ateDia`, em São Paulo); null fora da janela. */
export function fimDaOferta(o: OfertaMensal, agoraMs: number): string | null {
  const local = new Date(agoraMs - FUSO_MS), dia = local.getUTCDate();
  if (dia > o.ateDia && dia < o.deDia) return null;
  const mes = local.getUTCMonth() + (dia >= o.deDia ? 1 : 0);
  return new Date(Date.UTC(local.getUTCFullYear(), mes, o.ateDia + 1) + FUSO_MS - 1000).toISOString();
}

/**
 * Quanto sai a primeira cobrança de um item que custa `centavos`; null se ele não entra na promoção. Arredonda para
 * baixo, como `precoComCupom`: o webhook exige "pelo menos" este valor. Abaixo de R$ 1,00 a AbacatePay recusa.
 */
export function precoNaOferta(o: OfertaMensal, centavos: number): number | null {
  if (centavos !== o.preco) return null;
  const por = Math.floor((centavos * (100 - o.percentual)) / 100);
  return por >= 100 ? por : null;
}
