/**
 * Os arquivos da mensagem (adicional Anexos na conversa, add-on `meu-bot-anexos`): o que o main e a janela precisam
 * combinar. O que é de todos mora aqui no core: o clipe e o arrastar, levar o arquivo à máquina do agente, o bloco
 * no texto e a bolha (src/main/conversa/anexos-core.ts, src/renderer/conversa/anexos.ts). A lista de cada conversa
 * (as etiquetas acima da caixa) e os avisos do que fica de fora vêm do repositório do adicional
 * (meu-bot-modulos/meu-bot-anexos), como recurso do app, e os limites abaixo chegam a ele pelo contrato.
 */
/** O add-on que libera os anexos: a linha dele em ADICIONAIS_DO_APP (./adicionais.ts) diz o recurso, o módulo e o repositório. */
export const ADDON_ANEXOS = "meu-bot-anexos";
/** Arquivos por mensagem. */
export const ANEXOS_MAX = 10;
/** Tamanho de cada arquivo: acima disso a cópia por scp e a leitura pelo Claude Code não valem a espera. */
export const ANEXO_MAX_BYTES = 30 * 1024 * 1024;
