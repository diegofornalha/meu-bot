/**
 * Variante: admin (só o super admin). Aba "Auditoria" da janela de uma pessoa, abaixo de Suporte na lateral: a
 * história da máquina desta janela (quem fez o quê, entregue por quem), o selo da corrente (central e máquina), as
 * linhas que sumiram da máquina e a exportação da prova. O main acha a máquina pela janela; a tela não escolhe.
 * "Limpar" tira da tela o que há até agora (continua guardado na central e na máquina, e a prova exportada leva
 * tudo); o que passa de uma página vem em páginas, a mais nova primeiro.
 * Montada com as peças do desenho (pecas.ts): os selos de integridade, a tabela na caixa (lista compacta no Duo
 * fechado) e as faixas de aviso. Fábrica com dependências explícitas, como suporte-page.ts.
 */
import type { AuditoriaVisao, MeuBotApi } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { carregando as espera } from "../lib/carregando.js";
import type { PageTab } from "../lib/pages-types.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { fatiar } from "../lib/paginas.js";
import { icone } from "../lib/icones.js";
import { botaoAtualizar, cabecalhoDaPagina, caixaDaTabela, cartao, faixaDeAviso, faixaDoResultado, marcarPagina, selo, tabela } from "./pecas.js";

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
  let msg: { text: string; bad: boolean } | null = null;
  let pagina = 0;
  let verArquivadas = false;

  // Os selos dizem o estado por extenso ("íntegra", "adulterada", "apagado"); a cor só reforça.
  const selos = (v: AuditoriaVisao): HTMLElement => {
    const s = el("div", "adm-selos");
    s.append(v.centralQuebraEm === null ? selo("central íntegra", "ok") : selo(`central adulterada a partir do registro ${v.centralQuebraEm}`, "erro", true));
    if (!v.maquinaLida) s.append(selo(v.maquinaErro !== null ? `máquina não lida: ${v.maquinaErro}` : "máquina não lida (suporte desligado)", "neutro", true));
    else s.append(v.maquinaQuebraEm === null ? selo("cópia da máquina íntegra", "ok") : selo(`cópia da máquina adulterada (linha ${v.maquinaQuebraEm + 1})`, "erro", true));
    if (v.faltamNaMaquina > 0) s.append(selo(`${v.faltamNaMaquina} registro(s) apagado(s) da máquina`, "erro", true));
    return s;
  };

  const registro = (v: AuditoriaVisao, box: HTMLElement): void => {
    box.append(selos(v));
    const barra = el("div", "adm-form auditoria-barra");
    const tipo = el("select") as HTMLSelectElement; tipo.setAttribute("aria-label", "Quem fez");
    for (const [id, label] of [["", "todos"], ["dono", "dono"], ["admin", "admins"], ["agente", "agente"], ["sistema", "sistema"], ["legado", "antigos"]]) { const o = el("option", "", label) as HTMLOptionElement; o.value = id!; o.selected = filtroTipo === id; tipo.append(o); }
    tipo.addEventListener("change", () => { filtroTipo = tipo.value; pagina = 0; render(); });
    const busca = el("input") as HTMLInputElement; busca.type = "search"; busca.placeholder = "filtrar (nome, número, ação…)"; busca.value = filtroTexto;
    busca.addEventListener("input", () => { filtroTexto = busca.value; pagina = 0; const pos = busca.selectionStart; render(); const nova = page?.panel.querySelector<HTMLInputElement>(".auditoria-barra input[type=search]"); nova?.focus(); if (pos !== null) nova?.setSelectionRange(pos, pos); });
    const exp = el("button", "btn btn-ghost btn-small", "Exportar prova"); exp.type = "button";
    exp.addEventListener("click", () => { exp.disabled = true; void deps.api.adminAuditoriaExportar().then((r) => { msg = r === null ? null : { text: `salvo em ${r.path} (e o .csv ao lado)`, bad: false }; render(); }).catch((e: unknown) => { msg = { text: ipcErrorText(e), bad: true }; render(); }); });
    // Limpar: só há o que limpar com linha fora do arquivo; dois cliques, e quem arquiva é o main (com registro).
    const limpar = el("button", "btn btn-ghost btn-small", "Limpar"); limpar.type = "button"; limpar.title = "Tira da tela os registros de até agora. Nada é apagado: continuam na central, na máquina e na prova exportada.";
    limpar.disabled = !v.linhas.some((l) => !l.arquivada);
    limpar.addEventListener("click", () => deps.armConfirm(limpar, "Limpar a tela?", () => {
      limpar.disabled = true; msg = null;
      void deps.api.adminAuditoriaLimpar().then((nova) => { visao = nova; verArquivadas = false; pagina = 0; filtroTipo = ""; filtroTexto = ""; render(); }).catch((e: unknown) => { msg = { text: ipcErrorText(e), bad: true }; render(); });
    }));
    barra.append(tipo, busca, exp, limpar);
    box.append(barra);
    if (msg !== null) box.append(faixaDoResultado(msg));
    if (v.arquivadas > 0) {
      const nota = el("div", "adm-acao-com-texto");
      const ver = el("button", "btn btn-ghost btn-small", verArquivadas ? "Ocultar" : "Ver"); ver.type = "button";
      // A leitura falhou (central fora): o botão volta ao que a tela mostra, em vez de dizer "Ocultar" sem lista.
      ver.addEventListener("click", () => { const antes = verArquivadas; verArquivadas = !antes; pagina = 0; void ler().then(() => { if (erro !== null) { verArquivadas = antes; render(); } }); });
      nota.append(el("span", "hint", `Tela limpa${v.arquivadoEm !== null ? ` em ${quando(v.arquivadoEm)}` : ""}: ${v.arquivadas} ${v.arquivadas === 1 ? "registro guardado" : "registros guardados"} na central e na máquina.`), ver);
      box.append(nota);
    }
    const q = filtroTexto.trim().toLowerCase();
    const linhas = v.linhas.filter((l) => (filtroTipo === "" || l.quemTipo === filtroTipo) && (q === "" || `${l.quemNome} ${l.texto} ${l.detalhe} ${l.acao} ${l.via}`.toLowerCase().includes(q)));
    const { t, linha } = tabela(["Quando", "Quem", "O quê", "Entregue por", "Máquina"]);
    t.classList.add("auditoria-registro");
    const f = fatiar(linhas.length, POR_PAGINA, pagina);
    pagina = f.pagina;
    const paginas = f.paginas;
    for (const l of linhas.slice(f.ini, f.fim)) {
      const o = el("td", "adm-quebra", l.texto); if (l.detalhe !== "") o.title = l.detalhe;
      const entrega = el("td", "hint auditoria-entrega"); entrega.append(el("span", "", l.via), el("span", "", quando(l.recebidoEm)));
      const maq = el("td", l.naMaquina === false ? "" : "auditoria-normal");
      if (l.naMaquina === true) { const ok = icone("check", 14); ok.classList.add("ok"); maq.title = "A máquina também tem este registro"; maq.append(ok); }
      else maq.append(l.naMaquina === null ? "—" : selo("apagada", "erro"));
      const tr = linha([el("td", "", quando(l.em)), el("td", "", `${l.quemNome || "—"} (${TIPOS[l.quemTipo] ?? l.quemTipo})`), o, entrega, maq]);
      if (l.naMaquina === false) tr.classList.add("apagada");
      if (l.arquivada) tr.classList.add("arquivada");
    }
    box.append(v.linhas.length === 0 ? el("p", "hint", v.arquivadas > 0 ? "Nada novo desde a limpeza." : "Nenhum registro desta máquina na central ainda.") : linhas.length === 0 ? el("p", "hint", "Nada com esse filtro.") : caixaDaTabela(t));
    if (paginas > 1) {
      const nav = el("div", "auditoria-paginas");
      const ir = (rotulo: string, para: number): HTMLButtonElement => { const b = el("button", "btn btn-ghost btn-small", rotulo) as HTMLButtonElement; b.type = "button"; b.disabled = para < 0 || para >= paginas; b.addEventListener("click", () => { pagina = para; render(); page?.panel.querySelector(".auditoria-barra")?.scrollIntoView({ block: "nearest" }); }); return b; };
      nav.append(ir("‹ Mais novos", pagina - 1), el("span", "hint", f.texto), ir("Mais antigos ›", pagina + 1));
      box.append(nav);
    }
  };

  function render(): void {
    if (page === null) return;
    const panel = page.panel;
    panel.replaceChildren();
    panel.append(cabecalhoDaPagina("auditoria · cópia central", deps.who, "Tudo o que o dono, cada admin, o agente e o sistema fizeram nesta máquina. A cópia central só aceita linhas novas: ninguém apaga nem edita por SSH."));
    const atualizar = botaoAtualizar("", () => { void ler(); }); atualizar.disabled = lendo;
    const { raiz: box } = cartao("Registro da máquina", [atualizar]);
    if (erro !== null) box.append(faixaDeAviso("erro", `Central de auditoria: ${erro}`));
    if (visao !== null) registro(visao, box);
    else if (lendo) box.append(espera("Lendo o registro…"));
    panel.append(box);
  }

  async function ler(): Promise<void> {
    lendo = true; erro = null; msg = null; render();
    try { visao = await deps.api.adminAuditoria({ arquivadas: verArquivadas }); } catch (e) { erro = ipcErrorText(e); }
    lendo = false; render();
  }

  return {
    open: () => {
      if (page === null) {
        const panel = el("section", "acervo-panel admin-panel"); marcarPagina(panel); panel.hidden = true;
        deps.panelsEl.append(panel);
        page = deps.definePage("auditoria", `Auditoria · ${deps.who}`, panel, render);
        void ler();
      }
      deps.openPage(page);
    },
  };
}
