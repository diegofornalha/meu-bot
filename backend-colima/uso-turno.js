'use strict';
/**
 * O que um turno da CLI gastou além de entrada e saída. O evento `result` do Claude Code traz, no `usage`, os tokens
 * de cache fora do `input_tokens` (`cache_read_input_tokens`, `cache_creation_input_tokens`) e, ao lado, o custo que
 * a própria CLI calcula a preço de API (`total_cost_usd`). O server.js guardava só entrada e saída, e a conversa do
 * app mostrava uma fração do que o turno leu. Aqui sai o complemento, que vai no chunk de uso em `x_meu_bot.uso`
 * (o `usage` do chunk segue igual, para os apps antigos).
 */
const natural = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

/** O `usage` do evento `result` com o custo junto, para viajar num objeto só até o fim do turno. */
function comCusto(usage, totalCostUsd) {
  if (!usage) return null;
  return typeof totalCostUsd === 'number' && Number.isFinite(totalCostUsd) && totalCostUsd > 0 ? { ...usage, total_cost_usd: totalCostUsd } : usage;
}

/** { cache_leitura, cache_escrita, custo_usd } só com o que houver; null = nada a acrescentar (provedor fora do Claude Code). */
function usoExtra(usage) {
  const u = usage || {};
  const extra = {};
  const leitura = natural(u.cache_read_input_tokens); const escrita = natural(u.cache_creation_input_tokens);
  if (leitura > 0) extra.cache_leitura = leitura;
  if (escrita > 0) extra.cache_escrita = escrita;
  if (typeof u.total_cost_usd === 'number' && Number.isFinite(u.total_cost_usd) && u.total_cost_usd > 0) extra.custo_usd = u.total_cost_usd;
  return Object.keys(extra).length === 0 ? null : extra;
}

module.exports = { comCusto, usoExtra };
