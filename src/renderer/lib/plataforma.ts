/**
 * Em que computador o app está, para os textos que aparecem também no Windows ("neste Mac" vira "neste Windows").
 * Puro: testável com node --test (passe a plataforma). As frases que só existem no caminho do Mac ficam como estão.
 */

/** O navegador da janela diz a plataforma: "Win32" no Windows (x64 ou ARM), "MacIntel" no Mac. */
export const ehWindows = (plataforma: string = typeof navigator === "undefined" ? "" : navigator.platform): boolean => /^win/i.test(plataforma);

/** "este Mac" ou "este Windows" (minúsculo: vai no meio da frase). */
export const nomeDesteComputador = (windows: boolean = ehWindows()): "este Mac" | "este Windows" => (windows ? "este Windows" : "este Mac");
/** "neste Mac" ou "neste Windows". */
export const nesteComputador = (windows: boolean = ehWindows()): "neste Mac" | "neste Windows" => (windows ? "neste Windows" : "neste Mac");

/** O aviso do "sincronizar ssh" quando falta uma chave do modelo: no Windows não há "outro Mac" de onde copiar. */
export function avisoChaveFaltando(chaves: readonly string[], windows: boolean = ehWindows()): string {
  const lista = chaves.join(", ");
  return windows
    ? `⚠ falta a chave ${lista} ${nesteComputador(true)}: copie do computador onde ela está, ou gere uma nova e coloque a .pub no authorized_keys de cada máquina (PLAYBOOK, seção 1).`
    : `⚠ falta a chave ${lista} ${nesteComputador(false)}: copie do outro Mac, ou gere uma nova e coloque a .pub no authorized_keys de cada máquina (PLAYBOOK, seção 1).`;
}

/** Um valor para o Mac e outro para o Windows, quando a frase muda mais que o nome do computador. */
export const porPlataforma = <T>(mac: T, windows: T, noWindows: boolean = ehWindows()): T => (noWindows ? windows : mac);

/**
 * Um texto escrito para o Mac, para o computador de quem lê: no Windows "neste Mac" vira "neste Windows", "no Finder"
 * vira "no Explorador de Arquivos", "o macOS" vira "o Windows" e "o Keychain" vira "o cofre de senhas". A frase que já cita o Windows foi escrita para os dois
 * e fica como está. Para o que muda mais que isso, `porPlataforma`.
 */
export function textoDaPlataforma(texto: string, windows: boolean = ehWindows()): string {
  if (!windows || /\bWindows\b/.test(texto)) return texto;
  return texto.replace(/\b(?:Mac|macOS)\b/g, "Windows").replace(/\bFinder\b/g, "Explorador de Arquivos").replace(/\bKeychain\b/g, "cofre de senhas");
}
