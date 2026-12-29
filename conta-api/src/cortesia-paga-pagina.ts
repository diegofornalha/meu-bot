/**
 * As páginas /cortesia e /cortesia/videos do site: public/site/cortesia.html com os números da oferta do ambiente no lugar das marcas
 * (`{{DIAS}}`, `{{PRECO}}`, `{{PRECO_PIX}}`). Assim a página nunca promete um preço diferente do que o checkout cobra.
 * Puro: quem lê o modelo e a oferta é o index.ts.
 */
import { nomeDoAddonDaOferta, reais, type OfertaCortesiaPaga } from "./cortesia-paga-core.js";

/**
 * O preço cheio (o do cartão) a partir do mínimo aceito (`centavos`, o do Pix) e do desconto do Pix: com 1% de
 * desconto, 297 é o Pix de um produto de 300. Sem desconto, os dois são o mesmo.
 */
export const precoCheioDaOferta = (oferta: OfertaCortesiaPaga): number => (oferta.descontoPix === null ? oferta.centavos : Math.round(oferta.centavos / (1 - oferta.descontoPix / 10000)));

/** O que muda na página de um add-on para outro: o app que se baixa, como quem já usa o app vê a liberação e o que mais avisar antes de pagar. */
const TEXTOS: Readonly<Record<string, { app: string; jaUsa: string; mais: string }>> = {
  "meu-bot-video": {
    app: "/meu-bot-video", jaUsa: "o módulo Vídeos já aparece liberado",
    mais: '\n      <li>Antes de pagar, <a href="/lp-meu-bot-video#requisitos">confira se o seu Mac está pronto</a>: os {{DIAS}} contam da liberação.</li>',
  },
};
const DO_COMPARTILHADO = { app: "/meu-bot-compartilhado", jaUsa: "a máquina compartilhada já aparece", mais: "" };

export function paginaDaCortesiaPaga(modelo: string, oferta: OfertaCortesiaPaga): string {
  const cheio = precoCheioDaOferta(oferta);
  const dias = `${oferta.dias} dia${oferta.dias === 1 ? "" : "s"}`;
  // Sem desconto no Pix, a frase "(… no Pix)" some: os blocos entre <!--PIX--> e <!--/PIX--> saem da página.
  const html = cheio === oferta.centavos ? modelo.replace(/<!--PIX-->[\s\S]*?<!--\/PIX-->/g, "") : modelo.replace(/<!--\/?PIX-->/g, "");
  const t = TEXTOS[oferta.addon] ?? DO_COMPARTILHADO;
  return html.split("{{NOME}}").join(nomeDoAddonDaOferta(oferta.addon)).split("{{APP}}").join(t.app).split("{{JA_USA}}").join(t.jaUsa).split("{{MAIS}}").join(t.mais).split("{{DIAS}}").join(dias).split("{{PRECO}}").join(reais(cheio)).split("{{PRECO_PIX}}").join(reais(oferta.centavos));
}
