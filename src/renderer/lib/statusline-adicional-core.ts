/**
 * Status line como adicional (add-on meu-bot-statusline), na janela: quando a linha de uso aparece, e o cartão da página
 * Módulos (bloco Adicionais), no molde do cartão da Fila. Sem DOM: testável com node --test.
 */
import type { StatuslineEstado } from "../../shared/ipc";
import { SLUG_STATUSLINE } from "../../shared/statusline.js";
import type { VistaCartaoAnexos } from "./anexos-core.js";
import type { ProAccess } from "./pro.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

/**
 * A linha de uso embaixo da conversa aparece com a status line liberada: pela conta (super admin, Pro ou o adicional;
 * o estado do main) ou pela licença da máquina desta janela (o Pro ou o adicional; `statuslineAccess`). Sem nenhum dos
 * dois, ou antes de o estado chegar, a linha fica escondida; os avisos de limite e as Contas Claude não dependem dela.
 */
export const statuslineAtiva = (e: StatuslineEstado | null, janela: ProAccess): boolean => janela === "ok" || (e !== null && e.liberado);

export const DESCRICAO_STATUSLINE = "A linha de uso embaixo da conversa: modelo, contexto, conta, sessão, semana e espaço, sempre à vista.";

/**
 * O cartão "Status line" da página Módulos (bloco Adicionais): liberada (sem ligar e desligar) ou a oferta. Liberada,
 * `podeEscolher` (o app instala na máquina, caps.install) põe "Escolher o que aparece", que abre o guia statusline: ele
 * está fora da lista de Tutoriais, e é o caminho de quem comprou até a escolha que a ficha do Marketplace promete.
 */
export function cartaoStatusline(e: StatuslineEstado, podeEscolher = false): VistaCartaoAnexos {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_STATUSLINE);
  if (e.liberado) {
    const origem = e.incluido ? "Incluída na sua conta de super admin." : e.peloPro ? "Incluída no seu plano Pro." : "Assinada na sua conta.";
    const acoes = podeEscolher ? [{ acao: "configurar" as const, rotulo: "Escolher o que aparece", principal: false }] : [];
    return { selo: { texto: "Ligado", classe: "pill-on" }, linha: `${origem} A linha de uso aparece embaixo de cada conversa.`, acoes, caminho };
  }
  const p = e.aVenda === null ? null : reais(e.aVenda.centavos);
  const selo = { texto: p === null ? "Adicional" : `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: p === null ? "Adicional à parte do plano (o Pro também a libera); veja no Marketplace." : `Adicional de ${p} por mês, à parte do plano (o Pro também a libera). O pagamento abre no navegador; assinou, a linha aparece sozinha.`,
    acoes: [
      p === null ? { acao: "marketplace", rotulo: "Ver no Marketplace", principal: true } : { acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true },
      { acao: "conferir", rotulo: "Já assinei: conferir", principal: false },
    ],
    caminho,
  };
}
