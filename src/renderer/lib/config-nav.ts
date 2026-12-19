/**
 * A navegação das Configurações: a ordem, o nome e o desenho de cada assunto. Puro, para o teste garantir que todo
 * `<details class="group" data-group="…">` do index.html tem linha aqui (assunto sem linha ficaria inalcançável).
 */
export interface ItemNav { id: string; nome: string; icone: string; avancado: boolean }

/** Do que a pessoa mais procura para o que quase ninguém mexe; os dois últimos ficam sob o título "Avançado". */
export const NAVEGACAO: readonly ItemNav[] = [
  { id: "conta", nome: "Sua conta", icone: "user-round", avancado: false },
  { id: "aparencia", nome: "Aparência", icone: "palette", avancado: false },
  { id: "notificacoes", nome: "Notificações", icone: "bell", avancado: false },
  { id: "texto", nome: "Texto", icone: "type", avancado: false },
  { id: "seguranca", nome: "Segurança", icone: "shield", avancado: false },
  { id: "espaco", nome: "Espaço", icone: "hard-drive", avancado: false },
  { id: "recursos", nome: "Recursos", icone: "blocks", avancado: false },
  { id: "suporte", nome: "Suporte", icone: "life-buoy", avancado: false },
  { id: "sobre", nome: "Sobre e atualização", icone: "info", avancado: false },
  { id: "avancado", nome: "Avançado", icone: "sliders-horizontal", avancado: true },
  { id: "mcp", nome: "Controle externo", icone: "plug", avancado: true },
];

/** As linhas da navegação para os assuntos que existem na página, na ordem acima. */
export function ordemDaNavegacao(existentes: readonly string[]): ItemNav[] {
  return NAVEGACAO.filter((i) => existentes.includes(i.id));
}

/** O assunto a abrir: o pedido, se esta janela o mostra; senão o primeiro da ordem que ela mostra (`null` se nenhum). */
export function primeiroAssunto(visiveis: readonly string[], pedido: string | null): string | null {
  if (pedido !== null && visiveis.includes(pedido)) return pedido;
  return NAVEGACAO.find((i) => visiveis.includes(i.id))?.id ?? null;
}

/**
 * No Duo fechado (uma coluna) as Configurações mostram a lista dos assuntos OU um assunto, com voltar. Ao abrir: quem
 * chega pedindo um assunto que esta janela mostra (deep link) vai direto a ele; quem abre pelo botão, pelo atalho ou com
 * um pedido que a janela não tem começa pela lista.
 */
export const listaNaTelaAoAbrir = (visiveis: readonly string[], pedido: string | null): boolean => pedido === null || !visiveis.includes(pedido);
