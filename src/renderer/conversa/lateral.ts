/**
 * "Perguntar ao lado": um painel à direita (tela cheia no estreito) que responde sobre a conversa aberta sem parar o
 * trabalho dela. As falas são da janela, uma lista por conversa: não vão ao histórico nem ao disco. "Continuar como
 * conversa" abre uma nova com elas. Só aparece quando o /status da máquina traz `lateral` e a conversa é do Claude.
 */
import type { FalaLateral } from "../../shared/lateral.js";
import { ehPerfilClaude } from "../../shared/modelos.js";
import { ctx } from "../app/ctx.js";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { desenharBlocos } from "../lib/desenhos.js";
import { renderMarkdown } from "../lib/markdown.js";
import { desenharTemas } from "./tema-bloco.js";

interface Lado { falas: FalaLateral[]; pergunta: string | null; parcial: string; erro: string; rascunho: string }
const lados = new Map<string, Lado>();
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const input = (): HTMLTextAreaElement => $<HTMLTextAreaElement>("lateral-input");
let mostrada: string | null = null;
let relogio: number | null = null;

const lado = (id: string): Lado => { let l = lados.get(id); if (l === undefined) lados.set(id, l = { falas: [], pergunta: null, parcial: "", erro: "", rascunho: "" }); return l; };
const aberta = (): boolean => !$("lateral").hidden;
/** A conversa aberta aceita perguntas ao lado: Claude, com algo já dito, numa máquina que sabe responder. */
const conversaAgora = (): string | null => { const tab = ctx.active(); return tab !== null && ctx.pageActive === null && ctx.account?.lateral === true && ehPerfilClaude(tab.model) && (tab.busy || (ctx.index.get(tab.id)?.messages.length ?? 0) > 0) ? tab.id : null; };

function bolha(role: "user" | "assistant", texto: string): HTMLElement {
  const b = el("div", `msg msg-${role}`);
  if (role === "user") { b.textContent = texto; return b; }
  const corpo = el("div", "md-body");
  if (texto === "") { b.classList.add("typing"); b.setAttribute("aria-label", "respondendo"); corpo.append(el("span", "typing-dot"), el("span", "typing-dot"), el("span", "typing-dot")); } else { const pronto = renderMarkdown(texto); desenharBlocos(pronto); corpo.append(pronto); }
  b.append(corpo); desenharTemas(corpo); return b;
}
function pintarFalas(): void {
  if (mostrada === null) return;
  const l = lado(mostrada), caixa = $("lateral-falas"), noFim = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 60, nos = l.falas.map((f) => bolha(f.role, f.content));
  if (l.pergunta !== null) nos.push(bolha("user", l.pergunta), bolha("assistant", l.parcial));
  if (nos.length === 0) nos.push(el("p", "lateral-vazio", "Pergunte o que quiser sobre esta conversa. O trabalho dela continua, e nada daqui entra nela."));
  if (l.erro !== "") { const e = el("p", "lateral-erro", l.erro); e.setAttribute("role", "alert"); nos.push(e); }
  caixa.replaceChildren(...nos);
  caixa.setAttribute("aria-busy", String(l.pergunta !== null));
  if (noFim) caixa.scrollTop = caixa.scrollHeight;
  $("lateral-enviar").textContent = l.pergunta === null ? "Perguntar" : "Parar";
  $("lateral-continuar").hidden = l.falas.length === 0 || l.pergunta !== null;
}

/** Acompanha a conversa da frente: troca o painel junto com ela, e o fecha quando ela não aceita perguntas. */
export function paintLateral(): void {
  const id = conversaAgora(), botao = $("lateral-btn");
  botao.hidden = id === null; botao.setAttribute("aria-expanded", String(aberta()));
  if (!aberta()) return;
  if (id === null) { fechar(false); return; }
  if (id !== mostrada) {
    if (mostrada !== null) lado(mostrada).rascunho = input().value;
    mostrada = id; input().value = lado(id).rascunho;
    pintarFalas(); $("lateral-falas").scrollTop = $("lateral-falas").scrollHeight;
  }
  $("lateral-de").textContent = `de “${ctx.index.get(id)?.title ?? "esta conversa"}”`;
}
export function abrirLateral(): void {
  if (conversaAgora() === null) return;
  $("lateral").hidden = false; document.body.classList.add("com-lateral");
  paintLateral(); input().focus();
}
function fechar(focar = true): void {
  if (mostrada !== null) lado(mostrada).rascunho = input().value;
  mostrada = null; $("lateral").hidden = true; document.body.classList.remove("com-lateral"); $("lateral-btn").setAttribute("aria-expanded", "false");
  if (focar) ctx.inputEl.focus();
}
export const alternarLateral = (): void => { if (aberta()) fechar(); else abrirLateral(); };

async function enviar(): Promise<void> {
  const id = mostrada; if (id === null) return;
  const l = lado(id);
  if (l.pergunta !== null) { void window.meuBot.lateralParar(id); return; }
  const pergunta = input().value.trim(); if (pergunta === "") { input().focus(); return; }
  Object.assign(l, { pergunta, parcial: "", erro: "", rascunho: "" }); input().value = ""; pintarFalas(); $("lateral-falas").scrollTop = $("lateral-falas").scrollHeight;
  try {
    const resposta = await window.meuBot.lateralPerguntar(id, l.falas.slice(-20), pergunta);
    if (resposta.trim() !== "") l.falas.push({ role: "user", content: pergunta }, { role: "assistant", content: resposta });
    else devolver(id, l, pergunta);
  } catch (err) { l.erro = `Não consegui responder: ${ipcErrorText(err)}`; devolver(id, l, pergunta); }
  l.pergunta = null; l.parcial = "";
  if (mostrada === id) pintarFalas();
}
/** Sem resposta, a pergunta volta para a caixa, a não ser que a pessoa já tenha escrito outra. */
function devolver(id: string, l: Lado, pergunta: string): void {
  if (mostrada === id) { if (input().value.trim() === "") input().value = pergunta; } else if (l.rascunho.trim() === "") l.rascunho = pergunta;
}
async function continuar(): Promise<void> {
  const id = mostrada; if (id === null) return;
  try {
    const view = await window.meuBot.lateralContinuar(id, lado(id).falas);
    if (view === null) throw new Error("a conversa não está mais aqui");
    lados.delete(id); input().value = ""; fechar(false); ctx.abrirCopia(view); ctx.inputEl.focus();
  } catch (err) { lado(id).erro = `Não consegui abrir a conversa: ${ipcErrorText(err)}`; pintarFalas(); }
}

export function ligarLateral(): void {
  $("lateral-btn").addEventListener("click", alternarLateral);
  $("lateral-painel-fechar").addEventListener("click", () => fechar());
  $("lateral-enviar").addEventListener("click", () => void enviar());
  $("lateral-continuar").addEventListener("click", () => void continuar());
  $("lateral").addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); fechar(); } });
  input().addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); if (mostrada !== null && lado(mostrada).pergunta === null) void enviar(); } });
  window.meuBot.on("lateral:delta", ({ conversationId, text }) => {
    const l = lados.get(conversationId); if (l === undefined || l.pergunta === null) return;
    l.parcial += text;
    if (conversationId === mostrada && relogio === null) relogio = window.setTimeout(() => { relogio = null; pintarFalas(); }, 80);
  });
}
