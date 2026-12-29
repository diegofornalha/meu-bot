/**
 * Contrato · Recurso do app, lado da janela. Só tipos. O lado do processo principal está em
 * src/shared/ipc/recurso.ts. `codigo/pagina.ts` do recurso faz `import type` daqui e recebe tudo por argumento: não
 * importa módulo nenhum do app, só arquivos da própria pasta `codigo/` (docs/guia/recursos.md). Este arquivo não
 * importa nada, pelo mesmo motivo do outro lado.
 */

/** Um botão do recurso na barra do Navegador, com o menu suspenso dele. */
export interface BotaoDaBarra {
  /** O botão: texto, `title`, `hidden` e classes próprias são do recurso. Nasce escondido. O clique é do core. */
  readonly el: HTMLButtonElement;
  /** Onde o recurso desenha o menu. O core o mostra embaixo da barra no clique do botão e o fecha no clique fora. */
  readonly menu: HTMLElement;
  /** O menu deste botão está à vista? */
  menuAberto(): boolean;
  fecharMenu(): void;
  /** Roda cada vez que o menu abre: é a hora de o recurso pintar o conteúdo. */
  aoAbrirMenu(pintar: () => void): void;
}

/** O que o core entrega a `montar`, na janela. Estreito de propósito: o que faltar entra no core, para todos. */
export interface RecursoPaginaApi {
  /**
   * Chama um canal que o `codigo/main.ts` registrou; a resposta é o que o handler devolveu (confira o formato). Se o
   * handler lançar, rejeita com um Error cuja mensagem é só a frase dele.
   */
  invocar(nome: string, payload: unknown): Promise<unknown>;
  /** O que o `publicar` do processo principal mandou para a máquina desta janela. */
  aoEvento(ouvinte: (payload: unknown) => void): void;
  readonly navegador: {
    /** Cria o botão do recurso na barra do Navegador (um só por recurso). */
    botao(): BotaoDaBarra;
    /** O id da aba à frente, ou null (Navegador fechado, sem abas, ou aba que ainda não anexou). */
    abaAtiva(): number | null;
    /** Avisa quando a aba à frente muda ou a barra é repintada: é a hora de atualizar o botão. */
    aoMudarAba(ouvinte: () => void): void;
    /**
     * O som que a aba está tocando, como um MediaStream só de áudio (a aba continua se ouvindo normalmente; o microfone
     * não entra). Quem pede para as faixas (`getTracks().forEach((t) => t.stop())`) quando terminar. Rejeita se a aba
     * não é do Navegador desta máquina.
     */
    somDaAba(aba: number): Promise<MediaStream>;
    /** Uma linha de aviso na faixa de notas do Navegador (um erro que a pessoa precisa ler). */
    nota(texto: string): void;
  };
}

/** O que `montar` devolve: o core chama `desmontar` quando a pessoa desliga o recurso (timers e ouvintes do recurso). */
export interface RecursoPagina {
  desmontar(): void;
}

/** `codigo/pagina.ts` exporta `montar` com esta assinatura. */
export type MontarRecurso = (api: RecursoPaginaApi) => RecursoPagina;
