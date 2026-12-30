/**
 * Anexos na conversa (add-on meu-bot-anexos), a regra da janela: juntar os arquivos escolhidos ou arrastados nos chips
 * da aba, o rótulo de cada chip, quando o clipe aparece, o que o arrastar faz em cada estado, o aviso na conversa e o
 * cartão da página Módulos. Puro: testável com node --test.
 */
import type { AnexoEscolhido, AnexosEstado } from "../../shared/ipc";
import { ANEXO_MAX_BYTES, ANEXOS_MAX, SLUG_ANEXOS } from "../../shared/anexos.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

/**
 * Junta os arquivos novos aos que a aba já tem: sem repetir o mesmo caminho, até `ANEXOS_MAX`, cada um até
 * `ANEXO_MAX_BYTES`. `recusa` diz por que algum ficou de fora (uma frase só), ou null.
 */
export function juntarAnexos(atuais: readonly AnexoEscolhido[], novos: readonly AnexoEscolhido[]): { lista: AnexoEscolhido[]; recusa: string | null } {
  const lista = [...atuais];
  let grande: string | null = null, sobrou = 0;
  for (const a of novos) {
    if (a.caminho === "" || lista.some((x) => x.caminho === a.caminho)) continue;
    if (a.bytes > ANEXO_MAX_BYTES) { grande ??= a.nome; continue; }
    if (lista.length >= ANEXOS_MAX) { sobrou++; continue; }
    lista.push(a);
  }
  const recusa = grande !== null ? `${grande} tem mais de ${ANEXO_MAX_BYTES / 1024 / 1024} MB e ficou de fora.`
    : sobrou > 0 ? `No máximo ${ANEXOS_MAX} arquivos por mensagem: ${sobrou === 1 ? "um ficou" : `${sobrou} ficaram`} de fora.` : null;
  return { lista, recusa };
}

/** Tamanho no chip: "820 B", "340 KB", "1,2 MB" (uma casa só abaixo de 10 MB). */
export function rotuloDoTamanho(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / 1024 / 1024;
  return `${mb < 10 ? mb.toFixed(1).replace(".", ",") : Math.round(mb)} MB`;
}

/** A mensagem pode sair: texto, ou ao menos um anexo. */
export const podeEnviar = (texto: string, anexos: number): boolean => texto.trim() !== "" || anexos > 0;

/** O clipe só existe com o adicional comprado e ligado neste app (página Módulos); fora disso a caixa fica como antes. */
export const clipeVisivel = (e: AnexosEstado | null): boolean => e !== null && e.liberado && e.ligado;

/**
 * Arquivo solto na caixa: vira chip (adicional ligado), pede para ligar (comprado e desligado), mostra a oferta (sem o
 * adicional) ou espera o estado (ainda não lido). O caminho escrito no texto de graça acabou (decisão do dono, 19 dez 2026).
 */
export type VistaDoSoltar = "anexar" | "ligar" | "oferta" | "lendo";
export const vistaDoSoltar = (e: AnexosEstado | null): VistaDoSoltar => (e === null ? "lendo" : !e.liberado ? "oferta" : e.ligado ? "anexar" : "ligar");

const preco = (e: AnexosEstado): string | null => (e.aVenda === null ? null : reais(e.aVenda.centavos));
export const DESCRICAO_ANEXOS = "Anexe imagens, PDFs e qualquer arquivo à conversa, pelo clipe ao lado do Novo ou arrastando para a caixa: o bot lê cada arquivo antes de responder.";

/** O aviso na conversa quando um arquivo é solto sem o adicional ligado: leva à página Módulos, onde se assina ou liga. */
export interface AvisoDoSoltar { titulo: string; texto: string; botao: string }
export function avisoDoSoltar(e: AnexosEstado, v: "ligar" | "oferta"): AvisoDoSoltar {
  if (v === "ligar") return { titulo: "Anexos na conversa: desligado", texto: "Você já tem o adicional. Ligue em Módulos › Anexos na conversa e arraste o arquivo de novo.", botao: "Abrir Módulos" };
  const p = preco(e);
  return {
    titulo: `Anexos na conversa${p === null ? "" : ` · ${p}/mês`}`,
    texto: `Arrastar arquivos para a conversa é o adicional "Anexos na conversa"${p === null ? "" : `, ${p} por mês`}, à parte do plano. Assine na página Módulos: depois é só ligar.`,
    botao: "Abrir Módulos",
  };
}

/** O cartão "Anexos na conversa" da página Módulos (bloco Adicionais). */
/** "instalar" e "abrir" são do adicional que é também um módulo com repositório próprio (o Tema pelo chat, modulos-tema-core.ts; as Sugestões, modulos-sugestoes-core.ts). */
/** "ligar-modulo": ligar o módulo de repositório do adicional (na ficha dele), quando "ligar" já é o recurso (Acesso pela web). */
export type AcaoDoCartao = "assinar" | "marketplace" | "conferir" | "ligar" | "desligar" | "configurar" | "instalar" | "abrir" | "ligar-modulo";
export interface VistaCartaoAnexos { selo: { texto: string; classe: "" | "pill-on" | "pill-off" }; linha: string; acoes: { acao: AcaoDoCartao; rotulo: string; principal: boolean }[]; caminho: string }
export function cartaoAnexos(e: AnexosEstado): VistaCartaoAnexos {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_ANEXOS);
  if (e.liberado) {
    const selo = e.ligado ? { texto: "Ligado", classe: "pill-on" as const } : { texto: "Desligado", classe: "" as const };
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.peloTeste === true ? "Incluído no seu teste grátis." : "Assinado na sua conta.";
    return e.ligado
      ? { selo, linha: `${origem} O clipe está ao lado do Novo e arrastar um arquivo para a caixa vira anexo.`, acoes: [{ acao: "desligar", rotulo: "Desligar", principal: false }], caminho }
      : { selo, linha: `${origem} Ligue para o clipe aparecer ao lado do Novo.`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }], caminho };
  }
  const p = preco(e);
  const selo = { texto: p === null ? "Adicional" : `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: p === null ? "Adicional à parte do plano; veja no Marketplace." : `Adicional de ${p} por mês, à parte do plano. O pagamento abre no navegador; assinou, é só ligar aqui.`,
    acoes: [
      p === null ? { acao: "marketplace", rotulo: "Ver no Marketplace", principal: true } : { acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true },
      { acao: "conferir", rotulo: "Já assinei: conferir", principal: false },
    ],
    caminho,
  };
}
