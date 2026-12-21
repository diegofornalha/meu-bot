/**
 * Cartão dos recados do meu-bot (main/conta/recados.ts): o mais novo dos pendentes, com o texto, o botão (se houver) e
 * "Dispensar"; dispensado, aparece o próximo. O mesmo cartão no topo do seletor e numa faixa da janela principal.
 * Uma coluna: no iPhone Duo fechado (até 760 px) e em 360 px o texto quebra e os botões descem para baixo dele.
 */
import type { RecadoApp } from "../../shared/ipc";
import { el } from "./dom.js";

export interface RecadosApi {
  recadosLista(): Promise<RecadoApp[]>;
  recadosDispensar(id: string): Promise<RecadoApp[]>;
  recadosAbrir(id: string): Promise<void>;
}

/** Pinta o recado mais novo em `box` (some quando não há nenhum). */
export function pintarRecado(box: HTMLElement, lista: RecadoApp[], api: RecadosApi): void {
  const r = lista[0];
  box.hidden = r === undefined;
  box.replaceChildren();
  if (r === undefined) return;
  const cab = el("div", "recado-cab");
  cab.append(el("span", "recado-selo", "meu-bot"));
  if (lista.length > 1) cab.append(el("span", "recado-mais", `+${lista.length - 1}`));
  const texto = el("p", "recado-texto", r.texto);
  const acoes = el("div", "recado-acoes");
  if (r.botao !== null) {
    const ir = el("button", "btn btn-primary btn-small recado-ir", r.botao.rotulo); ir.type = "button";
    ir.addEventListener("click", () => { void api.recadosAbrir(r.id); });
    acoes.append(ir);
  }
  const fechar = el("button", "btn btn-ghost btn-small recado-dispensar", "Dispensar"); fechar.type = "button";
  fechar.addEventListener("click", () => {
    fechar.disabled = true;
    void api.recadosDispensar(r.id).then((nova) => { pintarRecado(box, nova, api); }, () => { fechar.disabled = false; });
  });
  acoes.append(fechar);
  box.append(cab, texto, acoes);
}

/** Liga o cartão: pinta o que o main já sabe e repinta a cada `recados:mudou`. */
export function ligarRecados(box: HTMLElement, api: RecadosApi, on: (cb: (payload: unknown) => void) => void): void {
  void api.recadosLista().then((l) => { pintarRecado(box, l, api); }, () => { box.hidden = true; });
  on((payload) => { if (Array.isArray(payload)) pintarRecado(box, payload as RecadoApp[], api); });
}
