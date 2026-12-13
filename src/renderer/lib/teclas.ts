/**
 * A tecla dos atalhos nesta janela, para todo texto que cita um atalho: o texto é escrito para o macOS ("Cmd+K",
 * "⌘K", "Option+clique") e passa por `dica` ou `rotulo` na hora em que é criado. Antes de a janela dizer as suas
 * capacidades (caps.teclaCmd, `usarTeclaCmd`), vale a plataforma: os textos de tabela (tour, tutoriais) são montados
 * quando o módulo carrega. A regra, pura, está em teclas-core.ts.
 */
import { ehWindows } from "./plataforma.js";
import { dicaTeclas, rotuloTeclas } from "./teclas-core.js";

let teclaCmd = !ehWindows();
export const usarTeclaCmd = (cmd: boolean): void => { teclaCmd = cmd; };

/** Um texto que cita atalhos ("Nova aba (Cmd+T)"), para esta janela. `noTerminal`: o atalho vale com o foco num terminal. */
export const dica = (texto: string, noTerminal = false): string => dicaTeclas(texto, teclaCmd, noTerminal);
/** O rótulo de um atalho ("⌘⇧B"), para esta janela. */
export const rotulo = (teclas: string, noTerminal = false): string => rotuloTeclas(teclas, teclaCmd, noTerminal);
