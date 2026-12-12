/**
 * Mídia que as páginas do Navegador carregam, reconhecida pela resposta da rede: o arquivo de vídeo ou áudio que o
 * player da página pediu direto, ou a lista de uma transmissão HLS (.m3u8). Daqui sai o que o botão ⬇ da barra
 * mostra e como uma lista HLS é lida (qualidades, pedaços, chave AES-128 do próprio padrão).
 *
 * Fica de fora, de propósito: mídia com DRM (SAMPLE-AES, FairPlay, Widevine, PlayReady), transmissão ao vivo e os
 * pedaços soltos que um player monta na memória (MSE), que sozinhos não são um arquivo.
 *
 * Puro: sem Electron e sem rede; testado em scripts/tests/nav-midia-core.test.mjs.
 */

export type TipoMidia = "arquivo" | "hls";

/** O que o main vê de uma resposta (`webRequest.onResponseStarted`). */
export interface RespostaVista {
  url: string;
  status: number;
  /** `resourceType` do Electron: "media" é o que um <video>/<audio> pediu direto. */
  recurso: string;
  cabecalhos: Record<string, string[] | string | undefined>;
}

export interface MidiaVista {
  /** Identidade para não listar a mesma mídia duas vezes na aba: o endereço sem o fragmento. */
  chave: string;
  tipo: TipoMidia;
  url: string;
  mime: string;
  /** Extensão do arquivo a gravar, sem ponto; numa lista HLS só se sabe ao lê-la ("ts" até lá). */
  ext: string;
  /** Tamanho total, quando o servidor diz; null = desconhecido. */
  bytes: number | null;
}

const EXT_ARQUIVO = new Set(["mp4", "m4v", "webm", "mov", "mkv", "mp3", "m4a", "wav", "ogg", "oga", "ogv", "opus", "aac", "flac"]);
const EXT_POR_MIME: Record<string, string> = {
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "video/x-matroska": "mkv", "video/ogg": "ogv",
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/wav": "wav",
  "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/opus": "opus", "audio/webm": "webm", "audio/flac": "flac",
};
const MIME_HLS = new Set(["application/vnd.apple.mpegurl", "application/x-mpegurl", "audio/mpegurl", "audio/x-mpegurl"]);
/** Som de interface (clique, aviso) também é <audio>: abaixo disto, com o tamanho conhecido, não é o que a pessoa quer guardar. */
export const BYTES_MINIMOS = 100 * 1024;

const cabecalho = (h: RespostaVista["cabecalhos"], nome: string): string => {
  for (const [k, v] of Object.entries(h)) {
    if (k.toLowerCase() !== nome) continue;
    return (Array.isArray(v) ? v[0] : v) ?? "";
  }
  return "";
};

/** Extensão do último pedaço do caminho, em minúsculas e sem ponto ("" sem extensão ou com endereço inválido). */
export function extensaoDaUrl(url: string): string {
  try {
    const fim = new URL(url).pathname.split("/").pop() ?? "";
    const m = /\.([A-Za-z0-9]{2,5})$/.exec(fim);
    return m === null ? "" : m[1]!.toLowerCase();
  } catch { return ""; }
}

/** Tamanho total da mídia: de `Content-Range` numa resposta parcial (o player pede por faixas), senão `Content-Length`. */
export function tamanhoTotal(status: number, h: RespostaVista["cabecalhos"]): number | null {
  if (status === 206) {
    const m = /\/(\d+)\s*$/.exec(cabecalho(h, "content-range"));
    return m === null ? null : Number(m[1]);
  }
  const n = Number.parseInt(cabecalho(h, "content-length"), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Esta resposta é uma mídia que dá para guardar? Lista HLS: pelo tipo ou pela extensão `.m3u8`, venha de onde vier.
 * Arquivo: só o que um <video>/<audio> pediu direto (`recurso` "media"); vídeo que chega por fetch/XHR são os
 * pedaços que o player junta na memória e, um a um, não servem de arquivo.
 */
export function classificar(r: RespostaVista): MidiaVista | null {
  if (!/^https?:\/\//i.test(r.url)) return null;
  if (r.status !== 200 && r.status !== 206) return null;
  const mime = (cabecalho(r.cabecalhos, "content-type").split(";")[0] ?? "").trim().toLowerCase();
  const ext = extensaoDaUrl(r.url);
  const chave = r.url.split("#")[0]!;
  if (MIME_HLS.has(mime) || ext === "m3u8") {
    if (r.status !== 200) return null;
    return { chave, tipo: "hls", url: chave, mime: mime || "application/vnd.apple.mpegurl", ext: "ts", bytes: null };
  }
  if (r.recurso !== "media") return null;
  const ehMidia = mime.startsWith("video/") || mime.startsWith("audio/") || EXT_ARQUIVO.has(ext);
  if (!ehMidia || mime === "video/mp2t") return null;
  const bytes = tamanhoTotal(r.status, r.cabecalhos);
  if (bytes !== null && bytes < BYTES_MINIMOS) return null;
  const extFinal = EXT_ARQUIVO.has(ext) ? ext : EXT_POR_MIME[mime] ?? (mime.startsWith("audio/") ? "mp3" : "mp4");
  return { chave, tipo: "arquivo", url: chave, mime, ext: extFinal, bytes };
}

/* ---------- Referer ---------- */

/**
 * O Referer que o navegador mandaria da página `pagina` para `destino`, pela política padrão do Chromium
 * (strict-origin-when-cross-origin): na mesma origem, o endereço inteiro; para outro site, só a origem; de https para
 * http, nenhum. Não é enfeite: o Electron cancela o pedido cujo Referer fuja dessa política ("invalid referrer").
 */
export function refererPara(destino: string, pagina: string | null): string | null {
  if (pagina === null || pagina === "") return null;
  try {
    const d = new URL(destino), p = new URL(pagina);
    if (p.protocol !== "http:" && p.protocol !== "https:") return null;
    if (p.origin === d.origin) { p.hash = ""; p.username = ""; p.password = ""; return p.toString(); }
    if (p.protocol === "https:" && d.protocol !== "https:") return null;
    return `${p.origin}/`;
  } catch { return null; }
}

/* ---------- nome do arquivo ---------- */

/** Tira o que o sistema de arquivos recusa ou estraga (barras, dois-pontos, controle), aperta espaços e limita o tamanho. */
export function nomeLimpo(s: string): string {
  const t = s.normalize("NFC").replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").replace(/^[. ]+/, "").replace(/[. ]+$/, "");
  return [...t].slice(0, 100).join("").trim();
}

/**
 * Nome do arquivo a gravar. O nome que o endereço já traz vale quando parece nome de gente ("aula-03.mp4"); nome de
 * máquina ("master.m3u8", "videoplayback", um hash) perde para o título da página.
 */
export function nomeDoArquivo(titulo: string, url: string, ext: string): string {
  let daUrl = "";
  try { daUrl = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? ""); } catch { daUrl = ""; }
  const base = nomeLimpo(daUrl.replace(/\.[A-Za-z0-9]{2,5}$/, ""));
  const generico = base.length < 3 || /^(master|index|playlist|manifest|video|audio|media|stream|chunklist|videoplayback|file|download|source|main|prog_index|hls|default)([-_.]?\d+)*$/i.test(base) || /^[0-9a-f-]{16,}$/i.test(base) || !/[A-Za-zÀ-ÿ]{3}/.test(base);
  const escolhido = generico ? nomeLimpo(titulo) || base || "midia" : base;
  return `${escolhido}.${ext}`;
}

/** "nome (2).ext" na primeira posição que `existe` não acusa; `existe` olha também o `.parcial` de um download em curso. */
export function nomeLivre(nome: string, existe: (n: string) => boolean): string {
  if (!existe(nome)) return nome;
  const m = /^(.*?)(\.[A-Za-z0-9]{1,5})?$/.exec(nome)!;
  const base = m[1] ?? nome, ext = m[2] ?? "";
  for (let i = 2; i < 1000; i++) { const n = `${base} (${i})${ext}`; if (!existe(n)) return n; }
  return `${base} (${Date.now()})${ext}`;
}

/* ---------- textos da lista ---------- */

export function bytesLegiveis(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0).replace(".", ",")} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2).replace(".", ",")} GB`;
}

export function duracaoLegivel(segundos: number): string {
  const s = Math.round(segundos);
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60), h = Math.floor(min / 60);
  return h > 0 ? `${h} h ${String(min % 60).padStart(2, "0")} min` : `${min} min`;
}

/* ---------- lista HLS (RFC 8216) ---------- */

export interface VarianteHls { url: string; banda: number; largura: number | null; altura: number | null; /** GROUP-ID do áudio separado, se houver. */ audio: string | null }
/** `url` null = o áudio já vem dentro do vídeo da variante. */
export interface AudioHls { grupo: string; url: string | null; nome: string; lingua: string | null; padrao: boolean }
/** Chave AES-128 do próprio padrão HLS; `iv` em hexadecimal, ou null = o número de sequência do pedaço. */
export interface ChaveHls { url: string; iv: string | null }
export interface FaixaHls { inicio: number; tamanho: number }
export interface MapaHls { url: string; faixa: FaixaHls | null }
export interface SegmentoHls { url: string; segundos: number; seq: number; chave: ChaveHls | null; faixa: FaixaHls | null; mapa: MapaHls | null }
export type PlaylistHls =
  | { tipo: "mestre"; variantes: VarianteHls[]; audios: AudioHls[] }
  | {
    tipo: "midia"; segmentos: SegmentoHls[]; /** Tem #EXT-X-ENDLIST (ou é VOD): a lista está completa. */ fim: boolean; segundos: number;
    /** Proteção que não é a AES-128 do padrão (DRM): o texto diz qual; null = sem. */ protegida: string | null;
  };

/** Atributos de uma tag (`A=1,B="x,y",C=0x1F`): as aspas saem e os nomes ficam em maiúsculas. */
export function atributosHls(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([A-Za-z0-9-]+)=("[^"]*"|[^,]*)/g)) out[m[1]!.toUpperCase()] = m[2]!.replace(/^"|"$/g, "");
  return out;
}

const absoluta = (ref: string, base: string): string | null => {
  try { const u = new URL(ref, base); return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null; } catch { return null; }
};

function faixaDe(valor: string, anterior: FaixaHls | null): FaixaHls | null {
  const m = /^(\d+)(?:@(\d+))?$/.exec(valor.trim());
  if (m === null) return null;
  const tamanho = Number(m[1]);
  const inicio = m[2] !== undefined ? Number(m[2]) : anterior === null ? 0 : anterior.inicio + anterior.tamanho;
  return { inicio, tamanho };
}

/** Lê uma lista HLS. `base` é o endereço de onde ela veio (depois dos redirecionamentos): os relativos saem dele. */
export function lerPlaylist(texto: string, base: string): PlaylistHls {
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  if (linhas[0] !== "#EXTM3U") throw new Error("não é uma lista HLS (falta #EXTM3U)");
  if (linhas.some((l) => l.startsWith("#EXT-X-STREAM-INF"))) {
    const variantes: VarianteHls[] = [], audios: AudioHls[] = [];
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i]!;
      if (l.startsWith("#EXT-X-MEDIA:")) {
        const a = atributosHls(l.slice("#EXT-X-MEDIA:".length));
        if (a["TYPE"] !== "AUDIO" || a["GROUP-ID"] === undefined) continue;
        audios.push({ grupo: a["GROUP-ID"], url: a["URI"] === undefined ? null : absoluta(a["URI"], base), nome: a["NAME"] ?? "", lingua: a["LANGUAGE"] ?? null, padrao: a["DEFAULT"] === "YES" });
      } else if (l.startsWith("#EXT-X-STREAM-INF:")) {
        const a = atributosHls(l.slice("#EXT-X-STREAM-INF:".length));
        const prox = linhas.slice(i + 1).find((x) => !x.startsWith("#"));
        const url = prox === undefined ? null : absoluta(prox, base);
        if (url === null) continue;
        const res = /^(\d+)x(\d+)$/.exec(a["RESOLUTION"] ?? "");
        variantes.push({ url, banda: Number(a["BANDWIDTH"] ?? 0) || 0, largura: res === null ? null : Number(res[1]), altura: res === null ? null : Number(res[2]), audio: a["AUDIO"] ?? null });
      }
    }
    return { tipo: "mestre", variantes, audios };
  }
  const segmentos: SegmentoHls[] = [];
  let seq = 0, fim = false, protegida: string | null = null, segundos = 0;
  let chave: ChaveHls | null = null, mapa: MapaHls | null = null, faixa: FaixaHls | null = null, ultimaFaixa: FaixaHls | null = null, dur = 0;
  for (const l of linhas) {
    if (l.startsWith("#EXT-X-MEDIA-SEQUENCE:")) seq = Number(l.slice(22)) || 0;
    else if (l === "#EXT-X-ENDLIST" || /^#EXT-X-PLAYLIST-TYPE:\s*VOD$/.test(l)) fim = true;
    else if (l.startsWith("#EXTINF:")) dur = Number.parseFloat(l.slice(8)) || 0;
    else if (l.startsWith("#EXT-X-BYTERANGE:")) faixa = faixaDe(l.slice(17), ultimaFaixa);
    else if (l.startsWith("#EXT-X-KEY:")) {
      const a = atributosHls(l.slice(11));
      const metodo = (a["METHOD"] ?? "NONE").toUpperCase(), formato = (a["KEYFORMAT"] ?? "identity").toLowerCase();
      if (metodo === "NONE") chave = null;
      else if (metodo === "AES-128" && formato === "identity" && a["URI"] !== undefined) {
        const url = absoluta(a["URI"], base);
        if (url === null) protegida = "chave fora de http(s)";
        else chave = { url, iv: a["IV"] === undefined ? null : a["IV"].replace(/^0x/i, "").padStart(32, "0").toLowerCase() };
      } else protegida = formato !== "identity" ? `DRM (${formato})` : `DRM (${metodo})`;
    } else if (l.startsWith("#EXT-X-MAP:")) {
      const a = atributosHls(l.slice(11));
      const url = a["URI"] === undefined ? null : absoluta(a["URI"], base);
      mapa = url === null ? null : { url, faixa: a["BYTERANGE"] === undefined ? null : faixaDe(a["BYTERANGE"], null) };
    } else if (!l.startsWith("#")) {
      const url = absoluta(l, base);
      if (url !== null) { segmentos.push({ url, segundos: dur, seq, chave, faixa, mapa }); segundos += dur; }
      if (faixa !== null) ultimaFaixa = faixa;
      seq++; faixa = null; dur = 0;
    }
  }
  return { tipo: "midia", segmentos, fim, segundos, protegida };
}

/** A melhor qualidade: maior altura, e entre iguais a maior banda. */
export function melhorVariante(variantes: VarianteHls[]): VarianteHls | null {
  let melhor: VarianteHls | null = null;
  for (const v of variantes) {
    if (melhor === null || (v.altura ?? 0) > (melhor.altura ?? 0) || ((v.altura ?? 0) === (melhor.altura ?? 0) && v.banda > melhor.banda)) melhor = v;
  }
  return melhor;
}

/** O áudio separado que acompanha a variante (o padrão do grupo, senão o primeiro); null = o áudio já vem no vídeo. */
export function audioDaVariante(v: VarianteHls, audios: AudioHls[]): AudioHls | null {
  if (v.audio === null) return null;
  const grupo = audios.filter((a) => a.grupo === v.audio && a.url !== null);
  return grupo.find((a) => a.padrao) ?? grupo[0] ?? null;
}

/** Vetor de inicialização de um pedaço AES-128: o da lista, ou o número de sequência em 16 bytes (big-endian). */
export function ivDoSegmento(s: Pick<SegmentoHls, "seq" | "chave">): Uint8Array {
  const iv = new Uint8Array(16);
  if (s.chave !== null && s.chave.iv !== null && /^[0-9a-f]{32}$/.test(s.chave.iv)) {
    for (let i = 0; i < 16; i++) iv[i] = Number.parseInt(s.chave.iv.slice(i * 2, i * 2 + 2), 16);
    return iv;
  }
  let n = s.seq;
  for (let i = 15; i >= 0 && n > 0; i--) { iv[i] = n % 256; n = Math.floor(n / 256); }
  return iv;
}

/** Extensão do que sai ao juntar os pedaços: fMP4 (tem mapa) vira .mp4; MPEG-TS, .ts; áudio puro, a do próprio pedaço. */
export function extensaoHls(segmentos: SegmentoHls[]): string {
  const s = segmentos[0];
  if (s === undefined) return "ts";
  if (s.mapa !== null) return "mp4";
  const e = extensaoDaUrl(s.url);
  return e === "aac" || e === "mp3" || e === "m4a" ? e : "ts";
}

/** Linha de detalhe de uma lista HLS lida: "HLS · 1080p · 12 min". */
export function detalheHls(altura: number | null, segundos: number | null): string {
  return ["HLS", altura !== null && altura > 0 ? `${altura}p` : null, segundos !== null && segundos > 0 ? duracaoLegivel(segundos) : null].filter((x) => x !== null).join(" · ");
}
