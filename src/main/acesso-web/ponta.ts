/**
 * "Acesso pela web": a ponta do computador. Fica ligada (conexão de saída) na sala do servidor e atende os navegadores,
 * cada um com o seu aperto de mão e a sua chave (src/shared/acesso-web-cripto.ts). Navegador que ninguém aprovou neste
 * computador não pede nada. Sem Electron: o que é do app entra por `Dependencias`.
 */
import { apertoDoComputador, type Aperto, type Identidade, type Sessao } from "../../shared/acesso-web-cripto";
import { APERTO_MS, APROVAR_MS, TetoDeApertos, type Tentativa, ESPERA_SEM_ACESSO_MS, comNavegador, esperaMs, lerOla, lerPedido, type AoVivo, type NavegadorAprovado, type Pedido } from "./acesso-web-core";

export interface Soquete { send(texto: string): void; close(): void; onopen: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: (() => void) | null }
export interface PedidoDeAprovacao { codigo: string; nome: string; /** Avisa quando não adianta mais responder (saiu ou passou do prazo). */ cancelado: AbortSignal }
export interface Dependencias {
  lugar: string;
  identidade: Identidade;
  /** "sem-acesso" = o servidor negou (assinatura, computador removido); null = sem rede ou sem sessão agora. */
  pedirPasse(): Promise<string | "sem-acesso" | null>;
  abrir(passe: string): Soquete;
  aprovados: { ler(): NavegadorAprovado[]; gravar(l: NavegadorAprovado[]): void };
  perguntar(p: PedidoDeAprovacao): Promise<boolean>;
  atender(p: Pedido): unknown;
  mudou(): void;
  log(texto: string): void;
}
interface Visita { tentativa: Tentativa | null; aperto: Awaited<ReturnType<typeof apertoDoComputador>> | null; sessao: Sessao | null; codigo: string; chave: string; estado: "apertando" | "nome" | "espera" | "dentro"; assiste: string | null; fila: Promise<void>; saida: Promise<void>; fim: AbortController }

const VIVO_MS = 30_000, JUNTAR_MS = 250;
const deu = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class PontaDoComputador {
  #ws: Soquete | null = null;
  #ligada = false; #aberta = false; #tentativa = 0; #respondeu = true; #vez = 0;
  #religar: ReturnType<typeof setTimeout> | undefined; #pulso: ReturnType<typeof setInterval> | undefined;
  #perguntando = false; #negada = false;
  /** Vive no computador, e não no servidor: é do servidor que ele protege. Cair e religar não zera. */
  readonly #teto = new TetoDeApertos();
  readonly #visitas = new Map<string, Visita>();
  /** Texto ao vivo que ainda não saiu, por conversa: vai em blocos, não letra a letra. */
  readonly #juntando = new Map<string, { texto: string; timer: ReturnType<typeof setTimeout> }>();
  constructor(private readonly d: Dependencias) {}

  ligar(): void { if (this.#ligada) return; this.#ligada = true; this.#tentativa = 0; void this.#conectar(); }
  desligar(): void { this.#ligada = false; clearTimeout(this.#religar); this.#largar(); }
  /** Depois de acordar ou de a rede voltar: não espera a próxima tentativa. */
  acordar(): void { if (!this.#ligada) return; clearTimeout(this.#religar); this.#largar(); this.#tentativa = 0; void this.#conectar(); }
  get conectada(): boolean { return this.#aberta; }
  /** O servidor recusou este computador (assinatura vencida, computador removido): segue tentando, só que de longe em longe. */
  get negada(): boolean { return this.#negada; }
  /** As chaves dos navegadores que estão dentro agora. */
  get dentro(): string[] { return [...this.#visitas.values()].filter((v) => v.estado === "dentro").map((v) => v.chave); }

  /** "Remover acesso": esquece o navegador e o derruba na hora. `menos` = a visita que ainda vai receber a recusa. */
  remover(chave: string, menos?: string): void {
    this.d.aprovados.gravar(this.d.aprovados.ler().filter((n) => n.chave !== chave));
    for (const [de, v] of this.#visitas) if (v.chave === chave && de !== menos) this.#expulsar(de);
    this.d.mudou();
  }

  aoVivo(a: AoVivo): void {
    if (![...this.#visitas.values()].some((v) => v.estado === "dentro" && v.assiste === a.conversa)) return;
    if (a.s !== "texto") { this.#soltar(a.conversa); this.#aosQueAssistem(a); return; }
    const j = this.#juntando.get(a.conversa);
    if (j !== undefined) { j.texto += a.texto; return; }
    this.#juntando.set(a.conversa, { texto: a.texto, timer: setTimeout(() => { this.#soltar(a.conversa); }, JUNTAR_MS) });
  }
  #soltar(conversa: string): void {
    const j = this.#juntando.get(conversa);
    if (j === undefined) return;
    clearTimeout(j.timer); this.#juntando.delete(conversa);
    this.#aosQueAssistem({ conversa, s: "texto", texto: j.texto });
  }
  #aosQueAssistem(a: AoVivo): void { for (const [de, v] of this.#visitas) if (v.estado === "dentro" && v.assiste === a.conversa) this.#mandar(de, v, { t: "ao-vivo", ...a }); }

  async #conectar(): Promise<void> {
    const vez = ++this.#vez, passe = await this.d.pedirPasse().catch(() => null);
    if (!this.#ligada || vez !== this.#vez) return;
    if (passe !== null && this.#negada !== (passe === "sem-acesso")) { this.#negada = passe === "sem-acesso"; this.d.mudou(); }
    if (passe === null || passe === "sem-acesso") { this.#tentarDepois(passe === null ? null : ESPERA_SEM_ACESSO_MS); return; }
    let ws: Soquete;
    try { ws = this.d.abrir(passe); } catch (e) { this.d.log(`não abriu: ${deu(e)}`); this.#tentarDepois(null); return; }
    this.#ws = ws; this.#respondeu = true;
    let espera: number | null = null;
    const caiu = (): void => { if (this.#ws !== ws) return; this.#largar(); if (this.#ligada) this.#tentarDepois(espera); };
    ws.onopen = () => { if (this.#ws === ws) { this.#aberta = true; this.d.mudou(); } };
    ws.onclose = caiu;
    ws.onmessage = (e) => {
      if (this.#ws !== ws || typeof e.data !== "string") return;
      this.#tentativa = 0;
      if (e.data === "pong") { this.#respondeu = true; return; }
      let m: { t?: unknown; de?: unknown; d?: unknown; codigo?: unknown };
      try { m = JSON.parse(e.data) as typeof m; } catch { return; }
      // 4000: outra cópia do app tomou o lugar; voltar na hora faria as duas brigarem.
      if (m.t === "fim") { if (m.codigo === 4003) this.#negada = true; espera = m.codigo === 4003 ? ESPERA_SEM_ACESSO_MS : 60_000; caiu(); return; }
      if (typeof m.de !== "string") return;
      if (m.t === "saiu") this.#esquecer(m.de);
      else if (m.t === "m" && typeof m.d === "string") this.#chegou(m.de, m.d);
    };
    this.#pulso = setInterval(() => {
      if (!this.#respondeu) { caiu(); return; }
      this.#respondeu = false;
      try { ws.send("ping"); } catch { caiu(); }
    }, VIVO_MS);
  }
  #tentarDepois(ms: number | null): void { clearTimeout(this.#religar); this.#religar = setTimeout(() => { void this.#conectar(); }, ms ?? esperaMs(this.#tentativa++, Math.random())); }
  #largar(): void {
    this.#vez++; clearInterval(this.#pulso);
    const ws = this.#ws; this.#ws = null; this.#aberta = false;
    for (const de of [...this.#visitas.keys()]) this.#esquecer(de);
    for (const j of this.#juntando.values()) clearTimeout(j.timer);
    this.#juntando.clear();
    if (ws !== null) { try { ws.close(); } catch { /* já caiu */ } this.d.mudou(); }
  }
  #esquecer(de: string): void { const v = this.#visitas.get(de); if (v === undefined) return; this.#visitas.delete(de); v.fim.abort(); if (v.estado === "dentro") this.d.mudou(); }
  #expulsar(de: string): void { this.#esquecer(de); this.#cru({ fechar: de }); }
  #cru(corpo: unknown): void { try { this.#ws?.send(JSON.stringify(corpo)); } catch { /* caiu: o fechamento cuida */ } }

  #mandar(de: string, v: Visita, corpo: unknown): void {
    v.saida = v.saida.then(async () => {
      if (v.sessao === null) return;
      for (const d of await v.sessao.cifrar(JSON.stringify(corpo))) { if (this.#visitas.get(de) !== v) return; this.#cru({ para: de, d }); }
    }).catch((e: unknown) => { this.d.log(`não mandou: ${deu(e)}`); });
  }
  #chegou(de: string, pacote: string): void {
    let v = this.#visitas.get(de);
    if (v === undefined) {
      v = { tentativa: null, aperto: null, sessao: null, codigo: "", chave: "", estado: "apertando", assiste: null, fila: Promise.resolve(), saida: Promise.resolve(), fim: new AbortController() };
      this.#visitas.set(de, v);
    }
    const eu = v;
    // Um pacote por vez, na ordem. Qualquer coisa torta encerra este navegador, sem dizer por quê.
    eu.fila = eu.fila.then(() => (this.#visitas.get(de) === eu ? this.#tratar(de, eu, pacote) : undefined)).catch((e: unknown) => {
      this.d.log(`navegador recusado: ${deu(e)}`);
      if (this.#visitas.get(de) === eu) this.#expulsar(de);
    });
  }
  async #tratar(de: string, v: Visita, pacote: string): Promise<void> {
    if (v.estado === "apertando") {
      if (v.aperto === null) {
        v.tentativa = this.#teto.gastar(Date.now());
        if (v.tentativa === null) throw new Error("apertos de mão demais nesta hora");
        v.aperto = await apertoDoComputador(this.d.identidade, this.d.lugar, pacote); this.#cru({ para: de, d: v.aperto.h2 }); return; }
      const a: Aperto = await v.aperto.receber(pacote);
      v.sessao = a.sessao; v.codigo = a.codigo; v.chave = a.outro; v.estado = "nome";
      return;
    }
    const texto = await v.sessao!.decifrar(pacote);
    if (texto === null) return;
    if (v.estado === "nome") {
      if (v.tentativa === null || Date.now() - v.tentativa.quando > APERTO_MS) throw new Error("demorou demais para se apresentar");
      const ola = lerOla(texto);
      if (ola === null) throw new Error("não se apresentou");
      if (!ola.novo && this.d.aprovados.ler().some((n) => n.chave === v.chave)) { this.#teto.devolver(v.tentativa); this.#entrar(de, v); return; }
      // Removido aqui, e a página ainda não sabia: ela fica sabendo, sem abrir pergunta nenhuma no computador.
      if (!ola.pediu) { await this.#recusar(de, v, "removido"); return; }
      if (!this.#teto.aceitaNovo(Date.now())) { this.d.log("navegador novo recusado: tentativas demais nesta hora"); await this.#recusar(de, v, "tentativas"); return; }
      v.estado = "espera";
      // Sem segurar a fila: enquanto a pessoa decide, o que chegar deste navegador é tratado (e recusado) abaixo.
      void this.#aprovar(de, v, ola.nome);
      return;
    }
    if (v.estado === "espera") throw new Error("pediu antes de ser aprovado");
    const p = lerPedido(texto);
    if (p === null) throw new Error("pedido fora da lista");
    let r: unknown;
    try {
      const dados = await this.d.atender(p);
      if (p.c === "ler" || p.c === "enviar") v.assiste = p.conversa;
      r = { t: "r", id: p.id, ok: true, dados };
    } catch (e) { r = { t: "r", id: p.id, ok: false, erro: deu(e) }; }
    this.#mandar(de, v, r);
  }
  async #recusar(de: string, v: Visita, motivo: string): Promise<void> { this.#mandar(de, v, { t: "recusado", motivo }); await v.saida; this.#expulsar(de); }
  async #aprovar(de: string, v: Visita, nome: string): Promise<void> {
    // Uma pergunta por vez: ninguém enche a tela do computador de pedidos.
    if (this.#perguntando) { await this.#recusar(de, v, "ocupado"); return; }
    this.#perguntando = true;
    const prazo = setTimeout(() => { v.fim.abort(); }, APROVAR_MS);
    try {
      this.#mandar(de, v, { t: "espera", ateMs: APROVAR_MS });
      const sim = await Promise.race([
        this.d.perguntar({ codigo: v.codigo, nome, cancelado: v.fim.signal }),
        new Promise<boolean>((ok) => { v.fim.signal.addEventListener("abort", () => { ok(false); }, { once: true }); }),
      ]).catch(() => false);
      if (this.#visitas.get(de) !== v) return;
      if (!sim || v.fim.signal.aborted) {
        // A pessoa disse não a um que já entrava (ele pediu de novo porque perdeu a chave do computador): sai da lista.
        if (!v.fim.signal.aborted) this.remover(v.chave, de);
        await this.#recusar(de, v, "negado"); return;
      }
      const agora = new Date().toISOString();
      this.d.aprovados.gravar(comNavegador(this.d.aprovados.ler(), { chave: v.chave, nome, aprovadoEm: agora, vistoEm: agora }));
      this.#entrar(de, v);
    } finally { clearTimeout(prazo); this.#perguntando = false; }
  }
  #entrar(de: string, v: Visita): void {
    v.estado = "dentro";
    const lista = this.d.aprovados.ler(), eu = lista.find((n) => n.chave === v.chave);
    if (eu !== undefined) this.d.aprovados.gravar(comNavegador(lista, { ...eu, vistoEm: new Date().toISOString() }));
    this.#mandar(de, v, { t: "pronto" });
    this.d.mudou();
  }
}
