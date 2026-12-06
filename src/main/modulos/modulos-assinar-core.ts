/**
 * Comprar o add-on de um produto de módulos direto na página Módulos, em Este Mac e nas máquinas por SSH (parte pura,
 * testada em scripts/tests/modulos-assinar.test.mjs). O lado de I/O é o modulos-assinar.ts.
 *
 * - O que está à venda e por quanto vem do catálogo do ambiente, lido do `config.js` do console (o mesmo que o console
 *   e o Marketplace leem: conta-api/src/index.ts, `consolePagina`). Nada de preço fixo no app: muda o
 *   `ABACATEPAY_ADDONS` do Worker, muda a oferta aqui.
 * - "Assinar" é o `POST /conta/assinatura` com `{produto}` (conta-api/src/rotas/pagamentos.ts): a resposta vira o
 *   resultado que a página mostra, sem nenhum texto que mande a pessoa ao admin ou ao suporte (em Este Mac ninguém
 *   libera nada à mão: o webhook grava o add-on na licença da conta e o app relê).
 * - Numa máquina por SSH o pagamento é o mesmo (o add-on é da conta); o que falta depois dele é a licença da conta
 *   chegar à máquina, e isso o app faz sozinho (`conferirNaMaquinaRemota`), também sem admin.
 */
import type { ModuloAssinarResultado, ModuloConferirResultado } from "../../shared/ipc";

/** Um add-on à venda no ambiente, como a oferta da página o usa. */
export interface OfertaDoCatalogo { produto: string; rotulo: string; centavos: number; slug: string | null }

const PREFIXO = "window.MEU_BOT_CONTA = ";
const PRODUTO_RE = /^meu-bot-[a-z0-9-]{1,30}$/;
const SLUG_RE = /^[a-z0-9-]{1,60}$/;
const obj = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const lista = (v: unknown): unknown[] => { if (typeof v !== "string") return []; try { const j = JSON.parse(v) as unknown; return Array.isArray(j) ? j : []; } catch { return []; } };

/**
 * Os add-ons à venda, lidos do `config.js` do console (`window.MEU_BOT_CONTA = {…};`). Os campos `addons` e
 * `marketplace` vêm como JSON dentro de texto; `pagamentos` "1" = a venda está ligada. Qualquer coisa fora do formato
 * vira lista vazia (a página cai na mensagem sem oferta, nunca num preço inventado).
 */
export function ofertasDoConfigJs(texto: string): OfertaDoCatalogo[] {
  const t = texto.trim();
  if (!t.startsWith(PREFIXO)) return [];
  let cfg: Record<string, unknown> | null = null;
  try { cfg = obj(JSON.parse(t.slice(PREFIXO.length).replace(/;\s*$/, ""))); } catch { return []; }
  if (cfg === null || cfg.pagamentos !== "1") return [];
  const slugs = new Map<string, string>();
  for (const i of lista(cfg.marketplace)) {
    const x = obj(i);
    if (x !== null && typeof x.id === "string" && typeof x.slug === "string" && SLUG_RE.test(x.slug)) slugs.set(x.id, x.slug);
  }
  const out: OfertaDoCatalogo[] = [];
  for (const i of lista(cfg.addons)) {
    const a = obj(i);
    if (a === null || typeof a.nome !== "string" || !PRODUTO_RE.test(a.nome)) continue;
    const rotulo = typeof a.rotulo === "string" ? a.rotulo.trim().slice(0, 40) : "";
    const centavos = a.centavos;
    if (rotulo === "" || typeof centavos !== "number" || !Number.isInteger(centavos) || centavos <= 0) continue;
    out.push({ produto: a.nome, rotulo, centavos, slug: slugs.get(a.nome) ?? null });
  }
  return out;
}

/** Só a página de pagamento da AbacatePay abre no navegador (a mesma regra do Worker ao devolver a URL). */
export const urlDoCheckoutOk = (u: unknown): u is string => typeof u === "string" && u.length <= 2000 && /^https:\/\/([a-z0-9-]+\.)*abacatepay\.com\//.test(u);

const erroDoCorpo = (corpo: unknown): string => {
  const e = obj(corpo)?.erro;
  return typeof e === "string" ? e.trim().slice(0, 200) : "";
};
/** Texto que manda a pessoa ao admin ou ao suporte: no caminho de Este Mac ninguém libera à mão, então ele não aparece. */
const mandaAoSuporte = (s: string): boolean => /suporte|admin|fale com a gente/i.test(s);

/**
 * A resposta do `POST /conta/assinatura` como a página mostra. `status` 0 = sem resposta (rede, tempo). A URL só vale
 * se for da AbacatePay; quem abre o navegador é o main.
 */
export function respostaDoCheckout(status: number, corpo: unknown): { ok: true; url: string } | Exclude<ModuloAssinarResultado, { ok: true }> {
  const api = erroDoCorpo(corpo);
  if (status === 200) {
    const url = obj(corpo)?.url;
    return urlDoCheckoutOk(url) ? { ok: true, url } : { ok: false, motivo: "outro", erro: "o site não devolveu uma página de pagamento válida; tente de novo em instantes" };
  }
  if (status === 0) return { ok: false, motivo: "outro", erro: "sem resposta do site da conta; confira a internet e tente de novo" };
  if (status === 401 || status === 403) return { ok: false, motivo: "sem-sessao", erro: "a sessão da sua conta meu-bot acabou: entre de novo (menu da conta) e toque em Assinar" };
  if (status === 409) return { ok: false, motivo: "ja-tem", erro: api !== "" && !mandaAoSuporte(api) ? api : "a sua conta já tem esta assinatura" };
  if (status === 503) return { ok: false, motivo: "desligado", erro: "a venda pelo app está desligada neste ambiente agora; tente mais tarde ou veja no Marketplace" };
  if (status === 429) return { ok: false, motivo: "outro", erro: "muitas tentativas seguidas; espere um minuto e tente de novo" };
  if (status === 400) return { ok: false, motivo: "outro", erro: api !== "" && !mandaAoSuporte(api) ? api : "este item não está à venda aqui agora" };
  return { ok: false, motivo: "outro", erro: api !== "" && !mandaAoSuporte(api) ? api : `o pagamento não abriu (o site respondeu ${status}); tente de novo` };
}

/** O que `conferirNaMaquinaRemota` precisa do lado de I/O (modulos-assinar.ts); nos testes, dublês. */
export interface ConferenciaRemota {
  /** O rótulo do produto, para os recados. */
  rotulo: string;
  /** A conta logada (já relida na API); null = sem conta. */
  contaId: string | null;
  /** O add-on está na licença da conta, em dia. */
  naConta: boolean;
  /** Lê por SSH a licença da conta gravada na máquina: a conta dona dela (null = sem arquivo válido); null = a máquina não respondeu. */
  lerArquivo(): Promise<{ contaDoArquivo: string | null } | null>;
  /** A máquina já usa a licença desta conta: pede outra emissão agora. true = o arquivo da máquina mudou. */
  renovar(): Promise<boolean>;
  /** Vincula a máquina à conta e grava a licença nela. */
  vincular(): Promise<{ ok: true } | { ok: false; erro: string; semVaga?: string[]; motivo?: "sem-vaga" | "outra-conta" }>;
  /** Relê a licença em vigor da máquina: o produto libera? */
  liberado(): Promise<boolean>;
}

/**
 * "Já paguei, conferir" numa máquina por SSH. A espera automática chama isto a cada 5 s por até 10 min, e a API de
 * máquinas aceita 10 pedidos por minuto por conta: por isso, enquanto o add-on não está na licença da CONTA, a resposta
 * sai sem SSH e sem tocar na API de máquinas. Com o add-on na conta: a máquina que já usa a licença desta conta renova
 * agora; a que não usa é vinculada. Qualquer `problema` faz a tela parar a espera automática (ela não insiste).
 * `mudou`: o arquivo de licença da máquina foi regravado (a janela relê a licença).
 */
export async function conferirNaMaquinaRemota(d: ConferenciaRemota): Promise<{ resultado: ModuloConferirResultado; mudou: boolean }> {
  if (d.contaId === null || !d.naConta) return { resultado: { liberado: false }, mudou: false };
  const outro = (erro: string, mudou: boolean): { resultado: ModuloConferirResultado; mudou: boolean } => ({ resultado: { liberado: false, problema: { motivo: "outro", erro, ocupadas: [] } }, mudou });
  const arq = await d.lerArquivo();
  if (arq === null) return outro("a máquina não respondeu; confira se ela está no ar e tente de novo", false);
  let mudou = false;
  if (arq.contaDoArquivo === d.contaId) {
    mudou = await d.renovar();
    if (await d.liberado()) return { resultado: { liberado: true }, mudou };
  }
  // Sem a licença desta conta na máquina, ou a renovação não bastou (a máquina saiu da conta pelo console, ou a conta
  // está acima do limite): o vínculo resolve ou devolve o motivo exato.
  const v = await d.vincular();
  if (!v.ok) {
    if (v.motivo === undefined) return outro(v.erro, mudou);
    return { resultado: { liberado: false, problema: { motivo: v.motivo, erro: v.erro, ocupadas: v.semVaga ?? [] } }, mudou };
  }
  if (await d.liberado()) return { resultado: { liberado: true }, mudou: true };
  return outro(`a licença da sua conta foi gravada nesta máquina, mas o "${d.rotulo}" ainda não aparece nela; espere um minuto e confira de novo`, true);
}
