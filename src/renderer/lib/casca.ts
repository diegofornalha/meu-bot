/**
 * A casca da janela (lateral, abas e caixa de mensagem), a parte pura: o resumo do grupo "Agente", qual linha da
 * lateral é a da página na frente, a etiqueta "Pro" e o texto de exemplo da caixa. Sem DOM: testável com node --test.
 * Regra de desenho: resumo em uma linha → clique abre o detalhe; nada some, só fica a um clique.
 */
import type { NomeIcone } from "./icones.js";

/** Uma linha de estado do grupo "Agente" (WhatsApp, Claude Code, Ollama), como o DOM a mostra agora. */
export interface LinhaAgente { visivel: boolean; pronto: boolean }
export interface ResumoAgente {
  /** Linhas à mostra (as `hidden` não contam: máquina sem WhatsApp, Ollama não instalado…). */
  total: number;
  prontos: number;
  /** "2 de 3 prontos". Vazio quando não há resumo a mostrar. */
  texto: string;
  /** Verde só com tudo pronto; âmbar no resto (vermelho assustaria: o detalhe a um clique diz o que falta). */
  tom: "ok" | "warn";
  /** "grupo-vazio": nada a mostrar, nem o título; "linha": uma linha só, direto, sem resumo; "resumo": duas ou mais. */
  modo: "grupo-vazio" | "linha" | "resumo";
}

export function resumoAgente(linhas: readonly LinhaAgente[]): ResumoAgente {
  const visiveis = linhas.filter((l) => l.visivel);
  const total = visiveis.length;
  const prontos = visiveis.filter((l) => l.pronto).length;
  const tom = total > 0 && prontos === total ? "ok" : "warn";
  if (total < 2) return { total, prontos, texto: "", tom, modo: total === 0 ? "grupo-vazio" : "linha" };
  return { total, prontos, texto: `${prontos} de ${total} ${prontos === 1 ? "pronto" : "prontos"}`, tom, modo: "resumo" };
}

/** O nome do ícone do agente no trilho leva o título do grupo junto: "Agente · 0 de 2 prontos" (o cartão da lateral
 * aberta mostra o título à parte). */
export const rotuloDoResumo = (titulo: string, texto: string): string => titulo === "" ? texto : `${titulo} · ${texto}`;

/**
 * O grupo de páginas da lateral, aberto ou recolhido (localStorage da janela). A lateral nova tem a chave dela e nasce
 * aberta (as páginas rolam junto com as conversas, não tomam mais a altura da lista); a de antes (admin) segue com a
 * chave antiga e nasce recolhida. A chave antiga não serve de escolha para a nova: o app a gravava sozinho ao abrir.
 */
export const CHAVE_PAGINAS = { nova: "paginasAbertas", antiga: "atalhosAbertos" } as const;
export const paginasAbertas = (guardado: string | null, lateralNova: boolean): boolean => lateralNova ? guardado !== "0" : guardado === "1";

/** O que o app tem das linhas do grupo (a ficha de um derivado tira o WhatsApp e o modo grátis, e pede a ponte local). */
export interface GrupoAgenteEntrada { whatsapp: boolean; modoGratis: boolean; ponte: boolean }
/**
 * O título do grupo e a dica da linha de resumo, só com o que o app tem. O app da ponte local (o Claude Code da máquina
 * compartilhada trabalhando neste computador) não tem "agente": o grupo é do Claude Code. No meu-bot, tudo como sempre.
 */
export function grupoAgente(e: GrupoAgenteEntrada): { titulo: string; dica: string } {
  const partes = [...(e.whatsapp ? ["WhatsApp"] : []), "Claude Code", ...(e.modoGratis ? ["modo grátis"] : []), ...(e.ponte ? ["este computador"] : [])];
  const lista = partes.length === 1 ? partes[0] ?? "" : `${partes.slice(0, -1).join(", ")} e ${partes.at(-1) ?? ""}`;
  return { titulo: e.ponte ? "Claude Code" : "Agente", dica: `Mostrar ou recolher o que ${e.ponte ? "este app" : "o seu bot"} usa: ${lista}` };
}

/** Páginas cujo id é o da linha da lateral sem o sufixo (`gmail` → `#gmail-line`). */
const COM_LINHA = new Set(["tutoriais", "acervo", "conta-google", "gmail", "computador", "inspector", "modulos", "extensao", "navegador", "suporte", "auditoria", "preparar", "usuarios", "claude-global", "link-publico"]);
/**
 * O id da linha da lateral que leva à página na frente, para o realce de "você está aqui"; null quando a página não
 * tem linha (conversa do WhatsApp, atividade do agente, coluna vazia). Páginas filhas realçam a linha de onde saíram:
 * o guia de um tutorial (`tut-…`), cada terminal (`term-…`) e a página de um módulo (`modulo-…`).
 */
export function linhaDaPagina(pageId: string | null, temLinha: (id: string) => boolean = () => false): string | null {
  if (pageId === null) return null;
  if (COM_LINHA.has(pageId)) return `${pageId}-line`;
  if (pageId.startsWith("tut-")) return "tutoriais-line";
  if (pageId.startsWith("term-")) return "terminal-line";
  // A página de um módulo com "Mostrar na lateral" realça a linha dele; sem ela, a de Módulos. A aba que a página
  // abriu (`modulo-<id>@<tela>`, modulos-lateral-core.ts) realça a mesma linha da página de onde saiu.
  if (pageId.startsWith("modulo-")) { const mae = pageId.replace(/@.*$/, ""); return temLinha(`${mae}-line`) ? `${mae}-line` : "modulos-line"; }
  return null;
}

/**
 * Etiqueta "Pro" de uma linha da lateral: só no produto free (nos apps com assinatura tudo é um pacote só) e só para
 * quem não tem o acesso. `acesso` null = a licença ainda não foi lida: fica em branco, para quem é Pro não ver a
 * etiqueta piscar a cada abertura.
 */
export const etiquetaPro = (planoExigido: string, acesso: string | null): string => (planoExigido === "free" && acesso !== null && acesso !== "ok" ? "Pro" : "");

/** O que a linha do Navegador mostra à direita: as abas abertas; sem nenhuma, a etiqueta do plano (ou nada). */
export const contagemNavegador = (abas: number, etiqueta: string): string => (abas <= 0 ? etiqueta : abas === 1 ? "1 aba" : `${abas} abas`);

/**
 * Texto de exemplo da caixa de mensagem, em língua de quem conversa: sem "rodar um comando na máquina" e sem a lista
 * de teclas (Enter envia, como em todo app de mensagem; a folha de atalhos tem o resto). `host` vazio = a janela ainda
 * não disse de quem é (antes do window:info): fica o texto neutro, o mesmo do HTML. `neste` é "neste Mac" ou
 * "neste Windows" (lib/plataforma.ts): só na janela do próprio computador vale dizer onde a tarefa acontece.
 */
export function placeholderDaCaixa(host: string, neste: string = "neste Mac"): string {
  return `Pergunte algo ou peça uma tarefa${host === "local" ? ` ${neste}` : ""}…`;
}

/**
 * O ícone de cada modo no controle da caixa de escrever, no menu de modos e no aviso de troca: um desenho de traço, na
 * cor do texto. A cor do modo (`matizDoModelo`) fica na pílula da aba e da linha de uso, e num ponto ao lado do nome.
 * Conversa é o balão, Agente o robô, o modo grátis o processador (roda no computador do bot); modo de módulo, a faísca.
 */
const ICONE_DO_MODO: Readonly<Record<string, NomeIcone>> = { claudecode: "message-square", agente: "bot", planejar: "book-open", "ollama-local": "cpu" };
export const iconeDoModo = (modo: string): NomeIcone => (Object.hasOwn(ICONE_DO_MODO, modo) ? ICONE_DO_MODO[modo] : undefined) ?? "sparkles";

/** Sufixo do modo que o bot desta janela não oferece, na lista de modos (e a expressão que o tira de volta). */
export const SEM_MODO = " · não disponível aqui";
export const SEM_MODO_RE = / · não disponível aqui$/;

/**
 * O aviso que abre uma conversa nova: com quem a pessoa está falando, sem "backend" nem "Claude Code por baixo".
 * `bot` null = a janela é do próprio computador (`neste` = "neste Mac" / "neste Windows").
 */
export function textoNovaConversa(bot: string | null, neste: string = "neste Mac"): string {
  const p = partesNovaConversa(bot, neste);
  return p.bot === null ? p.frase : `${p.frase} (${p.bot}).`;
}

/**
 * O mesmo aviso em partes, para a tela desenhar o nome do bot numa etiqueta: `frase` é o texto corrido e `bot` o
 * nome que vai na etiqueta (null na janela do próprio computador, em que a frase já diz tudo e não há etiqueta).
 */
export function partesNovaConversa(bot: string | null, neste: string = "neste Mac"): { frase: string; bot: string | null } {
  return bot === null ? { frase: `Nova conversa. O seu bot responde daqui, ${neste}.`, bot: null } : { frase: "Nova conversa com o seu bot", bot };
}
