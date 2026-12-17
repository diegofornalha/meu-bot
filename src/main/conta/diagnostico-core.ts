/**
 * O diagnóstico que o app manda à conta (`POST /conta/devices/:id/diagnostico`): versão, sistema, em que passo o
 * preparo do "Este Windows" parou e os últimos erros do log. É o que o suporte lê de um computador que não alcança
 * por SSH (o app no Windows). Puro: montar, cortar e limpar. Os limites e o formato são os de
 * `conta-api/src/diagnostico-core.ts`, que valida de novo do outro lado (um teste confere a paridade).
 */
export const DIAG_MAX_LINHAS = 40;
export const DIAG_MAX_LINHA = 300;
/** De quanto em quanto o app manda de novo, além da abertura e do fim de um preparo do "Este Windows". */
export const DIAG_INTERVALO_MS = 6 * 3_600_000;
/** Espera depois de abrir: a sessão, o túnel e o "Este Windows" já se acomodaram. */
export const DIAG_ESPERA_MS = 60_000;
/** Só os erros recentes interessam a quem dá suporte. */
export const DIAG_ERROS_DESDE_MS = 3 * 86_400_000;
/** As linhas de rede e sono são contexto, não o assunto: menos que as de erro, para nunca tomarem o lugar delas. */
export const DIAG_MAX_AMBIENTE = 20;

export interface PreparoWsl { ok: boolean; estado: string; erro: string | null; em: string | null; log: string[] }
export interface DiagnosticoWsl { estado: string; texto: string; preparo: PreparoWsl | null }
/** As fases da ponte "Este computador" (PonteEstado.fase em src/shared/ponte-local.ts); o Worker aceita só estas. */
export const FASES_PONTE = ["desligada", "subindo", "ligada", "erro"] as const;
/**
 * A ponte "Este computador": em que fase está, o nível de acesso, se há pasta escolhida, o passo em andamento, o
 * motivo do último "não ligou" e as últimas linhas `[ponte]` do log (o caminho de cada subida, não só os erros).
 */
export interface DiagnosticoPonte { fase: string; acesso: "pasta" | "completo"; pasta: boolean; detalhe: string; erro: string | null; log: string[] }
export interface Diagnostico {
  v: 1; app: string; versao: string; commit: string; origem: string; plataforma: string; arch: string; so: string; empacotado: boolean;
  wsl: DiagnosticoWsl | null; ponte: DiagnosticoPonte | null; atualizacao: string | null; erros: string[];
  /** O que aconteceu com o computador, não com o app: ficou sem rede, dormiu, a conexão com a máquina caiu. */
  ambiente: string[];
}
export interface EntradaDiagnostico {
  app: string; versao: string; commit: string; origem: string; plataforma: string; arch: string; so: string; empacotado: boolean;
  /** A pasta pessoal (os.homedir()): sai das linhas, que levam o nome de usuário do computador. */
  home: string;
  wsl: DiagnosticoWsl | null;
  /** A ponte agora (sem o log: ele sai das linhas `[ponte]` de `log`); null = este app não tem a ponte. */
  ponte: Omit<DiagnosticoPonte, "log"> | null;
  atualizacao: string | null;
  /** As últimas linhas do meu-bot.log, na ordem do arquivo. */
  log: string[];
}

const ERRO_RE = /erro|error|falh|exception|uncaught|✗|recus|não (abriu|respondeu|conseguiu|ligou)/i;
const PONTE_RE = /\[ponte\]/;
/** O túnel saindo do erro ("state error→connecting") é a volta, não a falha: o nome do estado é que tem "error". */
const VOLTA_RE = /\bstate error→/;
/** Linha de erro do log; as do próprio diagnóstico não contam (senão uma falha de envio se alimentaria sozinha). */
export const ehLinhaDeErro = (l: string): boolean => ERRO_RE.test(l) && !l.includes("[diagnostico]") && !VOLTA_RE.test(l);
/**
 * Erro que diz a própria causa, e a causa está fora do app: o computador sem rede, dormindo, ou com a conexão com a
 * máquina cortada no meio. Em 16 dez 2026 um Mac que só dormia aparecia no console com "30 erros no log". Só entra
 * aqui a linha que nomeia a causa; falha sem motivo conhecido continua erro (na dúvida, quem dá suporte vê).
 */
const AMBIENTE_RE = new RegExp([
  "sem internet", "Network is unreachable", "No route to host", "ENETUNREACH", "ENETDOWN", "EHOSTUNREACH", "ENOTFOUND", "EAI_AGAIN", "Could not resolve hostname",
  "fetch failed", "sem resposta da API da conta", "Connection reset by", "Connection closed by", "Operation timed out", "Connection timed out",
  "após acordar", "sem conexão com a máquina", "conferindo a conexão com a máquina", "exec pelo mux falhou \\(timeout\\)", "o GitHub limitou as consultas",
].join("|"), "i");
export const ehLinhaDeAmbiente = (l: string): boolean => ehLinhaDeErro(l) && AMBIENTE_RE.test(l);
const escapar = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Tira de uma linha o que não é para sair do computador: a pasta pessoal vira `~` (nas duas barras, o log do Windows
 * usa as duas), e sequências longas sem espaço, que são tokens, códigos e chaves, viram reticências.
 */
export function limparLinha(l: string, home: string): string {
  let s = l;
  if (home.length > 3) for (const h of new Set([home, home.replace(/\\/g, "/"), home.replace(/\//g, "\\")])) s = s.replace(new RegExp(escapar(h), "gi"), "~");
  s = s.replace(/[A-Za-z0-9_+/=-]{40,}/g, "…");
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, DIAG_MAX_LINHA);
}
const linhas = (ls: readonly string[], home: string): string[] => ls.map((l) => limparLinha(l, home)).filter((l) => l !== "").slice(-DIAG_MAX_LINHAS);
const DATA_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z\s+/;
/**
 * A mesma falha repetida (um erro a cada tentativa) vira uma linha só: a ocorrência mais nova, com "(×N)" no fim.
 * Compara sem a data do começo; a ordem é a da última vez de cada uma. Senão 40 repetições esconderiam o resto.
 */
export function juntarRepetidas(ls: readonly string[]): string[] {
  const vistas = new Map<string, { linha: string; n: number }>();
  for (const l of ls) {
    const chave = l.replace(DATA_RE, "");
    const n = (vistas.get(chave)?.n ?? 0) + 1;
    vistas.delete(chave); vistas.set(chave, { linha: l, n });
  }
  return [...vistas.values()].map((v) => (v.n === 1 ? v.linha : `${v.linha.slice(0, DIAG_MAX_LINHA - 8)} (×${v.n})`));
}

/** Limpa, junta as repetidas e fica com as `max` mais novas. */
const resumir = (ls: readonly string[], home: string, max: number): string[] => juntarRepetidas(ls.map((l) => limparLinha(l, home)).filter((l) => l !== "")).slice(-max);

export function montarDiagnostico(e: EntradaDiagnostico): Diagnostico {
  const wsl = e.wsl === null ? null : {
    estado: e.wsl.estado, texto: limparLinha(e.wsl.texto, e.home),
    preparo: e.wsl.preparo === null ? null : { ok: e.wsl.preparo.ok, estado: e.wsl.preparo.estado, erro: e.wsl.preparo.erro === null ? null : limparLinha(e.wsl.preparo.erro, e.home), em: e.wsl.preparo.em, log: linhas(e.wsl.preparo.log, e.home) },
  };
  const ponte = e.ponte === null ? null : {
    fase: e.ponte.fase, acesso: e.ponte.acesso, pasta: e.ponte.pasta, detalhe: limparLinha(e.ponte.detalhe, e.home),
    erro: e.ponte.erro === null ? null : limparLinha(e.ponte.erro, e.home) || null, log: linhas(e.log.filter((l) => PONTE_RE.test(l)), e.home),
  };
  return {
    v: 1, app: e.app, versao: e.versao, commit: e.commit.slice(0, 40), origem: e.origem.slice(0, 40), plataforma: e.plataforma, arch: e.arch.slice(0, 20), so: e.so.slice(0, 80), empacotado: e.empacotado,
    wsl, ponte, atualizacao: e.atualizacao === null ? null : limparLinha(e.atualizacao, e.home) || null,
    erros: resumir(e.log.filter((l) => ehLinhaDeErro(l) && !ehLinhaDeAmbiente(l)), e.home, DIAG_MAX_LINHAS),
    ambiente: resumir(e.log.filter(ehLinhaDeAmbiente), e.home, DIAG_MAX_AMBIENTE),
  };
}

/** O atualizador em uma linha, só quando há algo a dizer: erro, ou versão baixada esperando para entrar. */
export function textoDaAtualizacao(s: { ready: string | null; error: string | null; phase: string }): string | null {
  if (s.phase === "error" && s.error !== null && s.error !== "") return `erro: ${s.error}`;
  if (s.ready !== null && s.ready !== "") return `versão ${s.ready} baixada, esperando para entrar`;
  return null;
}

/**
 * O que fazer com a resposta do envio. 404 e 405 = o site ainda não tem a rota (ou o device saiu da conta): não
 * insiste nesta abertura. O resto tenta de novo no próximo ciclo.
 */
export const desisteDoEnvio = (status: number): boolean => status === 404 || status === 405;
