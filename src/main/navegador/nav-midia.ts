/**
 * Botão ⬇ do Navegador: o que cada aba carregou de vídeo e áudio, e o download para a pasta Downloads deste Mac.
 * O main vê as respostas da sessão da máquina (`webRequest.onResponseStarted`, só leitura), guarda por aba o que
 * `nav-midia-core` reconhece e avisa a janela (`browser:midia`). O download sai pela mesma sessão da aba (os cookies
 * dela e o Referer que a página mandou), então vale o que a pessoa já consegue assistir: nada de DRM, nada ao vivo.
 *
 * Transmissão HLS sai em .ts (ou em vídeo e áudio separados, quando o site entrega assim). Com o ffmpeg instalado no
 * Mac, o app junta e converte para .mp4 sem recodificar; sem ele, fica o que veio e a nota na lista diz o que fazer.
 */
import { app, shell } from "electron";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { log } from "../maquina/tunnel";
import type { NavMidia, NavMidiaBaixa, RespostaDaAba } from "../../shared/ipc";
import { abaDoNavegador, buscarPelaSessao, inscreverGanchos } from "./nav-ganchos";
import { bytesLegiveis, classificar, detalheHls, nomeDoArquivo, nomeLivre, type MidiaVista } from "./nav-midia-core";
import { ErroMidia, baixarArquivo, baixarHls, resumirHls, type Buscar, type ResumoHls } from "./nav-midia-baixar-core";

/** O aviso às janelas da máquina (o browser.ts é quem sabe quais são). */
export type PublicarMidia = (host: string, wcId: number, itens: NavMidia[]) => void;

interface Item {
  id: string;
  vista: MidiaVista;
  /** A página que pediu a mídia (o `referrer` do pedido), para o download se apresentar igual. */
  pagina: string | null;
  /** Lista HLS já lida (qualidade, duração, recusa); null = ainda não, ou não deu para ler. */
  resumo: ResumoHls | null;
  baixa: NavMidiaBaixa | null;
  cancelar: AbortController | null;
  /** Caminho do arquivo pronto, para "Mostrar no Finder". */
  caminho: string | null;
  /**
   * Nome com que o download começou (sem extensão no HLS). Até lá o nome acompanha o título da aba, que pode chegar
   * depois da mídia; depois fica o do arquivo, mesmo que a aba vá para outra página.
   */
  nome: string | null;
}
interface Aba { host: string; wcId: number; itens: Map<string, Item>; /** Listas que uma mestre já lida aponta: não viram item. */ filhas: Set<string>; aviso: ReturnType<typeof setTimeout> | null }

const abas = new Map<number, Aba>();
let publicar: PublicarMidia = () => { /* até o ligarMidia */ };

/** Página de SPA que troca de vídeo sem navegar acumula: acima disto, sai o item mais antigo que ninguém baixou. */
const MAX_ITENS = 24;
const MAX_BAIXANDO = 2;

const idDe = (chave: string): string => createHash("sha1").update(chave).digest("hex").slice(0, 12);
const hostDe = (url: string): string => { try { return new URL(url).hostname; } catch { return ""; } };
const emCasa = (p: string): string => { const h = os.homedir(); return p.startsWith(h + path.sep) ? `~${p.slice(h.length)}` : p; };

/** Busca pela sessão da máquina (nav-ganchos.ts), em nome da página que pediu a mídia. */
const buscarDe = (host: string, pagina: string | null): Buscar => (url, opc = {}) => buscarPelaSessao(host, url, { ...opc, pagina });

function abaDe(host: string, wcId: number): Aba {
  let a = abas.get(wcId);
  if (a === undefined) { a = { host, wcId, itens: new Map(), filhas: new Set(), aviso: null }; abas.set(wcId, a); }
  return a;
}

/** O nome da linha e do arquivo: o do download que já começou, ou o que o título da aba dá agora. */
const nomeDe = (i: Item, titulo: string): string =>
  i.nome ?? (i.vista.tipo === "hls" ? nomeDoArquivo(titulo, i.vista.url, "mp4").replace(/\.mp4$/, "") : nomeDoArquivo(titulo, i.vista.url, i.vista.ext));

function paraJanela(i: Item, titulo: string): NavMidia {
  const origem = hostDe(i.vista.url);
  if (i.vista.tipo === "hls") {
    const detalhe = [detalheHls(i.resumo?.altura ?? null, i.resumo?.segundos ?? null), origem].filter((x) => x !== "").join(" · ");
    return { id: i.id, tipo: "hls", nome: nomeDe(i, titulo), detalhe, recusa: i.resumo?.recusa ?? null, baixa: i.baixa };
  }
  const detalhe = [i.vista.ext.toUpperCase(), i.vista.bytes === null ? null : bytesLegiveis(i.vista.bytes), origem].filter((x) => x !== null && x !== "").join(" · ");
  return { id: i.id, tipo: "arquivo", nome: nomeDe(i, titulo), detalhe, recusa: null, baixa: i.baixa };
}

function listaDaAba(aba: Aba): NavMidia[] {
  const titulo = abaDoNavegador(aba.host, aba.wcId)?.titulo ?? "";
  return [...aba.itens.values()].map((i) => paraJanela(i, titulo));
}

/** Avisa a janela logo, mas junta as mudanças de um instante (uma página carrega várias respostas de uma vez). */
function avisar(aba: Aba, emMs = 200): void {
  if (aba.aviso !== null) return;
  aba.aviso = setTimeout(() => { aba.aviso = null; if (abas.get(aba.wcId) === aba) publicar(aba.host, aba.wcId, listaDaAba(aba)); }, emMs);
}

/** Lê a lista HLS em segundo plano: a qualidade e a duração para a linha, a recusa (DRM, ao vivo) e as listas filhas. */
function resumir(aba: Aba, item: Item): void {
  void resumirHls(buscarDe(aba.host, item.pagina), item.vista.url, AbortSignal.timeout(20_000)).then((r) => {
    if (abas.get(aba.wcId) !== aba || aba.itens.get(item.id) !== item) return;
    item.resumo = r;
    for (const f of r.filhas) {
      const chave = f.split("#")[0]!;
      aba.filhas.add(chave);
      const filha = aba.itens.get(idDe(chave));
      if (filha !== undefined && filha.baixa === null) aba.itens.delete(filha.id); // a qualidade que o player escolheu já tinha aparecido
    }
    avisar(aba);
  }).catch((e: unknown) => { log(`[navegador ${aba.host}] mídia: não li a lista HLS de ${hostDe(item.vista.url)}: ${e instanceof Error ? e.message : String(e)}`); });
}

function visto(r: RespostaDaAba): void {
  const m = classificar({ url: r.url, status: r.status, recurso: r.tipo, cabecalhos: r.cabecalhos });
  if (m === null) return;
  const aba = abaDe(r.maquina, r.aba);
  if (aba.filhas.has(m.chave)) return;
  const id = idDe(m.chave);
  const ja = aba.itens.get(id);
  if (ja !== undefined) {
    if (ja.vista.bytes === null && m.bytes !== null) { ja.vista = { ...ja.vista, bytes: m.bytes }; avisar(aba); }
    return;
  }
  if (aba.itens.size >= MAX_ITENS) {
    const velho = [...aba.itens.values()].find((i) => i.baixa === null);
    if (velho === undefined) return;
    aba.itens.delete(velho.id);
  }
  const item: Item = { id, vista: m, pagina: r.pagina, resumo: null, baixa: null, cancelar: null, caminho: null, nome: null };
  aba.itens.set(id, item);
  if (m.tipo === "hls") resumir(aba, item);
  avisar(aba);
}

/**
 * Liga a detecção (uma vez, no arranque do Navegador): "media" é o que um <video>/<audio> pede; "xhr" é por onde os
 * players buscam a lista .m3u8. Tudo chega pelos ganchos do Navegador (nav-ganchos.ts), que são os donos do ouvinte
 * da sessão.
 */
export function ligarMidia(p: PublicarMidia): void {
  publicar = p;
  inscreverGanchos("nav-midia", { tipos: ["media", "xhr"], aoResponder: visto, aoNavegar: (a) => { midiaAoNavegar(a.aba); }, aoFechar: (a) => { midiaAoFechar(a.aba); } });
}

/** A aba foi para outra página: some o que era da anterior; o que está baixando (ou já baixou) fica na lista. */
function midiaAoNavegar(wcId: number): void {
  const aba = abas.get(wcId); if (aba === undefined) return;
  aba.filhas.clear();
  for (const i of [...aba.itens.values()]) if (i.baixa === null) aba.itens.delete(i.id);
  avisar(aba, 0);
}

/** A aba fechou: o download dela para (sem a aba não há onde acompanhar) e a lista some. */
function midiaAoFechar(wcId: number): void {
  const aba = abas.get(wcId); if (aba === undefined) return;
  for (const i of aba.itens.values()) i.cancelar?.abort();
  if (aba.aviso !== null) clearTimeout(aba.aviso);
  abas.delete(wcId);
}

export function midiaLista(host: string): Record<number, NavMidia[]> {
  const out: Record<number, NavMidia[]> = {};
  for (const aba of abas.values()) if (aba.host === host && aba.itens.size > 0) out[aba.wcId] = listaDaAba(aba);
  return out;
}

function itemDe(host: string, wcId: number, id: string): { aba: Aba; item: Item } {
  const aba = abas.get(wcId);
  const item = aba !== undefined && aba.host === host ? aba.itens.get(id) : undefined;
  if (aba === undefined || item === undefined) throw new Error("essa mídia não está mais na lista (a página mudou?)");
  return { aba, item };
}

/* ---------- ffmpeg (opcional): juntar vídeo e áudio e converter .ts para .mp4, sem recodificar ---------- */

function acharFfmpeg(): string | null {
  const pastas = ["/opt/homebrew/bin", "/usr/local/bin", ...(process.env["PATH"] ?? "").split(path.delimiter)];
  const nome = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  for (const p of pastas) {
    if (p === "") continue;
    const f = path.join(p, nome);
    try { fs.accessSync(f, fs.constants.X_OK); return f; } catch { /* não está aqui */ }
  }
  return null;
}

/**
 * O formato de entrada vai declarado (`-f`), nunca adivinhado pelo conteúdo: um "pedaço" que na verdade fosse uma
 * lista de reprodução faria o ffmpeg abrir os endereços e arquivos que ela citasse.
 */
const FORMATO_FFMPEG: Record<string, string> = { ".ts": "mpegts", ".mp4": "mov", ".m4a": "mov", ".aac": "aac", ".mp3": "mp3" };

function ffmpeg(bin: string, entradas: string[], saida: string, sinal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = ["-hide_banner", "-nostdin", "-loglevel", "error", "-n"];
    for (const e of entradas) {
      const f = FORMATO_FFMPEG[path.extname(e).toLowerCase()];
      if (f === undefined) { reject(new Error(`formato sem conversão: ${path.extname(e)}`)); return; }
      args.push("-f", f, "-i", e);
    }
    args.push("-c", "copy", "-movflags", "+faststart", "-f", "mp4", saida);
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let erro = "";
    p.stderr.on("data", (c: Buffer) => { erro = (erro + c.toString("utf8")).slice(-600); });
    const matar = (): void => { p.kill("SIGKILL"); };
    sinal.addEventListener("abort", matar, { once: true });
    p.on("error", (e) => { sinal.removeEventListener("abort", matar); reject(e); });
    p.on("close", (codigo) => { sinal.removeEventListener("abort", matar); if (codigo === 0) resolve(); else reject(new Error(erro.trim().split("\n").pop() ?? `ffmpeg saiu com ${codigo}`)); });
  });
}

/* ---------- download ---------- */

/** Começa o download; o andamento chega pela lista (`browser:midia`). Recusa com o motivo o que não dá para baixar. */
export function midiaBaixar(host: string, wcId: number, id: string): void {
  const { aba, item } = itemDe(host, wcId, id);
  if (item.resumo?.recusa != null) throw new Error(item.resumo.recusa);
  if (item.baixa !== null && (item.baixa.estado === "baixando" || item.baixa.estado === "juntando")) return;
  let emCurso = 0;
  for (const a of abas.values()) if (a.host === host) for (const i of a.itens.values()) if (i.baixa?.estado === "baixando" || i.baixa?.estado === "juntando") emCurso++;
  if (emCurso >= MAX_BAIXANDO) throw new Error(`já há ${MAX_BAIXANDO} downloads em andamento; espere um terminar`);

  const pasta = app.getPath("downloads");
  fs.mkdirSync(pasta, { recursive: true });
  const existe = (n: string): boolean => fs.existsSync(path.join(pasta, n)) || fs.existsSync(path.join(pasta, `${n}.parcial`));
  const nome = nomeDe(item, abaDoNavegador(host, wcId)?.titulo ?? "");
  const ctrl = new AbortController();
  item.cancelar = ctrl; item.caminho = null; item.nome = nome;
  item.baixa = { estado: "baixando", fracao: item.vista.tipo === "hls" || item.vista.bytes !== null ? 0 : null, recebido: 0, arquivo: null, nota: null, erro: null };
  avisar(aba, 0);
  let ultimo = 0;
  const aoProgresso = (p: { recebido: number; fracao: number | null }): void => {
    if (item.baixa === null) return;
    item.baixa = { ...item.baixa, recebido: p.recebido, fracao: p.fracao };
    const agora = Date.now();
    if (agora - ultimo >= 400) { ultimo = agora; avisar(aba, 0); }
  };
  const buscar = buscarDe(host, item.pagina);
  const pronto = (caminho: string, recebido: number, nota: string | null): void => {
    item.caminho = caminho;
    item.baixa = { estado: "pronto", fracao: 1, recebido, arquivo: emCasa(caminho), nota, erro: null };
    log(`[navegador ${host}] mídia salva: ${emCasa(caminho)} (${bytesLegiveis(recebido)})`);
  };

  void (async () => {
    try {
      if (item.vista.tipo === "arquivo") {
        const alvo = path.join(pasta, nomeLivre(nome, existe));
        const r = await baixarArquivo(buscar, item.vista.url, alvo, { sinal: ctrl.signal, aoProgresso });
        pronto(alvo, r.bytes, null);
        return;
      }
      const livre = (ext: string, sufixo = ""): string => path.join(pasta, nomeLivre(`${nome}${sufixo}.${ext}`, existe));
      const r = await baixarHls(buscar, item.vista.url, livre, { sinal: ctrl.signal, aoProgresso });
      const partes = r.audio === null ? [r.arquivo] : [r.arquivo, r.audio];
      const jaMp4 = r.audio === null && path.extname(r.arquivo) === ".mp4";
      const bin = jaMp4 ? null : acharFfmpeg();
      if (jaMp4) { pronto(r.arquivo, r.bytes, null); return; }
      if (bin === null) {
        pronto(r.arquivo, r.bytes, r.audio === null
          ? "Arquivo .ts: abre no VLC ou no IINA. Com o ffmpeg instalado neste Mac, o app converte para .mp4."
          : `O site entrega o vídeo e o áudio separados: ficaram dois arquivos (o áudio em ${path.basename(r.audio)}). Com o ffmpeg instalado neste Mac, o app junta os dois.`);
        return;
      }
      if (item.baixa !== null) { item.baixa = { ...item.baixa, estado: "juntando", fracao: null }; avisar(aba, 0); }
      const saida = livre("mp4");
      try {
        await ffmpeg(bin, partes, saida, ctrl.signal);
        for (const p of partes) { try { fs.unlinkSync(p); } catch { /* já saiu */ } }
        pronto(saida, r.bytes, null);
      } catch (e) {
        try { fs.unlinkSync(saida); } catch { /* o ffmpeg nem criou */ }
        if (ctrl.signal.aborted) { for (const p of partes) { try { fs.unlinkSync(p); } catch { /* já saiu */ } } throw new ErroMidia("cancelado", "download cancelado"); }
        log(`[navegador ${host}] mídia: o ffmpeg não converteu ${path.basename(r.arquivo)}: ${e instanceof Error ? e.message : String(e)}`);
        pronto(r.arquivo, r.bytes, r.audio === null ? "Não consegui converter para .mp4; ficou o arquivo .ts (abre no VLC ou no IINA)." : `Não consegui juntar o vídeo e o áudio; ficaram dois arquivos (o áudio em ${path.basename(r.audio)}).`);
      }
    } catch (e) {
      const erro = e instanceof ErroMidia ? e : new ErroMidia("rede", e instanceof Error ? e.message : String(e));
      item.baixa = { estado: erro.codigo === "cancelado" ? "cancelado" : "erro", fracao: null, recebido: item.baixa?.recebido ?? 0, arquivo: null, nota: null, erro: erro.codigo === "cancelado" ? null : erro.message };
      if (erro.codigo !== "cancelado") log(`[navegador ${host}] mídia: download de ${hostDe(item.vista.url)} falhou: ${erro.message}`);
    } finally {
      item.cancelar = null;
      if (abas.get(aba.wcId) === aba) avisar(aba, 0);
    }
  })();
}

export function midiaCancelar(host: string, wcId: number, id: string): void {
  itemDe(host, wcId, id).item.cancelar?.abort();
}

/** Mostra no Finder o arquivo que este download gravou (só ele: o caminho nunca vem da janela). */
export function midiaMostrar(host: string, wcId: number, id: string): void {
  const { item } = itemDe(host, wcId, id);
  if (item.caminho === null || !fs.existsSync(item.caminho)) throw new Error("o arquivo não está mais na pasta Downloads");
  shell.showItemInFolder(item.caminho);
}
