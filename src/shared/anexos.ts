/**
 * Anexos na conversa (add-on `meu-bot-anexos`): o que o main e a janela precisam combinar. A regra do main está em
 * src/main/conversa/anexos-core.ts; a da janela em src/renderer/lib/anexos-core.ts.
 */
/** O add-on que libera os anexos (licença da conta). */
export const ADDON_ANEXOS = "meu-bot-anexos";
/** A página dele no Marketplace (console da conta), quando o catálogo não traz o slug. */
export const SLUG_ANEXOS = "anexos";
/** Arquivos por mensagem. */
export const ANEXOS_MAX = 10;
/** Tamanho de cada arquivo: acima disso a cópia por scp e a leitura pelo Claude Code não valem a espera. */
export const ANEXO_MAX_BYTES = 30 * 1024 * 1024;
