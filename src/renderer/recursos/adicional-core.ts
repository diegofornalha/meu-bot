/**
 * Adicionais que seguem o padrão do Tema pelo chat (a tabela de src/shared/adicionais.ts), a parte pura
 * da janela: o cartão de cada um no bloco "Adicionais" da página Módulos. É o cartão do Tema (modulos-tema-core.ts) e
 * das Sugestões (modulos-sugestoes-core.ts) escrito uma vez só: o adicional é também um módulo com repositório
 * próprio, então o cartão soma duas leituras, o direito (o estado do adicional) e os módulos da máquina (a lista da
 * página). As quatro frases vêm do `recurso.json` do repositório dele; o selo, a origem, o preço e os botões são os
 * mesmos para todos. Sem DOM: testável com node --test.
 */
import type { RegraDoAdicional } from "../../shared/adicionais.js";
import type { AdicionalDoRecurso, AdicionalEstado } from "../../shared/ipc";
import type { VistaDoCartao } from "../lib/cartao-adicional.js";
import { estadoDoModulo, ofertaDoCartao, type ModuloDoCartao } from "../modulos/cartao-do-modulo.js";
import { caminhoDoMarketplace } from "../modulos/modulos-oferta-core.js";

/** O módulo do adicional nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDoAdicional = ModuloDoCartao;

/**
 * O cartão. null = não aparece: ninguém aqui tem o adicional e ele não está à venda neste canal. O módulo na máquina
 * não dá o direito: sem o adicional, o cartão é a oferta mesmo com o módulo ligado. `a`: as frases e a concordância
 * que o `recurso.json` traz. `regra`: a página dele no Marketplace quando o catálogo não diz qual é, e se o Pro o
 * inclui (muda a origem e a frase da oferta).
 */
export function vistaDoAdicional(e: AdicionalEstado, naMaquina: ModuloDoAdicional, a: Pick<AdicionalDoRecurso, "genero" | "falta" | "ligado" | "desligado" | "venda">, regra: Pick<RegraDoAdicional, "slug" | "pro">): VistaDoCartao | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? regra.slug);
  if (e.liberado) {
    const origem = e.incluido ? `Incluíd${a.genero} na sua conta de super admin.`
      : e.peloPro === true ? `Incluíd${a.genero} no seu plano Pro.`
      : e.peloTeste === true ? `Incluíd${a.genero} no seu teste grátis.`
      : e.pelaMaquina === true ? `Liberad${a.genero} pela licença desta máquina.`
      : `Assinad${a.genero} na sua conta.`;
    return { ...estadoDoModulo(naMaquina, { origem, falta: a.falta, ligado: a.ligado, desligado: a.desligado, sabia: e.ligado }), caminho };
  }
  if (e.aVenda === null) return null;
  return { ...ofertaDoCartao(e, e.aVenda.centavos, (p) => `${a.venda} São ${p} por mês, à parte do plano (${regra.pro === true ? `o Pro também ${a.genero} inclui` : "o Pro não inclui"}). O pagamento abre no navegador; assinou, é só instalar aqui.`), caminho };
}

/**
 * Há cartão deste adicional na página Módulos? Só para quem tem o direito, ou com ele à venda neste canal: no resto
 * `vistaDoAdicional` devolve null. É a pergunta de quem manda a pessoa "pelo cartão" (o passo "Ter a Status line" do
 * tutorial): sem cartão, o botão a deixaria numa lista que não o tem.
 */
export const temCartao = (e: Pick<AdicionalEstado, "liberado" | "aVenda">): boolean => e.liberado || e.aVenda !== null;

/**
 * O que o core oferece a mais no cartão de um adicional que vale nesta máquina (na Status line, "Escolher o que
 * aparece", que abre o guia dela): entra antes do "Abrir o módulo". Sem o direito, ou sem o módulo ligado aqui, não há
 * o que configurar, e o cartão fica como é. `rotulo` null = o core não tem nada a oferecer neste adicional.
 */
export function comConfigurar(v: VistaDoCartao, e: Pick<AdicionalEstado, "liberado">, naMaquina: ModuloDoAdicional, rotulo: string | null): VistaDoCartao {
  if (rotulo === null || !e.liberado || typeof naMaquina === "string" || !naMaquina.estado.ligado) return v;
  return { ...v, acoes: [{ acao: "configurar", rotulo, principal: false }, ...v.acoes] };
}
