/**
 * O medidor de esforço do Claude como adicional (add-on meu-bot-esforco), na janela: o cartão da página Módulos. Quem
 * não tem o adicional não vê o botão na conversa (sem cadeado: decisão do dono), então a oferta mora só aqui. Antes da
 * venda só o super admin e a cortesia o têm, e só eles veem o cartão. Sem DOM: testável com node --test.
 */
import type { EsforcoEstado } from "../../shared/ipc";
import { SLUG_ESFORCO } from "../../shared/esforco-claude.js";
import type { VistaCartaoAnexos } from "./anexos-core.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_ESFORCO = "Veja e escolha quanto o Claude pensa antes de responder, do Baixo ao Máximo, em cada máquina.";
const ONDE = "O medidor fica ao lado do modelo, embaixo da caixa de escrever.";

/**
 * O cartão "Esforço do Claude" da página Módulos (bloco Adicionais): ligado para quem o tem, ou a oferta. null = não
 * aparece: a conta não tem o adicional e ele não está à venda neste canal (como o do Acesso pela web).
 */
export function cartaoEsforco(e: EsforcoEstado): VistaCartaoAnexos | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_ESFORCO);
  if (e.liberado) return { selo: { texto: "Ligado", classe: "pill-on" }, linha: `${e.incluido ? "Incluído na sua conta de super admin." : "Assinado na sua conta."} ${ONDE}`, acoes: [], caminho };
  if (e.aVenda === null) return null;
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: `Sem o adicional, o Claude responde no esforço Baixo, o que menos gasta o limite de uso. Com ele, você vê e escolhe o nível, do Baixo ao Máximo. São ${p} por mês, à parte do plano (o Pro não inclui). O pagamento abre no navegador; assinou, libera sozinho.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }],
    caminho,
  };
}
