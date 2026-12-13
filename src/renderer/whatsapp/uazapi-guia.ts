/**
 * Tutorial 21 · "WhatsApp pela UAZAPI": a tela dos três passos que mexem na UAZAPI de uma máquina cujo Hermes a usa
 * (servidor e token, conectar o número, entrega das mensagens). Quem fala com a UAZAPI é a máquina; aqui só chega o
 * estado relido (`UazapiInfo`), sem o token. As regras do que conta como feito estão em lib/uazapi.ts.
 */
import type { UazapiAcao, UazapiEntrada, UazapiInfo } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { esperaOuFalha } from "../lib/carregando.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { TUTORIAIS } from "../lib/tutoriais.js";
import { uazapiEstadoTexto, uazapiPodeSalvar, uazapiServidor, uazapiWebhookTexto } from "../lib/uazapi.js";
import { ctx } from "../app/ctx.js";
import { registrarFonte } from "../tutoriais/fontes.js";
import { registrarPassos } from "../tutoriais/passos.js";
import { fmtPhone } from "./agente-whatsapp.js";

/** O que a máquina leu da UAZAPI (null = ainda não consultado) e quando. */
let info: UazapiInfo | null = null;
/** Quando foi a última consulta, com ou sem resposta (uma falha não pode virar consulta atrás de consulta). */
let consultadoEm = 0;
let erroLeitura: string | null = null;
let lendo = false;
/** Ação em andamento (o botão dela mostra o progresso e os outros esperam). */
let ocupado: UazapiAcao | null = null;
/** Recado da última ação, embaixo do passo que a pediu. */
let recado: { passo: "instancia" | "numero" | "webhook"; text: string; bad: boolean } | null = null;
/** Rascunhos dos campos (o guia repinta a cada mudança de estado; o que a pessoa digitou não pode sumir). */
let urlDraft: string | null = null;
let tokenDraft = "";
let telefoneDraft = "";
let enderecoDraft = "";
/** Relê sozinho enquanto a UAZAPI espera a leitura do QR: a cada 5 s, por até 4 min (o QR expira antes). */
let espera: number | null = null;
let esperaAte = 0;

const usaUazapi = (): boolean => ctx.waStatus?.provedor === "uazapi";
const guia = TUTORIAIS.find((t) => t.id === "whatsapp-uazapi");

export async function refreshUazapi(): Promise<void> {
  if (lendo || ocupado !== null || !usaUazapi()) return;
  lendo = true;
  try { aplicar(await window.meuBot.whatsappUazapi("info")); erroLeitura = null; }
  catch (err: unknown) { erroLeitura = ipcErrorText(err); }
  finally { lendo = false; consultadoEm = Date.now(); ctx.paintGuide(); }
}

/** Guarda o estado relido; número que conectou ou caiu muda a linha do WhatsApp, então ela é relida também. */
function aplicar(novo: UazapiInfo): void {
  const antes = info?.instancia?.estado ?? null;
  info = novo; consultadoEm = Date.now();
  const agora = novo.instancia?.estado ?? null;
  if (antes !== null && agora !== antes && (agora === "connected" || antes === "connected")) void ctx.refreshWhatsapp(true);
  if (agora !== "connecting") pararEspera();
}

function pararEspera(): void { if (espera !== null) { clearTimeout(espera); espera = null; } }
function esperarLeitura(): void {
  pararEspera();
  if (info?.instancia?.estado !== "connecting" || Date.now() > esperaAte) return;
  // Janela escondida: não gasta consulta, só espera a próxima volta.
  espera = window.setTimeout(() => { espera = null; void (document.visibilityState === "hidden" ? Promise.resolve() : refreshUazapi()).then(() => esperarLeitura()); }, 5000);
}

async function fazer(acao: Exclude<UazapiAcao, "info">, passo: "instancia" | "numero" | "webhook", entrada: UazapiEntrada, ok: (i: UazapiInfo) => string): Promise<void> {
  if (ocupado !== null) return;
  ocupado = acao; recado = null; pararEspera(); ctx.paintGuide();
  try {
    const novo = await window.meuBot.whatsappUazapi(acao, entrada);
    aplicar(novo);
    recado = { passo, text: ok(novo), bad: false };
    if (acao === "salvar") { tokenDraft = ""; urlDraft = null; void ctx.refreshWhatsapp(true); }
    if (acao === "webhook") enderecoDraft = "";
    if (acao === "conectar") { esperaAte = Date.now() + 240_000; esperarLeitura(); }
  }
  catch (err: unknown) { recado = { passo, text: ipcErrorText(err), bad: true }; }
  finally { ocupado = null; ctx.paintGuide(); }
}

/** O que todo passo mostra antes do corpo: a consulta em andamento ou a falha dela. `true` = não há estado para desenhar. */
function semEstado(box: HTMLElement, chave: string): boolean {
  if (info !== null) return false;
  box.append(esperaOuFalha({ erro: erroLeitura, chave, rotulo: "Consultando a UAZAPI desta máquina…", tentar: () => { erroLeitura = null; ctx.paintGuide(); void refreshUazapi(); } }));
  if (erroLeitura === null) void refreshUazapi();
  return true;
}
/** Estado com mais de meio minuto é relido em segundo plano quando o passo aparece (outra pessoa pode ter mexido no painel). */
function manterFresco(box: HTMLElement): void {
  if (info !== null && Date.now() - consultadoEm > 30_000) void refreshUazapi();
  if (info !== null && erroLeitura !== null) box.append(el("p", "hint guide-pair-note", `Não consegui reler a UAZAPI agora (${erroLeitura}); abaixo está o que ela disse da última vez.`));
}
function recadoDe(box: HTMLElement, passo: "instancia" | "numero" | "webhook"): void {
  if (recado !== null && recado.passo === passo) box.append(el("p", `hint ${recado.bad ? "guide-pair-note" : "audio-ok"}`, recado.text));
}
function botaoAtualizar(): HTMLButtonElement {
  const b = el("button", "btn btn-ghost btn-small", lendo ? "Consultando…" : "Atualizar"); b.type = "button"; b.disabled = lendo || ocupado !== null;
  b.title = "Pergunta de novo à UAZAPI";
  b.addEventListener("click", () => { esperaAte = Date.now() + 240_000; void refreshUazapi(); ctx.paintGuide(); });
  return b;
}

/** Passo 1: servidor e token. Grava só depois de a UAZAPI aceitar os dois; gravar reinicia o WhatsApp do agente. */
function renderInstancia(container: HTMLElement): void {
  const box = el("div", "audio-controls");
  container.append(box);
  if (semEstado(box, "guia-uazapi-instancia")) return;
  const i = info as UazapiInfo;
  manterFresco(box);
  const linha = el("div", "audio-row");
  if (i.instancia !== null) linha.append(el("span", "audio-ok", `✓ ${uazapiServidor(i.url)} respondeu${i.instancia.nome !== null ? ` · instância "${i.instancia.nome}"` : ""}${i.tokenFim !== "" ? ` · token terminado em ${i.tokenFim}` : ""}`));
  else linha.append(el("span", "hint guide-pair-note", `✗ ${i.erro ?? "a UAZAPI não respondeu"}`));
  box.append(linha);
  const url = el("input"); url.type = "url"; url.autocomplete = "off"; url.spellcheck = false; url.maxLength = 200; url.disabled = ocupado !== null;
  url.placeholder = "https://suaempresa.uazapi.com"; url.value = urlDraft ?? i.url; url.setAttribute("aria-label", "Endereço do servidor da UAZAPI (Server URL)");
  const token = el("input"); token.type = "password"; token.autocomplete = "off"; token.spellcheck = false; token.maxLength = 300; token.disabled = ocupado !== null;
  token.placeholder = i.temToken ? "token guardado na máquina · cole outro para trocar" : "cole aqui o token da instância"; token.value = tokenDraft; token.setAttribute("aria-label", "Token da instância");
  const salvar = el("button", "btn btn-primary btn-small", ocupado === "salvar" ? "Conferindo e gravando…" : "Salvar e testar"); salvar.type = "button";
  const pode = (): boolean => ocupado === null && uazapiPodeSalvar(i, url.value, token.value);
  salvar.disabled = !pode();
  url.addEventListener("input", () => { urlDraft = url.value; salvar.disabled = !pode(); });
  token.addEventListener("input", () => { tokenDraft = token.value; salvar.disabled = !pode(); });
  const enviar = (): void => {
    if (!pode()) return;
    const entrada: UazapiEntrada = { url: url.value.trim() };
    if (token.value.trim() !== "") entrada.token = token.value.trim();
    void fazer("salvar", "instancia", entrada, (n) => (n.reinicio === undefined ? "✓ A UAZAPI aceitou; nada mudou, então nada foi regravado."
      : n.reinicio.startsWith("falhou") || n.reinicio === "sem-servico" ? `Gravado, mas o WhatsApp do agente não reiniciou sozinho (${n.reinicio}). Reinicie o gateway do Hermes para valer.`
        : "✓ Gravado. O WhatsApp do agente reiniciou para usar a instância nova."));
  };
  salvar.addEventListener("click", enviar);
  for (const campo of [url, token]) campo.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); enviar(); } });
  const l1 = el("div", "support-name uazapi-campo"); l1.append(url);
  const l2 = el("div", "support-name uazapi-campo"); l2.append(token);
  const l3 = el("div", "audio-row"); l3.append(salvar, botaoAtualizar());
  box.append(l1, l2, l3);
  box.append(el("p", "hint", "Gravar reinicia o WhatsApp do agente: ele fica alguns segundos fora do ar. Se a UAZAPI recusar o endereço ou o token, nada é gravado."));
  recadoDe(box, "instancia");
}

/** Passo 2: o número. Conectado, mostra qual e deixa desconectar; senão, QR ou código de pareamento pedidos à UAZAPI. */
function renderNumero(container: HTMLElement): void {
  const box = el("div", "audio-controls");
  container.append(box);
  if (semEstado(box, "guia-uazapi-numero")) return;
  const i = info as UazapiInfo;
  manterFresco(box);
  const inst = i.instancia;
  if (inst === null) { box.append(el("p", "hint guide-pair-note", `✗ ${i.erro ?? "a UAZAPI não respondeu"}. Confira o passo 1.`), botaoAtualizar()); return; }
  const linha = el("div", "audio-row");
  if (inst.estado === "connected") {
    linha.append(el("span", "audio-ok", `✓ Conectado${inst.numero !== null ? ` como ${fmtPhone(inst.numero)}` : ""}${inst.perfil !== null ? ` (${inst.perfil})` : ""}`));
    const sair = el("button", "btn btn-ghost btn-small", ocupado === "desconectar" ? "Desconectando…" : "Desconectar o número"); sair.type = "button"; sair.disabled = ocupado !== null;
    sair.title = "Encerra a sessão do WhatsApp na UAZAPI; para voltar será preciso ler um QR novo";
    sair.addEventListener("click", () => ctx.armConfirm(sair, "Confirmar? o agente para de responder", () => { void fazer("desconectar", "numero", {}, () => "Número desconectado. Gere um QR para conectar de novo, este ou outro número."); }));
    linha.append(sair, botaoAtualizar());
    box.append(linha);
    recadoDe(box, "numero");
    return;
  }
  linha.append(el("span", "hint", `O número está ${uazapiEstadoTexto(inst.estado)}.`), botaoAtualizar());
  box.append(linha);
  if (inst.ultimaQueda !== null || inst.motivoDaQueda !== null) box.append(el("p", "hint", `Última queda: ${[inst.ultimaQueda, inst.motivoDaQueda].filter((x) => x !== null).join(" · ")}`));
  if (inst.estado === "connecting") {
    const par = el("div", "pair-inline");
    if (inst.qr !== null) { const lado = el("div", "pair-side"); const img = el("img", "wa-qr"); img.src = inst.qr; img.alt = "QR para conectar o WhatsApp"; lado.append(img); par.append(lado); }
    if (inst.codigo !== null) { const cod = el("div", "uazapi-codigo"); cod.append(el("span", "hint", "Código para digitar no celular"), el("strong", "", inst.codigo)); par.append(cod); }
    if (inst.qr === null && inst.codigo === null) par.append(el("span", "hint", "A UAZAPI ainda está preparando o QR…"));
    box.append(par);
    if (espera === null && ocupado === null) { if (esperaAte === 0) esperaAte = Date.now() + 240_000; esperarLeitura(); }
    box.append(el("p", "hint", Date.now() > esperaAte ? "O app parou de conferir sozinho. Clique em Atualizar depois de ler o QR." : "O app confere sozinho a cada 5 segundos; quando o celular vincular, este passo se conclui."));
    recadoDe(box, "numero");
    return;
  }
  const acoes = el("div", "audio-row");
  const qr = el("button", "btn btn-primary btn-small", ocupado === "conectar" ? "Pedindo à UAZAPI…" : inst.estado === "hibernated" ? "Reconectar" : "Gerar QR"); qr.type = "button"; qr.disabled = ocupado !== null;
  qr.addEventListener("click", () => { void fazer("conectar", "numero", {}, (n) => (n.instancia?.estado === "connected" ? "✓ Conectado." : "Leia o QR com o celular do número.")); });
  acoes.append(qr);
  box.append(acoes);
  const tel = el("input"); tel.type = "tel"; tel.inputMode = "numeric"; tel.autocomplete = "off"; tel.maxLength = 20; tel.disabled = ocupado !== null;
  tel.placeholder = "ou o telefone com DDI: 5511999999999"; tel.value = telefoneDraft; tel.setAttribute("aria-label", "Telefone do número, com DDI, para receber um código");
  const cod = el("button", "btn btn-ghost btn-small", "Gerar código"); cod.type = "button";
  const telOk = (): boolean => /^\d{10,15}$/.test(tel.value.replace(/\D/g, ""));
  cod.disabled = ocupado !== null || !telOk();
  cod.title = "Em vez do QR: a UAZAPI devolve um código para digitar em WhatsApp › Aparelhos conectados › Conectar com número de telefone";
  tel.addEventListener("input", () => { telefoneDraft = tel.value; cod.disabled = ocupado !== null || !telOk(); });
  cod.addEventListener("click", () => { void fazer("conectar", "numero", { telefone: tel.value.replace(/\D/g, "") }, () => "Digite o código no celular do número."); });
  const l = el("div", "support-name uazapi-campo"); l.append(tel, cod);
  box.append(l);
  recadoDe(box, "numero");
}

/** Passo 3: a entrega. Mostra cada webhook da instância, religa o que há e troca o endereço público. */
function renderWebhook(container: HTMLElement): void {
  const box = el("div", "audio-controls");
  container.append(box);
  if (semEstado(box, "guia-uazapi-webhook")) return;
  const i = info as UazapiInfo;
  manterFresco(box);
  if (i.webhooks === null) { box.append(el("p", "hint guide-pair-note", `✗ ${i.erro ?? "a UAZAPI não devolveu os webhooks desta instância"}.`), botaoAtualizar()); return; }
  if (i.webhooks.length === 0) box.append(el("p", "hint guide-pair-note", "✗ Esta instância ainda não tem webhook: as mensagens não chegam ao agente."));
  for (const w of i.webhooks) {
    const t = uazapiWebhookTexto(w);
    box.append(el("p", t.ok ? "audio-ok" : "hint guide-pair-note", t.text));
    const det = [w.eventos.length > 0 ? `eventos: ${w.eventos.join(", ")}` : null, w.ultimaEntrega !== null ? `última entrega: ${w.ultimaEntrega}` : null, w.ultimoErro !== null ? `último erro: ${w.ultimoErro}` : null].filter((x): x is string => x !== null);
    if (det.length > 0) box.append(el("p", "hint", det.join(" · ")));
  }
  if (i.webhooks.length > 1) { box.append(el("p", "hint", "Esta instância tem mais de um webhook. Para o app não mexer no errado, ajuste no painel da UAZAPI."), botaoAtualizar()); return; }
  const acoes = el("div", "audio-row");
  if (i.webhooks.length === 1) {
    const religar = el("button", "btn btn-ghost btn-small", ocupado === "webhook" && enderecoDraft.trim() === "" ? "Regravando…" : "Religar a entrega"); religar.type = "button"; religar.disabled = ocupado !== null;
    religar.title = "Grava de novo o mesmo webhook: a UAZAPI zera as falhas e volta a entregar se ela o tinha desligado";
    religar.addEventListener("click", () => { enderecoDraft = ""; void fazer("webhook", "webhook", {}, () => "✓ Webhook regravado. Mande uma mensagem de teste para conferir a entrega."); });
    acoes.append(religar);
  }
  acoes.append(botaoAtualizar());
  box.append(acoes);
  if (i.temSegredo) {
    const end = el("input"); end.type = "url"; end.autocomplete = "off"; end.spellcheck = false; end.maxLength = 200; end.disabled = ocupado !== null;
    end.placeholder = "endereço público novo: https://bot.suaempresa.com"; end.value = enderecoDraft; end.setAttribute("aria-label", "Endereço público desta máquina para o webhook");
    const trocar = el("button", "btn btn-ghost btn-small", ocupado === "webhook" && enderecoDraft.trim() !== "" ? "Gravando…" : "Trocar o endereço"); trocar.type = "button";
    const endOk = (): boolean => /^https:\/\/[A-Za-z0-9.-]+(:\d+)?\/?$/.test(end.value.trim());
    trocar.disabled = ocupado !== null || !endOk();
    end.addEventListener("input", () => { enderecoDraft = end.value; trocar.disabled = ocupado !== null || !endOk(); });
    trocar.addEventListener("click", () => ctx.armConfirm(trocar, "Confirmar? as mensagens passam a ir para lá", () => { void fazer("webhook", "webhook", { endereco: end.value.trim().replace(/\/+$/, "") }, () => "✓ Endereço trocado. Mande uma mensagem de teste para conferir a entrega."); }));
    const l = el("div", "support-name uazapi-campo"); l.append(end, trocar);
    box.append(l, el("p", "hint", "Só o domínio (o túnel ou o proxy que leva até esta máquina). O app completa o caminho com o segredo da ponte, que não sai da máquina."));
  } else {
    box.append(el("p", "hint", "A ponte desta máquina não tem o segredo do webhook (UAZAPI_WEBHOOK_SECRET), então o app não monta o endereço: troque no painel da UAZAPI."));
  }
  recadoDe(box, "webhook");
}

/** Abre o tutorial 21 (o modal do WhatsApp aponta para cá numa máquina com a UAZAPI). */
export function abrirGuiaUazapi(): void {
  if (guia === undefined) return;
  ctx.openGuide(guia);
  void refreshUazapi();
}

/** Liga a fonte e os passos do tutorial 21; o renderer.ts chama uma vez. */
export function ligarUazapiGuia(): void {
  registrarFonte("uazapi", () => {
    const st = ctx.waStatus;
    const usa = st === null ? null : st.provedor === "uazapi";
    // Máquina reconhecida e nada lido ainda: a consulta sai daqui, uma vez (o cartão fica "verificando" até ela voltar).
    // Uma falha na abertura (SSH ocupado) é tentada de novo depois de um minuto, sem a pessoa precisar abrir o guia.
    if (usa === true && info === null && !lendo && (erroLeitura === null || Date.now() - consultadoEm > 60_000)) void refreshUazapi();
    if (usa === false && info !== null) { info = null; pararEspera(); }
    return { known: st !== null && (usa === false || info !== null || erroLeitura !== null), dados: { uazapi: { possivel: usa, info } } };
  });
  registrarPassos({ "uazapi-instancia": (txt) => renderInstancia(txt), "uazapi-numero": (txt) => renderNumero(txt), "uazapi-webhook": (txt) => renderWebhook(txt) });
}
