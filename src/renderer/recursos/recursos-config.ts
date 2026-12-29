/**
 * Configurações › Recursos: um interruptor por recurso que este app leva (docs/guia/recursos.md). O grupo fica
 * escondido no app que não leva nenhum. Ligar e desligar vale na hora; se o processo principal recusar, o
 * interruptor volta e o motivo aparece na linha do recurso. O recurso que é um adicional não entra aqui: quem o
 * liga é o módulo dele, instalado pelo cartão do bloco "Adicionais", na página Módulos.
 */
import type { MeuBotApi, RecursoInfo } from "../../shared/ipc";
import { ipcErrorText } from "../lib/ipc-error.js";
import { linhaDeAjuste } from "../configuracoes/pecas-config.js";

/** A frase de baixo de cada recurso: a descrição, e o aviso quando ele está ligado e não carregou. */
export const linhaDoRecurso = (i: Pick<RecursoInfo, "descricao" | "ligado" | "falhou">): string =>
  i.ligado && i.falhou ? `${i.descricao} Não carregou nesta abertura: desligue e ligue de novo; se continuar, veja o log do app.` : i.descricao;

/** Os recursos que têm interruptor em Configurações: todos, menos os que são adicionais. */
export const recursosDeConfiguracoes = (infos: readonly RecursoInfo[]): RecursoInfo[] => infos.filter((i) => i.adicional === null);

export function pintarRecursos(grupo: HTMLElement, lista: HTMLElement, infos: RecursoInfo[], api: Pick<MeuBotApi, "recursoLigar">): void {
  const comuns = recursosDeConfiguracoes(infos);
  grupo.hidden = comuns.length === 0;
  lista.replaceChildren();
  for (const i of comuns) {
    const { raiz, input, dica } = linhaDeAjuste(i.rotulo, linhaDoRecurso(i));
    input.checked = i.ligado; input.dataset["recurso"] = i.id;
    if (i.ligado && i.falhou) dica.classList.add("bad");
    input.addEventListener("change", () => {
      input.disabled = true;
      // Deu certo: o `recursos:mudou` repinta a lista inteira, nesta janela e nas outras.
      void api.recursoLigar(i.id, input.checked).catch((err: unknown) => {
        input.checked = !input.checked; input.disabled = false;
        dica.textContent = `Não mudou: ${ipcErrorText(err)}`; dica.className = "hint bad";
      });
    });
    lista.append(raiz);
  }
}
