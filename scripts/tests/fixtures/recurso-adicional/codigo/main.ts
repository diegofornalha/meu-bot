/**
 * Recurso de exemplo que é um adicional (testes do core), processo principal: nada. O contrato pede os dois lados; o
 * que este recurso faz mora na janela (pagina.ts).
 */
import type { AtivarRecurso } from "meu-bot/recurso-main";

export const ativar: AtivarRecurso = () => ({ encerrar() { /* nada foi iniciado */ } });
