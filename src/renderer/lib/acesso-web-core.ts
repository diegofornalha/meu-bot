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

/**
 * "Permitir acesso remoto" (ou desligar) escrito na conversa. Só vale a mensagem inteira ser a ordem: "permitir acesso
 * remoto no servidor do cliente" é trabalho para o agente, e segue para ele. Quem reconhece é o app, no que a pessoa
 * digita; texto que o agente lê ou escreve nunca passa por aqui.
 */
const EDUCACAO = "(?:oi|ola|por favor|pfv|voce|eu|me|pode|poderia|consegue|quero|queria|gostaria de|preciso|agora|ja)";
const ACESSO = "(?:o |meu |o meu |um )?acesso (?:remoto(?: (?:pela web|pelo celular|pelo navegador))?|pela web|pelo celular|pelo navegador)";
const ORDEM = new RegExp(`^(?:${EDUCACAO} )*(?:(permitir|permita|permite|liberar|libere|libera|ligar|ligue|liga|ativar|ative|ativa|habilitar|habilite|habilita)|(desligar|desligue|desliga|desativar|desative|desativa|bloquear|bloqueie|bloqueia)) ${ACESSO}(?: (?:por favor|pfv|agora|aqui|do meu bot|deste computador|neste computador))*$`);
export function ordemDeAcesso(texto: string): "ligar" | "desligar" | null {
  if (texto.length > 120) return null;
  const m = ORDEM.exec(texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  return m === null ? null : m[1] !== undefined ? "ligar" : "desligar";
}
/** O que o app faz com a ordem. null = o recurso não existe para esta conta, e a mensagem segue para o agente. */
export function passoDaOrdem(e: AcessoWebEstado | null, ordem: "ligar" | "desligar" | null): "ligar" | "desligar" | "assinar" | null {
  if (e === null || ordem === null) return null;
  if (e.liberado) return ordem;
  return ordem === "ligar" && e.aVenda !== null ? "assinar" : null;
}
/** O que a conversa diz depois de "ligar": pode não ter ligado, se a pessoa cancelou a confirmação. */
export const avisoDaOrdem = (e: AcessoWebEstado): string => (e.ligado
  ? `Acesso pela web ligado. No celular, abra ${e.endereco} e entre com esta mesma conta. Na primeira vez, este computador pergunta se pode. Para desligar, escreva "desligar acesso remoto".`
  : "Acesso pela web desligado.");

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
