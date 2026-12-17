/**
 * O diagnóstico que o app de um computador envia à conta (`POST /conta/devices/:id/diagnostico`): o que o admin lê
 * quando não alcança o computador por SSH (o app no Windows, com o agente no "Este Windows"). Puro: validação e corte
 * do corpo. Tudo aqui é texto para ler, nada é comando; o que não está no formato é descartado, não gravado.
 * O lado do app (`src/main/conta/diagnostico-core.ts`, que monta e envia) entra na PR seguinte, junto com o teste de
 * paridade (`scripts/tests/diagnostico-core.test.mjs`), que lê deste arquivo `DIAG_MAX_LINHAS`, `DIAG_MAX_LINHA`,
 * `ESTADOS_WSL` e `FASES_PONTE`: mantenha as quatro declarações numa linha só, como estão.
 */
export const DIAG_MAX_LINHAS = 40;
export const DIAG_MAX_LINHA = 300;
export const DIAG_MAX_BYTES = 16 * 1024;
export const PLATAFORMAS = ["darwin", "win32", "linux"] as const;
/** Os estados do "Este Windows" (src/main/maquina/wsl-core.ts no app). */
export const ESTADOS_WSL = ["sem-suporte", "sem-wsl", "precisa-reiniciar", "sem-distro", "sem-sshd", "pronto"] as const;
/** As fases da ponte "Este computador" (FASES_PONTE em src/main/conta/diagnostico-core.ts no app). */
export const FASES_PONTE = ["desligada", "subindo", "ligada", "erro"] as const;

export interface PreparoWsl { ok: boolean; estado: string; erro: string | null; em: string | null; log: string[] }
export interface DiagnosticoWsl { estado: string; texto: string; preparo: PreparoWsl | null }
export interface DiagnosticoPonte { fase: string; acesso: "pasta" | "completo"; pasta: boolean; detalhe: string; erro: string | null; log: string[] }
export interface Diagnostico {
  v: 1; app: string; versao: string; commit: string; origem: string; plataforma: string; arch: string; so: string; empacotado: boolean;
  wsl: DiagnosticoWsl | null; ponte: DiagnosticoPonte | null; atualizacao: string | null; erros: string[];
  /** Rede e sono: o que o app separou dos erros por ter causa fora dele. App de antes disso não manda; vira []. */
  ambiente: string[];
}
/** O que a lista do admin mostra sem abrir o corpo. */
export interface ResumoDiagnostico { em: string; app: string; versao: string; wsl: string | null; preparoOk: boolean | null; erros: number }

const APP_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const VERSAO_RE = /^[0-9A-Za-z.+-]{1,40}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
// eslint-disable-next-line no-control-regex
const limpo = (s: string): string => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim();
const curto = (v: unknown, max: number): string => (typeof v === "string" ? limpo(v).slice(0, max) : "");
const linhas = (v: unknown): string[] => (Array.isArray(v) ? v.slice(-DIAG_MAX_LINHAS).map((x) => curto(x, DIAG_MAX_LINHA)).filter((x) => x !== "") : []);

function preparo(v: unknown): PreparoWsl | null {
  if (!isObj(v) || typeof v["ok"] !== "boolean") return null;
  const em = typeof v["em"] === "string" && ISO_RE.test(v["em"]) ? v["em"] : null;
  const erro = curto(v["erro"], DIAG_MAX_LINHA);
  return { ok: v["ok"], estado: curto(v["estado"], 40), erro: erro === "" ? null : erro, em, log: linhas(v["log"]) };
}
function wsl(v: unknown): DiagnosticoWsl | null {
  if (!isObj(v)) return null;
  const estado = typeof v["estado"] === "string" && (ESTADOS_WSL as readonly string[]).includes(v["estado"]) ? v["estado"] : null;
  if (estado === null) return null;
  return { estado, texto: curto(v["texto"], DIAG_MAX_LINHA), preparo: preparo(v["preparo"]) };
}

function ponte(v: unknown): DiagnosticoPonte | null {
  if (!isObj(v)) return null;
  const fase = typeof v["fase"] === "string" && (FASES_PONTE as readonly string[]).includes(v["fase"]) ? v["fase"] : null;
  if (fase === null) return null;
  const erro = curto(v["erro"], DIAG_MAX_LINHA);
  return { fase, acesso: v["acesso"] === "completo" ? "completo" : "pasta", pasta: v["pasta"] === true, detalhe: curto(v["detalhe"], DIAG_MAX_LINHA), erro: erro === "" ? null : erro, log: linhas(v["log"]) };
}

/** Corpo do POST: o diagnóstico saneado, ou o erro. Campo desconhecido é descartado; lista longa fica com o fim dela. */
export function validaDiagnostico(raw: unknown): Diagnostico | { erro: string } {
  if (!isObj(raw)) return { erro: "corpo inválido" };
  if (raw["v"] !== 1) return { erro: "versão do diagnóstico desconhecida" };
  const app = typeof raw["app"] === "string" && APP_RE.test(raw["app"]) ? raw["app"] : null;
  if (app === null) return { erro: "app fora do formato" };
  const versao = typeof raw["versao"] === "string" && VERSAO_RE.test(raw["versao"]) ? raw["versao"] : null;
  if (versao === null) return { erro: "versão fora do formato" };
  const plataforma = typeof raw["plataforma"] === "string" && (PLATAFORMAS as readonly string[]).includes(raw["plataforma"]) ? raw["plataforma"] : null;
  if (plataforma === null) return { erro: "plataforma fora do formato" };
  const atualizacao = curto(raw["atualizacao"], DIAG_MAX_LINHA);
  const d: Diagnostico = {
    v: 1, app, versao, commit: curto(raw["commit"], 40), origem: curto(raw["origem"], 40), plataforma, arch: curto(raw["arch"], 20), so: curto(raw["so"], 80),
    empacotado: raw["empacotado"] === true, wsl: wsl(raw["wsl"]), ponte: ponte(raw["ponte"]), atualizacao: atualizacao === "" ? null : atualizacao, erros: linhas(raw["erros"]), ambiente: linhas(raw["ambiente"]),
  };
  // O teto do total: tira as linhas mais antigas (as do começo) até caber.
  const bytes = (): number => new TextEncoder().encode(JSON.stringify(d)).length;
  // Saem primeiro as linhas de rede e sono (contexto); depois, da lista mais longa entre o log do preparo, o log da
  // ponte e os erros.
  while (bytes() > DIAG_MAX_BYTES) {
    if (d.ambiente.length > 0) { d.ambiente.shift(); continue; }
    const listas = [d.wsl?.preparo?.log, d.ponte?.log, d.erros].filter((l): l is string[] => l !== undefined && l.length > 0);
    if (listas.length === 0) break;
    listas.reduce((a, b) => (b.length > a.length ? b : a)).shift();
  }
  return d;
}

/** As colunas de resumo gravadas ao lado do corpo. */
export const resumoParaGravar = (d: Diagnostico): { wslEstado: string | null; preparoOk: number | null; erros: number } => ({
  wslEstado: d.wsl?.estado ?? null, preparoOk: d.wsl?.preparo == null ? null : d.wsl.preparo.ok ? 1 : 0, erros: d.erros.length,
});
