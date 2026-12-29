/**
 * A sala de um computador (Durable Object, uma por conta e device): o app fica conectado nela e os navegadores chegam
 * a ele por aqui. Usa a hibernação do WebSocket: conexão parada não mantém o objeto ligado nem é cobrada por tempo.
 * Só guarda os passes já usados (até vencerem) e quando cada app foi visto; das mensagens, nada.
 */
import type { Env } from "../tipos.js";
import { acessoLiberado } from "./acesso.js";
import { CONFERIR_MS, Contador, FECHOU, NAVEGADORES_MAX, NAVEGADOR_MAX_MS, PACOTE_MAX, PACOTES_POR_MIN, PROTOCOLO, doComputador, doNavegador, type AppNaSala, type Papel, type Passe } from "./remoto-core.js";

interface Ponta { id: string; papel: Papel; app: string; conta: string; device: string; desde: number }
/** O passe já conferido, da rota para a sala. A sala não tem endereço público: só o Worker a chama. */
export const CABECALHO_PASSE = "x-remoto-passe";

export class SalaRemota {
  readonly #contadores = new Map<string, Contador>();
  constructor(private readonly state: DurableObjectState, private readonly env: Env) {
    // O "ping" das pontas é respondido sem acordar o objeto.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(req: Request): Promise<Response> {
    if (new URL(req.url).pathname === "/encerrar") { this.#fecharTodos(FECHOU.semAcesso, "acesso encerrado"); return new Response(null, { status: 204 }); }
    if (new URL(req.url).pathname === "/estado") return Response.json(await this.#apps());
    const p = JSON.parse(req.headers.get(CABECALHO_PASSE) ?? "null") as Passe | null;
    if (p === null) return new Response("passe ausente", { status: 401 });
    // Uso único: o segundo uso do mesmo passe é recusado, mesmo dentro do prazo.
    const usado = `passe:${p.jti}`;
    if (await this.state.storage.get(usado) !== undefined) return new Response("passe já usado", { status: 401 });
    // Sala cheia não gasta o passe.
    if (p.papel === "navegador" && this.#pontas("navegador").length >= NAVEGADORES_MAX) return new Response("navegadores demais ao mesmo tempo", { status: 429 });
    await this.state.storage.put(usado, p.exp);

    if (p.papel === "computador") for (const [ws] of this.#pontas("computador", p.app)) fechar(ws, FECHOU.trocado, "outra conexão deste app");
    const { 0: cliente, 1: nosso } = new WebSocketPair();
    const eu: Ponta = { id: crypto.randomUUID(), papel: p.papel, app: p.app, conta: p.conta, device: p.device, desde: Date.now() };
    this.state.acceptWebSocket(nosso);
    nosso.serializeAttachment(eu);
    if (await this.state.storage.getAlarm() === null) await this.state.storage.setAlarm(Date.now() + CONFERIR_MS);

    if (p.papel === "computador") {
      this.#avisarNavegadores(p.app, { t: "estado", computador: true });
      for (const [, n] of this.#pontas("navegador", p.app)) enviar(nosso, { t: "entrou", de: n.id });
    } else {
      const pc = this.#pontas("computador", p.app)[0];
      enviar(nosso, { t: "estado", computador: pc !== undefined, ...(pc === undefined ? { vistoEm: await this.state.storage.get<number>(`visto:${p.app}`) ?? null } : {}) });
      if (pc !== undefined) enviar(pc[0], { t: "entrou", de: eu.id });
    }
    return new Response(null, { status: 101, webSocket: cliente, headers: { "sec-websocket-protocol": PROTOCOLO } });
  }

  webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer): void {
    // Já mandada fechar: o que ainda chegar dela não passa.
    if (ws.readyState !== WebSocket.OPEN) return;
    const eu = ws.deserializeAttachment() as Ponta;
    let c = this.#contadores.get(eu.id);
    if (c === undefined) { c = new Contador(PACOTES_POR_MIN[eu.papel]); this.#contadores.set(eu.id, c); }
    if (!c.cabe(Date.now())) return this.#cair(ws, eu, FECHOU.demais, "mensagens demais");
    if (typeof msg !== "string" || msg.length > PACOTE_MAX) return this.#cair(ws, eu, FECHOU.formato, "pacote fora do formato");
    if (eu.papel === "navegador") {
      const m = doNavegador(msg);
      if (m === null) return this.#cair(ws, eu, FECHOU.formato, "pacote fora do formato");
      const pc = this.#pontas("computador", eu.app)[0];
      if (pc === undefined) enviar(ws, { t: "estado", computador: false }); else enviar(pc[0], { t: "m", de: eu.id, d: m.d });
      return;
    }
    const m = doComputador(msg);
    if (m === null) return this.#cair(ws, eu, FECHOU.formato, "pacote fora do formato");
    // Um app só alcança os navegadores que pediram por ele.
    const id = "fechar" in m ? m.fechar : m.para;
    const nav = this.#pontas("navegador", eu.app).find(([, n]) => n.id === id);
    if (nav === undefined) return;
    if ("fechar" in m) fechar(nav[0], FECHOU.semAcesso, "acesso removido"); else enviar(nav[0], { t: "m", d: m.d });
  }

  async webSocketClose(ws: WebSocket): Promise<void> { fechar(ws, 1000, ""); await this.#saiu(ws); }
  async webSocketError(ws: WebSocket): Promise<void> { await this.#saiu(ws); }

  /** De tempos em tempos: esquece os passes vencidos e fecha tudo se a assinatura, a conta ou o computador não valem mais. */
  async alarm(): Promise<void> {
    const agora = Date.now();
    const vencidos = [...await this.state.storage.list<number>({ prefix: "passe:" })].filter(([, exp]) => exp * 1000 < agora).map(([k]) => k);
    for (let i = 0; i < vencidos.length; i += 128) await this.state.storage.delete(vencidos.slice(i, i + 128));
    const todas = [...this.#pontas("computador"), ...this.#pontas("navegador")];
    const um = todas[0]?.[1];
    if (um === undefined) return;
    if (!(await acessoLiberado(this.env, um.conta, um.device, agora))) { this.#fecharTodos(FECHOU.semAcesso, "acesso encerrado"); return; }
    for (const [ws, n] of this.#pontas("navegador")) if (agora - n.desde > NAVEGADOR_MAX_MS) fechar(ws, FECHOU.trocado, "entre de novo");
    await this.state.storage.setAlarm(agora + CONFERIR_MS);
  }

  /** Os apps deste computador que já se conectaram: no ar agora, ou quando foram vistos. */
  async #apps(): Promise<AppNaSala[]> {
    const vistos = new Map([...await this.state.storage.list<number>({ prefix: "visto:" })].map(([k, em]) => [k.slice(6), em]));
    const noAr = new Set(this.#pontas("computador").map(([, p]) => p.app));
    return [...new Set([...noAr, ...vistos.keys()])].sort().map((app) => ({ app, noAr: noAr.has(app), vistoEm: noAr.has(app) ? null : vistos.get(app) ?? null }));
  }
  #pontas(papel: Papel, app?: string): [WebSocket, Ponta][] {
    return this.state.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN)
      .map((ws): [WebSocket, Ponta] => [ws, ws.deserializeAttachment() as Ponta])
      .filter(([, p]) => p.papel === papel && (app === undefined || p.app === app));
  }
  #avisarNavegadores(app: string, corpo: unknown): void { for (const [ws] of this.#pontas("navegador", app)) enviar(ws, corpo); }
  #fecharTodos(codigo: number, motivo: string): void { for (const ws of this.state.getWebSockets()) fechar(ws, codigo, motivo); }
  #cair(ws: WebSocket, eu: Ponta, codigo: number, motivo: string): void { this.#contadores.delete(eu.id); fechar(ws, codigo, motivo); }
  async #saiu(ws: WebSocket): Promise<void> {
    const eu = ws.deserializeAttachment() as Ponta;
    this.#contadores.delete(eu.id);
    const pc = this.#pontas("computador", eu.app).find(([outro]) => outro !== ws);
    if (eu.papel === "navegador") { if (pc !== undefined) enviar(pc[0], { t: "saiu", de: eu.id }); return; }
    // Trocado por outra conexão do mesmo app: o computador continua no ar.
    if (pc !== undefined) return;
    const agora = Date.now();
    await this.state.storage.put(`visto:${eu.app}`, agora);
    this.#avisarNavegadores(eu.app, { t: "estado", computador: false, vistoEm: agora });
  }
}

const enviar = (ws: WebSocket, corpo: unknown): void => { try { ws.send(JSON.stringify(corpo)); } catch { /* a ponta caiu: o fechamento cuida */ } };
/** O "fim" vai antes do fechamento: o evento de fechar pode demorar a chegar à ponta, e ela precisa saber na hora. */
const fechar = (ws: WebSocket, codigo: number, motivo: string): void => { if (codigo >= 4000) enviar(ws, { t: "fim", codigo }); try { ws.close(codigo, motivo); } catch { /* já fechada */ } };
