/**
 * "Acesso pela web" (add-on meu-bot-acesso-web), a parte da janela sem DOM: o cartão da página Módulos (bloco
 * Adicionais), o sinal da lateral e as frases da lista de navegadores. Testável com node --test.
 */
import type { AcessoWebEstado, AoEncerrar } from "../../shared/ipc";
import { SLUG_ACESSO_WEB } from "../../shared/acesso-web.js";
import type { VistaCartaoAnexos } from "./anexos-core.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_ACESSO_WEB = "Use este meu-bot pelo celular, numa página da web, sem instalar app: leia, responda e pare o agente.";

/** O cartão. null = não aparece: a conta não tem o adicional e ele não está à venda neste canal. */
export function cartaoAcessoWeb(e: AcessoWebEstado): VistaCartaoAnexos | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_ACESSO_WEB);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : "Assinado na sua conta.";
    if (!e.ligado) return { selo: { texto: "Desligado", classe: "" }, linha: `${origem} Ligue para abrir este meu-bot no celular.`, acoes: [{ acao: "ligar", rotulo: "Permitir acesso pela web", principal: true }], caminho };
    const linha = e.conectado
      ? "No celular, abra o endereço abaixo e entre com esta mesma conta. Na primeira vez, este computador pergunta se pode."
      : "Ligado, mas sem conexão com o servidor agora. O meu-bot tenta de novo sozinho.";
    return { selo: { texto: e.conectado ? "Ligado" : "Sem conexão", classe: e.conectado ? "pill-on" : "" }, linha, acoes: [{ acao: "desligar", rotulo: "Desligar", principal: false }], caminho };
  }
  if (e.aVenda === null) return null;
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo, linha: `Adicional de ${p} por mês, à parte do plano (o Pro não o inclui). O pagamento abre no navegador; assinou, é só ligar aqui.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }], caminho,
  };
}

/** "Manter acordado": o que vale agora. A tampa fechada dorme de qualquer jeito, e isso precisa estar dito. */
export const frasesDoSono = (e: AcessoWebEstado): string => (e.acordado && !e.naTomada ? "Agora está na bateria: ele pode dormir. " : "") + "Só na tomada; a tela pode apagar. Com a tampa do notebook fechada, ele dorme.";
export const AO_ENCERRAR: readonly [AoEncerrar, string][] = [["perguntar", "Perguntar"], ["fundo", "Continuar em segundo plano"], ["tudo", "Encerrar tudo"]];

/** O sinal da lateral, enquanto alguém usa este computador pelo celular; null = ninguém. */
export function sinalDaWeb(e: AcessoWebEstado | null): string | null {
  const dentro = e?.navegadores.filter((n) => n.dentro) ?? [];
  return dentro.length === 0 ? null : dentro.length === 1 ? `Em uso pela web: ${dentro[0]!.nome}` : `Em uso pela web: ${dentro.length} navegadores`;
}

/** "usando agora", "último acesso hoje, 14:02" ou "último acesso em 28/12/2026". */
export function ultimoAcesso(n: { vistoEm: string; dentro: boolean }, agora = new Date()): string {
  if (n.dentro) return "usando agora";
  const d = new Date(n.vistoEm);
  return d.toDateString() === agora.toDateString()
    ? `último acesso hoje, ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : `último acesso em ${d.toLocaleDateString("pt-BR")}`;
}
