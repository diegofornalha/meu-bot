/**
 * O que os recursos do app (docs/guia/recursos.md) põem na barra do Navegador: um botão por recurso, com o menu
 * suspenso dele, e o aviso de que a aba à frente mudou. Este módulo guarda o que cada recurso contribuiu; quem tem a
 * barra é o navegador.ts, que se apresenta aqui quando a cria (`ligarBarra`) e avisa a cada repintura
 * (`navegadorMudou`). A barra nasce só quando a pessoa abre o Navegador, e some quando ele fecha: os botões ficam
 * guardados aqui e voltam para a barra nova.
 */
import type { BotaoDaBarra, RecursoPaginaApi } from "../recursos/api.js";

/** O que o navegador.ts empresta, enquanto a barra existe. */
export interface BarraDoNavegador {
  /** Põe o botão no lugar dos recursos, na barra. */
  colocar(el: HTMLButtonElement): void;
  /** Mostra `conteudo` no menu suspenso da barra (o mesmo do 🧩). */
  abrirMenu(conteudo: HTMLElement): void;
  /** Fecha o menu, se o que está à vista é `conteudo`. */
  fecharMenu(conteudo: HTMLElement): void;
  menuCom(conteudo: HTMLElement): boolean;
  abaAtiva(): number | null;
  nota(texto: string): void;
}

interface Contribuido { el: HTMLButtonElement; menu: HTMLElement; pintar: (() => void) | null }

let barra: BarraDoNavegador | null = null;
const botoes = new Map<string, Contribuido>();
const ouvintes = new Map<string, (() => void)[]>();
const registrar = (linha: string): void => { console.error(linha); };
const motivo = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** O navegador.ts criou a barra (ou a recriou): os botões já contribuídos entram nela. */
export function ligarBarra(b: BarraDoNavegador): void {
  barra = b;
  for (const c of botoes.values()) b.colocar(c.el);
}
/** O Navegador fechou: a barra não existe mais (os botões ficam guardados para a próxima). */
export function desligarBarra(): void { barra = null; }

/** A barra foi repintada (aba à frente mudou, navegou, carregou): cada recurso atualiza o botão dele. */
export function navegadorMudou(): void {
  for (const [id, lista] of ouvintes) for (const f of lista) { try { f(); } catch (e) { registrar(`[recurso ${id}] aoMudarAba lançou: ${motivo(e)}`); } }
}

/** O `api.navegador` de um recurso (src/renderer/recursos/api.ts). */
export function navegadorDoRecurso(id: string): RecursoPaginaApi["navegador"] {
  return {
    botao(): BotaoDaBarra {
      if (botoes.has(id)) throw new Error("botao() já foi chamado: um recurso tem um botão só");
      const el = document.createElement("button");
      el.type = "button"; el.className = "mini-btn nav-recurso"; el.hidden = true; el.dataset["recurso"] = id;
      const menu = document.createElement("div");
      menu.className = "nav-recurso-menu"; menu.dataset["recurso"] = id;
      const c: Contribuido = { el, menu, pintar: null };
      botoes.set(id, c);
      el.addEventListener("click", () => {
        if (barra === null) return;
        if (barra.menuCom(menu)) { barra.fecharMenu(menu); return; }
        barra.abrirMenu(menu);
        try { c.pintar?.(); } catch (e) { registrar(`[recurso ${id}] o menu não pintou: ${motivo(e)}`); }
      });
      barra?.colocar(el);
      return {
        el, menu,
        menuAberto: () => barra !== null && barra.menuCom(menu),
        fecharMenu: () => { barra?.fecharMenu(menu); },
        aoAbrirMenu: (pintar) => { c.pintar = pintar; },
      };
    },
    abaAtiva: () => (barra === null ? null : barra.abaAtiva()),
    aoMudarAba: (ouvinte) => { ouvintes.set(id, [...(ouvintes.get(id) ?? []), ouvinte]); },
    nota: (texto) => { barra?.nota(String(texto)); },
    // O id da fonte vale por poucos segundos e só para esta janela: pede e usa em seguida. O `mandatory` é do Chromium.
    somDaAba: async (aba) => {
      const fonte = await window.meuBot.browserSomDaAba(aba);
      return navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: fonte } } as unknown as MediaTrackConstraints, video: false });
    },
  };
}

/** O recurso foi desligado: o botão sai da barra, o menu dele fecha e os ouvintes somem. */
export function tirarRecursoDaBarra(id: string): void {
  const c = botoes.get(id);
  if (c !== undefined) { barra?.fecharMenu(c.menu); c.el.remove(); c.menu.remove(); botoes.delete(id); }
  ouvintes.delete(id);
}
