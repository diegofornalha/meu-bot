/**
 * "iPhone Duo first": toda tela do meu-bot nasce para o iPhone Duo (o dobrável) e o Mac herda os estados dele pela
 * largura da janela. Até `LIMITE_DUO_FECHADO` é o Duo fechado (uma coluna: a lista de conversas OU a conversa, com
 * voltar); acima, o Duo aberto (lista e conversa lado a lado). Regra pura, testada em scripts/tests/dobra.test.mjs.
 * 760 ≈ 260 da lista + 300 do mínimo da conversa + folga, o mesmo corte que a janela estreita já usava.
 */
export const LIMITE_DUO_FECHADO = 760;
/** Classe do body no Duo fechado; `LISTA_NA_TELA` marca, nesse estado, que a lista ocupa a tela no lugar da conversa. */
export const CLASSE_DUO_FECHADO = "duo-fechado";
export const CLASSE_LISTA_NA_TELA = "lista-na-tela";

export type EstadoDuo = "fechado" | "aberto";

/** Estado do Duo para uma largura em px CSS (a largura inválida conta como fechada: o lado seguro numa tela pequena). */
export const estadoDaLargura = (w: number): EstadoDuo => (!Number.isFinite(w) || w <= LIMITE_DUO_FECHADO ? "fechado" : "aberto");

/** A media query do mesmo corte, para o matchMedia do renderer (os dois nunca divergem). */
export const mediaDuoFechado = `(max-width: ${LIMITE_DUO_FECHADO}px)`;

/**
 * No Duo fechado, o ‹ ou Cmd+B: a lista fica na tela (true) ou sai para a conversa/página (false). `pedido` é o
 * `force` do toggle (undefined = alternar). Com nada na frente (nenhuma conversa nem página), a lista nunca sai: sem
 * ela a tela ficaria vazia, sem caminho de volta.
 */
export const listaNaTelaDoDuo = (pedido: boolean | undefined, listaVisivel: boolean, nadaNaFrente: boolean): boolean =>
  nadaNaFrente || (pedido ?? !listaVisivel);
