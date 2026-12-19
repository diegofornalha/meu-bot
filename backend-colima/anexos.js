'use strict';
/**
 * Anexos na conversa (add-on meu-bot-anexos do app): o app manda, à parte do texto, os caminhos dos arquivos que a
 * pessoa anexou (`x_meu_bot_anexos`), já nesta máquina. No modo Conversa o Claude Code roda com
 * `--permission-mode default` em ~/chat-workspace e recusa ler fora dali; cada arquivo anexado ganha uma regra
 * `--allowedTools "Read(/<caminho>)"`, que libera a leitura daquele arquivo e de nenhum outro (nem os vizinhos da
 * mesma pasta). No modo Agente a leitura já passa; a regra não muda nada.
 */
const fs = require('fs');

/** Arquivos por mensagem (o mesmo limite do app, src/shared/anexos.ts). */
const ANEXOS_MAX = 10;

/**
 * Caracteres que a regra de caminho do Claude Code lê como padrão (sintaxe do gitignore) ou como o fim da regra
 * (`(` e `)`, comuns em "Captura de Tela (1).png"): vão escapados. A CLI ainda corta o valor de `--allowedTools` num
 * `)` seguido de espaço ("foto (2) final.png"), escapado ou não; esse espaço vira `?` (um caractere qualquer), que
 * casa o arquivo sem fechar a regra antes da hora (conferido no Claude Code 2.1.353).
 */
const escaparPadrao = (c) => c.replace(/[\\*?[\]!#()]/g, (x) => `\\${x}`).replace(/(\\\))\s/g, '$1?');

/**
 * As regras de leitura dos anexos: só caminhos absolutos de arquivos comuns que existem nesta máquina, sem repetir,
 * até `ANEXOS_MAX`. O resto é ignorado (um anexo que sumiu não derruba o turno: o Claude Code diz que não achou).
 * `existe` é injetável para o teste.
 */
function regrasDosAnexos(lista, existe = arquivoComum) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set();
  for (const c of lista) {
    if (vistos.size >= ANEXOS_MAX) break;
    if (typeof c !== 'string' || !c.startsWith('/') || c.length > 4096 || /[\0\n\r]/.test(c) || c.split('/').includes('..')) continue;
    if (!existe(c)) continue;
    vistos.add(c);
  }
  // O caminho absoluto na regra começa com "//" (um "/" só seria relativo à pasta das configurações).
  return [...vistos].map((c) => `Read(/${escaparPadrao(c)})`);
}

function arquivoComum(c) {
  try { return fs.statSync(c).isFile(); } catch (_) { return false; }
}

module.exports = { ANEXOS_MAX, regrasDosAnexos };
