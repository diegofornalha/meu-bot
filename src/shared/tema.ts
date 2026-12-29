/**
 * O tema personalizado do app (módulo "Tema pelo chat", add-on `meu-bot-tema`): quatro cores, contraste e fonte viram a
 * paleta inteira. Puro (main e renderer usam), sem DOM nem Electron, com teste (scripts/tests/tema-core.test.mjs).
 *
 * A pessoa, em Configurações › Aparência, ou o agente, por um bloco ```tema na resposta, escolhe destaque, fundo, texto
 * e barra lateral; o resto sai daqui: superfícies, linhas, texto secundário, balões. Duas garantias não dependem de
 * quem escolheu as cores: o texto se lê (WCAG 2, 4,5:1 sobre todas as superfícies) e nada além de cor `#rrggbb`, número
 * e fonte de uma lista fechada chega ao CSS. A matemática é pública: OKLab (Björn Ottosson, 2020) para clarear e
 * misturar sem mudar o matiz, e a luminância relativa do WCAG para medir contraste.
 */

/** O add-on que libera o tema personalizado (o `produto` do repositório do módulo; cópia em backend-colima/licenca.js). */
export const ADDON_TEMA = "meu-bot-tema";
/** O id do módulo na máquina (~/.local/share/meu-bot/modulos/tema). */
export const MODULO_TEMA = "tema";
/** A página dele no Marketplace (console da conta), quando o catálogo não traz o slug. */
export const SLUG_TEMA = "tema-pelo-chat";
/** De onde o cartão da página Módulos instala o módulo (a mesma prévia de "Meus módulos › Importar pelo link"). */
export const REPO_TEMA = "https://github.com/meu-bot-modulos/meu-bot-tema";

export const FONTES_DO_TEMA = ["padrao", "serifa", "mono"] as const;
export type FonteDoTema = (typeof FONTES_DO_TEMA)[number];
export const CORES_DO_TEMA = ["destaque", "fundo", "texto", "lateral"] as const;
export type CorDoTema = (typeof CORES_DO_TEMA)[number];
/** O que a pessoa escolhe. As cores são sempre `#rrggbb` minúsculo; o contraste vai de 0 (suave) a 1 (forte). */
export interface Tema { nome: string; destaque: string; fundo: string; texto: string; lateral: string; contraste: number; fonte: FonteDoTema }
export type TemaParcial = Partial<Tema>;
export const NOME_MAX = 40;
export const NOME_PADRAO = "Meu tema";

export const ROTULO_DA_COR: Readonly<Record<CorDoTema, string>> = { destaque: "Destaque", fundo: "Fundo", texto: "Texto", lateral: "Barra lateral" };
export const ROTULO_DA_FONTE: Readonly<Record<FonteDoTema, string>> = { padrao: "Padrão", serifa: "Serifa", mono: "Mono" };

/** Os pontos de partida: as cores do próprio app (tokens.css), no claro e no escuro; o teste confere que batem. */
export const TEMA_CLARO: Tema = { nome: NOME_PADRAO, destaque: "#2f6fed", fundo: "#f5f6f8", texto: "#1c1f23", lateral: "#e9ecf0", contraste: 0.5, fonte: "padrao" };
export const TEMA_ESCURO: Tema = { nome: NOME_PADRAO, destaque: "#6c9cff", fundo: "#111317", texto: "#e8eaed", lateral: "#0b0d10", contraste: 0.5, fonte: "padrao" };
export const temaInicial = (escuro: boolean): Tema => ({ ...(escuro ? TEMA_ESCURO : TEMA_CLARO) });

// ---------------------------------------------------------------------------------------------------------------------
// Ler e conferir
// ---------------------------------------------------------------------------------------------------------------------

/** "#abc", "#AABBCC" ou "aabbcc" → "#aabbcc"; o resto, null. */
export function corValida(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().toLowerCase().replace(/^#?/, "#");
  if (/^#[0-9a-f]{3}$/.test(t)) return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`;
  return /^#[0-9a-f]{6}$/.test(t) ? t : null;
}
export const ehFonteDoTema = (v: unknown): v is FonteDoTema => typeof v === "string" && (FONTES_DO_TEMA as readonly string[]).includes(v);

/** Nomes em inglês que também valem, para colar um tema que veio de outro app. */
const APELIDO_DO_CAMPO: Readonly<Record<string, keyof Tema>> = { name: "nome", accent: "destaque", background: "fundo", text: "texto", sidebar: "lateral", contrast: "contraste", font: "fonte" };
const APELIDO_DA_FONTE: Readonly<Record<string, FonteDoTema>> = { "padrão": "padrao", default: "padrao", system: "padrao", sistema: "padrao", serif: "serifa", monospace: "mono" };
const CAMPOS: readonly (keyof Tema)[] = ["nome", "destaque", "fundo", "texto", "lateral", "contraste", "fonte"];

function nomeValido(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, NOME_MAX).trim();
  return t === "" ? null : t;
}

export interface TemaLido {
  /** Os campos que vieram certos; o que não veio fica como está. */
  parcial: TemaParcial;
  /** `{"padrao":true}`: voltar ao tema do próprio app. */
  padrao: boolean;
  /** O que veio errado, em palavras de quem usa; o resto do pedido vale assim mesmo. */
  erros: string[];
}
/** Um pedido de tema (o JSON de um bloco ```tema, ou o que a pessoa colou): só o que confere entra. Nunca lança. */
export function lerTema(raw: unknown): TemaLido {
  const out: TemaLido = { parcial: {}, padrao: false, erros: [] };
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) { out.erros.push("o tema precisa ser um objeto JSON, por exemplo {\"destaque\":\"#d6336c\"}"); return out; }
  for (const [chave, valor] of Object.entries(raw as Record<string, unknown>)) {
    const k = chave.trim().toLowerCase();
    if (k === "padrao" || k === "padrão") { if (valor === true) out.padrao = true; else out.erros.push("padrao: use true para voltar ao tema do app"); continue; }
    const campo = (CAMPOS as readonly string[]).includes(k) ? (k as keyof Tema) : APELIDO_DO_CAMPO[k];
    if (campo === undefined) { out.erros.push(`${chave.slice(0, 30)}: campo desconhecido`); continue; }
    if (campo === "nome") { const n = nomeValido(valor); if (n === null) out.erros.push("nome: use um texto curto"); else out.parcial.nome = n; continue; }
    if (campo === "contraste") {
      if (typeof valor === "number" && Number.isFinite(valor) && valor >= 0 && valor <= 1) out.parcial.contraste = Math.round(valor * 100) / 100;
      else out.erros.push("contraste: use um número de 0 a 1");
      continue;
    }
    if (campo === "fonte") {
      const f = typeof valor === "string" ? valor.trim().toLowerCase() : "";
      const fonte = ehFonteDoTema(f) ? f : APELIDO_DA_FONTE[f];
      if (fonte === undefined) out.erros.push(`fonte: use ${FONTES_DO_TEMA.join(", ")}`); else out.parcial.fonte = fonte;
      continue;
    }
    const cor = corValida(valor);
    if (cor === null) out.erros.push(`${campo}: use uma cor no formato #rrggbb`); else out.parcial[campo] = cor;
  }
  return out;
}
/** O tema guardado (settings.json): só vale inteiro. Cor que falta ou não confere → null; o resto cai no padrão. */
export function normalizarTema(raw: unknown): Tema | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { parcial } = lerTema(raw);
  const { destaque, fundo, texto, lateral } = parcial;
  if (destaque === undefined || fundo === undefined || texto === undefined || lateral === undefined) return null;
  return { nome: parcial.nome ?? NOME_PADRAO, destaque, fundo, texto, lateral, contraste: parcial.contraste ?? 0.5, fonte: parcial.fonte ?? "padrao" };
}
export const mesclarTema = (base: Tema, parcial: TemaParcial): Tema => {
  const limpo = Object.fromEntries(Object.entries(parcial).filter(([, v]) => v !== undefined)) as TemaParcial;
  return { ...base, ...limpo };
};
export const mesmoTema = (a: Tema | null, b: Tema | null): boolean => (a === null || b === null ? a === b : CAMPOS.every((c) => a[c] === b[c]));
/** O tema numa linha de JSON, com os campos sempre na mesma ordem: é o "Copiar tema" e o que o agente lê na nota. */
export const textoDoTema = (t: Tema): string => JSON.stringify({ nome: t.nome, destaque: t.destaque, fundo: t.fundo, texto: t.texto, lateral: t.lateral, contraste: t.contraste, fonte: t.fonte });

/**
 * O conteúdo de cada bloco ```tema fechado de um texto, na ordem. Anda linha a linha atrás da cerca aberta, como a tela
 * faz ao desenhar a resposta: um exemplo dentro de uma cerca maior é código, não pedido. Bloco ainda aberto (a resposta
 * vem vindo) não conta; a cerca que fecha na última linha já conta.
 */
export function blocosDeTema(texto: string): string[] {
  const out: string[] = [];
  let aberta: { marca: string; tema: boolean; linhas: string[] } | null = null;
  for (const linha of texto.split(/\r?\n/)) {
    if (aberta === null) {
      const m = /^[ \t]*(`{3,}|~{3,})([^`]*)$/.exec(linha);
      if (m !== null) aberta = { marca: m[1] ?? "", tema: (m[2] ?? "").trim().toLowerCase() === "tema", linhas: [] };
      continue;
    }
    const fecha: string | undefined = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(linha)?.[1];
    if (fecha === undefined || fecha[0] !== aberta.marca[0] || fecha.length < aberta.marca.length) { aberta.linhas.push(linha); continue; }
    if (aberta.tema) out.push(aberta.linhas.join("\n"));
    aberta = null;
  }
  return out;
}
/** O JSON de um bloco, ou do que a pessoa colou (com ou sem a cerca ```tema em volta). */
export function lerTemaDeTexto(texto: string): TemaLido {
  const dentro = blocosDeTema(texto).at(-1) ?? texto;
  let raw: unknown;
  try { raw = JSON.parse(dentro.trim()); } catch { return { parcial: {}, padrao: false, erros: ["não é um JSON válido"] }; }
  return lerTema(raw);
}

/** O que um tema em texto pede. `erros`: o que ficou de fora; o que veio certo vale assim mesmo. */
export type PedidoDeTema = { acao: "usar"; parcial: TemaParcial; erros: string[] } | { acao: "padrao" } | { acao: "nada"; erros: string[] };
/**
 * Decidido num lugar só, para o main que aplica o bloco da resposta, o cartão que o mostra na conversa e o "Colar tema"
 * lerem o mesmo texto do mesmo jeito.
 */
export function pedidoDoTexto(texto: string): PedidoDeTema {
  const { parcial, padrao, erros } = lerTemaDeTexto(texto);
  if (padrao) return { acao: "padrao" };
  return Object.keys(parcial).length === 0 ? { acao: "nada", erros } : { acao: "usar", parcial, erros };
}
/** Um pedido que muda alguma coisa: usar um tema ou voltar ao do app. */
export type PedidoQueVale = Exclude<PedidoDeTema, { acao: "nada" }>;
/**
 * O primeiro bloco ```tema fechado de uma resposta que pede alguma coisa: é o que o app aplica sozinho, um por resposta.
 * Bloco que não se lê (JSON quebrado, nenhum campo de tema) não gasta a vez: vale o seguinte.
 */
export function primeiroPedido(texto: string): PedidoQueVale | null {
  for (const bloco of blocosDeTema(texto)) { const p = pedidoDoTexto(bloco); if (p.acao !== "nada") return p; }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Cor: sRGB, luminância do WCAG e OKLab
// ---------------------------------------------------------------------------------------------------------------------

type Trio = readonly [number, number, number];
const canais = (hex: string): Trio => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
const paraLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const paraGama = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const linearDe = (hex: string): Trio => { const [r, g, b] = canais(hex); return [paraLinear(r), paraLinear(g), paraLinear(b)]; };

/** Luminância relativa (WCAG 2): 0 = preto, 1 = branco. */
export function luminancia(hex: string): number { const [r, g, b] = linearDe(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
/** Razão de contraste (WCAG 2), de 1 a 21. */
export function contrasteEntre(a: string, b: string): number {
  const la = luminancia(a), lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Abaixo disto, texto claro lê melhor do que texto escuro: é onde o contraste com o branco e com o preto se igualam. */
const LIMIAR_ESCURO = 0.179;
export const fundoEscuro = (hex: string): boolean => luminancia(hex) < LIMIAR_ESCURO;

/** OKLab: L de 0 (preto) a 1 (branco); a e b são os eixos de cor. */
function paraOklab(hex: string): Trio {
  const [r, g, b] = linearDe(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function linearDeOklab([L, a, b]: Trio): Trio {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const cabe = (c: Trio): boolean => c.every((x) => x >= -0.0005 && x <= 1.0005);
const dois = (x: number): string => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, "0");
/** De OKLab para `#rrggbb`. Cor que o monitor não mostra perde saturação até caber, sem mudar de luz nem de matiz. */
function deOklab([L0, a, b]: Trio): string {
  const L = Math.min(1, Math.max(0, L0));
  // Nas pontas não sobra cor nenhuma: é o branco e o preto, os extremos com que `derivarTema` conta.
  if (L === 0 || L === 1) return L === 1 ? "#ffffff" : "#000000";
  let rgb = linearDeOklab([L, a, b]);
  if (!cabe(rgb)) {
    let menos = 0, mais = 1;
    for (let i = 0; i < 18; i++) { const meio = (menos + mais) / 2; if (cabe(linearDeOklab([L, a * meio, b * meio]))) menos = meio; else mais = meio; }
    rgb = linearDeOklab([L, a * menos, b * menos]);
  }
  return `#${dois(paraGama(rgb[0]))}${dois(paraGama(rgb[1]))}${dois(paraGama(rgb[2]))}`;
}
/** A mesma cor com outra luz (L do OKLab). */
const comLuz = (hex: string, L: number): string => { const [, a, b] = paraOklab(hex); return deOklab([L, a, b]); };
const luzDe = (hex: string): number => paraOklab(hex)[0];
/** `t` do caminho de `a` até `b` (0 = a, 1 = b), em linha reta no OKLab. */
function misturar(a: string, b: string, t: number): string {
  const x = paraOklab(a), y = paraOklab(b), k = Math.min(1, Math.max(0, t));
  return deOklab([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]);
}
/**
 * `cor` com contraste de pelo menos `minimo` contra todas as de `contra`, e do lado de `paraClaro` (mais clara que elas,
 * ou mais escura): se já está assim, volta igual; se não, anda a luz para esse lado só o quanto precisa. Com o lado na
 * conta, andar mais nunca piora: uma garantia depois da outra não desfaz a primeira. No extremo o mínimo sempre fecha:
 * `derivarTema` só monta superfície em que o branco (tema escuro) ou o preto (tema claro) se lê.
 */
function garantir(cor: string, contra: readonly string[], minimo: number, paraClaro: boolean): string {
  const luzes = contra.map((c) => luminancia(c) + 0.05);
  const serve = (c: string): boolean => { const x = luminancia(c) + 0.05; return luzes.every((l) => (paraClaro ? x / l : l / x) >= minimo); };
  if (serve(cor)) return cor;
  let perto = luzDe(cor), longe = paraClaro ? 1 : 0;
  for (let i = 0; i < 20; i++) { const meio = (perto + longe) / 2; if (serve(comLuz(cor, meio))) longe = meio; else perto = meio; }
  return comLuz(cor, longe);
}

// ---------------------------------------------------------------------------------------------------------------------
// Do tema à paleta
// ---------------------------------------------------------------------------------------------------------------------

/** O que o app precisou corrigir para o tema continuar legível; a tela conta para a pessoa. */
export type AjusteDoTema = "texto" | "lateral" | "destaque";
/** As propriedades de tokens.css que o tema troca. O resto (séries dos gráficos, cores de marca, sombras) segue o claro ou o escuro. */
export const TOKENS_DO_TEMA = ["--frame", "--bg", "--card", "--control", "--control-hover", "--fg", "--fg-2", "--muted", "--line", "--line-strong", "--accent", "--accent-fg", "--ok", "--bad", "--warn", "--user", "--assistant", "--code"] as const;
export type TokenDoTema = (typeof TOKENS_DO_TEMA)[number];
export interface TemaDerivado {
  /** Claro ou escuro, pelo fundo: comanda o nativeTheme, os controles nativos e o que no app segue o prefers-color-scheme. */
  modo: "light" | "dark";
  /** O valor de cada propriedade, sempre `#rrggbb`. */
  tokens: Readonly<Record<TokenDoTema, string>>;
  /** A pilha de fontes; null = a do app. */
  fonte: string | null;
  ajustes: AjusteDoTema[];
}
/** Texto comum (WCAG AA) e o mínimo para o que não é texto corrido (o destaque em bordas, ícones e abas, os estados). */
export const CONTRASTE_DO_TEXTO = 4.5;
export const CONTRASTE_DO_DESTAQUE = 3;

/**
 * Só famílias que existem de verdade: o Chromium do app não conhece `ui-serif` nem `ui-rounded` (medido no Electron 44),
 * e no macOS não há fonte arredondada de texto. Serifa é a Charter no Mac e a Georgia no Windows; mono, Menlo e Consolas.
 */
const PILHAS: Readonly<Record<FonteDoTema, string | null>> = {
  padrao: null,
  serifa: 'Charter, "Iowan Old Style", Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};

/**
 * De quanto a luz de cada superfície se afasta da do fundo, medido nas cores do próprio app (tokens.css). `meioTom`: num
 * fundo como um roxo vivo ou um rosa-choque, os degraus de sempre levariam alguma superfície para onde nem o branco (ou,
 * no tema claro, nem o preto) se lê; aí todos vão para o lado em que o texto ganha contraste.
 */
const DEGRAUS = {
  light: { sempre: { card: 0.03, control: 0.03, hover: -0.02, code: -0.012 }, meioTom: { card: 0.03, control: 0.03, hover: 0.055, code: 0.012 } },
  dark: { sempre: { card: 0.045, control: 0.075, hover: 0.105, code: -0.012 }, meioTom: { card: -0.045, control: -0.075, hover: -0.105, code: -0.012 } },
} as const;
/** Os estados de tokens.css (deu certo, erro, aviso), de onde eles partem em cada modo. */
const ESTADOS = { light: { ok: "#1f8a4c", bad: "#c62828", warn: "#b26a00" }, dark: { ok: "#4ccb7f", bad: "#ff6b6b", warn: "#f0b24a" } } as const;

/**
 * A paleta inteira a partir do tema. Os degraus saem das próprias cores do app: com o tema inicial e o contraste em 0,5 a
 * tela fica praticamente como já era (o teste mede). `contraste` estica ou encolhe os degraus entre as superfícies, a
 * força das linhas e a distância do texto secundário.
 */
export function derivarTema(t: Tema): TemaDerivado {
  const escuro = fundoEscuro(t.fundo), modo = escuro ? "dark" : "light";
  const k = 0.5 + Math.min(1, Math.max(0, t.contraste));
  const menos = 1.5 - Math.min(1, Math.max(0, t.contraste));
  const Lb = luzDe(t.fundo);
  const degrau = (d: number): string => comLuz(t.fundo, Lb + d * k);
  /** O texto mais forte que este modo tem: superfície em que nem ele se lê não serve para nenhum. */
  const extremo = escuro ? "#ffffff" : "#000000";
  const { sempre, meioTom } = DEGRAUS[modo];
  const d = Object.values(sempre).every((x) => contrasteEntre(extremo, degrau(x)) >= CONTRASTE_DO_TEXTO) ? sempre : meioTom;
  const bg = t.fundo, card = degrau(d.card), control = degrau(d.control), controlHover = degrau(d.hover), code = degrau(d.code);
  const ajustes: AjusteDoTema[] = [];

  // Um destaque do lado contrário ao do texto (o branco num fundo rosa-choque) vale se aparece em tudo; senão, vai para o lado dele.
  const aparece = [bg, card, t.lateral].every((s) => contrasteEntre(t.destaque, s) >= CONTRASTE_DO_DESTAQUE);
  const accent = aparece ? t.destaque : garantir(t.destaque, [bg, card], CONTRASTE_DO_DESTAQUE, escuro);
  const accentFg = contrasteEntre("#ffffff", accent) >= CONTRASTE_DO_TEXTO ? "#ffffff" : garantir("#0b0d10", [accent], CONTRASTE_DO_TEXTO, false);
  // O balão da pessoa leva um tanto do destaque, até onde o texto ainda se lê sobre ele.
  const user = garantir(misturar(card, accent, escuro ? 0.2 : 0.12), [extremo], CONTRASTE_DO_TEXTO, !escuro);

  const superficies = [bg, card, control, controlHover, code, user];
  const lido = garantir(t.texto, superficies, CONTRASTE_DO_TEXTO, escuro);
  // Texto que já precisou andar vai até se ler também na barra lateral escolhida, se ela deixa: é uma cor a menos mudada.
  const fg = lido !== t.texto && contrasteEntre(extremo, t.lateral) >= CONTRASTE_DO_TEXTO ? garantir(lido, [t.lateral], CONTRASTE_DO_TEXTO, escuro) : lido;
  // A barra lateral usa o texto e o destaque da tela: se eles não aparecem sobre ela, quem cede é a barra, para o lado do fundo.
  const barra = garantir(t.lateral, [fg], CONTRASTE_DO_TEXTO, !escuro);
  const frame = contrasteEntre(barra, accent) >= CONTRASTE_DO_DESTAQUE ? barra : garantir(barra, [accent], CONTRASTE_DO_DESTAQUE, !escuro);
  // O que a pessoa não escolheu se adapta a tudo, a barra incluída: os textos secundários e as cores de estado.
  const fg2 = garantir(misturar(fg, bg, (escuro ? 0.14 : 0.2) * menos), [...superficies, frame], CONTRASTE_DO_TEXTO, escuro);
  const apagado = garantir(misturar(fg, bg, (escuro ? 0.31 : 0.43) * menos), [bg, card], CONTRASTE_DO_TEXTO, escuro);
  const muted = garantir(apagado, [...superficies, frame], CONTRASTE_DO_DESTAQUE, escuro);
  const estado = (cor: string): string => garantir(cor, [bg, card, frame], CONTRASTE_DO_DESTAQUE, escuro);
  const line = misturar(bg, fg, (escuro ? 0.155 : 0.08) * k);
  const lineStrong = misturar(bg, fg, (escuro ? 0.25 : 0.165) * k);

  if (fg !== t.texto) ajustes.push("texto");
  if (frame !== t.lateral) ajustes.push("lateral");
  if (accent !== t.destaque) ajustes.push("destaque");
  return {
    modo,
    tokens: {
      "--frame": frame, "--bg": bg, "--card": card, "--control": control, "--control-hover": controlHover,
      "--fg": fg, "--fg-2": fg2, "--muted": muted, "--line": line, "--line-strong": lineStrong,
      "--accent": accent, "--accent-fg": accentFg, "--ok": estado(ESTADOS[modo].ok), "--bad": estado(ESTADOS[modo].bad), "--warn": estado(ESTADOS[modo].warn),
      "--user": user, "--assistant": card, "--code": code,
    },
    fonte: PILHAS[t.fonte],
    ajustes,
  };
}

const FRASE_DO_AJUSTE: Readonly<Record<AjusteDoTema, string>> = {
  texto: "o texto, para ele se ler sobre o fundo",
  lateral: "a barra lateral, para o texto e o destaque aparecerem sobre ela",
  destaque: "o destaque, para ele aparecer sobre o fundo",
};
/** "O app ajustou o texto, para ele se ler sobre o fundo." ou "" quando nada precisou mudar. */
export function fraseDosAjustes(ajustes: readonly AjusteDoTema[]): string {
  if (ajustes.length === 0) return "";
  const partes = ajustes.map((a) => FRASE_DO_AJUSTE[a]);
  return `O app ajustou ${partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join("; ")}; e ${partes.at(-1)}`}.`;
}

/**
 * O CSS que o processo principal injeta em cada janela (`webContents.insertCSS`). O Chromium põe a folha injetada ANTES
 * das folhas da página, então um `:root` simples perderia para o tokens.css (medido no Electron 44); `:root:root` tem
 * especificidade maior e vence nos dois esquemas. Os tingidos que o `body` calcula (`--accent-suave`…) e a fonte
 * (`font: … var(--sans)`) acompanham sozinhos. Só entram aqui valores montados neste arquivo: cores `#rrggbb` e uma
 * pilha de fontes da lista.
 */
export function cssDoTema(t: Tema): string {
  const d = derivarTema(t);
  const linhas = TOKENS_DO_TEMA.map((nome) => `${nome}:${d.tokens[nome]}`);
  if (d.fonte !== null) linhas.push(`--sans:${d.fonte}`);
  return `:root:root{color-scheme:${d.modo};${linhas.join(";")}}`;
}

/**
 * Só o meu-bot leva o tema personalizado: os apps de admin (sem conversa, com o verde de identidade), o Claude Code
 * Compartilhado (máquina fixa) e os apps de página única ficam com o tema do app.
 */
export const temTema = (c: { chat: boolean; maquinaFixa: string | null; paginaUnica: string | null }): boolean => c.chat && c.maquinaFixa === null && c.paginaUnica === null;
