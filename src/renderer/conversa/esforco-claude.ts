/**
 * Botão "Esforço do Claude", ao lado do modelo: quanto o Claude pensa antes de responder nesta máquina. A escolha fica
 * nas preferências (por máquina) e vai em cada turno. Só aparece em conversa de um perfil do Claude e quando o /status
 * da máquina traz `esforcos`. A parte pura está em src/shared/esforco-claude.ts.
 *
 * Ver e escolher é o adicional meu-bot-esforco: quem não o tem não vê o botão (sem cadeado; quando ele está à venda, a
 * oferta mora no cartão da página Módulos) e os turnos vão em Baixo, que o main aplica. O botão só aparece com o estado
 * lido, para não piscar em quem não o tem. Quem o tem e ainda não escolheu vê o nível em que a conta começa (Máximo no
 * super admin, Baixo nas outras); "Padrão" é uma escolha como as outras, guardada como ESFORCO_PADRAO.
 */
import { ESFORCO_PADRAO, botaoDoEsforco, escolhaQueVale, menuDeEsforco, soComOEsforco, type EsforcoClaude } from "../../shared/esforco-claude.js";
import { ehPerfilClaude } from "../../shared/modelos.js";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { ctx } from "../app/ctx.js";
import { aoMudarEsforco, estadoDoEsforco } from "./esforco-adicional.js";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const wrap = (): HTMLElement => $("claude-effort-wrap");
const btn = (): HTMLButtonElement => $<HTMLButtonElement>("claude-effort-btn");
const menu = (): HTMLElement => $("claude-effort-menu");
let salvando = false;

/** Os níveis que o botão oferece agora; [] = sem botão (outro perfil, máquina sem a opção, ou sem o adicional). */
const niveisAgora = (): EsforcoClaude[] => { const tab = ctx.active(); return tab === null || !ehPerfilClaude(tab.model) || soComOEsforco(estadoDoEsforco()) ? [] : ctx.account?.esforcos ?? []; };
/** O nível que vale agora (null = Padrão): o guardado para esta máquina, ou o nível em que a conta começa. */
const escolhaAgora = (): EsforcoClaude | null => { const e = estadoDoEsforco(); return e === null ? null : escolhaQueVale(e, ctx.settings?.claudeEffortForHost ?? null); };
function fechar(): void { menu().hidden = true; btn().setAttribute("aria-expanded", "false"); }

export function paintEsforcoClaude(): void {
  const niveis = niveisAgora();
  wrap().hidden = niveis.length === 0;
  if (niveis.length === 0) { fechar(); return; }
  const b = botaoDoEsforco(niveis, escolhaAgora());
  [...$("claude-effort-barras").children].forEach((barra, i) => barra.classList.toggle("on", i < b.barras));
  btn().title = b.titulo; btn().setAttribute("aria-label", b.titulo); btn().disabled = salvando;
}

function abrir(): void {
  const itens = menuDeEsforco(niveisAgora(), escolhaAgora()).map((item) => {
    const linha = el("button", `mode-item${item.atual ? " current" : ""}`);
    linha.type = "button"; linha.setAttribute("role", "menuitemradio"); linha.setAttribute("aria-checked", String(item.atual));
    linha.append(el("span", "tick", item.atual ? "✓" : ""), el("span", "name", item.rotulo), el("span", "desc", item.desc));
    linha.addEventListener("click", () => void escolher(item.nivel));
    return linha;
  });
  $("claude-effort-list").replaceChildren(...itens);
  menu().hidden = false; btn().setAttribute("aria-expanded", "true");
  (itens.find((i) => i.classList.contains("current")) ?? itens[0])?.focus();
}

async function escolher(nivel: EsforcoClaude | null): Promise<void> {
  fechar(); btn().focus();
  if (salvando || nivel === escolhaAgora()) return;
  salvando = true; paintEsforcoClaude();
  try { ctx.applySettings(await window.meuBot.setSettings({ claudeEffortForHost: nivel ?? ESFORCO_PADRAO })); }
  catch (err) { const tab = ctx.active(); if (tab !== null) ctx.addNotice(tab, `Não consegui trocar o esforço do Claude: ${ipcErrorText(err)}`, "warn"); }
  finally { salvando = false; paintEsforcoClaude(); }
}

export function ligarEsforcoClaude(): void {
  btn().addEventListener("click", () => { if (menu().hidden) abrir(); else fechar(); });
  document.addEventListener("click", (ev) => { if (!menu().hidden && !wrap().contains(ev.target as Node)) fechar(); }, true);
  menu().addEventListener("keydown", (ev) => {
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const itens = [...menu().querySelectorAll<HTMLElement>(".mode-item")], i = itens.indexOf(document.activeElement as HTMLElement);
    itens[(i + (ev.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length]?.focus();
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !menu().hidden) { ev.stopPropagation(); fechar(); btn().focus(); } }, true);
  // Comprou, a assinatura acabou ou trocou de conta: o botão aparece ou some sem reabrir o app.
  aoMudarEsforco(paintEsforcoClaude);
  paintEsforcoClaude();
}
