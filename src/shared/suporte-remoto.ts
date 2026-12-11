/**
 * "Permitir suporte" (suporte remoto): a pessoa deixa quem dá suporte mexer NESTE APP — ver a tela do computador, ler
 * o log e o diagnóstico, clicar e digitar no app —, pelo controle do próprio app, sem instalar nada. Liga por
 * Configurações › Suporte, pelo menu Ajuda, ou pelo link que o Claude oferece no chat quando ela escreve "permitir
 * suporte" (o mesmo molde do link do acesso completo, src/shared/ponte-local.ts). Fica ligado até ela desligar em
 * Configurações › Suporte ou fechar o app: não há prazo. Puro: textos, o link e o estado.
 */

/**
 * O registro do acesso na conta vale 30 min e o app o renova a cada 10 enquanto o suporte está ligado. Assim não há
 * prazo para a pessoa, e o registro de um app que morreu sem avisar some sozinho (a conta aceita no máximo 2 h).
 */
export const SUPORTE_REGISTRO_MS = 30 * 60_000;
export const SUPORTE_RENOVA_MS = 10 * 60_000;
/** Renovação que falha: tenta de novo a cada minuto; depois de 30 seguidas (o registro já venceu) o suporte desliga e diz por quê. */
export const SUPORTE_TENTA_MS = 60_000;
export const SUPORTE_FALHAS_MAX = 30;
/**
 * Depois de uma tentativa de renovar o registro na conta. Conta tentativas, não tempo: o computador que dormiu não
 * acorda desligando o suporte na primeira falha (a rede ainda está voltando).
 */
export function aposRenovar(ok: boolean, falhasSeguidas: number): "seguir" | "tentar-logo" | "desligar" {
  if (ok) return "seguir";
  return falhasSeguidas >= SUPORTE_FALHAS_MAX ? "desligar" : "tentar-logo";
}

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

/** Onde a pessoa vê o estado e desliga. */
export const ONDE_DESLIGAR_SUPORTE = "Configurações › Suporte";

export const TITULO_PERMITIR_SUPORTE = "Deixar o suporte entrar neste app?";
export const AVISO_PERMITIR_SUPORTE = [
  "Com o suporte ligado, quem dá suporte ao seu app consegue:",
  "• ver a tela deste computador e a janela do app;",
  "• ler o registro (log) e o diagnóstico do app;",
  "• clicar, digitar e abrir páginas dentro do app, como você faria.",
  "",
  `Fica ligado até você desligar em ${ONDE_DESLIGAR_SUPORTE}, ou até fechar o app.`,
].join("\n");

export type FaseSuporte = "desligado" | "ligando" | "ligado" | "erro";
export interface SuporteRemotoEstado {
  fase: FaseSuporte;
  /** Desde quando está ligado (ISO); null fora de "ligado". */
  desde: string | null;
  /** A frase inteira do "erro", em palavras da pessoa ("O suporte não ligou: …", "O suporte foi desligado: …"). */
  erro: string | null;
}
export const SUPORTE_DESLIGADO: SuporteRemotoEstado = { fase: "desligado", desde: null, erro: null };

const hora = (iso: string): string => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/** O que Configurações › Suporte mostra: a frase do estado, se é erro, e o botão. */
export function suporteNasConfiguracoes(e: SuporteRemotoEstado): { texto: string; erro: boolean; botao: "Permitir suporte…" | "Desligar" | "Cancelar"; acao: "ligar" | "desligar" } {
  if (e.fase === "ligado") return { texto: `Suporte conectado${e.desde === null ? "" : ` desde as ${hora(e.desde)}`}. Quem dá suporte consegue ver a tela deste computador e mexer neste app. Fica ligado até você desligar aqui ou fechar o app.`, erro: false, botao: "Desligar", acao: "desligar" };
  if (e.fase === "ligando") return { texto: "Ligando o suporte…", erro: false, botao: "Cancelar", acao: "desligar" };
  if (e.fase === "erro") return { texto: e.erro ?? "O suporte não ligou.", erro: true, botao: "Permitir suporte…", acao: "ligar" };
  return { texto: "Deixe quem dá suporte ao seu app entrar neste app para te ajudar: ver a tela deste computador, ler o registro e clicar por você. Você confirma antes, e fica ligado até você desligar aqui ou fechar o app.", erro: false, botao: "Permitir suporte…", acao: "ligar" };
}

/**
 * O aviso que entra na conversa quando o estado muda (o mesmo molde do aviso da troca de acesso do Este computador):
 * ligou, não ligou, desligou (por ela, ou porque a conta parou de aceitar o registro). null = nada a dizer (ligando, ou
 * não mudou de fato).
 */
export function avisoDoSuporte(antes: FaseSuporte, e: SuporteRemotoEstado): { texto: string; tom: "info" | "warn" } | null {
  if (e.fase === antes) return null;
  if (e.fase === "ligado") return { texto: `Suporte ligado. Para desligar: ${ONDE_DESLIGAR_SUPORTE}, ou feche o app.`, tom: "info" };
  if (e.fase === "erro") return { texto: e.erro ?? "O suporte não ligou.", tom: "warn" };
  if (e.fase === "desligado" && antes === "ligado") return { texto: "Suporte desligado.", tom: "info" };
  return null;
}
