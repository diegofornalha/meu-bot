/**
 * "Permitir suporte" (suporte remoto): a pessoa deixa quem dá suporte mexer NESTE APP por até 2 h — ver a tela do
 * computador, ler o log e o diagnóstico, clicar e digitar no app —, pelo controle do próprio app, sem instalar nada.
 * Liga pelo botão, ou pelo link que o Claude oferece no chat quando ela escreve "permitir suporte" (o mesmo molde do
 * link do acesso completo, src/shared/ponte-local.ts). Puro: textos, o link e o estado.
 */

/** O suporte fica ligado no máximo 2 h e se desliga sozinho (a conta também não entrega o acesso depois disso). */
export const SUPORTE_MAX_MS = 2 * 3_600_000;

/** O link que o Claude oferece no chat; clicado dentro do app, abre a confirmação (não abre o navegador). */
export const LINK_PERMITIR_SUPORTE = "https://agentesgrok.com/app/suporte?permitir=1";

/** O link do chat é o de ligar o suporte? Só o endereço exato (https, agentesgrok.com, /app/suporte, permitir=1). */
export function ehLinkDoSuporte(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== "https:" || u.hostname !== "agentesgrok.com" || u.port !== "" || u.username !== "" || u.hash !== "") return false;
  if (u.pathname.replace(/\/+$/, "") !== "/app/suporte") return false;
  return [...u.searchParams.keys()].length === 1 && u.searchParams.get("permitir") === "1";
}

export const TITULO_PERMITIR_SUPORTE = "Deixar o suporte entrar neste app por 2 horas?";
export const AVISO_PERMITIR_SUPORTE = [
  "Com o suporte ligado, quem dá suporte ao seu app consegue:",
  "• ver a tela deste computador e a janela do app;",
  "• ler o registro (log) e o diagnóstico do app;",
  "• clicar, digitar e abrir páginas dentro do app, como você faria.",
  "",
  "Você vê tudo acontecer, com a faixa \"Suporte conectado\" no alto da janela. O suporte se desliga sozinho em 2 horas, quando você clicar em Desligar ou quando fechar o app.",
].join("\n");

export type FaseSuporte = "desligado" | "ligando" | "ligado" | "erro";
export interface SuporteRemotoEstado {
  fase: FaseSuporte;
  /** Até quando fica ligado (ISO); null fora de "ligado". */
  ate: string | null;
  /** O porquê de "erro", em palavras da pessoa. */
  erro: string | null;
}
export const SUPORTE_DESLIGADO: SuporteRemotoEstado = { fase: "desligado", ate: null, erro: null };

/** O texto da faixa no alto da janela, com o horário em que desliga sozinho ("até 16:40"). */
export function textoDaFaixa(e: SuporteRemotoEstado, agora = new Date()): string | null {
  if (e.fase === "ligando") return "Ligando o suporte…";
  if (e.fase !== "ligado" || e.ate === null) return null;
  const fim = new Date(e.ate);
  const min = Math.max(0, Math.round((fim.getTime() - agora.getTime()) / 60_000));
  const hora = `${String(fim.getHours()).padStart(2, "0")}:${String(fim.getMinutes()).padStart(2, "0")}`;
  return `Suporte conectado · desliga sozinho às ${hora} (${min} min)`;
}
