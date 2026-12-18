/**
 * Variante: admin (só o super admin). Aba "Auditoria" da janela de uma pessoa, abaixo de Suporte na lateral: a
 * história da máquina desta janela (quem fez o quê, entregue por quem), o selo da corrente (central e máquina), as
 * linhas que sumiram da máquina e a exportação da prova. O main acha a máquina pela janela; a tela não escolhe.
 * "Limpar" tira da tela o que há até agora (continua guardado na central e na máquina, e a prova exportada leva
 * tudo); o que passa de uma página vem em páginas, a mais nova primeiro.
 * Fábrica com dependências explícitas, como suporte-page.ts.
 */
import type { AuditoriaVisao, MeuBotApi } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { carregando as espera } from "../lib/carregando.js";
import type { PageTab } from "../lib/pages-types.js";
import { ipcErrorText } from "../lib/ipc-error.js";

export interface AuditoriaPageDeps {
  /** Nome da pessoa (ou o alias da máquina) para o título da aba. */
  who: string;
  panelsEl: HTMLElement;
  definePage(id: string, title: string, panel: HTMLElement, render: () => void): PageTab;
  openPage(page: PageTab): void;
  /** Botão de dois cliques (o segundo confirma). */
  armConfirm(btn: HTMLButtonElement, label: string, run: () => void): void;
  api: Pick<MeuBotApi, "adminAuditoria" | "adminAuditoriaExportar" | "adminAuditoriaLimpar">;
}
/** Linhas por página, as mesmas 25 da Auditoria do console: no Duo fechado cada registro é um bloco de três linhas. */
export const POR_PAGINA = 25;
const TIPOS: Record<string, string> = { dono: "dono", admin: "admin", agente: "agente", sistema: "sistema", legado: "antigo" };
const quando = (iso: string): string => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }); };

export function mountAuditoriaPage(deps: AuditoriaPageDeps): { open: () => void } {
  let page: PageTab | null = null;
  let visao: AuditoriaVisao | null = null;
  let erro: string | null = null;
  let lendo = false;
  let filtroTipo = "";
  let filtroTexto = "";
  let msg = "";
  let pagina = 0;
  let verArquivadas = false;

  const selo = (v: AuditoriaVisao): HTMLElement => {
    const s = el("div", "auditoria-selos");
    s.append(el("span", `auditoria-selo ${v.centralQuebraEm === null ? "ok" : "bad"}`, v.centralQuebraEm === null ? "✓ central íntegra" : `✗ central adulterada a partir do registro ${v.centralQuebraEm}`));
    if (!v.maquinaLida) s.append(el("span", "auditoria-selo", v.maquinaErro !== null ? `máquina não lida: ${v.maquinaErro}` : "máquina não lida (suporte desligado)"));
    else s.append(el("span", `auditoria-selo ${v.maquinaQuebraEm === null ? "ok" : "bad"}`, v.maquinaQuebraEm === null ? "✓ cópia da máquina íntegra" : `✗ cópia da máquina adulterada (linha ${v.maquinaQuebraEm + 1})`));
    if (v.faltamNaMaquina > 0) s.append(el("span", "auditoria-selo bad", `✗ ${v.faltamNaMaquina} registro(s) apagado(s) da máquina`));
    return s;
  };

  const registro = (v: AuditoriaVisao, box: HTMLElement): void => {
    box.append(selo(v));
    const barra = el("div", "auditoria-barra");
    const tipo = el("select") as HTMLSelectElement;
    for (const [id, label] of [["", "todos"], ["dono", "dono"], ["admin", "admins"], ["agente", "agente"], ["sistema", "sistema"], ["legado", "antigos"]]) { const o = el("option", "", label) as HTMLOptionElement; o.value = id!; o.selected = filtroTipo === id; tipo.append(o); }
    tipo.addEventListener("change", () => { filtroTipo = tipo.value; pagina = 0; render(); });
    const busca = el("input") as HTMLInputElement; busca.type = "search"; busca.placeholder = "filtrar (nome, número, ação…)"; busca.value = filtroTexto;
    busca.addEventListener("input", () => { filtroTexto = busca.value; pagina = 0; const pos = busca.selectionStart; render(); const nova = page?.panel.querySelector<HTMLInputElement>(".auditoria-barra input[type=search]"); nova?.focus(); if (pos !== null) nova?.setSelectionRange(pos, pos); });
    const atualizar = el("button", "btn btn-ghost btn-small", "Atualizar"); atualizar.type = "button";
    atualizar.addEventListener("click", () => { void ler(); });
    const exp = el("button", "btn btn-ghost btn-small", "Exportar prova"); exp.type = "button";
    exp.addEventListener("click", () => { exp.disabled = true; void deps.api.adminAuditoriaExportar().then((r) => { msg = r === null ? "" : `✓ salvo em ${r.path} (e o .csv ao lado)`; render(); }).catch((e: unknown) => { msg = `✗ ${ipcErrorText(e)}`; render(); }); });
    // Limpar: só há o que limpar com linha fora do arquivo; dois cliques, e quem arquiva é o main (com registro).
    const limpar = el("button", "btn btn-ghost btn-small", "Limpar"); limpar.type = "button"; limpar.title = "Tira da tela os registros de até agora. Nada é apagado: continuam na central, na máquina e na prova exportada.";
    limpar.disabled = !v.linhas.some((l) => !l.arquivada);
    limpar.addEventListener("click", () => deps.armConfirm(limpar, "Limpar a tela?", () => {
      limpar.disabled = true; msg = "";
      void deps.api.adminAuditoriaLimpar().then((nova) => { visao = nova; verArquivadas = false; pagina = 0; filtroTipo = ""; filtroTexto = ""; render(); }).catch((e: unknown) => { msg = `✗ ${ipcErrorText(e)}`; render(); });
    }));
    barra.append(tipo, busca, atualizar, exp, limpar);
    box.append(barra);
    if (msg !== "") box.append(el("p", "hint", msg));
    if (v.arquivadas > 0) {
      const nota = el("p", "hint auditoria-arquivo", `Tela limpa${v.arquivadoEm !== null ? ` em ${quando(v.arquivadoEm)}` : ""}: ${v.arquivadas} ${v.arquivadas === 1 ? "registro guardado" : "registros guardados"} na central e na máquina. `);
      const ver = el("button", "btn btn-ghost btn-small", verArquivadas ? "Ocultar" : "Ver"); ver.type = "button";
      // A leitura falhou (central fora): o botão volta ao que a tela mostra, em vez de dizer "Ocultar" sem lista.
      ver.addEventListener("click", () => { const antes = verArquivadas; verArquivadas = !antes; pagina = 0; void ler().then(() => { if (erro !== null) { verArquivadas = antes; render(); } }); });
      nota.append(ver);
      box.append(nota);
    }
    const q = filtroTexto.trim().toLowerCase();
    const linhas = v.linhas.filter((l) => (filtroTipo === "" || l.quemTipo === filtroTipo) && (q === "" || `${l.quemNome} ${l.texto} ${l.detalhe} ${l.acao} ${l.via}`.toLowerCase().includes(q)));
    const t = el("table", "auditoria-tabela auditoria-registro");
    const cab = el("tr"); for (const h of ["Quando", "Quem", "O quê", "Entregue por", "Máquina"]) cab.append(el("th", "", h));
    t.append(cab);
    const paginas = Math.max(1, Math.ceil(linhas.length / POR_PAGINA));
    pagina = Math.min(Math.max(0, pagina), paginas - 1);
    const ini = pagina * POR_PAGINA;
    for (const l of linhas.slice(ini, ini + POR_PAGINA)) {
      const tr = el("tr", `${l.naMaquina === false ? "apagada" : ""}${l.arquivada ? " arquivada" : ""}`.trim());
      const o = el("td", "", l.texto); if (l.detalhe !== "") o.title = l.detalhe;
      tr.append(el("td", "", quando(l.em)), el("td", "", `${l.quemNome || "—"} (${TIPOS[l.quemTipo] ?? l.quemTipo})`), o, el("td", "hint", `${l.via} · ${quando(l.recebidoEm)}`), el("td", l.naMaquina === false ? "" : "auditoria-normal", l.naMaquina === null ? "—" : l.naMaquina ? "✓" : "apagada"));
      t.append(tr);
    }
    box.append(v.linhas.length === 0 ? el("p", "hint", v.arquivadas > 0 ? "Nada novo desde a limpeza." : "Nenhum registro desta máquina na central ainda.") : linhas.length === 0 ? el("p", "hint", "Nada com esse filtro.") : t);
    if (paginas > 1) {
      const nav = el("div", "auditoria-paginas");
      const ir = (rotulo: string, para: number): HTMLButtonElement => { const b = el("button", "btn btn-ghost btn-small", rotulo) as HTMLButtonElement; b.type = "button"; b.disabled = para < 0 || para >= paginas; b.addEventListener("click", () => { pagina = para; render(); page?.panel.querySelector(".auditoria-barra")?.scrollIntoView({ block: "nearest" }); }); return b; };
      nav.append(ir("‹ Mais novos", pagina - 1), el("span", "hint", `${ini + 1}–${Math.min(ini + POR_PAGINA, linhas.length)} de ${linhas.length} · página ${pagina + 1} de ${paginas}`), ir("Mais antigos ›", pagina + 1));
      box.append(nav);
    }
  };

  function render(): void {
    if (page === null) return;
    const panel = page.panel;
    panel.replaceChildren();
    const head = el("div", "guide-head");
    const body = el("div", "tut-body");
    body.append(el("span", "tut-badge", "auditoria · cópia central"), el("h2", "", deps.who), el("p", "", "Tudo o que o dono, cada admin, o agente e o sistema fizeram nesta máquina. A cópia central só aceita linhas novas: ninguém apaga nem edita por SSH."));
    head.append(body);
    panel.append(head);
    const box = el("div", "auditoria-detalhe");
    if (erro !== null) box.append(el("p", "hint guide-pair-note", `Central de auditoria: ${erro}`));
    if (visao !== null) registro(visao, box);
    else if (lendo) box.append(espera("Lendo o registro…"));
    panel.append(box);
  }

  async function ler(): Promise<void> {
    lendo = true; erro = null; msg = ""; render();
    try { visao = await deps.api.adminAuditoria({ arquivadas: verArquivadas }); } catch (e) { erro = ipcErrorText(e); }
    lendo = false; render();
  }

  return {
    open: () => {
      if (page === null) {
        const panel = el("section", "acervo-panel admin-panel"); panel.hidden = true;
        deps.panelsEl.append(panel);
        page = deps.definePage("auditoria", `Auditoria · ${deps.who}`, panel, render);
        void ler();
      }
      deps.openPage(page);
    },
  };
}
