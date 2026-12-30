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

/** Como a resposta de uma conversa terminou. Só "ok" é a resposta que chegou ao fim. */
export type FimDoTurno = "ok" | "cancelado" | "recusado" | "erro";

/**
 * O que `conversa.enviar` devolve. "ok": a mensagem saiu. "fechada": a conversa existe, mas não está aberta nesta
 * janela. "ocupada": há uma resposta em andamento. "desconhecida": a conversa não existe, ou o texto é vazio.
 */
export type ResultadoDoEnvio = "ok" | "fechada" | "ocupada" | "desconhecida";

/**
 * A conversa do app (as abas de conversa desta janela e a caixa de escrever), para um recurso. Desde a `api` 2. Todo
 * `conversa` é o id de uma conversa; o recurso guarda o que quiser por id e esquece no `aoFechar`. Os ouvintes só
 * valem enquanto o recurso está montado: ao desmontar, o core solta todos e tira o que ele pôs acima da caixa.
 */
export interface ConversaDoRecurso {
  /** A conversa à frente nesta janela, ou null sem nenhuma aberta. */
  ativa(): string | null;
  /** A conversa está aberta nesta janela, com uma resposta em andamento? */
  ocupada(conversa: string): boolean;
  /**
   * A caixa de escrever foi repintada: outra conversa veio para a frente, uma resposta começou ou terminou. É a hora
   * de o recurso redesenhar o que mostra da conversa à frente.
   */
  aoMudar(ouvinte: () => void): void;
  /**
   * Fica com o que a pessoa manda enquanto a conversa responde. Sem ninguém inscrito, a caixa de escrever trava até a
   * resposta acabar. Com um recurso inscrito ela segue livre, mostra `dica` no lugar do exemplo e entrega a `ficar`
   * cada mensagem mandada nesse tempo, em vez de mandá-la: só texto (com anexos, nada sai da caixa), como a pessoa
   * escreveu. Um recurso se inscreve uma vez; com mais de um inscrito no app, vale o primeiro.
   */
  aoMandarDuranteAResposta(dica: string, ficar: (conversa: string, texto: string) => void): void;
  /**
   * A resposta de uma conversa aberta terminou: chegou ao fim, foi parada, recusada ou deu erro. Chega antes de a
   * conversa ser liberada: ela ainda está ocupada.
   */
  aoTerminarTurno(ouvinte: (conversa: string, fim: FimDoTurno) => void): void;
  /**
   * A conversa foi liberada e aceita outra mensagem. `fim` é como o turno terminou; null = não se soube (o aviso do
   * fim não chegou).
   */
  aoLiberar(ouvinte: (conversa: string, fim: FimDoTurno | null) => void): void;
  /**
   * A pessoa mandou uma mensagem nesta conversa pela caixa de escrever, ou algo mandou por ela: a retomada depois do
   * limite de uso, o controle externo, o `enviar` de um recurso (inclusive o deste). Chega antes de a mensagem sair.
   * Não avisa a mensagem que chega pela entrada rápida nem a que o Acervo manda numa conversa nova.
   */
  aoMandarAMao(ouvinte: (conversa: string) => void): void;
  /** A conversa saiu das abas desta janela (fechada, arquivada ou excluída): o que o recurso guardava dela não serve mais. */
  aoFechar(ouvinte: (conversa: string) => void): void;
  /** Manda `texto` na conversa, como um envio à mão, esteja ela à frente ou não. Só conversa aberta e livre. */
  enviar(conversa: string, texto: string): ResultadoDoEnvio;
  /**
   * Põe `texto` na caixa de escrever da conversa (no rascunho dela, se não está à frente), numa linha nova depois do
   * que já estiver escrito. false = a conversa não está aberta nesta janela.
   */
  porNaCaixa(conversa: string, texto: string): boolean;
  /** Devolve o foco à caixa de escrever (depois do clique num botão do recurso). */
  focarCaixa(): void;
  /**
   * O espaço do recurso acima da caixa de escrever, dentro do cartão dela: um elemento vazio, criado na primeira
   * chamada (um por recurso) e tirado pelo core ao desmontar. As classes, o `hidden` e o conteúdo são do recurso.
   */
  acimaDaCaixa(): HTMLElement;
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
    /** Uma linha de aviso na faixa de notas do Navegador (um erro que a pessoa precisa ler). */
    nota(texto: string): void;
  };
  /** A conversa e a caixa de escrever (`api` 2). */
  readonly conversa: ConversaDoRecurso;
}

/** O que `montar` devolve: o core chama `desmontar` quando a pessoa desliga o recurso (timers e ouvintes do recurso). */
export interface RecursoPagina {
  desmontar(): void;
}

/** `codigo/pagina.ts` exporta `montar` com esta assinatura. */
export type MontarRecurso = (api: RecursoPaginaApi) => RecursoPagina;
