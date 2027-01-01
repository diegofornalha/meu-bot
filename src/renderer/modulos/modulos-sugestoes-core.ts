/**
 * As "Sugestões" (add-on meu-bot-sugestoes) na página Módulos: o cartão do bloco Adicionais, a parte pura (testada em
 * scripts/tests/perguntas-app.test.mjs). Como o Tema pelo chat (modulos-tema-core.ts), é um adicional que é também um
 * módulo com repositório próprio: o direito é da conta, e quem liga o recurso em cada máquina é o módulo. Por isso o
 * cartão soma as duas leituras: o adicional (o estado das perguntas) e os módulos da máquina (a lista da página).
 */
import type { PerguntasEstado } from "../../shared/ipc";
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import { SLUG_SUGESTOES } from "../../shared/perguntas.js";
import { DESLIGAR_MODULO, type VistaDoCartao } from "../lib/cartao-adicional.js";
import { situacao } from "./modulos-ficha.js";
import { caminhoDoMarketplace, reais } from "./modulos-oferta-core.js";

export const DESCRICAO_SUGESTOES = "Quando falta uma decisão sua, o agente mostra opções para clicar em cima da caixa de escrever, em vez de perguntar em texto corrido.";
const ONDE = "Nesta máquina o agente já pergunta com opções, nos modos Agente e Planejar.";

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDasSugestoes = NaJanela<Parameters<typeof situacao>[0]>;

/**
 * O cartão. null = não aparece: ninguém aqui tem o adicional e ele não está à venda neste canal. O módulo na máquina
 * não dá o direito: sem o adicional, o cartão é a oferta mesmo com o módulo ligado (e o agente pergunta em texto).
 */
export function cartaoSugestoes(e: PerguntasEstado, naMaquina: ModuloDasSugestoes): VistaDoCartao | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_SUGESTOES);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.pelaMaquina ? "Liberado pela licença desta máquina." : "Assinado na sua conta.";
    const abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
    // O Instalar abre a prévia de Meus módulos com o repositório do módulo (REPO_SUGESTOES, no ar desde 29 dez 2026).
    if (naMaquina === "fora") return { selo: { texto: "Falta instalar", classe: "" }, linha: `${origem} Instale nesta máquina: o módulo já sai ligado, e o agente passa a perguntar com opções.`, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }], caminho };
    // Na máquina e sem ficha neste computador: vale o que ela disse. Não há o que abrir nem como ligar daqui.
    if (naMaquina === "ligado-sem-ficha") return { selo: { texto: "Ligado", classe: "pill-on" }, linha: `${origem} ${ONDE}`, acoes: [], caminho };
    if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, linha: `${origem} ${DESLIGADO_SEM_FICHA}`, acoes: [], caminho };
    // Sem a lista da máquina, o cartão diz que não sabe: só o backend dela sabe se o módulo está ligado.
    if (naMaquina === "lendo" || naMaquina === "sem-resposta") return { selo: { texto: "Adicional", classe: "" }, linha: `${origem} ${naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina."}`, acoes: [], caminho };
    return naMaquina.estado.ligado
      ? { selo: situacao(naMaquina), linha: `${origem} ${ONDE}`, acoes: [DESLIGAR_MODULO, abrir], caminho }
      : { selo: situacao(naMaquina), linha: `${origem} Ligue o módulo para o agente perguntar com opções nesta máquina.`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }, abrir], caminho };
  }
  if (e.aVenda === null) return null;
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: `Sem o adicional, o agente pergunta em texto, como hoje. Com ele, cada decisão vira um cartão: você clica numa opção, ou escreve em "Outro…". São ${p} por mês, à parte do plano (o Pro não inclui). O pagamento abre no navegador; assinou, é só instalar aqui.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }],
    caminho,
  };
}
