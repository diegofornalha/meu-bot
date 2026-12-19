/**
 * Anexos na conversa (add-on meu-bot-anexos), a regra da janela: juntar os arquivos escolhidos ou arrastados nos chips
 * da aba, o rótulo de cada chip, o que o clipe faz em cada estado e o texto da oferta. Puro: testável com node --test.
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

/** O clipe: anexar (com o adicional), mostrar a oferta (sem ele) ou esperar o estado (ainda não lido). */
export type AcaoDoClipe = "anexar" | "oferta" | "lendo";
export const acaoDoClipe = (e: AnexosEstado | null): AcaoDoClipe => (e === null ? "lendo" : e.liberado ? "anexar" : "oferta");
/** O title do clipe. */
export const tituloDoClipe = (e: AnexosEstado | null): string => (e?.liberado === true ? "Anexar arquivos" : "Anexar arquivos (adicional)");

/** O cartão da oferta dentro da conversa. */
export interface VistaOfertaAnexos { titulo: string; texto: string; assinar: string; caminho: string }
export function ofertaDosAnexos(e: AnexosEstado): VistaOfertaAnexos {
  const preco = e.aVenda === null ? null : reais(e.aVenda.centavos);
  const titulo = `Anexos na conversa${preco === null ? "" : ` · ${preco}/mês`}`;
  const base = "Anexe imagens, PDFs e qualquer arquivo à conversa, pelo clipe ou arrastando para a caixa: o bot lê cada arquivo antes de responder.";
  const texto = !e.logado ? `${base} É um adicional à parte do plano: entre na sua conta meu-bot para assinar.`
    : preco === null ? `${base} É um adicional à parte do plano; veja no Marketplace. Assinou, toque em "Já assinei: conferir" e o clipe libera aqui, sem reiniciar o app.`
      : `${base} É um adicional de ${preco} por mês, à parte do plano. O pagamento abre no navegador; assinou, o clipe libera aqui sem reiniciar o app.`;
  return { titulo, texto, assinar: preco === null ? "Ver no Marketplace" : `Assinar por ${preco}/mês`, caminho: caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_ANEXOS) };
}
