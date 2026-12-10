/**
 * A release mais nova do meu-bot no GitHub (diegofornalha/meu-bot), para o "Baixar para macOS" da home. Em produção, a
 * estável (`meu-bot-<v>-arm64.zip`); no site de staging, a pre-release de staging mais nova
 * (`meu-bot-staging-<v>-staging.<n>-arm64.zip`, o app meu-bot-staging), com a estável de reserva se não houver.
 * O release publica `meu-bot-<versão>-arm64.zip` (scripts/release.mjs); o site não sabe a versão, pergunta à API do
 * GitHub (cache de 10 min no edge: o limite anônimo é 60 pedidos/hora por IP) e manda a pessoa direto ao asset.
 */
export interface DownloadMac { versao: string; url: string; tamanho: number; publicadoEm: string; nome: string; /** SHA-256 do arquivo (o `digest` do GitHub), quando informado. */ sha256?: string }

export const REPO = "diegofornalha/meu-bot";
export type CanalSite = "producao" | "staging";
/** O instalador (.dmg, janela de arrastar para Aplicativos) vem antes; o .zip (o do atualizador) é a reserva. */
const ASSET_RE: Record<CanalSite, RegExp> = {
  producao: /^meu-bot-(\d+\.\d+\.\d+)-arm64\.(dmg|zip)$/,
  staging: /^meu-bot-staging-(\d+\.\d+\.\d+-staging\.\d+)-arm64\.(dmg|zip)$/,
};
const GH = { headers: { accept: "application/vnd.github+json", "user-agent": "meu-bot-site (conta-api)" }, cf: { cacheTtl: 600, cacheEverything: true } } as RequestInit;

/** Escolhe o asset do app da pessoa numa release: o .dmg se houver, senão o .zip (nunca o admin nem o .sig); null se não há. */
export function escolherAsset(release: unknown, canal: CanalSite = "producao"): DownloadMac | null { return assetDe(release, ASSET_RE[canal]); }
/**
 * O asset de um app numa release, pela regra do nome do arquivo: `re` captura a versão no grupo 1 e a extensão (dmg ou
 * zip) no grupo 2. O .dmg (instalador) vem antes; o .zip é a reserva. null se a release não traz o app.
 */
export function assetDe(release: unknown, re: RegExp): DownloadMac | null {
  if (release === null || typeof release !== "object") return null;
  const r = release as { tag_name?: unknown; published_at?: unknown; assets?: unknown };
  if (!Array.isArray(r.assets)) return null;
  let zip: DownloadMac | null = null;
  for (const a of r.assets) {
    if (a === null || typeof a !== "object") continue;
    const x = a as { name?: unknown; browser_download_url?: unknown; size?: unknown };
    if (typeof x.name !== "string" || typeof x.browser_download_url !== "string") continue;
    const m = re.exec(x.name);
    if (m === null) continue;
    const d = { versao: m[1]!, url: x.browser_download_url, tamanho: typeof x.size === "number" ? x.size : 0, publicadoEm: typeof r.published_at === "string" ? r.published_at : "", nome: x.name };
    if (m[2] === "dmg") return d;
    zip ??= d;
  }
  return zip;
}

/** Numa resposta de /releases (mais nova primeiro), o asset de staging da primeira release que o tiver; rascunho fica fora. */
export function escolherStaging(releases: unknown): DownloadMac | null { return primeiroAsset(releases, ASSET_RE.staging); }
/**
 * As releases da mais nova para a mais antiga, pela data de publicação. A lista do GitHub NÃO garante essa ordem: ele
 * ordena pela data do commit da tag, e as releases de um app derivado apontam todas para o mesmo commit do repositório
 * dele (em 6 dez 2026 a staging.11 vinha depois da staging.3, e o site entregava a staging.9). Sem data fica no fim.
 */
export function maisNovasPrimeiro(releases: readonly unknown[]): unknown[] {
  const quando = (r: unknown): number => { const p = r !== null && typeof r === "object" ? (r as { published_at?: unknown }).published_at : null; const t = typeof p === "string" ? Date.parse(p) : NaN; return Number.isNaN(t) ? 0 : t; };
  return [...releases].sort((a, b) => quando(b) - quando(a));
}
/** Numa resposta de /releases, o asset do app na release mais nova que o tiver; rascunho fica fora. */
export function primeiroAsset(releases: unknown, re: RegExp): DownloadMac | null {
  if (!Array.isArray(releases)) return null;
  for (const r of maisNovasPrimeiro(releases)) {
    if (r === null || typeof r !== "object" || (r as { draft?: unknown }).draft === true) continue;
    const d = assetDe(r, re);
    if (d !== null) return d;
  }
  return null;
}

/**
 * Os apps com página de download no site, no mesmo padrão de endereço: agentesgrok.com/<nome do app> é a página, e
 * /download/<nome do app> manda ao arquivo da release mais nova (o .json diz a versão). O app estável e o de teste são
 * dois apps: agentesgrok.com/meu-bot e agentesgrok.com/meu-bot-staging. Um app novo entra aqui (e ganha o texto da
 * página em apps-pagina.ts): não há rota nem HTML por app.
 *  - `repo`: onde saem as releases. Tem de ser público: o site consulta o GitHub sem credencial e manda a pessoa ao arquivo.
 *  - `re`: o nome do arquivo (grupo 1 = versão, grupo 2 = dmg ou zip). A do estável exige número logo depois do nome,
 *    para "meu-bot-1.2.3" não casar com "meu-bot-staging-…" nem com "meu-bot-video-…".
 *  - `canal`: o estável lê /releases/latest; o de teste sai como pre-release e é procurado em /releases.
 *  - `windows` (o quarto argumento de `app`): a release do app traz o instalador do Windows (`<nome>-<versão>-x64-setup.exe`).
 *    A página do app oferece então "Baixar para Windows" ao lado do Mac, em /download/<nome do app>/windows.
 */
export interface AppDoSite { slug: string; repo: string; re: RegExp; canal: "estavel" | "staging"; /** O nome do instalador do Windows (x64) deste app; null = o app não sai para Windows. */ windows: RegExp | null; /** Estável que nunca entrega a versão de teste no lugar dela (nem Mac, nem Windows): a de teste só sai pelo site de staging. */ semTeste: boolean }
const versaoDoCanal = (canal: AppDoSite["canal"]): string => `\\d+\\.\\d+\\.\\d+${canal === "staging" ? "-staging\\.\\d+" : ""}`;
const reDoApp = (nome: string, canal: AppDoSite["canal"]): RegExp => new RegExp(`^${nome}-(${versaoDoCanal(canal)})-arm64\\.(dmg|zip)$`);
const reDoWindows = (nome: string, canal: AppDoSite["canal"]): RegExp => new RegExp(`^${nome}-(${versaoDoCanal(canal)})-x64-setup\\.exe$`);
const app = (slug: string, repo: string, canal: AppDoSite["canal"], windows = false, semTeste = false): AppDoSite => ({ slug, repo, re: reDoApp(slug, canal), canal, windows: windows ? reDoWindows(slug, canal) : null, semTeste });
export const APPS_DO_SITE: readonly AppDoSite[] = [
  // Windows nos dois canais desde 9 dez 2026 (decisão do dono), ainda sem a assinatura da Microsoft.
  app("meu-bot", REPO, "estavel", true),
  app("meu-bot-staging", REPO, "staging", true),
  // Um app derivado tem os dois, como o meu-bot: o estável (o nome do add-on) e o de teste, no repositório dele.
  app("meu-bot-video", "diegofornalha/meu-bot-video-app", "estavel", true),
  app("meu-bot-video-staging", "diegofornalha/meu-bot-video-app", "staging", true),
  // O compartilhado estável não cai no de teste: quem baixa pelo site de produção recebe só a estável (decisão do dono,
  // 9 dez 2026); o meu-bot-compartilhado-staging sai por site-staging.agentesgrok.com.
  app("meu-bot-compartilhado", "diegofornalha/meu-bot-compartilhado-app", "estavel", true, true),
  app("meu-bot-compartilhado-staging", "diegofornalha/meu-bot-compartilhado-app", "staging", true),
];
export const appDoSite = (slug: string): AppDoSite | null => APPS_DO_SITE.find((a) => a.slug === slug) ?? null;
/**
 * A release mais nova de um app do site. null = GitHub fora, repositório sem release ou nenhuma trouxe o app ainda.
 * Estável que ainda não saiu (o repositório não tem release estável, ou a que tem não traz o app): o arquivo é o do app
 * de teste (`<nome>-staging`), como já era no Windows (appDoWindows). Assim o "Baixar para Mac" da página do estável
 * baixa um arquivo em vez de mandar a pessoa à lista de releases do GitHub. GitHub fora não cai no de teste: quem tem
 * estável não recebe a de teste por causa de uma falha passageira.
 */
export async function downloadDoApp(a: AppDoSite, buscar: typeof fetch = fetch): Promise<DownloadMac | null> {
  try {
    const r = await buscar(`https://api.github.com/repos/${a.repo}/releases${a.canal === "estavel" ? "/latest" : "?per_page=30"}`, GH);
    if (a.canal !== "estavel") return r.ok ? primeiroAsset(await r.json(), a.re) : null;
    if (!r.ok && r.status !== 404) return null;
    const d = r.ok ? assetDe(await r.json(), a.re) : null;
    if (d !== null) return d;
    const teste = a.semTeste ? null : appDoSite(`${a.slug}-staging`);
    return teste === null ? null : await downloadDoApp(teste, buscar);
  } catch { return null; }
}

/** Busca a release mais nova do canal. Produção: /releases/latest (pre-releases ficam de fora). Staging: a pre-release de
 *  staging mais nova em /releases, ou a estável se não houver. null = GitHub fora ou sem asset. */
export async function downloadMac(buscar: typeof fetch = fetch, canal: CanalSite = "producao"): Promise<DownloadMac | null> {
  if (canal === "staging") {
    try {
      const r = await buscar(`https://api.github.com/repos/${REPO}/releases?per_page=30`, GH);
      const d = r.ok ? escolherStaging(await r.json()) : null;
      if (d !== null) return d;
    } catch { /* cai na estável */ }
  }
  try {
    const r = await buscar(`https://api.github.com/repos/${REPO}/releases/latest`, GH);
    if (!r.ok) return null;
    return escolherAsset(await r.json());
  } catch { return null; }
}

/**
 * O instalador do Windows (x64) do meu-bot-staging: `meu-bot-staging-<v>-staging.<n>-x64-setup.exe`, publicado pela
 * release de staging (scripts/release.mjs) ao lado do .zip do Mac. É o padrão de `escolherWindows`; o do estável é o
 * `windows` do app `meu-bot` (APPS_DO_SITE). Os dois ainda sem a assinatura da Microsoft.
 */
const WINDOWS_RE = /^meu-bot-staging-(\d+\.\d+\.\d+-staging\.\d+)-x64-setup\.exe$/;
/** Numa resposta de /releases (mais nova primeiro), o instalador Windows da primeira release que o tiver; rascunho fica fora. */
export function escolherWindows(releases: unknown, re: RegExp = WINDOWS_RE): DownloadMac | null {
  if (!Array.isArray(releases)) return null;
  for (const r of maisNovasPrimeiro(releases)) {
    if (r === null || typeof r !== "object" || (r as { draft?: unknown }).draft === true) continue;
    const { assets, published_at } = r as { assets?: unknown; published_at?: unknown };
    if (!Array.isArray(assets)) continue;
    for (const a of assets) {
      if (a === null || typeof a !== "object") continue;
      const x = a as { name?: unknown; browser_download_url?: unknown; size?: unknown; digest?: unknown };
      if (typeof x.name !== "string" || typeof x.browser_download_url !== "string") continue;
      const m = re.exec(x.name);
      if (m === null) continue;
      // O GitHub informa o hash do arquivo em `digest` ("sha256:<64 hex>"): a página o mostra para a pessoa conferir o download.
      const hash = typeof x.digest === "string" ? /^sha256:([0-9a-f]{64})$/.exec(x.digest)?.[1] : undefined;
      return { versao: m[1]!, url: x.browser_download_url, tamanho: typeof x.size === "number" ? x.size : 0, publicadoEm: typeof published_at === "string" ? published_at : "", nome: x.name, ...(hash === undefined ? {} : { sha256: hash }) };
    }
  }
  return null;
}
/**
 * O instalador Windows mais novo do site: na produção, o do meu-bot estável (`/download/windows`, desde 9 dez 2026);
 * no staging, o do meu-bot-staging. null = GitHub fora, ou nenhuma release do canal o trouxe ainda.
 */
export async function downloadWindows(buscar: typeof fetch = fetch, canal: CanalSite = "staging"): Promise<DownloadMac | null> {
  return downloadWindowsDoApp(appDoSite(canal === "producao" ? "meu-bot" : "meu-bot-staging")!, buscar);
}

/**
 * O app de onde sai o instalador do Windows oferecido na página de `a`: o próprio app, quando a release dele traz o
 * instalador. Um estável sem Windows oferece o do app de teste (`<nome>-staging`), menos o `semTeste`. null = sem Windows.
 */
export function appDoWindows(a: AppDoSite): AppDoSite | null {
  if (a.windows !== null) return a;
  const teste = a.canal === "estavel" && !a.semTeste ? appDoSite(`${a.slug}-staging`) : null;
  return teste !== null && teste.windows !== null ? teste : null;
}
/** O instalador do Windows mais novo oferecido na página de um app. null = app sem Windows, GitHub fora ou nenhuma release o trouxe ainda. */
export async function downloadWindowsDoApp(a: AppDoSite, buscar: typeof fetch = fetch): Promise<DownloadMac | null> {
  const w = appDoWindows(a);
  if (w === null || w.windows === null) return null;
  try {
    if (w.canal === "estavel") {
      // O estável lê a release estável mais nova (/releases/latest), como o Mac. GitHub fora: null, sem trocar de arquivo.
      const r = await buscar(`https://api.github.com/repos/${w.repo}/releases/latest`, GH);
      if (!r.ok && r.status !== 404) return null;
      const d = r.ok ? escolherWindows([await r.json()], w.windows) : null;
      if (d !== null) return d;
      // A pessoa nunca fica sem arquivo (pedido do dono, 10 dez 2026): a estável mais nova saiu sem o Windows, ou ainda não
      // há estável; vale a anterior que o tem e, sem nenhuma, o instalador do app de teste, como era antes. O `semTeste`
      // (o compartilhado) nunca cai no de teste. A lista vem mais nova primeiro; o nome do estável não casa com o de teste.
      const l = await buscar(`https://api.github.com/repos/${w.repo}/releases?per_page=100`, GH);
      if (!l.ok) return null;
      const lista: unknown = await l.json();
      const anterior = escolherWindows(lista, w.windows);
      if (anterior !== null) return anterior;
      const teste = w.semTeste ? null : appDoSite(`${w.slug}-staging`);
      return teste === null || teste.windows === null || teste.repo !== w.repo ? null : escolherWindows(lista, teste.windows);
    }
    const r = await buscar(`https://api.github.com/repos/${w.repo}/releases?per_page=30`, GH);
    return r.ok ? escolherWindows(await r.json(), w.windows) : null;
  } catch { return null; }
}
