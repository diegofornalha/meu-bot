/** "Acesso pela web" (add-on `meu-bot-acesso-web`): o que o main e a janela precisam combinar. O Pro não o inclui. */
export const ADDON_ACESSO_WEB = "meu-bot-acesso-web";
/** A página dele no Marketplace (console da conta), quando o catálogo não traz o slug. */
export const SLUG_ACESSO_WEB = "acesso-pela-web";
/** O adicional existe neste app? Precisa de conversa; fica fora do app de máquina fixa (o Compartilhado) e do de página única. */
export const temAcessoWeb = (c: { chat: boolean; maquinaFixa: string | null; paginaUnica: string | null }): boolean => c.chat && c.maquinaFixa === null && c.paginaUnica === null;
