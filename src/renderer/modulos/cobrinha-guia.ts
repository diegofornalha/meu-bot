/**
 * O módulo "Jogo da cobrinha" no guia (tutorial 22): instalar no passo 1, tirar no passo 3, e a marcação do passo 2, que
 * o app grava sozinho quando a cobrinha aparece na tela sem abas. A regra do que a tela sem abas mostra é do
 * modulos-cobrinha.ts. Desde 29 dez 2026 o módulo se instala (shared/modulos-do-app.ts): quem instala, liga e remove é
 * a página Módulos (a prévia de Meus módulos pede o clique da pessoa), e os passos daqui só levam até ela.
 */
import { el } from "../lib/dom.js";
import { TUTORIAIS } from "../lib/tutoriais.js";
import { ctx } from "../app/ctx.js";
import { registrarFonte } from "../tutoriais/fontes.js";
import { registrarPassos } from "../tutoriais/passos.js";
import { COBRINHA } from "./modulos-cobrinha.js";

/**
 * O que vale agora e o botão que leva à página Módulos, onde ficam o cartão "Jogo da cobrinha" e "Meus módulos".
 * `destaque`: instalar é o que o passo 1 pede (botão principal); no passo 3 tirar é opcional, e nada ali chama a atenção.
 */
function botoes(txt: HTMLElement, destaque: boolean): void {
  const modulo = ctx.moduloDaTelaVazia();
  const ligada = ctx.cobrinhaLigada() === true && modulo === null;
  const linha = el("div", "admin-actions");
  const m = el("button", `btn ${destaque && !ligada ? "btn-primary" : "btn-ghost"} btn-small`, "Abrir a página Módulos"); m.type = "button";
  m.title = "O cartão \"Jogo da cobrinha\" fica em Módulos gratuitos; depois de instalado, ele também aparece em Meus módulos";
  m.addEventListener("click", () => { ctx.abrirModulos(); });
  linha.append(m);
  txt.append(el("p", "hint", modulo !== null ? `Agora: fechar todas as abas mostra ${modulo.rotulo}. No cartão da cobrinha, "Usar a cobrinha" a põe no lugar dele.` : ligada ? "Agora: módulo instalado e ligado. Fechar todas as abas mostra a cobrinha." : "Agora: sem o módulo ligado nesta máquina. Fechar todas as abas mostra a página Módulos (o padrão)."), linha);
}

/** A cobrinha apareceu na tela sem abas com o módulo ligado: o passo 2 do tutorial fica marcado nesta máquina. */
export function cobrinhaApareceu(): void {
  const t = TUTORIAIS.find((x) => x.id === COBRINHA.tutorial);
  if (t === undefined || ctx.cobrinhaLigada() !== true || ctx.loadGuideFlags(t).cobrinhaJogou) return;
  ctx.saveGuideFlag(t, "cobrinhaJogou");
  ctx.paintGuide();
}

/** Liga a fonte e os dois passos da cobrinha ao guia; o renderer.ts chama uma vez. */
export function ligarCobrinhaGuia(): void {
  registrarFonte("cobrinha", () => {
    const possivel = ctx.cobrinhaPossivel();
    return { known: ctx.settings !== null && possivel !== null, dados: { cobrinha: { possivel, ligada: ctx.settings === null ? null : ctx.cobrinhaLigada() === true && ctx.moduloDaTelaVazia() === null } } };
  });
  registrarPassos({
    "cobrinha-ligar": (txt) => botoes(txt, true),
    "cobrinha-tirar": (txt) => botoes(txt, false),
  });
}
