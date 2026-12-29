'use strict';
/**
 * Duas escolhas da pessoa sobre como o Claude trabalha num turno: o esforço (quanto ele pensa antes de responder,
 * cabeçalho X-Meu-Bot-Claude-Effort) e o modo Planejar (perfil `planejar` do server.js). Parte pura, com teste.
 */

/** Os níveis do `--effort` da CLI, do menor para o maior. O /status os manda ao app só quando a CLI aceita a opção. */
const NIVEIS = ['low', 'medium', 'high', 'xhigh', 'max'];
/** O nível pedido; null = sem pedido ou valor desconhecido (o turno vai com o padrão da conta). */
const lerPedido = (v) => (typeof v === 'string' && NIVEIS.includes(v) ? v : null);
/** A CLI aceita os cinco níveis? Desde a 2.1.111 (o `xhigh`); uma que não conhece a opção recusaria o turno inteiro. */
function cliTemEsforco(versao) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(versao || ''));
  if (!m) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return a > 2 || (a === 2 && (b > 1 || (b === 1 && c >= 111)));
}

/** As ferramentas do Planejar: ler arquivos e pesquisar na web. Nada que grave, rode comando ou chame outro agente. */
const SO_LEITURA = 'Read,Grep,Glob,WebSearch,WebFetch';
const REGRA_PLANEJAR = 'Você está no modo Planejar: estude o pedido e proponha um plano, sem executar nada. Neste turno só existem ferramentas de leitura e pesquisa na web. Se faltar uma decisão que só a pessoa pode tomar, pergunte. Senão, termine com o plano em passos numerados e curtos, dizendo o que vai mudar e como conferir. A pessoa executa pelo botão "Executar o plano", embaixo da conversa: não peça para ela trocar de modo nem de permissão.';

module.exports = { NIVEIS, SO_LEITURA, REGRA_PLANEJAR, lerPedido, cliTemEsforco };
