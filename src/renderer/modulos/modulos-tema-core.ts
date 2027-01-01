/**
 * O "Tema pelo chat" (add-on meu-bot-tema) na página Módulos: o cartão do bloco Adicionais, a parte pura (testada em
 * scripts/tests/modulos-tema.test.mjs). É um adicional que é também um módulo com repositório próprio (como as Sugestões,
 * modulos-sugestoes-core.ts): assinado,
 * falta instalar o módulo na máquina, e instalar já o deixa ligado. Por isso o cartão soma duas leituras: o adicional
 * (o estado do tema) e os módulos da máquina (a lista da página).
 */
import type { TemaEstado } from "../../shared/ipc";
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import { SLUG_TEMA } from "../../shared/tema.js";
import { DESLIGAR_MODULO, type VistaDoCartao } from "../lib/cartao-adicional.js";
import { situacao } from "./modulos-ficha.js";
import { caminhoDoMarketplace, reais } from "./modulos-oferta-core.js";

export const DESCRICAO_TEMA = "Mude as cores, o contraste e a fonte do app pedindo na conversa: \"deixe o app rosa\".";
const ONDE = "Peça na conversa, ou ajuste à mão em Configurações › Aparência.";

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDoTema = NaJanela<Parameters<typeof situacao>[0]>;

/** O cartão. null = não aparece: ninguém aqui tem o adicional e ele não está à venda neste canal. */
export function cartaoTema(e: TemaEstado, naMaquina: ModuloDoTema): VistaDoCartao | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_TEMA);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.pelaMaquina ? "Liberado pela licença desta máquina." : "Assinado na sua conta.";
    const personalizar = { acao: "configurar", rotulo: "Personalizar", principal: true } as const, abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
    if (naMaquina === "fora") return { selo: { texto: "Falta instalar", classe: "" }, linha: `${origem} Instale nesta máquina: o módulo já sai ligado, e Configurações › Aparência ganha a seção do tema.`, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }], caminho };
    // Na máquina e sem ficha neste computador: vale o que ela disse. Não há o que abrir nem como ligar daqui.
    if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, linha: `${origem} ${DESLIGADO_SEM_FICHA}`, acoes: [], caminho };
    if (typeof naMaquina === "string") {
      // Sem a lista da máquina, vale o que o app já sabia dela; o que ele não sabe, diz que não sabe.
      if (naMaquina === "ligado-sem-ficha" || e.ligado) return { selo: { texto: "Ligado", classe: "pill-on" }, linha: `${origem} ${ONDE}`, acoes: [personalizar], caminho };
      return { selo: { texto: "Adicional", classe: "" }, linha: `${origem} ${naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina."}`, acoes: [], caminho };
    }
    return naMaquina.estado.ligado
      ? { selo: situacao(naMaquina), linha: `${origem} ${ONDE}`, acoes: [personalizar, DESLIGAR_MODULO, abrir], caminho }
      : { selo: situacao(naMaquina), linha: `${origem} Ligue o módulo para pedir na conversa e ajustar em Configurações › Aparência.`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }, abrir], caminho };
  }
  if (e.aVenda === null) return null;
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: `Você pede na conversa e o app muda na hora, em todas as janelas. São ${p} por mês, à parte do plano (o Pro não inclui). O pagamento abre no navegador; assinou, é só instalar aqui.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }],
    caminho,
  };
}
