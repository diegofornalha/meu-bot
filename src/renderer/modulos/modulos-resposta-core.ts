/**
 * O que o app conta de volta à página de um módulo (puro, testado).
 *
 * A página pede ações pelo `/__meu-bot/acao` e, por regra, não recebe resposta. A exceção é o clique da própria pessoa:
 * quando ela aprova na caixa de áudio do app, a página precisa saber para mostrar na hora que o pedido foi ao chat.
 * O app avisa com um evento na janela da página (`meu-bot:resposta`), e nada além disto vai junto: a ação, a
 * referência que a própria página mandou e o que a pessoa fez. Nenhum dado deste computador.
 */
export const REF_RE = /^[\w.-]{1,60}$/;

/** O JavaScript que o app roda na página (pelo <webview>), ou null se a referência não serve. */
export function codigoDaResposta(acao: "audio", ref: string, resultado: "aprovado"): string | null {
  if (!REF_RE.test(ref)) return null;
  return `window.dispatchEvent(new CustomEvent("meu-bot:resposta",{detail:${JSON.stringify({ acao, ref, resultado })}}))`;
}
