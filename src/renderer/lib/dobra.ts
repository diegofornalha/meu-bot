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

/**
 * A lateral no Duo aberto (lateral nova, 19 dez 2026). Recolher a lista não a esconde: fica o trilho de ícones (a
 * máquina, a busca, as páginas, as conversas e o agente). Quem esconde a lateral inteira é o "recolher tudo" (Cmd+B),
 * e ao voltar ela reaparece como estava lembrada. No Duo fechado não há trilho: a lista é a gaveta, aberta ou não.
 */
export type PreferenciaDaLateral = "aberta" | "trilho";
export type EstadoDaLateral = PreferenciaDaLateral | "gaveta" | "escondida";
/** Classe do `#sidebar` enquanto ele é o trilho. */
export const CLASSE_TRILHO = "trilho";
/** Chaves do localStorage: a preferência, o "recolher tudo" e a chave de antes do trilho (lida uma vez, na falta da nova). */
export const CHAVE_LATERAL = { preferencia: "lateral", escondida: "lateralEscondida", antiga: "sidebarShown" } as const;

/** A preferência guardada. Sem a chave nova vale a antiga: lista à mostra ("1") segue aberta, o resto vira trilho. */
export const preferenciaDaLateral = (guardada: string | null, antiga: string | null): PreferenciaDaLateral =>
  guardada === "aberta" || guardada === "trilho" ? guardada : antiga === "1" ? "aberta" : "trilho";

/** O que a lateral mostra agora. `gavetaAberta` só conta no Duo fechado. */
export const estadoDaLateral = (preferencia: PreferenciaDaLateral, duo: EstadoDuo, tudoRecolhido: boolean, gavetaAberta = false): EstadoDaLateral =>
  duo === "fechado" ? (gavetaAberta ? "gaveta" : "escondida") : tudoRecolhido ? "escondida" : preferencia;

/** O botão da lista no Duo aberto: aberta e trilho se alternam; escondida volta ao que estava lembrado. */
export const proximaLateral = (estado: EstadoDaLateral, preferencia: PreferenciaDaLateral): PreferenciaDaLateral =>
  estado === "aberta" ? "trilho" : estado === "trilho" ? "aberta" : preferencia;
