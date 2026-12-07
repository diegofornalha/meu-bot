/**
 * Modo instagramável: com a depuração ligada, mostra na janela o que o agente está vendo no Navegador.
 *  - Marcas: quando o agente lê uma página (/ler), cada elemento numerado que está à vista ganha uma seta colorida com
 *    o número e o texto dele, o mesmo número do clicar/digitar. Cada aba guarda as marcas da sua última leitura e a
 *    janela mostra as da aba que está à vista: trocou de aba, trocam as marcas; outra tela (terminal), somem; voltou,
 *    voltam. As de uma aba valem até a página dela mudar (log do Navegador que mexe nela, endereço diferente) ou
 *    MARCAS_MS depois da leitura.
 *  - Lista: os logs sem lugar na página (nota, abrir aba, terminal) ficam numa coluna fixa no canto de baixo, à direita, com quem
 *    agiu e o que fez; saem aos poucos depois de SILENCIO_MS, ou na hora, um a um, pelo × de cada aviso.
 *    Embaixo deles, uma linha com "limpar tudo" e "desativar" (desliga o modo).
 * O cursor do agente (cursor-agente.ts, o modo "real") tem a cena: enquanto ele está nela, marcas e lista saem.
 * As marcas voam até o lugar, respiram enquanto esperam e saem uma a uma (tempos em instagramavel-core.ts); a lista não se mexe. Liga no seletor (o ✨ colado no Intro) ou na paleta; gravado em `instagramavel`.
 */
import type { EventoDepuracao, MarcasDepuracao, SettingsView } from "../../shared/ipc";
import { byId as $ } from "../lib/dom.js";
import { LISTA_MAX, MARCAS_MS, MAX_CURSORES, SAIDA_MS, SILENCIO_MS, VOO_CURVA, VOO_INTERVALO_MS, VOO_MS, corDaMarca, ladosDosRotulos, marcasNaTela, partidaDasMarcas, saidasDasMarcas, rotuloDoDono, textoDoBalao } from "../lib/instagramavel-core.js";
import { faixaLigada } from "./faixa.js";
import { aoMudarCena, pontoReal, realEmCena, retanguloDaAba, urlDaAba } from "./cursor-agente.js";
import { ctx } from "../app/ctx.js";

const palco = $<HTMLElement>("insta-palco");
const SETA = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 2l16 11.5-7 1.2 4.2 7.3-3 1.7-4.2-7.3L5 21z" fill="currentColor" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
/** Logs do Navegador que não mudam a página: as marcas continuam valendo depois deles. */
const NAO_MEXE = new Set(["/ler", "/print", "/js", "/abas", "/diag"]);
let ligado = false;
const marcasEl = Object.assign(document.createElement("div"), { className: "insta-marcas" });
const listaEl = Object.assign(document.createElement("div"), { className: "insta-lista" });
/** A última linha da lista, embaixo de todos os avisos: limpar tudo ou desativar o modo. Só aparece com aviso na tela (style.css, `:has`). */
const acoesEl = Object.assign(document.createElement("div"), { className: "insta-acoes" });
const botaoDeAcao = (texto: string, title: string, aoClicar: () => void): HTMLButtonElement => {
  const b = Object.assign(document.createElement("button"), { type: "button", className: "insta-acao", textContent: texto, title });
  b.addEventListener("click", aoClicar);
  return b;
};
acoesEl.append(
  botaoDeAcao("limpar tudo", "Tirar todos os avisos da tela", () => limparLista()),
  botaoDeAcao("desativar", "Desligar o modo instagramável: os avisos e as marcas param de aparecer (volta pelo ✨ do seletor ou pela paleta)", () => { if (ligado) void alternarInstagramavel(); }),
);
listaEl.append(acoesEl);
/** A última leitura de cada aba (id do webContents): as marcas, o endereço da página naquela hora e até quando valem. */
/** `saem`: a hora em que cada marca (pelo número) sai de cena, sorteada uma vez na leitura: redesenhar não recomeça a contagem. */
/** `tam`: o tamanho da página (largura × altura do webview) quando as marcas foram desenhadas pela primeira vez. */
const guardadas = new Map<number, { m: MarcasDepuracao; url: string; ate: number; saem: Map<number, number>; tam?: string }>();
/** O que está desenhado agora: de que aba, de que leitura e com que retângulo (mudou qualquer um → redesenha). */
let desenhadas: { aba: number; m: MarcasDepuracao; chave: string } | null = null;
let vigia: ReturnType<typeof setInterval> | null = null;
let silencio: ReturnType<typeof setTimeout> | null = null;
/** A saída gradual da lista em curso (um balão por SAIDA_MS); null = parada. */
let saindo: ReturnType<typeof setInterval> | null = null;
/** Onde está cada marca desenhada (número → ponto na janela): a próxima leitura voa a partir daqui. */
let posicoes = new Map<number, { x: number; y: number }>();
/** As saídas agendadas das marcas desenhadas (uma por marca); somem quando o desenho é trocado ou apagado. */
let saidas: ReturnType<typeof setTimeout>[] = [];
function cancelarSaidas(): void { for (const t of saidas) clearTimeout(t); saidas = []; }
const semMovimento = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const instagramavelLigado = (): boolean => ligado;
const chaveDe = (r: { left: number; top: number; width: number; height: number }): string => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;

/** Uma marca sai de cena ao contrário de como chegou: recua devagar pela cauda da seta, acelera e some encolhendo. */
function sair(el: HTMLElement): void {
  if (semMovimento()) { el.remove(); return; }
  const base = el.style.transform;
  el.animate([{ transform: `${base} scale(1)`, opacity: 1 }, { transform: `${base} translate(26px, 26px) scale(.5)`, opacity: 0 }], { duration: 320, easing: "cubic-bezier(.7, 0, .84, 0)", fill: "forwards" }).onfinish = () => el.remove();
}
function apagarDesenho(): void {
  cancelarSaidas(); desenhadas = null; posicoes = new Map();
  for (const el of [...marcasEl.children] as HTMLElement[]) sair(el);
}
/** Esquece as marcas de uma aba (a página dela mudou) ou de todas (não se sabe qual mudou, ou o modo desligou). */
function esquecer(aba: number | null): void {
  if (aba === null) guardadas.clear(); else guardadas.delete(aba);
  atualizar();
}
function limparLista(): void {
  for (const el of listaEl.querySelectorAll(".insta-item")) el.remove(); // a linha das ações fica
  if (saindo !== null) { clearInterval(saindo); saindo = null; }
}
function aplicar(on: boolean): void {
  if (on === ligado) return;
  ligado = on;
  palco.hidden = !on;
  if (on) { palco.replaceChildren(marcasEl, listaEl); return; }
  esquecer(null); limparLista();
  if (silencio !== null) { clearTimeout(silencio); silencio = null; }
}
/** Desenha as marcas de uma leitura sobre o retângulo da aba dela; devolve se pôs alguma. */
function desenhar(m: MarcasDepuracao, r: DOMRect, saem: ReadonlyMap<number, number>): boolean {
  const agora = Date.now();
  const naTela = marcasNaTela(m, r, MAX_CURSORES), fora = naTela.fora;
  // As que já saíram de cena não voltam num redesenho (janela redimensionada, troca de aba e volta).
  const itens = naTela.itens.filter((i) => (saem.get(i.n) ?? 0) > agora);
  cancelarSaidas(); marcasEl.replaceChildren();
  if (itens.length === 0) { guardadas.delete(m.aba); return false; }
  // Cada seta voa até o seu lugar: a que já estava na tela sai de onde estava, as novas saem da anterior (a primeira, do topo da página).
  const partidas = partidaDasMarcas(itens, posicoes, { x: r.left + r.width / 2, y: r.top });
  const mover = !semMovimento();
  itens.forEach((i, k) => {
    const cor = corDaMarca(i.n);
    const el = document.createElement("div"); el.className = "insta-marca"; el.style.color = cor; el.style.transform = `translate(${i.x}px, ${i.y}px)`;
    el.innerHTML = SETA;
    el.style.setProperty("--fase", `${-((i.n * 370) % 2600)}ms`); // cada seta respira fora de compasso com as vizinhas
    const rotulo = document.createElement("span"); rotulo.className = "insta-rotulo"; rotulo.textContent = i.rotulo; rotulo.style.background = cor;
    el.append(rotulo); marcasEl.append(el);
    const p = partidas[k];
    if (mover && p !== undefined) {
      const ja = posicoes.has(i.n);
      el.animate([{ transform: `translate(${p.x}px, ${p.y}px)`, opacity: ja ? 1 : 0 }, { opacity: 1, offset: 0.25 }, { transform: el.style.transform, opacity: 1 }],
        { duration: VOO_MS, delay: k * VOO_INTERVALO_MS, easing: VOO_CURVA, fill: "backwards" });
    }
  });
  posicoes = new Map(itens.map((i) => [i.n, { x: i.x, y: i.y }]));
  // Rótulo que taparia outro (ou a seta de outra marca) muda de lado. offsetWidth é do layout: o voo não o altera.
  const rotulos = [...marcasEl.querySelectorAll<HTMLElement>(".insta-rotulo")];
  ladosDosRotulos(itens.map((i, k) => ({ x: i.x, y: i.y, w: rotulos[k]?.offsetWidth ?? 0 }))).forEach((lado, k) => { if (lado !== 0) rotulos[k]?.classList.add(`lado-${lado}`); });
  // Cada seta sai na hora sorteada para ela na leitura (uns 2 s depois de chegar, uma aqui, outra ali); com a última, sai o
  // "+N" e a leitura não volta mais à tela.
  const setas = [...marcasEl.children] as HTMLElement[];
  let restam = setas.length;
  itens.forEach((i, k) => {
    saidas.push(setTimeout(() => {
      const el = setas[k]; if (el !== undefined) sair(el);
      posicoes.delete(i.n);
      if (--restam > 0) return;
      for (const resto of [...marcasEl.children] as HTMLElement[]) if (!setas.includes(resto)) sair(resto);
      guardadas.delete(m.aba); desenhadas = null; saidas = [];
    }, (saem.get(i.n) ?? agora) - agora));
  });
  if (fora > 0) {
    const mais = document.createElement("span"); mais.className = "insta-mais"; mais.textContent = `+${fora} elementos à vista`;
    mais.style.left = `${Math.round(r.left + 12)}px`; mais.style.top = `${Math.round(r.top + 8)}px`;
    marcasEl.append(mais);
  }
  return itens.length > 0;
}
/**
 * Põe na tela as marcas da aba que está à vista (e só dela): joga fora as vencidas e as de página que já mudou de
 * endereço ou de tamanho, e redesenha quando a aba, a leitura ou o lugar dela na janela mudam. Com o real em cena, nenhuma. O vigia chama
 * a cada 400 ms enquanto há marca guardada: é ele que vê a troca de aba e de tela.
 */
function atualizar(): void {
  const agora = Date.now();
  let visivel: { aba: number; m: MarcasDepuracao; r: DOMRect; saem: Map<number, number> } | null = null;
  for (const [aba, g] of guardadas) {
    if (agora > g.ate || urlDaAba(aba) !== g.url) { guardadas.delete(aba); continue; }
    const r = retanguloDaAba(aba);
    if (r === null) continue;
    // A página mudou de tamanho (janela redimensionada, painel aberto): ela se reorganiza e as marcas já não apontam
    // para os elementos; mudar só de lugar na janela não invalida nada.
    const tam = `${Math.round(r.width)}x${Math.round(r.height)}`;
    if (g.tam !== undefined && g.tam !== tam) { guardadas.delete(aba); continue; }
    g.tam = tam;
    visivel = { aba, m: g.m, r, saem: g.saem };
  }
  if (guardadas.size === 0 && vigia !== null) { clearInterval(vigia); vigia = null; }
  if (guardadas.size > 0) vigia ??= setInterval(atualizar, 400);
  if (visivel === null || realEmCena() || !ligado) { if (desenhadas !== null) apagarDesenho(); return; }
  const chave = chaveDe(visivel.r);
  if (desenhadas !== null && desenhadas.aba === visivel.aba && desenhadas.m === visivel.m && desenhadas.chave === chave) return;
  desenhadas = desenhar(visivel.m, visivel.r, visivel.saem) ? { aba: visivel.aba, m: visivel.m, chave } : null;
}
/** Guarda a leitura da aba e atualiza a tela; devolve se as marcas dela estão desenhadas agora (aba à vista). */
function marcar(m: MarcasDepuracao): boolean {
  const agora = Date.now(), prazos = saidasDasMarcas(m.itens.length);
  guardadas.set(m.aba, { m, url: urlDaAba(m.aba), ate: agora + MARCAS_MS, saem: new Map(m.itens.map((i, k) => [i.n, agora + (prazos[k] ?? 0)])) });
  atualizar();
  return desenhadas?.m === m;
}
/**
 * A lista fica no canto de baixo, à direita, da página do Navegador à vista (o menu e a maioria das marcas ficam à
 * esquerda); sem página, no canto de baixo da janela.
 */
function posicionarLista(): void {
  const pagina = [...document.querySelectorAll("webview")].map((w) => w.getBoundingClientRect()).find((r) => r.width > 300 && r.height > 200);
  const dir = pagina?.right ?? window.innerWidth, base = pagina?.bottom ?? window.innerHeight - 120;
  listaEl.style.right = `${Math.round(window.innerWidth - dir + 12)}px`; listaEl.style.bottom = `${Math.round(window.innerHeight - base + 12)}px`;
}
function listar(e: EventoDepuracao): void {
  const fala = textoDoBalao(e);
  if (fala === "") return; // sem nada a dizer (js, sonda): fica só na faixa
  const item = document.createElement("div"); item.className = `insta-item${e.ok ? "" : " insta-erro"}`;
  const nome = Object.assign(document.createElement("span"), { className: "insta-nome", textContent: rotuloDoDono(e.dono) });
  const texto = Object.assign(document.createElement("span"), { className: "insta-fala", textContent: fala });
  // O × tira este aviso na hora, sem esperar o silêncio. O palco não recebe clique (não pode tapar a página): só o × recebe.
  const fechar = Object.assign(document.createElement("button"), { type: "button", className: "insta-fechar", textContent: "×", title: "Tirar este aviso da tela" });
  fechar.setAttribute("aria-label", "Tirar este aviso da tela");
  fechar.addEventListener("click", () => item.remove());
  item.append(nome, texto, fechar);
  posicionarLista();
  listaEl.insertBefore(item, acoesEl); // as ações ficam sempre por último, embaixo
  const itens = listaEl.querySelectorAll(".insta-item");
  for (let i = 0; i < itens.length - LISTA_MAX; i++) itens[i]!.remove();
}
/** Depois de SILENCIO_MS sem log, a lista esvazia aos poucos: o mais antigo a cada SAIDA_MS. */
function armarSilencio(): void {
  if (silencio !== null) clearTimeout(silencio);
  if (saindo !== null) { clearInterval(saindo); saindo = null; } // chegou log: a saída para
  silencio = setTimeout(() => {
    saindo = setInterval(() => {
      const el = listaEl.querySelector<HTMLElement>(".insta-item:not(.sai)");
      if (el === null) { if (saindo !== null) clearInterval(saindo); saindo = null; return; }
      el.classList.add("sai"); setTimeout(() => el.remove(), 600);
    }, SAIDA_MS);
  }, SILENCIO_MS);
}
function mostrar(e: EventoDepuracao): void {
  if (!ligado || !faixaLigada() || e.origem === "tela") return; // o que a pessoa faz não é ação do agente: fica só na faixa
  // É do real (ação com lugar na página, ou qualquer log com ele em cena): marcas e lista só com o real fora de cena.
  // A ação do real mexe na página: as marcas daquela aba deixam de valer, mesmo sem aparecer agora.
  if (realEmCena() || pontoReal(e.ponto) !== null) { if (e.origem === "navegador" && !NAO_MEXE.has(e.rota)) esquecer(e.aba ?? null); else if (e.rota === "/ler" && e.ok && e.marcas !== undefined) marcar(e.marcas); return; }
  armarSilencio();
  if (e.origem === "navegador") {
    if (e.rota === "/ler" && e.ok && e.marcas !== undefined && marcar(e.marcas)) return;
    // A ação mexeu na página: os números de antes já não valem naquela aba (sem saber qual, em nenhuma).
    if (!NAO_MEXE.has(e.rota)) esquecer(e.aba ?? null);
  }
  listar(e);
}
/** Liga eventos e o estado inicial; o renderer.ts chama uma vez, depois de ligarFaixaDepuracao. */
export function ligarInstagramavel(): void {
  void window.meuBot.getSettings().then((s) => aplicar(s.instagramavel)).catch(() => undefined);
  window.meuBot.on("settings:changed", (s: SettingsView) => aplicar(s.instagramavel));
  window.meuBot.on("depuracao:evento", mostrar);
  window.meuBot.on("depuracao:estado", (s: { ligado: boolean }) => { if (!s.ligado) { esquecer(null); limparLista(); } });
  // O real entrou: marcas e lista saem. Saiu: as marcas guardadas da aba à vista voltam.
  aoMudarCena((emCena) => { if (emCena) limparLista(); atualizar(); });
}
/** Paleta: liga ou desliga (vale para todas as janelas e para o interruptor do seletor). */
export async function alternarInstagramavel(): Promise<void> {
  const ligar = !ligado;
  aplicar((await window.meuBot.setSettings({ instagramavel: ligar })).instagramavel);
  ctx.showTextToast(ligar ? "Modo instagramável ligado" : "Modo instagramável desligado",
    !ligar ? "As marcas e a lista saem; a faixa de depuração continua como estava."
      : faixaLigada() ? "Cada elemento que o agente ler numa página ganha uma marca com o número dele." : "As marcas aparecem quando a depuração estiver ligada (selo DEPURAÇÃO ao lado do PRO).");
}
