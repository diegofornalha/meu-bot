/**
 * As "Sugestões" (add-on meu-bot-sugestoes) na página Módulos: o cartão do bloco Adicionais, a parte pura (testada em
 * scripts/tests/perguntas-app.test.mjs). Como o Tema pelo chat (modulos-tema-core.ts), é um adicional que é também um
 * módulo com repositório próprio: o direito é da conta, e quem liga o recurso em cada máquina é o módulo. Por isso o
 * cartão soma as duas leituras: o adicional (o estado das perguntas) e os módulos da máquina (a lista da página).
 */
import type { PerguntasEstado } from "../../shared/ipc";
import { SLUG_SUGESTOES } from "../../shared/perguntas.js";
import type { VistaDoCartao } from "../lib/cartao-adicional.js";
import { estadoDoModulo, ofertaDoCartao, type ModuloDoCartao } from "./cartao-do-modulo.js";
import { caminhoDoMarketplace } from "./modulos-oferta-core.js";

export const DESCRICAO_SUGESTOES = "Quando falta uma decisão sua, o agente mostra opções para clicar em cima da caixa de escrever, em vez de perguntar em texto corrido.";
const ONDE = "Nesta máquina o agente já pergunta com opções, nos modos Agente e Planejar.";

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDasSugestoes = ModuloDoCartao;

/**
 * O cartão. null = não aparece: ninguém aqui tem o adicional e ele não está à venda neste canal. O módulo na máquina
 * não dá o direito: sem o adicional, o cartão é a oferta mesmo com o módulo ligado (e o agente pergunta em texto).
 */
export function cartaoSugestoes(e: PerguntasEstado, naMaquina: ModuloDasSugestoes): VistaDoCartao | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_SUGESTOES);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.pelaMaquina ? "Liberado pela licença desta máquina." : "Assinado na sua conta.";
    return {
      ...estadoDoModulo(naMaquina, {
        origem, ligado: ONDE,
        falta: "Instale nesta máquina: o módulo já sai ligado, e o agente passa a perguntar com opções.",
        desligado: "Ligue o módulo para o agente perguntar com opções nesta máquina.",
      }), caminho,
    };
  }
  if (e.aVenda === null) return null;
  return { ...ofertaDoCartao(e, e.aVenda.centavos, (p) => `Sem o adicional, o agente pergunta em texto, como hoje. Com ele, cada decisão vira um cartão: você clica numa opção, ou escreve em "Outro…". São ${p} por mês, à parte do plano (o Pro não inclui). O pagamento abre no navegador; assinou, é só instalar aqui.`), caminho };
}
