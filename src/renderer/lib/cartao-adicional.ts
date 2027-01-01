/**
 * O cartão de um adicional na página Módulos (bloco Adicionais): o formato que a vista pura de cada um devolve (o
 * selo, a linha, os botões e a página dele no Marketplace) e que a página desenha (modulos/modulos-page.ts ›
 * cartaoDoAdicional). Morava em anexos-core.ts, com o nome do primeiro adicional que teve cartão. Só tipos.
 */

/**
 * O que um botão do cartão faz. "instalar" e "abrir" são do adicional que é também um módulo com repositório próprio
 * (o Tema pelo chat, as Sugestões e os da tabela, src/shared/adicionais.ts). "ligar-modulo": ligar o módulo de
 * repositório do adicional (na ficha dele), quando "ligar" já é o recurso (Acesso pela web). "desligar-modulo":
 * desligar o módulo nesta máquina, sem sair da lista (o mesmo caminho do Desligar da ficha, com a confirmação no
 * botão). "desligar" sozinho é o recurso que tem interruptor próprio: no Acesso pela web, bloquear o acesso.
 */
export type AcaoDoCartao = "assinar" | "marketplace" | "conferir" | "ligar" | "desligar" | "configurar" | "instalar" | "abrir" | "ligar-modulo" | "desligar-modulo";
export interface VistaDoCartao { selo: { texto: string; classe: "" | "pill-on" | "pill-off" }; linha: string; acoes: { acao: AcaoDoCartao; rotulo: string; principal: boolean }[]; caminho: string }

/**
 * O botão "Desligar" de todo cartão com o módulo ligado nesta máquina. A regra é uma só (decisão do dono em 31 dez
 * 2026): ligado tem Desligar, desligado tem Ligar, falta instalar tem Instalar, e "Desligar" quer dizer sempre o
 * módulo. scripts/tests/cartao-regra-unica.test.mjs percorre todas as vistas e cobra isso.
 */
export const DESLIGAR_MODULO = { acao: "desligar-modulo", rotulo: "Desligar", principal: false } as const;
