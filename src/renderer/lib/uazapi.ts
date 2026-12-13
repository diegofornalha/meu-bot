/**
 * Tutorial 21 · "WhatsApp pela UAZAPI": as regras puras dos passos (o que conta como feito e o texto de cada estado).
 * A tela é whatsapp/uazapi-guia.ts; quem fala com a UAZAPI é a máquina (main: whatsapp-hermes-uazapi-painel.ts).
 */
import type { UazapiEstado, UazapiInfo, UazapiWebhook } from "../../shared/ipc";

/** "https://empresa.uazapi.com/" → "empresa.uazapi.com". */
export const uazapiServidor = (url: string): string => url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");

/** Passo 1: há endereço e token gravados e a UAZAPI reconheceu a instância. */
export const uazapiInstanciaOk = (i: UazapiInfo | null): boolean => i !== null && i.url !== "" && i.temToken && i.instancia !== null;
/** Passo 2: o número está conectado na instância. */
export const uazapiNumeroOk = (i: UazapiInfo | null): boolean => uazapiInstanciaOk(i) && i?.instancia?.estado === "connected";
/** Um webhook que entrega: ligado, com endereço, e sem a UAZAPI dizê-lo falhando ou desativado. */
export const uazapiWebhookBom = (w: UazapiWebhook): boolean => w.ativo && w.endereco !== "" && w.saude !== "failing" && w.saude !== "disabled";
/** Passo 3: as mensagens têm por onde chegar. */
export const uazapiWebhookOk = (i: UazapiInfo | null): boolean => i !== null && (i.webhooks ?? []).some(uazapiWebhookBom);

/** O estado da instância numa frase curta, do jeito que a pessoa lê. */
export function uazapiEstadoTexto(e: UazapiEstado): string {
  if (e === "connected") return "conectado";
  if (e === "connecting") return "esperando a leitura do QR ou do código";
  if (e === "hibernated") return "com a sessão pausada na UAZAPI";
  return "desconectado";
}

/** A linha de um webhook: se entrega e, quando não, por quê. */
export function uazapiWebhookTexto(w: UazapiWebhook): { text: string; ok: boolean } {
  const onde = w.endereco === "" ? "um endereço que o app não reconhece" : w.endereco;
  if (!w.ativo || w.saude === "disabled") return { text: `✗ desligado na UAZAPI (${onde}): as mensagens não chegam ao agente`, ok: false };
  if (w.saude === "failing") return { text: `✗ falhando em ${onde}${w.falhas > 0 ? ` · ${w.falhas} ${w.falhas === 1 ? "falha seguida" : "falhas seguidas"}` : ""}`, ok: false };
  if (w.endereco === "") return { text: `✗ ${onde}`, ok: false };
  // Sem saúde (servidor que não a informa): ligado é tudo o que dá para dizer. "unknown": a UAZAPI não tentou entregar
  // nada desde que reiniciou ou desde que o webhook foi salvo.
  if (w.saude === null) return { text: `✓ ligado em ${w.endereco}`, ok: true };
  if (w.saude === "unknown") return { text: `✓ ligado em ${w.endereco} · sem entrega tentada desde o último reinício da UAZAPI`, ok: true };
  return { text: `✓ entregando em ${w.endereco}`, ok: true };
}

/**
 * A segunda linha de um webhook: eventos, última entrega e o erro. A UAZAPI guarda o último erro para sempre: com
 * zero falhas seguidas ele é antigo, e a linha diz isso em vez de parecer um defeito de agora.
 */
export function uazapiWebhookDetalhe(w: UazapiWebhook): string {
  const erro = w.ultimoErro === null ? null : w.falhas > 0 ? `último erro: ${w.ultimoErro}` : `erro antigo, já sem falhas seguidas: ${w.ultimoErro}`;
  return [w.eventos.length > 0 ? `eventos: ${w.eventos.join(", ")}` : null, w.ultimaEntrega !== null ? `última entrega: ${w.ultimaEntrega}` : null, erro].filter((x): x is string => x !== null).join(" · ");
}

/** O que mudou nos campos do passo 1 dá para salvar? (endereço preenchido; token novo, ou um já guardado.) */
export function uazapiPodeSalvar(i: UazapiInfo | null, url: string, token: string): boolean {
  const u = url.trim().replace(/\/+$/, "");
  const t = token.trim();
  if (u === "" || (t === "" && i?.temToken !== true)) return false;
  // Nada mudou e a instância já responde: não há o que gravar. Com erro na leitura, "Salvar e testar" confere de novo.
  return !(i !== null && u === i.url && t === "" && i.instancia !== null);
}
