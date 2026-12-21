/**
 * Ações da interface que o controle externo pede por nome (25 nov), como trechos que o term-api.ts roda na janela do app
 * por `executeJavaScript`. A paleta de comandos fica em variáveis de módulo do renderer, fora do alcance de quem injeta:
 * o renderer ouve dois eventos do DOM (`meu-bot:comandos`, `meu-bot:comando`, em renderer.ts) e devolve no `detail`.
 * Sem canal de IPC novo: quem consegue disparar estes eventos já roda código na página. Puro, testado.
 */
import { literalJs } from "../navegador/nav-donos-core";

/** A lista inteira da paleta (ações, conversas, tutoriais, modelos), sem o corte de 30 da tela. */
export const LISTAR_COMANDOS = `(() => { const d = {}; document.dispatchEvent(new CustomEvent("meu-bot:comandos", { detail: d })); if (!Array.isArray(d.itens)) throw new Error("a interface não respondeu: a janela ainda está carregando?"); return d.itens; })()`;

/** Roda a ação com esse id (os de `comando_listar`); id desconhecido é erro, não silêncio. */
export const rodarComando = (id: string): string => `(() => { const d = { id: ${literalJs(id)} }; document.dispatchEvent(new CustomEvent("meu-bot:comando", { detail: d })); if (d.achou !== true) throw new Error("comando desconhecido: veja os ids em comando_listar"); return true; })()`;

/**
 * Manda a mensagem na conversa da frente, pelo mesmo caminho da pessoa: o texto na caixa e o clique em Enviar (a bolha
 * aparece e a aba fica ocupada). Com o agente respondendo o botão vira "Parar": aí recusa, em vez de interromper.
 */
export const enviarMensagem = (texto: string): string => `(() => {
  const campo = document.getElementById("input"); const botao = document.getElementById("btn-send");
  if (!campo || !botao) throw new Error("esta janela não tem conversa");
  // Sem conversa na frente (uma página como o Navegador está à vista) o botão fica desligado; com o agente respondendo
  // a caixa fica desligada e o botão vira "Parar".
  if (botao.disabled) throw new Error("nenhuma conversa na frente: traga uma (ui_clicar na aba dela) ou abra outra (comando_rodar a:new)");
  if (campo.disabled || botao.classList.contains("btn-bad")) throw new Error("o agente ainda está respondendo nesta conversa: espere (conversa_ler diz ocupada) ou abra outra (comando_rodar a:new)");
  campo.value = ${literalJs(texto)}; campo.dispatchEvent(new Event("input", { bubbles: true }));
  botao.click();
  return true;
})()`;

/** O que a janela responde ao pedido de mandar numa conversa pelo id (o evento `meu-bot:enviar`, em conversa/envio.ts). */
export type EnvioPorId = "ok" | "fechada" | "ocupada" | "desconhecida";

/**
 * Manda a mensagem na conversa desse id (de conversas_listar) sem trazê-la para a frente: a pessoa segue na tela em que
 * está, a bolha aparece na aba dela e o ponto de "não lida" acende. Só vale para conversa aberta como aba; fechada,
 * arquivada ou com o agente respondendo é erro, com o que fazer.
 */
export const enviarNaConversa = (id: string, texto: string): string => `(() => {
  const d = { id: ${literalJs(id)}, texto: ${literalJs(texto)} };
  document.dispatchEvent(new CustomEvent("meu-bot:enviar", { detail: d }));
  if (d.resultado === "ok") return true;
  if (d.resultado === "ocupada") throw new Error("o agente ainda está respondendo nesta conversa: espere (conversa_ler diz ocupada)");
  if (d.resultado === "fechada") throw new Error("esta conversa não está aberta como aba: abra com comando_rodar c:" + d.id + " e mande de novo");
  if (d.resultado === "desconhecida") throw new Error("conversa não encontrada nesta janela: veja os ids em conversas_listar");
  throw new Error("a interface não respondeu: a janela ainda está carregando, ou este app é de antes do envio por id");
})()`;
