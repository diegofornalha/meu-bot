/** Selo e linha de prazo da conta meu-bot (menu da conta, molde Rambox): Pro ativo, Trial com dias, Free; vencidos avisam. Puro, testado. */
import type { ContaInfo } from "../../shared/ipc";
const DIA = 24 * 60 * 60 * 1000;
export interface ResumoPlano { selo: "pro" | "trial" | "free" | "addon"; rotulo: string; prazo: string | null; vencido: boolean }
/**
 * Apps que valem como plano à parte, com a sigla que o menu mostra. Quem tem um deles e não tem o Pro valendo vê a
 * sigla e o prazo DELE ("CCC até 10/01/2027"), e não o teste nem o Pro vencido, que não são o que a pessoa contratou.
 */
export const PLANOS_ADDON: Readonly<Record<string, string>> = { "meu-bot-compartilhado": "CCC" };
const dataBr = (ms: number): string => new Date(ms).toLocaleDateString("pt-BR");
/** O plano à parte que a conta tem (o primeiro de PLANOS_ADDON em `produtos`), com o prazo quando a API o manda; null sem nenhum. */
function planoAddon(c: Pick<ContaInfo, "licenca" | "addonsAte">, agora: number): ResumoPlano | null {
  const id = Object.keys(PLANOS_ADDON).find((p) => c.licenca.produtos.includes(p));
  if (id === undefined) return null;
  const sigla = PLANOS_ADDON[id]!, fim = Date.parse(c.addonsAte?.[id] ?? "");
  return { selo: "addon", rotulo: sigla, prazo: Number.isNaN(fim) || fim <= agora ? null : `${sigla} até ${dataBr(fim)}`, vencido: false };
}
/**
 * Selo e linha de prazo da conta: Pro (ativo), Trial (com dias), Free; trial ou Pro vencidos avisam; super admin,
 * "∞ sem prazo". Sem o Pro valendo, quem tem um plano à parte (PLANOS_ADDON) vê o dele.
 */
export function resumoPlano(c: Pick<ContaInfo, "licenca" | "addonsAte">, agora: number = Date.now()): ResumoPlano {
  const l = c.licenca;
  // Super admin: a API entrega o Pro sem prazo (`semPrazo`); nunca vence e não há data para contar.
  if (l.semPrazo === true) return { selo: "pro", rotulo: "Pro", prazo: "∞ sem prazo", vencido: false };
  const fim = Date.parse(l.expiresAt ?? l.trialEnd ?? "");
  const dias = Number.isNaN(fim) ? null : Math.ceil((fim - agora) / DIA);
  if (l.plan === "pro" && l.status === "active" && !(dias !== null && dias < 0)) return { selo: "pro", rotulo: "Pro", prazo: dias === null ? null : `Pro até ${dataBr(fim)}`, vencido: false };
  const addon = planoAddon(c, agora);
  if (addon !== null) return addon;
  if (l.status === "trialing") {
    if (dias === null) return { selo: "trial", rotulo: "Trial", prazo: "Período de teste", vencido: false };
    if (dias < 0) return { selo: "free", rotulo: "Free", prazo: `Teste venceu há ${-dias} dia${dias === -1 ? "" : "s"}`, vencido: true };
    return { selo: "trial", rotulo: "Trial", prazo: dias === 0 ? "Último dia de teste" : `${dias} dia${dias === 1 ? "" : "s"} de teste restante${dias === 1 ? "" : "s"}`, vencido: false };
  }
  if (l.plan === "pro" && l.status === "active" && dias !== null) return { selo: "free", rotulo: "Free", prazo: `Pro venceu há ${-dias} dia${dias === -1 ? "" : "s"}`, vencido: true };
  if (l.status === "expired") return { selo: "free", rotulo: "Free", prazo: "Plano expirado", vencido: true };
  return { selo: "free", rotulo: "Free", prazo: null, vencido: false };
}
