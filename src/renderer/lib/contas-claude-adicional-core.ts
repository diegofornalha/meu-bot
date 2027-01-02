/**
 * Mais contas do Claude como adicional (add-on meu-bot-contas-claude), na janela: o cartão da página Módulos e o que a
 * lista de contas mostra no lugar do "Adicionar conta". Sem DOM: testável com node --test.
 */
import type { ContasClaudeView, MaisContasEstado } from "../../shared/ipc";
import { SLUG_CONTAS_CLAUDE, vereditoDaNovaConta } from "../../shared/contas-claude-adicional.js";
import { DESLIGAR_MODULO, type VistaDoCartao } from "./cartao-adicional.js";
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import { situacao } from "../modulos/modulos-ficha.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_MAIS_CONTAS = "Entre com mais de uma conta do Claude e o agente alterna entre elas sozinho quando uma chega ao limite.";
/** Só com o adicional: nesta máquina a pessoa usa só a conta dela. Sem o estado ainda, ou fora de venda, vale o de sempre. */
export const soComAsMaisContas = (e: MaisContasEstado | null): boolean => e !== null && !e.liberado && e.aVenda !== null;

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDasMaisContas = NaJanela<Parameters<typeof situacao>[0]>;

/**
 * O cartão "Mais contas do Claude" da página Módulos (bloco Adicionais). Fora de venda neste canal não há trava nem
 * módulo: "Liberado". À venda, é a oferta ou, com o direito, o cartão do módulo, como o de todo adicional
 * (lib/cartao-adicional.ts › DESLIGAR_MODULO): o direito é da conta e o módulo diz em que máquina as contas a mais
 * valem. Sem ele ligado aqui, elas ficam pausadas e a conta da pessoa continua respondendo. "Gerenciar contas" abre a
 * lista, em qualquer estado.
 */
export function cartaoMaisContas(e: MaisContasEstado, naMaquina: ModuloDasMaisContas): VistaDoCartao {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_CONTAS_CLAUDE);
  const gerenciar = { acao: "configurar" as const, rotulo: "Gerenciar contas", principal: false };
  const origem = e.incluido ? "Incluído na sua conta de super admin."
    : e.peloTeste === true ? "Incluído no seu teste grátis. Quando ele acabar, a sua conta continua e as outras ficam pausadas."
    : e.peloPro ? "Incluído no seu plano Pro." : "Assinado na sua conta.";
  if (e.aVenda === null) return { selo: { texto: "Liberado", classe: "pill-on" }, linha: e.liberado ? origem : "Por enquanto, liberado para todos.", acoes: [gerenciar], caminho };
  if (e.liberado) {
    const abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
    if (naMaquina === "fora") return { selo: { texto: "Falta instalar", classe: "" }, linha: `${origem} Instale nesta máquina para usar mais de uma conta nela; sem o módulo, as contas a mais ficam pausadas e a sua continua respondendo.`, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }, gerenciar], caminho };
    if (naMaquina === "lendo" || naMaquina === "sem-resposta") return { selo: { texto: "Adicional", classe: "" }, linha: `${origem} ${naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina."}`, acoes: [gerenciar], caminho };
    // Na máquina e sem ficha neste computador: vale o que ela disse. Desligado, daqui não dá para ligar.
    if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, linha: `${origem} ${DESLIGADO_SEM_FICHA}`, acoes: [], caminho };
    if (naMaquina === "ligado-sem-ficha") return { selo: { texto: "Ligado", classe: "pill-on" }, linha: origem, acoes: [gerenciar], caminho };
    if (!naMaquina.estado.ligado) return { selo: situacao(naMaquina), linha: `${origem} Ligue o módulo para as contas a mais voltarem ao rodízio desta máquina.`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }, gerenciar, abrir], caminho };
    return { selo: situacao(naMaquina), linha: origem, acoes: [gerenciar, DESLIGAR_MODULO, abrir], caminho };
  }
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: `No plano gratuito você usa só a sua conta. Mais de uma é um adicional de ${p} por mês (o Pro também o libera). O pagamento abre no navegador; assinou, é só instalar aqui.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }, gerenciar],
    caminho,
  };
}

/**
 * O recado e o botão da lista de contas. `oferta`: no lugar do "Adicionar conta"; `aviso`: junto dele, no teste grátis.
 * `temModulo`: o módulo do adicional está ligado nesta máquina (o app anota, settings › modulosDoApp). Com o direito e
 * sem ele, a lista diz que falta instalar, no lugar de oferecer a assinatura que a pessoa já tem.
 */
export function adicionarNaLista(e: MaisContasEstado | null, v: ContasClaudeView, compartilhado: boolean, temModulo: boolean): { oferta: { titulo: string; texto: string; botao: string } | null; aviso: string | null } {
  const nada = { oferta: null, aviso: null };
  if (e === null || e.aVenda === null) return nada;
  const r = vereditoDaNovaConta({ compartilhado, aVenda: true, liberado: e.liberado && temModulo, contas: v.contas });
  if (r === "do-plano" && e.peloTeste === true) return { oferta: null, aviso: "As contas a mais valem durante o teste grátis. Quando ele acabar, a sua conta continua respondendo e as outras ficam pausadas até você assinar." };
  if (r !== "assinar") return nada;
  const n = v.contas.filter((c) => c.pausada === true).length;
  const titulo = n === 0 ? null : n === 1 ? "1 conta pausada" : `${n} contas pausadas`;
  // Tem o direito: o que falta é o módulo nesta máquina.
  if (e.liberado) return {
    aviso: null,
    oferta: {
      titulo: titulo ?? "Falta instalar o Mais contas do Claude",
      texto: n === 0 ? "A sua conta tem o Mais contas do Claude. Para usar mais de uma conta nesta máquina, instale o módulo dele na página Módulos."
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
      botao: `Ver o adicional · ${reais(e.aVenda.centavos)}/mês`,
    },
  };
}
