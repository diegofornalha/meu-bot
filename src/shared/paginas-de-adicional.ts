/**
 * Páginas de adicional do meu-bot (decisão do dono, 19 dez 2026). O meu-bot é o instalador de agentes: no plano grátis
 * a janela tem os Tutoriais, os Módulos e a instalação do agente (Hermes ou OpenClaw). O Acervo, a Conta Google, o
 * E-mail, o Computador e o Navegador são adicionais: cada página só existe na janela de quem tem o acesso, que é o Pro
 * em vigor (ele libera as cinco) ou o adicional da página. Sem o acesso a página não aparece: nem linha na lateral,
 * nem item na paleta, nem aba fixada. O ponto único continua sendo `paginaDoApp` (sem-paginas.ts), pelo
 * `caps.semPaginas` que a janela recalcula a cada licença lida (paginasDaLicenca, renderer.ts). O super admin vê as
 * cinco sempre. Puro, com teste (scripts/tests/paginas-de-adicional.test.mjs).
 *
 * Página de adicional não é módulo (vocabulário em docs/guia/modulos.md): ninguém a liga nem desliga na página Módulos;
 * ela aparece com o Pro ou com o adicional dela.
 *
 * Isto decide só o que a janela mostra. Usar o recurso continua travado onde já era: a página se bloqueia sozinha
 * (lib/pro.ts), o main recusa (licenca/acesso.ts) e a máquina também (backend-colima/licenca.js). E nada é apagado de
 * quem deixa de ter o acesso: as skills, a conta Google conectada e os dados ficam na máquina, e a página volta com ele.
 */
import { ADDON_ACERVO, ADDON_COMPUTADOR, ADDON_GOOGLE, ADDON_NAVEGADOR } from "./sem-paginas.js";

/**
 * O adicional que libera cada página, pelo nome que ele tem em ADDONS (src/main/app/variant-core.ts). A Conta Google e
 * o E-mail são um adicional só (o E-mail lê a Conta Google da máquina). Os cinco estão no catálogo (o Acervo, por
 * enquanto, só no staging: docs/planos/recursos-pagos.md).
 */
export const ADICIONAL_DA_PAGINA: Readonly<Record<string, string>> = {
  acervo: ADDON_ACERVO,
  "conta-google": ADDON_GOOGLE,
  gmail: ADDON_GOOGLE,
  computador: ADDON_COMPUTADOR,
  navegador: ADDON_NAVEGADOR,
};
export const PAGINAS_DE_ADICIONAL: readonly string[] = Object.keys(ADICIONAL_DA_PAGINA);
/** O adicional da página; null para a página que não é de adicional (Tutoriais, Módulos, Terminal…). */
export const adicionalDaPagina = (pagina: string): string | null => (Object.hasOwn(ADICIONAL_DA_PAGINA, pagina) ? ADICIONAL_DA_PAGINA[pagina]! : null);

/**
 * O app em que a página de adicional só existe com o acesso: o meu-bot da pessoa, estável e staging. Ficam de fora o
 * admin, o app de página única e os derivados (o Claude Code Compartilhado, o Vídeos…): neles quem decide as páginas é
 * a ficha do app (`semPaginas`), porque são outros produtos, para outro público (docs/PRODUTO.md).
 */
export const soComAdicional = (c: { variant: string; chat: boolean; supportAdmin: boolean; paginaUnica: unknown }): boolean =>
  c.chat && !c.supportAdmin && c.paginaUnica === null && (c.variant === "client" || c.variant === "client-staging");

/** O que a janela sabe na hora de decidir se uma página de adicional existe. */
export interface AcessoNaJanela {
  /** O acesso pela licença lida: "ok", uma recusa ("free", "expired", "assinatura") ou "unknown" (sem licença para ler). */
  acesso: string;
  /** As páginas presentes da última vez que a licença desta máquina foi lida nesta janela; null = nunca foi. */
  lembradas: readonly string[] | null;
  /** A licença já foi pedida nesta abertura? */
  perguntou: boolean;
  superAdmin: boolean;
}
/**
 * A página de adicional existe agora? Com a licença lida, vale ela. Sem licença para ler (a máquina não respondeu, ou a
 * janela acabou de abrir), vale o que a última leitura deixou lembrado: a lateral de quem comprou não pisca a cada
 * abertura nem perde a aba fixada, e a de quem não comprou não mostra a página nem por um instante. Na primeira
 * abertura depois desta regra (nada lembrado) a página fica como era até a licença chegar.
 */
export function paginaDeAdicionalPresente(o: AcessoNaJanela, pagina: string): boolean {
  if (o.superAdmin || o.acesso === "ok") return true;
  if (o.acesso !== "unknown") return false;
  if (o.lembradas !== null) return o.lembradas.includes(pagina);
  return !o.perguntou;
}
/**
 * O `semPaginas` que vale na janela: o da ficha (já sem a página que o adicional devolveu, `semPaginasComAddons`) mais,
 * no app de `soComAdicional`, as páginas de adicional que não estão presentes.
 */
export function semPaginasDaJanela(daFicha: readonly string[], soAdicional: boolean, presente: (pagina: string) => boolean): string[] {
  if (!soAdicional) return [...daFicha];
  return [...daFicha, ...PAGINAS_DE_ADICIONAL.filter((p) => !daFicha.includes(p) && !presente(p))];
}
/**
 * O que a janela grava para a próxima abertura, com a licença lida: as páginas que a LICENÇA libera. O papel de super
 * admin fica de fora de propósito: a lembrança é da máquina, e quem abrir o app nela depois (a mesma pessoa fora da
 * conta de super admin, ou outra) não pode ver as cinco páginas até a licença chegar.
 */
export const paginasALembrar = (acesso: (pagina: string) => string): string[] => PAGINAS_DE_ADICIONAL.filter((p) => acesso(p) === "ok");
/** Lê o que a janela lembrou (o texto gravado no localStorage); null = nada lembrado ou texto estragado. */
export function paginasLembradas(texto: string | null): string[] | null {
  if (texto === null) return null;
  try { const v: unknown = JSON.parse(texto); return Array.isArray(v) ? PAGINAS_DE_ADICIONAL.filter((p) => v.includes(p)) : null; } catch { return null; }
}
