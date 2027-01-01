/**
 * Status line (add-on `meu-bot-statusline`): o que o main e a janela precisam combinar. O que se vende é a linha de
 * uso embaixo da conversa e o tutorial Status line; a coleta na máquina (statusline.sh, o cache de limites e o
 * /v1/meu-bot/status) continua de todos, porque as Contas Claude e os avisos de limite dependem dela. É um adicional
 * com repositório (src/shared/adicionais.ts): a regra de quem tem (a conta, com o Pro incluindo, ou a licença da
 * máquina da janela), o cartão e o módulo que liga em cada máquina seguem o caminho único (src/main/licenca/adicional.ts).
 */
/** O add-on que libera a linha de uso: o nome dele na tabela dos adicionais. */
export const ADDON_STATUSLINE = "meu-bot-statusline";
/** O recado do portão do main (instalar pelo tutorial, escolher o que aparece) a quem não tem a Status line. */
export const STATUSLINE_REQUIRED_MSG = "A Status line é um adicional: assine em Módulos › Adicionais (o plano Pro também a inclui).";
/** E a quem tem, mas não ligou o módulo dela na máquina desta janela. */
export const STATUSLINE_SEM_MODULO_MSG = "A Status line não está ligada nesta máquina: instale ou ligue o módulo em Módulos › Adicionais › Status line e tente de novo.";
