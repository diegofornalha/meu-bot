/**
 * O "Tema pelo chat" (add-on meu-bot-tema) na página Módulos: o cartão do bloco Adicionais, a parte pura (testada em
 * scripts/tests/modulos-tema.test.mjs). É um adicional que é também um módulo com repositório próprio (como as Sugestões,
 * modulos-sugestoes-core.ts): assinado,
 * falta instalar o módulo na máquina, e instalar já o deixa ligado. Por isso o cartão soma duas leituras: o adicional
 * (o estado do tema) e os módulos da máquina (a lista da página).
 */
import type { TemaEstado } from "../../shared/ipc";
import { SLUG_TEMA } from "../../shared/tema.js";
import type { VistaDoCartao } from "../lib/cartao-adicional.js";
import { estadoDoModulo, ofertaDoCartao, type ModuloDoCartao } from "./cartao-do-modulo.js";
import { caminhoDoMarketplace } from "./modulos-oferta-core.js";

export const DESCRICAO_TEMA = "Mude as cores, o contraste e a fonte do app pedindo na conversa: \"deixe o app rosa\".";
const ONDE = "Peça na conversa, ou ajuste à mão em Configurações › Aparência.";

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDoTema = ModuloDoCartao;

/** O cartão. null = não aparece: ninguém aqui tem o adicional e ele não está à venda neste canal. */
export function cartaoTema(e: TemaEstado, naMaquina: ModuloDoTema): VistaDoCartao | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_TEMA);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.pelaMaquina ? "Liberado pela licença desta máquina." : "Assinado na sua conta.";
    return {
      ...estadoDoModulo(naMaquina, {
        origem, ligado: ONDE, sabia: e.ligado, doRecurso: [{ acao: "configurar", rotulo: "Personalizar", principal: true }],
        falta: "Instale nesta máquina: o módulo já sai ligado, e Configurações › Aparência ganha a seção do tema.",
        desligado: "Ligue o módulo para pedir na conversa e ajustar em Configurações › Aparência.",
      }), caminho,
    };
  }
  if (e.aVenda === null) return null;
  return { ...ofertaDoCartao(e, e.aVenda.centavos, (p) => `Você pede na conversa e o app muda na hora, em todas as janelas. São ${p} por mês, à parte do plano (o Pro não inclui). O pagamento abre no navegador; assinou, é só instalar aqui.`), caminho };
}
