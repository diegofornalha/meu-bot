/**
 * Adicionais que seguem o padrão do Tema pelo chat (src/shared/adicionais.ts; hoje, a Fila de mensagens), a parte pura
 * da janela: o cartão de cada um no bloco "Adicionais" da página Módulos. É o cartão do Tema (modulos-tema-core.ts) e
 * das Sugestões (modulos-sugestoes-core.ts) escrito uma vez só: o adicional é também um módulo com repositório
 * próprio, então o cartão soma duas leituras, o direito (o estado do adicional) e os módulos da máquina (a lista da
 * página). As quatro frases vêm do `recurso.json` do repositório dele; o selo, a origem, o preço e os botões são os
 * mesmos para todos. Sem DOM: testável com node --test.
 */
import type { AdicionalDoRecurso, AdicionalEstado } from "../../shared/ipc";
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import type { VistaCartaoAnexos } from "../lib/anexos-core.js";
import { situacao } from "../modulos/modulos-ficha.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

/** O módulo do adicional nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDoAdicional = NaJanela<Parameters<typeof situacao>[0]>;

/**
 * O cartão. null = não aparece: ninguém aqui tem o adicional e ele não está à venda neste canal. O módulo na máquina
 * não dá o direito: sem o adicional, o cartão é a oferta mesmo com o módulo ligado. `a`: as frases e a concordância
 * que o `recurso.json` traz. `slug`: a página dele no Marketplace quando o catálogo não diz qual é (a da regra).
 */
export function vistaDoAdicional(e: AdicionalEstado, naMaquina: ModuloDoAdicional, a: Pick<AdicionalDoRecurso, "genero" | "falta" | "ligado" | "desligado" | "venda">, slug: string): VistaCartaoAnexos | null {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? slug);
  if (e.liberado) {
    const origem = e.incluido ? `Incluíd${a.genero} na sua conta de super admin.` : e.peloTeste === true ? `Incluíd${a.genero} no seu teste grátis.` : `Assinad${a.genero} na sua conta.`;
    const abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
    // O Instalar abre a prévia de Meus módulos com o repositório do adicional (o `repo` da regra dele).
    if (naMaquina === "fora") return { selo: { texto: "Falta instalar", classe: "" }, linha: `${origem} ${a.falta}`, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }], caminho };
    // Na máquina e sem ficha neste computador: vale o que ela disse. Não há o que abrir nem como ligar daqui.
    if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, linha: `${origem} ${DESLIGADO_SEM_FICHA}`, acoes: [], caminho };
    if (typeof naMaquina === "string") {
      // Sem a lista da máquina, vale o que o app já sabia dela; o que ele não sabe, diz que não sabe.
      if (naMaquina === "ligado-sem-ficha" || e.ligado) return { selo: { texto: "Ligado", classe: "pill-on" }, linha: `${origem} ${a.ligado}`, acoes: [], caminho };
      return { selo: { texto: "Adicional", classe: "" }, linha: `${origem} ${naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina."}`, acoes: [], caminho };
    }
    return naMaquina.estado.ligado
      ? { selo: situacao(naMaquina), linha: `${origem} ${a.ligado}`, acoes: [abrir], caminho }
      : { selo: situacao(naMaquina), linha: `${origem} ${a.desligado}`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }, abrir], caminho };
  }
  if (e.aVenda === null) return null;
  const p = reais(e.aVenda.centavos), selo = { texto: `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: `${a.venda} São ${p} por mês, à parte do plano (o Pro não inclui). O pagamento abre no navegador; assinou, é só instalar aqui.`,
    acoes: [{ acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true }, { acao: "conferir", rotulo: "Já assinei: conferir", principal: false }],
    caminho,
  };
}
