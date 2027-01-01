/**
 * O medidor de esforço do Claude como adicional (add-on `meu-bot-esforco`), lado do main: o nível que vai em cada
 * turno. As regras puras estão em src/shared/esforco-claude.ts. Ele é um adicional com repositório
 * (src/shared/adicionais.ts): o direito vem da conta meu-bot (super admin ou o adicional) ou da licença da máquina da
 * janela, o Pro não o inclui, e ele vale na máquina em que o módulo dele está ligado. O estado que o cartão da página
 * Módulos e o botão da conversa leem, o "Assinar" e a releitura da conta são os de todo adicional da tabela
 * (src/main/licenca/adicional.ts). Onde ele não vale não há medidor e o turno vai em Baixo, esteja o adicional à venda
 * ou não.
 */
import { ADDON_ESFORCO, direitoOndeVale, esforcoDoTurno, type EsforcoClaude } from "../../shared/esforco-claude";
import { getClaudeEffort } from "../app/settings";
import { adicionalNoTurno } from "../licenca/adicional";

/** Quanto o turno espera pela licença da máquina antes de seguir com o que já se sabia. */
const ESPERA_DO_TURNO_MS = 3000;
/**
 * O nível que vai neste turno (null = sem o cabeçalho, o Padrão): Baixo onde o adicional não vale (sem o direito, ou
 * sem o módulo dele ligado nesta máquina); onde vale, a escolha guardada ou o nível em que a conta começa (Máximo no
 * super admin). A conta e o módulo respondem sem rede. Só quem não tem o direito pela conta depende da licença da
 * máquina: vale a lida há menos de 5 min; mais velha que isso, relê, sem segurar o turno por mais de 3 s (aí fica o
 * que se sabia; sem nada, o direito não está provado e o turno vai em Baixo).
 */
export async function esforcoParaOTurno(host: string): Promise<EsforcoClaude | null> {
  const d = await adicionalNoTurno(ADDON_ESFORCO, host, ESPERA_DO_TURNO_MS);
  return esforcoDoTurno(direitoOndeVale(d, d.roda), getClaudeEffort(host));
}
