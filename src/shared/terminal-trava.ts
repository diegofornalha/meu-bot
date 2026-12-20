/**
 * Quem abre o terminal na máquina do produto. Puro: a tela (o que mostra) e o main (o que recusa) usam a mesma regra;
 * testável com node --test.
 *
 * No app que abre direto na máquina do produto (`maquinaFixa`, como o Claude Code Compartilhado), a máquina é de
 * todos que usam o app, e o shell nela é só do super admin. Para os outros, o app não abre terminal por caminho
 * nenhum (Cmd+J, paleta, "Rodar no terminal" dos blocos de código, "Testar no terminal" dos tutoriais, tela dividida,
 * controle externo) e o main recusa por baixo (`term:open`). Nos outros apps (a máquina é da própria pessoa, ou o
 * suporte numa máquina que a pessoa liberou) nada muda.
 */
import type { PapelDaConta } from "./conta-claude-trava";
export const terminalTravado = (c: { maquinaFixa: string | null }, papel: PapelDaConta): boolean => c.maquinaFixa !== null && papel !== "super";
/** O que a tela diz no lugar do botão, e o que o main responde a quem tenta por outro caminho. */
export const SO_SUPER_ABRE_TERMINAL = "Só um super admin abre o terminal nesta máquina.";
