/**
 * Páginas que um app derivado não tem (`semPaginas` da ficha → `caps.semPaginas`): a lista dos ids que podem sair, a
 * conferência da ficha e a decisão "esta página existe neste app?". Puro, com teste (scripts/tests/sem-paginas.test.mjs):
 * o main usa para conferir a ficha e recusar o `pagina_abrir`; o renderer, para a lateral, as abas e a paleta.
 *
 * O ponto único é `paginaDoApp`: quem abre uma página (openPage, activatePage e splitOn do paginas.ts, por onde passam
 * a lateral, a aba fixada, a tela dividida lembrada, a paleta, os atalhos e o controle externo) pergunta a ela. O
 * WhatsApp e o modo grátis não são páginas de aba, mas saem pelo mesmo campo (são linhas do mesmo grupo da lateral):
 * `temWhatsapp` e `temModoGratis` são o ponto único de cada um.
 */

/**
 * Uma página que a ficha pode tirar do app. `linha` é o id do botão dela na lateral (index.html, `#atalhos`).
 * `tipo`: "pagina" é uma linha do grupo Páginas, que abre uma aba; "agente" é uma linha de estado do grupo Agente (o
 * WhatsApp, o modo grátis), que sai com tudo o que é dela: a contagem "N de N prontos" e a consulta à máquina; no
 * WhatsApp, o espelho das conversas; no modo grátis, a opção do menu de modos, o tutorial e o turno nesse modelo.
 */
export interface PaginaEscondivel { id: string; rotulo: string; linha: string; oQueE: string; tipo: "pagina" | "agente" }

/**
 * As páginas que podem entrar em `semPaginas`. Ficam de fora, de propósito: a conversa e as Configurações (o app não
 * funciona sem elas, e nem são páginas de aba), o Terminal e os guias de tutorial (o login do Claude Code passa por
 * eles), e as páginas que só existem quando a ficha as pede (`inspector`, `extensao`: basta não pedir).
 */
export const PAGINAS_ESCONDIVEIS: readonly PaginaEscondivel[] = [
  { id: "tutoriais", rotulo: "Tutoriais", linha: "tutoriais-line", oQueE: "a lista dos passo a passo", tipo: "pagina" },
  { id: "acervo", rotulo: "Acervo", linha: "acervo-line", oQueE: "as skills do bot", tipo: "pagina" },
  { id: "conta-google", rotulo: "Conta Google", linha: "conta-google-line", oQueE: "a Conta Google da máquina (Gmail, Agenda, planilhas, backup)", tipo: "pagina" },
  { id: "gmail", rotulo: "E-mail", linha: "gmail-line", oQueE: "os e-mails da Conta Google da máquina", tipo: "pagina" },
  { id: "computador", rotulo: "Computador", linha: "computador-line", oQueE: "a tela do computador do bot, ao vivo", tipo: "pagina" },
  { id: "modulos", rotulo: "Módulos", linha: "modulos-line", oQueE: "os módulos de produto e o CRM da máquina", tipo: "pagina" },
  { id: "navegador", rotulo: "Navegador", linha: "navegador-line", oQueE: "o navegador dentro do app", tipo: "pagina" },
  { id: "whatsapp", rotulo: "WhatsApp", linha: "wa-line", oQueE: "o WhatsApp do agente da máquina: estado, pareamento e o espelho das conversas", tipo: "agente" },
  { id: "modo-gratis", rotulo: "Modo grátis", linha: "ollama-line", oQueE: "o modo grátis: o modelo que roda na máquina pelo Ollama, sem assinatura", tipo: "agente" },
];
const IDS = PAGINAS_ESCONDIVEIS.map((p) => p.id);

/** O que a conferência precisa saber do resto da ficha. */
export interface FichaParaSemPaginas { tutoriais: unknown; paginaUnica: unknown; abreEm: unknown; modulos: unknown }

/**
 * Confere o `semPaginas` de uma ficha (já sabido diferente de null): devolve o motivo da recusa, ou null quando vale.
 * Lista não vazia de ids conhecidos, sem repetir; nada que contradiga o resto da ficha; e nenhuma página que deixaria
 * outra, ainda à mostra, apontando para o vazio.
 */
export function conferirSemPaginas(lista: unknown, ficha: FichaParaSemPaginas): string | null {
  const aceitos = `aceitos: ${IDS.join(", ")}`;
  if (!Array.isArray(lista) || lista.length === 0 || lista.some((p) => typeof p !== "string")) return `semPaginas: null (todas as páginas) ou a lista dos ids das páginas que o app não tem (${aceitos})`;
  const ids = lista as string[];
  const estranho = ids.find((p) => !IDS.includes(p));
  if (estranho !== undefined) return `semPaginas: "${estranho}" não é uma página que pode sair (${aceitos}; a conversa, as Configurações e o Terminal ficam sempre)`;
  if (new Set(ids).size !== ids.length) return "semPaginas: não repita o id de uma página";
  if (ficha.paginaUnica !== null) return "semPaginas: não combina com paginaUnica (o app de uma página só já não tem as outras)";
  if (ids.includes("tutoriais") && ficha.tutoriais !== null) return 'semPaginas: "tutoriais" contradiz o campo tutoriais (a ficha escolhe os tutoriais do app; tire um dos dois)';
  if (ids.includes("modo-gratis") && Array.isArray(ficha.tutoriais) && ficha.tutoriais.includes(TUTORIAL_GRATIS)) return `semPaginas: "modo-gratis" contradiz o campo tutoriais (o tutorial "${TUTORIAL_GRATIS}" é o do modo grátis; tire um dos dois)`;
  if (ids.includes("modulos") && ficha.modulos !== null) return 'semPaginas: "modulos" contradiz o campo modulos (os módulos do produto do app moram nessa página; tire um dos dois)';
  if (typeof ficha.abreEm === "string" && ids.includes(ficha.abreEm)) return `semPaginas: "${ficha.abreEm}" é a página em que o app abre (abreEm); tire um dos dois`;
  // A página E-mail manda a pessoa para a Conta Google quando ainda não há conta: sem a Conta Google, o E-mail sai junto.
  if (ids.includes("conta-google") && !ids.includes("gmail")) return 'semPaginas: "conta-google" pede "gmail" junto (a página E-mail depende da Conta Google da máquina)';
  return null;
}

/**
 * A página `pageId` existe neste app? As filhas seguem a mãe: a página de um módulo (`modulo-<id>`) sai com a Módulos.
 * Os guias de tutorial (`tut-<id>`) não saem com a página Tutoriais: é por eles que o app pede o login do Claude Code.
 */
export function paginaDoApp(semPaginas: readonly string[], pageId: string): boolean {
  if (semPaginas.length === 0) return true;
  if (semPaginas.includes(pageId)) return false;
  if (pageId.startsWith("modulo-")) return !semPaginas.includes("modulos");
  // Conversa (`wa-<número>`) e grupo (`wag-<jid>`) do WhatsApp.
  if (pageId.startsWith("wa-") || pageId.startsWith("wag-")) return temWhatsapp(semPaginas);
  return true;
}

/**
 * O app tem o WhatsApp do agente? Sem ele (`"whatsapp"` em semPaginas), a janela se comporta como a de uma máquina sem
 * agente de WhatsApp: não consulta o estado na máquina (refreshWhatsapp), e daí não há linha no grupo Agente, nem
 * espelho das conversas, nem o botão de alternar a lista ao lado da caixa de mensagem.
 */
export const temWhatsapp = (semPaginas: readonly string[]): boolean => !semPaginas.includes("whatsapp");

/** O modelo do modo grátis (o provedor `ollama-local` do backend) e o tutorial que o instala. */
export const MODELO_GRATIS = "ollama-local";
export const TUTORIAL_GRATIS = "ollama-local";
/**
 * O app tem o modo grátis (o Ollama da máquina)? Sem ele (`"modo-gratis"` em semPaginas), a janela se comporta como a
 * de uma máquina que não o aguenta: não consulta o Ollama (refreshOllamaLine), e daí não há linha no grupo Agente, nem
 * a opção no menu de modos, nem o tutorial, nem a oferta da primeira abertura; e o main recusa o turno nesse modelo.
 */
export const temModoGratis = (semPaginas: readonly string[]): boolean => !semPaginas.includes("modo-gratis");
/** Uma conversa deste app pode usar este modelo? Só o do modo grátis sai, e só no app sem ele. */
export const modeloDoApp = (semPaginas: readonly string[], modelo: string): boolean => modelo !== MODELO_GRATIS || temModoGratis(semPaginas);
/** O que o main responde ao turno (e aos pedidos do Ollama) no app sem o modo grátis. */
export const SEM_MODO_GRATIS_MSG = "Este app não tem o modo grátis. Troque o modo desta conversa (o botão ao lado da caixa de mensagem) e mande de novo.";

/** Os ids dos botões da lateral que este app não mostra. */
export function linhasEscondidas(semPaginas: readonly string[]): string[] {
  return PAGINAS_ESCONDIVEIS.filter((p) => semPaginas.includes(p.id)).map((p) => p.linha);
}

/** A página a que um item da paleta de comandos leva (pelo id do item); null = o item não é de uma página que pode sair. */
export function paginaDoComando(itemId: string): string | null {
  if (itemId === "a:acervo") return "acervo";
  if (itemId === "a:gmail") return "gmail";
  if (itemId === "a:navegador" || itemId === "a:favs") return "navegador";
  if (itemId === "a:tutoriais" || itemId.startsWith("a:tut:")) return "tutoriais";
  if (itemId === "a:whatsapp") return "whatsapp";
  return null;
}
/** O item da paleta aparece neste app? */
export function comandoDoApp(semPaginas: readonly string[], itemId: string): boolean {
  // Do modo grátis: "usar o modelo nesta conversa" e o tutorial dele (que também sai com a página Tutoriais).
  if (!temModoGratis(semPaginas) && (itemId === `a:model:${MODELO_GRATIS}` || itemId === `a:tut:${TUTORIAL_GRATIS}`)) return false;
  const pagina = paginaDoComando(itemId);
  return pagina === null || !semPaginas.includes(pagina);
}

/**
 * Adicional "Navegador do agente" (add-on de ADDONS em src/main/app/variant-core.ts; a cópia do backend é
 * `ADDON_NAVEGADOR` de backend-colima/licenca.js): libera o Navegador, a aba e o agente navegando, como o Pro, em
 * qualquer app da pessoa. No Claude Code Compartilhado, cujo app tira o Navegador pela ficha, é ele que o devolve.
 */
export const ADDON_NAVEGADOR = "meu-bot-navegador";
/**
 * Adicional "Google e E-mail" (add-on de ADDONS em src/main/app/variant-core.ts; a cópia do backend é `ADDON_GOOGLE` de
 * backend-colima/licenca.js): libera, como o Pro, as páginas Conta Google e E-mail e o Gmail do agente. Não está em
 * PAGINAS_DO_ADDON: o app cuja ficha tira essas páginas (o Claude Code Compartilhado, numa máquina de todos) continua sem elas.
 */
export const ADDON_GOOGLE = "meu-bot-google";
/**
 * Adicional "Computador" (add-on de ADDONS em src/main/app/variant-core.ts, com a cópia em backend-colima/licenca.js):
 * libera a página Computador, a tela do bot ao vivo, como o Pro. A tela vai do app à máquina pelo SSH, sem o backend:
 * a trava é a do app (renderer e main). Não está em PAGINAS_DO_ADDON: o app cuja ficha tira o Computador (o Claude Code
 * Compartilhado, numa máquina de todos) continua sem ele.
 */
export const ADDON_COMPUTADOR = "meu-bot-computador";
/**
 * Adicional "CRM" (add-on de ADDONS em src/main/app/variant-core.ts; a cópia do backend é `ADDON_CRM` de
 * backend-colima/licenca.js, e a do job do WhatsApp, a de backend-colima/crm/licenca-crm.mjs): libera o CRM próprio
 * (no Gmail e no WhatsApp) como o Pro. Não é `meu-bot-crm`: esse nome é do app antigo e do add-on de antes de 22 out
 * (NAO_ADDON), que a máquina descarta e só usa para migrar licenças velhas.
 */
export const ADDON_CRM = "meu-bot-crm-avulso";
/**
 * Adicional "Acervo" (add-on de ADDONS em src/main/app/variant-core.ts, com a cópia em backend-colima/licenca.js):
 * libera, como o Pro, a página Acervo (paginas-de-adicional.ts no meu-bot). É só a página: as skills são do bot e
 * continuam com ele sem o adicional. Está em PAGINAS_DO_ADDON: no Claude Code Compartilhado, cuja ficha tira o Acervo,
 * é ele (ou o Pro) que o devolve, como o Navegador.
 */
export const ADDON_ACERVO = "meu-bot-acervo";
/**
 * Página que a ficha tirou e que volta quando a licença da máquina traz o acesso a ela: o add-on dela ou o Pro (a
 * janela decide com a regra de cada página, renderer.ts › paginasDaLicenca). O super admin tem os dois pela cortesia.
 */
export const PAGINAS_DO_ADDON: Readonly<Record<string, string>> = { navegador: ADDON_NAVEGADOR, acervo: ADDON_ACERVO };
/** O `semPaginas` que ainda vale com a licença lida: sai a página cujo add-on `temAddon` diz que está liberado. */
export function semPaginasComAddons(semPaginas: readonly string[], temAddon: (nome: string) => boolean): string[] {
  return semPaginas.filter((p) => { const addon = PAGINAS_DO_ADDON[p]; return addon === undefined || !temAddon(addon); });
}
