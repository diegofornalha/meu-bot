/**
 * O bloco "Módulos gratuitos" da página Módulos, a parte pura (testada em scripts/tests/modulos-gratis.test.mjs): os
 * módulos que valem em qualquer plano, um por agente de IA. Decisão do dono em 29 dez 2026: a conta grátis precisa ver
 * logo o que pode usar sem pagar. O jogo da cobrinha, que também é grátis e também se instala (shared/modulos-do-app.ts),
 * aparece no mesmo bloco, com o cartão dele (modulos-cobrinha.ts).
 *
 * O cartão só oferece instalar o que já está no ar: `publicado` falso mostra "Em breve", sem botão. Instalar passa pela
 * mesma prévia de "Meus módulos" (repositório, commit e arquivos antes do clique). Sem DOM.
 */
import { EM_BREVE } from "./modulos-vitrine-core.js";
import { situacao } from "./modulos-ficha.js";
import { CATEGORIA_DE_AGENTE } from "../../shared/modelos.js";
import type { SemFicha } from "../../shared/modulos-listagem.js";

export interface ModuloGratis { id: string; rotulo: string; descricao: string; repositorio: string; publicado: boolean }
/** Os produtos deles estão em MODULOS_LIVRES (backend-colima/licenca.js): a máquina os aceita sem licença. */
export const MODULOS_GRATIS: readonly ModuloGratis[] = [
  { id: "claude", rotulo: "Claude Code", descricao: "O agente da Anthropic, com a sua conta do Claude ou a sua chave de API.", repositorio: "https://github.com/meu-bot-modulos/meu-bot-claude", publicado: true },
  { id: "codex", rotulo: "Codex", descricao: "O agente da OpenAI, com a sua conta do ChatGPT ou a sua chave de API.", repositorio: "https://github.com/meu-bot-modulos/meu-bot-codex", publicado: true },
  { id: "muse", rotulo: "Muse Code", descricao: "O agente da Meta, com a sua conta da Meta ou a sua chave de API.", repositorio: "https://github.com/meu-bot-modulos/meu-bot-muse", publicado: true },
];
export const CATEGORIA_GRATIS = CATEGORIA_DE_AGENTE;
export const TITULO_GRATIS = "Módulos gratuitos";
export const TEXTO_GRATIS = "Valem em qualquer plano. Nos agentes de IA, você entra com a sua própria conta ou chave de API.";
/** O mesmo bloco no app que não oferece os agentes (um derivado): sobra o que não depende de conta nenhuma. */
export const TEXTO_GRATIS_SEM_AGENTES = "Valem em qualquer plano.";

export interface VistaGratis { selo: { texto: string; classe: "" | "pill-on" | "pill-off" }; acao: { tipo: "abrir" | "instalar"; rotulo: string } | null }
/**
 * `naMaquina`: o módulo já importado nesta máquina, venha de onde vier (publicado, ou de um link da pessoa): a ficha
 * dele ou, sem ela neste computador, o que a máquina disse (SemFicha). Sem a ficha não há o que abrir, e o cartão não
 * oferece instalar o que está instalado.
 */
export function cartaoGratis(m: ModuloGratis, naMaquina: Parameters<typeof situacao>[0] | SemFicha | undefined): VistaGratis {
  if (naMaquina === "ligado-sem-ficha") return { selo: { texto: "Ligado", classe: "pill-on" }, acao: null };
  if (naMaquina === "desligado-sem-ficha") return { selo: { texto: "Desligado", classe: "" }, acao: null };
  if (naMaquina !== undefined) return { selo: situacao(naMaquina), acao: { tipo: "abrir", rotulo: "Abrir" } };
  return m.publicado ? { selo: { texto: "Grátis", classe: "" }, acao: { tipo: "instalar", rotulo: "Instalar" } } : { selo: { texto: EM_BREVE.replace(/^e/, "E"), classe: "" }, acao: null };
}
