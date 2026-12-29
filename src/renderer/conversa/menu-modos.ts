/**
 * A lista do menu "Como o seu bot trabalha": os modos do app e, para cada agente que um módulo traz, um grupo com o nome
 * dele, a porta para a página do módulo (conta e modelos) e os modelos. Embaixo, o modelo com que as conversas novas
 * desta máquina começam. Só desenha: quem junta os grupos é src/shared/modelos.ts, e quem abre e fecha é o renderer.
 */
import { matizDoModelo, padraoNoMenu, type GrupoDeAgente } from "../../shared/modelos.js";
import { SEM_MODO_RE, iconeDoModo } from "../lib/casca.js";
import { el } from "../lib/dom.js";
import { icone } from "../lib/icones.js";

export interface MenuDeModos {
  /** As opções visíveis do seletor da conversa, na ordem dele. */
  opcoes: readonly HTMLOptionElement[];
  atual: string;
  padrao: string;
  grupos: readonly GrupoDeAgente[];
  escolher: (modo: string) => void;
  abrirPagina: (modulo: string) => void;
}

export function pintarMenuDeModos(lista: HTMLElement, botaoPadrao: HTMLButtonElement, m: MenuDeModos): void {
  lista.replaceChildren();
  const deAgente = new Set(m.grupos.flatMap((g) => g.modelos.map((x) => x.nome)));
  for (const o of m.opcoes) if (!deAgente.has(o.value)) lista.appendChild(item(o, m));
  for (const g of m.grupos) {
    const cab = el("li", "mode-grupo"); cab.setAttribute("role", "presentation");
    const texto = g.modelos.length > 0 ? "Conta e modelos" : "Conta e chave";
    const abrir = el("button", "mode-abrir", texto); abrir.type = "button";
    abrir.setAttribute("aria-label", `${texto}: abrir a página ${g.rotulo}`);
    abrir.addEventListener("click", () => { m.abrirPagina(g.id); });
    cab.append(el("span", "", g.rotulo), abrir); lista.appendChild(cab);
    for (const x of g.modelos) { const o = m.opcoes.find((y) => y.value === x.nome); if (o !== undefined) lista.appendChild(item(o, m, x.rotulo)); }
  }
  const linha = padraoNoMenu(m.atual, m.padrao, m.grupos);
  botaoPadrao.hidden = linha === null; botaoPadrao.disabled = linha !== "usar";
  botaoPadrao.textContent = linha === "ja-e" ? "✓ As conversas novas começam neste modelo" : "Começar as conversas novas neste modelo";
}

/** Um modo na lista. `rotulo` = modelo de um agente: o nome basta, sem o id que o backend usa. */
function item(o: HTMLOptionElement, m: MenuDeModos, rotulo?: string): HTMLElement {
  const [name, ...rest] = rotulo !== undefined ? [rotulo] : (o.textContent ?? o.value).replace(SEM_MODO_RE, "").split(" · ");
  const atual = o.value === m.atual;
  const li = el("li", `mode-item${o.disabled ? " off" : ""}${atual ? " current" : ""}`);
  li.setAttribute("role", "option");
  li.setAttribute("aria-selected", String(atual));
  li.dataset["modo"] = o.value;
  // O ícone do modo (o do botão) e um ponto na cor dele (a da pílula da aba e da linha de uso), ao lado do nome.
  const nome = el("span", "name");
  const ponto = el("span", "ponto-modo"); ponto.style.setProperty("--hue", String(matizDoModelo(o.value)));
  nome.append(icone(iconeDoModo(o.value), 14), document.createTextNode(name ?? o.value), ponto);
  li.append(el("span", "tick", atual ? "✓" : ""), nome, el("span", "desc", rest.join(" · ")));
  if (!o.disabled) li.addEventListener("click", () => { m.escolher(o.value); });
  return li;
}
