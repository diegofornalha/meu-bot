/**
 * Status line (add-on `meu-bot-statusline`): o que o main e a janela precisam combinar. O que se vende é a linha de
 * uso embaixo da conversa e o tutorial Status line; a coleta na máquina (statusline.sh, o cache de limites e o
 * /v1/meu-bot/status) continua de todos, porque as Contas Claude e os avisos de limite dependem dela. A regra de quem
 * tem está em src/main/agente/statusline-adicional-core.ts (conta) e em src/renderer/lib/pro.ts › statuslineAccess
 * (licença da máquina da janela).
 */
/** O add-on que libera a linha de uso (licença da conta ou da máquina; o Pro também libera). */
export const ADDON_STATUSLINE = "meu-bot-statusline";
/** A página dele no Marketplace (console da conta), quando o catálogo não traz o slug. */
export const SLUG_STATUSLINE = "statusline";
