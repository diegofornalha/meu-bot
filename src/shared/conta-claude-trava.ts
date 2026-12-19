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
/**
 * Tirar uma conta do rodízio do Claude Code Global (as contas que respondem por todos na máquina) pelo próprio app, sem
 * o meu-bot-admin: só o super admin, em qualquer app. A tela mostra o "Remover" só para ele, o main confere o papel na
 * conta na hora, e quem decide de verdade é a máquina (o que a conta-api disse a ela: `tira` em cada conta da lista).
 */
export const tiraContaDoRodizio = (papel: PapelDaConta): boolean => papel === "super";
/**
 * Mandar reler o uso de todas as contas do rodízio de uma vez (o "Conferir tudo" do topo da lista): só o super admin,
 * em qualquer app. A tela mostra o botão só para ele e só quando a máquina disse que ele pode (`confere` nas regras
 * do rodízio); o main confere o papel na conta na hora, e quem decide de verdade é a máquina.
 */
export const confereContasDoRodizio = (papel: PapelDaConta): boolean => papel === "super";
export const SO_SUPER_CONFERE_CONTAS = "Só um super admin confere todas as contas do Claude nesta máquina.";
/** O que a tela diz no lugar dos botões, e o que o main responde a quem tenta por outro caminho. */
export const SO_SUPER_TIRA_CONTA = "Só um super admin remove contas do Claude nesta máquina.";
