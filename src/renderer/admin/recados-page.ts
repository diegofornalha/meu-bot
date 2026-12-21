/**
 * Variante: admin. Recados do meu-bot na janela Contas (contas-page.ts): o formulário de um recado (texto, botão
 * opcional, por quantos dias vale e a prévia de como aparece no app da pessoa) e a vista "Recados", que manda para um
 * segmento (só o super admin, com a prévia de quantas contas entram) e lista os enviados com entregues, cliques e
 * dispensados. A conta-api confere quem pode o quê; o app da pessoa mostra em main/conta/recados.ts.
 */
import type { ContasJanelaApi, PreviaDoSegmento, RecadoAlvo, RecadosDoAdmin } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { agoText } from "../lib/admin-view.js";
import { pintarRecado } from "../lib/recado-cartao.js";

/** O WhatsApp do Diego Fornalha (o mesmo dos botões do site): o atalho do botão do recado. */
export const WHATSAPP_DO_DIEGO = "5521923670743";
export const linkDoWhatsapp = (numero: string, texto: string): string => `https://wa.me/${numero.replace(/\D/g, "")}${texto.trim() === "" ? "" : `?text=${encodeURIComponent(texto.trim())}`}`;
const TEXTO_MAX = 600;

/**
 * O formulário de um recado para `alvo`. Devolve o elemento (a página o guarda e o recoloca a cada repintura, para o
 * texto não se perder quando a lista é relida). `aoEnviado` recebe quantas contas receberam.
 */
export function formularioDeRecado(opts: { alvo: () => RecadoAlvo | null; para: string; api: ContasJanelaApi; aoEnviado: (contas: number) => void; aoCancelar?: () => void }): HTMLElement {
  const box = el("div", "recado-form");
  box.append(el("strong", "", `Recado para ${opts.para}`));
  box.append(el("p", "hint", "Aparece no app da pessoa como notificação e como um cartão \"meu-bot\" no topo, até ela dispensar. Chega quando o app dela buscar (até 30 min, ou ao focar a janela)."));
  const texto = el("textarea"); texto.rows = 4; texto.maxLength = TEXTO_MAX; texto.placeholder = "O que a pessoa vai ler…";
  const conta = el("span", "hint");
  const comBotao = el("input"); comBotao.type = "checkbox";
  const rotulo = el("input"); rotulo.type = "text"; rotulo.maxLength = 30; rotulo.placeholder = "Texto do botão (ex.: Falar no WhatsApp)";
  const url = el("input"); url.type = "url"; url.placeholder = "https://…";
  const zap = el("button", "btn btn-ghost btn-small", "WhatsApp do Diego"); zap.type = "button";
  zap.title = `Preenche o botão com o WhatsApp +55 21 92367-0743 e uma mensagem pronta`;
  const dias = el("select");
  for (const d of [3, 7, 14, 30]) { const o = el("option", "", `vale ${d} dias`); o.value = String(d); if (d === 14) o.selected = true; dias.append(o); }
  const previa = el("div", "recado"); previa.hidden = true;
  const erro = el("p", "hint bad-hint"); erro.hidden = true;
  const enviar = el("button", "btn btn-primary btn-small", "Enviar"); enviar.type = "button";
  const botaoLinha = el("div", "recado-form-botao"); botaoLinha.append(rotulo, url, zap); botaoLinha.hidden = true;
  const lblBotao = el("label", "recado-form-chave"); lblBotao.append(comBotao, el("span", "", "Com um botão"));

  const pedido = (): { texto: string; botao: { rotulo: string; url: string } | null } => ({
    texto: texto.value.trim(),
    botao: comBotao.checked && rotulo.value.trim() !== "" && url.value.trim() !== "" ? { rotulo: rotulo.value.trim(), url: url.value.trim() } : null,
  });
  const atualizar = (): void => {
    const p = pedido();
    conta.textContent = `${texto.value.length}/${TEXTO_MAX}`;
    botaoLinha.hidden = !comBotao.checked;
    const urlRuim = comBotao.checked && url.value.trim() !== "" && !/^https:\/\//.test(url.value.trim());
    erro.hidden = !urlRuim; if (urlRuim) erro.textContent = "O link do botão precisa começar com https://";
    enviar.disabled = p.texto === "" || urlRuim || (comBotao.checked && p.botao === null);
    // A prévia é o mesmo cartão do app (os botões dela não fazem nada).
    pintarRecado(previa, p.texto === "" ? [] : [{ id: "previa", texto: p.texto, botao: p.botao }], { recadosLista: async () => [], recadosDispensar: async () => [], recadosAbrir: async () => undefined });
  };
  for (const x of [texto, rotulo, url]) x.addEventListener("input", atualizar);
  comBotao.addEventListener("change", atualizar);
  zap.addEventListener("click", () => {
    comBotao.checked = true;
    if (rotulo.value.trim() === "") rotulo.value = "Falar no WhatsApp";
    url.value = linkDoWhatsapp(WHATSAPP_DO_DIEGO, "Olá Diego! Vi o recado no meu-bot e quero conversar.");
    atualizar();
  });
  let armado = false;
  enviar.addEventListener("click", () => {
    const alvo = opts.alvo();
    if (alvo === null) { erro.hidden = false; erro.textContent = "Escolha para quem antes."; return; }
    // Dois cliques: o primeiro arma, o segundo envia (não há desfazer na pessoa: só cancelar depois).
    if (!armado) { armado = true; enviar.textContent = "Confirmar envio"; setTimeout(() => { armado = false; enviar.textContent = "Enviar"; }, 4000); return; }
    armado = false; enviar.disabled = true; enviar.textContent = "Enviando…";
    const p = pedido();
    void opts.api.recadoEnviar({ texto: p.texto, botao: p.botao, alvo, dias: Number(dias.value) }, "estavel")
      .then((r) => {
        if (!r.ok) { erro.hidden = false; erro.textContent = `Não foi: ${r.erro}.`; return; }
        texto.value = ""; comBotao.checked = false; rotulo.value = ""; url.value = "";
        opts.aoEnviado(r.contas);
      })
      .catch((e: unknown) => { erro.hidden = false; erro.textContent = `Não foi: ${ipcErrorText(e)}.`; })
      .finally(() => { enviar.textContent = "Enviar"; atualizar(); });
  });
  const acoes = el("div", "recado-acoes"); acoes.append(enviar, dias);
  if (opts.aoCancelar !== undefined) { const fechar = el("button", "btn btn-ghost btn-small", "Fechar"); fechar.type = "button"; fechar.addEventListener("click", opts.aoCancelar); acoes.append(fechar); }
  box.append(texto, conta, lblBotao, botaoLinha, el("span", "hint", "Como aparece no app:"), previa, erro, acoes);
  atualizar();
  return box;
}

/** Texto curto de quem recebeu um recado. */
const paraQuem = (r: Extract<RecadosDoAdmin, { estado: "ok" }>["recados"][number], segmentos: { nome: string; rotulo: string }[]): string => {
  if (r.alvo.tipo === "conta") return r.alvo.email ?? r.alvo.conta.slice(0, 8);
  const [nome, versao] = r.alvo.segmento.split(":");
  const rot = segmentos.find((s) => s.nome === nome)?.rotulo ?? nome ?? "";
  return versao === undefined ? rot : `${rot} (${versao})`;
};

/** A lista dos recados enviados (todos, ou os de uma conta). */
export function listaDeRecados(lidos: RecadosDoAdmin | null, api: ContasJanelaApi, aoMudar: () => void): HTMLElement {
  const box = el("div", "recados-lista");
  if (lidos === null) { box.append(el("p", "hint", "Lendo os recados…")); return box; }
  if (lidos.estado !== "ok") { box.append(el("p", "hint bad-hint", `Não deu para ler os recados: ${lidos.motivo}.`)); return box; }
  if (lidos.recados.length === 0) { box.append(el("p", "hint", "Nenhum recado enviado ainda.")); return box; }
  const t = el("table", "auditoria-tabela contas-tabela");
  const cab = el("tr"); for (const h of ["Recado", "Para", "Chegou", ""]) cab.append(el("th", "", h)); t.append(cab);
  for (const r of lidos.recados) {
    const tr = el("tr");
    const txt = el("td"); txt.append(el("span", "", r.texto.length > 140 ? `${r.texto.slice(0, 139)}…` : r.texto), el("br"), el("span", "hint", `${agoText(r.criadoEm)} · ${r.criadoPor}${r.botao !== null ? ` · botão "${r.botao.rotulo}"` : ""}`));
    const chegou = el("td", "", `${r.entregues}/${r.contas}`);
    chegou.append(el("br"), el("span", "hint", `${r.clicados} clique${r.clicados === 1 ? "" : "s"} · ${r.dispensados} dispensado${r.dispensados === 1 ? "" : "s"}`));
    const acao = el("td");
    const vencido = Date.parse(r.expiraEm) <= Date.now();
    if (r.canceladoEm !== null) acao.append(el("span", "hint", "cancelado"));
    else if (vencido) acao.append(el("span", "hint", "vencido"));
    else {
      const b = el("button", "btn btn-ghost btn-small", "Cancelar"); b.type = "button";
      b.title = "Tira o recado do app de quem ainda não dispensou";
      b.addEventListener("click", () => {
        if (b.dataset["armado"] !== "1") { b.dataset["armado"] = "1"; b.textContent = "Confirmar"; setTimeout(() => { b.dataset["armado"] = ""; b.textContent = "Cancelar"; }, 4000); return; }
        b.disabled = true;
        void api.recadoCancelar(r.id, "estavel").then((x) => { if (!x.ok) { b.textContent = x.erro; return; } aoMudar(); }, (e: unknown) => { b.textContent = ipcErrorText(e); });
      });
      acao.append(b, el("br"), el("span", "hint", `até ${new Date(r.expiraEm).toLocaleDateString("pt-BR")}`));
    }
    tr.append(txt, el("td", "", paraQuem(r, lidos.segmentos)), chegou, acao);
    t.append(tr);
  }
  box.append(t);
  return box;
}

/**
 * O envio para um segmento: escolher o segmento (e a versão no app-antigo), ver a prévia de quantas contas entram e
 * escrever o recado. Devolve o elemento (guardado pela página entre repinturas).
 */
export function envioParaSegmento(opts: { api: ContasJanelaApi; segmentos: () => { nome: string; rotulo: string }[]; aoEnviado: (contas: number) => void }): HTMLElement {
  const box = el("div", "recado-segmento");
  box.append(el("strong", "", "Para um segmento"), el("p", "hint", "Só o super admin. Quem recusou ofertas no console e quem recebeu recado de segmento nos últimos 7 dias fica de fora."));
  const sel = el("select"); const versao = el("input"); versao.type = "text"; versao.placeholder = "versão de corte, ex.: 1.15.0"; versao.hidden = true;
  const previa = el("p", "hint");
  const ver = el("button", "btn btn-ghost btn-small", "Ver quantas contas"); ver.type = "button";
  const pintarOpcoes = (): void => {
    if (sel.options.length > 0) return;
    const vazio = el("option", "", "Escolha o segmento…"); vazio.value = ""; sel.append(vazio);
    for (const s of opts.segmentos()) { const o = el("option", "", s.rotulo); o.value = s.nome; sel.append(o); }
  };
  const alvo = (): RecadoAlvo | null => (sel.value === "" ? null : sel.value === "app-antigo" ? { tipo: "segmento", segmento: sel.value, versao: versao.value.trim() } : { tipo: "segmento", segmento: sel.value });
  const textoDaPrevia = (p: PreviaDoSegmento): string => p.estado !== "ok" ? `Não deu para ver: ${p.motivo}.` : `${p.recebem} conta${p.recebem === 1 ? "" : "s"} recebe${p.recebem === 1 ? "" : "m"} agora (${p.noSegmento} no segmento; ${p.recusaram} recusaram ofertas; ${p.travadas} receberam outro há menos de 7 dias).`;
  sel.addEventListener("change", () => { versao.hidden = sel.value !== "app-antigo"; previa.textContent = ""; });
  ver.addEventListener("click", () => {
    if (sel.value === "") { previa.textContent = "Escolha o segmento."; return; }
    ver.disabled = true; previa.textContent = "Contando…";
    void opts.api.recadoPrevia(sel.value, sel.value === "app-antigo" ? versao.value.trim() : null, "estavel")
      .then((p) => { previa.textContent = textoDaPrevia(p); }, (e: unknown) => { previa.textContent = `Não deu para ver: ${ipcErrorText(e)}.`; })
      .finally(() => { ver.disabled = false; });
  });
  const linhaSeg = el("div", "recado-acoes"); linhaSeg.append(sel, versao, ver);
  box.append(linhaSeg, previa, formularioDeRecado({ alvo, para: "o segmento escolhido", api: opts.api, aoEnviado: opts.aoEnviado }));
  // A página só cria este bloco depois da primeira leitura da lista, que traz os segmentos.
  pintarOpcoes();
  return box;
}
