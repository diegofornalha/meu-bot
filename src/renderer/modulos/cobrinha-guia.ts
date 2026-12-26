/**
 * O módulo "Jogo da cobrinha" no guia (tutorial 22): ligar no passo 1, tirar no passo 3, e a marcação do passo 2, que
 * o app grava sozinho quando a cobrinha aparece na tela sem abas. A regra do que a tela sem abas mostra é do
 * modulos-cobrinha.ts; quem liga e desliga é o renderer.ts (`ctx.mudarCobrinha`), o mesmo caminho do cartão da página Módulos.
 */
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { TUTORIAIS } from "../lib/tutoriais.js";
import { ctx } from "../app/ctx.js";
import { registrarFonte } from "../tutoriais/fontes.js";
import { registrarPassos } from "../tutoriais/passos.js";
import { COBRINHA } from "./modulos-cobrinha.js";

let ocupado = false;
let erro: string | null = null;

function mudar(ligar: boolean): void {
  if (ocupado) return;
  ocupado = true; erro = null; ctx.paintGuide();
  void ctx.mudarCobrinha(ligar).catch((e: unknown) => { erro = ipcErrorText(e); }).finally(() => { ocupado = false; ctx.paintGuide(); });
}

/**
 * Os botões dos passos 1 e 3: o que muda o módulo (o contrário do estado de agora) e o que leva à página Módulos.
 * `destaque`: ligar é o botão principal (passo 1); no passo 3 tirar é opcional, e nada ali chama a atenção.
 */
function botoes(txt: HTMLElement, rotulos: { ligar: string; desligar: string }, destaque: boolean): void {
  const modulo = ctx.moduloDaTelaVazia();
  const ligada = ctx.settings?.cobrinha === true && modulo === null;
  const linha = el("div", "admin-actions");
  const b = el("button", `btn ${destaque && !ligada ? "btn-primary" : "btn-ghost"} btn-small`, ligada ? rotulos.desligar : rotulos.ligar); b.type = "button";
  b.disabled = ocupado;
  b.addEventListener("click", () => mudar(!ligada));
  const m = el("button", "btn btn-ghost btn-small", "Abrir a página Módulos"); m.type = "button";
  m.title = "O cartão \"Jogo da cobrinha\" fica no bloco \"Já incluído\"";
  m.addEventListener("click", () => { ctx.abrirModulos(); });
  linha.append(b, m);
  txt.append(el("p", "hint", modulo !== null ? `Agora: fechar todas as abas mostra ${modulo.rotulo}. Ligar a cobrinha a põe no lugar dele.` : ligada ? "Agora: módulo ligado. Fechar todas as abas mostra a cobrinha." : "Agora: módulo desligado. Fechar todas as abas mostra a página Módulos (o padrão)."), linha);
  if (erro !== null) txt.append(el("p", "hint bad-hint", `Não deu para gravar a escolha: ${erro}`));
}

/** A cobrinha apareceu na tela sem abas com o módulo ligado: o passo 2 do tutorial fica marcado nesta máquina. */
export function cobrinhaApareceu(): void {
  const t = TUTORIAIS.find((x) => x.id === COBRINHA.tutorial);
  if (t === undefined || ctx.settings?.cobrinha !== true || ctx.loadGuideFlags(t).cobrinhaJogou) return;
  ctx.saveGuideFlag(t, "cobrinhaJogou");
  ctx.paintGuide();
}

/** Liga a fonte e os dois passos da cobrinha ao guia; o renderer.ts chama uma vez. */
export function ligarCobrinhaGuia(): void {
  registrarFonte("cobrinha", () => {
    const possivel = ctx.cobrinhaPossivel();
    return { known: ctx.settings !== null && possivel !== null, dados: { cobrinha: { possivel, ligada: ctx.settings === null ? null : ctx.settings.cobrinha && ctx.moduloDaTelaVazia() === null } } };
  });
  registrarPassos({
    "cobrinha-ligar": (txt) => botoes(txt, { ligar: "Ligar o módulo", desligar: "Desligar o módulo" }, true),
    "cobrinha-tirar": (txt) => botoes(txt, { ligar: "Ligar de novo", desligar: "Desligar o módulo" }, false),
  });
}
