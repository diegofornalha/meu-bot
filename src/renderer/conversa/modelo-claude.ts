/**
 * Botão "Modelo do Claude" embaixo do balão do modo: a pessoa escolhe Fable, Opus, Sonnet ou Haiku para a máquina da
 * janela. A escolha fica nas preferências (por máquina) e vai em cada turno; quem resolve o nome do modelo e desce no
 * limite de uso é o backend da máquina. O botão só aparece em conversa de um perfil do Claude e quando o /status da
 * máquina traz `modelos` (backend com o seletor). A parte pura está em src/shared/modelo-claude.ts.
 *
 * No Claude Code Compartilhado o modelo do topo é um adicional pago: o degrau vem em `bloqueados`, o item do menu
 * ganha o cadeado e o preço do catálogo, e o clique abre a página do adicional no Marketplace (console da conta).
 */
import { ADDON_MODELO_AVANCADO, SLUG_MODELO_AVANCADO, botaoDoModeloClaude, escolhaAoClicar, escolhaBloqueada, menuDeModelosClaude, type ModeloClaude, type ModelosClaudeDaMaquina } from "../../shared/modelo-claude.js";
import { ehPerfilClaude } from "../../shared/modelos.js";
import { caminhoDoMarketplace, reais } from "../modulos/modulos-oferta-core.js";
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

/** O adicional no catálogo do ambiente: o preço ("R$ 97", ou null se não veio) e a página dele. undefined = ainda não lido. */
let oferta: { preco: string | null; slug: string } | undefined;
let lendoOferta = false;
/** Lê a oferta uma vez por janela, na primeira vez que um degrau aparece bloqueado. Sem catálogo, o menu sai sem preço. */
function lerOferta(): void {
  if (oferta !== undefined || lendoOferta) return;
  lendoOferta = true;
  window.meuBot.modulosOferta(ADDON_MODELO_AVANCADO)
    .then((o) => { oferta = { preco: o.aVenda === null ? null : reais(o.aVenda.centavos), slug: o.aVenda?.slug ?? SLUG_MODELO_AVANCADO }; })
    .catch(() => { oferta = { preco: null, slug: SLUG_MODELO_AVANCADO }; })
    .finally(() => { lendoOferta = false; paintModeloClaude(); });
}
/** Um aviso por máquina, na primeira vez que o modelo do topo aparece como adicional; some a marca quando ele volta. */
const chaveDoAviso = (): string => `modelo-adicional:avisado:${ctx.windowHost}`;
function avisarUmaVez(m: ModelosClaudeDaMaquina): void {
  try {
    if (m.bloqueados.length === 0) { localStorage.removeItem(chaveDoAviso()); return; }
    const tab = ctx.active();
    if (oferta === undefined || tab === null || localStorage.getItem(chaveDoAviso()) === "1") return;
    localStorage.setItem(chaveDoAviso(), "1");
    const nome = (chave: string): string => m.lista.find((d) => d.chave === chave)?.rotulo ?? chave;
    const topo = m.bloqueados.map(nome).join(", "), agora = m.emUso === "padrao" ? "modelo de baixo" : nome(m.emUso);
    ctx.addNotice(tab, `O ${topo} é um adicional do Claude Code Compartilhado${oferta.preco === null ? "" : ` (${oferta.preco} por mês)`}. As conversas desta máquina seguem no ${agora}; para contratar, toque no botão de modelo, embaixo do balão.`, "info");
  } catch { /* sem armazenamento: o cadeado do menu já diz */ }
}
/** A escolha gravada caiu num degrau que passou a pedir o adicional: desfaz, para o turno não pedir o que a máquina recusa. */
let desfez = false;
function desfazerEscolhaBloqueada(): void {
  // Uma tentativa por janela: se gravar falhar, o backend ainda parte do degrau livre (e avisa na conversa).
  if (salvando || desfez) return;
  salvando = true; desfez = true;
  window.meuBot.setSettings({ claudeModelForHost: null })
    .then((s) => { ctx.applySettings(s); })
    .catch(() => undefined)
    .finally(() => { salvando = false; paintModeloClaude(); });
}

/** Repinta o botão (e o menu, se aberto): chamado quando muda a conversa, a conta ou a escolha. */
export function paintModeloClaude(): void {
  const m = modelosAgora();
  wrap().hidden = m === null;
  if (m === null) { fechar(); return; }
  if (m.bloqueados.length > 0) lerOferta();
  avisarUmaVez(m);
  if (escolhaBloqueada(m, escolhaAgora())) desfazerEscolhaBloqueada();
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
  for (const item of menuDeModelosClaude(m, escolhaAgora(), oferta?.preco ?? null)) {
    const li = el("li", `mode-item${item.atual ? " current" : ""}${item.bloqueado ? " adicional" : ""}`);
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", item.atual ? "true" : "false");
    li.dataset["modelo"] = item.chave ?? "padrao";
    li.append(el("span", "tick", item.bloqueado ? "🔒" : item.atual ? "✓" : ""), el("span", "name", item.rotulo), el("span", "desc", item.desc));
    li.addEventListener("click", () => { if (item.bloqueado) contratar(); else void escolher(m, item.chave); });
    lista.appendChild(li);
  }
}

/** O degrau com cadeado: abre a página do adicional no Marketplace (console da conta, já com a sessão do app). */
function contratar(): void {
  fechar();
  void window.meuBot.contaAbrirConsole(caminhoDoMarketplace(oferta?.slug ?? SLUG_MODELO_AVANCADO)).catch((err: unknown) => {
    const tab = ctx.active();
    if (tab !== null) ctx.addNotice(tab, `Não consegui abrir o Marketplace: ${ipcErrorText(err)}`, "warn");
  });
}

async function escolher(m: ModelosClaudeDaMaquina, chave: ModeloClaude | null): Promise<void> {
  fechar();
  const nova = escolhaAoClicar(m, chave, escolhaAgora());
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
