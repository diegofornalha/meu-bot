/**
 * A página /cortesia do site: public/site/cortesia.html com os números da oferta do ambiente no lugar das marcas
 * (`{{DIAS}}`, `{{PRECO}}`, `{{PRECO_PIX}}`). Assim a página nunca promete um preço diferente do que o checkout cobra.
 * Puro: quem lê o modelo e a oferta é o index.ts.
 */
import { reais, type OfertaCortesiaPaga } from "./cortesia-paga-core.js";

/**
 * O preço cheio (o do cartão) a partir do mínimo aceito (`centavos`, o do Pix) e do desconto do Pix: com 1% de
 * desconto, 297 é o Pix de um produto de 300. Sem desconto, os dois são o mesmo.
 */
export const precoCheioDaOferta = (oferta: OfertaCortesiaPaga): number => (oferta.descontoPix === null ? oferta.centavos : Math.round(oferta.centavos / (1 - oferta.descontoPix / 10000)));

export function paginaDaCortesiaPaga(modelo: string, oferta: OfertaCortesiaPaga): string {
  const cheio = precoCheioDaOferta(oferta);
  const dias = `${oferta.dias} dia${oferta.dias === 1 ? "" : "s"}`;
  // Sem desconto no Pix, a frase "(… no Pix)" some: os blocos entre <!--PIX--> e <!--/PIX--> saem da página.
  const html = cheio === oferta.centavos ? modelo.replace(/<!--PIX-->[\s\S]*?<!--\/PIX-->/g, "") : modelo.replace(/<!--\/?PIX-->/g, "");
  return html.split("{{DIAS}}").join(dias).split("{{PRECO}}").join(reais(cheio)).split("{{PRECO_PIX}}").join(reais(oferta.centavos));
}
