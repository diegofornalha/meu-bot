/**
 * Portão do add-on: a tela de bloqueio do app de um produto pago com máquina fixa (Claude Code Compartilhado). As
 * regras e os textos são do lib/portao-addon-core.ts; aqui se desenha e se fala com o main pelos mesmos canais da
 * página Módulos (`modulos:oferta`, `modulos:assinar`, `modulos:conferir-compra`).
 *
 * A tela ocupa o corpo da janela (lateral, abas, conversa, terminal e a barra de escrever), que fica `inert` por baixo:
 * nem clique nem teclado chegam lá. A barra de cima segue à mão, com o menu da conta (sair, trocar de conta) e as
 * Configurações. Liberou (a licença relida diz "ok"), a tela some sozinha, sem reiniciar o app.
 */
import type { ContaView, LicenseView, MeuBotApi, ModuloAssinarResultado, ModuloConferirResultado, ModuloOferta } from "../../shared/ipc";
import { carregando } from "../lib/carregando.js";
import { byId as $, el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { type CapsDoPortao, type Portao, portaoDoAddon, portaoTrava, rotuloDoPortao, vistaDoPortao } from "../lib/portao-addon-core.js";
import { caminhoDoMarketplace, proximaConferencia, textoDoProblema, type EsperaCompra } from "../modulos/modulos-oferta-core.js";

export interface DepsDoPortao {
  caps: CapsDoPortao;
  host: () => string;
  license: () => LicenseView | null;
  licenseKnown: () => boolean;
  conta: () => ContaView | null;
  api: Pick<MeuBotApi, "modulosOferta" | "modulosAssinar" | "modulosConferirCompra" | "contaAbrirConsole">;
  /** Relê a licença da janela e repinta o que depende dela (inclusive este portão). */
  reler: () => Promise<void>;
}
export interface PortaoDoAddon {
  /** A licença, a conta ou a oferta mudou: decide de novo e redesenha. */
  repintar: () => void;
  /** A janela está travada agora. */
  travado: () => boolean;
}
/** O que fica fora de alcance com o portão fechado: o corpo da janela e a barra de escrever (a de cima segue à mão). */
const POR_BAIXO = [".body", "#ctx-line", ".composer", "#composer-mini"];

export function ligarPortaoAddon(deps: DepsDoPortao): PortaoDoAddon {
  const tela = $<HTMLElement>("addon-portao");
  const cartao = $<HTMLElement>("addon-portao-cartao");
  const rotulo = rotuloDoPortao(deps.caps);
  let oferta: ModuloOferta | undefined;
  let lendoOferta = false;
  let espera: EsperaCompra | null = null;
  let ocupado: "assinando" | "conferindo" | "relendo" | null = null;
  let erro: string | null = null;
  let info: string | null = null;
  let timer: number | null = null;
  let estado: Portao = { estado: "livre" };

  const pararEspera = (): void => { if (timer !== null) clearTimeout(timer); timer = null; };
  const decidir = (): Portao => portaoDoAddon({ caps: deps.caps, host: deps.host(), licencaLida: deps.licenseKnown(), licenca: deps.license() });

  async function pedirOferta(produto: string): Promise<void> {
    if (lendoOferta) return;
    lendoOferta = true;
    // Sem resposta do main: sem oferta (a tela não inventa preço); o aviso ainda leva ao Marketplace e deixa conferir a conta.
    try { oferta = await deps.api.modulosOferta(produto); } catch { oferta = { local: false, naConta: false, aVenda: null }; }
    lendoOferta = false;
    pintar();
  }
  /** Relê a conta (o main faz GET /conta e, com o add-on nela, leva a licença à máquina). Liberou: a janela relê a licença e o portão abre. */
  async function conferir(produto: string, automatico: boolean, seNao: string | null = null): Promise<boolean> {
    if (!automatico) { ocupado = "conferindo"; erro = null; info = null; pintar(); }
    let r: ModuloConferirResultado;
    try { r = await deps.api.modulosConferirCompra(produto); }
    catch (e) { if (!automatico) { ocupado = null; erro = `Não consegui conferir a sua conta: ${ipcErrorText(e)}`; pintar(); } return false; }
    if (r.liberado) { pararEspera(); espera = null; ocupado = null; erro = null; info = null; oferta = undefined; await deps.reler(); pintar(); return true; }
    if (r.problema !== undefined) {
      // Sem vaga na conta, máquina de outra conta, máquina fora do ar: insistir não resolve; a tela diz o que fazer.
      pararEspera(); espera = null; ocupado = null; info = null;
      erro = textoDoProblema(r.problema, oferta?.aVenda?.rotulo ?? rotulo);
      oferta = undefined;
      pintar();
      return false;
    }
    if (!automatico) { ocupado = null; info = seNao ?? "Ainda não apareceu na sua conta. A confirmação do pagamento pode levar alguns minutos. Confira de novo daqui a pouco."; pintar(); }
    return false;
  }
  function agendar(produto: string): void {
    pararEspera();
    if (espera === null || espera.fase !== "aguardando") return;
    const ms = proximaConferencia(espera.desde, Date.now());
    if (ms === null) { espera = { fase: "esgotada" }; pintar(); return; }
    timer = window.setTimeout(() => {
      timer = null;
      void conferir(produto, true).then((ok) => { if (!ok && espera !== null) agendar(produto); });
    }, ms);
  }
  async function assinar(produto: string): Promise<void> {
    ocupado = "assinando"; erro = null; info = null; pintar();
    let r: ModuloAssinarResultado;
    try { r = await deps.api.modulosAssinar(produto); } catch (e) { r = { ok: false, motivo: "outro", erro: ipcErrorText(e) }; }
    ocupado = null;
    if (r.ok) { espera = { fase: "aguardando", desde: Date.now() }; pintar(); agendar(produto); return; }
    // A conta já tem o add-on (409): confere na hora; liberou, o portão abre sozinho.
    if (r.motivo === "ja-tem") { await conferir(produto, false, `${r.erro.charAt(0).toUpperCase()}${r.erro.slice(1)}.`); return; }
    erro = `Não deu para abrir o pagamento: ${r.erro}.`;
    pintar();
  }
  async function relerLicenca(): Promise<void> {
    ocupado = "relendo"; erro = null; pintar();
    try { await deps.reler(); } finally { ocupado = null; pintar(); }
  }

  function travar(trava: boolean): void {
    document.body.classList.toggle("portao-addon", trava);
    for (const s of POR_BAIXO) for (const e of document.querySelectorAll<HTMLElement>(s)) e.inert = trava;
    tela.hidden = !trava;
  }
  function pintar(): void {
    estado = decidir();
    if (estado.estado === "livre") {
      // Abriu: nada da compra fica para trás (uma licença que vença depois começa de uma oferta nova).
      pararEspera(); espera = null; oferta = undefined; erro = null; info = null; ocupado = null;
      travar(false);
      return;
    }
    travar(true);
    const produto = estado.estado === "fechado" ? estado.produto : null;
    if (produto === null) { pararEspera(); espera = null; }
    else if (oferta === undefined && espera === null) void pedirOferta(produto);
    const v = vistaDoPortao({ portao: estado, rotulo, oferta: oferta === undefined ? undefined : { naConta: oferta.naConta, aVenda: oferta.aVenda }, espera });
    const filhos: HTMLElement[] = [el("h2", "", v.titulo)];
    filhos[0]!.id = "addon-portao-titulo";
    // Esperando o pagamento: o texto fica, e o giro diz que a conta é conferida sozinha (com o aviso dele, que não fala de máquina lenta).
    if (v.esperando && espera !== null) filhos.push(el("p", "", v.texto), carregando("Conferindo a sua conta a cada 5 s…", "portao-espera", "O pagamento ainda não apareceu na sua conta. Continuo conferindo, não precisa clicar de novo."));
    else filhos.push(v.esperando ? carregando(v.texto) : el("p", "", v.texto));
    const acoes = el("div", "addon-portao-acoes");
    const botao = (texto: string, cls: string, run: () => void): HTMLButtonElement => { const b = el("button", `btn ${cls}`, texto); b.type = "button"; b.disabled = ocupado !== null; b.addEventListener("click", run); return b; };
    if (v.principal !== null) {
      const p = v.principal;
      const fazendo = ocupado === "assinando" && p.acao === "assinar" ? "Abrindo o pagamento…" : ocupado === "conferindo" && p.acao === "conferir" ? "Conferindo…" : ocupado === "relendo" && p.acao === "reler" ? "Lendo…" : p.rotulo;
      acoes.append(botao(fazendo, "btn-primary", () => {
        if (p.acao === "reler") { void relerLicenca(); return; }
        if (produto === null) return;
        if (p.acao === "assinar") void assinar(produto); else void conferir(produto, false);
      }));
    }
    if (v.marketplace !== null) {
      const slug = oferta?.aVenda?.slug;
      acoes.append(botao(v.marketplace, "btn-ghost", () => { void deps.api.contaAbrirConsole(caminhoDoMarketplace(slug)).catch((e: unknown) => { erro = `Não consegui abrir o Marketplace: ${ipcErrorText(e)}`; pintar(); }); }));
    }
    if (v.voltar !== null) acoes.append(botao(v.voltar, "btn-ghost", () => { pararEspera(); espera = null; erro = null; info = null; pintar(); }));
    if (acoes.childElementCount > 0) filhos.push(acoes);
    if (erro !== null) filhos.push(el("p", "hint bad-hint", erro));
    if (info !== null) filhos.push(el("p", "hint", info));
    // De quem é a compra: o add-on entra na conta meu-bot que está logada (o menu da conta, na barra de cima, troca).
    const email = deps.conta()?.conta?.email ?? null;
    if (email !== null && estado.estado === "fechado") { filhos.push(el("p", "hint conta-quem", `Você entrou como ${email}. A assinatura fica nessa conta.`)); } // some no modo gravação (style.css, .conta-quem)
    cartao.replaceChildren(...filhos);
  }

  return { repintar: pintar, travado: () => portaoTrava(estado) };
}
