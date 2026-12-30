/**
 * Página própria de um módulo (puro, testado): o módulo declara `pagina: {rotulo, porta, caminho}` no modulos.json e o
 * instalador dele sobe um serviço web na máquina, só em 127.0.0.1:<porta>. O app abre um forward SSH até essa porta
 * (o mesmo túnel da tela do Computador) e mostra a página num <webview> isolado: partição em memória por módulo e
 * máquina, sem preload (logo sem IPC), sandbox, e só a origem do forward (windows.ts confere ao anexar e a cada
 * navegação). O serviço só atende quem traz o token desta instalação: o app grava o token na máquina ao ligar o módulo
 * (0600, `MODULO_PAGINA_TOKEN`, que o instalador recebe) e o passa na URL ao abrir; sem ele, outro processo deste Mac
 * que ache a porta do forward não usa a página. O IO é o modulos.ts.
 */
import fs from "node:fs";
import path from "node:path";
import type { ModuloPagina } from "../../shared/ipc";

/** A mesma pasta de estado do modulos-core.ts (repetida aqui para o modulos-core poder importar o parsePagina). */
const MODULOS_DIR = "$HOME/.local/share/meu-bot/modulos";

const ID_RE = /^[a-z][a-z0-9-]{1,40}$/;
const CAMINHO_RE = /^\/[A-Za-z0-9._~/-]{0,200}$/;
const TOKEN_RE = /^[A-Za-z0-9]{32,128}$/;

/** `pagina` do manifesto → a página validada; ausente = null. Erro com a frase do que está errado (o manifesto todo cai). */
export function parsePagina(v: unknown, onde: string): ModuloPagina | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "object" || Array.isArray(v)) throw new Error(`${onde}: pagina precisa ser {rotulo, porta, caminho}`);
  const o = v as Record<string, unknown>;
  const rotulo = typeof o.rotulo === "string" ? o.rotulo.trim().slice(0, 30) : "";
  const porta = o.porta;
  const caminho = typeof o.caminho === "string" && o.caminho !== "" ? o.caminho : "/";
  if (rotulo === "") throw new Error(`${onde}: pagina sem rotulo`);
  if (typeof porta !== "number" || !Number.isInteger(porta) || porta < 1024 || porta > 65535) throw new Error(`${onde}: pagina.porta precisa ser um inteiro entre 1024 e 65535`);
  if (!CAMINHO_RE.test(caminho) || caminho.includes("..") || caminho.includes("//")) throw new Error(`${onde}: pagina.caminho precisa começar com / e ter só letras, números e . _ ~ / -`);
  return { rotulo, porta, caminho };
}

/** Arquivo do token da página na máquina (dentro da pasta de estado do módulo). */
export const arquivoToken = (id: string): string => `${MODULOS_DIR}/${id}/pagina.token`;

/**
 * Antes do instalador: garante o token (cria uma vez, 0600; religar não troca, para a página aberta não cair) e o
 * exporta como MODULO_PAGINA_TOKEN, o caminho do arquivo, que o serviço do módulo lê.
 */
export function tokenSh(id: string): string {
  if (!ID_RE.test(id)) throw new Error("módulo inválido");
  const t = arquivoToken(id);
  return `mkdir -p "${MODULOS_DIR}/${id}" && { [ -s "${t}" ] || ( umask 077; LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 48 > "${t}.tmp" && mv "${t}.tmp" "${t}" ); } && export MODULO_PAGINA_TOKEN="${t}"`;
}

/**
 * Status da página: uma linha `pagina token=<t>|- rodando=0|1 ligado=0|1`. Não muda nada na máquina; o token só vai ao
 * app. `ligado` é o arquivo que o ligar cria e o desligar apaga (o token fica): é ele que diz se a pessoa quer o módulo.
 */
export function paginaStatusSh(id: string, porta: number): string {
  if (!ID_RE.test(id) || !Number.isInteger(porta) || porta < 1024 || porta > 65535) throw new Error("módulo inválido");
  return `t=$(head -c 200 "${arquivoToken(id)}" 2>/dev/null | tr -cd 'A-Za-z0-9'); r=0; if (exec 3<>"/dev/tcp/127.0.0.1/${porta}") 2>/dev/null; then r=1; fi; l=0; [ -f "${MODULOS_DIR}/${id}/ligado" ] && l=1; echo "pagina token=\${t:--} rodando=$r ligado=$l"`;
}

export interface PaginaStatus { token: string | null; rodando: boolean; ligado: boolean }
const STATUS_RE = /^pagina token=(\S+) rodando=([01]) ligado=([01])$/;

/** Lê a linha do status (a última que casar: um .bashrc pode imprimir antes). null = resposta estranha. */
export function parsePaginaStatus(stdout: string): PaginaStatus | null {
  const l = stdout.split("\n").map((x) => x.trim()).filter((x) => STATUS_RE.test(x)).at(-1);
  if (l === undefined) return null;
  const m = STATUS_RE.exec(l)!;
  return { token: TOKEN_RE.test(m[1]!) ? m[1]! : null, rodando: m[2] === "1", ligado: m[3] === "1" };
}

/**
 * A falha de uma ação do módulo em uma frase, para onde o log inteiro não cabe (a aba da página, o meu-bot.log): a
 * última linha e, quando ela só traz o código de saída, o que o script disse antes de sair, que é o motivo.
 */
export function fraseDaFalha(log: readonly string[]): string {
  const linhas = log.map((l) => l.trim()).filter((l) => l !== "");
  const fim = linhas.at(-1) ?? "o instalador falhou", antes = linhas.at(-2);
  return antes !== undefined && /saiu com código \d+$/.test(fim) ? `${antes.slice(0, 300)} (${fim})` : fim;
}

/** O que `garantirPaginaNoAr` precisa do mundo (no app, o SSH e o instalador; nos testes, falsos). */
export interface PaginaNoArIo {
  ler: () => Promise<PaginaStatus>;
  religar: () => Promise<{ ok: boolean; log: string[] }>;
  esperar: (ms: number) => Promise<void>;
}

/**
 * Antes de abrir a página: devolve o status com o token, ou a frase do porquê não dá. Serviço parado (caiu, ou a
 * máquina reiniciou) com o módulo ligado: religa sozinho (o instalador de novo; opções e credenciais ficam) e espera a
 * porta abrir, `tentativas` vezes a cada segundo. Módulo que a pessoa desligou nunca é religado por abrir a página.
 */
export async function garantirPaginaNoAr(rotulo: string, io: PaginaNoArIo, tentativas = 10): Promise<PaginaStatus & { token: string }> {
  let st = await io.ler();
  if (st.token === null) throw new Error(`ligue ${rotulo} de novo nesta versão do app: a página ainda não tem a chave de acesso desta instalação`);
  if (!st.rodando) {
    if (!st.ligado) throw new Error(`${rotulo} está desligado: ligue o módulo para abrir a página dele.`);
    const religado = await io.religar();
    if (!religado.ok) throw new Error(`a página de ${rotulo} tinha parado na máquina e não consegui religar: ${fraseDaFalha(religado.log)}`);
    for (let i = 0; i < tentativas && !st.rodando; i++) {
      await io.esperar(1_000);
      st = await io.ler();
    }
    if (st.token === null || !st.rodando) throw new Error(`a página de ${rotulo} tinha parado na máquina; religuei o módulo, mas ela ainda não respondeu. Tente abrir de novo em instantes.`);
  }
  return { ...st, token: st.token };
}

/** Prefixo das partições das páginas de módulo (em memória: nada da página fica no disco do Mac). */
export const PARTICAO_MODULO = "modulo-";
/** Partição da página de um módulo numa máquina: uma por par, para cookies de uma máquina não valerem em outra. */
export const particaoModulo = (id: string, host: string): string => `${PARTICAO_MODULO}${id}-${host.replace(/[^A-Za-z0-9_.-]/g, "_")}`;
/** Origem do forward local (o que a página pode carregar). */
export const origemForward = (localPort: number): string => `http://127.0.0.1:${localPort}`;
/** Endereço que o <webview> abre: a origem do forward, o caminho do manifesto e o token. */
export const urlPagina = (localPort: number, caminho: string, token: string): string => `${origemForward(localPort)}${caminho}?token=${encodeURIComponent(token)}`;
/** A URL é da origem registrada para a partição (mesmo esquema, host e porta)? */
export function urlNaOrigem(url: string, origem: string): boolean {
  try { return new URL(url).origin === origem; } catch { return false; }
}

/**
 * Ações que a página de um módulo pode pedir ao app (a única ponte: a página não tem preload nem IPC). A página abre
 * `/__meu-bot/acao?…` na própria origem (window.open); o main intercepta antes de abrir qualquer janela, lê com
 * `lerAcao` e entrega à janela do app. Lista fechada; tudo o mais é recusado.
 * - `chat`: põe um texto (até TEXTO_DO_CHAT_MAX caracteres) na caixa do chat do agente. Só preenche: quem envia é a
 *   pessoa, que lê o pedido inteiro antes. O limite já foi 500 e cortava no meio os pedidos dos botões dos módulos (de
 *   800 a 1.300 caracteres, com os cuidados no fim): o agente recebia a instrução sem os cuidados.
 * - `planilha`: pede para ler uma planilha do Google Sheets com a Conta Google da máquina. O app só pergunta: nada é
 *   lido sem a pessoa confirmar no cartão acima da página (modulos-page.ts), e o que for lido vai só para o serviço do
 *   módulo (POST /__meu-bot/planilha, com o token), que devolve a prévia e importa.
 * - `pasta`: abre no Finder (ou Explorer) uma pasta deste computador. Só mostra: a página não recebe nada de volta, nem
 *   se a pasta existe. O que pode abrir está em `pastaParaAbrir`.
 * - `audio`: toca um mp3 deste computador numa caixa do próprio app (a página de um módulo pode rodar em outra
 *   máquina e não alcança o arquivo). Só toca: os bytes vão para a janela do app, nunca de volta para a página. O que
 *   pode tocar está em `audioParaTocar`. `titulo` é o que a caixa mostra; `texto`, se vier, é o pedido que o botão
 *   "Aprovado" da caixa põe no chat (como a ação `chat`: só preenche, quem envia é a pessoa). `ref` é um nome que a
 *   página escolhe (ex.: v005): quando a pessoa clica em Aprovado, o app devolve só ele à página, para ela mostrar na
 *   hora que o pedido foi ao chat (modulos-resposta-core.ts). É a única resposta que uma página recebe.
 * - `aba`: abre outra tela da mesma página numa aba nova do app (ex.: o detalhe de uma etapa), para a pessoa ver as
 *   duas ao mesmo tempo e copiar o ID de cada uma. `caminho` é um caminho da própria página (sem query, sem fragmento,
 *   sem sair da origem: o <webview> novo usa a mesma partição e a mesma origem do forward, que o main confere de novo
 *   ao anexar); `titulo` é o nome da aba. A página sabe que o app tem esta ação pela marca `MARCA_DE_ABAS` no
 *   user-agent do <webview>; sem a marca (app antigo), ela navega na própria aba.
 */
export type AcaoPagina = { acao: "chat"; texto: string } | { acao: "planilha"; link: string; aba: string; tipo: string } | { acao: "pasta"; caminho: string } | { acao: "audio"; caminho: string; titulo: string; texto: string; ref: string } | { acao: "aba"; caminho: string; titulo: string };
/** Vai no fim do user-agent do <webview> de toda página de módulo: diz à página que o app abre abas (ação `aba`). */
export const MARCA_DE_ABAS = "MeuBotAbas/1";
/** Um caminho da própria página, para a ação `aba`: uma barra no começo, só letras, números e `-_./`, sem `..`, sem `//` e nunca a ponte das ações. */
export const caminhoDeAba = (c: string): boolean => /^\/[A-Za-z0-9_\-./]{0,200}$/.test(c) && !c.includes("..") && !c.includes("//") && !c.startsWith("/__meu-bot");
export const CAMINHO_ACAO = "/__meu-bot/acao";
export const TEXTO_DO_CHAT_MAX = 4000;
export function lerAcao(url: string, origem: string): AcaoPagina | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.origin !== origem || u.pathname !== CAMINHO_ACAO) return null;
  if (u.searchParams.get("acao") === "chat") {
    const texto = (u.searchParams.get("texto") ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, TEXTO_DO_CHAT_MAX);
    return texto === "" ? null : { acao: "chat", texto };
  }
  if (u.searchParams.get("acao") === "planilha") {
    const link = (u.searchParams.get("link") ?? "").trim().slice(0, 500);
    const aba = (u.searchParams.get("aba") ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100);
    const tipo = u.searchParams.get("tipo") ?? "";
    if (link === "" || !/^[a-z]{1,20}$/.test(tipo)) return null;
    return { acao: "planilha", link, aba, tipo };
  }
  if (u.searchParams.get("acao") === "pasta") {
    const caminho = u.searchParams.get("caminho") ?? "";
    return /^~\/[^\u0000-\u001f\u007f]{1,400}$/.test(caminho) ? { acao: "pasta", caminho } : null;
  }
  if (u.searchParams.get("acao") === "audio") {
    const caminho = u.searchParams.get("caminho") ?? "";
    if (!/^~\/[^\u0000-\u001f\u007f]{1,400}$/.test(caminho) || !/\.mp3$/i.test(caminho)) return null;
    const limpo = (v: string | null, max: number): string => (v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
    const ref = u.searchParams.get("ref") ?? "";
    return { acao: "audio", caminho, titulo: limpo(u.searchParams.get("titulo"), 200), texto: limpo(u.searchParams.get("texto"), TEXTO_DO_CHAT_MAX), ref: /^[\w.-]{1,60}$/.test(ref) ? ref : "" };
  }
  if (u.searchParams.get("acao") === "aba") {
    const caminho = u.searchParams.get("caminho") ?? "";
    const titulo = (u.searchParams.get("titulo") ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
    return caminhoDeAba(caminho) && titulo !== "" ? { acao: "aba", caminho, titulo } : null;
  }
  return null;
}

/**
 * A pasta que a página pediu, pronta para abrir, ou null. A página vem de um módulo que pode rodar em outra máquina, então
 * só vale pasta que existe dentro da pasta pessoal, já com os atalhos resolvidos. Ficam de fora as ocultas (.ssh) e
 * qualquer nome com extensão: no macOS um .app também é uma pasta, e "abrir" um deles executaria o programa.
 */
export function pastaParaAbrir(caminho: string, casa: string): string | null {
  try {
    const raiz = fs.realpathSync(casa);
    const real = fs.realpathSync(path.join(raiz, caminho.replace(/^~\//, "")));
    const rel = path.relative(raiz, real);
    if (rel === "" || path.isAbsolute(rel) || rel.split(path.sep).some((p) => p.includes("."))) return null;
    return fs.statSync(real).isDirectory() ? real : null;
  } catch { return null; }
}

/** Um pedido de pasta por segundo: a página não consegue encher a tela de janelas do Finder. */
export const PASTA_INTERVALO_MS = 1000;
/** O que a pessoa lê quando a pasta pedida não abre (o texto é do app: a página não escolhe o que aparece). */
export const AVISO_PASTA = { titulo: "Não achei essa pasta", texto: "Ela não existe neste computador ou fica fora da sua pasta pessoal." } as const;
/**
 * O que fazer com o pedido de abrir uma pasta: abrir, avisar a pessoa (a pasta não existe aqui ou `pastaParaAbrir` não
 * deixa: sem o aviso ela clicava e nada acontecia) ou ignorar (clique repetido antes de PASTA_INTERVALO_MS: a primeira
 * já abriu, ou já avisou).
 */
export function pedidoDePasta(caminho: string, casa: string, desdeOUltimo: number): { fazer: "abrir"; pasta: string } | { fazer: "avisar" } | { fazer: "ignorar" } {
  if (desdeOUltimo < PASTA_INTERVALO_MS) return { fazer: "ignorar" };
  const pasta = pastaParaAbrir(caminho, casa);
  return pasta === null ? { fazer: "avisar" } : { fazer: "abrir", pasta };
}

/** O maior mp3 que a caixa do app toca (uma narração tem 1 ou 2 MB; o arquivo inteiro vai para a janela). */
export const AUDIO_MAX_BYTES = 20 * 1024 * 1024;
/**
 * O mp3 que a página pediu para tocar, já lido, ou null. Vale o mesmo cuidado de `pastaParaAbrir`: só o que existe dentro
 * da pasta pessoal, com os atalhos resolvidos (um "x.mp3" que aponta para outro arquivo não passa: conta o nome de
 * verdade), nada em pasta oculta, só arquivo comum terminado em .mp3 e até AUDIO_MAX_BYTES.
 *
 * A leitura não prende o processo principal (ele atende todas as janelas). O tipo e o tamanho são conferidos no arquivo
 * já aberto, sem seguir atalho no último nome: o que foi conferido é o que é lido, e nunca mais que o tamanho conferido.
 */
export async function audioParaTocar(caminho: string, casa: string): Promise<{ nome: string; dados: Buffer } | null> {
  let h: fs.promises.FileHandle | null = null;
  try {
    const raiz = await fs.promises.realpath(casa);
    const real = await fs.promises.realpath(path.join(raiz, caminho.replace(/^~\//, "")));
    const rel = path.relative(raiz, real), partes = rel.split(path.sep);
    if (rel === "" || path.isAbsolute(rel) || partes.some((p) => p.startsWith(".")) || !/\.mp3$/i.test(partes[partes.length - 1] ?? "")) return null;
    h = await fs.promises.open(real, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const st = await h.stat();
    if (!st.isFile() || st.size === 0 || st.size > AUDIO_MAX_BYTES) return null;
    const dados = Buffer.alloc(st.size);
    let lidos = 0;
    while (lidos < dados.length) { const { bytesRead } = await h.read(dados, lidos, dados.length - lidos, lidos); if (bytesRead === 0) break; lidos += bytesRead; }
    return lidos === 0 ? null : { nome: path.basename(real), dados: dados.subarray(0, lidos) };
  } catch { return null; }
  finally { await h?.close().catch(() => undefined); }
}

/** O que o módulo devolve de POST /__meu-bot/planilha, como o app mostra (texto puro, cortado). null = resposta estranha. */
export function lerRespostaPlanilha(j: unknown): { mensagem: string; linhas: string[]; podeImportar: boolean } | null {
  if (j === null || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  if (typeof o.mensagem !== "string" || o.mensagem.trim() === "") return null;
  const linhas = Array.isArray(o.linhas) ? o.linhas.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 200)).slice(0, 8) : [];
  return { mensagem: o.mensagem.trim().slice(0, 600), linhas, podeImportar: o.podeImportar === true };
}

/**
 * O pedido ao serviço do módulo não teve resposta HTTP: a frase para a pessoa, pelo que o `fetch` lançou. São três
 * causas com saídas diferentes: passou do tempo (`AbortSignal.timeout` → TimeoutError), o módulo respondeu com um
 * redirecionamento que `redirect: "error"` barrou (a causa diz "redirect"), ou não houve conexão (serviço parado, túnel caído).
 */
export function fraseSemRespostaDoModulo(e: unknown): string {
  if (e instanceof Error && e.name === "TimeoutError") return "o módulo demorou mais de 60 s para responder; tente de novo com uma planilha menor";
  if (e instanceof TypeError && /redirect/i.test(String((e as { cause?: unknown }).cause ?? e.message))) return "o módulo tentou redirecionar o pedido; por segurança a planilha não foi enviada";
  return "o módulo não respondeu (o serviço parou ou o túnel caiu); abra a página do módulo de novo";
}
