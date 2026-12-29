// A ligação da página com um computador: passe, WebSocket, aperto de mão cifrado (cripto.js) e pedidos. Sem DOM: o que
// é do navegador entra por `deps`, e os testes a ligam à ponta de verdade do app.
//
// Navegador que ainda não foi aprovado nunca tenta de novo sozinho: cada aperto de mão mostra um código, e quem
// estivesse no meio poderia repetir até sair o código que quer. Um código por toque da pessoa.
import { apertoDoNavegador } from "./cripto.js";
import { esperaMs } from "./remoto-core.js";

const VIVO_MS = 25_000, PEDIDO_MS = 30_000;

/**
 * deps: { lugar, nome, identidade, pinos: { ler(lugar), gravar(lugar, chave|null) }, pedirPasse(), abrir(passe), mudou(estado), aoVivo(sinal) }.
 * pedirPasse devolve { passe } ou { fim: "login" | "sem-acesso" } ou null (sem rede agora).
 * estado: { fase: "ligando" | "fora" | "pedir" | "codigo" | "confirmar" | "dentro" | "parou", ... }.
 */
export class Ligacao {
  #d; #ws = null; #vez = 0; #tentativa = 0; #religar; #pulso; #respondeu = true; #quer = false;
  #sessao = null; #aperto = null; #codigo = ""; #outro = ""; #aprovado = false; #tocou = false; #pediu = false; #fixada = null; #esperou = false; #n = 0; #pedidos = new Map(); #fila = Promise.resolve(); #saida = Promise.resolve();
  estado = { fase: "ligando" };
  constructor(deps) { this.#d = deps; }

  async ligar() { this.#quer = true; this.#aprovado = (await this.#d.pinos.ler(this.#d.lugar)) !== null; await this.#conectar(); }
  /** O toque da pessoa em "Pedir acesso". `esquecer`: a chave do computador mudou e ela quer aprovar de novo. */
  async pedirAcesso(esquecer = false) {
    if (esquecer) { await this.#d.pinos.gravar(this.#d.lugar, null); this.#aprovado = false; }
    this.#quer = true; this.#tocou = true;
    if (this.#ws !== null && this.estado.fase === "pedir") await this.#apertar(); else await this.#conectar();
  }
  /**
   * A pessoa viu o mesmo código no computador e permitiu lá. Só ela sabe disso: quem está no meio também consegue dizer
   * "pronto", com a chave dele. Antes deste toque nada do que a pessoa escreve sai daqui.
   */
  async confirmar() {
    const s = this.#sessao;
    if (this.estado.fase !== "confirmar" || s === null) return;
    await this.#d.pinos.gravar(this.#d.lugar, this.#outro);
    if (this.#sessao === s) this.#entrar();
  }
  #entrar() { this.#aprovado = true; this.#mudar({ fase: "dentro" }); }
  desligar() { this.#quer = false; clearTimeout(this.#religar); this.#largar(); }
  /** A página voltou para a frente ou a rede voltou: confere se a conexão ainda responde. */
  acordar() {
    if (!this.#quer) return;
    if (this.#ws === null) { if (this.estado.fase === "ligando" || this.estado.fase === "fora") { this.#tentativa = 0; void this.#conectar(); } return; }
    const ws = this.#ws;
    this.#respondeu = false;
    try { ws.send("ping"); } catch { /* o prazo abaixo cuida */ }
    setTimeout(() => { if (this.#ws === ws && !this.#respondeu) this.#caiu(ws); }, 4000);
  }

  pedir(c, dados = {}) {
    if (this.estado.fase !== "dentro") return Promise.reject(new Error("sem conexão com o computador agora"));
    const id = ++this.#n;
    return new Promise((ok, nao) => {
      const prazo = setTimeout(() => { this.#pedidos.delete(id); nao(new Error("o computador não respondeu; tente de novo")); }, PEDIDO_MS);
      this.#pedidos.set(id, { ok, nao, prazo });
      this.#mandar({ id, c, ...dados });
    });
  }

  #mudar(e) { this.estado = e; this.#d.mudou(e); }
  async #conectar() {
    clearTimeout(this.#religar);
    this.#largar();
    const vez = this.#vez;
    if (this.estado.fase !== "fora") this.#mudar({ fase: "ligando" });
    const p = await this.#d.pedirPasse().catch(() => null);
    if (vez !== this.#vez || !this.#quer) return;
    if (p === null) { this.#depois(); return; }
    if (p.fim !== undefined) { this.#parar(p.fim); return; }
    let ws;
    try { ws = this.#d.abrir(p.passe); } catch { this.#depois(); return; }
    this.#ws = ws; this.#respondeu = true;
    ws.onclose = () => { this.#caiu(ws); };
    ws.onmessage = (e) => { if (this.#ws === ws && typeof e.data === "string") this.#fila = this.#fila.then(() => (this.#ws === ws ? this.#chegou(e.data) : undefined)).catch((x) => { if (this.#ws === ws) this.#quebrou(x); }); };
    this.#pulso = setInterval(() => { if (!this.#respondeu) { this.#caiu(ws); return; } this.#respondeu = false; try { ws.send("ping"); } catch { this.#caiu(ws); } }, VIVO_MS);
  }
  #depois() {
    if (!this.#quer) return;
    // Não aprovado: espera a pessoa tocar. Aprovado: tenta de novo sozinho.
    if (!this.#aprovado && this.#tocou) { this.#parar("caiu"); return; }
    clearTimeout(this.#religar);
    this.#religar = setTimeout(() => { void this.#conectar(); }, esperaMs(this.#tentativa++));
  }
  #parar(motivo) { this.#quer = false; this.#tocou = false; clearTimeout(this.#religar); this.#largar(); this.#mudar({ fase: "parou", motivo }); }
  #caiu(ws) { if (this.#ws !== ws) return; this.#largar(); if (this.estado.fase !== "fora") this.#mudar({ fase: "ligando" }); this.#depois(); }
  #quebrou(e) { this.#parar(e?.message === "a chave deste computador mudou" ? "chave" : "falhou"); }
  #largar() {
    this.#vez++; clearInterval(this.#pulso);
    const ws = this.#ws; this.#ws = null;
    this.#esquecerSessao();
    if (ws !== null) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch { /* já caiu */ } }
  }
  #esquecerSessao() {
    this.#sessao = null; this.#aperto = null; this.#saida = Promise.resolve();
    for (const p of this.#pedidos.values()) { clearTimeout(p.prazo); p.nao(new Error("a conexão com o computador caiu")); }
    this.#pedidos.clear();
  }

  async #chegou(texto) {
    if (texto === "pong") { this.#respondeu = true; return; }
    const m = JSON.parse(texto);
    if (m.t === "fim") {
      if (m.codigo === 4003) { if (this.estado.fase !== "parou") this.#parar("sem-acesso"); } else this.#caiu(this.#ws);
      return;
    }
    if (m.t === "estado") {
      this.#tentativa = 0;
      this.#esquecerSessao();
      if (m.computador !== true) { if (!this.#aprovado) this.#tocou = false; this.#mudar({ fase: "fora", vistoEm: m.vistoEm ?? null }); return; }
      if (this.#aprovado || this.#tocou) await this.#apertar(); else this.#mudar({ fase: "pedir" });
      return;
    }
    if (m.t !== "m" || typeof m.d !== "string") return;
    if (this.#sessao === null) {
      if (this.#aperto === null) return;
      const a = await this.#aperto.receber(m.d);
      this.#aperto = null; this.#sessao = a.sessao;
      this.#ws?.send(JSON.stringify({ d: a.h3 }));
      this.#codigo = a.codigo; this.#outro = a.outro;
      this.#mandar({ c: "ola", nome: this.#d.nome, novo: this.#fixada === null, pediu: this.#pediu });
      return;
    }
    const claro = await this.#sessao.decifrar(m.d);
    if (claro !== null) await this.#tratar(JSON.parse(claro));
  }
  async #apertar() {
    // O toque vale por um código só.
    this.#pediu = this.#tocou; this.#tocou = false; this.#esperou = false;
    this.#fixada = await this.#d.pinos.ler(this.#d.lugar);
    this.#aperto = await apertoDoNavegador(this.#d.identidade, this.#d.lugar, this.#fixada);
    if (this.estado.fase !== "ligando") this.#mudar({ fase: "ligando" });
    this.#ws?.send(JSON.stringify({ d: this.#aperto.h1 }));
  }
  async #tratar(m) {
    // Vai haver pergunta no computador: se a conexão cair agora, a próxima também espera o toque.
    if (m.t === "espera") { this.#esperou = true; this.#aprovado = false; this.#mudar({ fase: "codigo", codigo: this.#codigo, ateMs: Date.now() + m.ateMs }); return; }
    if (m.t === "recusado") { await this.#d.pinos.gravar(this.#d.lugar, null); this.#aprovado = false; this.#parar(m.motivo); return; }
    if (m.t === "pronto") {
      // Com a chave do computador já guardada, o aperto de mão provou que é ele.
      if (this.#fixada !== null) { this.#entrar(); return; }
      if (!this.#esperou) throw new Error("disse que pode sem mostrar o código");
      if (this.estado.fase === "codigo") this.#mudar({ fase: "confirmar", codigo: this.#codigo });
      return;
    }
    if (m.t === "ao-vivo") { this.#d.aoVivo(m); return; }
    if (m.t !== "r") return;
    const p = this.#pedidos.get(m.id);
    if (p === undefined) return;
    this.#pedidos.delete(m.id); clearTimeout(p.prazo);
    if (m.ok) p.ok(m.dados); else p.nao(new Error(m.erro));
  }
  #mandar(corpo) {
    const s = this.#sessao, ws = this.#ws;
    if (s === null || ws === null) return;
    this.#saida = this.#saida.then(async () => { for (const d of await s.cifrar(JSON.stringify(corpo))) if (this.#ws === ws) ws.send(JSON.stringify({ d })); }).catch(() => { this.#caiu(ws); });
  }
}
