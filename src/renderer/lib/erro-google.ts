/**
 * Erros da Conta Google vindos do main, em frase e em decisão (parte pura, testada). O main lança códigos
 * (GOOGLE_CONTA_DESCONECTADA, PRO_REQUIRED, GMAIL_SEM_PERMISSAO); as páginas E-mail e Conta Google mapeavam cada uma
 * por si e, quando o token caía no meio da sessão, continuavam com o status "conectada" em cache mostrando só o texto.
 * Aqui o mesmo mapa serve a todas e `statusAposErro` vira o status para "desconectada", para a página desenhar o
 * cartão com "Abrir a Conta Google / Entrar com Google" em vez de uma frase sem saída.
 */
import type { GoogleContaStatus } from "../../shared/ipc";
import { ipcErrorText } from "./ipc-error.js";

export const CODIGO_DESCONECTADA = "GOOGLE_CONTA_DESCONECTADA";

export const ehContaDesconectada = (e: unknown): boolean => ipcErrorText(e) === CODIGO_DESCONECTADA;

/** O código do main em frase; o que não é código passa como veio (já sem o prefixo do Electron). */
export const erroGoogleTexto = (e: unknown): string => ipcErrorText(e)
  .replace(/^GOOGLE_CONTA_DESCONECTADA$/, "a conta Google desconectou; entre de novo")
  .replace(/^PRO_REQUIRED$/, "esta máquina não tem o plano Pro")
  .replace(/^GMAIL_SEM_PERMISSAO$/, "a autorização desta conta é de antes da lixeira: reconecte a Conta Google uma vez");

/** O aviso de "a conta desconectou" está na tela (`caiu`) e chegou um status conectado: a página apaga o aviso. */
export const contaVoltou = (caiu: boolean, st: GoogleContaStatus | null): boolean => caiu && st?.conectado === true;

/** Depois de um erro de conta desconectada, o status que a página deve mostrar (o main já apagou o token). */
export function statusAposErro(status: GoogleContaStatus | null, e: unknown): GoogleContaStatus | null {
  if (status === null || !ehContaDesconectada(e)) return status;
  return { ...status, conectado: false, conectando: false, precisaReconectar: false, perfil: null, escopos: [] };
}

/**
 * O que a página mostra no lugar de "Entrar com Google" conforme o login: esperando (com o botão que reabre a aba, para
 * quem a fechou ou não a viu abrir), falhou (o motivo e "Tentar de novo") ou ainda não tentou. Antes, o clique mostrava
 * só "login aberto no Navegador; conclua lá e volte", e clicar de novo não abria nada enquanto o login estava pendente.
 */
export function loginGoogleVista(st: Pick<GoogleContaStatus, "conectando" | "erroLogin">, entrar = "Entrar com Google"): { botao: string; texto: string | null; ruim: boolean } {
  if (st.conectando) return { botao: "Abrir o login de novo", texto: "Esperando você concluir o login no Navegador. Se a aba fechou ou não apareceu, abra de novo.", ruim: false };
  const erro = (st.erroLogin ?? "").trim();
  if (erro !== "") return { botao: "Tentar de novo", texto: `O login não foi concluído: ${erro}.`, ruim: true };
  return { botao: entrar, texto: null, ruim: false };
}
