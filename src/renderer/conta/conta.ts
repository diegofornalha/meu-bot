/**
 * Conta meu-bot deste Mac, lado da tela: guarda a última ContaView que o main mandou, avisa quem desenha com ela
 * (página "Sua conta" das Configurações, bloqueio Pro do Navegador) e liga o menu da conta no topo.
 */
import type { ContaView } from "../../shared/ipc";
import { ctx } from "../app/ctx.js";
import { montarMenuConta } from "../lib/conta-menu.js";
import { rotulo } from "../lib/teclas.js";

let view: ContaView | null = null;
const ouvintes = new Set<() => void>();
export const contaAtual = (): ContaView | null => view;
export const contaEntrou = (): boolean => view !== null && view.situacao === "dentro";
/** O papel de admin da conta entrada ("super", "admin" ou null), como a tela o conhece; o main confere de novo no servidor. */
export const papelDaConta = (): "super" | "admin" | null => (view !== null && view.situacao === "dentro" ? view.conta?.admin ?? null : null);
export function aoMudarConta(cb: () => void): () => void { ouvintes.add(cb); return () => ouvintes.delete(cb); }
const mudou = (v: ContaView): void => { view = v; for (const cb of ouvintes) cb(); };
/** Na abertura: pega a conta e passa a receber as mudanças. */
export function ligarConta(): void {
  window.meuBot.on("conta:changed", mudou);
  void window.meuBot.contaGet().then(mudou).catch(() => undefined);
  ligarMenuConta();
}

/* ---------- Avatar no topo + menu da conta (molde Rambox): módulo compartilhado com o seletor ---------- */
let menuConta: { pintar: () => void; fechar: () => void } | null = null;
function ligarMenuConta(): void {
  const botoes = ["conta-btn", "conta-btn-mini"].map((id) => document.getElementById(id) as HTMLButtonElement | null).filter((b): b is HTMLButtonElement => b !== null);
  if (botoes.length === 0) return;
  menuConta = montarMenuConta(botoes, {
    api: window.meuBot, view: () => view, aoMudar: mudou,
    extras: () => [
      { ico: "⚙", texto: "Configurações", acao: () => ctx.settingsBtn.click(), atalho: rotulo("⌘,") },
      { ico: "▦", texto: "Tutoriais", acao: () => ctx.openPage(ctx.tutoriaisPage) },
      { ico: "📣", texto: "Novidades", acao: () => { void window.meuBot.openExternal("https://github.com/diegofornalha/meu-bot/blob/main/docs/CHANGELOG.md").catch(() => undefined); } },
    ],
  });
  aoMudarConta(() => { menuConta?.fechar(); menuConta?.pintar(); });
}

/* ---------- O que a página "Sua conta" das Configurações pede (o desenho dela fica em configuracoes/sua-conta.ts) ---------- */
/** Abre o login no navegador (ou reabre, se já esperava) e passa a nova situação a quem desenha com a conta. */
export const entrarNaConta = (): Promise<void> => window.meuBot.contaEntrar().then(mudou);
export const cancelarEntrada = (): Promise<void> => window.meuBot.contaCancelar().then(mudou);
export const sairDaConta = (): Promise<void> => window.meuBot.contaSair().then(mudou);
