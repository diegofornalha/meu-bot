/**
 * As "Sugestões" (add-on meu-bot-sugestoes) na página Módulos: o cartão do bloco Adicionais, a parte pura (testada em
 * scripts/tests/perguntas-app.test.mjs). Como o Tema pelo chat (modulos-tema-core.ts), é um adicional que é também um
 * módulo com repositório próprio: o direito é da conta, e quem liga o recurso em cada máquina é o módulo. Por isso o
 * cartão soma as duas leituras: o adicional (o estado das perguntas) e os módulos da máquina (a lista da página).
 */
import type { PerguntasEstado } from "../../shared/ipc";
import { SLUG_SUGESTOES } from "../../shared/perguntas.js";
import type { VistaCartaoAnexos } from "../lib/anexos-core.js";
import { situacao } from "./modulos-ficha.js";
import { caminhoDoMarketplace, reais } from "./modulos-oferta-core.js";

export const DESCRICAO_SUGESTOES = "Quando falta uma decisão sua, o agente mostra opções para clicar em cima da caixa de escrever, em vez de perguntar em texto corrido.";
/** O repositório do módulo já está no ar? Enquanto não, o cartão não oferece um Instalar que falharia: diz como importar a pasta. */
export const SUGESTOES_PUBLICADO = false;
const ONDE = "Nesta máquina o agente já pergunta com opções, nos modos Agente e Planejar.";

/** O módulo nesta máquina, pela lista da página. "sem-resposta": a máquina não respondeu, e não dá para dizer que falta instalar. */
export type ModuloDasSugestoes = Parameters<typeof situacao>[0] | "fora" | "lendo" | "sem-resposta";

/**
 * O cartão. null = não aparece: ninguém aqui tem o adicional e ele não está à venda neste canal. O módulo na máquina
 * não dá o direito: sem o adicional, o cartão é a oferta mesmo com o módulo ligado (e o agente pergunta em texto).
 */
export function cartaoSugestoes(e: PerguntasEstado, naMaquina: ModuloDasSugestoes, publicado: boolean = SUGESTOES_PUBLICADO): VistaCartaoAnexos | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_SUGESTOES);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.pelaMaquina ? "Liberado pela licença desta máquina." : "Assinado na sua conta.";
    const abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
    if (naMaquina === "fora") {
      const selo = { texto: "Falta instalar", classe: "" as const };
      if (publicado) return { selo, linha: `${origem} Instale nesta máquina: o módulo já sai ligado, e o agente passa a perguntar com opções.`, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }], caminho };
      return { selo, linha: `${origem} O módulo ainda não foi publicado. Quem já tem a pasta dele cola o caminho em Meus módulos, mais abaixo.`, acoes: [], caminho };
    }
    // Sem a lista da máquina, o cartão diz que não sabe: só o backend dela sabe se o módulo está ligado.
    if (naMaquina === "lendo" || naMaquina === "sem-resposta") return { selo: { texto: "Adicional", classe: "" }, linha: `${origem} ${naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina."}`, acoes: [], caminho };
    return naMaquina.estado.ligado
      ? { selo: situacao(naMaquina), linha: `${origem} ${ONDE}`, acoes: [abrir], caminho }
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
