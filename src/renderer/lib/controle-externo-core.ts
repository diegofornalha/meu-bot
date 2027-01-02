/**
 * Controle externo (MCP) como adicional (add-on meu-bot-controle-externo), na janela: o cartão da página Módulos (bloco
 * Adicionais), a oferta que a seção de Configurações mostra no lugar dos controles e
 * os grupos que a seção oferece neste app. Sem DOM: testável com node --test.
 */
import type { Capabilities, ControleExternoEstado } from "../../shared/ipc";
import { SLUG_CONTROLE_EXTERNO, GRUPOS_MCP, type InfoGrupoMcp } from "../../shared/controle-externo.js";
import { paginaDoApp } from "../../shared/sem-paginas.js";
import { DESLIGAR_MODULO, type VistaDoCartao } from "./cartao-adicional.js";
import { DESLIGADO_SEM_FICHA, type NaJanela } from "../../shared/modulos-listagem.js";
import { situacao } from "../modulos/modulos-ficha.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_CONTROLE_EXTERNO = "O Claude Code ou o Cursor deste computador usando o app por você, e você escolhe o que ele vê e faz.";

/** O módulo nesta máquina, pela lista da página (shared/modulos-listagem.ts › moduloNaJanela). */
export type ModuloDoControleExterno = NaJanela<Parameters<typeof situacao>[0]>;
const EM_CONFIGURACOES = "Configurações › Controle externo (MCP)";

/**
 * O cartão "Controle externo (MCP)" da página Módulos e a oferta da seção. Como o Acesso pela web, o adicional é também
 * um módulo com repositório próprio (shared/modulos-do-app.ts): com o direito, falta instalar o módulo na máquina; o
 * selo e o "Desligar" são do módulo, como em todo cartão (lib/cartao-adicional.ts › DESLIGAR_MODULO). Ligar o controle
 * e escolher o que o cliente vê continuam em Configurações (`podeConfigurar` põe "Escolher o que ele vê", que abre a
 * seção). O controle é do app inteiro: quem já o tinha ligado antes de o módulo existir continua com ele, e o cartão
 * diz isso. No app que não pede o módulo (`pedeModulo` false), o cartão é o de antes: "Liberado".
 */
export function cartaoControleExterno(e: ControleExternoEstado, naMaquina: ModuloDoControleExterno, podeConfigurar = false): VistaDoCartao {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_CONTROLE_EXTERNO);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.peloPro ? "Incluído no seu plano Pro." : "Assinado na sua conta.";
    const configurar = podeConfigurar ? [{ acao: "configurar" as const, rotulo: "Escolher o que ele vê", principal: false }] : [];
    if (!e.pedeModulo) return { selo: { texto: "Liberado", classe: "pill-on" }, linha: `${origem} Ligue e escolha o que o cliente vê em ${EM_CONFIGURACOES}.`, acoes: configurar, caminho };
    const abrir = { acao: "abrir", rotulo: "Abrir o módulo", principal: false } as const;
    if (naMaquina === "fora") {
      const linha = e.ligado ? `${origem} O controle deste app já está ligado e continua valendo; instale nesta máquina para ligar e desligar por aqui.` : `${origem} Instale nesta máquina; depois ligue e escolha o que o cliente vê em ${EM_CONFIGURACOES}.`;
      return { selo: { texto: "Falta instalar", classe: "" }, linha, acoes: [{ acao: "instalar", rotulo: "Instalar", principal: true }], caminho };
    }
    if (naMaquina === "lendo" || naMaquina === "sem-resposta") return { selo: { texto: "Adicional", classe: "" }, linha: `${origem} ${naMaquina === "lendo" ? "Vendo se o módulo já está nesta máquina…" : "Não consegui ver se o módulo está nesta máquina."}`, acoes: [], caminho };
    // Na máquina e sem ficha neste computador: vale o que ela disse. Desligado, daqui não dá para ligar.
    if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, linha: `${origem} ${DESLIGADO_SEM_FICHA}`, acoes: [], caminho };
    if (naMaquina !== "ligado-sem-ficha" && !naMaquina.estado.ligado) return { selo: situacao(naMaquina), linha: `${origem} Ligue o módulo para poder ligar o controle em ${EM_CONFIGURACOES}.`, acoes: [{ acao: "ligar", rotulo: "Ligar", principal: true }, abrir], caminho };
    // O módulo está ligado: o selo é o dele, e a linha diz do controle (o interruptor de Configurações).
    const linha = e.ligado ? `${origem} O controle está ligado: escolha o que o cliente vê em ${EM_CONFIGURACOES}.` : `${origem} O controle está desligado: ligue e escolha o que o cliente vê em ${EM_CONFIGURACOES}.`;
    return { selo: naMaquina === "ligado-sem-ficha" ? { texto: "Ligado", classe: "pill-on" } : situacao(naMaquina), linha, acoes: [...configurar, ...(naMaquina === "ligado-sem-ficha" ? [] : [DESLIGAR_MODULO, abrir])], caminho };
  }
  const p = e.aVenda === null ? null : reais(e.aVenda.centavos);
  const selo = { texto: p === null ? "Adicional" : `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: p === null ? "Adicional à parte do plano (o Pro também o libera); veja no Marketplace." : `Adicional de ${p} por mês, à parte do plano (o Pro também o libera). O pagamento abre no navegador; assinou, é só ${e.pedeModulo ? "instalar aqui" : "ligar em Configurações"}.`,
    acoes: [
      p === null ? { acao: "marketplace", rotulo: "Ver no Marketplace", principal: true } : { acao: "assinar", rotulo: `Assinar · ${p}/mês`, principal: true },
      { acao: "conferir", rotulo: "Já assinei: conferir", principal: false },
    ],
    caminho,
  };
}

/**
 * A oferta dentro da própria seção de Configurações: frase própria (o cartão manda ligar "em Configurações", e aqui a
 * pessoa já está nelas). As ações e o caminho são os do cartão.
 */
export function ofertaDaSecao(e: ControleExternoEstado): string {
  if (!e.logado) return "O Controle externo (MCP) é um adicional. Entre na sua conta meu-bot para assinar.";
  const p = e.aVenda === null ? null : reais(e.aVenda.centavos);
  return p === null
    ? "O Controle externo (MCP) é um adicional: vale com o plano Pro ou assinado à parte; veja no Marketplace."
    : `O Controle externo (MCP) é um adicional: vale com o plano Pro ou por ${p} por mês, à parte. O pagamento abre no navegador; assinou, os controles aparecem aqui.`;
}
/** O subtítulo da seção sem o adicional (no lugar de "ligado em …", que contradiria a oferta). */
export const resumoDaOferta = (e: ControleExternoEstado): string => (e.aVenda === null ? "adicional" : `adicional · ${reais(e.aVenda.centavos)}/mês`);

/** Na seção, sem o adicional: a frase de quem já estava ligado (a porta, a chave e os clientes ficam como estavam). */
export const AVISO_DE_QUEM_ESTAVA_LIGADO = "O seu controle continua guardado, com a mesma porta e a mesma chave: assinou, o Claude Code ou o Cursor volta a funcionar sem reinstalar.";

/** Os grupos que fazem sentido neste app: sem conversas, sem Navegador ou de uma página só, o grupo nem aparece. */
export function gruposDoApp(c: Pick<Capabilities, "chat" | "navegador" | "paginaUnica" | "semPaginas">): InfoGrupoMcp[] {
  return GRUPOS_MCP.filter((g) => {
    switch (g.id) {
      case "conversas": return c.chat;
      case "navegador": return c.chat && c.navegador && c.paginaUnica === null && paginaDoApp(c.semPaginas, "navegador");
      case "terminais": return c.paginaUnica === null;
      default: return true;
    }
  });
}
