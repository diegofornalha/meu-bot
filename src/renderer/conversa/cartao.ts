/**
 * Cartão da conversa: o clique no título da aba que está na frente abre as informações dela (máquina, modo, datas,
 * mensagens, origem, sessão do Claude Code), com renomear no próprio nome e o menu de ações no ⋯. O molde é o cartão
 * do workspace do Conductor. Um só por vez; fecha com clique fora, Esc, redimensionar ou troca de aba (quem troca
 * chama `fecharCartaoConversa`). O ⋯ não o fecha: o menu abre ao lado e o cartão segue ali, para a pessoa não perder
 * de vista a conversa em que está mexendo; só a ação que tira a aba da frente (fechar, arquivar, excluir) o leva junto.
 *
 * iPhone Duo first: no Duo fechado ele é uma folha de baixo para cima, na largura da tela; aberto ou no Mac largo,
 * um popover sob a aba. A posição é do CSS (`.cartao-conversa`, style.css); aqui só entra a âncora do popover.
 */
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { CLASSE_DUO_FECHADO } from "../lib/dobra.js";
import { infoBalloon } from "../lib/info-balloon.js";
import { cliqueForaFecha, pontoDoMenuDoCartao, sessaoCurta, type LinhaDoCartao } from "../lib/cartao-conversa-core.js";
import { CHAVE_ULTIMO_APP, appDaTecla, appPadrao, rotuloDeAbrir, type AbrirEmEstado, type AppDeAbrirView } from "../../shared/abrir-em.js";

/** O que o menu do ⋯ faz no cartão que continuou aberto por trás dele. */
export interface CartaoAberto {
  /** Põe o nome em edição, no próprio cartão. false = o cartão já fechou, e quem chamou renomeia de outro jeito. */
  renomear: () => boolean;
  /** O "✓ ID copiado" no botão do rodapé. */
  copiado: () => void;
}

export interface CartaoDeps {
  /** O nome inteiro da conversa, relido a cada pintura (muda ao renomear). */
  titulo: () => string;
  linhas: () => LinhaDoCartao[];
  /** Grava o nome novo (vazio volta ao título automático). */
  aoRenomear: (valor: string) => void;
  /** O ⋯: o menu de ações da conversa, com o cartão aberto por trás, em `ponto` (px da página). Resolve quando o menu fechou e a ação rodou. */
  aoMenu: (cartao: CartaoAberto, ponto: { x: number; y: number }) => Promise<void>;
  /** Copia o ID da conversa; `copiado` roda só se a cópia deu certo. */
  aoCopiarId: (copiado: () => void) => void;
  /** A sessão do Claude Code por trás da conversa; null = a máquina ainda não tem uma. */
  sessao: () => Promise<{ sessionId: string; file: string } | null>;
  /** "Abrir em": a pasta do Este computador e os apps daqui; null = sem pasta ou app sem a ponte (a linha não aparece). */
  pasta: () => Promise<AbrirEmEstado | null>;
  /** Abre a pasta no app escolhido; rejeita com o motivo quando não abre. */
  aoAbrirEm: (id: string) => Promise<void>;
  /** Copia o caminho da pasta; `copiado` roda só se a cópia deu certo. */
  aoCopiarCaminho: (pasta: string, copiado: () => void) => void;
}

const ICONE_DO_TIPO = { arquivos: "folder", terminal: "terminal", editor: "blocks" } as const;
const ultimoApp = (): string | null => { try { return localStorage.getItem(CHAVE_ULTIMO_APP); } catch { return null; } };
const lembrarApp = (id: string): void => { try { localStorage.setItem(CHAVE_ULTIMO_APP, id); } catch { /* opcional */ } };

/**
 * A linha da pasta (molde do Conductor): o caminho, um botão que abre no último app usado e a seta que mostra a
 * lista (teclas 1 a 9 com ela aberta), com "Copiar caminho" no fim. Devolve o que o Esc e as teclas do cartão usam.
 */
function montarPasta(p: AbrirEmEstado, deps: CartaoDeps, fechar: () => void): { el: HTMLElement; tecla: (ev: KeyboardEvent) => boolean } {
  const caixa = el("div", "cc-pasta");
  const caminho = el("span", "cc-pasta-caminho"); caminho.title = p.pasta;
  caminho.append(icone("folder", 14), el("span", "cc-pasta-texto", p.curto));
  const dividido = el("div", "cc-abrir");
  const principal = el("button", "cc-abrir-principal"); principal.type = "button";
  const seta = el("button", "cc-abrir-seta"); seta.type = "button"; seta.title = "Escolher onde abrir"; seta.setAttribute("aria-label", "Escolher onde abrir");
  seta.setAttribute("aria-haspopup", "menu"); seta.setAttribute("aria-expanded", "false"); seta.append(icone("chevron-down", 14));
  dividido.append(principal, seta);
  const lista = el("div", "cc-abrir-lista"); lista.setAttribute("role", "menu"); lista.hidden = true;
  const aviso = el("div", "cc-pasta-aviso"); aviso.hidden = true;
  const pintarPrincipal = (): void => { const a = appPadrao(p.apps, ultimoApp()); if (a !== null) { principal.textContent = rotuloDeAbrir(a); principal.dataset["id"] = a.id; } };
  const abrirLista = (aberta: boolean): void => { lista.hidden = !aberta; seta.setAttribute("aria-expanded", aberta ? "true" : "false"); if (aberta) lista.querySelector<HTMLElement>("button")?.focus(); };
  const abrir = (a: AppDeAbrirView): void => {
    aviso.hidden = true;
    void deps.aoAbrirEm(a.id).then(() => { lembrarApp(a.id); fechar(); }, (e: unknown) => {
      // O motivo vem do main já em frase ("o Zed não abriu: …"); sai só o envelope do IPC.
      const motivo = (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
      aviso.textContent = motivo.charAt(0).toUpperCase() + motivo.slice(1); aviso.hidden = false; abrirLista(false);
    });
  };
  p.apps.forEach((a, i) => {
    const item = el("button", "cc-abrir-item"); item.type = "button"; item.setAttribute("role", "menuitem");
    item.append(icone(ICONE_DO_TIPO[a.tipo], 14), el("span", "cc-abrir-nome", a.rotulo));
    if (i < 9) { const k = el("kbd", "cc-abrir-tecla", String(i + 1)); k.setAttribute("aria-hidden", "true"); item.append(k); }
    item.addEventListener("click", () => abrir(a));
    lista.append(item);
  });
  const copiar = el("button", "cc-abrir-item cc-abrir-copiar"); copiar.type = "button"; copiar.setAttribute("role", "menuitem");
  const copiarNome = el("span", "cc-abrir-nome", "Copiar caminho");
  copiar.append(icone("link", 14), copiarNome);
  copiar.addEventListener("click", () => deps.aoCopiarCaminho(p.pasta, () => { copiarNome.textContent = "✓ Caminho copiado"; window.setTimeout(() => { copiarNome.textContent = "Copiar caminho"; }, 1500); }));
  lista.append(copiar);
  principal.addEventListener("click", () => { const a = appPadrao(p.apps, ultimoApp()); if (a !== null) abrir(a); });
  seta.addEventListener("click", () => abrirLista(lista.hidden !== false));
  pintarPrincipal();
  caixa.append(caminho, dividido, lista, aviso);
  // Com a lista aberta: 1 a 9 abrem no app daquele número e o Esc fecha só a lista. true = a tecla era daqui.
  const tecla = (ev: KeyboardEvent): boolean => {
    if (lista.hidden) return false;
    if (ev.key === "Escape") { abrirLista(false); seta.focus(); return true; }
    const a = ev.metaKey || ev.ctrlKey || ev.altKey ? null : appDaTecla(p.apps, ev.key);
    if (a === null) return false;
    abrir(a);
    return true;
  };
  return { el: caixa, tecla };
}

const LARGURA = 320, MARGEM = 8;
let aberto: { veu: HTMLElement; ancora: HTMLElement; soltar: () => void } | null = null;

export const cartaoConversaAberto = (): boolean => aberto !== null;

/** Fecha o cartão. Com `ancora`, só se ele for o daquela aba (a aba que saiu da tela leva o dela, não o de outra). */
export function fecharCartaoConversa(ancora?: HTMLElement): void {
  if (aberto === null || (ancora !== undefined && aberto.ancora !== ancora)) return;
  const a = aberto;
  aberto = null;
  a.soltar();
  a.veu.remove();
  a.ancora.setAttribute("aria-expanded", "false");
}

/** Abre o cartão sob `ancora` (a aba); com ele já aberto nela, fecha. */
export function abrirCartaoConversa(ancora: HTMLElement, deps: CartaoDeps): void {
  const mesma = aberto?.ancora === ancora;
  fecharCartaoConversa();
  if (mesma) return;

  const veu = el("div", "cartao-conversa-veu");
  const cartao = el("div", "cartao-conversa");
  cartao.setAttribute("role", "dialog");
  cartao.setAttribute("aria-label", "Informações da conversa");
  cartao.tabIndex = -1;

  // Cabeçalho: o nome (clicar vira campo) e o ⋯.
  const topo = el("div", "cc-topo");
  const nome = el("button", "cc-nome", deps.titulo()); nome.type = "button"; nome.title = "Renomear";
  const lapis = el("span", "cc-lapis"); lapis.append(icone("pencil", 13)); lapis.setAttribute("aria-hidden", "true");
  nome.append(lapis);
  const menu = el("button", "cc-menu"); menu.type = "button"; menu.title = "Ações da conversa"; menu.setAttribute("aria-label", "Ações da conversa"); menu.setAttribute("aria-haspopup", "menu"); menu.setAttribute("aria-expanded", "false");
  menu.append(icone("ellipsis", 16));
  topo.append(nome, menu);

  const grade = el("div", "cc-grade");
  for (const l of deps.linhas()) {
    const rotulo = el("span", "cc-rotulo"); rotulo.append(icone(l.icone, 14), el("span", "", l.rotulo));
    // O ⓘ fica ao lado do rótulo (como o "Agent cost ⓘ" do Conductor): os valores seguem alinhados na coluna da direita.
    const info = l.info;
    if (info !== undefined) {
      const mais = el("button", "cc-info"); mais.type = "button"; mais.title = info.titulo; mais.setAttribute("aria-label", info.titulo);
      mais.append(icone("info", 13));
      mais.addEventListener("click", () => infoBalloon(info.titulo, info.texto));
      rotulo.append(mais);
    }
    const valor = el("span", "cc-valor", l.valor);
    if (l.dica !== "") valor.title = l.dica;
    grade.append(rotulo, valor);
  }

  // Rodapé: a sessão do Claude Code (chega depois, da máquina) e o "Copiar ID", que serve mesmo sem ela.
  const rodape = el("div", "cc-rodape");
  const sessao = el("span", "cc-sessao");
  const copiar = el("button", "btn btn-ghost btn-small cc-copiar", "Copiar ID"); copiar.type = "button";
  copiar.title = "Copia o endereço desta conversa na máquina, para colar numa IA ou mandar para alguém";
  rodape.append(sessao, copiar);

  cartao.append(topo, grade, rodape);
  veu.append(cartao);
  document.body.append(veu);

  // Popover: sob a aba, sem sair da janela. Na folha do Duo fechado a posição é toda do CSS.
  if (!document.body.classList.contains(CLASSE_DUO_FECHADO)) {
    const r = ancora.getBoundingClientRect();
    cartao.style.top = `${Math.round(r.bottom + 6)}px`;
    cartao.style.left = `${Math.max(MARGEM, Math.min(Math.round(r.left), window.innerWidth - LARGURA - MARGEM))}px`;
  }

  const abertoEm = performance.now();
  let teclaDaPasta: ((ev: KeyboardEvent) => boolean) | null = null;
  // O Esc dentro do campo do nome é dele (cancela só a edição); este ouvinte corre antes, na captura, e por isso o deixa passar.
  const onTecla = (ev: KeyboardEvent): void => {
    if (ev.target instanceof HTMLElement && ev.target.classList.contains("cc-nome-campo")) return;
    // A lista do "abrir em" aberta fica com as teclas dela (1 a 9 e o Esc, que fecha só a lista).
    if (document.querySelector(".info-veil") === null && teclaDaPasta?.(ev) === true) { ev.stopPropagation(); ev.preventDefault(); return; }
    if (ev.key !== "Escape") return;
    // Com o balão do ⓘ aberto por cima, o Esc é dele: fecha só o balão, e o cartão fica.
    if (document.querySelector(".info-veil") !== null) return;
    ev.stopPropagation(); ev.preventDefault(); fecharCartaoConversa();
  };
  const onResize = (): void => fecharCartaoConversa();
  document.addEventListener("keydown", onTecla, true);
  window.addEventListener("resize", onResize);
  const atual = { veu, ancora, soltar: (): void => { document.removeEventListener("keydown", onTecla, true); window.removeEventListener("resize", onResize); } };
  aberto = atual;
  ancora.setAttribute("aria-expanded", "true");

  veu.addEventListener("click", (ev) => { if (ev.target === veu && cliqueForaFecha(performance.now() - abertoEm)) fecharCartaoConversa(); });
  const copiado = (): void => { copiar.textContent = "✓ ID copiado"; window.setTimeout(() => { copiar.textContent = "Copiar ID"; }, 1500); };
  copiar.addEventListener("click", () => deps.aoCopiarId(copiado));
  const editarNome = (): void => {
    if (!nome.isConnected) return; // já está em edição
    const campo = el("input", "cc-nome-campo"); campo.type = "text"; campo.maxLength = 60; campo.value = deps.titulo();
    campo.setAttribute("aria-label", "Nome da conversa");
    nome.replaceWith(campo); campo.focus(); campo.select();
    let acabou = false;
    const acabar = (gravar: boolean): void => {
      if (acabou) return;
      acabou = true;
      if (gravar) deps.aoRenomear(campo.value.replace(/\s+/g, " ").trim());
      nome.replaceChildren(deps.titulo(), lapis);
      campo.replaceWith(nome);
    };
    campo.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); acabar(true); }
      // O Esc cancela só a edição: o cartão continua aberto.
      if (ev.key === "Escape") { ev.preventDefault(); acabar(false); nome.focus(); }
      ev.stopPropagation();
    });
    campo.addEventListener("blur", () => acabar(true));
  };
  nome.addEventListener("click", editarNome);
  // O ⋯ abre o menu por cima do cartão, que fica: o botão segue marcado enquanto o menu está aberto, e um segundo
  // clique nesse meio-tempo não abre outro.
  let menuAberto = false;
  menu.addEventListener("click", () => {
    if (menuAberto) return;
    menuAberto = true;
    menu.classList.add("ativo"); menu.setAttribute("aria-expanded", "true");
    const cartaoAberto: CartaoAberto = { renomear: () => { if (aberto !== atual) return false; editarNome(); return true; }, copiado };
    const ponto = pontoDoMenuDoCartao(cartao.getBoundingClientRect(), menu.getBoundingClientRect(), document.body.classList.contains(CLASSE_DUO_FECHADO));
    void deps.aoMenu(cartaoAberto, ponto).catch(() => undefined).finally(() => { menuAberto = false; menu.classList.remove("ativo"); menu.setAttribute("aria-expanded", "false"); });
  });

  // A pasta do Este computador chega depois (o main pergunta ao disco quais apps existem): a linha entra acima do rodapé.
  void deps.pasta().then((p) => {
    if (aberto !== atual || p === null) return;
    const pasta = montarPasta(p, deps, fecharCartaoConversa);
    rodape.before(pasta.el);
    teclaDaPasta = pasta.tecla;
  }, () => undefined);

  void deps.sessao().then((s) => {
    if (aberto !== atual || s === null) return;
    sessao.append(el("span", "cc-sessao-rotulo", "Sessão"), el("span", "cc-sessao-id", sessaoCurta(s.sessionId)));
    sessao.title = s.file;
  }, () => undefined);

  cartao.focus();
}
