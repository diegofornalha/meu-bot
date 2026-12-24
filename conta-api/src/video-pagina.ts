/**
 * A página de vendas do meu-bot-video (agentesgrok.com/lp-meu-bot-video), do modelo public/site/lp-meu-bot-video.html.
 * O preço é o do item "videos" do Marketplace do ambiente: a página nunca anuncia um valor diferente do cobrado. Sem o
 * item à venda, o endereço cai na 404 do site. O download do app continua em /meu-bot-video (apps-pagina.ts).
 */
import { precoCheioDaOferta } from "./cortesia-paga-pagina.js";
import type { OfertaCortesiaPaga } from "./cortesia-paga-core.js";
import { reais } from "./marketplace-pagina.js";

export const CAMINHO_VIDEO = "/lp-meu-bot-video";
export const SLUG_VIDEO = "videos";

/**
 * `semana` é a cortesia paga do Vídeos (a primeira semana, vendida em /cortesia/videos). Com ela, saem os trechos
 * <!--MENSAL-->; sem ela (desligada no ambiente), saem os <!--SEMANA--> e a página vende só a assinatura.
 */
export function paginaDoVideo(modelo: string, centavos: number, semana: OfertaCortesiaPaga | null = null): string {
  // A função no replace evita que o "$" do preço seja lido como padrão de substituição.
  const troca: Record<string, string> = { PRECO: reais(centavos), PRECO_NUM: String(centavos / 100), POR_8: reais(Math.round(centavos / 8)) };
  if (semana !== null) Object.assign(troca, { SEMANA: reais(precoCheioDaOferta(semana)), SEMANA_PIX: reais(semana.centavos), DIAS: `${semana.dias} dia${semana.dias === 1 ? "" : "s"}` });
  const fora = semana === null ? /<!--SEMANA-->[\s\S]*?<!--\/SEMANA-->/g : /<!--MENSAL-->[\s\S]*?<!--\/MENSAL-->/g;
  return modelo.replace(fora, "").replace(/<!--\/?(?:SEMANA|MENSAL)-->/g, "").replace(/<!-- MODELO[\s\S]*?-->\n/, "").replace(/\{\{(\w+)\}\}/g, (tudo, k: string) => troca[k] ?? tudo);
}

/**
 * CONTORNO #9 (Cloudflare): os static assets respondem 200 com o arquivo inteiro a um pedido parcial (Range), e o
 * Safari (Mac e iPhone) não toca vídeo de servidor que não devolve 206 (sem issue).
 * O que fazemos: o Worker corta o intervalo do vídeo; intervalo inválido ou múltiplo recebe o arquivo inteiro (RFC 9110).
 * Sai quando: `env.ASSETS.fetch` com `Range: bytes=0-99` num .mp4 responder 206.
 * Tabela: docs/guia/contornos.md.
 */
export async function comIntervalo(res: Response, range: string | null): Promise<Response> {
  if (res.status !== 200) return res;
  const h = new Headers(res.headers); h.set("accept-ranges", "bytes");
  const m = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (m === null || (m[1] === "" && m[2] === "") || (m[1] !== "" && m[2] !== "" && Number(m[1]) > Number(m[2]))) return new Response(res.body, { status: 200, headers: h });
  const dados = await res.arrayBuffer(), total = dados.byteLength;
  const ini = m[1] === "" ? Math.max(0, total - Number(m[2])) : Number(m[1]);
  const fim = m[1] === "" || m[2] === "" ? total - 1 : Math.min(Number(m[2]), total - 1);
  if (ini >= total || ini > fim) { h.set("content-range", `bytes */${total}`); h.delete("content-length"); return new Response(null, { status: 416, headers: h }); }
  h.set("content-range", `bytes ${ini}-${fim}/${total}`); h.set("content-length", String(fim - ini + 1));
  return new Response(dados.slice(ini, fim + 1), { status: 206, headers: h });
}
