/** Regras puras do site e dos hosts do Worker (testadas em tests/site-core.test.mjs). */

/** A mesma URL em https quando veio por http (caminho e query intactos); null quando já é https ou não dá para ler. */
export function paraHttps(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "http:") return null;
  u.protocol = "https:";
  u.port = "";
  return u.toString();
}

/** O caminho sem a barra final ("/baixar/" → "/baixar"), para o site redirecionar com 301; null quando não há o que tirar (a raiz "/" fica). */
export function semBarraFinal(caminho: string): string | null {
  if (caminho.length <= 1 || !caminho.endsWith("/")) return null;
  const limpo = caminho.replace(/\/+$/, "");
  return limpo === "" ? null : limpo;
}

/**
 * Os outros endereços do site, que só redirecionam (301) para o principal: www.<site> e o .com.br (com e sem www).
 * true quando `host` é um deles. Ex.: site "https://agentesgrok.com" → www.agentesgrok.com, agentesgrok.com.br e
 * www.agentesgrok.com.br.
 */
export function ehAliasDoSite(host: string, siteOrigin: string): boolean {
  let base: string;
  try { base = new URL(siteOrigin).host; } catch { return false; }
  const h = host.toLowerCase();
  return h === `www.${base}` || h === `${base}.br` || h === `www.${base}.br`;
}

/**
 * O 301 que o Worker dá antes de qualquer rota, num salto só: alias do site (www., .com.br), em http ou https, vai
 * direto para o site principal com o caminho e a query (utm, gclid); o resto em http vira https. null quando não há
 * o que redirecionar. Ex.: http://www.agentesgrok.com/baixar?x=1 → https://agentesgrok.com/baixar?x=1, sem passar
 * por https://www.agentesgrok.com.
 */
export function redirecionamentoInicial(url: string, siteOrigin: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (ehAliasDoSite(u.host, siteOrigin)) return `${siteOrigin}${u.pathname}${u.search}`;
  return paraHttps(url);
}

/** O caminho canônico do site, para o 301: "/index.html" vira "/" e "/baixar/" vira "/baixar"; null quando já é o canônico. */
export function caminhoCanonico(caminho: string): string | null {
  if (caminho === "/index.html") return "/";
  return semBarraFinal(caminho);
}

/**
 * O llms.txt tem linhas que só valem com a assinatura ligada (marcadas com <!--se-pagamentos-->): com ela ligada, sai só
 * a marca; desligada, sai a linha inteira. Assim uma IA que lê o arquivo não manda ninguém a um botão que não existe.
 */
export function llmsPorPagamentos(texto: string, ligados: boolean): string {
  return texto.split("\n").filter((l) => ligados || !l.includes("<!--se-pagamentos-->")).map((l) => l.replace(/\s*<!--se-pagamentos-->/, "")).join("\n");
}

/**
 * Arquivos do site que só saem com a promoção do primeiro mês ligada (PROMO_CUPOM); desligada, respondem a 404 do site.
 * A página não é divulgada: noindex, fora do sitemap e do llms.txt, e só o console (Plano) a linka.
 */
export const SO_COM_PROMO: readonly string[] = ["/site/promocao.html"];
/**
 * O caminho pedido é o de um destes arquivos? Vale para o arquivo e para as formas sem ".html" e com barra final, que
 * os static assets também resolvem para o mesmo arquivo. É a conta única de `paginaDaPromoDesligada` e `paginaForaDoAr`.
 */
const ehUmDosArquivos = (arquivos: readonly string[], caminho: string): boolean => arquivos.some((a) => { const base = a.replace(/\.html$/, ""); return caminho === a || caminho === base || caminho === `${base}/`; });
/** O caminho pedido é o da página da promoção e ela está desligada? Vale para /promocao e para todas as formas do caminho do arquivo. */
export const paginaDaPromoDesligada = (caminho: string, promoLigada: boolean): boolean => !promoLigada && ehUmDosArquivos(SO_COM_PROMO, caminho);

/** A página da cortesia paga (/cortesia): só existe com a oferta ligada no ambiente (`cortesiaPagaLigada`). */
export const SO_COM_CORTESIA_PAGA: readonly string[] = ["/site/cortesia.html"];
/** O caminho pedido é o da página da cortesia paga e a oferta está desligada? Vale para todas as formas do caminho do arquivo. */
export const paginaDaCortesiaDesligada = (caminho: string, ofertaLigada: boolean): boolean => !ofertaLigada && ehUmDosArquivos(SO_COM_CORTESIA_PAGA, caminho);

/**
 * Arquivos de public/site/ que ficam no repositório mas nenhum ambiente serve (rascunhos); respondem a 404 do site.
 * Não há página só do staging: o staging mostra o que o cliente vai ver na produção, então um rascunho ou sai nos
 * dois ou em nenhum.
 */
/** app.html é só o modelo das páginas de download por app (apps-pagina.ts): sozinho, não é página. lp-meu-bot-video.html também é modelo (video-pagina.ts). */
export const PAGINAS_FORA_DO_AR: readonly string[] = ["/site/suporte.html", "/site/app.html", "/site/lp-meu-bot-video.html"];
/** O caminho pedido é de uma página fora do ar? Vale para todas as formas do caminho do arquivo (`ehUmDosArquivos`). */
export const paginaForaDoAr = (caminho: string): boolean => ehUmDosArquivos(PAGINAS_FORA_DO_AR, caminho);
