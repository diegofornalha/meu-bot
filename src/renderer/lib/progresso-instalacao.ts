/**
 * Barra de progresso das instalações do seletor (backend, Claude Code, transcrição…). Nenhum instalador informa
 * quanto falta: só escreve linhas. A porcentagem é uma estimativa com duas fontes, e vale a maior:
 * - os marcos: linhas conhecidas do instalador, cada uma com o ponto em que costuma aparecer;
 * - o tempo: sobe depressa no começo e cada vez mais devagar, até encostar no teto.
 * Ela nunca volta e nunca passa do teto (95%) enquanto a instalação não termina: 100% é só de quem acabou.
 */
export type OQueInstala = "install" | "reinstall" | "claude" | "statusline" | "transcricao" | "guarda" | "mac" | "porta" | "wsl";

/** Quanto cada instalação costuma levar (ms). É a escala da curva do tempo, não um prazo. */
const DURACAO_TIPICA_MS: Record<OQueInstala, number> = {
  install: 90_000, reinstall: 60_000, claude: 60_000, statusline: 15_000, transcricao: 240_000, guarda: 30_000, mac: 180_000, porta: 8_000, wsl: 300_000,
};

/** Linhas do instalador do backend (hostProbe.ts e backend-colima/install.sh), na ordem em que saem. */
const MARCOS_DO_BACKEND: ReadonlyArray<readonly [RegExp, number]> = [
  [/^enviando \d+ arquivos/, 5],
  [/^rodando o instalador/, 15],
  [/^pasta do backend:/, 20],
  [/^baixando node/, 25],
  [/^node: /, 55],
  [/\.env criado|CLAUDE_BIN do \.env|acrescentada ao \.env/, 70],
  [/reiniciando por ele|subindo pelo PM2|subindo com nohup|serviço de sistema antigo/, 85],
];

export const TETO_ANTES_DE_TERMINAR = 95;

/** O maior marco já visto nas linhas (0 = nenhum). Só o backend tem marcos; o resto anda pelo tempo. */
export function marcoDasLinhas(oQue: OQueInstala, linhas: readonly string[]): number {
  if (oQue !== "install" && oQue !== "reinstall") return 0;
  let m = 0;
  for (const l of linhas) for (const [re, pct] of MARCOS_DO_BACKEND) if (pct > m && re.test(l.trim())) m = pct;
  return m;
}

/**
 * A porcentagem a mostrar (inteiro de 0 a 95). `faixa` encaixa esta instalação num pedaço da barra, para a
 * instalação em duas fases (Claude Code e depois o backend) não voltar a zero na segunda.
 */
export function pctDaInstalacao(oQue: OQueInstala, linhas: readonly string[], decorridoMs: number, faixa: readonly [number, number] = [0, 100]): number {
  const t = Math.max(0, Number.isFinite(decorridoMs) ? decorridoMs : 0);
  const peloTempo = TETO_ANTES_DE_TERMINAR * (1 - Math.exp(-t / DURACAO_TIPICA_MS[oQue]));
  const local = Math.min(TETO_ANTES_DE_TERMINAR, Math.max(peloTempo, marcoDasLinhas(oQue, linhas)));
  const [de, ate] = faixa;
  return Math.max(0, Math.min(TETO_ANTES_DE_TERMINAR, Math.floor(de + (ate - de) * (local / 100))));
}

/** "42 s", "1 min 05 s", "1 h 02 min": o tempo decorrido, como a pessoa lê. */
export function tempoDecorrido(ms: number): string {
  const s = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min ${String(s % 60).padStart(2, "0")} s`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

/** O texto ao lado da barra. */
export function rotuloDoProgresso(pct: number, decorridoMs: number): string {
  return `${pct}% · ${tempoDecorrido(decorridoMs)}`;
}
