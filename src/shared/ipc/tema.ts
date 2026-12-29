/** Contrato IPC · O tema personalizado (módulo "Tema pelo chat", add-on meu-bot-tema). Só tipos (nada é emitido); reexportado por src/shared/ipc.ts. */
import type { Tema, TemaParcial } from "../tema";
import type { AnexosEstado } from "./conversa";

/**
 * O tema personalizado na janela que pediu, no formato do estado dos adicionais. `liberado`: a conta, ou a licença da
 * máquina da janela, tem o adicional (`incluido` = conta de super admin; o Pro não o inclui). `ligado`: o módulo Tema
 * pelo chat está ligado na máquina da janela. Só com os dois a pessoa (em Configurações › Aparência) e o agente (pelo
 * chat) mudam o tema; voltar ao tema do app vale sempre. `aVenda` null = fora do catálogo: aí só quem já tem o
 * adicional vê o cartão na página Módulos.
 */
export type TemaEstado = AnexosEstado & {
  /** Liberado só pela licença da máquina desta janela (a conta entrada aqui não tem o adicional). */
  pelaMaquina: boolean;
  /** O tema guardado neste app; null = a pessoa nunca definiu um. Vale para todas as janelas. */
  tema: Tema | null;
  /** A pessoa escolheu usar o tema dela (o seletor de Aparência em "Personalizado"). */
  escolhido: boolean;
  /** Escolhido, mas fora de uso: o adicional deixou de valer, o app voltou ao tema dele e guarda o da pessoa. */
  suspenso: boolean;
  /** Há uma mudança para desfazer: `tema` é o que volta às janelas (null = o tema do app). null = nada a desfazer. */
  desfazer: { tema: Tema | null } | null;
  /** O tema do app está no escuro agora (o do computador, ou o escolhido): de onde parte um tema novo. */
  escuro: boolean;
};

/**
 * Uma mudança pedida pela tela: os campos que mudam (o resto do tema fica). `gesto`: mudanças seguidas com o mesmo
 * número (arrastar o seletor de cor manda dezenas) contam como uma só para o Desfazer.
 */
export interface TemaPedido { parcial: TemaParcial; gesto?: number }
