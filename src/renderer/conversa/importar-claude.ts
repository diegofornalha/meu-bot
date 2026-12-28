/**
 * O "+" ao lado da busca e a janela "Importar do Claude Code". Para quem não pode importar (por enquanto, todos menos o
 * super admin) o "+" cria a conversa direto; para quem pode, abre um menu com as duas ações. Quem recusa de verdade é o
 * main (conversa/importar-claude.ts).
 */
import type { PreviaClaudeCode, SessaoClaudeCode, StoredConversationView } from "../../shared/ipc";
import { byId as $, el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";
import { ipcErrorText } from "../lib/ipc-error.js";
import { rotulo } from "../lib/teclas.js";
import { papelDaConta } from "../conta/conta.js";
import { filtrarSessoes, linhasDaPrevia, plural, quando } from "../lib/importar-claude-core.js";

interface Deps {
  novaConversa(): void;
  /** Mostra a conversa que acabou de ser criada. */
  mostrar(view: StoredConversationView): void;
  abrirExistente(id: string): void;
  /** O nome da máquina desta janela, para onde a conversa vai. */
  maquina(): string;
}

const mais = $<HTMLButtonElement>("btn-lateral-mais");
const menu = $<HTMLElement>("lateral-mais-menu");
const dlg = $<HTMLDialogElement>("importar-claude");
const corpo = $<HTMLElement>("importar-claude-corpo");
let deps: Deps;
let montarMenu = (): void => { /* ligarImportacao */ };

export const podeImportar = (): boolean => papelDaConta() === "super";

function abrirMenu(abrir: boolean, focar = false): void {
  if (abrir) montarMenu();
  menu.hidden = !abrir;
  mais.setAttribute("aria-expanded", String(abrir));
  if (abrir) menu.querySelector<HTMLButtonElement>("button")?.focus(); else if (focar) mais.focus();
}
/** O que o "+" promete muda com a conta: menu para quem importa, conversa nova direto para os outros. */
export function pintarMais(): void {
  const comMenu = podeImportar();
  mais.title = comMenu ? "Nova conversa ou importar" : `Nova conversa (${rotulo("⌘N")})`;
  mais.setAttribute("aria-label", comMenu ? "Nova conversa ou importar" : "Nova conversa");
  if (comMenu) { mais.setAttribute("aria-haspopup", "menu"); mais.setAttribute("aria-expanded", String(!menu.hidden)); }
  else { mais.removeAttribute("aria-haspopup"); mais.removeAttribute("aria-expanded"); menu.hidden = true; if (dlg.open) dlg.close(); }
}

/** Cada pintura ganha um número: a resposta de uma escolha antiga não escreve por cima da nova. */
let vez = 0;
let sessoes: SessaoClaudeCode[] = [];
let filtro = "";

const recado = (texto: string, classe = ""): HTMLElement => { const p = el("p", `hint ${classe}`.trim(), texto); p.setAttribute("role", "status"); return p; };
const botao = (texto: string, classe: string, aoClicar: () => void): HTMLButtonElement => { const b = el("button", `btn ${classe}`, texto); b.type = "button"; b.addEventListener("click", aoClicar); return b; };

function pintarLista(): void {
  const busca = el("input"); busca.type = "search"; busca.placeholder = "Buscar por título, projeto ou branch…"; busca.value = filtro; busca.setAttribute("aria-label", "Buscar nas conversas do Claude Code");
  const lista = el("div", "imp-lista");
  const aviso = recado("");
  // Direto, sem confirmar (escolha do dono): vai para a Lixeira do sistema, e de lá dá para recuperar.
  const apagar = async (s: SessaoClaudeCode, b: HTMLButtonElement): Promise<void> => {
    b.disabled = true;
    try {
      const pos = [...lista.querySelectorAll(".imp-apagar")].indexOf(b);
      await window.meuBot.claudeApagar(s.id);
      sessoes = sessoes.filter((x) => x.id !== s.id);
      if (!lista.isConnected) return;
      const rolagem = lista.scrollTop; encher(); lista.scrollTop = rolagem;
      aviso.textContent = `"${s.titulo}" foi para a Lixeira.`; aviso.className = "hint";
      const restam = lista.querySelectorAll<HTMLButtonElement>(".imp-apagar"); (restam[Math.min(pos, restam.length - 1)] ?? busca).focus({ preventScroll: true });
    } catch (e) { b.disabled = false; aviso.textContent = `Não apaguei "${s.titulo}": ${ipcErrorText(e)}`; aviso.className = "hint bad"; }
  };
  const encher = (): void => {
    const vis = filtrarSessoes(sessoes, filtro);
    lista.replaceChildren(...vis.map((s) => {
      const b = el("button", "imp-item"); b.type = "button"; b.dataset["sessao"] = s.id;
      const topo = el("span", "imp-item-topo"); topo.append(el("span", "imp-item-titulo", s.titulo));
      if (s.importada !== null) topo.append(el("span", "imp-selo", "importada"));
      b.append(topo, el("span", "imp-item-sub", [s.projeto, s.branch, quando(s.em)].filter((x) => x !== null).join(" · ")));
      b.addEventListener("click", () => { if (s.importada === null) void verPrevia(s); else pintarJaImportada(s, s.importada); });
      const lixo = el("button", "imp-apagar"); lixo.type = "button"; lixo.append(icone("trash-2", 16));
      lixo.title = "Mandar para a Lixeira deste computador"; lixo.setAttribute("aria-label", `Mandar ${s.titulo} para a Lixeira deste computador`);
      lixo.addEventListener("click", () => { void apagar(s, lixo); });
      const linha = el("div", "imp-linha"); linha.append(b, lixo);
      return linha;
    }));
    if (vis.length === 0) lista.append(recado(sessoes.length === 0 ? "Não achei conversas do Claude Code neste computador. Elas aparecem aqui depois que você usa o Claude Code no terminal." : "Nenhuma conversa com esse texto."));
  };
  busca.addEventListener("input", () => { filtro = busca.value; encher(); });
  encher();
  corpo.replaceChildren(busca, aviso, lista);
  busca.focus();
}
const voltar = (): HTMLButtonElement => botao("Voltar", "btn-ghost", () => { vez++; void window.meuBot.claudeCancelar(); pintarLista(); });

function pintarJaImportada(s: SessaoClaudeCode, conversa: string): void {
  const acoes = el("div", "imp-acoes");
  const abrir = botao("Abrir a conversa", "btn-primary", () => { dlg.close(); deps.abrirExistente(conversa); });
  acoes.append(voltar(), botao("Importar de novo", "btn-ghost", () => { void verPrevia(s); }), abrir);
  corpo.replaceChildren(el("h3", "imp-titulo", s.titulo), recado("Você já trouxe esta conversa. Importar de novo cria outra, com o que ela tem agora; a primeira continua como está."), acoes);
  abrir.focus();
}

async function verPrevia(s: SessaoClaudeCode): Promise<void> {
  const minha = ++vez;
  const acoes = el("div", "imp-acoes"); const volta = voltar(); acoes.append(volta);
  corpo.replaceChildren(el("h3", "imp-titulo", s.titulo), recado("Lendo a conversa…"), acoes);
  volta.focus();
  try {
    const p = await window.meuBot.claudePrevia(s.id);
    if (minha === vez && p !== null) pintarPrevia(p);
  } catch (e) {
    if (minha === vez) corpo.replaceChildren(el("h3", "imp-titulo", s.titulo), recado(`Não deu para ler: ${ipcErrorText(e)}`, "bad"), acoes);
  }
}

function pintarPrevia(p: PreviaClaudeCode): void {
  const dl = el("dl", "imp-dados");
  for (const l of linhasDaPrevia(p, deps.maquina())) { const dd = el("dd", l.alerta ? "alerta" : "", l.valor); dl.append(el("dt", "", l.nome), dd); }
  const status = recado("");
  const importar = botao("Importar", "btn-primary", () => {
    importar.disabled = true;
    void window.meuBot.claudeImportar(p.previa).then((view) => { dlg.close(); deps.mostrar(view); }).catch((e: unknown) => {
      importar.disabled = false; status.textContent = `Não importei: ${ipcErrorText(e)}`; status.className = "hint bad";
    });
  });
  const acoes = el("div", "imp-acoes"); acoes.append(voltar(), importar);
  corpo.replaceChildren(
    el("h3", "imp-titulo", p.titulo), dl,
    recado(`${p.ocultos === 0 ? "Procurei senhas e chaves conhecidas e não achei." : `Escondi ${plural(p.ocultos, "trecho", "trechos")} com cara de senha ou chave.`} O filtro não pega tudo: se a conversa tem algo que não pode sair daqui, não importe.`),
    recado("Nada é enviado agora. As mensagens vão ao seu bot junto da primeira pergunta que você fizer."),
    status, acoes);
  importar.focus();
}

export async function abrirImportacao(): Promise<void> {
  if (!podeImportar() || dlg.open) return;
  const minha = ++vez; filtro = "";
  corpo.replaceChildren(recado("Procurando conversas…"));
  dlg.showModal();
  try { sessoes = await window.meuBot.claudeSessoes(); if (minha === vez && dlg.open) pintarLista(); }
  catch (e) { if (minha === vez) corpo.replaceChildren(recado(`Não deu para listar: ${ipcErrorText(e)}`, "bad")); }
}

export function ligarImportacao(d: Deps): void {
  deps = d;
  const item = (nome: "plus" | "download", texto: string, teclas: string, run: () => void): HTMLButtonElement => {
    const b = el("button", "lateral-mais-item"); b.type = "button"; b.setAttribute("role", "menuitem");
    b.append(icone(nome, 16), el("span", "grow", texto), el("kbd", "", teclas));
    b.addEventListener("click", () => { abrirMenu(false); run(); });
    return b;
  };
  // Montado a cada abertura: o nome das teclas depende do sistema, que a janela só sabe depois de carregar.
  montarMenu = () => menu.replaceChildren(
    item("plus", "Nova conversa", rotulo("⌘N"), d.novaConversa),
    item("download", "Importar do Claude Code", rotulo("⌘⇧I"), () => { void abrirImportacao(); }));
  mais.addEventListener("click", () => { if (podeImportar()) abrirMenu(menu.hidden !== false); else d.novaConversa(); });
  menu.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); abrirMenu(false, true); return; }
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const itens = [...menu.querySelectorAll<HTMLButtonElement>("button")];
    itens[(itens.indexOf(document.activeElement as HTMLButtonElement) + (ev.key === "ArrowDown" ? 1 : itens.length - 1)) % itens.length]?.focus();
  });
  document.addEventListener("click", (ev) => { if (!menu.hidden && !(ev.target as HTMLElement).closest(".lateral-mais-wrap")) abrirMenu(false); });
  $("importar-claude-fechar").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (ev) => { if (ev.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { vez++; corpo.replaceChildren(); void window.meuBot.claudeCancelar(); });
  pintarMais();
}
