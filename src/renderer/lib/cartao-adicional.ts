/**
 * O cartão de um adicional na página Módulos (bloco Adicionais): o formato que a vista pura de cada um devolve (o
 * selo, a linha, os botões e a página dele no Marketplace) e que a página desenha (modulos/modulos-page.ts ›
 * cartaoDoAdicional). Morava em anexos-core.ts, com o nome do primeiro adicional que teve cartão. Só tipos.
 */

/**
 * O que um botão do cartão faz. "instalar" e "abrir" são do adicional que é também um módulo com repositório próprio
 * (o Tema pelo chat, as Sugestões e os da tabela, src/shared/adicionais.ts). "ligar-modulo": ligar o módulo de
 * repositório do adicional (na ficha dele), quando "ligar" já é o recurso (Acesso pela web).
 */
export type AcaoDoCartao = "assinar" | "marketplace" | "conferir" | "ligar" | "desligar" | "configurar" | "instalar" | "abrir" | "ligar-modulo";
export interface VistaDoCartao { selo: { texto: string; classe: "" | "pill-on" | "pill-off" }; linha: string; acoes: { acao: AcaoDoCartao; rotulo: string; principal: boolean }[]; caminho: string }
