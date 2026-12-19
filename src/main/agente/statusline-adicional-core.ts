/**
 * Status line como adicional (add-on meu-bot-statusline), a regra pela licença da conta: Pro OU o adicional, e o super
 * admin tem tudo. A janela soma a licença da máquina dela (lib/pro.ts › statuslineAccess), para o Pro aplicado numa
 * máquina por SSH também valer. Puro: testável com node --test.
 */
import type { AcessoProduto } from "../licenca/licenca";
export { ADDON_STATUSLINE, SLUG_STATUSLINE } from "../../shared/statusline";

/** De onde vem a linha: incluída para o super admin, pelo Pro, assinada à parte, ou nenhuma (null). */
export type OrigemDaStatusline = "super" | "pro" | "adicional" | null;

/**
 * - Super admin (conta Pro sem prazo): incluída, mesmo com o catálogo do ambiente sem o produto.
 * - Pro em vigor na conta: incluída no plano.
 * - Os outros: só com o add-on em dia na licença da conta ("ok"; ausente, vencida ou sem licença lida = sem a linha).
 */
export function origemDaStatusline(addon: AcessoProduto, pro: boolean, superAdmin: boolean): OrigemDaStatusline {
  if (superAdmin) return "super";
  if (pro) return "pro";
  return addon === "ok" ? "adicional" : null;
}
