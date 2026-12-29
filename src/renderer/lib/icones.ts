/**
 * Ícones da interface: uma família só, de traço, na cor do texto ao redor (`currentColor`). Os desenhos são do Lucide
 * 0.469.0 (https://lucide.dev), licença ISC: Copyright (c) Lucide Contributors 2022, com partes de Feather (MIT),
 * Copyright (c) Cole Bemis 2013-2022. Ficam embutidos como dados, sem arquivo de imagem: a CSP de algumas janelas não
 * deixa carregar imagem, e SVG montado no DOM não depende dela.
 *
 * No HTML, `<span data-icone="globe"></span>` vira o desenho quando `pintarIcones` roda (`data-icone-tam="20"` muda o
 * tamanho); no código, `icone("globe")`.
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
  "folder": [["path", {"d": "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"}]],
  "globe": [["circle", {"cx": "12", "cy": "12", "r": "10"}], ["path", {"d": "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"}], ["path", {"d": "M2 12h20"}]],
  "type": [["polyline", {"points": "4 7 4 4 20 4 20 7"}], ["line", {"x1": "9", "x2": "15", "y1": "20", "y2": "20"}], ["line", {"x1": "12", "x2": "12", "y1": "4", "y2": "20"}]],
  "plug": [["path", {"d": "M12 22v-5"}], ["path", {"d": "M9 8V2"}], ["path", {"d": "M15 8V2"}], ["path", {"d": "M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"}]],
  "life-buoy": [["circle", {"cx": "12", "cy": "12", "r": "10"}], ["path", {"d": "m4.93 4.93 4.24 4.24"}], ["path", {"d": "m14.83 9.17 4.24-4.24"}], ["path", {"d": "m14.83 14.83 4.24 4.24"}], ["path", {"d": "m9.17 14.83-4.24 4.24"}], ["circle", {"cx": "12", "cy": "12", "r": "4"}]],
  "shield-check": [["path", {"d": "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"}], ["path", {"d": "m9 12 2 2 4-4"}]],
  "wrench": [["path", {"d": "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"}]],
  "users": [["path", {"d": "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"}], ["circle", {"cx": "9", "cy": "7", "r": "4"}], ["path", {"d": "M22 21v-2a4 4 0 0 0-3-3.87"}], ["path", {"d": "M16 3.13a4 4 0 0 1 0 7.75"}]],
  "sparkles": [["path", {"d": "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"}], ["path", {"d": "M20 3v4"}], ["path", {"d": "M22 5h-4"}], ["path", {"d": "M4 17v2"}], ["path", {"d": "M5 18H3"}]],
  "link": [["path", {"d": "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"}], ["path", {"d": "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"}]],
  "settings": [["path", {"d": "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"}], ["circle", {"cx": "12", "cy": "12", "r": "3"}]],
  "panel-left": [["rect", {"width": "18", "height": "18", "x": "3", "y": "3", "rx": "2"}], ["path", {"d": "M9 3v18"}]],
  "plus": [["path", {"d": "M5 12h14"}], ["path", {"d": "M12 5v14"}]],
  "chevron-left": [["path", {"d": "m15 18-6-6 6-6"}]],
  "chevron-up": [["path", {"d": "m18 15-6-6-6 6"}]],
  "chevron-down": [["path", {"d": "m6 9 6 6 6-6"}]],
  "x": [["path", {"d": "M18 6 6 18"}], ["path", {"d": "m6 6 12 12"}]],
  "paperclip": [["path", {"d": "M13.234 20.252 21 12.3"}], ["path", {"d": "m16 6-8.414 8.586a2 2 0 0 0 0 2.828 2 2 0 0 0 2.828 0l8.414-8.586a4 4 0 0 0 0-5.656 4 4 0 0 0-5.656 0l-8.415 8.585a6 6 0 1 0 8.486 8.486"}]],
  "file": [["path", {"d": "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"}], ["path", {"d": "M14 2v4a2 2 0 0 0 2 2h4"}]],
  "history": [["path", {"d": "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}], ["path", {"d": "M3 3v5h5"}], ["path", {"d": "M12 7v5l4 2"}]],
  "chevrons-up-down": [["path", {"d": "m7 15 5 5 5-5"}], ["path", {"d": "m7 9 5-5 5 5"}]],
  "message-circle": [["path", {"d": "M7.9 20A9 9 0 1 0 4 16.1L2 22Z"}]],
  "message-circle-question": [["path", {"d": "M7.9 20A9 9 0 1 0 4 16.1L2 22Z"}], ["path", {"d": "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"}], ["path", {"d": "M12 17h.01"}]],
  "user-round": [["circle", {"cx": "12", "cy": "8", "r": "5"}], ["path", {"d": "M20 21a8 8 0 0 0-16 0"}]],
  "bell": [["path", {"d": "M10.268 21a2 2 0 0 0 3.464 0"}], ["path", {"d": "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"}]],
  "palette": [["circle", {"cx": "13.5", "cy": "6.5", "r": ".5", "fill": "currentColor"}], ["circle", {"cx": "17.5", "cy": "10.5", "r": ".5", "fill": "currentColor"}], ["circle", {"cx": "8.5", "cy": "7.5", "r": ".5", "fill": "currentColor"}], ["circle", {"cx": "6.5", "cy": "12.5", "r": ".5", "fill": "currentColor"}], ["path", {"d": "M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"}]],
  "info": [["circle", {"cx": "12", "cy": "12", "r": "10"}], ["path", {"d": "M12 16v-4"}], ["path", {"d": "M12 8h.01"}]],
  "hard-drive": [["line", {"x1": "22", "x2": "2", "y1": "12", "y2": "12"}], ["path", {"d": "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"}], ["line", {"x1": "6", "x2": "6.01", "y1": "16", "y2": "16"}], ["line", {"x1": "10", "x2": "10.01", "y1": "16", "y2": "16"}]],
  "sliders-horizontal": [["line", {"x1": "21", "x2": "14", "y1": "4", "y2": "4"}], ["line", {"x1": "10", "x2": "3", "y1": "4", "y2": "4"}], ["line", {"x1": "21", "x2": "12", "y1": "12", "y2": "12"}], ["line", {"x1": "8", "x2": "3", "y1": "12", "y2": "12"}], ["line", {"x1": "21", "x2": "16", "y1": "20", "y2": "20"}], ["line", {"x1": "12", "x2": "3", "y1": "20", "y2": "20"}], ["line", {"x1": "14", "x2": "14", "y1": "2", "y2": "6"}], ["line", {"x1": "8", "x2": "8", "y1": "10", "y2": "14"}], ["line", {"x1": "16", "x2": "16", "y1": "18", "y2": "22"}]],
  "shield": [["path", {"d": "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"}]],
  "ellipsis": [["circle", {"cx": "12", "cy": "12", "r": "1"}], ["circle", {"cx": "19", "cy": "12", "r": "1"}], ["circle", {"cx": "5", "cy": "12", "r": "1"}]],
  "arrow-up-down": [["path", {"d": "m21 16-4 4-4-4"}], ["path", {"d": "M17 20V4"}], ["path", {"d": "m3 8 4-4 4 4"}], ["path", {"d": "M7 4v16"}]],
  "server": [["rect", {"width": "20", "height": "8", "x": "2", "y": "2", "rx": "2", "ry": "2"}], ["rect", {"width": "20", "height": "8", "x": "2", "y": "14", "rx": "2", "ry": "2"}], ["line", {"x1": "6", "x2": "6.01", "y1": "6", "y2": "6"}], ["line", {"x1": "6", "x2": "6.01", "y1": "18", "y2": "18"}]],
  "diamond": [["path", {"d": "M2.7 10.3a2.41 2.41 0 0 0 0 3.41l7.59 7.59a2.41 2.41 0 0 0 3.41 0l7.59-7.59a2.41 2.41 0 0 0 0-3.41l-7.59-7.59a2.41 2.41 0 0 0-3.41 0Z"}]],
  "circle-dot": [["circle", {"cx": "12", "cy": "12", "r": "10"}], ["circle", {"cx": "12", "cy": "12", "r": "1"}]],
  "arrow-up-right": [["path", {"d": "M7 7h10v10"}], ["path", {"d": "M7 17 17 7"}]],
  "check": [["path", {"d": "M20 6 9 17l-5-5"}]],
  "chevron-right": [["path", {"d": "m9 18 6-6-6-6"}]],
  "arrow-right": [["path", {"d": "M5 12h14"}], ["path", {"d": "m12 5 7 7-7 7"}]],
  "message-square-plus": [["path", {"d": "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"}], ["path", {"d": "M12 7v6"}], ["path", {"d": "M9 10h6"}]],
  "message-square": [["path", {"d": "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"}]],
  "message-square-more": [["path", {"d": "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"}], ["path", {"d": "M8 10h.01"}], ["path", {"d": "M12 10h.01"}], ["path", {"d": "M16 10h.01"}]],
  "bot": [["path", {"d": "M12 8V4H8"}], ["rect", {"width": "16", "height": "12", "x": "4", "y": "8", "rx": "2"}], ["path", {"d": "M2 14h2"}], ["path", {"d": "M20 14h2"}], ["path", {"d": "M15 13v2"}], ["path", {"d": "M9 13v2"}]],
  "cpu": [["rect", {"width": "16", "height": "16", "x": "4", "y": "4", "rx": "2"}], ["rect", {"width": "6", "height": "6", "x": "9", "y": "9", "rx": "1"}], ["path", {"d": "M15 2v2"}], ["path", {"d": "M15 20v2"}], ["path", {"d": "M2 15h2"}], ["path", {"d": "M2 9h2"}], ["path", {"d": "M20 15h2"}], ["path", {"d": "M20 9h2"}], ["path", {"d": "M9 2v2"}], ["path", {"d": "M9 20v2"}]],
  "triangle-alert": [["path", {"d": "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}], ["path", {"d": "M12 9v4"}], ["path", {"d": "M12 17h.01"}]],
  "loader-circle": [["path", {"d": "M21 12a9 9 0 1 1-6.219-8.56"}]],
  "pencil": [["path", {"d": "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"}], ["path", {"d": "m15 5 4 4"}]],
  "rotate-cw": [["path", {"d": "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"}], ["path", {"d": "M21 3v5h-5"}]],
  "arrow-right-left": [["path", {"d": "m16 3 4 4-4 4"}], ["path", {"d": "M20 7H4"}], ["path", {"d": "m8 21-4-4 4-4"}], ["path", {"d": "M4 17h16"}]],
  "laptop": [["path", {"d": "M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"}]],
  "smartphone": [["rect", {"width": "14", "height": "20", "x": "5", "y": "2", "rx": "2", "ry": "2"}], ["path", {"d": "M12 18h.01"}]],
  "users-round": [["path", {"d": "M18 21a8 8 0 0 0-16 0"}], ["circle", {"cx": "10", "cy": "8", "r": "5"}], ["path", {"d": "M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"}]],
  "star": [["path", {"d": "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"}]],
  "sparkle": [["path", {"d": "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"}]],
  "download": [["path", {"d": "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"}], ["polyline", {"points": "7 10 12 15 17 10"}], ["line", {"x1": "12", "x2": "12", "y1": "15", "y2": "3"}]],
  "trash-2": [["path", {"d": "M3 6h18"}], ["path", {"d": "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"}], ["path", {"d": "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"}], ["line", {"x1": "10", "x2": "10", "y1": "11", "y2": "17"}], ["line", {"x1": "14", "x2": "14", "y1": "11", "y2": "17"}]],
  "headset": [["path", {"d": "M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"}], ["path", {"d": "M21 16v2a4 4 0 0 1-4 4h-5"}]],
  "book-marked": [["path", {"d": "M10 2v8l3-3 3 3V2"}], ["path", {"d": "M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"}]],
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
    if (ehIcone(nome)) alvo.replaceChildren(icone(nome, Number(alvo.dataset["iconeTam"] ?? 16)));
  }
}
