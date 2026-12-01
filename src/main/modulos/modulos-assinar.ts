/**
 * Comprar o add-on de um produto de módulos direto na página Módulos (lado de I/O; a parte pura é o
 * modulos-assinar-core.ts). Só em Este Mac: a licença dali é a da conta meu-bot (`licencaDaConta`), então o caminho
 * inteiro é da própria pessoa: assinar → checkout no navegador → o webhook da AbacatePay grava o add-on na licença da
 * conta → o app relê a conta e a página libera. Nas máquinas por SSH a licença é o licenca.json que o admin grava, e a
 * página mantém o aviso de sempre.
 *
 * O checkout abre no navegador padrão (`shell.openExternal`), como o login da conta e o console ("Plano e pagamento",
 * "Marketplace"): a página da AbacatePay é de fora, pede cartão ou Pix, e no navegador a pessoa tem o gerenciador de
 * senhas e o app do banco à mão; a volta do pagamento cai no console, que também é aberto no navegador.
 */
import { shell } from "electron";
import type { ModuloAssinarResultado, ModuloOferta } from "../../shared/ipc";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { atualizarConta, contaView, pedirCheckoutDoAddon } from "../conta/conta";
import { licencaDaConta } from "../licenca/licenca-maquina";
import { ofertasDoConfigJs, respostaDoCheckout, type OfertaDoCatalogo } from "./modulos-assinar-core";
import { produtoLiberado } from "./modulos";

/** O catálogo muda pouco: relido no máximo a cada 5 min (e de novo a cada abertura do app). */
const CATALOGO_MS = 5 * 60_000;
let catalogo: { em: number; console: string; ofertas: OfertaDoCatalogo[] } | null = null;

async function lerCatalogo(): Promise<OfertaDoCatalogo[]> {
  const origem = contaView().urlConsole;
  if (catalogo !== null && catalogo.console === origem && Date.now() - catalogo.em < CATALOGO_MS) return catalogo.ofertas;
  try {
    const r = await fetch(`${origem}/config.js`, { signal: AbortSignal.timeout(15_000), headers: { accept: "application/javascript" } });
    if (!r.ok) { log(`[modulos] catálogo à venda: ${origem}/config.js respondeu ${r.status}`); return catalogo?.ofertas ?? []; }
    const ofertas = ofertasDoConfigJs(await r.text());
    catalogo = { em: Date.now(), console: origem, ofertas };
    return ofertas;
  } catch (e) {
    log(`[modulos] catálogo à venda não veio: ${e instanceof Error ? e.message : String(e)}`);
    return catalogo?.ofertas ?? [];
  }
}

/** O que a página oferece para um produto ainda não liberado: em Este Mac, o add-on à venda (preço do catálogo). */
export async function ofertaDoProduto(host: string, produto: string): Promise<ModuloOferta> {
  if (host !== LOCAL_HOST) return { local: false, aVenda: null };
  const o = (await lerCatalogo()).find((x) => x.produto === produto) ?? null;
  return { local: true, aVenda: o === null ? null : { rotulo: o.rotulo, centavos: o.centavos, slug: o.slug } };
}

/** "Assinar": pede o checkout à API da conta e abre a página de pagamento no navegador. Só em Este Mac. */
export async function assinarProduto(host: string, produto: string): Promise<ModuloAssinarResultado> {
  if (host !== LOCAL_HOST) return { ok: false, motivo: "outro", erro: "a assinatura pelo app é só em Este Mac; nesta máquina a licença é a que o admin grava" };
  const resp = await pedirCheckoutDoAddon(produto);
  const r = respostaDoCheckout(resp.status, resp.corpo);
  if (!r.ok) { log(`[modulos] assinar ${produto}: ${r.motivo} (${r.erro})`); return r; }
  try { await shell.openExternal(r.url); } catch (e) { return { ok: false, motivo: "outro", erro: `não abri o navegador: ${e instanceof Error ? e.message : String(e)}` }; }
  log(`[modulos] assinar ${produto}: checkout aberto no navegador`);
  return { ok: true };
}

/** "Já paguei, conferir" (e a espera automática): relê a conta na API e diz se o produto já libera aqui. */
export async function conferirCompra(host: string, produto: string): Promise<{ liberado: boolean }> {
  if (host !== LOCAL_HOST) return { liberado: false };
  await atualizarConta();
  return { liberado: produtoLiberado(licencaDaConta(), host, produto) };
}
