/**
 * Ícones da interface: uma família só, de traço, na cor do texto ao redor (`currentColor`). Os desenhos são do Lucide
 * 0.469.0 (https://lucide.dev), licença ISC: Copyright (c) Lucide Contributors 2022, com partes de Feather (MIT),
 * Copyright (c) Cole Bemis 2013-2022. Ficam embutidos como dados, sem arquivo de imagem: a CSP de algumas janelas não
 * deixa carregar imagem, e SVG montado no DOM não depende dela.
 *
 * No HTML, `<span data-icone="globe"></span>` vira o desenho quando `pintarIcones` roda; no código, `icone("globe")`.
 * Ícone novo: copie os nós de `icon-nodes.json` do pacote `lucide-static` para a tabela, com o nome de lá.
 */

type No = readonly [tag: string, attrs: Readonly<Record<string, string>>];

const TRACOS = {
  "book-open": [["path", {"d": "M12 7v14"}], ["path", {"d": "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"}]],
  "library": [["path", {"d": "m16 6 4 14"}], ["path", {"d": "M12 6v14"}], ["path", {"d": "M8 8v12"}], ["path", {"d": "M4 4v16"}]],
  "circle-user-round": [["path", {"d": "M18 20a6 6 0 0 0-12 0"}], ["circle", {"cx": "12", "cy": "10", "r": "4"}], ["circle", {"cx": "12", "cy": "12", "r": "10"}]],
  "mail": [["rect", {"width": "20", "height": "16", "x": "2", "y": "4", "rx": "2"}], ["path", {"d": "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"}]],
  "monitor": [["rect", {"width": "20", "height": "14", "x": "2", "y": "3", "rx": "2"}], ["line", {"x1": "8", "x2": "16", "y1": "21", "y2": "21"}], ["line", {"x1": "12", "x2": "12", "y1": "17", "y2": "21"}]],
  "search": [["circle", {"cx": "11", "cy": "11", "r": "8"}], ["path", {"d": "m21 21-4.3-4.3"}]],
  "blocks": [["rect", {"width": "7", "height": "7", "x": "14", "y": "3", "rx": "1"}], ["path", {"d": "M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3"}]],
  "terminal": [["polyline", {"points": "4 17 10 11 4 5"}], ["line", {"x1": "12", "x2": "20", "y1": "19", "y2": "19"}]],
  "globe": [["circle", {"cx": "12", "cy": "12", "r": "10"}], ["path", {"d": "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"}], ["path", {"d": "M2 12h20"}]],
  "life-buoy": [["circle", {"cx": "12", "cy": "12", "r": "10"}], ["path", {"d": "m4.93 4.93 4.24 4.24"}], ["path", {"d": "m14.83 9.17 4.24-4.24"}], ["path", {"d": "m14.83 14.83 4.24 4.24"}], ["path", {"d": "m9.17 14.83-4.24 4.24"}], ["circle", {"cx": "12", "cy": "12", "r": "4"}]],
  "shield-check": [["path", {"d": "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"}], ["path", {"d": "m9 12 2 2 4-4"}]],
  "wrench": [["path", {"d": "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"}]],
  "users": [["path", {"d": "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"}], ["circle", {"cx": "9", "cy": "7", "r": "4"}], ["path", {"d": "M22 21v-2a4 4 0 0 0-3-3.87"}], ["path", {"d": "M16 3.13a4 4 0 0 1 0 7.75"}]],
  "sparkles": [["path", {"d": "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"}], ["path", {"d": "M20 3v4"}], ["path", {"d": "M22 5h-4"}], ["path", {"d": "M4 17v2"}], ["path", {"d": "M5 18H3"}]],
  "link": [["path", {"d": "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"}], ["path", {"d": "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"}]],
} satisfies Record<string, readonly No[]>;

export type NomeIcone = keyof typeof TRACOS;

export const ehIcone = (nome: string | undefined): nome is NomeIcone => nome !== undefined && Object.hasOwn(TRACOS, nome);

const NS = "http://www.w3.org/2000/svg";

/** O desenho pronto para entrar no DOM. `tamanho` em px (16 nas linhas e abas, 20 em botão só de ícone). */
export function icone(nome: NomeIcone, tamanho = 16): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: String(tamanho), height: String(tamanho), fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  svg.classList.add("icone");
  const nos: readonly No[] = TRACOS[nome];
  for (const [tag, attrs] of nos) {
    const no = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) no.setAttribute(k, v);
    svg.appendChild(no);
  }
  return svg;
}

/** Troca o conteúdo de cada `[data-icone]` debaixo de `raiz` pelo desenho; nome desconhecido fica como estava. */
export function pintarIcones(raiz: ParentNode): void {
  for (const alvo of raiz.querySelectorAll<HTMLElement>("[data-icone]")) {
    const nome = alvo.dataset["icone"];
    if (ehIcone(nome)) alvo.replaceChildren(icone(nome));
  }
}
