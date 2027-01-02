/**
 * Mais contas do Claude como adicional (add-on meu-bot-contas-claude), na janela: o cartão da página Módulos e o que a
 * lista de contas mostra no lugar do "Adicionar conta". Sem DOM: testável com node --test.
 */
import type { ContasClaudeView, MaisContasEstado } from "../../shared/ipc";
import { SLUG_CONTAS_CLAUDE, vereditoDaNovaConta } from "../../shared/contas-claude-adicional.js";
import type { VistaDoCartao } from "./cartao-adicional.js";
import { estadoDoModulo, ofertaDoCartao, type ModuloDoCartao } from "../modulos/cartao-do-modulo.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_MAIS_CONTAS = "Entre com mais de uma conta do Claude e o agente alterna entre elas sozinho quando uma chega ao limite.";
/** Só com o adicional: nesta máquina a pessoa usa só a conta dela. Sem o estado ainda, ou fora de venda, vale o de sempre. */
export const soComAsMaisContas = (e: MaisContasEstado | null): boolean => e !== null && !e.liberado && e.aVenda !== null;

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDasMaisContas = ModuloDoCartao;

/**
 * O cartão "Mais contas do Claude" da página Módulos (bloco Adicionais). À venda e sem o direito, é
 * a oferta. No resto (com o direito, ou fora de venda neste canal, quando é de todos), é o cartão do módulo, como o de
 * todo adicional (lib/cartao-adicional.ts › DESLIGAR_MODULO): o módulo diz em que máquina as contas a mais valem. Onde
 * ele não manda nas contas (`pedeModulo` false: o root, cujas contas atendem os outros usuários, ou o backend de
 * antes), é "Liberado". Sem ele ligado aqui, elas ficam pausadas e a conta da pessoa continua respondendo. "Gerenciar contas" abre a
 * lista, em qualquer estado.
 */
export function cartaoMaisContas(e: MaisContasEstado, naMaquina: ModuloDasMaisContas): VistaDoCartao {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_CONTAS_CLAUDE);
  const gerenciar = { acao: "configurar" as const, rotulo: "Gerenciar contas", principal: false };
  const origem = !e.liberado ? "Por enquanto, liberado para todos." : e.incluido ? "Incluído na sua conta de super admin."
    : e.peloTeste === true ? "Incluído no seu teste grátis. Quando ele acabar, a sua conta continua e as outras ficam pausadas."
    : e.peloPro ? "Incluído no seu plano Pro." : "Assinado na sua conta.";
  if (e.aVenda === null || e.liberado) {
    if (!e.pedeModulo) return { selo: { texto: "Liberado", classe: "pill-on" }, linha: origem, acoes: [gerenciar], caminho };
    return {
      ...estadoDoModulo(naMaquina, {
        origem, ligado: "", sempre: [gerenciar],
        falta: "Instale nesta máquina para usar mais de uma conta nela; sem o módulo, as contas a mais ficam pausadas e a sua continua respondendo.",
        desligado: "Ligue o módulo para as contas a mais voltarem ao rodízio desta máquina.",
      }), caminho,
    };
  }
  return { ...ofertaDoCartao(e, e.aVenda.centavos, (p) => `No plano gratuito você usa só a sua conta. Mais de uma é um adicional de ${p} por mês (o Pro também o libera). O pagamento abre no navegador; assinou, é só instalar aqui.`, [gerenciar]), caminho };
}

/**
 * O recado e o botão da lista de contas. `oferta`: no lugar do "Adicionar conta"; `aviso`: junto dele, no teste grátis.
 * `temModulo`: o módulo do adicional está ligado nesta máquina (o app anota, settings › modulosDoApp). Com o direito e
 * sem ele, a lista diz que falta instalar, no lugar de oferecer a assinatura que a pessoa já tem.
 */
export function adicionarNaLista(e: MaisContasEstado | null, v: ContasClaudeView, compartilhado: boolean, temModulo: boolean): { oferta: { titulo: string; texto: string; botao: string } | null; aviso: string | null } {
  const nada = { oferta: null, aviso: null };
  if (e === null) return nada;
  const temDireito = e.liberado || e.aVenda === null;
  const r = vereditoDaNovaConta({ compartilhado, aVenda: true, liberado: temDireito && (temModulo || !e.pedeModulo), contas: v.contas });
  if (r === "do-plano" && e.peloTeste === true) return { oferta: null, aviso: "As contas a mais valem durante o teste grátis. Quando ele acabar, a sua conta continua respondendo e as outras ficam pausadas até você assinar." };
  if (r !== "assinar") return nada;
  const n = v.contas.filter((c) => c.pausada === true).length;
  const titulo = n === 0 ? null : n === 1 ? "1 conta pausada" : `${n} contas pausadas`;
  // Tem o direito: o que falta é o módulo nesta máquina.
  if (temDireito) return {
    aviso: null,
    oferta: {
      titulo: titulo ?? "O Mais contas do Claude está desligado",
      texto: n === 0 ? "Para usar mais de uma conta nesta máquina, instale ou ligue o módulo Mais contas do Claude na página Módulos."
        : `O módulo Mais contas do Claude não está ligado nesta máquina. ${n === 1 ? "Ela volta sozinha" : "Elas voltam sozinhas"} quando você instalar ou ligar o módulo, sem entrar de novo.`,
      botao: "Abrir Módulos",
    },
  };
  return {
    aviso: null,
    oferta: {
      titulo: titulo ?? "Quer usar mais de uma conta?",
      texto: n === 0 ? "No plano gratuito você usa só a sua conta do Claude. Com o adicional, o agente alterna entre várias quando uma chega ao limite."
        : `O período que incluía mais contas acabou. ${n === 1 ? "Ela volta sozinha" : "Elas voltam sozinhas"} quando você assinar, sem entrar de novo.`,
      botao: e.aVenda === null ? "Ver o adicional" : `Ver o adicional · ${reais(e.aVenda.centavos)}/mês`,
    },
  };
}
