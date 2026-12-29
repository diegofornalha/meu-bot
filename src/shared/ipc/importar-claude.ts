/** Importar do Claude Code: as conversas do terminal deste computador (~/.claude/projects) viram conversas do app. */

/** De onde veio a conversa importada; fica gravado nela. */
export interface OrigemClaudeCode {
  /** Id da sessão do Claude Code (o nome do arquivo .jsonl). */
  sessao: string;
  /** Nome da pasta do projeto. */
  projeto: string;
  branch?: string;
  /** "dono/repositorio" no GitHub. */
  repo?: string;
  /** Última mensagem da sessão na hora de importar (ISO). */
  ate: string;
  /** Mensagens que ficaram de fora por tamanho. */
  fora: number;
}
export interface SessaoClaudeCode {
  id: string; titulo: string; projeto: string; branch: string | null;
  /** Última alteração do arquivo (ISO). */
  em: string;
  /** A conversa desta janela que já veio desta sessão; null = ainda não importada. */
  importada: string | null;
}
export interface PreviaClaudeCode {
  /** Senha desta prévia: só ela é importada. */
  previa: string;
  id: string; titulo: string; projeto: string; branch: string | null; repo: string | null;
  mensagens: number; fora: number;
  /** O resumo que o próprio Claude Code fez da parte antiga vai junto. */
  resumo: boolean;
  /** Trechos com cara de senha ou chave trocados por um aviso. */
  ocultos: number;
  /** O projeto tem mudanças que não estão no GitHub; null = não deu para saber. */
  pendente: boolean | null;
}
