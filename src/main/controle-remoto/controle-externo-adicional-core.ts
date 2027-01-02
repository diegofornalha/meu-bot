/**
 * Controle externo (MCP) como adicional (add-on meu-bot-controle-externo), a regra pela licença da conta: Pro OU o
 * adicional, e o super admin tem tudo; o teste grátis de 3 dias é Pro em vigor e também libera. Puro: testável com
 * node --test.
 */
import type { AcessoProduto } from "../licenca/licenca";
import { paginaDoApp } from "../../shared/sem-paginas";
export { ADDON_CONTROLE_EXTERNO, SLUG_CONTROLE_EXTERNO } from "../../shared/controle-externo";

/** De onde vem o controle externo da pessoa: incluído para o super admin, pelo Pro, assinado à parte, ou nenhum (null). */
export type OrigemDoControleExterno = "super" | "pro" | "adicional" | null;

/**
 * - Super admin (conta Pro sem prazo): incluído, mesmo com o catálogo do ambiente sem o produto.
 * - Pro em vigor na conta (o teste grátis conta): incluído no plano.
 * - Os outros: só com o add-on em dia na licença da conta ("ok"; ausente, vencido ou sem licença lida = sem ele).
 * Os participantes do Claude Code Compartilhado seguem a mesma regra (decisão do dono, 20 dez 2026: compram à parte).
 */
export function origemDoControleExterno(addon: AcessoProduto, pro: boolean, superAdmin: boolean): OrigemDoControleExterno {
  if (superAdmin) return "super";
  if (pro) return "pro";
  return addon === "ok" ? "adicional" : null;
}

/**
 * Ligar o controle pede o módulo dele (o que o cartão da página Módulos instala)? Só onde dá para instalar: o app tem a
 * página Módulos. O app de administração fica de fora: é a ferramenta de quem administra, e as máquinas das janelas
 * dele são as dos clientes, onde ele não instala um módulo para uso próprio.
 */
export function pedeModuloDoControle(c: { supportAdmin: boolean; paginaUnica: string | null; semPaginas: readonly string[] }): boolean {
  if (c.supportAdmin) return false;
  return c.paginaUnica === null ? paginaDoApp(c.semPaginas, "modulos") : c.paginaUnica === "modulos";
}
/** O que o "ligar" responde sem o módulo (a seção de Configurações mostra a frase). */
export const ERRO_SEM_MODULO_DO_CONTROLE = "Falta instalar o módulo dele: na página Módulos, clique em Instalar no cartão Controle externo (MCP).";
