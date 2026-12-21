/**
 * Recados do meu-bot (rotas/recados.ts): o admin escreve um aviso para uma conta ou para um segmento, e o app da pessoa
 * o mostra como notificação e cartão. Puro: validação do pedido do admin, quem entra em cada segmento, a trava de
 * frequência e o formato que o app recebe. Testado em tests/recados-core.test.mjs.
 */

export const RECADO_TEXTO_MAX = 600;
export const RECADO_ROTULO_MAX = 30;
export const RECADO_URL_MAX = 500;
/** Por quantos dias o recado fica valendo quando o admin não diz. */
export const RECADO_DIAS_PADRAO = 14;
export const RECADO_DIAS_MAX = 30;
/** Conta que recebeu recado de segmento há menos que isto fica fora do próximo segmento. */
export const RECADO_TRAVA_DIAS = 7;
/** O diagnóstico conta para o segmento sem-backend só se chegou nestes dias. */
export const SEM_BACKEND_DIAS = 14;
const DIA_MS = 86_400_000;

export const SEGMENTOS = ["teste-vencido-sem-pro", "em-teste", "free", "sem-backend", "app-antigo"] as const;
export type Segmento = (typeof SEGMENTOS)[number];
export const ROTULOS_DOS_SEGMENTOS: Record<Segmento, string> = {
  "teste-vencido-sem-pro": "Teste grátis acabou e não assinou o Pro",
  "em-teste": "Em teste grátis",
  free: "Plano Free (nunca testou o Pro)",
  "sem-backend": "Máquina sem o backend do meu-bot (pelo diagnóstico)",
  "app-antigo": "App mais antigo que uma versão",
};

export const VERSAO_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const RECADO_ID_RE = UUID_RE;

export type Alvo = { tipo: "conta"; conta: string } | { tipo: "segmento"; segmento: Segmento; versao: string | null };
export interface PedidoRecado { texto: string; botao: { rotulo: string; url: string } | null; alvo: Alvo; dias: number }

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** Só https, sem usuário/senha na URL. */
export function urlDoBotaoValida(u: string): boolean {
  if (u.length > RECADO_URL_MAX) return false;
  try { const x = new URL(u); return x.protocol === "https:" && x.username === "" && x.password === "" && x.hostname.includes("."); } catch { return false; }
}

export function ehSegmento(s: unknown): s is Segmento { return typeof s === "string" && (SEGMENTOS as readonly string[]).includes(s); }

/** O alvo como fica gravado na coluna `alvo`: o id da conta, ou o segmento (com a versão no app-antigo). */
export const alvoGravado = (a: Alvo): string => (a.tipo === "conta" ? a.conta : a.versao === null ? a.segmento : `${a.segmento}:${a.versao}`);

/** Lê o segmento da query (`?segmento=&versao=`) ou do corpo: o alvo, ou o erro. */
export function lerSegmento(segmento: unknown, versao: unknown): Alvo | { erro: string } {
  if (!ehSegmento(segmento)) return { erro: `segmento: um de ${SEGMENTOS.join(", ")}` };
  if (segmento !== "app-antigo") return { tipo: "segmento", segmento, versao: null };
  if (typeof versao !== "string" || !VERSAO_RE.test(versao)) return { erro: "versao: a versão de corte, como 1.15.0" };
  return { tipo: "segmento", segmento, versao };
}

/** Corpo do `POST /admin/recados`: o pedido saneado, ou o erro. */
export function validaPedidoRecado(raw: unknown): PedidoRecado | { erro: string } {
  if (!isObj(raw)) return { erro: "corpo inválido" };
  const texto = typeof raw["texto"] === "string" ? raw["texto"].replace(/\r\n?/g, "\n").trim() : "";
  if (texto === "") return { erro: "texto vazio" };
  if (texto.length > RECADO_TEXTO_MAX) return { erro: `texto: até ${RECADO_TEXTO_MAX} caracteres` };
  let botao: PedidoRecado["botao"] = null;
  const b = raw["botao"];
  if (b !== undefined && b !== null) {
    if (!isObj(b)) return { erro: "botao inválido" };
    const rotulo = typeof b["rotulo"] === "string" ? b["rotulo"].trim() : "";
    const url = typeof b["url"] === "string" ? b["url"].trim() : "";
    if (rotulo === "" || rotulo.length > RECADO_ROTULO_MAX) return { erro: `botao.rotulo: de 1 a ${RECADO_ROTULO_MAX} caracteres` };
    if (!urlDoBotaoValida(url)) return { erro: "botao.url: um link https://" };
    botao = { rotulo, url };
  }
  const a = raw["alvo"];
  if (!isObj(a)) return { erro: "alvo inválido" };
  let alvo: Alvo;
  if (a["tipo"] === "conta") {
    if (typeof a["conta"] !== "string" || !UUID_RE.test(a["conta"])) return { erro: "alvo.conta: o id da conta" };
    alvo = { tipo: "conta", conta: a["conta"] };
  } else if (a["tipo"] === "segmento") {
    const s = lerSegmento(a["segmento"], a["versao"]);
    if ("erro" in s) return { erro: `alvo.${s.erro}` };
    alvo = s;
  } else return { erro: "alvo.tipo: conta ou segmento" };
  const d = raw["dias"];
  let dias = RECADO_DIAS_PADRAO;
  if (d !== undefined) {
    if (typeof d !== "number" || !Number.isInteger(d) || d < 1 || d > RECADO_DIAS_MAX) return { erro: `dias: de 1 a ${RECADO_DIAS_MAX}` };
    dias = d;
  }
  return { texto, botao, alvo, dias };
}

/** O que a rota sabe de cada conta para decidir o segmento (uma linha por conta não apagada). */
export interface ContaParaSegmento {
  id: string;
  plan: string | null; status: string | null; trialEnd: string | null; expiresAt: string | null;
  /** 0 = recusou recados de segmento. */
  recadosOfertas: number;
  /** Quando recebeu o último recado de segmento (criado_em da entrega), ou null. */
  ultimoSegmento: string | null;
  /** Quando chegou o último diagnóstico com o erro de backend ausente, ou null. */
  semBackendEm: string | null;
  /** JSON da coluna devices.apps de cada device: { app: { version, lastSeen } }. */
  apps: string[];
}

const ms = (iso: string | null): number => (iso === null ? NaN : Date.parse(iso));
const proValendo = (c: ContaParaSegmento, agoraMs: number): boolean => c.plan === "pro" && c.status === "active" && (c.expiresAt === null || ms(c.expiresAt) > agoraMs);

/** Compara versões x.y.z (o sufixo -staging.N é ignorado): negativo quando a < b. */
export function compararVersao(a: string, b: string): number {
  const pa = a.split("-")[0]!.split(".").map(Number), pb = b.split("-")[0]!.split(".").map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d !== 0) return Number.isNaN(d) ? 0 : d; }
  return 0;
}

/** A versão mais nova do app que a conta usa em algum computador, ou null se nenhum diz. */
export function versaoMaisNova(apps: string[]): string | null {
  let melhor: string | null = null;
  for (const raw of apps) {
    let o: unknown;
    try { o = JSON.parse(raw); } catch { continue; }
    if (!isObj(o)) continue;
    for (const v of Object.values(o)) {
      const versao = isObj(v) && typeof v["version"] === "string" ? v["version"] : null;
      if (versao === null || !/^\d+\.\d+\.\d+/.test(versao)) continue;
      if (melhor === null || compararVersao(versao, melhor) > 0) melhor = versao;
    }
  }
  return melhor;
}

/** A conta entra no segmento (sem contar a recusa e a trava, que `contasDoSegmento` aplica)? */
export function estaNoSegmento(c: ContaParaSegmento, alvo: Extract<Alvo, { tipo: "segmento" }>, agoraMs: number): boolean {
  switch (alvo.segmento) {
    case "em-teste": return c.status === "trialing" && ms(c.trialEnd) > agoraMs;
    case "teste-vencido-sem-pro": return c.trialEnd !== null && ms(c.trialEnd) <= agoraMs && !proValendo(c, agoraMs);
    case "free": return (c.plan === null || c.plan === "free") && c.trialEnd === null && c.status !== "trialing";
    case "sem-backend": return c.semBackendEm !== null && agoraMs - ms(c.semBackendEm) <= SEM_BACKEND_DIAS * DIA_MS;
    case "app-antigo": { const v = versaoMaisNova(c.apps); return v !== null && alvo.versao !== null && compararVersao(v, alvo.versao) < 0; }
  }
}

/**
 * Quem recebe um recado de segmento: está no segmento, não recusou ofertas e não recebeu outro recado de segmento nos
 * últimos `RECADO_TRAVA_DIAS`. Devolve também quantos ficaram de fora por cada motivo (a prévia do admin mostra).
 */
export function contasDoSegmento(contas: ContaParaSegmento[], alvo: Extract<Alvo, { tipo: "segmento" }>, agoraMs: number): { ids: string[]; noSegmento: number; recusaram: number; travadas: number } {
  const ids: string[] = [];
  let noSegmento = 0, recusaram = 0, travadas = 0;
  for (const c of contas) {
    if (!estaNoSegmento(c, alvo, agoraMs)) continue;
    noSegmento++;
    if (c.recadosOfertas === 0) { recusaram++; continue; }
    if (c.ultimoSegmento !== null && agoraMs - ms(c.ultimoSegmento) < RECADO_TRAVA_DIAS * DIA_MS) { travadas++; continue; }
    ids.push(c.id);
  }
  return { ids, noSegmento, recusaram, travadas };
}

/** Uma linha de recado pendente, como a rota lê do banco. */
export interface RecadoLinha { id: string; texto: string; botao_rotulo: string | null; botao_url: string | null; criado_em: string; expira_em: string }
/** Um recado como o app recebe em `GET /conta/recados`. */
export interface RecadoApi { id: string; texto: string; botao: { rotulo: string; url: string } | null; criadoEm: string; expiraEm: string }
export const recadoApi = (r: RecadoLinha): RecadoApi => ({
  id: r.id, texto: r.texto,
  botao: r.botao_rotulo !== null && r.botao_url !== null && urlDoBotaoValida(r.botao_url) ? { rotulo: r.botao_rotulo, url: r.botao_url } : null,
  criadoEm: r.criado_em, expiraEm: r.expira_em,
});

/** Textos do erro de backend ausente no log do app (o de antes e o de depois da correção do túnel). */
export const SEM_BACKEND_PADROES = ["Falha ao ler a chave do backend (2)", "ainda não tem o backend do meu-bot"] as const;
