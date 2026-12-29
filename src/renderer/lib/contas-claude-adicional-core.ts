/**
 * Mais contas do Claude como adicional (add-on meu-bot-contas-claude), na janela: o cartão da página Módulos e o que a
 * lista de contas mostra no lugar do "Adicionar conta". Sem DOM: testável com node --test.
 */
import type { ContasClaudeView, MaisContasEstado } from "../../shared/ipc";
import { SLUG_CONTAS_CLAUDE, vereditoDaNovaConta } from "../../shared/contas-claude-adicional.js";
import type { VistaCartaoAnexos } from "./anexos-core.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_MAIS_CONTAS = "Entre com mais de uma conta do Claude e o agente alterna entre elas sozinho quando uma chega ao limite.";
/** Só com o adicional: nesta máquina a pessoa usa só a conta dela. Sem o estado ainda, ou fora de venda, vale o de sempre. */
export const soComAsMaisContas = (e: MaisContasEstado | null): boolean => e !== null && !e.liberado && e.aVenda !== null;

/** O cartão "Mais contas do Claude" da página Módulos (bloco Adicionais): liberado, ainda sem venda, ou a oferta. */
export function cartaoMaisContas(e: MaisContasEstado): VistaCartaoAnexos {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_CONTAS_CLAUDE);
  const gerenciar = { acao: "configurar" as const, rotulo: "Gerenciar contas", principal: false };
  if (e.liberado) {
    const linha = e.incluido ? "Incluído na sua conta de super admin."
      : e.peloTeste === true ? "Incluído no seu teste grátis. Quando ele acabar, a sua conta continua e as outras ficam pausadas."
      : e.peloPro ? "Incluído no seu plano Pro." : "Assinado na sua conta.";
    return { selo: { texto: "Ligado", classe: "pill-on" }, linha, acoes: [gerenciar], caminho };
  }
  if (e.aVenda === null) return { selo: { texto: "Liberado", classe: "pill-on" }, linha: "Por enquanto, liberado para todos.", acoes: [gerenciar], caminho };
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: `No plano gratuito você usa só a sua conta. Mais de uma é um adicional de ${p} por mês (o Pro também o libera). O pagamento abre no navegador; assinou, libera sozinho.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }, gerenciar],
    caminho,
  };
}

/** O recado e o botão da lista de contas. `oferta`: no lugar do "Adicionar conta"; `aviso`: junto dele, no teste grátis. */
export function adicionarNaLista(e: MaisContasEstado | null, v: ContasClaudeView, compartilhado: boolean): { oferta: { titulo: string; texto: string; botao: string } | null; aviso: string | null } {
  const nada = { oferta: null, aviso: null };
  if (e === null || e.aVenda === null) return nada;
  const r = vereditoDaNovaConta({ compartilhado, aVenda: true, liberado: e.liberado, contas: v.contas });
  if (r === "do-plano" && e.peloTeste === true) return { oferta: null, aviso: "As contas a mais valem durante o teste grátis. Quando ele acabar, a sua conta continua respondendo e as outras ficam pausadas até você assinar." };
  if (r !== "assinar") return nada;
  const n = v.contas.filter((c) => c.pausada === true).length;
  return {
    aviso: null,
    oferta: {
      titulo: n === 0 ? "Quer usar mais de uma conta?" : n === 1 ? "1 conta pausada" : `${n} contas pausadas`,
      texto: n === 0 ? "No plano gratuito você usa só a sua conta do Claude. Com o adicional, o agente alterna entre várias quando uma chega ao limite."
        : `O período que incluía mais contas acabou. ${n === 1 ? "Ela volta sozinha" : "Elas voltam sozinhas"} quando você assinar, sem entrar de novo.`,
      botao: `Ver o adicional · ${reais(e.aVenda.centavos)}/mês`,
    },
  };
}
