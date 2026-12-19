/**
 * "iPhone Duo first": toda tela do meu-bot nasce para o iPhone Duo (o dobrável) e o Mac herda os estados dele pela
 * largura da janela. Até `LIMITE_DUO_FECHADO` é o Duo fechado (uma coluna: a conversa, com a lista numa gaveta por
 * cima dela; no admin, ainda a lista OU a conversa, com voltar); acima, o Duo aberto (lista e conversa lado a lado).
 * Regra pura, testada em scripts/tests/dobra.test.mjs.
 * 760 ≈ 260 da lista + 300 do mínimo da conversa + folga, o mesmo corte que a janela estreita já usava.
 */
export const LIMITE_DUO_FECHADO = 760;
/** Classe do body no Duo fechado; `LISTA_NA_TELA` marca, nesse estado, que a lista está à mostra (gaveta aberta ou, no admin, a tela inteira). */
export const CLASSE_DUO_FECHADO = "duo-fechado";
export const CLASSE_LISTA_NA_TELA = "lista-na-tela";

export type EstadoDuo = "fechado" | "aberto";

/** Estado do Duo para uma largura em px CSS (a largura inválida conta como fechada: o lado seguro numa tela pequena). */
export const estadoDaLargura = (w: number): EstadoDuo => (!Number.isFinite(w) || w <= LIMITE_DUO_FECHADO ? "fechado" : "aberto");

/** A media query do mesmo corte, para o matchMedia do renderer (os dois nunca divergem). */
export const mediaDuoFechado = `(max-width: ${LIMITE_DUO_FECHADO}px)`;

/**
 * No Duo fechado, o botão da lista ou Cmd+B: a lista fica à mostra (true) ou sai (false). `pedido` é o `force` do
 * toggle (undefined = alternar). Na gaveta (19 dez 2026) a pessoa sempre pode fechá-la: atrás fica a conversa, a
 * página ou a tela de início, e o botão da barra a traz de volta. Sem gaveta (admin), a lista ocupa a tela inteira e,
 * com nada na frente (nenhuma conversa nem página), nunca sai: sem ela a tela ficaria vazia, sem caminho de volta.
 */
export const listaNaTelaDoDuo = (pedido: boolean | undefined, listaVisivel: boolean, nadaNaFrente: boolean, gaveta = false): boolean =>
  (!gaveta && nadaNaFrente) || (pedido ?? !listaVisivel);
