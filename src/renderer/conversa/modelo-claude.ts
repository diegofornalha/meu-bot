/**
 * Botão "Modelo do Claude" embaixo do balão do modo: a pessoa escolhe Fable, Opus, Sonnet ou Haiku para a máquina da
 * janela. A escolha fica nas preferências (por máquina) e vai em cada turno; quem resolve o nome do modelo e desce no
 * limite de uso é o backend da máquina. O botão só aparece em conversa de um perfil do Claude e quando o /status da
 * máquina traz `modelos` (backend com o seletor). A parte pura está em src/shared/modelo-claude.ts.
 */
import { botaoDoModeloClaude, escolhaAoClicar, menuDeModelosClaude, type ModeloClaude, type ModelosClaudeDaMaquina } from "../../shared/modelo-claude.js";
import { ehPerfilClaude } from "../../shared/modelos.js";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { ctx } from "../app/ctx.js";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const wrap = (): HTMLElement => $("claude-model-wrap");
const btn = (): HTMLButtonElement => $<HTMLButtonElement>("claude-model-btn");
const menu = (): HTMLElement => $("claude-model-menu");
let salvando = false;

/** Os modelos desta máquina, se a conversa na frente é do Claude e o backend tem o seletor; senão null (sem botão). */
function modelosAgora(): ModelosClaudeDaMaquina | null {
  const tab = ctx.active();
  if (tab === null || !ehPerfilClaude(tab.model)) return null;
  return ctx.account?.modelos ?? null;
}
const escolhaAgora = (): ModeloClaude | null => ctx.settings?.claudeModelForHost ?? null;

function fechar(): void { menu().hidden = true; btn().setAttribute("aria-expanded", "false"); }

/** Repinta o botão (e o menu, se aberto): chamado quando muda a conversa, a conta ou a escolha. */
export function paintModeloClaude(): void {
  const m = modelosAgora();
  wrap().hidden = m === null;
  if (m === null) { fechar(); return; }
  const b = botaoDoModeloClaude(m, escolhaAgora());
  $("claude-model-letter").textContent = b.letra;
  btn().classList.toggle("no-limite", b.noLimite);
  btn().title = b.titulo;
  btn().setAttribute("aria-label", b.titulo);
  btn().disabled = salvando;
  if (!menu().hidden) paintMenu(m);
}

function paintMenu(m: ModelosClaudeDaMaquina): void {
  const lista = $("claude-model-list");
  lista.replaceChildren();
  for (const item of menuDeModelosClaude(m, escolhaAgora())) {
    const li = el("li", `mode-item${item.atual ? " current" : ""}`);
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", item.atual ? "true" : "false");
    li.dataset["modelo"] = item.chave ?? "padrao";
    li.append(el("span", "tick", item.atual ? "✓" : ""), el("span", "name", item.rotulo), el("span", "desc", item.desc));
    li.addEventListener("click", () => { void escolher(m, item.chave); });
    lista.appendChild(li);
  }
}

async function escolher(m: ModelosClaudeDaMaquina, chave: ModeloClaude | null): Promise<void> {
  fechar();
  const nova = escolhaAoClicar(m, chave);
  if (nova === escolhaAgora() || salvando) return;
  salvando = true; paintModeloClaude();
  try {
    ctx.applySettings(await window.meuBot.setSettings({ claudeModelForHost: nova }));
    // O /status relido já vem com a escolha: o nome do rodapé e o "em uso" do botão passam a ser os do próximo turno.
    const status = await window.meuBot.getAccountStatus();
    if (status !== null) { ctx.account = status; ctx.paintContext(ctx.active()); }
  } catch (err) {
    const tab = ctx.active();
    if (tab !== null) ctx.addNotice(tab, `Não consegui trocar o modelo do Claude: ${ipcErrorText(err)}`, "warn");
  } finally { salvando = false; paintModeloClaude(); }
}

export function ligarModeloClaude(): void {
  btn().addEventListener("click", (ev) => {
    ev.stopPropagation();
    const m = modelosAgora();
    if (m === null) return;
    if (!menu().hidden) { fechar(); return; }
    paintMenu(m); menu().hidden = false; btn().setAttribute("aria-expanded", "true");
    // O menu do modo (o balão de cima) fecha: os dois abrem no mesmo canto.
    document.getElementById("mode-menu")?.setAttribute("hidden", "");
  });
  // Na captura: o botão do modo para a propagação do clique dele, e este menu precisa fechar também nesse caso.
  document.addEventListener("click", (ev) => { if (!menu().hidden && (ev.target as HTMLElement).closest(".claude-model-wrap") === null) fechar(); }, true);
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !menu().hidden) { fechar(); btn().focus(); } });
  paintModeloClaude();
}
