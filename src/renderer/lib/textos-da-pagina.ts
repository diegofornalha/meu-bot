/**
 * Os textos fixos de uma página (HTML) foram escritos para o macOS. Ao abrir, cada janela os passa para a tecla e o
 * computador dela: todo `title` e `placeholder`, e o texto dos elementos marcados com `data-do-mac`. O que é criado
 * depois chama `dica` e `textoDaPlataforma` na hora (o teste `textos-por-plataforma` cobra).
 */
import { textoDaPlataforma } from "./plataforma.js";
import { dica } from "./teclas.js";

const daqui = (texto: string): string => dica(textoDaPlataforma(texto));

export function textosDaPagina(raiz: ParentNode = document): void {
  for (const e of raiz.querySelectorAll<HTMLElement>("[title]")) e.title = daqui(e.title);
  for (const e of raiz.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[placeholder]")) e.placeholder = daqui(e.placeholder);
  for (const e of raiz.querySelectorAll<HTMLElement>("[data-do-mac]")) for (const n of e.childNodes) if (n.nodeType === Node.TEXT_NODE && n.nodeValue !== null) n.nodeValue = daqui(n.nodeValue);
}
