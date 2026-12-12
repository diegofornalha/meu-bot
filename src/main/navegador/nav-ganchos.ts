/**
 * Ganchos do Navegador: por onde o resto do app acompanha as abas sem pôr a mão na sessão. Um dono só para cada
 * coisa que o Electron só deixa ter uma: o ouvinte de `webRequest.onResponseStarted` de cada sessão é registrado
 * aqui (só leitura, e só enquanto alguém está inscrito) e repartido entre os inscritos. Também saem daqui o aviso de
 * que a aba navegou ou fechou, a aba pelo id e a busca pela sessão da máquina (cookies dela, Referer dentro da regra).
 *
 * Quem se inscreve: os recursos ligados (src/main/recursos/recursos.ts, um dono por recurso) e o ⬇ embutido
 * (nav-midia.ts). A parte pura (Referer, união dos tipos) está em nav-ganchos-core.ts.
 */
import { net, type Session, type WebContents } from "electron";
import type { AbaDoNavegador, IdDaAba, OpcoesDeBusca, RespostaDaAba, RespostaDeBusca, TipoDeResposta } from "../../shared/ipc";
import { log } from "../maquina/tunnel";
import { cabecalhosSimples, refererPara, uniaoDosTipos } from "./nav-ganchos-core";

/** O que um dono acompanha. Trocar a inscrição de um dono é inscrever de novo; `soltarGanchos` tira tudo dele. */
export interface Inscricao {
  /** Os tipos de resposta que interessam (vazio = não acompanha respostas). */
  tipos: readonly TipoDeResposta[];
  aoResponder?: (r: RespostaDaAba) => void;
  aoNavegar?: (aba: IdDaAba) => void;
  aoFechar?: (aba: IdDaAba) => void;
}

interface Sessao {
  ses: Session;
  /** A aba de página viva desta máquina pelo id, ou null (o browser.ts é o dono da lista de abas). */
  aba: (wcId: number) => WebContents | null;
  /** Os tipos que o ouvinte registrado cobre agora ("" = nenhum ouvinte). */
  escuta: string;
}

const sessoes = new Map<string, Sessao>();
const inscritos = new Map<string, Inscricao>();

const ESPERA_RESPOSTA_MS = 30_000;
const ESPERA_DADOS_MS = 60_000;
const motivo = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function entregar(host: string, s: Sessao, d: Electron.OnResponseStartedListenerDetails): void {
  if (d.webContentsId === undefined || (d.resourceType !== "media" && d.resourceType !== "xhr")) return;
  const wc = s.aba(d.webContentsId);
  if (wc === null || wc.getURL().startsWith("chrome-extension:")) return; // só abas de página (o popup de extensão também é webview)
  const r: RespostaDaAba = { maquina: host, aba: d.webContentsId, url: d.url, status: d.statusCode, tipo: d.resourceType, cabecalhos: d.responseHeaders ?? {}, pagina: d.referrer !== "" ? d.referrer : wc.getURL() };
  for (const [dono, i] of inscritos) {
    if (i.aoResponder === undefined || !i.tipos.includes(r.tipo)) continue;
    try { i.aoResponder(r); } catch (e) { log(`[navegador ${host}] gancho de ${dono}: ${motivo(e)}`); }
  }
}

/** Põe o ouvinte da sessão de acordo com os inscritos: registra, troca os tipos ou tira. Só mexe quando muda. */
function escutar(host: string, s: Sessao): void {
  const tipos = uniaoDosTipos([...inscritos.values()].map((i) => (i.aoResponder === undefined ? [] : i.tipos)));
  const chave = tipos.join(",");
  if (chave === s.escuta) return;
  s.escuta = chave;
  if (tipos.length === 0) { s.ses.webRequest.onResponseStarted(null); return; }
  s.ses.webRequest.onResponseStarted({ urls: ["http://*/*", "https://*/*"], types: tipos }, (det) => { entregar(host, s, det); });
}

/** A sessão do Navegador de uma máquina passa a ter ganchos (uma vez por sessão; chamado por `prepareSession`). */
export function ganchosDaSessao(ses: Session, host: string, aba: (wcId: number) => WebContents | null): void {
  const s: Sessao = { ses, aba, escuta: "" };
  sessoes.set(host, s);
  escutar(host, s);
}

/** Inscreve (ou troca a inscrição de) um dono. Vale para as sessões já abertas e para as que abrirem depois. */
export function inscreverGanchos(dono: string, i: Inscricao): void {
  inscritos.set(dono, i);
  for (const [host, s] of sessoes) escutar(host, s);
}

/** Tira tudo o que o dono acompanhava; sem mais ninguém inscrito, a sessão fica sem ouvinte. */
export function soltarGanchos(dono: string): void {
  if (!inscritos.delete(dono)) return;
  for (const [host, s] of sessoes) escutar(host, s);
}

function avisar(qual: "aoNavegar" | "aoFechar", aba: IdDaAba): void {
  for (const [dono, i] of inscritos) {
    const f = i[qual];
    if (f === undefined) continue;
    try { f(aba); } catch (e) { log(`[navegador ${aba.maquina}] gancho de ${dono}: ${motivo(e)}`); }
  }
}
/** O browser.ts avisa: a aba foi para outra página. */
export function ganchoAoNavegar(host: string, wcId: number): void { avisar("aoNavegar", { maquina: host, aba: wcId }); }
/** O browser.ts avisa: a aba fechou. */
export function ganchoAoFechar(host: string, wcId: number): void { avisar("aoFechar", { maquina: host, aba: wcId }); }

/** A aba de página agora (endereço e título), ou null se não existe mais. */
export function abaDoNavegador(host: string, wcId: number): AbaDoNavegador | null {
  const wc = sessoes.get(host)?.aba(wcId) ?? null;
  return wc === null ? null : { url: wc.getURL(), titulo: wc.getTitle() };
}

/**
 * Busca pela sessão do Navegador da máquina: os cookies dela, o Referer que o navegador mandaria da `pagina` e um
 * relógio para servidor que emudece (30 s sem resposta, 60 s sem dados). O corpo sai aos pedaços; quem lê até o fim,
 * ou para de ler, solta o pedido.
 */
export function buscarPelaSessao(host: string, url: string, opc: OpcoesDeBusca = {}): Promise<RespostaDeBusca> {
  return new Promise<RespostaDeBusca>((resolve, reject) => {
    const s = sessoes.get(host);
    if (s === undefined) { reject(new Error("o Navegador desta máquina não está aberto")); return; }
    let protocolo = "";
    try { protocolo = new URL(url).protocol; } catch { /* cai na recusa abaixo */ }
    if (protocolo !== "http:" && protocolo !== "https:") { reject(new Error("só endereços http(s)")); return; }
    if (opc.sinal?.aborted === true) { reject(new Error("cancelado")); return; }
    const req = net.request({ session: s.ses, url, useSessionCookies: true, redirect: "follow" });
    const ref = refererPara(url, opc.pagina ?? null);
    if (ref !== null) req.setHeader("Referer", ref);
    for (const [k, v] of Object.entries(opc.cabecalhos ?? {})) req.setHeader(k, v);
    let final = url, mudo = false;
    // Parar antes da resposta não gera "error" no pedido: a promessa é rejeitada aqui, com o motivo, antes de abortar
    // (depois de resolvida, rejeitar não faz nada; aí quem fala é o laço do corpo).
    const parar = (porque: string): void => { reject(new Error(porque)); try { req.abort(); } catch { /* já terminou */ } };
    const cancelar = (): void => { parar("cancelado"); };
    let relogio = setTimeout(() => { mudo = true; parar("o servidor não respondeu"); }, ESPERA_RESPOSTA_MS);
    const soltar = (): void => { clearTimeout(relogio); opc.sinal?.removeEventListener("abort", cancelar); };
    opc.sinal?.addEventListener("abort", cancelar, { once: true });
    req.on("redirect", (_status, _metodo, nova) => { final = nova; });
    req.on("error", (e) => { soltar(); reject(e); });
    req.on("response", (res) => {
      const bater = (): void => { clearTimeout(relogio); relogio = setTimeout(() => { mudo = true; parar("o servidor parou de responder"); }, ESPERA_DADOS_MS); };
      bater();
      // A resposta do `net` é um Readable do Node: lida em laço, sem ouvinte de "data" (que a poria em modo corrente).
      const corpo = (async function* (): AsyncGenerator<Uint8Array> {
        try { for await (const pedaco of res as unknown as AsyncIterable<Buffer>) { bater(); yield pedaco; } }
        catch (e) { throw mudo ? new Error("o servidor parou de responder") : e; }
        finally { soltar(); cancelar(); }
      })();
      resolve({ status: res.statusCode, url: final, cabecalhos: cabecalhosSimples(res.headers), corpo });
    });
    req.end();
  });
}
