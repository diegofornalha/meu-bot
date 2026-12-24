/**
 * A página de vendas do meu-bot-video (agentesgrok.com/lp-meu-bot-video), do modelo public/site/lp-meu-bot-video.html.
 * O preço é o do item "videos" do Marketplace do ambiente: a página nunca anuncia um valor diferente do cobrado. Sem o
 * item à venda, o endereço cai na 404 do site. O download do app continua em /meu-bot-video (apps-pagina.ts).
 */
import { reais } from "./marketplace-pagina.js";

export const CAMINHO_VIDEO = "/lp-meu-bot-video";
export const SLUG_VIDEO = "videos";

export function paginaDoVideo(modelo: string, centavos: number): string {
  // A função no replace evita que o "$" do preço seja lido como padrão de substituição.
  const troca: Record<string, string> = { PRECO: reais(centavos), PRECO_NUM: String(centavos / 100), POR_8: reais(Math.round(centavos / 8)) };
  return modelo.replace(/<!-- MODELO[\s\S]*?-->\n/, "").replace(/\{\{(\w+)\}\}/g, (tudo, k: string) => troca[k] ?? tudo);
}

/**
 * Um vídeo do site com pedido parcial (Range). Os static assets respondem sempre 200 com o arquivo inteiro, e o Safari
 * (Mac e iPhone) não toca vídeo de servidor que não devolve 206. Só um intervalo por pedido; o que não for entendido
 * recebe o arquivo inteiro, como manda o HTTP.
 */
export async function comIntervalo(res: Response, range: string | null): Promise<Response> {
  if (res.status !== 200) return res;
  const h = new Headers(res.headers); h.set("accept-ranges", "bytes");
  const m = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (m === null || (m[1] === "" && m[2] === "")) return new Response(res.body, { status: 200, headers: h });
  const dados = await res.arrayBuffer(), total = dados.byteLength;
  const ini = m[1] === "" ? Math.max(0, total - Number(m[2])) : Number(m[1]);
  const fim = m[1] === "" || m[2] === "" ? total - 1 : Math.min(Number(m[2]), total - 1);
  if (ini >= total || ini > fim) { h.set("content-range", `bytes */${total}`); h.delete("content-length"); return new Response(null, { status: 416, headers: h }); }
  h.set("content-range", `bytes ${ini}-${fim}/${total}`); h.set("content-length", String(fim - ini + 1));
  return new Response(dados.slice(ini, fim + 1), { status: 206, headers: h });
}
