/**
 * Controle externo (MCP) como adicional (add-on meu-bot-controle-externo), na janela: o cartão da página Módulos (bloco
 * Adicionais, no molde do cartão da Status line), a oferta que a seção de Configurações mostra no lugar dos controles e
 * os grupos que a seção oferece neste app. Sem DOM: testável com node --test.
 */
import type { Capabilities, ControleExternoEstado } from "../../shared/ipc";
import { SLUG_CONTROLE_EXTERNO, GRUPOS_MCP, type InfoGrupoMcp } from "../../shared/controle-externo.js";
import { paginaDoApp } from "../../shared/sem-paginas.js";
import type { VistaCartaoAnexos } from "./anexos-core.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";

export const DESCRICAO_CONTROLE_EXTERNO = "O Claude Code ou o Cursor deste computador usando o app por você, e você escolhe o que ele vê e faz.";

/**
 * O cartão "Controle externo (MCP)" da página Módulos e a oferta da seção: liberado (ligar, desligar e escolher ficam
 * em Configurações) ou a oferta. Liberado, `podeConfigurar` põe "Escolher o que ele vê", que abre a seção.
 */
export function cartaoControleExterno(e: ControleExternoEstado, podeConfigurar = false): VistaCartaoAnexos {
  const caminho = caminhoDoMarketplace(e.aVenda?.slug ?? SLUG_CONTROLE_EXTERNO);
  if (e.liberado) {
    const origem = e.incluido ? "Incluído na sua conta de super admin." : e.peloPro ? "Incluído no seu plano Pro." : "Assinado na sua conta.";
    const acoes = podeConfigurar ? [{ acao: "configurar" as const, rotulo: "Escolher o que ele vê", principal: false }] : [];
    return { selo: { texto: "Liberado", classe: "pill-on" }, linha: `${origem} Ligue e escolha o que o cliente vê em Configurações › Controle externo (MCP).`, acoes, caminho };
  }
  const p = e.aVenda === null ? null : reais(e.aVenda.centavos);
  const selo = { texto: p === null ? "Adicional" : `${p}/mês`, classe: "" as const };
  if (!e.logado) return { selo, linha: "Entre na sua conta meu-bot para assinar.", acoes: [{ acao: "marketplace", rotulo: "Ver no Marketplace", principal: true }], caminho };
  return {
    selo,
    linha: p === null ? "Adicional à parte do plano (o Pro também o libera); veja no Marketplace." : `Adicional de ${p} por mês, à parte do plano (o Pro também o libera). O pagamento abre no navegador; assinou, é só ligar em Configurações.`,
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
