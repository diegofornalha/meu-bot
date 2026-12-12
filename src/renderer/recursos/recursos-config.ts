/**
 * Configurações › Recursos: um interruptor por recurso que este app leva (docs/guia/recursos.md). O grupo fica
 * escondido no app que não leva nenhum. Ligar e desligar vale na hora; se o processo principal recusar, o
 * interruptor volta e o motivo aparece na linha do recurso.
 */
import type { MeuBotApi, RecursoInfo } from "../../shared/ipc";
import { el } from "../lib/dom.js";
import { ipcErrorText } from "../lib/ipc-error.js";

/** A frase de baixo de cada recurso: a descrição, e o aviso quando ele está ligado e não carregou. */
export const linhaDoRecurso = (i: Pick<RecursoInfo, "descricao" | "ligado" | "falhou">): string =>
  i.ligado && i.falhou ? `${i.descricao} Não carregou nesta abertura: desligue e ligue de novo; se continuar, veja o log do app.` : i.descricao;

export function pintarRecursos(grupo: HTMLElement, lista: HTMLElement, infos: RecursoInfo[], api: Pick<MeuBotApi, "recursoLigar">): void {
  grupo.hidden = infos.length === 0;
  lista.replaceChildren();
  for (const i of infos) {
    const bloco = el("div", "config-bloco");
    const rotulo = el("label", "switch switch-row");
    const input = el("input"); input.type = "checkbox"; input.checked = i.ligado; input.dataset["recurso"] = i.id;
    const dica = el("p", `hint${i.ligado && i.falhou ? " bad" : ""}`, linhaDoRecurso(i));
    rotulo.append(input, el("span", "track"), el("span", "switch-label", i.rotulo));
    input.addEventListener("change", () => {
      input.disabled = true;
      // Deu certo: o `recursos:mudou` repinta a lista inteira, nesta janela e nas outras.
      void api.recursoLigar(i.id, input.checked).catch((err: unknown) => {
        input.checked = !input.checked; input.disabled = false;
        dica.textContent = `Não mudou: ${ipcErrorText(err)}`; dica.className = "hint bad";
      });
    });
    bloco.append(rotulo, dica);
    lista.append(bloco);
  }
}
