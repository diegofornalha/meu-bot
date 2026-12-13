/**
 * A tecla dos atalhos do app por plataforma (caps.teclaCmd). No macOS é a ⌘, e a Ctrl é toda do shell quando o terminal
 * está em foco. Sem a ⌘ (Windows), a tecla do app é a Ctrl; com o terminal em foco a Ctrl sozinha continua do shell
 * (Ctrl+C, Ctrl+W…) e o atalho do app pede Ctrl+Shift. Puro: testável com node --test.
 */
export interface TeclasDoEvento { metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }

/** O evento traz a tecla do app? `noTerminal` = o foco está num terminal. */
export function temTeclaDoApp(ev: TeclasDoEvento, teclaCmd: boolean, noTerminal: boolean): boolean {
  if (teclaCmd) return ev.metaKey;
  return ev.ctrlKey && (!noTerminal || ev.shiftKey);
}

/** Com o terminal em foco, a tecla é do shell e o app não a toca? */
export function ehDoShell(ev: TeclasDoEvento, teclaCmd: boolean): boolean {
  return ev.ctrlKey && (teclaCmd ? !ev.metaKey : !ev.shiftKey);
}

/**
 * Rótulo de um atalho da folha ("⌘⇧B") para a plataforma: com a ⌘ fica como está; sem ela, "Ctrl+Shift+B".
 * `noTerminal` = o atalho é apertado com o foco num terminal: sem a ⌘ ele pede o Shift (a Ctrl sozinha é do shell).
 */
export function rotuloTeclas(teclas: string, teclaCmd: boolean, noTerminal = false): string {
  if (teclaCmd) return teclas;
  const t = noTerminal && !teclas.includes("⇧") ? teclas.replace(/⌘/g, "⌘⇧") : teclas;
  return t.replace(/⌘/g, "Ctrl+").replace(/⇧/g, "Shift+").replace(/⌥/g, "Alt+");
}

/**
 * Texto escrito para o macOS ("Paleta de comandos (Cmd+K)", "Aperte Cmd + K") para a plataforma: sem a ⌘, Cmd vira
 * Ctrl e Option vira Alt. `noTerminal` como em rotuloTeclas ("Buscar no terminal (Cmd+F)" vira Ctrl+Shift+F).
 */
export function dicaTeclas(texto: string, teclaCmd: boolean, noTerminal = false): string {
  if (teclaCmd) return texto;
  const t = noTerminal ? texto.replace(/\bCmd\+(?!Shift\+)/g, "Cmd+Shift+") : texto;
  return t.replace(/\bCmd( ?)\+/g, "Ctrl$1+").replace(/\bOption( ?)\+/g, "Alt$1+").replace(/⌘/g, "Ctrl+");
}
