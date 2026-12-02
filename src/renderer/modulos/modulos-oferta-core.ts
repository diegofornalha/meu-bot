/**
 * O que a página Módulos mostra num produto ainda não liberado, e a espera depois de abrir o pagamento (parte pura,
 * testada em scripts/tests/modulos-assinar.test.mjs). Quem desenha é o modulos-page.ts.
 *
 * - Máquina por SSH: a licença é o licenca.json que o admin grava. O aviso diz onde contratar e que, contratado, o
 *   admin inclui o add-on na licença DESTA máquina.
 * - Este Mac: a licença é a da conta meu-bot. Nenhum texto manda ao admin ou ao suporte: a pessoa assina sozinha (o
 *   webhook grava o add-on na conta e a página relê). Com o add-on à venda no ambiente, a oferta com o preço do
 *   catálogo; sem ele, um aviso que manda ao Marketplace e deixa reconferir a conta.
 */

export interface EntradaOferta {
  /** A janela é Este Mac (licença da conta). */
  local: boolean;
  liberado: boolean;
  /** O rótulo do produto no app ("Vídeos"), para quando o catálogo não respondeu. */
  rotulo: string;
  /** A oferta lida do catálogo do ambiente: undefined = ainda lendo; null = não está à venda. */
  aVenda: { rotulo: string; centavos: number } | null | undefined;
}
export type VistaOferta =
  | { tipo: "nada" }
  | { tipo: "lendo" }
  /** Este Mac, à venda: botão principal "Assinar", secundário "Ver no Marketplace". */
  | { tipo: "oferta"; texto: string; assinar: string; marketplace: string }
  /** Sem oferta: o texto, "Ver no Marketplace" e, em Este Mac, "Conferir minha conta". */
  | { tipo: "aviso"; texto: string; marketplace: string; conferir: string | null };

/** R$ 197 / R$ 197,50 / R$ 1.997 (sem centavos quando é inteiro, como o Marketplace mostra). */
export function reais(centavos: number): string {
  const inteiro = Math.floor(centavos / 100), resto = centavos % 100;
  const milhar = String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${milhar}${resto === 0 ? "" : `,${String(resto).padStart(2, "0")}`}`;
}

const MARKETPLACE = "Ver no Marketplace";
/** A página do item no console (`/account/marketplace/<slug>`), ou a lista quando o item não tem página. */
export const caminhoDoMarketplace = (slug: string | null | undefined): string => (typeof slug === "string" && /^[a-z0-9-]{1,60}$/.test(slug) ? `/account/marketplace/${slug}` : "/account/marketplace");

export function vistaDaOferta(e: EntradaOferta): VistaOferta {
  if (e.liberado) return { tipo: "nada" };
  if (!e.local) return { tipo: "aviso", texto: `Os módulos do "${e.rotulo}" ainda não estão liberados nesta máquina. Se você ainda não contratou, ele está no Marketplace; se já contratou, o admin inclui o add-on na licença desta máquina (no meu-bot-admin, Suporte › Conta e licença).`, marketplace: MARKETPLACE, conferir: null };
  if (e.aVenda === undefined) return { tipo: "lendo" };
  if (e.aVenda === null) return { tipo: "aviso", texto: `O "${e.rotulo}" ainda não está na sua conta meu-bot, e ele não está à venda pelo app agora. Veja no Marketplace; quando a assinatura estiver na sua conta, os módulos liberam aqui sozinhos.`, marketplace: MARKETPLACE, conferir: "Conferir minha conta" };
  const r = e.aVenda.rotulo;
  return { tipo: "oferta", texto: `Assine o "${r}" para usar estes módulos neste Mac. O pagamento abre no navegador; assim que ele for confirmado, os módulos liberam aqui, sem reiniciar o app.`, assinar: `Assinar ${r} · ${reais(e.aVenda.centavos)}/mês`, marketplace: MARKETPLACE };
}

/** Depois de abrir o pagamento: relê a licença da conta a cada 5 s, por até 10 min. */
export const CONFERIR_A_CADA_MS = 5_000;
export const CONFERIR_POR_MS = 10 * 60_000;
/** Quando conferir de novo (ms a esperar), ou null quando a espera automática acabou (aí só o "Já paguei, conferir"). */
export function proximaConferencia(desde: number, agora: number): number | null {
  return agora - desde + CONFERIR_A_CADA_MS > CONFERIR_POR_MS ? null : CONFERIR_A_CADA_MS;
}

/** A espera depois do "Assinar": aguardando (com o relógio) ou esgotada (a espera automática parou). */
export type EsperaCompra = { fase: "aguardando"; desde: number } | { fase: "esgotada" };
export function textoDaEspera(e: EsperaCompra, rotulo: string): string {
  return e.fase === "aguardando"
    ? `Aguardando o pagamento do "${rotulo}"… Assim que ele for confirmado, os módulos liberam aqui.`
    : `Ainda não vi o pagamento do "${rotulo}" confirmado na sua conta. A confirmação pode levar alguns minutos: se você já pagou, toque em "Já paguei, conferir".`;
}
