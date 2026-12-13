/**
 * O que a página Módulos mostra num produto ainda não liberado, e a espera depois de abrir o pagamento (parte pura,
 * testada em scripts/tests/modulos-assinar.test.mjs). Quem desenha é o modulos-page.ts.
 *
 * Nenhum texto manda ao admin ou ao suporte: a pessoa assina sozinha, em Este Mac e nas máquinas por SSH (o webhook
 * grava o add-on na conta e a página relê). Com o add-on à venda no ambiente, a oferta com o preço do catálogo; sem
 * ele, um aviso que manda ao Marketplace e deixa reconferir a conta.
 * - Este Mac: a licença é a da conta meu-bot; pago, está liberado.
 * - Máquina por SSH: pago, o app leva a licença da conta à máquina (main › modulos-assinar.ts). Quando o add-on já
 *   está na conta (comprado em outro lugar), a página oferece só "Liberar nesta máquina", sem cobrar de novo. Se a
 *   conta não tem vaga ou a máquina usa a licença de outra conta, `textoDoProblema` diz o que a pessoa pode fazer.
 */
import { textoDaPlataforma } from "../lib/plataforma.js";

export interface EntradaOferta {
  /** A janela é Este Mac (licença da conta). */
  local: boolean;
  liberado: boolean;
  /** Máquina por SSH: o add-on já está na licença da conta e falta só levá-la à máquina. */
  naConta?: boolean;
  /** O rótulo do produto no app ("Vídeos"), para quando o catálogo não respondeu. */
  rotulo: string;
  /** A oferta lida do catálogo do ambiente: undefined = ainda lendo; null = não está à venda. */
  aVenda: { rotulo: string; centavos: number } | null | undefined;
}
export type VistaOferta =
  | { tipo: "nada" }
  | { tipo: "lendo" }
  /** À venda: botão principal "Assinar", secundário "Ver no Marketplace". */
  | { tipo: "oferta"; texto: string; assinar: string; marketplace: string }
  /** Sem oferta: o texto, "Ver no Marketplace" e o botão que confere a conta. `principal`: o botão é o passo que falta (já pago, liberar na máquina). */
  | { tipo: "aviso"; texto: string; marketplace: string; conferir: string | null; principal: boolean };

/** R$ 197 / R$ 197,50 / R$ 1.997 (sem centavos quando é inteiro, como o Marketplace mostra). */
export function reais(centavos: number): string {
  const inteiro = Math.floor(centavos / 100), resto = centavos % 100;
  const milhar = String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${milhar}${resto === 0 ? "" : `,${String(resto).padStart(2, "0")}`}`;
}

const MARKETPLACE = "Ver no Marketplace";
/** A página do item no console (`/account/marketplace/<slug>`), ou a lista quando o item não tem página. */
export const caminhoDoMarketplace = (slug: string | null | undefined): string => (typeof slug === "string" && /^[a-z0-9-]{1,60}$/.test(slug) ? `/account/marketplace/${slug}` : "/account/marketplace");

export const LIBERAR_NA_MAQUINA = "Liberar nesta máquina";
export function vistaDaOferta(e: EntradaOferta): VistaOferta {
  if (e.liberado) return { tipo: "nada" };
  if (!e.local && e.naConta === true) return { tipo: "aviso", texto: `O "${e.aVenda?.rotulo ?? e.rotulo}" já está na sua conta meu-bot. Falta liberar nesta máquina: ela passa a usar a licença da sua conta, e os módulos liberam aqui sem reiniciar o app.`, marketplace: MARKETPLACE, conferir: LIBERAR_NA_MAQUINA, principal: true };
  if (e.aVenda === undefined) return { tipo: "lendo" };
  if (e.aVenda === null) {
    return e.local
      ? { tipo: "aviso", texto: `O "${e.rotulo}" ainda não está na sua conta meu-bot, e ele não está à venda pelo app agora. Veja no Marketplace; quando a assinatura estiver na sua conta, os módulos liberam aqui sozinhos.`, marketplace: MARKETPLACE, conferir: "Conferir minha conta", principal: false }
      : { tipo: "aviso", texto: `Os módulos do "${e.rotulo}" ainda não estão liberados nesta máquina, e ele não está à venda pelo app agora. Veja no Marketplace; quando a assinatura estiver na sua conta meu-bot, toque em "Conferir minha conta" e os módulos liberam aqui.`, marketplace: MARKETPLACE, conferir: "Conferir minha conta", principal: false };
  }
  const r = e.aVenda.rotulo;
  const texto = e.local
    ? textoDaPlataforma(`Assine o "${r}" para usar estes módulos neste Mac. O pagamento abre no navegador; assim que ele for confirmado, os módulos liberam aqui, sem reiniciar o app.`)
    : `Assine o "${r}" para usar estes módulos nesta máquina. O pagamento abre no navegador; assim que ele for confirmado, a licença da sua conta vai para esta máquina e os módulos liberam aqui, sem reiniciar o app.`;
  return { tipo: "oferta", texto, assinar: `Assinar ${r} · ${reais(e.aVenda.centavos)}/mês`, marketplace: MARKETPLACE };
}

/**
 * O add-on está pago, mas a licença da conta não chegou à máquina por SSH: o que aconteceu e o que a pessoa pode fazer.
 * `sem-vaga`: a conta já usa a licença em tantas máquinas quanto o plano cobre (`ocupadas` traz os nomes, se vieram).
 * `outra-conta`: a máquina usa a licença de outra conta meu-bot. `outro`: o recado do main (máquina fora do ar, rede).
 */
export function textoDoProblema(p: { motivo: "sem-vaga" | "outra-conta" | "outro"; erro: string; ocupadas: readonly string[] }, rotulo: string): string {
  if (p.motivo === "sem-vaga") {
    const onde = p.ocupadas.length === 0 ? "em outras máquinas" : `em ${p.ocupadas.join(", ")}`;
    return `O "${rotulo}" já está na sua conta, mas ela já usa a licença ${onde} e não tem vaga para esta. Tire a licença de uma delas (abra a máquina no meu-bot e, em Configurações › Sua conta, toque em "Tirar o Pro desta máquina") e depois toque em "${LIBERAR_NA_MAQUINA}".`;
  }
  if (p.motivo === "outra-conta") return `O "${rotulo}" já está na sua conta, mas esta máquina usa a licença de outra conta meu-bot. Quem entrou com aquela conta precisa tirar a licença daqui (Configurações › Sua conta); depois toque em "${LIBERAR_NA_MAQUINA}".`;
  const e = p.erro.trim().replace(/\.$/, "");
  return `Não consegui liberar o "${rotulo}" nesta máquina: ${e === "" ? "tente de novo em instantes" : e}.`;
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
