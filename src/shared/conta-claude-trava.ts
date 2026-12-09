/**
 * Quem tira uma conta do Claude da máquina do produto. Puro: a tela (o que mostra) e o main (o que recusa) usam a
 * mesma regra; testável com node --test.
 *
 * No app que abre direto na máquina do produto (`maquinaFixa`, como o Claude Code Compartilhado), sair do login do
 * Claude Code ou remover uma conta do Claude é só do super admin. Para os outros, o app não oferece "sair" (linha da
 * lateral, tutorial 1 e o "Refazer do zero" dele, "Sair" e "Remover" do tutorial 2, "Resetar tutoriais") e o main
 * recusa por baixo. Entrar, conferir, ligar e desligar do rodízio, ordenar e adicionar conta continuam valendo.
 * Nos outros apps (a máquina é da própria pessoa) nada trava.
 */
export type PapelDaConta = "super" | "admin" | null | undefined;
export const contaDoClaudeTravada = (c: { maquinaFixa: string | null }, papel: PapelDaConta): boolean => c.maquinaFixa !== null && papel !== "super";
/** O que a tela diz no lugar dos botões, e o que o main responde a quem tenta por outro caminho. */
export const SO_SUPER_TIRA_CONTA = "Só um super admin remove contas do Claude nesta máquina.";
