/**
 * Adicionais do app que seguem o padrão do Tema pelo chat (decisão do dono em 29 dez 2026: "todos os outros devem
 * seguir esse padrão"). Cada um tem o repositório dele, que traz duas coisas:
 * - o **módulo** (`modulos.json`): o que a pessoa instala em cada máquina, pelo cartão da página Módulos ("Falta
 *   instalar" → Instalar → importar do repositório, com a prévia de Meus módulos);
 * - o **recurso** (`recurso.json`, docs/guia/recursos.md): o código da janela, que entra no app no empacotamento, pelo
 *   commit aprovado em `recursos.json`, e só roda na janela da máquina em que o módulo está ligado.
 *
 * Quem libera fica aqui, no core: o repositório de um adicional não decide a própria licença, e um manifesto que cite
 * um add-on fora desta tabela é recusado (`parseManifesto`, src/main/recursos/recursos-core.ts). O direito vale pela
 * licença da conta meu-bot (`licencaDaConta`), sem o passo "Liberar na máquina"; o módulo na máquina não dá o direito.
 * A regra que diz `maquina` aceita também a licença da máquina da janela (o plano que o admin aplicou nela).
 * A regra pura está em src/main/licenca/adicional-core.ts, e o estado que o cartão lê, em src/main/licenca/adicional.ts.
 *
 * Nem todo adicional tem código de janela para levar. A Status line é uma linha que divide o lugar com o que é de
 * todos (o Zoom, a lista dos MCPs), e o desenho dela fica no core: o repositório dela traz o módulo e o cartão, e o
 * core pergunta se o adicional vale na janela (`adicionalLigado`, src/renderer/recursos/adicionais.ts). O Esforço do
 * Claude é o mesmo caso: o medidor mora ao lado do seletor de modelo, e o nível de cada turno é o processo principal
 * que manda, depois de perguntar se o adicional vale na máquina da conversa (`adicionalNoTurno`,
 * src/main/licenca/adicional.ts).
 */

export interface RegraDoAdicional {
  /** O add-on que libera, pelo nome que ele tem em ADDONS (src/main/app/variant-core.ts). */
  addon: string;
  /**
   * O recurso que traz o código dele: o `id` do `recurso.json` de lá e da lista `recursos.json` daqui. Só esse recurso
   * pode se dizer este adicional, e todo app com conversa o leva (`Produto.recursos`, src/main/app/variant-core.ts).
   */
  recurso: string;
  /**
   * O módulo dele na máquina: o `id` do `modulos.json` do repositório. É por ele que o app sabe em que máquina o
   * adicional está ligado (a listagem dos módulos de cada uma e a leitura na abertura da janela dela), e é a ficha que
   * o cartão abre.
   */
  modulo: string;
  /**
   * O repositório dele: o que o "Instalar" do cartão importa. É o mesmo de onde o código da janela veio (a entrada do
   * recurso em `recursos.json` tem de apontar para cá).
   */
  repo: string;
  /** A página dele no Marketplace (console da conta), quando o catálogo não traz o slug. */
  slug: string;
  /** O teste grátis do Pro libera? Acabou o teste, sai junto (o módulo fica na máquina, sem efeito). */
  teste: boolean;
  /** O Pro em vigor inclui este adicional: quem tem o plano não assina à parte. */
  pro?: true;
  /**
   * A licença da máquina da janela também libera, sem o adicional estar na conta: o add-on aplicado nela e, na regra
   * que o Pro inclui, o Pro dela (no app de um produto, o produto em dia). É o caso de quem recebeu o plano do admin,
   * máquina por máquina. Vale só na janela daquela máquina; o direito da conta vale em todas.
   */
  maquina?: true;
}

/** Os adicionais que seguem o padrão. O Pro só inclui o que diz `pro`. */
export const ADICIONAIS_DO_APP: readonly RegraDoAdicional[] = [
  // Fila de mensagens: o que se escreve durante a resposta espera acima da caixa.
  { addon: "meu-bot-fila", recurso: "fila", modulo: "fila", repo: "https://github.com/meu-bot-modulos/meu-bot-fila", slug: "fila", teste: true },
  // Anexos na conversa: o clipe ao lado do Novo, o arrastar para a caixa e as etiquetas do que vai com a mensagem. Levar o
  // arquivo à máquina do agente e mostrar o nome na bolha continuam no core (src/main/conversa/anexos.ts): a mensagem
  // com arquivos só sai para a máquina em que este adicional roda (`assertAnexos`).
  { addon: "meu-bot-anexos", recurso: "anexos", modulo: "anexos", repo: "https://github.com/meu-bot-modulos/meu-bot-anexos", slug: "anexos", teste: true },
  // Status line: a linha de uso embaixo da conversa e o tutorial Status line. O Pro a inclui, e a licença da máquina
  // também libera. O desenho da linha (renderer.ts › paintContext) e a coleta na máquina (statusline.sh, o cache de
  // limites) continuam no core: a coleta é de todos, e a linha divide o lugar com o Zoom e com a lista dos MCPs.
  { addon: "meu-bot-statusline", recurso: "statusline", modulo: "statusline", repo: "https://github.com/meu-bot-modulos/meu-bot-statusline", slug: "statusline", teste: true, pro: true, maquina: true },
  // Esforço do Claude: o medidor ao lado do modelo e o nível que vai em cada turno. O Pro não o inclui, o teste grátis
  // também não, e a licença da máquina libera. O desenho do medidor (renderer/conversa/esforco-claude.ts) e o nível do
  // turno (main/conversa/esforco-adicional.ts) continuam no core: a escolha mora nas preferências, por máquina, e onde
  // o adicional não vale o turno vai em Baixo, regra que um repositório de fora não decide.
  { addon: "meu-bot-esforco", recurso: "esforco", modulo: "esforco", repo: "https://github.com/meu-bot-modulos/meu-bot-esforco", slug: "esforco-do-claude", teste: false, maquina: true },
];

/** A regra do add-on; null para o que não é um adicional desta tabela. */
export const regraDoAdicional = (addon: unknown): RegraDoAdicional | null => (typeof addon !== "string" ? null : ADICIONAIS_DO_APP.find((r) => r.addon === addon) ?? null);
/** A regra pelo módulo da máquina; null para o módulo que não é de um adicional desta tabela. */
export const regraDoModulo = (id: unknown): RegraDoAdicional | null => (typeof id !== "string" ? null : ADICIONAIS_DO_APP.find((r) => r.modulo === id) ?? null);
