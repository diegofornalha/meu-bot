/**
 * Os arquivos da mensagem, a regra da janela que é de todos: quando uma mensagem pode sair e o que dizer a quem solta
 * um arquivo na caixa sem ninguém cuidando dos arquivos (a conta sem o adicional Anexos na conversa, ou o módulo dele
 * fora desta máquina). A lista de cada conversa, as etiquetas e os avisos do que fica de fora vêm do repositório do
 * adicional (meu-bot-modulos/meu-bot-anexos); os limites ele recebe do app. Puro: testável com node --test.
 */
import type { AdicionalEstado } from "../../shared/ipc";
import { reais } from "../modulos/modulos-oferta-core.js";

/** A mensagem pode sair: texto, ou ao menos um arquivo. */
export const podeEnviar = (texto: string, anexos: number): boolean => texto.trim() !== "" || anexos > 0;

/**
 * O que dizer a quem solta um arquivo na caixa sem os anexos ligados. "cartao": o aviso com o botão que leva à página
 * Módulos, onde se assina e se instala o módulo. "linha": uma linha de aviso, quando não há aonde levar. Quem mostra
 * o aviso lê o estado de novo, por trás, nos dois casos (conversa/anexos.ts): ele pode ter mudado por fora, e a oferta
 * que não veio (o catálogo lido sem rede) não fica colada. O caminho escrito no texto de graça acabou (decisão do dono,
 * 19 dez 2026).
 */
export type AvisoDoSoltar = { tipo: "cartao"; titulo: string; texto: string; botao: string } | { tipo: "linha"; texto: string };

/** `e`: o estado do adicional nesta janela (recursos/adicionais.ts); null = ainda não lido. */
export function avisoDoSoltar(e: AdicionalEstado | null): AvisoDoSoltar {
  if (e === null) return { tipo: "linha", texto: "Não consegui saber agora se a sua conta tem os anexos. Tente de novo em instantes." };
  if (e.liberado) {
    // Direito e módulo ligado, e ninguém cuidando: o recurso ainda está montando nesta janela, ou não montou.
    if (e.ligado) return { tipo: "linha", texto: "Os anexos estão ligados nesta máquina, mas ainda não abriram nesta janela. Tente de novo em instantes; se continuar, feche e abra o app." };
    return { tipo: "cartao", titulo: "Anexos na conversa: falta o módulo nesta máquina", texto: "Você já tem o adicional. Instale ou ligue o módulo dele em Módulos › Anexos na conversa e arraste o arquivo de novo.", botao: "Abrir Módulos" };
  }
  // Sem o direito e fora de venda neste canal, a página Módulos não tem o cartão dele: não há aonde levar.
  if (e.aVenda === null) return { tipo: "linha", texto: "Arrastar arquivos para a conversa é do adicional \"Anexos na conversa\", que não está liberado para você e não está à venda por este app agora." };
  const p = reais(e.aVenda.centavos);
  return {
    tipo: "cartao",
    titulo: `Anexos na conversa · ${p}/mês`,
    texto: `Arrastar arquivos para a conversa é o adicional "Anexos na conversa", ${p} por mês, à parte do plano. Assine na página Módulos e instale o módulo dele nesta máquina.`,
    botao: "Abrir Módulos",
  };
}
