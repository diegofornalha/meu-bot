/**
 * Download da mídia do Navegador: um arquivo direto, ou uma transmissão HLS juntada pedaço a pedaço. Quem busca na
 * rede vem de fora (`Buscar`): no app é a sessão da aba (os mesmos cookies e o mesmo Referer da página); nos testes,
 * um servidor local. Aqui ficam a gravação (num `.parcial`, que só vira o arquivo no fim), o limite de tamanho, o
 * cancelamento e as recusas com motivo: DRM e transmissão ao vivo não são baixados.
 *
 * Sem Electron: testado em scripts/tests/nav-midia-baixar-core.test.mjs.
 */
import { createDecipheriv } from "node:crypto";
import fs from "node:fs";
import { audioDaVariante, extensaoHls, ivDoSegmento, lerPlaylist, melhorVariante, type FaixaHls, type MapaHls, type PlaylistHls, type SegmentoHls } from "./nav-midia-core";

export interface Resposta {
  status: number;
  /** Endereço final, depois dos redirecionamentos (os relativos de uma lista HLS saem dele). */
  url: string;
  /** Nomes em minúsculas. */
  cabecalhos: Record<string, string>;
  corpo: AsyncIterable<Uint8Array>;
}
export type Buscar = (url: string, opc?: { cabecalhos?: Record<string, string>; sinal?: AbortSignal }) => Promise<Resposta>;

export type CodigoErroMidia = "cancelado" | "drm" | "ao-vivo" | "recusado" | "limite" | "rede" | "vazio";
/** Erro com motivo para a pessoa: a mensagem já está em pt-BR e vai para a lista como está. */
export class ErroMidia extends Error {
  constructor(readonly codigo: CodigoErroMidia, mensagem: string) { super(mensagem); this.name = "ErroMidia"; }
}

/** Um vídeo longo cabe; um engano não enche o disco. */
export const LIMITE_BYTES = 4 * 1024 * 1024 * 1024;
const LIMITE_LISTA = 5 * 1024 * 1024;
const LIMITE_SEGMENTOS = 20_000;
const EM_PARALELO = 4;
const TENTATIVAS = 3;

export interface Progresso {
  recebido: number;
  /** 0 a 1; null = o servidor não disse o tamanho. */
  fracao: number | null;
}
export interface OpcoesBaixar {
  sinal?: AbortSignal;
  limite?: number;
  aoProgresso?: (p: Progresso) => void;
}

const cancelado = (sinal: AbortSignal | undefined): void => { if (sinal?.aborted === true) throw new ErroMidia("cancelado", "download cancelado"); };

function recusa(status: number): ErroMidia {
  if (status === 401 || status === 403) return new ErroMidia("recusado", `o site recusou o download (${status}): o endereço pode ter expirado; recarregue a página e tente de novo`);
  if (status === 404 || status === 410) return new ErroMidia("recusado", `o arquivo não está mais no endereço (${status}); recarregue a página e tente de novo`);
  return new ErroMidia("rede", `o servidor respondeu ${status}`);
}

const comoErro = (e: unknown, sinal: AbortSignal | undefined): ErroMidia => {
  if (e instanceof ErroMidia) return e;
  if (sinal?.aborted === true) return new ErroMidia("cancelado", "download cancelado");
  return new ErroMidia("rede", `falha de rede: ${e instanceof Error ? e.message : String(e)}`);
};

/** Tira o `.parcial` que sobrou de um download que não terminou. */
function apagar(caminho: string): void { try { fs.unlinkSync(caminho); } catch { /* nem chegou a existir */ } }

async function escrever(fd: fs.promises.FileHandle, dados: Uint8Array): Promise<void> {
  let feito = 0;
  while (feito < dados.length) { const { bytesWritten } = await fd.write(dados, feito, dados.length - feito); feito += bytesWritten; }
}

/**
 * Baixa um arquivo direto para `alvo` (que não pode existir). Grava em `alvo.parcial` e renomeia no fim; em erro ou
 * cancelamento o pedaço é apagado.
 */
export async function baixarArquivo(buscar: Buscar, url: string, alvo: string, opc: OpcoesBaixar = {}): Promise<{ bytes: number }> {
  const limite = opc.limite ?? LIMITE_BYTES, tmp = `${alvo}.parcial`;
  if (fs.existsSync(alvo)) throw new ErroMidia("recusado", "já existe um arquivo com esse nome");
  let fd: fs.promises.FileHandle | null = null;
  try {
    cancelado(opc.sinal);
    const r = await buscar(url, opc.sinal === undefined ? {} : { sinal: opc.sinal });
    if (r.status !== 200) throw recusa(r.status);
    const total = Number.parseInt(r.cabecalhos["content-length"] ?? "", 10);
    const sabe = Number.isFinite(total) && total > 0;
    if (sabe && total > limite) throw new ErroMidia("limite", `o arquivo tem ${Math.round(total / 1e6)} MB, acima do limite do app`);
    fd = await fs.promises.open(tmp, "wx");
    let recebido = 0;
    for await (const pedaco of r.corpo) {
      cancelado(opc.sinal);
      recebido += pedaco.length;
      if (recebido > limite) throw new ErroMidia("limite", "o arquivo passou do limite de tamanho do app");
      await escrever(fd, pedaco);
      opc.aoProgresso?.({ recebido, fracao: sabe ? Math.min(1, recebido / total) : null });
    }
    cancelado(opc.sinal);
    await fd.close(); fd = null;
    if (recebido === 0) throw new ErroMidia("vazio", "o servidor não mandou nada");
    fs.renameSync(tmp, alvo);
    return { bytes: recebido };
  } catch (e) {
    if (fd !== null) await fd.close().catch(() => undefined);
    apagar(tmp);
    throw comoErro(e, opc.sinal);
  }
}

/** Corpo inteiro na memória, com teto: para a lista HLS, a chave e cada pedaço (poucos MB). */
async function corpoInteiro(r: Resposta, teto: number, sinal: AbortSignal | undefined): Promise<Buffer> {
  const partes: Uint8Array[] = []; let n = 0;
  for await (const p of r.corpo) {
    cancelado(sinal);
    n += p.length;
    if (n > teto) throw new ErroMidia("limite", "resposta maior do que o esperado");
    partes.push(p);
  }
  return Buffer.concat(partes);
}

async function buscarTudo(buscar: Buscar, url: string, teto: number, sinal: AbortSignal | undefined, faixa: FaixaHls | null = null): Promise<{ dados: Buffer; url: string }> {
  let ultimo: unknown = null;
  for (let t = 0; t < TENTATIVAS; t++) {
    cancelado(sinal);
    try {
      const cabecalhos = faixa === null ? undefined : { range: `bytes=${faixa.inicio}-${faixa.inicio + faixa.tamanho - 1}` };
      const r = await buscar(url, { ...(cabecalhos === undefined ? {} : { cabecalhos }), ...(sinal === undefined ? {} : { sinal }) });
      if (r.status !== 200 && r.status !== 206) {
        const erro = recusa(r.status);
        if (r.status < 500) throw erro; // 4xx não melhora repetindo
        ultimo = erro; continue;
      }
      let dados = await corpoInteiro(r, teto, sinal);
      // Pediu uma faixa e o servidor mandou o arquivo inteiro (200): recorta aqui.
      if (faixa !== null && r.status === 200) dados = dados.subarray(faixa.inicio, faixa.inicio + faixa.tamanho);
      return { dados, url: r.url };
    } catch (e) {
      const erro = comoErro(e, sinal);
      if (erro.codigo !== "rede") throw erro;
      ultimo = erro;
    }
  }
  throw comoErro(ultimo, sinal);
}

/** Lê uma lista HLS pela rede. */
export async function buscarPlaylist(buscar: Buscar, url: string, sinal?: AbortSignal): Promise<PlaylistHls> {
  const { dados, url: final } = await buscarTudo(buscar, url, LIMITE_LISTA, sinal);
  try { return lerPlaylist(dados.toString("utf8"), final); }
  catch (e) { throw new ErroMidia("recusado", e instanceof Error ? e.message : String(e)); }
}

/** O que uma transmissão oferece, lido sem baixar nada: a melhor qualidade, a duração e por que não dá (DRM, ao vivo). */
export interface ResumoHls { altura: number | null; segundos: number | null; audioSeparado: boolean; recusa: string | null; /** Listas que a mestre aponta: não aparecem como mídia à parte. */ filhas: string[] }
export const RECUSA_DRM = "protegido por DRM: o app não baixa";
export const RECUSA_AO_VIVO = "transmissão ao vivo: só dá para baixar o que já terminou";

function recusaDaLista(p: Extract<PlaylistHls, { tipo: "midia" }>): string | null {
  if (p.protegida !== null) return RECUSA_DRM;
  if (!p.fim) return RECUSA_AO_VIVO;
  if (p.segmentos.length === 0) return "a lista não tem nenhum pedaço";
  if (p.segmentos.length > LIMITE_SEGMENTOS) return "transmissão longa demais para o app";
  return null;
}

export async function resumirHls(buscar: Buscar, url: string, sinal?: AbortSignal): Promise<ResumoHls> {
  const p = await buscarPlaylist(buscar, url, sinal);
  if (p.tipo === "midia") return { altura: null, segundos: p.segundos, audioSeparado: false, recusa: recusaDaLista(p), filhas: [] };
  const v = melhorVariante(p.variantes);
  if (v === null) return { altura: null, segundos: null, audioSeparado: false, recusa: "a lista não tem nenhuma qualidade", filhas: [] };
  const filhas = [...p.variantes.map((x) => x.url), ...p.audios.flatMap((a) => (a.url === null ? [] : [a.url]))];
  const m = await buscarPlaylist(buscar, v.url, sinal);
  if (m.tipo !== "midia") return { altura: v.altura, segundos: null, audioSeparado: false, recusa: "lista HLS dentro de lista: formato não suportado", filhas };
  return { altura: v.altura, segundos: m.segundos, audioSeparado: audioDaVariante(v, p.audios) !== null, recusa: recusaDaLista(m), filhas };
}

/** Junta os pedaços de uma lista de mídia em `alvo`, na ordem, alguns de cada vez; decifra AES-128 quando a lista manda. */
async function juntar(buscar: Buscar, lista: Extract<PlaylistHls, { tipo: "midia" }>, alvo: string, opc: OpcoesBaixar, conta: { recebido: number; feitos: number; total: number }): Promise<void> {
  const limite = opc.limite ?? LIMITE_BYTES, tmp = `${alvo}.parcial`;
  const chaves = new Map<string, Promise<Buffer>>();
  const chaveDe = (url: string): Promise<Buffer> => {
    let c = chaves.get(url);
    if (c === undefined) {
      c = buscarTudo(buscar, url, 1024, opc.sinal).then(({ dados }) => { if (dados.length !== 16) throw new ErroMidia("recusado", "a chave da transmissão não tem o tamanho do padrão HLS"); return dados; });
      chaves.set(url, c);
    }
    return c;
  };
  const pedaco = async (s: SegmentoHls): Promise<Buffer> => {
    const { dados } = await buscarTudo(buscar, s.url, 512 * 1024 * 1024, opc.sinal, s.faixa);
    if (s.chave === null) return dados;
    const d = createDecipheriv("aes-128-cbc", await chaveDe(s.chave.url), ivDoSegmento(s));
    try { return Buffer.concat([d.update(dados), d.final()]); }
    catch { throw new ErroMidia("recusado", "não consegui decifrar um pedaço da transmissão"); }
  };
  const fd = await fs.promises.open(tmp, "wx");
  try {
    let mapaEscrito: MapaHls | null = null;
    for (let i = 0; i < lista.segmentos.length; i += EM_PARALELO) {
      cancelado(opc.sinal);
      const lote = lista.segmentos.slice(i, i + EM_PARALELO);
      const prontos = await Promise.all(lote.map(pedaco));
      for (let k = 0; k < lote.length; k++) {
        const s = lote[k]!, dados = prontos[k]!;
        // fMP4: o cabeçalho (mapa) vem antes do primeiro pedaço que o usa, e de novo quando a lista troca de mapa.
        if (s.mapa !== null && (mapaEscrito === null || mapaEscrito.url !== s.mapa.url || mapaEscrito.faixa?.inicio !== s.mapa.faixa?.inicio)) {
          const m = await buscarTudo(buscar, s.mapa.url, 64 * 1024 * 1024, opc.sinal, s.mapa.faixa);
          await escrever(fd, m.dados); conta.recebido += m.dados.length; mapaEscrito = s.mapa;
        }
        await escrever(fd, dados);
        conta.recebido += dados.length; conta.feitos++;
        if (conta.recebido > limite) throw new ErroMidia("limite", "a transmissão passou do limite de tamanho do app");
      }
      opc.aoProgresso?.({ recebido: conta.recebido, fracao: conta.total > 0 ? Math.min(1, conta.feitos / conta.total) : null });
    }
    await fd.close();
    fs.renameSync(tmp, alvo);
  } catch (e) {
    await fd.close().catch(() => undefined);
    apagar(tmp);
    throw e;
  }
}

export interface ResultadoHls {
  /** Vídeo (com o áudio dentro, quando a transmissão não o separa). */
  arquivo: string;
  /** Faixa de áudio que a transmissão entrega separada; null = não há. Quem chama junta as duas (ffmpeg) ou avisa. */
  audio: string | null;
  bytes: number;
}

/**
 * Baixa uma transmissão HLS: da lista mestre escolhe a melhor qualidade. `alvoSemExt` é o caminho sem a extensão, que
 * só se conhece ao ler a lista (.ts, .mp4…); `livre` devolve um caminho que ainda não existe para a extensão dada.
 */
export async function baixarHls(buscar: Buscar, url: string, livre: (ext: string, sufixo?: string) => string, opc: OpcoesBaixar = {}): Promise<ResultadoHls> {
  const feitos: string[] = [];
  try {
    let video = await buscarPlaylist(buscar, url, opc.sinal);
    let audio: Extract<PlaylistHls, { tipo: "midia" }> | null = null;
    if (video.tipo === "mestre") {
      const v = melhorVariante(video.variantes);
      if (v === null) throw new ErroMidia("vazio", "a lista não tem nenhuma qualidade");
      const a = audioDaVariante(v, video.audios);
      const lida = await buscarPlaylist(buscar, v.url, opc.sinal);
      if (a !== null && a.url !== null) { const la = await buscarPlaylist(buscar, a.url, opc.sinal); if (la.tipo === "midia") audio = la; }
      video = lida;
    }
    if (video.tipo !== "midia") throw new ErroMidia("recusado", "lista HLS dentro de lista: formato não suportado");
    for (const l of audio === null ? [video] : [video, audio]) {
      const r = recusaDaLista(l);
      if (r !== null) throw new ErroMidia(l.protegida !== null ? "drm" : !l.fim ? "ao-vivo" : "vazio", r);
    }
    const conta = { recebido: 0, feitos: 0, total: video.segmentos.length + (audio?.segmentos.length ?? 0) };
    const arquivo = livre(extensaoHls(video.segmentos));
    await juntar(buscar, video, arquivo, opc, conta); feitos.push(arquivo);
    let arquivoAudio: string | null = null;
    if (audio !== null) {
      const e = extensaoHls(audio.segmentos);
      arquivoAudio = livre(e === "mp4" ? "m4a" : e, " (áudio)");
      await juntar(buscar, audio, arquivoAudio, opc, conta); feitos.push(arquivoAudio);
    }
    return { arquivo, audio: arquivoAudio, bytes: conta.recebido };
  } catch (e) {
    for (const f of feitos) apagar(f);
    throw comoErro(e, opc.sinal);
  }
}
