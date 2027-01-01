/**
 * Configurações › Controle externo (MCP): a seção que liga o servidor MCP do app para um cliente deste computador (Claude
 * Code, Cursor). Tudo vale na hora (sem Salvar): ligar gera a chave na primeira vez e desligar a mantém; "Gerar
 * outra" e trocar a porta reiniciam o servidor; o interruptor de execução libera terminal_digitar e nav_js; os grupos
 * dizem o que o cliente vê. A visão vem do main (ControleRemotoView) e chega também por `controle-remoto:changed` quando
 * outra janela mexe. É o adicional Controle externo (MCP): sem ele (nem o Pro), a oferta toma o lugar dos controles.
 */
import type { ClienteMcp, ControleRemotoView, EstadoClienteMcp } from "../../shared/ipc";
import { AVISO_RECONECTAR, GRUPOS_MCP, grupoLigado, normalizarGruposMcp, type GrupoMcp } from "../../shared/controle-externo.js";
import { byId as $, el } from "../lib/dom.js";
import { AVISO_DE_QUEM_ESTAVA_LIGADO, cartaoControleExterno, gruposDoApp, ofertaDaSecao, resumoDaOferta } from "../lib/controle-externo-core.js";
import { aoMudarControleExterno, assinarControleExterno, conferirControleExterno, estadoDoControleExterno, relerControleExterno } from "./controle-externo.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { textosDoControle } from "../lib/controle-texto.js";
import { paginaDoApp, temWhatsapp } from "../../shared/sem-paginas.js";
import { ctx } from "../app/ctx.js";

const ligadoInput = $<HTMLInputElement>("mcp-ligado");
const execucaoInput = $<HTMLInputElement>("mcp-execucao");
const statusEl = $<HTMLElement>("mcp-status");
const sumEl = $<HTMLElement>("mcp-sum");
const tokenInput = $<HTMLInputElement>("mcp-token");
const mostrarBtn = $<HTMLButtonElement>("mcp-mostrar");
const copiarTokenBtn = $<HTMLButtonElement>("mcp-copiar-token");
const regenerarBtn = $<HTMLButtonElement>("mcp-regenerar");
const portaInput = $<HTMLInputElement>("mcp-porta");
const portaHint = $<HTMLElement>("mcp-porta-hint");
const copiarClaudeBtn = $<HTMLButtonElement>("mcp-copiar-claude");
const copiarCursorBtn = $<HTMLButtonElement>("mcp-copiar-cursor");
const avisoEl = $<HTMLElement>("mcp-aviso");
const claudeEstadoEl = $<HTMLElement>("mcp-claude-estado");
const instalarClaudeBtn = $<HTMLButtonElement>("mcp-instalar-claude");
const removerClaudeBtn = $<HTMLButtonElement>("mcp-remover-claude");
const cursorEstadoEl = $<HTMLElement>("mcp-cursor-estado");
const instalarCursorBtn = $<HTMLButtonElement>("mcp-instalar-cursor");
const ofertaEl = $<HTMLElement>("mcp-oferta");
const controlesEl = $<HTMLElement>("mcp-controles");
const gruposEl = $<HTMLElement>("mcp-grupos");
const SUM_PADRAO = "o Claude Code ou o Cursor usando este app por você";

let view: ControleRemotoView | null = null;
let mostrando = false;
let avisoTimer: ReturnType<typeof setTimeout> | null = null;

/** Chave sem expor tudo: só o fim (o "Mostrar" revela). */
export const tokenMascarado = (token: string): string => (token === "" ? "" : `${"•".repeat(12)}${token.slice(-6)}`);

function pintar(v: ControleRemotoView): void {
  view = v;
  pintarClientes(v);
  pintarGrupos(v);
  ligadoInput.checked = v.ligado;
  execucaoInput.checked = v.execucao;
  const comToken = v.token !== "";
  tokenInput.value = comToken ? (mostrando ? v.token : tokenMascarado(v.token)) : "";
  mostrarBtn.textContent = mostrando ? "Ocultar" : "Mostrar";
  for (const b of [mostrarBtn, copiarTokenBtn, regenerarBtn, copiarClaudeBtn, copiarCursorBtn]) b.disabled = !comToken;
  if (document.activeElement !== portaInput) portaInput.value = String(v.porta);
  portaHint.textContent = v.porta === v.portaPadrao ? `padrão deste app: ${v.portaPadrao}` : `padrão deste app: ${v.portaPadrao} (em uso: ${v.porta})`;
  portaHint.className = "hint";
  if (!v.ligado) { statusEl.textContent = comToken ? "Desligado. A chave continua guardada para quando religar." : "Desligado."; statusEl.className = "hint"; }
  else if (v.rodando) { statusEl.textContent = `Ligado em ${v.url} (servidor "${v.nome}")${v.execucao ? ", com comandos e código liberados" : ", só leitura e navegação"}.`; statusEl.className = "hint ok"; }
  else { statusEl.textContent = `Ligado, mas o servidor não subiu: ${v.erro ?? "motivo desconhecido"}.`; statusEl.className = "hint bad"; }
  pintarAdicional();
}
const TEXTO_ESTADO: Record<EstadoClienteMcp, string> = { ausente: "não instalado", instalado: "instalado", desatualizado: "desatualizado (outra chave ou porta)", ilegivel: "config ilegível" };
/** Uma linha por cliente: o estado e o botão certo (Instalar, Atualizar ou nada a fazer). */
function pintarCliente(estado: EstadoClienteMcp, estadoEl: HTMLElement, instalar: HTMLButtonElement, comToken: boolean, extra = ""): void {
  estadoEl.textContent = `${TEXTO_ESTADO[estado]}${extra}`;
  estadoEl.className = `hint ${estado === "instalado" ? "ok" : estado === "ausente" ? "" : "bad"}`.trim();
  instalar.textContent = estado === "desatualizado" ? "Atualizar" : "Instalar";
  instalar.hidden = estado === "instalado";
  instalar.disabled = !comToken || estado === "ilegivel";
}
function pintarClientes(v: ControleRemotoView): void {
  const comToken = v.token !== "";
  const cc = v.clientes.claudeCode;
  pintarCliente(cc.estado, claudeEstadoEl, instalarClaudeBtn, comToken && cc.cli, cc.cli ? "" : " · comando claude não encontrado: use Copiar comando");
  removerClaudeBtn.hidden = cc.estado === "ausente" || cc.estado === "ilegivel";
  removerClaudeBtn.disabled = !cc.cli;
  pintarCliente(v.clientes.cursor.estado, cursorEstadoEl, instalarCursorBtn, comToken);
}
function avisar(texto: string, ok = true): void {
  avisoEl.textContent = texto; avisoEl.className = `hint ${ok ? "ok" : "bad"}`; avisoEl.hidden = false;
  if (avisoTimer !== null) clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { avisoEl.hidden = true; }, 6000);
}
async function agir(fn: () => Promise<ControleRemotoView>, depois?: string): Promise<void> {
  try { pintar(await fn()); if (depois !== undefined) avisar(depois); }
  catch (err) { if (view !== null) pintar(view); avisar(ipcErrorText(err), false); }
}
function copiar(texto: string, oQue: string): void {
  void navigator.clipboard.writeText(texto).then(() => avisar(`${oQue} copiado. Cole no cliente e reconecte.`), () => avisar("Não consegui copiar.", false));
}

/* ---------- O que o cliente vê: um interruptor por grupo de ferramentas deste app ---------- */
const gruposInputs = new Map<GrupoMcp, HTMLInputElement>();
function montarGrupos(): void {
  if (gruposInputs.size > 0) return;
  gruposEl.append(el("p", "mcp-grupos-titulo", "O que o cliente vê"));
  for (const g of gruposDoApp(ctx.caps)) {
    const rotulo = el("label", "switch switch-row");
    const input = el("input"); input.type = "checkbox"; input.dataset["grupo"] = g.id;
    rotulo.append(input, el("span", "track"), el("span", "switch-label", g.rotulo));
    gruposEl.append(rotulo, el("p", "hint", g.libera));
    gruposInputs.set(g.id, input);
    input.addEventListener("change", () => {
      // Os grupos que este app nem mostra seguem como estavam (as ferramentas deles já não existem aqui).
      const atuais = view?.grupos ?? null;
      const lista = GRUPOS_MCP.map((x) => x.id).filter((id) => { const i = gruposInputs.get(id); return i === undefined ? grupoLigado(atuais, id) : i.checked; });
      void agir(() => window.meuBot.controleRemotoGrupos(normalizarGruposMcp(lista)), `${g.rotulo}: ${input.checked ? "ligado" : "desligado"}. ${AVISO_RECONECTAR}`);
    });
  }
  gruposEl.append(el("p", "hint mcp-grupos-aviso", AVISO_RECONECTAR));
}
function pintarGrupos(v: ControleRemotoView): void {
  montarGrupos();
  for (const [id, input] of gruposInputs) input.checked = grupoLigado(v.grupos, id);
}

/* ---------- O adicional: com ele, os controles; sem ele (nem o Pro), a oferta no lugar ---------- */
let ofertaInfo: string | null = null;
let ofertaOcupada = false;
/** O subtítulo da seção: o estado do servidor da pessoa, ou, sem o adicional, que é um adicional (e o preço). */
function pintarResumo(e: ReturnType<typeof estadoDoControleExterno>): void {
  if (e !== null && !e.liberado) { sumEl.textContent = resumoDaOferta(e); return; }
  const v = view;
  sumEl.textContent = v === null || !v.ligado ? SUM_PADRAO : v.rodando ? `ligado em ${v.url}` : "ligado, mas sem subir";
}
function pintarAdicional(): void {
  const e = estadoDoControleExterno();
  const liberado = e !== null && e.liberado;
  controlesEl.hidden = !liberado;
  ofertaEl.hidden = liberado;
  pintarResumo(e);
  if (liberado) { ofertaInfo = null; return; }
  // A linha de retorno de uma ação nos controles ("Terminais: ligado…") não vale mais embaixo da oferta.
  if (avisoTimer !== null) clearTimeout(avisoTimer);
  avisoTimer = null; avisoEl.hidden = true;
  if (e === null) { ofertaEl.replaceChildren(el("p", "hint", "Vendo a sua conta…")); return; }
  // Aqui só a oferta (sem o direito): o módulo da máquina não entra na conta.
  const v = cartaoControleExterno(e, "fora");
  const partes: HTMLElement[] = [el("p", "hint", ofertaDaSecao(e))];
  if (view?.ligado === true) partes.push(el("p", "hint", AVISO_DE_QUEM_ESTAVA_LIGADO));
  const acoes = el("div", "mcp-oferta-acoes");
  for (const a of v.acoes) {
    const b = el("button", `btn ${a.principal ? "btn-primary" : "btn-ghost"} btn-small`, a.rotulo); b.type = "button"; b.disabled = ofertaOcupada;
    b.addEventListener("click", () => { void agirNaOferta(a.acao, v.caminho); });
    acoes.append(b);
  }
  partes.push(acoes);
  if (ofertaInfo !== null) partes.push(el("p", "hint", ofertaInfo));
  ofertaEl.replaceChildren(...partes);
}
async function agirNaOferta(acao: string, caminho: string): Promise<void> {
  ofertaOcupada = true; ofertaInfo = null; pintarAdicional();
  try {
    if (acao === "marketplace") await window.meuBot.contaAbrirConsole(caminho);
    else if (acao === "assinar") {
      const r = await assinarControleExterno();
      if (r.ok) ofertaInfo = "O pagamento abriu no navegador. Depois de pagar, clique em Já assinei: conferir.";
      else if (r.motivo === "ja-tem") { const e = await conferirControleExterno(); if (!e.liberado) ofertaInfo = "A sua conta já tem o adicional, mas ainda não chegou aqui; confira de novo daqui a pouco."; }
      else ofertaInfo = `Não deu para abrir o pagamento: ${r.erro}.`;
    } else if (acao === "conferir") {
      const e = await conferirControleExterno();
      if (!e.liberado) ofertaInfo = "A assinatura ainda não chegou à sua conta. A confirmação do pagamento pode levar alguns minutos; confira de novo daqui a pouco.";
    }
  } catch (err) { ofertaInfo = `Não consegui: ${ipcErrorText(err)}`; }
  ofertaOcupada = false; pintarAdicional();
}

/** A explicação da seção fala só do que este app tem (sem o Navegador ou o WhatsApp que a ficha tirou). */
function pintarTextos(): void {
  const c = ctx.caps;
  const t = textosDoControle({ navegador: c.chat && c.navegador && c.paginaUnica === null && paginaDoApp(c.semPaginas, "navegador"), whatsapp: temWhatsapp(c.semPaginas) });
  $<HTMLElement>("mcp-oque").textContent = t.oQue;
  $<HTMLElement>("mcp-execucao-rotulo").textContent = t.rotuloExecucao;
  $<HTMLElement>("mcp-execucao-hint").textContent = t.execucao;
}

/** Ao abrir as Configurações: lê o estado atual (o main é a fonte da verdade). */
export function carregarControleRemoto(): void {
  pintarTextos();
  pintarAdicional();
  void relerControleExterno();
  void window.meuBot.controleRemotoStatus().then(pintar).catch((err: unknown) => { statusEl.textContent = `Não consegui ler: ${ipcErrorText(err)}`; statusEl.className = "hint bad"; });
}

/** Liga eventos uma vez; o renderer chama junto das outras partes das Configurações. */
export function ligarControleRemoto(): void {
  ligadoInput.addEventListener("change", () => { const ligar = ligadoInput.checked; void agir(() => window.meuBot.controleRemotoLigar(ligar), ligar ? "Ligado. Clique em Instalar no cliente que vai usar o app." : "Desligado. A chave fica guardada; religar não pede configuração nova."); });
  execucaoInput.addEventListener("change", () => { const ligar = execucaoInput.checked; void agir(() => window.meuBot.controleRemotoExecucao(ligar), ligar ? "Comandos e código liberados para o cliente." : "Comandos e código bloqueados; o cliente continua lendo e navegando."); });
  mostrarBtn.addEventListener("click", () => { mostrando = !mostrando; if (view !== null) pintar(view); });
  copiarTokenBtn.addEventListener("click", () => { if (view !== null && view.token !== "") copiar(view.token, "Chave"); });
  regenerarBtn.addEventListener("click", () => { void agir(() => window.meuBot.controleRemotoRegenerar(), "Nova chave gerada; a anterior parou de valer. Clique em Atualizar nos clientes instalados."); });
  const aplicarPorta = (): void => {
    const porta = Number(portaInput.value);
    if (view !== null && porta === view.porta) return;
    if (!Number.isInteger(porta) || porta < 1024 || porta > 65535) { portaHint.textContent = "use um número de 1024 a 65535"; portaHint.className = "hint bad"; return; }
    void agir(() => window.meuBot.controleRemotoPorta(porta), `Porta ${porta} em uso; clique em Atualizar nos clientes instalados.`);
  };
  portaInput.addEventListener("change", aplicarPorta);
  portaInput.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); aplicarPorta(); } });
  copiarClaudeBtn.addEventListener("click", () => { if (view !== null && view.configClaudeCode !== "") copiar(view.configClaudeCode, "Comando do Claude Code"); });
  copiarCursorBtn.addEventListener("click", () => { if (view !== null && view.configCursor !== "") copiar(view.configCursor, "Trecho do mcp.json do Cursor"); });
  const instalar = (cliente: ClienteMcp, botao: HTMLButtonElement): void => {
    const atualizar = botao.textContent === "Atualizar";
    const depois = cliente === "cursor" ? "Abri o Cursor: confirme a instalação lá. O estado aqui atualiza quando você voltar." : `Claude Code ${atualizar ? "atualizado" : "instalado"}. Numa sessão já aberta, rode /mcp para reconectar.`;
    botao.disabled = true;
    void agir(() => window.meuBot.controleRemotoInstalar(cliente), depois);
  };
  instalarClaudeBtn.addEventListener("click", () => instalar("claude-code", instalarClaudeBtn));
  instalarCursorBtn.addEventListener("click", () => instalar("cursor", instalarCursorBtn));
  removerClaudeBtn.addEventListener("click", () => { removerClaudeBtn.disabled = true; void agir(() => window.meuBot.controleRemotoRemover("claude-code"), "Removido do Claude Code."); });
  // Instalar no Cursor termina lá (a pessoa confirma): ao voltar para o app, relê o estado das configs.
  window.addEventListener("focus", () => { if (view !== null) carregarControleRemoto(); });
  window.meuBot.on("controle-remoto:changed", pintar);
  aoMudarControleExterno(pintarAdicional);
}
