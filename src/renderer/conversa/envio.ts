import { paintPlano } from "./planejar.js";
import type { DoneEvent, ErrorEvent, BackendStatusEvent, SettingsView } from "../../shared/ipc";
import { ehPerfilClaude } from "../../shared/modelos.js";
import { TUTORIAIS } from "../lib/tutoriais.js";
import type { Tab } from "../renderer.js";
import { ctx } from "../app/ctx.js";
import { backendStatusVisto, offerBackendInstall } from "./backend-falta.js";
import { encerrarFerramentas } from "./atividade.js";
import { CAMINHO_DEVICE, DEVICE_PENDENTE_TEXTO, DEVICE_PENDENTE_TITULO, ehDevicePendente, resultadoDaConferencia } from "../lib/device-pendente.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { el } from "../lib/dom.js";
import { avisoLimiteNoChat } from "../lib/contas-claude.js";
import type { AnexoEscolhido } from "../../shared/ipc";
import { podeEnviar } from "../lib/anexos-core.js";
import { criarVoltaDoTurno, faseAoTerminar } from "../lib/envio-core.js";
import type { FimDoTurno, ResultadoDoEnvio } from "../recursos/api.js";
import { ganchos } from "./ganchos.js";
import { ordemNaConversa } from "./acesso-web.js";
import { TEXTO_RETOMADA, avisoDaNovaTentativa, avisoDaRetomada, novaTentativa, passoDaRetomada } from "../../shared/retomada.js";

/** `anexos`: os arquivos que vão com a mensagem (quem os guarda é o recurso dos Anexos na conversa, ./ganchos.ts › quemCuidaDosArquivos); com eles a mensagem pode ir sem texto. */
export async function sendText(tab: Tab, raw: string, anexos: readonly AnexoEscolhido[] = []): Promise<void> {
  const text = raw.trim();
  if (!podeEnviar(text, anexos.length) || tab.busy) return;
  // Qualquer mensagem nova consome a retomada que estava marcada (o main faz o mesmo ao começar o turno).
  desmarcarRetomada(tab, null);
  // Quem escreve na conversa já a leu: a marca de não lida (que a abertura da janela preserva) sai.
  ctx.marcarNaoLida(tab.id, false);
  const cur = ctx.index.get(tab.id);
  const antes = cur?.messages ?? [];
  const userIndex = antes.length;
  const nomes = anexos.map((a) => ({ nome: a.nome }));
  const bolha = ctx.appendMessage(tab, "user", text, userIndex, nomes.length === 0 ? undefined : { anexos: nomes });
  if (!tab.titled) ctx.setTitle(tab, text !== "" ? text : anexos[0]!.nome);
  ctx.patchIndex(tab.id, { messages: [...antes, { role: "user", content: text, ...(nomes.length === 0 ? {} : { anexos: nomes }) }], openAsTab: true });
  ctx.scrollToBottom(tab);
  tab.fimDoTurno = null;
  ctx.setBusy(tab, true);
  tab.currentAssistant = null;
  tab.pendingText = "";
  ctx.setSendPhase(tab, "sending");
  try {
    await window.meuBot.send(tab.id, text, anexos.map((a) => a.caminho));
  } catch (err) {
    // Recusa antes do turno (os anexos: sem o adicional, arquivo que sumiu, cópia que falhou): a mensagem não entrou
    // na conversa, então a bolha sai, o texto volta para a caixa e os arquivos voltam para quem os guardava (se ele
    // saiu nesse meio-tempo, só o texto volta).
    if (anexos.length > 0) {
      bolha.remove();
      ctx.patchIndex(tab.id, { messages: antes });
      ganchos.quemCuidaDosArquivos()?.voltaram(tab.id, anexos);
      if (tab.id === ctx.activeId && ctx.inputEl.value === "") ctx.inputEl.value = text; else if (tab.id !== ctx.activeId && tab.draft === "") tab.draft = text;
    }
    ctx.addNotice(tab, ipcErrorText(err), "error");
    ctx.setSendPhase(tab, null);
    tab.retomando = false;
    fimDoTurno(tab, "erro");
  } finally {
    // O main respondeu: ele já aceita outra mensagem. A conversa só é solta sabendo como o turno terminou.
    volta.envioRespondeu(tab, ctx.tabs.has(tab.id), tab.fimDoTurno);
  }
}

/**
 * Junta as duas notícias do fim do turno, que chegam do main por caminhos diferentes e às vezes trocadas: o aviso
 * (chat:done ou chat:error) e a resposta do envio (lib/envio-core.ts › criarVoltaDoTurno). A conversa é solta quando
 * as duas chegaram: assim o `conversa.aoLiberar` dos recursos vem sempre depois do `aoTerminarTurno` do mesmo turno.
 */
const volta = criarVoltaDoTurno<Tab>({
  soltar: (tab) => { turnoVoltou(tab); },
  agendar: (f, ms) => window.setTimeout(f, ms),
  cancelar: (prazo) => { clearTimeout(prazo as number); },
});

/** O turno acabou no main (que já aceita outra mensagem): solta a aba e avisa os recursos que esperavam por isso. */
function turnoVoltou(tab: Tab): void {
  if (ctx.tabs.has(tab.id)) {
    ctx.setBusy(tab, false);
    if (faseAoTerminar(true, ctx.sendPhase.get(tab.id)) === null) ctx.setSendPhase(tab, null);
    // Aqui já se sabe como o turno terminou (`volta`, acima, esperou o aviso; null só quando ele não veio no prazo).
    // Quem guardou mensagens para depois da resposta (o recurso da Fila de mensagens) manda a próxima agora, ou pausa
    // se não terminou bem.
    ganchos.conversaLiberou(tab.id, tab.fimDoTurno);
  } else if (faseAoTerminar(false, ctx.sendPhase.get(tab.id)) === null) {
    // A aba foi fechada no meio da resposta: sem isto a fase "streaming" ficava guardada pelo id da conversa, e ela
    // reabria com o botão em "Parar" (o controle externo recusava mandar mensagem) até o app reiniciar.
    ctx.sendPhase.delete(tab.id);
  }
}

/** Mensagem que a pessoa mandou pelo celular (Acesso pela web): o main já começou o turno; a aba mostra e acompanha. */
export function receberDaWeb(tab: Tab, text: string): void {
  // O turno anterior ainda esperava o aviso do fim para soltar a aba: este já começou no main, quem a solta é o fim dele.
  volta.esquecer(tab);
  desmarcarRetomada(tab, null);
  const antes = ctx.index.get(tab.id)?.messages ?? [];
  ctx.appendMessage(tab, "user", text, antes.length, { pelaWeb: true });
  if (!tab.titled) ctx.setTitle(tab, text);
  ctx.patchIndex(tab.id, { messages: [...antes, { role: "user", content: text, pelaWeb: true }], openAsTab: true });
  ctx.scrollToBottom(tab, false);
  tab.fimDoTurno = null;
  ctx.setBusy(tab, true);
  tab.currentAssistant = null;
  tab.pendingText = "";
  ctx.setSendPhase(tab, "sending");
}

/** Anota como o turno terminou e avisa os recursos (na Fila de mensagens, tudo que não terminou bem pausa a fila que houver). */
function fimDoTurno(tab: Tab, fim: FimDoTurno): void {
  tab.fimDoTurno = fim;
  ganchos.turnoTerminou(tab.id, fim);
}

/* ---------- retomada sozinha depois do limite de uso (src/shared/retomada.ts) ---------- */

/** Tira a retomada marcada da aba. `texto`: o que fica escrito no lugar do aviso; null apaga o aviso. */
function desmarcarRetomada(tab: Tab, texto: string | null): void {
  tab.retomarEm = null;
  const aviso = tab.retomadaEl;
  tab.retomadaEl = null;
  if (aviso === null) return;
  if (texto === null) aviso.remove(); else aviso.replaceChildren(el("p", "", texto));
}

/** O aviso da retomada na conversa: o que vai acontecer, a que horas, e o Cancelar. Troca o aviso anterior, se houver. */
function mostrarRetomada(tab: Tab, em: number, texto: string): void {
  tab.retomadaEl?.remove();
  const box = el("div", "notice notice-warn");
  const cancelar = el("button", "btn btn-ghost btn-small", "Cancelar"); cancelar.type = "button";
  cancelar.addEventListener("click", () => {
    desmarcarRetomada(tab, "Retomada automática cancelada. Para seguir, mande \"continue\".");
    tab.retomando = false; tab.retomadaTentativas = 0;
    void window.meuBot.cancelarRetomada(tab.id).catch(() => { /* a aba já desmarcou; o main desmarca no próximo envio */ });
  });
  const acoes = el("div", "notice-actions"); acoes.append(cancelar);
  box.append(el("p", "", texto), acoes);
  tab.messagesEl.appendChild(box);
  tab.retomarEm = em; tab.retomadaEl = box;
  ctx.scrollToBottom(tab, false);
}

/** Chegou a hora de alguma retomada? Roda de tempo em tempo (o relógio manda, não um timer longo: o computador dorme). */
function conferirRetomadas(): void {
  const agora = Date.now();
  for (const tab of ctx.tabs.values()) {
    if (tab.retomarEm === null) continue;
    // Aba que voltou do disco com a retomada marcada: o aviso entra agora.
    if (tab.retomadaEl === null) mostrarRetomada(tab, tab.retomarEm, avisoDaRetomada(tab.retomarEm, agora));
    const passo = passoDaRetomada({ agora, em: tab.retomarEm, ocupada: tab.busy });
    if (passo === "esperar") continue;
    if (passo === "vencida") {
      desmarcarRetomada(tab, "A retomada automática venceu: a hora passou com o computador parado. Para seguir, mande \"continue\".");
      void window.meuBot.cancelarRetomada(tab.id).catch(() => { /* fica para o próximo envio */ });
      continue;
    }
    desmarcarRetomada(tab, "O limite de uso voltou: retomei sozinho de onde parei.");
    tab.retomando = true;
    // A retomada vale como um envio à mão: a fila que o limite pausou volta a andar depois desta resposta.
    ganchos.mandouAMao(tab.id);
    void sendText(tab, TEXTO_RETOMADA);
  }
}

/**
 * Manda `texto` na conversa `id` pelo mesmo caminho de um envio à mão, esteja ela na frente ou não. Só conversa aberta
 * como aba e sem resposta em andamento; a recusa diz qual das duas faltou. É o `conversa_enviar` do controle externo e
 * o `conversa.enviar` dos recursos (a Fila de mensagens manda por aqui a próxima da fila).
 */
export function enviarPorId(id: string, texto: string): ResultadoDoEnvio {
  const tab = ctx.tabs.get(id);
  if (tab === undefined) return ctx.index.has(id) ? "fechada" : "desconhecida";
  if (tab.busy) return "ocupada";
  if (!podeEnviar(texto, 0)) return "desconhecida";
  // Como no envio à mão: a fila pausada volta a andar depois desta resposta.
  ganchos.mandouAMao(tab.id);
  void sendText(tab, texto);
  return "ok";
}

export async function sendMessage(): Promise<void> {
  const tab = ctx.active();
  if (tab === null) return;
  const text = ctx.inputEl.value;
  // Os arquivos que esperam nesta conversa estão com quem cuida deles (o recurso dos Anexos na conversa); sem ele, nenhum.
  const cuida = ganchos.quemCuidaDosArquivos();
  const anexos = cuida?.daVez(tab.id) ?? [];
  if (!podeEnviar(text, anexos.length)) return;
  // "Permitir acesso remoto" é com o app, não com o agente: vale até com uma resposta em andamento.
  if (anexos.length === 0 && ordemNaConversa(tab, text)) { ctx.inputEl.value = ""; tab.draft = ""; return; }
  // Resposta em andamento: nada sai até ela acabar, a não ser que um recurso fique com a mensagem (o da Fila de
  // mensagens a guarda acima da caixa e a manda quando a resposta terminar). Só texto: com anexos, o texto e os
  // arquivos ficam onde estão até a resposta acabar. Se o recurso falhar ao ficar com ela, o texto também continua na caixa.
  if (tab.busy) {
    const fica = anexos.length > 0 ? null : ganchos.quemFica();
    if (fica === null || !fica.ficar(tab.id, text)) return;
    ctx.inputEl.value = "";
    tab.draft = "";
    return;
  }
  ctx.inputEl.value = "";
  tab.draft = "";
  cuida?.sairam(tab.id);
  // Mandar à mão tira a pausa de quem guarda mensagens: a fila volta a andar depois desta resposta.
  ganchos.mandouAMao(tab.id);
  await sendText(tab, text, anexos);
}

// Resposta que chega com a conversa fora da frente: o ponto acende na aba e na lista, e fica gravado (renderer.ts, marcarNaoLida).
const markUnread = (tab: Tab): void => { if (tab.id !== ctx.activeId) ctx.marcarNaoLida(tab.id, true); };

/** Liga eventos e o estado inicial desta parte; o renderer.ts chama uma vez, no ponto em que isto rodava antes. */
export function ligarEnvio(): void {
  window.meuBot.on("chat:assistant-start", ({ conversationId }) => {
    const tab = ctx.tabs.get(conversationId);
    if (tab === undefined) return;
    if (ctx.sendPhase.get(tab.id) === "sending") ctx.setSendPhase(tab, "streaming");
    tab.pendingText = "";
    tab.navSitesTurn = new Set();
    tab.currentAssistant = ctx.startAssistantBubble(tab, conversationId);
    ctx.scrollToBottom(tab, false);
  });
  window.meuBot.on("chat:da-web-fim", ({ conversationId }) => { const tab = ctx.tabs.get(conversationId); if (tab === undefined) ctx.sendPhase.delete(conversationId); else if (tab.busy) turnoVoltou(tab); });
  window.meuBot.on("chat:delta", ({ conversationId, text }) => {
    const tab = ctx.tabs.get(conversationId);
    if (tab === undefined) return;
    if (ctx.sendPhase.get(tab.id) === "sending") ctx.setSendPhase(tab, "streaming");
    if (tab.currentAssistant === null) tab.currentAssistant = ctx.startAssistantBubble(tab, conversationId);
    tab.pendingText += text;
    ctx.scheduleRender(tab);
    markUnread(tab);
  });
  window.meuBot.on("chat:done", (done: DoneEvent) => {
    // A soma do uso da conversa (cartão dela): vale também para a conversa cuja aba já foi fechada, e não mexe na data nem na lista.
    if (done.uso !== undefined) { const v = ctx.index.get(done.conversationId); if (v !== undefined) ctx.index.set(done.conversationId, { ...v, uso: done.uso }); }
    const tab = ctx.tabs.get(done.conversationId);
    if (tab === undefined) return;
    // Resposta que parou no limite de uso não terminou bem: a fila pausa, e a retomada (se houver hora) a solta depois.
    const noLimite = done.limite !== undefined && done.stopReason !== "cancelled";
    fimDoTurno(tab, done.stopReason === "cancelled" ? "cancelado" : done.refusal !== undefined ? "recusado" : noLimite ? "erro" : "ok");
    tab.retomando = false;
    if (!noLimite) tab.retomadaTentativas = 0;
    if (done.stopReason === "cancelled" || done.refusal !== undefined || noLimite) ctx.setSendPhase(tab, null);
    else { ctx.setSendPhase(tab, "done"); setTimeout(() => { if (ctx.sendPhase.get(tab.id) === "done") ctx.setSendPhase(tab, null); }, 900); }
    if (done.ms !== undefined) tab.lastTurn = { ms: done.ms, completion: done.usage?.completion ?? 0 };
    // Outro provedor assumiu a resposta: a lista de MCPs guardada é a de uma resposta anterior do Claude, não a desta.
    if (done.provider !== undefined && !ehPerfilClaude(done.provider)) tab.mcps = null;
    // A linha de uso mostra a última resposta e a soma da conversa: repinta quando chega qualquer um dos dois.
    if ((done.ms !== undefined || done.uso !== undefined) && tab.id === ctx.activeId) ctx.paintContext(tab);
    if (tab.renderTimer !== null) { clearTimeout(tab.renderTimer); ctx.flushRender(tab); }
    encerrarFerramentas(tab);
    if (tab.currentAssistant !== null && tab.pendingText === "") tab.currentAssistant.remove();
    if (done.stopReason === "cancelled") ctx.addNotice(tab, "Resposta interrompida.", "warn");
    if (done.refusal !== undefined) {
      const cat = done.refusal.category ?? "não informada";
      ctx.addNotice(tab, `A resposta foi recusada pelo modelo (categoria: ${cat}). ${done.refusal.explanation}`.trim(), "warn");
    }
    if (tab.pendingText !== "") {
      const cur = ctx.index.get(tab.id);
      const had = ctx.firstReplyOnHost();
      ctx.patchIndex(tab.id, { messages: [...(cur?.messages ?? []), { role: "assistant", content: tab.pendingText, ...(done.provider === undefined ? {} : { provider: done.provider }), ...(done.fallback === undefined ? {} : { fallback: done.fallback }) }] });
      paintPlano(); // só agora a resposta está no índice: o fimDoTurno, acima, pintou sem ela
      // Tutorial 1: a primeira resposta aconteceu; lembrar na flag, senão apagar as conversas "desfaz" o passo.
      if (!had && ctx.windowHost !== "" && done.provider !== "ollama-local") { const t1 = TUTORIAIS.find((x) => x.id === "claude-login"); if (t1 !== undefined && !ctx.loadGuideFlags(t1).claudeReplied) ctx.saveGuideFlag(t1, "claudeReplied"); }
      if (tab.currentAssistant !== null) ctx.paintProviderLabel(tab.currentAssistant, tab.model, done.provider, done.fallback);
      // Tutorial 16: a prova de que o modo grátis responde é o X-Provider da resposta (ollama-local), não o que o modelo diz de si.
      const ollamaNow = done.provider === "ollama-local" && !ctx.loadGuideFlags(ctx.OLLAMA_TUTORIAL).ollamaReplied;
      if (ollamaNow) ctx.saveGuideFlag(ctx.OLLAMA_TUTORIAL, "ollamaReplied");
      // A reserva assumiu de verdade: o passo 3 do tutorial 5 se marca sozinho.
      if (done.fallback !== undefined && !ctx.loadGuideFlags(ctx.FALLBACK_TUTORIAL).fallbackSeen) { ctx.saveGuideFlag(ctx.FALLBACK_TUTORIAL, "fallbackSeen"); ctx.paintGuide(); }
      if (!had || ollamaNow) ctx.paintGuide(); // primeira resposta nesta máquina (tutorial 1) / primeira do modo grátis (tutorial 16)
    }
    if (noLimite && done.limite !== undefined) {
      const em = done.limite.retomarEm;
      const limite = avisoLimiteNoChat("conta_limite");
      if (em !== null) mostrarRetomada(tab, em, avisoDaRetomada(em, Date.now()));
      else if (limite !== null) ctx.addNotice(tab, `${limite.title}. ${limite.text}`, "warn");
    }
    markUnread(tab);
    ctx.maybeNotify(tab, tab.pendingText);
    if (tab.navSitesTurn.size > 0) { ctx.offerSkillFromTurn(tab); tab.navSitesTurn = new Set(); }
    // A resposta do envio chegou antes deste aviso: a conversa é solta agora, com a resposta já no lugar.
    volta.fimTratado(tab);
  });
  // A máquina não tem mais o modelo desta conversa: o main já a passou para o de recuo; a aba acompanha.
  window.meuBot.on("chat:model", ({ conversationId, model }) => { const tab = ctx.tabs.get(conversationId); if (tab !== undefined) ctx.setTabModel(tab, model); });
  window.meuBot.on("chat:error", (e: ErrorEvent) => {
    const tab = ctx.tabs.get(e.conversationId);
    if (tab === undefined) return;
    fimDoTurno(tab, "erro");
    ctx.setSendPhase(tab, null);
    if (tab.renderTimer !== null) { clearTimeout(tab.renderTimer); ctx.flushRender(tab); }
    encerrarFerramentas(tab);
    if (tab.currentAssistant !== null && tab.pendingText === "") tab.currentAssistant.remove();
    const limite = avisoLimiteNoChat(e.code);
    if (ehDevicePendente(e.code)) avisarDevicePendente(tab);
    else if (ctx.offerContaExigida(tab, e.code)) { /* o cartão já diz o motivo e leva ao login da conta */ }
    else ctx.addNotice(tab, limite !== null ? `${limite.title}. ${limite.text}` : e.message, limite !== null ? "warn" : "error");
    // O "continue" da retomada não teve resposta (túnel caído, limite que ainda não voltou): tenta de novo mais tarde,
    // algumas vezes, antes de deixar com a pessoa.
    if (tab.retomando) {
      tab.retomando = false;
      const agora = Date.now();
      const em = novaTentativa({ agora, feitas: tab.retomadaTentativas });
      tab.retomadaTentativas += 1;
      if (em !== null) mostrarRetomada(tab, em, avisoDaNovaTentativa(em, agora));
      else { tab.retomadaTentativas = 0; ctx.addNotice(tab, avisoDaNovaTentativa(null, agora), "warn"); }
    }
    ctx.offerClaudeLogin(tab, e.message);
    offerBackendInstall(tab, e.message);
    markUnread(tab);
    ctx.maybeNotify(tab, e.message);
    volta.fimTratado(tab);
  });
  // As abas que voltaram do disco com retomada marcada ganham o aviso logo; depois, o relógio é conferido de tempo em tempo.
  setTimeout(conferirRetomadas, 3000);
  setInterval(conferirRetomadas, 20_000);
  window.meuBot.on("backend:status", (st: BackendStatusEvent) => {
    ctx.hostStatus.set(st.host, st);
    backendStatusVisto(st);
    const tab = ctx.active();
    if (tab !== null && tab.host === st.host) ctx.paintStatus(st.host);
  });
  window.meuBot.on("settings:changed", (view: SettingsView) => {
    // Outra janela salvou: fonte/tema/notificações valem para todas; o modelo padrão e o modelo do Claude são os desta máquina.
    ctx.applySettings({ ...view, backendModelForHost: ctx.settings?.backendModelForHost ?? view.backendModelForHost, claudeModelForHost: ctx.settings !== null ? ctx.settings.claudeModelForHost : view.claudeModelForHost, claudeEffortForHost: ctx.settings !== null ? ctx.settings.claudeEffortForHost : view.claudeEffortForHost });
  });
  // Controle externo (conversa_enviar com id): o processo principal dispara este evento na página e lê a resposta no
  // `detail` (src/main/terminal/ui-acoes-core.ts). A mensagem vai à conversa pedida sem trocar a que está na frente.
  document.addEventListener("meu-bot:enviar", (ev) => {
    const d = (ev as CustomEvent<{ id?: unknown; texto?: unknown; resultado?: string }>).detail;
    d.resultado = enviarPorId(typeof d.id === "string" ? d.id : "", typeof d.texto === "string" ? d.texto : "");
  });
}

/**
 * O backend recusou o chat porque este computador passou do limite de devices: o aviso explica e traz os dois caminhos,
 * adicionar um device no console e conferir se a vaga já abriu (reemite a licença da conta na máquina e apresenta o computador).
 */
function avisarDevicePendente(tab: Tab): void {
  const box = el("div", "notice notice-warn");
  const resultado = el("p", "hint"); resultado.setAttribute("role", "status");
  const adicionar = el("button", "btn btn-primary btn-small", "Adicionar um device"); adicionar.type = "button";
  adicionar.addEventListener("click", () => { void window.meuBot.contaAbrirConsole(CAMINHO_DEVICE).catch((err: unknown) => { resultado.textContent = ipcErrorText(err); }); });
  const conferir = el("button", "btn btn-ghost btn-small", "Já adicionei: conferir"); conferir.type = "button";
  conferir.addEventListener("click", () => {
    conferir.disabled = true; resultado.textContent = "Conferindo…";
    void window.meuBot.planoConferirDevice()
      .then((r) => { resultado.textContent = resultadoDaConferencia(r.status).texto; })
      .catch((err: unknown) => { resultado.textContent = ipcErrorText(err); })
      .finally(() => { conferir.disabled = false; });
  });
  const acoes = el("div", "notice-actions"); acoes.append(adicionar, conferir);
  box.append(el("strong", "", DEVICE_PENDENTE_TITULO), el("p", "", DEVICE_PENDENTE_TEXTO), acoes, resultado);
  tab.messagesEl.appendChild(box);
  ctx.scrollToBottom(tab, false);
}
