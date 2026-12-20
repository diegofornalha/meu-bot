/**
 * Controle externo (MCP) como adicional (add-on meu-bot-controle-externo), a regra pela licença da conta: Pro OU o
 * adicional, e o super admin tem tudo; o teste grátis de 3 dias é Pro em vigor e também libera. Molde da Status line
 * (agente/statusline-adicional-core.ts). Puro: testável com node --test.
 */
import type { AcessoProduto } from "../licenca/licenca";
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
