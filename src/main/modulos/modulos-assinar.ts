/**
 * Comprar o add-on de um produto de módulos direto na página Módulos (lado de I/O; a parte pura é o
 * modulos-assinar-core.ts). O caminho inteiro é da própria pessoa, sem admin: assinar → checkout no navegador → o
 * webhook da AbacatePay grava o add-on na licença da conta → o app relê a conta e a página libera.
 * - Este Mac: a licença dali é a da conta meu-bot (`licencaDaConta`); relida a conta, está liberado.
 * - Máquina por SSH: a licença da conta chega à máquina no `licenca-conta.json` assinado (licenca-conta.ts), que o
 *   backend soma à do admin. Com o add-on na conta, o app renova a licença da máquina (se ela já usa a desta conta) ou
 *   a vincula, e relê. Sem vaga na conta, ou máquina com a licença de outra conta: a página diz o que fazer.
 *
 * O checkout abre no navegador padrão (`shell.openExternal`), como o login da conta e o console ("Plano e pagamento",
 * "Marketplace"): a página da AbacatePay é de fora, pede cartão ou Pix, e no navegador a pessoa tem o gerenciador de
 * senhas e o app do banco à mão; a volta do pagamento cai no console, que também é aberto no navegador.
 */
import { shell } from "electron";
import type { ModuloAssinarResultado, ModuloConferirResultado, ModuloOferta } from "../../shared/ipc";
import { LOCAL_HOST } from "../maquina/localBackend";
import { log } from "../maquina/tunnel";
import { atualizarConta, contaView, pedirCheckoutDoAddon } from "../conta/conta";
import { verificaLicencaAssinada } from "../conta/licenca-assinada-core";
import { acessoAddonNaLicenca } from "../licenca/licenca";
import { lerLicencaDaContaNaMaquina, renovarSePreciso, usarProDaConta } from "../licenca/licenca-conta";
import { lerLicenca, licencaDaConta } from "../licenca/licenca-maquina";
import { caps } from "../app/variant";
import { conferirNaMaquinaRemota, ofertasDoConfigJs, respostaDoCheckout, type OfertaDoCatalogo } from "./modulos-assinar-core";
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

/** O add-on está na licença da conta meu-bot, em dia (a cópia que o app tem; `atualizarConta` a relê). */
const naConta = (produto: string): boolean => acessoAddonNaLicenca(licencaDaConta(), produto) === "ok";

/**
 * O que a página oferece para um produto ainda não liberado: o add-on à venda (preço do catálogo), em Este Mac e nas
 * máquinas por SSH. Numa máquina por SSH, `naConta` diz que o add-on já foi pago e falta só liberar nela.
 */
export async function ofertaDoProduto(host: string, produto: string): Promise<ModuloOferta> {
  const o = (await lerCatalogo()).find((x) => x.produto === produto) ?? null;
  return { local: host === LOCAL_HOST, naConta: host !== LOCAL_HOST && naConta(produto), aVenda: o === null ? null : { rotulo: o.rotulo, centavos: o.centavos, slug: o.slug } };
}

/** "Assinar": pede o checkout à API da conta e abre a página de pagamento no navegador. O add-on é da conta: vale para Este Mac e para a máquina por SSH. */
export async function assinarProduto(produto: string): Promise<ModuloAssinarResultado> {
  const resp = await pedirCheckoutDoAddon(produto);
  const r = respostaDoCheckout(resp.status, resp.corpo);
  if (!r.ok) { log(`[modulos] assinar ${produto}: ${r.motivo} (${r.erro})`); return r; }
  try { await shell.openExternal(r.url); } catch (e) { return { ok: false, motivo: "outro", erro: `não abri o navegador: ${e instanceof Error ? e.message : String(e)}` }; }
  log(`[modulos] assinar ${produto}: checkout aberto no navegador`);
  return { ok: true };
}

/**
 * "Já paguei, conferir" (e a espera automática): relê a conta na API e diz se o produto já libera aqui. Numa máquina
 * por SSH, com o add-on na conta, leva a licença da conta à máquina (`conferirNaMaquinaRemota`); `mudou` = o arquivo
 * de licença da máquina foi regravado.
 */
export async function conferirCompra(host: string, produto: string): Promise<{ resultado: ModuloConferirResultado; mudou: boolean }> {
  await atualizarConta();
  if (host === LOCAL_HOST) return { resultado: { liberado: produtoLiberado(licencaDaConta(), host, produto) }, mudou: false };
  const liberado = async (): Promise<boolean> => produtoLiberado(await lerLicenca(host), host, produto);
  const r = await conferirNaMaquinaRemota({
    rotulo: caps().addons.find((a) => a.nome === produto)?.rotulo ?? produto,
    contaId: contaView().conta?.id ?? null,
    naConta: naConta(produto),
    lerArquivo: async () => {
      const a = await lerLicencaDaContaNaMaquina(host);
      if (a === null) return null;
      const v = a.maquina === null ? null : verificaLicencaAssinada(a.arquivo, { maquina: a.maquina });
      return { contaDoArquivo: v !== null && v.ok ? v.payload.conta.id : null };
    },
    renovar: () => renovarSePreciso(host, Date.now(), { agora: true }),
    vincular: async () => { const v = await usarProDaConta(host, async () => null); return v.ok ? { ok: true } : v; },
    liberado,
  });
  if (r.resultado.problema !== undefined) log(`[modulos] conferir ${produto} em ${host}: ${r.resultado.problema.motivo} (${r.resultado.problema.erro})`);
  else if (r.resultado.liberado) log(`[modulos] conferir ${produto} em ${host}: liberado${r.mudou ? " (licença da conta gravada na máquina)" : ""}`);
  return r;
}
