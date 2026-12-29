/**
 * Controle remoto (MCP), parte pura: o catálogo de ferramentas que o app oferece a um cliente MCP deste computador
 * (Claude Code, Cursor…), o roteador que diz para onde cada ferramenta vai (socket do terminal, que também tem as
 * rotas do app, ou socket do Navegador), a conferência de um pedido HTTP (só POST /mcp, loopback, Bearer) e o
 * JSON-RPC do MCP (initialize, ping, tools/list, tools/call). Servidor sem sessão, resposta JSON pura, token de 32
 * bytes, como o Remote Control do Rambox. Segue a revisão 2025-06-18 do MCP: sem lote JSON-RPC (saiu do protocolo
 * nessa revisão), sem `structuredContent` (não declaramos `outputSchema`; o resultado vai só como texto JSON) e
 * nenhum cabeçalho CORS (o `corsHeaders` do CRM fica fora daqui de propósito: Host e Origin são a defesa).
 * Sem Electron: testável com node --test.
 */
import { randomBytes } from "node:crypto";
import type { Capabilities } from "../../shared/ipc";
import { paginaDoApp, temModoGratis, temWhatsapp } from "../../shared/sem-paginas";
import { entradasLocais, lerConfig, objeto } from "../claude-code/config-core";
import { autorizado, hostOk } from "../extensao-gmail/extensao-api-core";
import { GRUPOS_MCP, grupoLigado, type GrupoMcp } from "../../shared/controle-externo";

export const CAMINHO = "/mcp";
/** Corpo máximo de um pedido (as chamadas são pequenas; o Rambox aceita 8 MB). */
export const MAX_CORPO = 1024 * 1024;
export const PORTA_MIN = 1024;
export const PORTA_MAX = 65535;
export const isPortaMcp = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= PORTA_MIN && v <= PORTA_MAX;
/** Token = 32 bytes em hex (o mesmo tamanho do backend local). */
export const gerarToken = (): string => randomBytes(32).toString("hex");
export const isToken = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);

/** Anotações do MCP: o cliente mostra o que só lê, o que age e o que destrói. */
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const ACTION = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const DESTRUCTIVE = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } as const;
const OPEN = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } as const;

export interface Ferramenta {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  annotations: typeof READ | typeof ACTION | typeof WRITE | typeof DESTRUCTIVE | typeof OPEN;
}
const S = (props: Record<string, unknown>, required: string[] = []): Ferramenta["inputSchema"] => ({ type: "object", properties: props, ...(required.length > 0 ? { required } : {}) });
const MAQ = { maquina: { type: "string", description: "máquina da janela (ex.: agente-box-lv); opcional se só uma janela está aberta" } };
const ALVO = { alvo: { type: "string", enum: ["app", "pagina"], description: "app (padrão): a interface do app; pagina: a página embutida à vista (Inspector, página de módulo)" } };
const ABA = { aba: { type: "number", description: "id da aba do Navegador (veja nav_abas); sem ele, a aba deste cliente" } };
/** Páginas que `pagina_abrir` põe na frente (as mesmas que a aba fixada sabe abrir). */
export const PAGINAS_APP = ["tutoriais", "acervo", "inspector", "modulos", "extensao", "conta-google", "gmail", "computador", "navegador"] as const;
export type PaginaApp = (typeof PAGINAS_APP)[number];
export const TEMAS = ["system", "light", "dark"] as const;

export const FERRAMENTAS: readonly Ferramenta[] = [
  { name: "app", description: "Este app: nome, versão, tema, as janelas de máquina abertas (qual está em foco) e as máquinas conhecidas.", inputSchema: S({}), annotations: READ },
  { name: "uso", description: "A pessoa está usando este app agora? emUso, os motivos em texto (conversa respondendo, terminais abertos, mexeu no computador há pouco), ociosoHaSeg, conversaOcupada, terminais e janelaEmFoco. Pergunte antes de fechar ou reinstalar o app.", inputSchema: S({}), annotations: READ },
  { name: "janela_abrir", description: "Abre (ou traz à frente) a janela de uma máquina do ~/.ssh/config, ou \"local\" para este Mac.", inputSchema: S({ maquina: { type: "string" } }, ["maquina"]), annotations: ACTION },
  { name: "pagina_abrir", description: `Põe uma página na frente da janela: ${PAGINAS_APP.join(", ")}.`, inputSchema: S({ ...MAQ, pagina: { type: "string", enum: [...PAGINAS_APP] } }, ["pagina"]), annotations: ACTION },
  { name: "tema", description: "Troca o tema do app (system, light, dark); vale para todas as janelas.", inputSchema: S({ tema: { type: "string", enum: [...TEMAS] } }, ["tema"]), annotations: WRITE },
  { name: "print_janela", description: "Captura a janela inteira do app (a da máquina pedida, ou a em foco) como imagem. marcas=true desenha o número de cada elemento da última leitura (ui_ler).", inputSchema: S({ ...MAQ, marcas: { type: "boolean" } }), annotations: READ },
  // A interface do próprio app (não as páginas do Navegador): ler é livre; clicar, digitar e teclar são execução, porque
  // um clique no app desconecta o WhatsApp, sai da conta ou apaga uma conversa.
  { name: "ui_ler", description: "A interface do app na janela: o texto à vista e os botões, links e campos numerados. O conteúdo das abas do Navegador (nav_ler) e dos terminais (terminal_ler) fica de fora. A tela do Computador é imagem: só print_janela.", inputSchema: S({ ...MAQ, ...ALVO }), annotations: READ },
  { name: "ui_clicar", description: "Clica num elemento da interface do app: n (de ui_ler), ou por texto ou seletor CSS. A pessoa vê acontecer. Devolve o ponto clicado (ponto: x, y, vw, vh em pixels da página). direito=true é o clique direito, que abre os menus da aba da conversa e do WhatsApp (leia com menu_ler).", inputSchema: S({ ...MAQ, ...ALVO, direito: { type: "boolean" }, n: { type: "number" }, texto: { type: "string" }, seletor: { type: "string" } }), annotations: DESTRUCTIVE },
  { name: "ui_digitar", description: "Digita num campo da interface do app (n de ui_ler, seletor, ou o campo em foco); enter=true confirma.", inputSchema: S({ ...MAQ, ...ALVO, n: { type: "number" }, seletor: { type: "string" }, texto: { type: "string" }, enter: { type: "boolean" } }, ["texto"]), annotations: DESTRUCTIVE },
  // A paleta de comandos e a conversa, pelo nome: chegar a qualquer estado sem depender de onde está o botão.
  { name: "comando_listar", description: "Tudo o que a paleta de comandos (Cmd+K) oferece nessa janela: ações (a:settings, a:new, a:whatsapp…), conversas (c:<id>), tutoriais e modelos, cada um com o id para comando_rodar.", inputSchema: S(MAQ), annotations: READ },
  { name: "comando_rodar", description: "Roda um item da paleta de comandos pelo id (de comando_listar): abrir Configurações, conversa nova, trocar de conversa, arquivar, abrir um tutorial… Responde ao disparar: se a ação falhar depois, o erro aparece em erros_ler.", inputSchema: S({ ...MAQ, id: { type: "string" } }, ["id"]), annotations: DESTRUCTIVE },
  { name: "conversa_enviar", description: "Manda uma mensagem ao agente, como a pessoa faria (a mensagem aparece na tela). Sem id: na conversa da frente. Com id (de conversas_listar): naquela conversa, sem trazê-la para a frente (a pessoa segue na tela em que está); ela precisa estar aberta como aba (aberta=true; senão comando_rodar c:<id>). Recusa se o agente ainda está respondendo. A resposta se lê com conversa_ler.", inputSchema: S({ ...MAQ, texto: { type: "string" }, id: { type: "string" } }, ["texto"]), annotations: DESTRUCTIVE },
  // O que não está no DOM: os menus nativos e o "Salvar como" da exportação.
  { name: "menu_ler", description: "Os itens do menu nativo aberto na janela (o da aba de uma conversa, o de um contato ou grupo do WhatsApp), com o caminho pelos submenus (\"Exportar › Markdown (.md)\") e se estão ligados. null: nenhum menu aberto (abra com ui_clicar direito=true).", inputSchema: S({}), annotations: READ },
  { name: "menu_escolher", description: "Escolhe um item do menu nativo aberto pelo rótulo (de menu_ler; vale o fim do caminho), como o clique da pessoa; ou fechar=true só fecha.", inputSchema: S({ rotulo: { type: "string" }, fechar: { type: "boolean" } }), annotations: DESTRUCTIVE },
  { name: "conversa_exportar", description: "O texto de uma conversa (id de conversas_listar) em Markdown (padrão) ou JSON: o mesmo que \"Exportar\" grava, sem abrir a janela de salvar.", inputSchema: S({ ...MAQ, id: { type: "string" }, formato: { type: "string", enum: ["md", "json"] } }, ["id"]), annotations: READ },
  // O estado sem depender da tela: o que as páginas mostrariam, lido direto.
  { name: "estado", description: "Retrato da máquina da janela, sem depender da tela: configurações, WhatsApp (conectado ou não), Claude Code, Ollama, Conta Google, backup, licença e módulos. Cada parte responde por si; a que falha vem como {erro}. Sem chaves nem senhas.", inputSchema: S(MAQ), annotations: READ },
  { name: "conversas_listar", description: "As conversas com o agente nessa máquina: id, título, quantas mensagens, se está aberta, arquivada ou com o agente respondendo (ocupada). retomaEm: a resposta parou no limite de uso das contas e o app manda \"continue\" sozinho nessa hora (não precisa mandar).", inputSchema: S(MAQ), annotations: READ },
  { name: "conversa_ler", description: "As últimas mensagens de uma conversa (id de conversas_listar; ultimas: padrão 20, até 100). ocupada=true: o agente ainda está respondendo, leia de novo depois.", inputSchema: S({ ...MAQ, id: { type: "string" }, ultimas: { type: "number" } }, ["id"]), annotations: READ },
  // Depurar sem reabrir o app em modo de teste: o que a interface reclamou e o que o app registrou.
  { name: "erros_ler", description: "Erros e avisos do console da interface do app nessa janela, quedas do processo da página e travamentos, do mais velho ao mais novo. desde (data ISO ou ms) traz só os posteriores; guarde a hora antes de agir e leia depois.", inputSchema: S({ ...MAQ, desde: { type: ["string", "number"] }, limite: { type: "number" } }), annotations: READ },
  { name: "tela_print", description: "Captura a TELA INTEIRA deste computador (não só a janela do app), como imagem. Só aparece com o \"Permitir suporte\" ligado pela pessoa.", inputSchema: S({}), annotations: READ },
  { name: "ponte_estado", description: "O \"Este computador\" (a ponte): fase (desligada, subindo, ligada, erro), nível de acesso, se há pasta, o passo e o motivo do último \"não ligou\", e as últimas linhas [ponte] do log.", inputSchema: S({}), annotations: READ },
  { name: "diagnostico", description: "O diagnóstico deste computador, o mesmo que o app manda à conta: versão, sistema, Este Windows, a ponte, a atualização e os erros recentes do log.", inputSchema: S({}), annotations: READ },
  { name: "log_ler", description: "Últimas linhas do log do app (meu-bot.log): túnel, backend, atualização, Navegador, ações do controle. filtro (texto, sem diferenciar maiúsculas), desde (data ISO ou ms), linhas (padrão 100, até 500).", inputSchema: S({ linhas: { type: "number" }, filtro: { type: "string" }, desde: { type: ["string", "number"] } }), annotations: READ },
  { name: "ui_tecla", description: "Aperta uma tecla na interface do app (enter, tab, esc, down, up…).", inputSchema: S({ ...MAQ, ...ALVO, tecla: { type: "string" } }, ["tecla"]), annotations: DESTRUCTIVE },
  { name: "ui_gravacao", description: "Modo gravação, para gravar a tela do app num vídeo: on=true esconde o e-mail da conta e as prévias das conversas e passa a anotar clique, rolagem ou tecla de verdade que não veio deste controle; on=false volta ao normal e devolve essas ações de fora (fora: [{ms, tipo, em}]); sem on, só consulta.", inputSchema: S({ ...MAQ, on: { type: "boolean" } }), annotations: WRITE },
  { name: "terminais", description: "Terminais abertos no app (id, máquina, número).", inputSchema: S({}), annotations: READ },
  { name: "terminal_abrir", description: "Abre uma aba de terminal nova na janela da máquina e devolve o id e o prompt.", inputSchema: S(MAQ), annotations: ACTION },
  { name: "terminal_ler", description: "Últimas linhas da tela de um terminal (sem cores).", inputSchema: S({ id: { type: "string" }, linhas: { type: "number" } }, ["id"]), annotations: READ },
  // Digitar no shell e rodar JavaScript numa página logada são execução arbitrária: destrutivas para o cliente pedir confirmação.
  { name: "terminal_digitar", description: "Digita no terminal (a pessoa vê na hora). texto com enter=true roda o comando; ou tecla: enter, tab, esc, ctrl+c, ctrl+d, cima, baixo…", inputSchema: S({ id: { type: "string" }, texto: { type: "string" }, enter: { type: "boolean" }, tecla: { type: "string" } }, ["id"]), annotations: DESTRUCTIVE },
  { name: "tela_dividir", description: "Mais uma coluna na tela do app: um terminal (id) ou uma página (navegador, tutoriais, acervo, vazia).", inputSchema: S({ ...MAQ, id: { type: "string" }, pagina: { type: "string", enum: ["navegador", "tutoriais", "acervo", "vazia"] } }), annotations: ACTION },
  { name: "tela_juntar", description: "Tira uma coluna (id do terminal ou pagina) ou todas (sem argumentos).", inputSchema: S({ ...MAQ, id: { type: "string" }, pagina: { type: "string", enum: ["navegador", "tutoriais", "acervo"] } }), annotations: ACTION },
  { name: "nav_abas", description: "Abas do Navegador do app (id, url, título, quem usa).", inputSchema: S(MAQ), annotations: READ },
  { name: "nav_abrir", description: "Abre uma url numa aba deste cliente (nova=true força aba nova; aba=N navega naquela).", inputSchema: S({ ...MAQ, url: { type: "string" }, nova: { type: "boolean" }, aba: { type: "number" } }, ["url"]), annotations: OPEN },
  { name: "nav_ler", description: "Texto da página e os elementos clicáveis numerados.", inputSchema: S({ ...MAQ, ...ABA }), annotations: READ },
  { name: "nav_clicar", description: "Clica no elemento n (de nav_ler), ou por texto ou seletor CSS.", inputSchema: S({ ...MAQ, ...ABA, n: { type: "number" }, texto: { type: "string" }, seletor: { type: "string" } }), annotations: ACTION },
  { name: "nav_digitar", description: "Digita texto no campo n (ou seletor); enter=true confirma.", inputSchema: S({ ...MAQ, ...ABA, n: { type: "number" }, seletor: { type: "string" }, texto: { type: "string" }, enter: { type: "boolean" } }, ["texto"]), annotations: ACTION },
  { name: "nav_tecla", description: "Aperta uma tecla na página (enter, tab, esc, down, up…).", inputSchema: S({ ...MAQ, ...ABA, tecla: { type: "string" } }, ["tecla"]), annotations: ACTION },
  { name: "nav_print", description: "Captura a aba como imagem. marcas=true desenha na imagem o número de cada elemento da última leitura (nav_ler), o mesmo usado em nav_clicar e nav_digitar.", inputSchema: S({ ...MAQ, ...ABA, marcas: { type: "boolean" } }), annotations: READ },
  { name: "nav_recarregar", description: "Recarrega a aba.", inputSchema: S({ ...MAQ, ...ABA }), annotations: ACTION },
  { name: "nav_voltar", description: "Volta uma página.", inputSchema: S({ ...MAQ, ...ABA }), annotations: ACTION },
  { name: "nav_js", description: "Roda JavaScript na página e devolve o resultado (até 8000 caracteres).", inputSchema: S({ ...MAQ, ...ABA, codigo: { type: "string" } }, ["codigo"]), annotations: DESTRUCTIVE },
  { name: "nav_fechar", description: "Fecha uma aba deste cliente.", inputSchema: S({ ...MAQ, ...ABA }), annotations: DESTRUCTIVE },
  { name: "terminal_fechar", description: "Encerra um terminal que você abriu (a aba some, como no × dela).", inputSchema: S({ id: { type: "string" } }, ["id"]), annotations: DESTRUCTIVE },
  // Só no meu-bot-admin: responder na conversa de uma pessoa como "Suporte Claude" (aparece no chat dela, sem acionar o agente).
  { name: "suporte_mensagens", description: "meu-bot-admin: as mensagens do Suporte Claude numa conversa de uma pessoa (o espelho), com o estado de entrega (entregueEm ausente = o app dela ainda não abriu). maquina = o alias de suporte (suporte-…), conversa = o id da sessão do espelho (o .jsonl).", inputSchema: S({ maquina: { type: "string", description: "alias de suporte da pessoa (ex.: suporte-meu-box-c1-5b41)" }, conversa: { type: "string", description: "id da conversa no espelho (sessão do Claude Code)" } }, ["maquina", "conversa"]), annotations: READ },
  { name: "suporte_enviar", description: "meu-bot-admin: manda uma mensagem do Suporte Claude para o chat da pessoa, na conversa do espelho. Ela vê \"Suporte Claude\" no app (quando abrir), o agente dela não responde e só fica sabendo no próximo turno. Fica no registro de auditoria. Mostre o texto ao admin e só mande depois que ele aprovar.", inputSchema: S({ maquina: { type: "string", description: "alias de suporte da pessoa (ex.: suporte-meu-box-c1-5b41)" }, conversa: { type: "string", description: "id da conversa no espelho (sessão do Claude Code)" }, texto: { type: "string" } }, ["maquina", "conversa", "texto"]), annotations: DESTRUCTIVE },
  { name: "nota", description: "Escreve uma linha na faixa de depuração do app (\"vou pedir ao agente para…\"): a pessoa acompanha de fora o que você vai fazer. Só aparece com o modo de depuração ligado: a resposta traz visivel=false quando ninguém viu (ligue com depuracao on=true).", inputSchema: S({ texto: { type: "string" } }, ["texto"]), annotations: WRITE },
  { name: "depuracao", description: "Liga (on=true), desliga (on=false) ou volta ao padrão da variante (on=null) o modo de depuração do app; sem on, só consulta.", inputSchema: S({ on: { type: ["boolean", "null"] } }), annotations: WRITE },
];
export const ferramenta = (nome: string): Ferramenta | undefined => FERRAMENTAS.find((f) => f.name === nome);
/**
 * Execução arbitrária em sessões já abertas (um comando no shell da pessoa, código numa página logada, um clique na
 * interface do app, que desconecta o WhatsApp ou sai da conta): o Rambox deixa
 * o equivalente fora do build de produção; aqui ficam atrás de um interruptor próprio, desligado por padrão. Sem ele,
 * nem aparecem em tools/list (`ferramentasDoApp`).
 */
export const FERRAMENTAS_EXECUCAO: readonly string[] = ["terminal_digitar", "nav_js", "ui_clicar", "ui_digitar", "ui_tecla", "comando_rodar", "conversa_enviar", "menu_escolher", "suporte_enviar"];

/* ---------- A lista segue o app: a ficha (páginas, máquina fixa), o produto e a plataforma ---------- */
/**
 * O que a lista precisa saber do app. Tudo vem de `caps()` (capsFor): a linha do produto, a ficha do derivado
 * (`semPaginas`, `maquinaFixa`, `paginaUnica`, `ponteLocal`) e a plataforma. Nada aqui cita um app pelo nome: o app
 * enxuto sai enxuto porque a ficha dele diz o que ele não tem.
 */
export type CapsDoControle = Pick<Capabilities, "chat" | "navegador" | "agenteNavegador" | "telaComputador" | "inspector" | "extensao" | "modulos" | "addons" | "install" | "paginaUnica" | "semPaginas" | "soEsteMac" | "maquinaFixa" | "ponteLocal" | "teclaCmd" | "supportAdmin">;
/**
 * Quem pergunta e em que app: `execucao` = as ferramentas de execução valem; `suporte` = sessão do "Permitir suporte";
 * `windows` = o app roda no Windows; `grupos` = os grupos que a pessoa deixou o cliente dela ver (null ou ausente =
 * todos: o suporte e as chaves internas, a dos derivados e a do Inspector, não passam pela escolha).
 */
export interface AppDoControle { caps: CapsDoControle; execucao: boolean; suporte: boolean; windows: boolean; grupos?: readonly string[] | null }

const umaPaginaSo = (c: CapsDoControle): boolean => c.paginaUnica !== null;
/** O app tem o Navegador? (a mesma conta do openNavTab do renderer: app da pessoa, de mais de uma página, sem a ficha o tirar.) */
export const temNavegadorNoApp = (c: CapsDoControle): boolean => c.chat && c.navegador && !umaPaginaSo(c) && paginaDoApp(c.semPaginas, "navegador");
/** O app abre numa máquina só (a fixa da ficha, ou só este computador). */
export const umaMaquinaSo = (c: CapsDoControle): boolean => c.soEsteMac || c.maquinaFixa !== null;

/** As páginas que o `pagina_abrir` deste app abre: as do catálogo que o app monta (renderer.ts) e a ficha não tirou. */
export function paginasDoControle(c: CapsDoControle): PaginaApp[] {
  return PAGINAS_APP.filter((p) => {
    if (c.paginaUnica !== null && p !== c.paginaUnica) return false;
    if (!paginaDoApp(c.semPaginas, p)) return false;
    switch (p) {
      case "inspector": return c.inspector;
      case "extensao": return c.extensao !== null;
      case "computador": return c.telaComputador;
      case "navegador": return temNavegadorNoApp(c);
      case "modulos": return c.modulos !== null || c.addons.some((a) => a.modulos) || c.install;
      default: return true;
    }
  });
}
/** As páginas que entram numa coluna da tela dividida (fora a "vazia"). */
export const PAGINAS_DE_DIVIDIR = ["navegador", "tutoriais", "acervo"] as const;
export function paginasDeDividir(c: CapsDoControle): (typeof PAGINAS_DE_DIVIDIR)[number][] {
  if (umaPaginaSo(c)) return [];
  return PAGINAS_DE_DIVIDIR.filter((p) => (p === "navegador" ? temNavegadorNoApp(c) : paginaDoApp(c.semPaginas, p)));
}
/** As partes do retrato `estado` que saem com a ficha: o WhatsApp, o modo grátis (Ollama) e a Conta Google (com o backup no Drive dela). */
export function partesDoEstado(semPaginas: readonly string[]): { whatsapp: boolean; ollama: boolean; google: boolean } {
  return { whatsapp: temWhatsapp(semPaginas), ollama: temModoGratis(semPaginas), google: paginaDoApp(semPaginas, "conta-google") };
}

/**
 * O grupo de cada ferramenta, para a pessoa ligar e desligar (Configurações › Controle externo (MCP)). Fora daqui fica
 * sempre: o básico (`app`, `uso`, `nota`), com que o cliente se orienta e anuncia o que vai fazer, e as que já têm regra
 * própria (`tela_print`, só do suporte; `suporte_*`, só do admin).
 */
export const GRUPO_DA_FERRAMENTA: Readonly<Record<string, GrupoMcp>> = {
  conversas_listar: "conversas", conversa_ler: "conversas", conversa_exportar: "conversas", conversa_enviar: "conversas",
  janela_abrir: "interface", pagina_abrir: "interface", tema: "interface", print_janela: "interface", ui_ler: "interface", ui_clicar: "interface", ui_digitar: "interface", ui_tecla: "interface", ui_gravacao: "interface", comando_listar: "interface", comando_rodar: "interface", menu_ler: "interface", menu_escolher: "interface",
  nav_abas: "navegador", nav_abrir: "navegador", nav_ler: "navegador", nav_clicar: "navegador", nav_digitar: "navegador", nav_tecla: "navegador", nav_print: "navegador", nav_recarregar: "navegador", nav_voltar: "navegador", nav_js: "navegador", nav_fechar: "navegador",
  terminais: "terminais", terminal_abrir: "terminais", terminal_ler: "terminais", terminal_digitar: "terminais", terminal_fechar: "terminais", tela_dividir: "terminais", tela_juntar: "terminais",
  estado: "estado", diagnostico: "estado", ponte_estado: "estado", erros_ler: "estado", log_ler: "estado", depuracao: "estado",
};
/** Por que o grupo desta ferramenta não vale (a pessoa o desligou), em pt-BR; null = vale (ou a ferramenta não tem grupo). */
export function motivoDoGrupo(nome: string, grupos: readonly string[] | null | undefined): string | null {
  const g = GRUPO_DA_FERRAMENTA[nome];
  if (g === undefined || grupos === undefined || grupoLigado(grupos, g)) return null;
  const rotulo = GRUPOS_MCP.find((x) => x.id === g)?.rotulo ?? g;
  return `o grupo "${rotulo}" está desligado; a pessoa liga em Configurações › Controle externo (MCP)`;
}

const DE_TERMINAL: readonly string[] = ["terminais", "terminal_abrir", "terminal_ler", "terminal_digitar", "terminal_fechar", "tela_dividir", "tela_juntar"];
const DE_CONVERSA: readonly string[] = ["conversa_enviar", "conversas_listar", "conversa_ler", "conversa_exportar"];
/**
 * Por que esta ferramenta não está disponível aqui, em pt-BR (o app não a tem, ela só vale numa sessão de suporte, ou a
 * pessoa desligou o grupo dela); null = está. É a regra única: a mesma para o `tools/list`
 * (a que não está disponível não aparece) e para o `tools/call` (que responde na hora com o motivo, em vez de
 * esperar 15 s por uma aba que o app nunca vai abrir).
 */
export const motivoDaFalta = (nome: string, app: AppDoControle): string | null => motivoDoApp(nome, app) ?? motivoDoGrupo(nome, app.grupos);
/** O que o app (a ficha, a plataforma, a sessão) não tem; o grupo fica para `motivoDoGrupo`. */
function motivoDoApp(nome: string, app: AppDoControle): string | null {
  const c = app.caps;
  if (nome.startsWith("nav_")) {
    if (!temNavegadorNoApp(c)) return "este app não tem o Navegador";
    return c.agenteNavegador ? null : "o Navegador deste app não está aberto ao agente neste computador";
  }
  if (DE_TERMINAL.includes(nome)) return umaPaginaSo(c) ? "este app é de uma página só: não tem terminal nem tela dividida" : null;
  if (DE_CONVERSA.includes(nome)) {
    if (!c.chat) return "este app não tem conversas";
    return nome === "conversa_enviar" && umaPaginaSo(c) ? "este app é de uma página só: não abre conversa" : null;
  }
  if (nome === "suporte_enviar" || nome === "suporte_mensagens") return c.supportAdmin ? null : "só o meu-bot-admin fala como Suporte Claude";
  if (nome === "pagina_abrir") return paginasDoControle(c).length === 0 ? "este app não tem páginas para abrir" : null;
  if (nome === "tela_print") return app.suporte ? null : "a tela inteira só existe com o \"Permitir suporte\" ligado pela pessoa";
  if (nome === "ponte_estado") return c.ponteLocal ? null : "este app não tem o \"Este computador\"";
  return null;
}

/** A ferramenta como este app a anuncia: as listas de páginas, a máquina e os nomes das teclas são os dele. */
function ajustada(f: Ferramenta, app: AppDoControle): Ferramenta {
  const c = app.caps;
  switch (f.name) {
    case "janela_abrir":
      if (umaMaquinaSo(c)) return { ...f, description: "Abre (ou traz à frente) a janela do app.", inputSchema: S({}) };
      return app.windows ? { ...f, description: "Abre (ou traz à frente) a janela de uma máquina do ~/.ssh/config." } : f;
    case "pagina_abrir": {
      const ps = paginasDoControle(c);
      return { ...f, description: `Põe uma página na frente da janela: ${ps.join(", ")}.`, inputSchema: S({ ...MAQ, pagina: { type: "string", enum: [...ps] } }, ["pagina"]) };
    }
    case "tela_dividir": {
      const ps = [...paginasDeDividir(c), "vazia"];
      return { ...f, description: `Mais uma coluna na tela do app: um terminal (id) ou uma página (${ps.join(", ")}).`, inputSchema: S({ ...MAQ, id: { type: "string" }, pagina: { type: "string", enum: ps } }) };
    }
    case "tela_juntar": {
      const ps = paginasDeDividir(c);
      return ps.length === 0 ? { ...f, description: "Tira uma coluna (id do terminal) ou todas (sem argumentos).", inputSchema: S({ ...MAQ, id: { type: "string" } }) } : { ...f, inputSchema: S({ ...MAQ, id: { type: "string" }, pagina: { type: "string", enum: [...ps] } }) };
    }
    case "comando_listar": return c.teclaCmd ? f : { ...f, description: f.description.replace("Cmd+K", "Ctrl+K") };
    case "ui_ler": {
      const fora = [...(temNavegadorNoApp(c) ? ["das abas do Navegador (nav_ler)"] : []), ...(umaPaginaSo(c) ? [] : ["dos terminais (terminal_ler)"])];
      return { ...f, description: `A interface do app na janela: o texto à vista e os botões, links e campos numerados.${fora.length === 0 ? "" : ` O conteúdo ${fora.join(" e ")} fica de fora.`}${paginasDoControle(c).includes("computador") ? " A tela do Computador é imagem: só print_janela." : ""}` };
    }
    case "estado": {
      const tem = partesDoEstado(c.semPaginas);
      const partes = ["configurações", ...(tem.whatsapp ? ["WhatsApp (conectado ou não)"] : []), "Claude Code", ...(tem.ollama ? ["Ollama"] : []), ...(tem.google ? ["Conta Google", "backup"] : []), "licença"];
      return { ...f, description: `Retrato da máquina da janela, sem depender da tela: ${partes.join(", ")} e módulos. Cada parte responde por si; a que falha vem como {erro}. Sem chaves nem senhas.` };
    }
    default: return f;
  }
}
/** O que o `tools/list` deste app mostra a quem pergunta: sem as de execução (se desligadas) e sem as que o app não tem. */
export const ferramentasDoApp = (app: AppDoControle): Ferramenta[] =>
  FERRAMENTAS.filter((f) => (app.execucao || !FERRAMENTAS_EXECUCAO.includes(f.name)) && motivoDaFalta(f.name, app) === null).map((f) => ajustada(f, app));

/**
 * Qual Navegador atende um pedido do MCP: o socket só existe com a aba Navegador aberta e o 🤖 ligado (`abertos`), mas
 * uma janela de máquina aberta (`janelas`) basta para o app abrir a aba sozinho e o socket subir. Puro, testado.
 */
export type DecisaoNavegador = { acao: "socket" | "abrir"; host: string } | { acao: "erro"; erro: string };
export function decidirNavegador(maquina: string | undefined, abertos: readonly string[], janelas: readonly string[]): DecisaoNavegador {
  const lista = (xs: readonly string[]): string => xs.join(", ") || "nenhuma";
  if (maquina !== undefined) {
    if (abertos.includes(maquina)) return { acao: "socket", host: maquina };
    if (janelas.includes(maquina)) return { acao: "abrir", host: maquina };
    return { acao: "erro", erro: `a máquina "${maquina}" não está aberta no app (abertas: ${lista(janelas)}); abra a janela dela` };
  }
  if (abertos.length === 1) return { acao: "socket", host: abertos[0]! };
  if (abertos.length > 1) return { acao: "erro", erro: `o Navegador está aberto em várias máquinas (${lista(abertos)}): diga qual em "maquina"` };
  if (janelas.length === 1) return { acao: "abrir", host: janelas[0]! };
  if (janelas.length === 0) return { acao: "erro", erro: "nenhuma janela de máquina aberta no app; abra uma pelo seletor" };
  return { acao: "erro", erro: `o app tem várias máquinas abertas (${lista(janelas)}): diga qual em "maquina"` };
}

/** Para onde cada ferramenta vai: socket do terminal (term-api.ts, que também tem as rotas do app) ou do Navegador (nav-api.ts). */
export type Destino =
  | { alvo: "terminal"; rota: string; corpo?: Record<string, unknown> }
  | { alvo: "navegador"; rota: string; corpo?: Record<string, unknown>; maquina?: string };
const NAV_ROTAS: Record<string, string> = { nav_abas: "abas", nav_abrir: "abrir", nav_ler: "ler", nav_clicar: "clicar", nav_digitar: "digitar", nav_tecla: "tecla", nav_print: "print", nav_recarregar: "recarregar", nav_voltar: "voltar", nav_js: "js", nav_fechar: "fechar" };
/** As rotas do app no term.sock (as mesmas que o scripts/app-mcp.mjs usa). */
const APP_ROTAS: Record<string, string> = { app: "app", uso: "uso", janela_abrir: "janela", pagina_abrir: "pagina", tema: "tema", print_janela: "print", ui_ler: "ui/ler", ui_clicar: "ui/clicar", ui_digitar: "ui/digitar", ui_tecla: "ui/tecla", ui_gravacao: "ui/gravacao", erros_ler: "erros", log_ler: "log", comando_listar: "comandos", comando_rodar: "comando", conversa_enviar: "conversa/enviar", estado: "estado", conversas_listar: "conversas", conversa_ler: "conversa/ler", menu_ler: "menu", menu_escolher: "menu/escolher", conversa_exportar: "conversa/exportar", tela_print: "tela", ponte_estado: "ponte", diagnostico: "diagnostico", suporte_mensagens: "suporte/mensagens", suporte_enviar: "suporte/enviar" };
export function roteador(nome: string, args: Record<string, unknown>): Destino {
  const { maquina, ...resto } = args;
  const maq = typeof maquina === "string" && maquina !== "" ? maquina : undefined;
  const comMaq = (c: Record<string, unknown>): Record<string, unknown> => ({ ...c, ...(maq === undefined ? {} : { maquina: maq }) });
  const rotaApp = APP_ROTAS[nome];
  if (rotaApp !== undefined) return { alvo: "terminal", rota: rotaApp, corpo: comMaq(resto) };
  switch (nome) {
    case "terminais": return { alvo: "terminal", rota: "terminais" };
    case "terminal_abrir": return { alvo: "terminal", rota: "abrir", corpo: comMaq({}) };
    case "terminal_ler": return { alvo: "terminal", rota: "ler", corpo: resto };
    case "terminal_digitar": return { alvo: "terminal", rota: "digitar", corpo: resto };
    case "terminal_fechar": return { alvo: "terminal", rota: "fechar", corpo: { id: resto["id"] } };
    case "tela_dividir": return { alvo: "terminal", rota: "dividir", corpo: comMaq(resto) };
    case "tela_juntar": return { alvo: "terminal", rota: "juntar", corpo: comMaq(resto) };
    case "nota": return { alvo: "terminal", rota: "nota", corpo: { texto: resto["texto"] } };
    case "depuracao": return { alvo: "terminal", rota: "depuracao", corpo: "on" in resto ? { on: resto["on"] } : {} };
    default: {
      const rota = NAV_ROTAS[nome];
      if (rota === undefined) throw new Error(`ferramenta desconhecida: ${nome}`);
      return { alvo: "navegador", rota, ...(rota === "abas" ? {} : { corpo: resto }), ...(maq === undefined ? {} : { maquina: maq }) };
    }
  }
}

/** Quem está pedindo, como o app mostra ("✳️ Cursor (MCP) · digitou"): o cliente diz o nome em `X-Meu-Bot-Cliente`. */
export function donoDe(cliente: string | string[] | undefined): { id: string; rotulo: string; origem: "claude-code" } {
  const c = (Array.isArray(cliente) ? cliente[0] ?? "" : cliente ?? "").replace(/[^\w .-]/g, "").trim().slice(0, 30);
  return c === "" ? { id: "mcp:cliente", rotulo: "Cliente MCP (este computador)", origem: "claude-code" } : { id: `mcp:${c.toLowerCase().replace(/\s+/g, "-")}`, rotulo: `${c} (MCP)`, origem: "claude-code" };
}

export interface PedidoHttp { method?: string | undefined; url?: string | undefined; headers: Record<string, string | string[] | undefined> }
/**
 * O pedido pode entrar? Só `POST /mcp`, de um cliente deste computador (Host e Origin no loopback), com o token. Nunca
 * responde CORS (nem a OPTIONS): uma página no navegador não tem como falar com o servidor, e é assim que deve ser.
 */
export function pedidoOk(req: PedidoHttp, porta: number, token: string): { ok: true } | { ok: false; status: number; erro: string } {
  const caminho = (req.url ?? "/").split("?")[0];
  if (caminho !== CAMINHO) return { ok: false, status: 404, erro: `não existe; o MCP fica em ${CAMINHO}` };
  if (req.method !== "POST") return { ok: false, status: 405, erro: "só POST (servidor sem sessão; GET/SSE não existe)" };
  if (!hostOk(req.headers["host"], porta)) return { ok: false, status: 421, erro: "host inválido" };
  const origin = req.headers["origin"]; const o = Array.isArray(origin) ? origin[0] ?? "" : origin ?? "";
  if (o !== "" && o !== "null" && o !== `http://127.0.0.1:${porta}` && o !== `http://localhost:${porta}`) return { ok: false, status: 403, erro: "origem não permitida" };
  if (token === "" || !autorizado(req.headers["authorization"], token)) return { ok: false, status: 401, erro: "token inválido; copie o token em Configurações › Controle externo (MCP)" };
  const ct = req.headers["content-type"]; const tipo = (Array.isArray(ct) ? ct[0] ?? "" : ct ?? "").toLowerCase();
  if (!tipo.startsWith("application/json")) return { ok: false, status: 415, erro: "Content-Type precisa ser application/json" };
  return { ok: true };
}

/**
 * O pedido vem do suporte (o "Permitir suporte" ligado)? Chega pelo `-R` da máquina, então o Host é o loopback de lá
 * com outra porta (a do `ssh -L` de quem dá suporte): vale 127.0.0.1 ou localhost em qualquer porta, com o token só
 * desta sessão. O resto é igual ao `pedidoOk`: só POST /mcp, JSON, sem Origin de página.
 */
export function pedidoDoSuporte(req: PedidoHttp, tokenSuporte: string): boolean {
  if (tokenSuporte === "") return false;
  if ((req.url ?? "/").split("?")[0] !== CAMINHO || req.method !== "POST") return false;
  const host = req.headers["host"]; const h = Array.isArray(host) ? host[0] ?? "" : host ?? "";
  if (!/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(h)) return false;
  const origin = req.headers["origin"]; const o = Array.isArray(origin) ? origin[0] ?? "" : origin ?? "";
  if (o !== "" && o !== "null") return false;
  const ct = req.headers["content-type"]; const tipo = (Array.isArray(ct) ? ct[0] ?? "" : ct ?? "").toLowerCase();
  return tipo.startsWith("application/json") && autorizado(req.headers["authorization"], tokenSuporte);
}
/**
 * A rota que a máquina sonda para saber que o `-R` do suporte chegou ao app (tunel-reverso-core.ts › sondaReversa):
 * responde 200, sem token e sem dizer nada, só enquanto o suporte está ligado. Precisa ser 200: sem `curl` na máquina
 * a sonda cai no python, que só entende resposta de sucesso.
 */
export const ROTA_SUPORTE_VIVO = "/suporte-vivo";
export type Entrada = { tipo: "vivo" } | { tipo: "suporte" } | { tipo: "interno" } | { tipo: "pessoa" } | { tipo: "recusa"; status: number; erro: string };
/**
 * O que o cliente da pessoa recebe quando a chave dela está certa mas a conta não tem o adicional (nem o Pro): o
 * controle externo virou adicional em 20 dez 2026. A porta, a chave e o que estava ligado ficam gravados; assinou, a
 * mesma chave volta a valer, sem reinstalar no cliente.
 */
export const ERRO_SEM_ADICIONAL = "o Controle externo (MCP) agora é um adicional: vale com o plano Pro ou com o adicional Controle externo (MCP), de R$ 97 por mês. Assine no app, em Configurações › Controle externo (MCP), ou no Marketplace da sua conta meu-bot; assinou, esta mesma chave volta a valer";
/**
 * A chave do Inspector (controle-remoto.ts › abrirParaOInspector) e se o módulo dele vale agora (inspector/ligado.ts:
 * ligado no app e com o adicional Controle externo na conta). `token` "" = a interface não está de pé.
 */
export interface ChaveDoInspector { token: string; ligado: boolean }
const SEM_INSPECTOR: ChaveDoInspector = { token: "", ligado: false };
/**
 * O que a chave do Inspector recebe quando o módulo dele deixou de valer com a interface de pé (desligado, ou a conta
 * perdeu o adicional, que também vence pelo relógio): sem isto, a chave que está no arquivo de sessão seria o controle
 * externo sem o adicional. No mesmo pedido o app encerra a interface e a chave deixa de existir.
 */
export const ERRO_INSPECTOR_DESLIGADO = "o módulo Inspector não está ligado neste app, ou a conta deixou de ter o Controle externo (MCP): a chave da interface não vale mais. Ligue o módulo em Módulos › Meus módulos";
/**
 * O servidor continua de pé sem o Inspector? Só se outro o segura: a pessoa ligou o controle externo num app que o
 * tem (`ficaDepoisDoSuporte`), o suporte está aberto ou a página própria de um derivado pediu a chave interna.
 */
export const ficaDepoisDoInspector = (ligado: boolean, temControle: boolean, suporteAberto: boolean, chaveInterna: boolean): boolean => ficaDepoisDoSuporte(ligado, temControle) || suporteAberto || chaveInterna;
/** O `Authorization: Bearer` do pedido é esta chave? (em qualquer pedido: GET, outro caminho, outro Content-Type) */
const trazAChave = (req: PedidoHttp, token: string): boolean => token !== "" && autorizado(req.headers["authorization"], token);
/**
 * A entrada de quem traz uma chave interna (a dos derivados ou a do Inspector): entra se o pedido serve; se não serve,
 * a recusa é a do próprio pedido (`pedidoOk`: 405, 415, 421…). Não cai na entrada da pessoa: com o controle externo
 * dela desligado (como nasce), a resposta seria 401, que o cliente lê como falta de autenticação. É o caso do `GET
 * /mcp` (SSE) que o transporte streamable-http tenta depois do `initialize`: precisa do 405 para seguir só com POST;
 * com 401, o Inspector parava em "Re-authentication required" no app de quem nunca ligou o controle externo.
 */
function entradaInterna(req: PedidoHttp, porta: number, token: string): Entrada {
  const p = pedidoOk(req, porta, token);
  return p.ok ? { tipo: "interno" } : { tipo: "recusa", status: p.status, erro: p.erro };
}
/**
 * Quem está batendo no controle do app, e se entra. Com o suporte ligado: a sonda da máquina (GET na rota de vida) e
 * o suporte com o token da sessão. A chave interna (`tokenInterno`, só em memória: a página própria dos derivados)
 * entra como a da pessoa (`pedidoOk`), sem depender de ela ter ligado nem do adicional. A do Inspector é outra
 * (`inspector`): é a única que vai para o disco, e por isso só entra com o módulo dele valendo agora; sem isso recebe
 * ERRO_INSPECTOR_DESLIGADO. Quem traz uma dessas duas chaves nunca cai na entrada da pessoa (`entradaInterna`). Fora
 * isso vale a entrada de sempre, e só se a pessoa ligou o controle externo (com o servidor de pé só pelo suporte ou
 * por uma chave interna, o token dela não abre nada) e a conta tem o adicional (`liberado`; ausente = tem).
 */
export function entradaDoControle(req: PedidoHttp, porta: number, c: { ligado: boolean; token: string; liberado?: boolean }, tokenSuporte: string, tokenInterno = "", inspector: ChaveDoInspector = SEM_INSPECTOR): Entrada {
  if (tokenSuporte !== "" && req.method === "GET" && (req.url ?? "/").split("?")[0] === ROTA_SUPORTE_VIVO) return { tipo: "vivo" };
  if (pedidoDoSuporte(req, tokenSuporte)) return { tipo: "suporte" };
  if (trazAChave(req, tokenInterno)) return entradaInterna(req, porta, tokenInterno);
  if (trazAChave(req, inspector.token)) return inspector.ligado ? entradaInterna(req, porta, inspector.token) : { tipo: "recusa", status: 403, erro: ERRO_INSPECTOR_DESLIGADO };
  if (!c.ligado) return { tipo: "recusa", status: 401, erro: "o controle externo está desligado neste app" };
  const p = pedidoOk(req, porta, c.token);
  if (!p.ok) return { tipo: "recusa", status: p.status, erro: p.erro };
  return c.liberado === false ? { tipo: "recusa", status: 403, erro: ERRO_SEM_ADICIONAL } : { tipo: "pessoa" };
}
/** Depois do suporte o servidor fica de pé? Só onde subiria sozinho: a pessoa ligou o controle externo e o app o tem. */
export const ficaDepoisDoSuporte = (ligado: boolean, temControle: boolean): boolean => ligado && temControle;
/** Quem dá suporte, como o app mostra no selo ("Suporte · clicou"). */
export const DONO_SUPORTE = { id: "mcp:suporte", rotulo: "Suporte", origem: "claude-code" as const };

/* ---------- JSON-RPC do MCP ---------- */
/** Revisões do protocolo que este servidor fala; a última é a que anuncia quando o cliente pede outra. */
export const VERSOES_PROTOCOLO: readonly string[] = ["2024-11-05", "2025-03-26", "2025-06-18"];
export const VERSAO_PROTOCOLO = "2025-06-18";
export const negociarVersao = (pedida: unknown): string => (typeof pedida === "string" && VERSOES_PROTOCOLO.includes(pedida) ? pedida : VERSAO_PROTOCOLO);
export type Chamar = (nome: string, args: Record<string, unknown>) => Promise<unknown>;
export interface ServidorInfo { nome: string; versao: string; app: AppDoControle }
interface Msg { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown }
const resposta = (id: unknown, result: unknown): Record<string, unknown> => ({ jsonrpc: "2.0", id, result });
export const erroRpc = (id: unknown, code: number, message: string): Record<string, unknown> => ({ jsonrpc: "2.0", id, error: { code, message } });

/** Uma mensagem: devolve a resposta, ou null quando é notificação (sem id). Lote (array) não existe mais no MCP: recusa. */
export async function responderJsonRpc(raw: unknown, chamar: Chamar, info: ServidorInfo): Promise<unknown | null> {
  if (Array.isArray(raw)) return erroRpc(null, -32600, "lote JSON-RPC saiu do MCP (revisão 2025-06-18): mande uma mensagem por pedido");
  if (raw === null || typeof raw !== "object") return erroRpc(null, -32600, "pedido inválido");
  const m = raw as Msg;
  const id = m.id === undefined ? undefined : m.id;
  const method = typeof m.method === "string" ? m.method : null;
  if (method === null) return id === undefined ? null : erroRpc(id, -32600, "falta method");
  if (method.startsWith("notifications/")) return null;
  if (id === undefined) return null; // notificação de método qualquer: sem resposta
  const params = (m.params !== null && typeof m.params === "object" ? m.params : {}) as Record<string, unknown>;
  switch (method) {
    case "initialize":
      return resposta(id, { protocolVersion: negociarVersao(params["protocolVersion"]), capabilities: { tools: {} }, serverInfo: { name: info.nome, version: info.versao }, instructions: `Controle do ${info.nome} neste computador: o que você faz aparece na hora na tela da pessoa, com o seu nome. Antes de agir, anuncie com 'nota'.` });
    case "ping": return resposta(id, {});
    case "tools/list": return resposta(id, { tools: ferramentasDoApp(info.app) });
    case "tools/call": {
      const nome = typeof params["name"] === "string" ? params["name"] : "";
      const args = (params["arguments"] !== null && typeof params["arguments"] === "object" ? params["arguments"] : {}) as Record<string, unknown>;
      if (ferramenta(nome) === undefined) return erroRpc(id, -32602, `ferramenta desconhecida: ${nome}`);
      const falta = motivoDaFalta(nome, info.app);
      if (falta !== null) return resposta(id, { content: [{ type: "text", text: `Erro: ${nome} não está disponível: ${falta}.` }], isError: true });
      if (!info.app.execucao && FERRAMENTAS_EXECUCAO.includes(nome)) return resposta(id, { content: [{ type: "text", text: `Erro: ${nome} está desligada; a pessoa liga em Configurações › Controle externo (MCP) › "Executar comandos e código".` }], isError: true });
      try {
        const r = await chamar(nome, args);
        const png = r !== null && typeof r === "object" && typeof (r as { png_base64?: unknown }).png_base64 === "string" ? (r as { png_base64: string }).png_base64 : null;
        if (png !== null) return resposta(id, { content: [{ type: "image", data: png, mimeType: "image/png" }], isError: false });
        return resposta(id, { content: [{ type: "text", text: JSON.stringify(r === undefined ? { ok: true } : r) }], isError: false });
      } catch (e) {
        const texto = e instanceof Error ? e.message : String(e);
        return resposta(id, { content: [{ type: "text", text: `Erro: ${texto}` }], isError: true });
      }
    }
    default: return erroRpc(id, -32601, `método não suportado: ${method}`);
  }
}

/* ---------- Configuração pronta para os clientes ---------- */
export const urlMcp = (porta: number): string => `http://127.0.0.1:${porta}${CAMINHO}`;
/** Clientes que o botão Instalar sabe registrar; o rótulo vai no `X-Meu-Bot-Cliente` (o selo "Claude Code (MCP)"). */
export type ClienteMcp = "claude-code" | "cursor";
export const CLIENTES_MCP: readonly ClienteMcp[] = ["claude-code", "cursor"];
export const isClienteMcp = (v: unknown): v is ClienteMcp => typeof v === "string" && (CLIENTES_MCP as readonly string[]).includes(v);
export const ROTULO_CLIENTE: Record<ClienteMcp, string> = { "claude-code": "Claude Code", cursor: "Cursor" };
const cabecalhos = (token: string, cliente: ClienteMcp): Record<string, string> => ({ Authorization: `Bearer ${token}`, "X-Meu-Bot-Cliente": ROTULO_CLIENTE[cliente] });
/** A entrada do servidor na config do cliente: Claude Code pede `type: "http"`; o Cursor só url + headers. */
export function entradaMcp(porta: number, token: string, cliente: ClienteMcp): Record<string, unknown> {
  const base = { url: urlMcp(porta), headers: cabecalhos(token, cliente) };
  return cliente === "claude-code" ? { type: "http", ...base } : base;
}
/**
 * O comando do Claude Code, no escopo do usuário (vale em qualquer pasta); o nome do servidor é o do app. Vai com um
 * `claude mcp remove` na frente porque o `claude mcp add` recusa um nome já registrado ("already exists"): colado de
 * novo, depois de trocar a chave ou a porta, o comando tem de substituir o registro, como o botão Instalar faz. No
 * Windows a saída do remove não é escondida (`>/dev/null` não existe no PowerShell): sem registro anterior ele só
 * avisa que não achou o servidor e o add roda em seguida. O `;` encadeia no PowerShell e no Git Bash, não no
 * `cmd.exe` (lá o add viraria argumento do remove): a dica do botão diz para colar no PowerShell.
 */
export const configClaudeCode = (nome: string, porta: number, token: string, windows = false): string =>
  `claude mcp remove --scope user ${nome}${windows ? "" : " >/dev/null 2>&1"}; claude mcp add --scope user --transport http ${nome} ${urlMcp(porta)} --header "Authorization: Bearer ${token}" --header "X-Meu-Bot-Cliente: ${ROTULO_CLIENTE["claude-code"]}"`;
/** O trecho do mcp.json do Cursor (ou de qualquer cliente que aceite url + headers). */
export const configCursor = (nome: string, porta: number, token: string): string => JSON.stringify({ mcpServers: { [nome]: entradaMcp(porta, token, "cursor") } }, null, 2);
/** Link que abre o Cursor no pedido de instalação do servidor (a pessoa confirma lá; o app não escreve o mcp.json dele). */
export const deeplinkCursor = (nome: string, porta: number, token: string): string =>
  `cursor://anysphere.cursor-deeplink/mcp/install?${new URLSearchParams({ name: nome, config: Buffer.from(JSON.stringify(entradaMcp(porta, token, "cursor")), "utf8").toString("base64") }).toString()}`;

/**
 * Este app já está no cliente? Lê o JSON de config dele (`~/.claude.json`, cujo `mcpServers` de topo é o escopo
 * user; `~/.cursor/mcp.json`) e compara url, chave e o nome do cliente com os de agora: trocar a chave ou a porta deixa o cliente
 * "desatualizado", não um falso "instalado". `null` = o arquivo não existe; JSON quebrado = "ilegivel" (não mexemos).
 */
export type EstadoClienteMcp = "ausente" | "instalado" | "desatualizado" | "ilegivel";
/**
 * A entrada aponta para este app agora, como o botão a grava? url, chave e o `X-Meu-Bot-Cliente` (sem ele o selo do app
 * sai "Cliente MCP (este computador)": a entrada do comando antigo, sem o cabeçalho, conta como desatualizada e Atualizar a regrava).
 */
function entradaAtual(e: unknown, porta: number, token: string, cliente: ClienteMcp): boolean {
  if (!objeto(e) || token === "") return false;
  const h = objeto(e["headers"]) ? e["headers"] : {};
  const esperado = entradaMcp(porta, token, cliente) as { url: string; headers: Record<string, string> };
  return e["url"] === esperado.url && Object.entries(esperado.headers).every(([k, v]) => h[k] === v);
}
function estadoDe(servidores: unknown, nome: string, porta: number, token: string, cliente: ClienteMcp): EstadoClienteMcp {
  if (servidores === undefined) return "ausente";
  if (!objeto(servidores)) return "ilegivel";
  if (servidores[nome] === undefined) return "ausente";
  return entradaAtual(servidores[nome], porta, token, cliente) ? "instalado" : "desatualizado";
}
export function estadoCliente(conteudo: string | null, nome: string, porta: number, token: string, cliente: ClienteMcp): EstadoClienteMcp {
  const j = lerConfig(conteudo);
  return j === null ? "ausente" : j === "ilegivel" ? j : estadoDe(j["mcpServers"], nome, porta, token, cliente);
}

/**
 * Claude Code: além do escopo user, cada pasta pode ter uma entrada local com o mesmo nome (`projects[pasta].mcpServers`),
 * que o comando antigo, sem `--scope`, criava. A local vale mais que a user naquela pasta: com chave ou porta velhas,
 * o Claude dali leva 401 mesmo com a user em dia. `user` é o estado do escopo user; `locais` são as pastas com
 * entrada deste app (`atual` = url e chave de hoje). Só contam pastas que existem (`pastaExiste`): o `claude` só tira
 * uma entrada local rodando dentro da pasta dela, e numa pasta apagada ninguém mais abre o Claude.
 */
export interface EstadoClaudeCode { estado: EstadoClienteMcp; user: EstadoClienteMcp; locais: { pasta: string; atual: boolean }[] }
export function estadoClaudeCode(conteudo: string | null, nome: string, porta: number, token: string, pastaExiste: (pasta: string) => boolean = () => true): EstadoClaudeCode {
  const j = lerConfig(conteudo);
  if (j === null) return { estado: "ausente", user: "ausente", locais: [] };
  if (j === "ilegivel") return { estado: "ilegivel", user: "ilegivel", locais: [] };
  const user = estadoDe(j["mcpServers"], nome, porta, token, "claude-code");
  const locais = entradasLocais(j, nome, pastaExiste).map((l) => ({ pasta: l.pasta, atual: entradaAtual(l.entrada, porta, token, "claude-code") }));
  const estado = user === "instalado" && locais.some((l) => !l.atual) ? "desatualizado" : user;
  return { estado, user, locais };
}
