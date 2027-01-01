import type { BackendModel, ClaudeAuthInfo, ContasClaudeView, ClaudeLoginEvent } from "../../shared/ipc";
import { MODELO_PADRAO, ehPerfilClaude } from "../../shared/modelos.js";
import { type AcaoDaConta, type CartaoDeConta, type MedidaDeUso, type TomDoRecado, AVISO_DO_RODIZIO, LOGIN_PENDENTE_NAO_PAROU, botaoDeAdicionar, cartoesDeConta, chaveDoCartao, claudeResponde, linhaDoClaude, soPelasContas, lerOcultas, separarOcultas, contagemDasContas, explicacoesDoRodizio, avisoContaExigidaNoChat, avisoSemConta, classeDoRecado, eventoTexto, faltaAContaPropria, rodizioParaQuem, regrasDoRodizio, sairEConferir, situacaoNoRodizio, textoDaConferencia, textoDaEntrega, textoDaRetirada } from "../lib/contas-claude.js";
import { byId as $, el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { botaoComIcone, cartaoRecolhido, faixaDeAviso, faixaDoResultado, secao, selo } from "../admin/pecas.js";
import { confereContasDoRodizio, contaDoClaudeTravada, SO_SUPER_TIRA_CONTA, tiraContaDoRodizio } from "../lib/pagina-unica.js";
import { aoMudarConta, papelDaConta } from "../conta/conta.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { hostLabel } from "../lib/probe-text.js";
import { TUTORIAIS, type Tutorial } from "../lib/tutoriais.js";
import type { Tab } from "../renderer.js";
import { ctx } from "../app/ctx.js";
import { adicionarNaLista, soComAsMaisContas } from "../lib/contas-claude-adicional-core.js";
import { MODULO_CONTAS_CLAUDE, moduloDoAppNaMaquina } from "../../shared/modulos-do-app.js";
import { aoMudarMaisContas, estadoDasMaisContas } from "./contas-claude-adicional.js";
import { registrarFonte } from "../tutoriais/fontes.js";
import { fallbackOrderText, fallbackReserve, opcoesDePrimario, primarioNaCorrente } from "../lib/fallback.js";
import { registrarPassos } from "../tutoriais/passos.js";

// ---- Entrar no Claude Code: roda `claude auth login` na máquina, abre o link e recebe o código. Um estado só
// (clState) pintado em dois conjuntos de controles: o passo 1 do tutorial "Entrar no Claude Code" (dentro da
// aba, criado uma vez e reanexado a cada repintura, para o campo do código não perder o que foi digitado) e o
// modal #cl-dialog, que fica para quem já concluiu o tutorial e quer trocar de conta.
const clDialog = $<HTMLDialogElement>("cl-dialog");
const clClose = $<HTMLButtonElement>("cl-close");
interface LoginControls { box: HTMLElement; status: HTMLElement; open: HTMLButtonElement; codeRow: HTMLElement; code: HTMLInputElement; send: HTMLButtonElement; log: HTMLElement; start: HTMLButtonElement; cancel: HTMLButtonElement | null }
const clState = { running: false, url: null as string | null, needCode: false, status: "", log: [] as string[], result: null as "ok" | "fail" | null };
const clModal: LoginControls = { box: clDialog, status: $<HTMLElement>("cl-status"), open: $<HTMLButtonElement>("cl-open"), codeRow: $<HTMLElement>("cl-code-row"), code: $<HTMLInputElement>("cl-code"), send: $<HTMLButtonElement>("cl-send"), log: $<HTMLElement>("cl-log"), start: $<HTMLButtonElement>("cl-start"), cancel: null };
function buildLoginControls(): LoginControls {
  const box = el("div", "guide-login");
  const status = el("p", "hint");
  const start = el("button", "btn btn-primary btn-small", "Entrar"); start.type = "button";
  const cancel = el("button", "btn btn-ghost btn-small", "Cancelar"); cancel.type = "button";
  const open = el("button", "btn btn-ghost btn-small", "abrir o link de novo"); open.type = "button";
  const actions = el("div", "actions"); actions.append(start, cancel, open);
  const codeRow = el("div", "row"); codeRow.hidden = true;
  const code = el("input") as HTMLInputElement; code.type = "text"; code.autocomplete = "off"; code.spellcheck = false; code.placeholder = "cole o código aqui";
  const send = el("button", "btn btn-primary btn-small", "Enviar código"); send.type = "button";
  const label = el("label", "grow", "Código de autorização"); label.append(code);
  codeRow.append(label, send);
  const log = el("pre", "log"); log.hidden = true;
  box.append(status, actions, codeRow, log);
  return { box, status, start, cancel, open, codeRow, code, send, log };
}
export const clGuide: LoginControls = buildLoginControls();
const CL_INTRO = (): string => `Máquina: ${hostLabel(ctx.windowHost)}. Abre o link de autorização no navegador; você entra na conta e cola aqui o código que aparece.`;

/** Pinta um conjunto de controles a partir do clState; só textos, hidden e classes (nunca cria nós). */
export function paintLoginControls(c: LoginControls, variant: "modal" | "guide"): void {
  c.status.textContent = clState.status === "" ? CL_INTRO() : clState.status;
  c.open.hidden = clState.url === null || clState.result === "ok";
  c.codeRow.hidden = !clState.needCode;
  c.log.hidden = clState.log.length === 0; c.log.textContent = clState.log.join("\n");
  c.start.hidden = clState.running || clState.result === "ok";
  c.start.textContent = clState.result === "fail" ? "Tentar de novo" : variant === "guide" ? "Entrar" : "Começar";
  c.start.classList.toggle("pulse", variant === "guide" && !c.start.hidden);
  if (c.cancel !== null) c.cancel.hidden = !clState.running;
  if (variant === "modal") clClose.textContent = clState.running ? "Cancelar" : "Fechar";
}
function paintClaudeLogin(): void { paintLoginControls(clModal, "modal"); paintLoginControls(clGuide, "guide"); }

/** A conta do login em andamento (ou do último): null = o login padrão da máquina. */
let loginDaConta: string | null = null;
/** Login do Claude Code na máquina; com `contaId`, numa conta isolada (CLAUDE_CONFIG_DIR dela), mesmo fluxo de link + código. */
async function runClaudeLogin(contaId: string | null = null): Promise<void> {
  if (clState.running) return;
  loginDaConta = contaId;
  clState.running = true; clState.result = null; clState.url = null; clState.needCode = false; clState.log = []; clState.status = "Iniciando o login na máquina…";
  paintClaudeLogin();
  try { if (contaId === null) await window.meuBot.claudeLogin(); else await window.meuBot.contasClaudeEntrar(contaId); } catch (err) { clState.status = `✗ ${ipcErrorText(err)}`; clState.result = "fail"; }
  finally { clState.running = false; clState.needCode = false; paintClaudeLogin(); if (contaId !== null) void refreshContasClaude(); }
}
function submitClaudeCode(c: LoginControls): void {
  const code = c.code.value.trim();
  if (code === "") return;
  c.send.disabled = true;
  void window.meuBot.claudeLoginCode(code).then((ok) => {
    if (ok) { clState.status = "Código enviado; conferindo o login…"; clModal.code.value = ""; clGuide.code.value = ""; }
    else clState.status = "✗ não há login em andamento; clique em Entrar.";
  }).finally(() => { c.send.disabled = false; paintClaudeLogin(); });
}
function wireLogin(c: LoginControls): void {
  c.start.addEventListener("click", () => { void runClaudeLogin(); });
  c.send.addEventListener("click", () => submitClaudeCode(c));
  // Enter manda o código; stopPropagation para os atalhos globais (Cmd+K, Esc…) não dispararem enquanto digita.
  c.code.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); submitClaudeCode(c); } ev.stopPropagation(); });
  c.open.addEventListener("click", () => { if (clState.url !== null) void window.meuBot.openExternal(clState.url); });
  if (c.cancel !== null) c.cancel.addEventListener("click", () => { if (clState.running) void window.meuBot.claudeLoginCancel(); });
}

/** Modal do login (trocar de conta quando o tutorial 1 já foi concluído). */
function openClaudeLogin(): void {
  if (!clState.running) { clState.status = ""; clState.log = []; clState.url = null; clState.needCode = false; clState.result = null; clModal.code.value = ""; }
  paintClaudeLogin();
  if (!clDialog.open) clDialog.showModal();
}
const CLAUDE_TUTORIAL = TUTORIAIS.find((t) => t.id === "claude-login") as Tutorial;
/**
 * Porta única para "Entrar no Claude Code": enquanto o tutorial 1 não foi concluído, abre o guia (o botão
 * Entrar pulsa no passo 1; nada roda sozinho); concluído, é trocar de conta: o modal, que já começa o login.
 */
export function enterClaude(): void {
  if (ctx.caps.install && !ctx.tutorialDone(CLAUDE_TUTORIAL)) { ctx.tutNext = false; ctx.openGuide(CLAUDE_TUTORIAL); return; }
  openClaudeLogin(); void runClaudeLogin();
}

/** Erro/aviso que indica Claude Code deslogado: a notice ganha o botão "Entrar no Claude Code". */
const LOGGED_OUT_RE = /not logged in|please run \/?login|deslogad|não está logado/i;
/** Hosts http(s) citados no resumo de uma ferramenta do Navegador (url do `abrir`, por exemplo). */
export function navHostsIn(summary: string): string[] {
  const out = new Set<string>();
  for (const m of summary.matchAll(/https?:\/\/[^\s"'\\)]+/g)) { try { out.add(new URL(m[0]).hostname.toLowerCase()); } catch { /* não é url */ } }
  return [...out];
}
/**
 * O agente navegou neste turno: o que ele descobriu vale uma skill (do REA do Rambox nada disto; é do meu-bot).
 * Balão no fim da resposta: atualizar uma skill da máquina que combine com os sites visitados (nome/descrição
 * citam o host, um pedaço dele ou o título da aba) ou criar uma do zero a partir desta conversa. "Agora não" fecha.
 */
export function offerSkillFromTurn(tab: Tab): void {
  // O turno que era o próprio pedido de skill não oferece outra (senão cada clique gerava mais um balão).
  const lastUser = [...tab.messagesEl.querySelectorAll(".msg-user")].pop()?.textContent ?? "";
  if (/^(Crie uma skill nova|Atualize a skill)/.test(lastUser)) return;
  // Um balão por conversa à vista: o anterior sai.
  for (const old of tab.messagesEl.querySelectorAll(".skill-offer")) old.remove();
  const sites = [...tab.navSitesTurn].filter((s) => s !== "*");
  const label = sites.length > 0 ? sites.join(", ") : "o site aberto";
  const tokens = new Set<string>();
  for (const s of sites) { tokens.add(s); for (const part of s.split(".")) if (part.length >= 4 && !["google", "com", "www", "app", "mail"].includes(part)) tokens.add(part); for (const t of ctx.navTabs) { let h = ""; try { h = new URL(t.url).hostname.toLowerCase(); } catch { continue; } if (h === s) for (const w of t.title.toLowerCase().split(/[^a-z0-9à-ú]+/)) if (w.length >= 5) tokens.add(w); } }
  if (sites.some((s) => s.includes("google"))) tokens.add("gmail");
  const skills = (ctx.objectiveState?.skills ?? []).filter((sk) => !sk.objective);
  const matches = skills.filter((sk) => { const hay = `${sk.name} ${sk.description}`.toLowerCase(); return [...tokens].some((t) => hay.includes(t)); }).slice(0, 2);
  const box = el("div", "notice skill-offer");
  box.append(el("span", "", `O agente usou o Navegador em ${label}. Quer guardar o que ele aprendeu numa skill, para a próxima vez ir direto? `));
  const row = el("div", "skill-offer-row");
  const ask = (text: string): void => { box.remove(); void ctx.sendText(tab, text); };
  for (const sk of matches) {
    const b = el("button", "btn btn-ghost btn-small", `Atualizar «${sk.name}»`); b.type = "button";
    b.addEventListener("click", () => ask(`Atualize a skill "${sk.name}" (o SKILL.md dela nesta máquina) com o que você aprendeu nesta conversa sobre ${label}: o caminho que funcionou passo a passo, o que falhou e por quê, urls, seletores e rótulos úteis. Acrescente numa seção "Diário" com a data de hoje; não repita o que já está lá e não apague nada. No fim, me diga em uma linha o que mudou.`));
    row.append(b);
  }
  const create = el("button", "btn btn-primary btn-small", matches.length > 0 ? "Criar outra skill do zero" : "Criar uma skill do zero"); create.type = "button";
  create.addEventListener("click", () => ask(`Crie uma skill nova em ~/.claude/skills/<nome-curto-em-kebab-case>/SKILL.md (frontmatter com name e description, como as outras skills desta máquina) com o que você aprendeu nesta conversa sobre ${label}: quando usar, o caminho que funcionou passo a passo, o que falhou e por quê, urls, seletores e rótulos úteis, e uma seção "Diário" com a data de hoje. Escolha o nome pelo site e pela tarefa. No fim, me diga o nome do arquivo e, em uma linha, o que ela ensina.`));
  const no = el("button", "btn btn-ghost btn-small", "Agora não"); no.type = "button"; no.addEventListener("click", () => box.remove());
  row.append(create, no);
  box.append(row);
  tab.messagesEl.appendChild(box);
  ctx.scrollToBottom(tab, false);
}
export function offerClaudeLogin(tab: Tab, text: string): void {
  if (!LOGGED_OUT_RE.test(text)) return;
  const box = el("div", "notice notice-warn");
  box.append(el("span", "", "O Claude Code desta máquina está deslogado. "));
  const btn = el("button", "btn btn-ghost btn-small", "Entrar no Claude Code");
  btn.type = "button";
  btn.addEventListener("click", () => enterClaude());
  box.append(btn);
  tab.messagesEl.appendChild(box);
  ctx.scrollToBottom(tab, false);
}

// ---- Linha "Claude Code" na lista de conversas: conta logada, sair (para entrar com outra) ou entrar.
const clLine = $<HTMLDivElement>("cl-line");
const clLineText = $<HTMLSpanElement>("cl-line-text");
const clLineBtn = $<HTMLButtonElement>("cl-line-btn");
export let clAuth: ClaudeAuthInfo | null = null;
// As contas do Claude na máquina (rodízio ao bater o limite de uso): o backend (contas-claude.js) é o dono do registro;
// aqui só se mostra e se manda comandos.
let contasClaude: ContasClaudeView | null = null;

function paintClaudeLine(): void {
  if (clAuth === null) { clLine.hidden = true; return; }
  clLine.hidden = false;
  // Ligada quando o Claude responde: o login padrão, o Global ou as contas adicionadas (claudeResponde).
  clLine.className = `wa-line cl-line ${claudeResponde(clAuth) === true ? "on" : "off"}`;
  // Global do admin: mostra que está nele, sem "sair" (a gestão é do admin) e sem e-mail: as contas são do admin e
  // aparecem embaixo só pelo número.
  if (clAuth.global === true) {
    // Claude Code Compartilhado: quem precisa de uma conta própria no rodízio e não tem vê isso aqui, antes de escrever.
    const regras = regrasDoRodizio(contasClaude);
    const falta = faltaAContaPropria(regras);
    if (falta) clLine.className = "wa-line cl-line off";
    // "global" é uma etiqueta na ponta da linha (lateral nova). O texto corrido continua "Claude Code · global": o
    // separador fica no DOM (a lateral nova o esconde, a de antes mostra a frase como sempre) e é o que um leitor lê.
    if (falta) clLineText.textContent = "Claude Code · falta a sua conta";
    else clLineText.replaceChildren("Claude Code", el("span", "linha-sep", " · "), el("span", "linha-etiqueta", "global"));
    clLine.title = falta ? "Para usar o Claude Code Compartilhado, entre com a sua conta do Claude. Clique para ver como."
      : regras?.aceitaContas === true ? "Esta máquina responde pelo rodízio do Claude Code Compartilhado: as contas de todos os participantes. Clique para ver as contas."
      : "Esta máquina responde pelo Claude Code Global do admin. Só o admin mexe nele; uma conta própria fica como reserva (tutorial 2).";
    clLineBtn.hidden = true;
    return;
  }
  // Máquina do produto (app que abre direto nela): logada, a linha só oferece "sair" ao super admin. Só com as contas
  // adicionadas (sem o login padrão) não há botão: o Claude já responde e o clique na linha abre as contas.
  const linha = linhaDoClaude(clAuth);
  clLineBtn.hidden = linha.botao === null || (clAuth.loggedIn && contaDoClaudeTravada(ctx.caps, papelDaConta()));
  clLine.title = linha.dica;
  clLineText.textContent = linha.texto;
  clLineBtn.textContent = linha.botao ?? "";
  clLineBtn.title = linha.botao === "sair" ? "Sai da conta do Claude Code nesta máquina e abre o login para entrar com outra" : "Abre o login do Claude Code nesta máquina";
}

/** Consulta a conta na máquina; o tutorial 1 e a lateral seguem o resultado (é aqui que o e-mail chega). */
export async function refreshClaudeLine(): Promise<void> {
  try { clAuth = await window.meuBot.claudeAuth(); } catch { clAuth = null; }
  paintClaudeLine();
  if (ctx.tutorialsReady) ctx.paintGuide();
  // No global, a lista das contas do rodízio vem junto com as contas da máquina. Com contas adicionadas, a lista
  // também vem já: é dela que o tutorial 2 sabe que está concluído, sem esperar alguém abri-lo.
  if (clAuth?.global === true || (clAuth?.contas ?? 0) > 0) void refreshContasClaude();
}

// ---- Contas do Claude na máquina: lista e controles no guia do tutorial 1.
/** A vista atual, para o guia (tutorial das contas) saber quantas extras estão logadas e se já houve troca. */
export const contasClaudeView = (): ContasClaudeView | null => contasClaude;
/** O recado do cartão das contas, com o tom: o que deu certo sai em verde, o erro em vermelho (classeDoRecado). */
/** O recado da última ação. `noTopo`: sai logo abaixo do título, junto do botão que o causou ("Conferir tudo"), e não no fim da lista. */
let contasMsg: { text: string; tom: TomDoRecado; noTopo?: true } | null = null;
/** O "Conferir tudo" está rodando: o botão diz isso enquanto a máquina lê as contas. */
let conferindo = false;
let contasOcupado = false;
/** O botão de adicionar está no meio do caminho dele (soltando um login pendente, criando a conta, no login dela, entregando). */
let adicionando = false;
export async function refreshContasClaude(): Promise<void> {
  try { contasClaude = await window.meuBot.contasClaude(); } catch { contasClaude = null; }
  paintClaudeLine();
  if (ctx.tutorialsReady) ctx.paintGuide();
}
/** Roda uma ação do backend e repinta; erro vira recado na seção. */
async function acaoContaClaude(run: () => Promise<ContasClaudeView | null>): Promise<void> {
  if (contasOcupado) return;
  contasOcupado = true; contasMsg = null; ctx.paintGuide();
  try { const v = await run(); if (v !== null) contasClaude = v; else contasMsg = { text: "o backend desta máquina não respondeu (atualize o backend no seletor)", tom: "bad" }; }
  catch (err) { contasMsg = { text: ipcErrorText(err), tom: "bad" }; }
  finally { contasOcupado = false; paintClaudeLine(); ctx.paintGuide(); }
}
/** "Sair" do Login padrão: logout na máquina, tutorial 1 de volta ao passo 1, e a lista relida para o cartão mostrar deslogada. */
async function sairDoLoginPadrao(): Promise<void> {
  if (contasOcupado || clState.running) return;
  if (contaDoClaudeTravada(ctx.caps, papelDaConta())) return;
  // O logout roda aqui, dentro da ação do cartão: se falhar, o motivo aparece no próprio cartão (contasMsg). O
  // resetTutorial sozinho guardava o erro na tela dos Tutoriais, e quem clicou em "Sair" não via nada.
  let saiu = false;
  await acaoContaClaude(async () => {
    const v = await sairEConferir({ sair: () => logoutClaude(false), aindaLogada: () => clAuth?.loggedIn === true, conferir: () => window.meuBot.contasClaudeConferir("padrao") });
    saiu = true;
    return v;
  });
  // Só com o logout feito o tutorial 1 volta ao passo 1 (o logout que ele repete não muda nada numa conta já deslogada).
  if (saiu) await ctx.resetTutorial(CLAUDE_TUTORIAL);
}
/**
 * Antes de abrir o login de uma conta nova: se há outro login esperando o código (o do tutorial 1, uma janela fechada
 * no meio), cancela aquele e espera a máquina soltar. false = não parou; o cartão diz o que fazer.
 */
async function soltarLoginPendente(): Promise<boolean> {
  if (!clState.running) return true;
  try { await window.meuBot.claudeLoginCancel(); } catch { /* o laço abaixo diz se parou */ }
  for (let i = 0; i < 80 && clState.running; i += 1) await new Promise((r) => setTimeout(r, 100));
  if (!clState.running) return true;
  contasMsg = { text: LOGIN_PENDENTE_NAO_PAROU, tom: "bad" }; ctx.paintGuide();
  return false;
}
/** Cria a conta isolada e já abre o login nela (modal do tutorial 1, com link + código). */
async function adicionarContaClaude(): Promise<void> {
  if (contasOcupado || adicionando) return;
  adicionando = true; ctx.paintGuide();
  try { await adicionarContaClaudeJa(); } finally { adicionando = false; ctx.paintGuide(); }
}
async function adicionarContaClaudeJa(): Promise<void> {
  if (!(await soltarLoginPendente())) return;
  let nova: string | null = null;
  await acaoContaClaude(async () => { const r = await window.meuBot.contasClaudeCriar(""); if (r !== null) nova = r.contas.find((c) => !c.logada && !c.padrao && r.atual !== c.id)?.id ?? null; return r; });
  // Espera o login: enquanto ele roda, `adicionando` segura o botão (é o login deste botão, não um pendente de outro lugar).
  if (nova !== null) { openClaudeLogin(); await runClaudeLogin(nova); }
}
// ---- Claude Code Compartilhado: a conta que a pessoa entra vai para o rodízio de todos (só o admin a tira de lá).
/** O aviso "antes de entrar" aberto no cartão: `nova` = adicionar a minha conta; um id = pôr no rodízio a conta que já está aqui. */
let avisoDoRodizio: { conta: string | null } | null = null;
/** O login em andamento é o de uma conta que vai para o rodízio: o recado na conversa é o da entrega, não o do login. */
let loginParaORodizio = false;
/** A conta isolada que ficou sem login de uma tentativa anterior: a próxima tentativa continua nela, sem criar outra. */
const contaSemLogin = (v: ContasClaudeView | null): string | null => v?.contas.find((c) => c.global !== true && !c.padrao && !c.logada)?.id ?? null;
/** Entrega a conta `id` ao rodízio e mostra o resultado no cartão (e, aceita, na conversa aberta). */
async function entregarAoRodizio(id: string, descartar: boolean): Promise<void> {
  if (contasOcupado) return;
  contasOcupado = true; contasMsg = { text: "Pondo a conta no rodízio…", tom: "andamento" }; ctx.paintGuide();
  try {
    const r = await window.meuBot.contasClaudeCompartilhar(id, descartar);
    if (r.contas !== null) contasClaude = r.contas;
    const t = textoDaEntrega(r);
    contasMsg = { text: t.text, tom: t.ok ? "ok" : "bad" };
    const tab = ctx.active();
    if (r.ok && tab !== null) ctx.addNotice(tab, `${t.text} Pode mandar a próxima mensagem.`, "info");
  } catch (err) { contasMsg = { text: `✗ ${ipcErrorText(err)}`, tom: "bad" }; }
  finally { contasOcupado = false; paintClaudeLine(); ctx.paintGuide(); void refreshClaudeLine(); }
}
/** Super admin: tira do rodízio de todos a conta de número `n` e mostra o resultado no cartão. Quem decide é a máquina. */
async function tirarDoRodizio(n: number): Promise<void> {
  if (contasOcupado) return;
  contasOcupado = true; contasMsg = { text: `Tirando a Conta ${n} do rodízio…`, tom: "andamento" }; ctx.paintGuide();
  try {
    const r = await window.meuBot.contasClaudeTirarDoRodizio(n);
    if (r.contas !== null) contasClaude = r.contas;
    const t = textoDaRetirada(r);
    contasMsg = { text: t.text, tom: t.ok ? "ok" : "bad" };
  } catch (err) { contasMsg = { text: `✗ ${ipcErrorText(err)}`, tom: "bad" }; }
  finally { contasOcupado = false; paintClaudeLine(); ctx.paintGuide(); void refreshClaudeLine(); }
}
/**
 * Super admin: "Conferir tudo". A máquina relê agora o uso (sessão e semana) de todas as contas e a lista volta com os
 * números novos. Quem decide se ele pode é a máquina; conta que não respondeu fica como estava.
 */
async function conferirTudo(): Promise<void> {
  if (contasOcupado) return;
  // O recado fica no topo, ao lado do botão: no fim da lista, com dez contas no meio, a pessoa não o veria.
  contasOcupado = true; conferindo = true; contasMsg = { text: "A máquina está lendo o uso de cada conta; leva alguns segundos.", tom: "andamento", noTopo: true }; ctx.paintGuide();
  try {
    const r = await window.meuBot.contasClaudeConferirTudo();
    if (r.contas !== null) contasClaude = r.contas;
    const t = textoDaConferencia(r);
    contasMsg = { text: t.text, tom: t.ok ? "ok" : "bad", noTopo: true };
  } catch (err) { contasMsg = { text: `✗ ${ipcErrorText(err)}`, tom: "bad", noTopo: true }; }
  finally { contasOcupado = false; conferindo = false; paintClaudeLine(); ctx.paintGuide(); void refreshClaudeLine(); }
}
/** "Adicionar a minha conta ao rodízio": cria a conta isolada (ou retoma a que ficou sem login), abre o login e, logada, entrega. */
async function adicionarAoRodizio(): Promise<void> {
  if (contasOcupado || adicionando) return;
  adicionando = true; ctx.paintGuide();
  try { await adicionarAoRodizioJa(); } finally { adicionando = false; ctx.paintGuide(); }
}
async function adicionarAoRodizioJa(): Promise<void> {
  if (!(await soltarLoginPendente())) return;
  let id = contaSemLogin(contasClaude);
  if (id === null) await acaoContaClaude(async () => { const r = await window.meuBot.contasClaudeCriar(""); id = contaSemLogin(r); return r; });
  if (id === null) return;
  loginParaORodizio = true;
  try { openClaudeLogin(); await runClaudeLogin(id); await refreshContasClaude(); }
  finally { loginParaORodizio = false; }
  // Só com a conta logada de verdade (relida da máquina) ela segue; login cancelado fica para a próxima tentativa.
  if (contasClaude?.contas.find((c) => c.id === id)?.logada !== true) return;
  await entregarAoRodizio(id, true);
}
/** O aviso antes de a conta entrar no rodízio, com a confirmação. */
function renderAvisoDoRodizio(box: HTMLElement, alvo: { conta: string | null }): void {
  const botao = botaoDeAdicionar({ ocupado: contasOcupado || adicionando, loginPendente: clState.running });
  const nota = el("div", "guide-note"); nota.append(el("strong", "", "Antes de entrar"));
  for (const linha of AVISO_DO_RODIZIO) nota.append(el("div", "hint", linha));
  const acts = el("div", "actions");
  const sim = el("button", "btn btn-primary btn-small", alvo.conta === null ? "Entendi, entrar com a minha conta" : "Entendi, pôr no rodízio"); sim.type = "button"; sim.disabled = alvo.conta === null ? botao.travado : contasOcupado || clState.running;
  sim.addEventListener("click", () => { avisoDoRodizio = null; if (alvo.conta === null) void adicionarAoRodizio(); else void entregarAoRodizio(alvo.conta, false); });
  const nao = el("button", "btn btn-ghost btn-small", "Cancelar"); nao.type = "button";
  nao.addEventListener("click", () => { avisoDoRodizio = null; ctx.paintGuide(); });
  if (alvo.conta === null && botao.dica !== null) nota.append(el("div", "hint", botao.dica));
  acts.append(sim, nao); nota.append(acts); box.append(nota);
}
/** Abre o cartão das contas já no aviso de "adicionar a minha conta" (do erro `conta_exigida` na conversa). */
function abrirAdicionarAoRodizio(): void {
  avisoDoRodizio = { conta: null }; contasMsg = null;
  const t = ctx.visibleNow().find((x) => x.id === "contas-claude") ?? TUTORIAIS.find((x) => x.id === "contas-claude");
  if (t !== undefined) ctx.openGuide(t);
  void refreshContasClaude();
}
/**
 * O chat parou em `conta_exigida`: no lugar do erro cru, o motivo e o botão que leva a entrar com a conta. Devolve se
 * tratou (quem chama não mostra o aviso de sempre).
 */
export function offerContaExigida(tab: Tab, code: string | undefined): boolean {
  const aviso = avisoContaExigidaNoChat(code);
  if (aviso === null) return false;
  const box = el("div", "notice notice-warn");
  const entrar = el("button", "btn btn-primary btn-small", "Entrar com a minha conta"); entrar.type = "button";
  entrar.addEventListener("click", () => abrirAdicionarAoRodizio());
  const acoes = el("div", "notice-actions"); acoes.append(entrar);
  box.append(el("strong", "", aviso.title), el("p", "", aviso.text), acoes);
  tab.messagesEl.appendChild(box);
  ctx.scrollToBottom(tab, false);
  void refreshContasClaude();
  return true;
}

/** "Ajustes e histórico" aberto: o guia repinta a cada leitura da máquina, e o cartão não pode fechar sozinho. */
let ajustesAbertos = false;
/** A área "Ocultas" aberta (mesmo motivo do `ajustesAbertos`). */
let ocultasAbertas = false;
/**
 * As contas que a pessoa ocultou da lista, por máquina e só neste computador (localStorage): é a vista dela, a conta
 * segue no rodízio. A chave é a de `chaveDoCartao`.
 */
const chaveDasOcultas = (): string => `contasOcultas:${ctx.windowHost}`;
function contasOcultas(): Set<string> { try { return lerOcultas(localStorage.getItem(chaveDasOcultas())); } catch { return new Set(); } }
function marcarOculta(chave: string, oculta: boolean): void {
  const s = contasOcultas();
  if (oculta) s.add(chave); else s.delete(chave);
  try { if (s.size === 0) localStorage.removeItem(chaveDasOcultas()); else localStorage.setItem(chaveDasOcultas(), JSON.stringify([...s])); } catch { /* opcional */ }
  if (!oculta && s.size === 0) ocultasAbertas = false;
  ctx.paintGuide();
}
/** Quantos botões o cartão terá: as ações e o "Ocultar" (todo cartão de uma conta tem). */
const botoesDoCartao = (k: CartaoDeConta): number => k.acoes.length + (chaveDoCartao(k) !== null ? 1 : 0);

/** Uma barra de uso do cartão da conta: "Sessão ▓▓░░ 42% · 1h20m". null sem dado. */
function medidaDaConta(rotulo: string, m: MedidaDeUso | null): HTMLElement | null {
  if (m === null) return null;
  const linha = el("div", "conta-medida");
  linha.title = `${rotulo}: ${m.pct}% usado${m.prazo !== null ? `; zera em ${m.prazo}` : ""}`;
  const barra = el("div", `conta-barra${m.nivel === null ? "" : ` ${m.nivel}`}`);
  barra.setAttribute("role", "meter"); barra.setAttribute("aria-label", rotulo);
  barra.setAttribute("aria-valuemin", "0"); barra.setAttribute("aria-valuemax", "100"); barra.setAttribute("aria-valuenow", String(m.pct));
  const cheio = el("span"); cheio.style.width = `${m.pct}%`;
  barra.append(cheio);
  linha.append(el("span", "conta-medida-rotulo", rotulo), barra, el("span", "conta-medida-valor", m.prazo !== null ? `${m.pct}% · ${m.prazo}` : `${m.pct}%`));
  return linha;
}

/** O botão de uma ação da conta (`cartoesDeConta` diz quais e em que ordem). As ações são as de sempre; só o desenho mudou. */
function botaoDaAcao(a: AcaoDaConta, k: CartaoDeConta, v: ContasClaudeView): HTMLButtonElement | null {
  const btn = (label: string, title: string, run: () => void): HTMLButtonElement => { const b = el("button", "btn btn-ghost btn-small", label); b.type = "button"; b.title = title; b.disabled = contasOcupado; b.addEventListener("click", run); return b; };
  if (a === "tirar") {
    const n = k.n;
    if (n === null) return null;
    const rem = btn("Remover", `Tira a Conta ${n} do rodízio desta máquina. Se ela for de um participante, ele entra de novo com ela para voltar`, () => {});
    rem.addEventListener("click", () => ctx.armConfirm(rem, "Confirmar? tira do rodízio", () => { void tirarDoRodizio(n); }));
    return rem;
  }
  const c = v.contas.find((x) => x.id === k.id);
  if (c === undefined) return null;
  switch (a) {
    case "por-no-rodizio": { const b = btn("Pôr no rodízio", "Esta conta passa a atender você e os outros participantes; só o administrador a tira de lá", () => { avisoDoRodizio = { conta: c.id }; ctx.paintGuide(); }); b.classList.replace("btn-ghost", "btn-primary"); return b; }
    case "entrar-no-rodizio": return btn("Entrar", "Termina o login desta conta e a põe no rodízio", () => { avisoDoRodizio = { conta: null }; ctx.paintGuide(); });
    case "entrar": return btn("Entrar", "Login do Claude Code nesta conta (link + código)", () => { if (clState.running) return; openClaudeLogin(); void runClaudeLogin(c.padrao ? null : c.id); });
    case "usar-agora": return btn("Usar agora", "Volta a usar esta conta antes da hora (se o limite já passou)", () => { void acaoContaClaude(() => window.meuBot.contasClaudeUsarAgora(c.id)); });
    case "conferir": return btn("Conferir", "Relê login, e-mail e uso desta conta", () => { void acaoContaClaude(() => window.meuBot.contasClaudeConferir(c.id)); });
    case "desligar": return btn("Desligar", "Tira esta conta do rodízio (sem sair dela)", () => { void acaoContaClaude(() => window.meuBot.contasClaudeAtualizar(c.id, { ativa: false })); });
    case "ligar": return btn("Ligar", "Devolve esta conta ao rodízio", () => { void acaoContaClaude(() => window.meuBot.contasClaudeAtualizar(c.id, { ativa: true })); });
    case "sair": {
      // O login padrão não tem pasta para apagar: o "remover" dele é sair do Claude Code da máquina, o mesmo que o
      // "Refazer do zero" do tutorial 1 faz (e o tutorial volta ao passo 1).
      const sair = btn("Sair", "Sai do Claude Code desta máquina (o login padrão) e volta o tutorial 1 ao passo 1; as outras contas ficam", () => {});
      sair.addEventListener("click", () => ctx.armConfirm(sair, "Confirmar? sai do login padrão", () => { void sairDoLoginPadrao(); }));
      return sair;
    }
    case "remover": {
      const rem = btn("Remover", "Apaga a pasta desta conta nesta máquina (o histórico das conversas fica)", () => {});
      rem.addEventListener("click", () => ctx.armConfirm(rem, "Confirmar? apaga o login desta conta", () => { void acaoContaClaude(() => window.meuBot.contasClaudeRemover(c.id)); }));
      return rem;
    }
  }
}

/**
 * O cartão de uma conta: avatar com as iniciais, o título (o e-mail, quando a máquina o mandou) com os selos, as barras
 * de Sessão e Semanal e, à direita, o botão ou a nota. Com mais de um botão, eles ficam numa linha própria, embaixo.
 * `comLado`: alguma conta da lista tem botão ou nota, então todas guardam a coluna da direita e as barras ficam alinhadas.
 */
function cartaoDaConta(k: CartaoDeConta, v: ContasClaudeView, comLado: boolean): HTMLElement {
  const botoes = k.acoes.map((a) => botaoDaAcao(a, k, v)).filter((b): b is HTMLButtonElement => b !== null);
  // "Ocultar" ao lado das ações: tira o cartão só desta lista, neste computador (a conta segue no rodízio).
  const chave = chaveDoCartao(k);
  if (chave !== null) {
    const oc = el("button", "btn btn-ghost btn-small", "Ocultar"); oc.type = "button";
    oc.title = "Esconde esta conta da lista neste computador; ela continua no rodízio. Volta em «Ocultas», no fim da lista";
    oc.addEventListener("click", () => marcarOculta(chave, true));
    botoes.unshift(oc);
  }
  const muitas = botoes.length > 1 || (botoes.length > 0 && k.nota !== null);
  const card = el("div", `conta-cartao${k.emUso ? " em-uso" : ""}${muitas ? " muitas-acoes" : comLado ? " com-lado" : ""}`);
  const avatar = el("span", "conta-avatar", k.iniciais); avatar.setAttribute("aria-hidden", "true");
  const info = el("div", "conta-info");
  const linha = el("div", "conta-linha");
  linha.append(el("strong", "conta-titulo", k.titulo));
  for (const s of k.selos) linha.append(selo(s.texto, s.tom));
  info.append(linha);
  if (k.sub !== null) info.append(el("span", "conta-sub", k.sub));
  card.append(avatar, info);
  const medidas = [medidaDaConta("Sessão", k.sessao), medidaDaConta("Semanal", k.semanal)].filter((m): m is HTMLElement => m !== null);
  if (medidas.length > 0) { const m = el("div", "conta-medidas"); m.append(...medidas); card.append(m); }
  if (botoes.length > 0 || k.nota !== null) {
    const acoes = el("div", "conta-acoes");
    if (k.nota !== null) acoes.append(el("span", "conta-nota", k.nota));
    acoes.append(...botoes);
    card.append(acoes);
  }
  return card;
}

/**
 * A lista "Contas do Claude nesta máquina" do tutorial 2, no desenho de 19 dez 2026: os cartões que explicam o rodízio,
 * o título com a contagem, os avisos em faixa, um cartão por conta, o botão de adicionar e, recolhido, o que se mexe
 * pouco (limiares e últimas trocas). O que cada pessoa vê e pode fazer é decidido em lib/contas-claude.ts.
 */
export function renderContasClaude(box: HTMLElement): void {
  box.classList.add("guia-contas");
  const v = contasClaude;
  const explica = el("div", "guia-explica");
  for (const e of explicacoesDoRodizio(v)) {
    const c = el("div", "guia-explica-cartao");
    const ic = el("span", "guia-explica-icone"); ic.append(icone(e.icone, 18));
    c.append(ic, el("strong", "", e.titulo), el("p", "", e.texto));
    explica.append(c);
  }
  box.append(explica);
  const topo = el("div", "contas-topo");
  const titulo = el("div", "contas-titulo");
  titulo.append(el("h3", "", "Contas do Claude nesta máquina"));
  topo.append(titulo);
  box.append(topo);
  if (v === null) { box.append(faixaDeAviso("aviso", "Lista indisponível: a máquina está fora do ar ou o backend é antigo (atualize no seletor).")); return; }
  // Claude Code Compartilhado: a máquina aceita no rodízio de todos a conta que cada participante entrar.
  const regras = regrasDoRodizio(v);
  const compartilhado = regras?.aceitaContas === true;
  // Máquina do produto: tirar uma conta (sair do login padrão, remover uma conta isolada) é só do super admin.
  const travada = contaDoClaudeTravada(ctx.caps, papelDaConta());
  const superAdmin = papelDaConta() === "super";
  // No Compartilhado, a lista inteira é só do super admin; o participante vê só as contas que ele pôs. O "Remover" do
  // rodízio pede as duas coisas: o papel na conta e a marca da máquina em cada conta.
  const tela = cartoesDeConta(v, { superAdmin, tiraDoRodizio: tiraContaDoRodizio(papelDaConta()), travada, confere: confereContasDoRodizio(papelDaConta()) });
  titulo.append(el("p", "", compartilhado
    ? "As contas são de todos: cada participante entra com a dele, e qualquer uma responde por qualquer um."
    : v.contas.some((c) => c.global === true)
    ? "As do admin respondem primeiro; as suas entram quando elas chegam ao limite."
    : "Valem para as conversas do app, para o agente do WhatsApp e para o Terminal desta máquina."));
  const numeros = contagemDasContas(tela);
  // Ao lado do título: a contagem e, para o super admin (com a marca da máquina), o "Conferir tudo".
  const lado = el("div", "contas-lado");
  if (numeros.length > 0) { const chips = el("div", "adm-selos contas-numeros"); for (const n of numeros) chips.append(selo(n)); lado.append(chips); }
  if (tela.confereTudo) {
    const conf = botaoComIcone("rotate-cw", conferindo ? "Conferindo…" : "Conferir tudo", "btn btn-ghost btn-small contas-conferir");
    conf.title = "Relê agora o uso (sessão e semana) de todas as contas. Sem isto, o de uma conta só muda quando ela responde a alguém";
    conf.disabled = contasOcupado;
    conf.addEventListener("click", () => { void conferirTudo(); });
    lado.append(conf);
  }
  if (lado.childElementCount > 0) topo.append(lado);
  // O recado da ação: o que deu certo e o erro em faixa; o que ainda está em andamento, numa linha sem cor.
  const recado = (m: NonNullable<typeof contasMsg>): HTMLElement => (m.tom === "andamento" ? el("p", classeDoRecado(m.tom), m.text) : faixaDoResultado({ text: m.text, bad: m.tom === "bad" }));
  if (contasMsg !== null && contasMsg.noTopo === true) box.append(recado(contasMsg));
  // A situação da pessoa no rodízio: o que pede ação vai em faixa; cortesia e convite, numa linha. "N contas suas estão
  // no rodízio" (tom ok) não se repete aqui: o passo concluído, a contagem e o selo «sua» já dizem.
  const situacao = situacaoNoRodizio(regras);
  if (situacao !== null && situacao.tone !== "ok") box.append(situacao.tone === "warn" ? faixaDeAviso("aviso", situacao.text) : el("p", "hint", situacao.text));
  // Com as contas do Claude no limite, quem responde é a reserva que a corrente desta máquina tiver (se tiver).
  const aviso = avisoSemConta(v, fallbackReserve(MODELO_PADRAO, ctx.account?.providers ?? [])[0] ?? null);
  if (aviso !== null) box.append(faixaDeAviso("aviso", aviso));
  // O que a pessoa ocultou sai da lista e vai para «Ocultas», no fim; a contagem do topo segue com todas.
  const { tela: visiveis, ocultas } = separarOcultas(tela, contasOcultas());
  const todas = [...visiveis.rodizio, ...visiveis.proprias];
  const comLado = todas.some((k) => k.nota !== null || botoesDoCartao(k) === 1);
  const lista = el("div", "contas-lista");
  for (const k of visiveis.rodizio) lista.append(cartaoDaConta(k, v, comLado));
  // A frase de quem cuida do rodízio fica entre as contas dele e as da pessoa ("as suas contas abaixo").
  if (tela.dica !== null) lista.append(el("p", "hint contas-dica", tela.dica));
  for (const k of visiveis.proprias) lista.append(cartaoDaConta(k, v, comLado));
  box.append(lista);
  if (travada && !compartilhado && v.contas.some((c) => c.global !== true && (!c.padrao || c.logada))) box.append(el("p", "hint", `${SO_SUPER_TIRA_CONTA} Para tirar uma conta do rodízio sem removê-la, use "Desligar".`));
  if (compartilhado && avisoDoRodizio !== null) renderAvisoDoRodizio(box, avisoDoRodizio);
  // No Compartilhado há um caminho só: a conta que a pessoa entra vai para o rodízio de todos.
  // Um login esperando o código em outro lugar não apaga o botão: o clique o cancela e segue (botaoDeAdicionar).
  const botaoAdd = botaoDeAdicionar({ ocupado: contasOcupado || adicionando, loginPendente: clState.running });
  const add = botaoComIcone("plus", compartilhado ? "Adicionar a minha conta ao rodízio" : "Adicionar conta", "btn btn-primary conta-adicionar"); add.disabled = botaoAdd.travado;
  add.title = compartilhado ? "Entra com uma conta do Claude sua e a põe no rodízio de todos" : "Cria uma conta isolada nesta máquina e abre o login dela";
  // No plano gratuito, com a conta da pessoa já aqui: a oferta do adicional no lugar do botão.
  const { oferta, aviso: avisoDoPlano } = adicionarNaLista(estadoDasMaisContas(), v, compartilhado, moduloDoAppNaMaquina(ctx.settings?.modulosDoApp, MODULO_CONTAS_CLAUDE, ctx.windowHost));
  add.hidden = (compartilhado && avisoDoRodizio !== null) || oferta !== null;
  add.addEventListener("click", () => { if (compartilhado) { avisoDoRodizio = { conta: null }; contasMsg = null; ctx.paintGuide(); } else void adicionarContaClaude(); });
  box.append(add);
  if (oferta !== null) {
    const o = el("div", "guide-note contas-oferta"); o.append(el("strong", "", oferta.titulo), el("div", "hint", oferta.texto));
    const ver = el("button", "btn btn-primary btn-small", oferta.botao); ver.type = "button"; ver.addEventListener("click", () => { ctx.abrirModulos(); });
    const acoes = el("div", "actions"); acoes.append(ver); o.append(acoes); box.append(o);
  }
  if (avisoDoPlano !== null) box.append(el("p", "hint", avisoDoPlano));
  if (!add.hidden && botaoAdd.dica !== null) box.append(el("p", "hint", botaoAdd.dica));
  if (contasMsg !== null && contasMsg.noTopo !== true) box.append(recado(contasMsg));
  if (ocultas.length > 0) box.append(areaDasOcultas(ocultas));
  // O que se mexe pouco fica recolhido: os limiares de troca (no Compartilhado, só do super admin) e as trocas feitas
  // fora do app (porteiro do claude): a pessoa vê que o WhatsApp ou o Terminal mudaram de conta e por quê.
  const trocas = (v.eventos ?? []).slice(-5).reverse();
  const comLimiares = rodizioParaQuem([], { compartilhado, superAdmin }).limiares;
  if (!comLimiares && trocas.length === 0) return;
  const ajustes = cartaoRecolhido("Ajustes e histórico", ajustesAbertos, [], (aberto) => { ajustesAbertos = aberto; });
  if (comLimiares) {
    const limiares = el("div", "conta-claude-limiares");
    const num = (label: string, key: "sessao" | "semanal"): HTMLLabelElement => {
      const l = el("label", "", `${label} `); const i = el("input"); i.type = "number"; i.min = "50"; i.max = "100"; i.step = "1"; i.value = String(v.limiares[key]); i.disabled = contasOcupado;
      i.addEventListener("change", () => { const n = Number(i.value); if (Number.isFinite(n)) void acaoContaClaude(() => window.meuBot.contasClaudeLimiares({ [key]: n })); });
      l.append(i, "%"); return l;
    };
    limiares.append(el("span", "hint", "Troca de conta ao passar de"), num("sessão (5 h)", "sessao"), num("semana", "semanal"));
    ajustes.corpo.append(secao("Quando trocar de conta", limiares));
  }
  if (trocas.length > 0) ajustes.corpo.append(secao("Últimas trocas", ...trocas.map((ev) => el("div", "hint conta-troca", eventoTexto(ev)))));
  box.append(ajustes.raiz);
}

/** «Ocultas (N)», recolhido: uma linha por conta escondida, com o estado e o "Mostrar" que a devolve à lista. */
function areaDasOcultas(ocultas: CartaoDeConta[]): HTMLElement {
  const area = cartaoRecolhido(`Ocultas (${ocultas.length})`, ocultasAbertas, [], (aberto) => { ocultasAbertas = aberto; });
  area.raiz.classList.add("contas-ocultas");
  area.corpo.append(el("p", "hint", "Escondidas só desta lista, neste computador: continuam no rodízio, respondendo normalmente."));
  for (const k of ocultas) {
    const chave = chaveDoCartao(k);
    if (chave === null) continue;
    const linha = el("div", "conta-oculta");
    const avatar = el("span", "conta-avatar", k.iniciais); avatar.setAttribute("aria-hidden", "true");
    const info = el("div", "conta-linha"); info.append(el("strong", "conta-titulo", k.titulo));
    for (const s of k.selos) info.append(selo(s.texto, s.tom));
    const mostrar = el("button", "btn btn-ghost btn-small", "Mostrar"); mostrar.type = "button";
    mostrar.title = "Devolve esta conta à lista";
    mostrar.addEventListener("click", () => marcarOculta(chave, false));
    linha.append(avatar, info, mostrar);
    area.corpo.append(linha);
  }
  return area.raiz;
}

/** Sai da conta do Claude Code nesta máquina; com `relogin`, já leva ao login (tutorial 1 ou modal). */
export async function logoutClaude(relogin: boolean): Promise<void> {
  clLineBtn.disabled = true;
  try { clAuth = await window.meuBot.claudeLogout(); paintClaudeLine(); ctx.paintGuide(); if (relogin) enterClaude(); }
  finally { clLineBtn.disabled = false; }
}

export const FALLBACK_TUTORIAL = TUTORIAIS.find((t) => t.id === "fallback-contas") as Tutorial;

/** Liga eventos e o estado inicial desta parte; o renderer.ts chama uma vez, no ponto em que isto rodava antes. */
/** Passo "Entrar na conta do Claude" do guia: os controles são os mesmos de sempre (reanexados), o código digitado sobrevive à repintura e o foco volta. */
function renderClaudeLoginPasso(txt: HTMLElement): void {
  const refocus = document.activeElement === clGuide.code;
  const sel: [number, number] = [clGuide.code.selectionStart ?? 0, clGuide.code.selectionEnd ?? 0];
  txt.append(clGuide.box);
  paintLoginControls(clGuide, "guide");
  if (refocus) { clGuide.code.focus(); clGuide.code.setSelectionRange(sel[0], sel[1]); }
}
/**
 * Passo "Escolher primário e reserva" (tutorial 5): a mesma escolha de Configurações › Fallback, salva na hora
 * (o modelo padrão desta máquina muda), com a linha da corrente e o estado de cada modelo dela: o Claude e os outros
 * que a máquina informa (o Ollama do modo grátis, o que um módulo traz). Quem não tem assinatura pode deixar o modo
 * grátis de primário.
 */
export function renderFallbackOrder(container: HTMLElement): void {
  const box = el("div", "audio-controls");
  const accounts = el("div", "sl-switches");
  const line = (ok: boolean | null, text: string): HTMLElement => el("div", `hint${ok === true ? " ok" : ok === false ? " bad" : ""}`, `${ok === true ? "✓" : ok === false ? "✗" : "•"} ${text}`);
  accounts.append(line(claudeResponde(ctx.clAuth), `Claude Code${ctx.clAuth?.email ? `: ${ctx.clAuth.email}` : ""} → modelo agente`));
  const chain = ctx.account?.providers ?? null;
  for (const p of chain ?? []) {
    if (ehPerfilClaude(p.name)) continue;
    accounts.append(line(p.available, p.name === "ollama-local" ? "Ollama (modo grátis, sem conta) → modelo ollama-local" : p.rotulo !== undefined && p.rotulo !== p.name ? `${p.rotulo} → modelo ${p.name}` : `modelo ${p.name}`));
  }
  const label = el("label", "", "Primário nesta máquina ");
  const sel = el("select");
  const cur: string = ctx.settings?.backendModelForHost ?? "";
  const opcoes = opcoesDePrimario(chain, cur);
  for (const op of opcoes) { const o = el("option", "", op.texto); o.value = op.modelo; sel.append(o); }
  if (opcoes.some((op) => op.modelo === cur)) sel.value = cur; else { const o = el("option", "", `outro (${cur || "sem modelo"}): fora da corrente`); o.value = "other"; o.disabled = true; sel.append(o); sel.value = "other"; }
  label.append(sel);
  const hint = el("p", "hint", fallbackOrderText(cur, chain));
  sel.addEventListener("change", () => {
    const m = opcoes.find((op) => op.modelo === sel.value)?.modelo as BackendModel | undefined;
    if (m === undefined) return;
    sel.disabled = true;
    void window.meuBot.setSettings({ backendModelForHost: m }).then((view) => {
      ctx.applySettings(view);
      ctx.saveGuideFlag(FALLBACK_TUTORIAL, "fallbackChosen"); ctx.paintGuide();
    }).catch((err: unknown) => { hint.textContent = `✗ ${ipcErrorText(err)}`; }).finally(() => { sel.disabled = false; });
  });
  const keep = el("button", "btn btn-small", "Manter assim"); keep.type = "button";
  keep.title = "A escolha atual já serve: o primário fica como está";
  keep.hidden = !primarioNaCorrente(cur, chain) || ctx.loadGuideFlags(FALLBACK_TUTORIAL).fallbackChosen;
  keep.addEventListener("click", () => { ctx.saveGuideFlag(FALLBACK_TUTORIAL, "fallbackChosen"); ctx.paintGuide(); });
  box.append(accounts, label, hint, keep);
  container.append(box);
}
/** Alguma conversa desta máquina já teve resposta do agente (o index só tem conversas do windowHost): tutorial 1, passo 3. */
export const firstReplyOnHost = (): boolean => [...ctx.index.values()].some((c) => c.messages.some((m) => m.role === "assistant"));
export function ligarContasAgente(): void {
  registrarFonte("claude", () => ({ known: clAuth !== null, dados: { claude: { loggedIn: claudeResponde(clAuth), email: clAuth?.email ?? null, global: clAuth?.global === true, soContas: soPelasContas(clAuth) > 0, firstReply: firstReplyOnHost(), contasExtras: (contasClaudeView()?.contas ?? []).filter((c) => !c.padrao && c.global !== true && c.logada).length + (regrasDoRodizio(contasClaudeView())?.suas ?? 0), trocas: (contasClaudeView()?.eventos ?? []).length, umaConta: soComAsMaisContas(estadoDasMaisContas()) } } }));
  registrarFonte("fallback", () => ({ known: ctx.account !== null, dados: { fallback: { primary: ctx.settings?.backendModelForHost ?? null, chain: ctx.account?.providers ?? null } } }));
  registrarPassos({
    "claude-login": renderClaudeLoginPasso,
    "fallback-order": (txt) => renderFallbackOrder(txt),
  });
  wireLogin(clModal);
  wireLogin(clGuide);
  window.meuBot.on("claude-login:event", (ev: ClaudeLoginEvent) => {
    const appendLog = (t: string): void => { clState.log = [...clState.log, t].slice(-8); };
    switch (ev.kind) {
      case "url": clState.url = ev.url; clState.status = "Abri o link no navegador. Entre na conta e copie o código que a página mostra."; appendLog("▸ link aberto no navegador"); break;
      case "waiting-code": {
        clState.needCode = true; clState.status = "Cole o código da página e clique em Enviar código.";
        paintClaudeLogin();
        // Foco no campo que está à vista: o do guia (aba do tutorial 1 aberta) ou o do modal.
        const guideOpen = ctx.pageActive !== null && ctx.pageActive.id === `tut-${CLAUDE_TUTORIAL.id}`;
        if (guideOpen) clGuide.code.focus(); else if (clDialog.open) clModal.code.focus();
        break;
      }
      case "log": appendLog(ev.text); break;
      case "done":
        clState.result = ev.ok ? "ok" : "fail"; clState.needCode = false;
        clState.status = ev.ok ? `✓ ${ev.text}` : `✗ ${ev.text}`;
        appendLog(ev.ok ? "✓ logado" : "não concluiu");
        if (ev.ok) {
          const tab = ctx.active();
          // A conta que vai para o rodízio ainda não responde: o recado na conversa é o da entrega, logo depois.
          if (tab !== null && !loginParaORodizio) ctx.addNotice(tab, "✓ Claude Code logado nesta máquina. Pode mandar a próxima mensagem.", "info");
          void window.meuBot.getAccountStatus().then((s) => { ctx.account = s; ctx.paintContext(ctx.active()); ctx.paintGuide(); });
          // Otimista: o ✓ do passo 1 não espera o SSH. Só no login padrão: o de uma conta adicionada não muda o
          // `loggedIn` (a releitura logo abaixo traz a contagem nova).
          if (loginDaConta === null) clAuth = { loggedIn: true, email: clAuth?.email ?? null, ...(clAuth?.contas !== undefined ? { contas: clAuth.contas } : {}) };
          paintClaudeLine(); ctx.paintGuide();
          void refreshClaudeLine();
          void refreshContasClaude();
          // Deu certo: o modal se fecha sozinho; o aviso fica na conversa.
          setTimeout(() => { if (clDialog.open) clDialog.close(); }, 1200);
        }
        break;
    }
    paintClaudeLogin();
  });
  clClose.addEventListener("click", () => { if (clState.running) void window.meuBot.claudeLoginCancel(); clDialog.close(); });
  window.meuBot.on("ui:claude-login", () => enterClaude());
  // Clique na linha (fora do botão) abre o tutorial da conta, como a linha do WhatsApp: o das contas (2) quando o
  // Claude já responde e ele está na trilha; senão o 1, "Entrar no Claude Code".
  clLine.addEventListener("click", () => {
    // Falta a conta própria no rodízio (Compartilhado): a linha leva direto ao aviso e ao login dela.
    if (faltaAContaPropria(regrasDoRodizio(contasClaude))) { abrirAdicionarAoRodizio(); return; }
    const quer = claudeResponde(clAuth) === true && ctx.visibleNow().some((t) => t.id === "contas-claude") ? "contas-claude" : "claude-login";
    const t = TUTORIAIS.find((x) => x.id === quer) ?? TUTORIAIS.find((x) => x.id === "claude-login");
    if (t !== undefined) ctx.openGuide(t);
  });
  // O papel da conta chega depois da janela (e muda quando a pessoa entra ou sai): a linha e o guia repintam com ele.
  aoMudarConta(() => { paintClaudeLine(); ctx.paintGuide(); });
  // O direito a mais contas começou ou acabou: a leitura da lista é quem pausa ou solta as contas do plano.
  aoMudarMaisContas((direitoMudou) => { if (direitoMudou) void refreshContasClaude(); else if (ctx.tutorialsReady) ctx.paintGuide(); });
  clLineBtn.addEventListener("click", (ev) => {
    ev.stopPropagation(); // o botão sair/entrar não abre o guia
    if (clAuth !== null && clAuth.loggedIn) {
      if (contaDoClaudeTravada(ctx.caps, papelDaConta())) return;
      if (!window.confirm(`Sair da conta ${clAuth.email ?? "do Claude Code"} nesta máquina? O agente para de responder pelo Claude até entrar de novo.`)) return;
      void logoutClaude(true);
      return;
    }
    enterClaude();
  });
}
