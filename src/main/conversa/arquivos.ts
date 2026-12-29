/**
 * O que uma resposta mexeu nos arquivos: pergunta ao backend depois do turno, guarda na mensagem e desfaz quando a pessoa
 * pede. Vale também para a resposta interrompida; sem mensagem (parada antes da primeira palavra), só enquanto o app está aberto.
 */
import { lerArquivosDoTurno, lerDesfeito, type ArquivosDoTurno, type Desfeito, type Mexeu } from "../../shared/desfazer";
import { backendJson } from "../maquina/backend";
import type { BackendMessage, Conversation } from "./conversation";

const ROTA = "/v1/meu-bot/desfazer";
const soltos = new Map<string, string>(); // turno sem mensagem → conversa
const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const mensagemDo = (conv: Conversation, turno: string): BackendMessage | undefined => conv.backendMessages.find((m) => m.mexeu?.turno === turno);
/** O turno é desta conversa? O que vem da janela não escolhe turno de outra. */
export const turnoDaConversa = (conv: Conversation, turno: unknown): turno is string => typeof turno === "string" && (mensagemDo(conv, turno) !== undefined || soltos.get(turno) === conv.id);

/** Depois do turno: null quando nada mudou, ou a máquina não sabe responder. A foto de depois pode demorar um pouco. */
export async function oQueMexeu(conv: Conversation, turno: string, mensagem: BackendMessage | null): Promise<Mexeu | null> {
  for (let i = 0; i < 8; i++) {
    const v = lerArquivosDoTurno(await backendJson(conv.host, "GET", `${ROTA}?turno=${turno}`));
    if (v === null || v.estado === "nada") return null;
    if (v.estado === "aguarde") { await pausa(1000); continue; }
    const mexeu: Mexeu = { turno, total: v.total, em: Date.now(), ...(v.estado === "junto" ? { junto: true as const } : {}) };
    if (mensagem !== null) mensagem.mexeu = mexeu; else soltos.set(turno, conv.id);
    return mexeu;
  }
  return null;
}

const ou = <T>(v: T | null, bruto: unknown): T => {
  if (v !== null) return v;
  const erro = (bruto as { erro?: unknown } | null)?.erro;
  throw new Error(typeof erro === "string" && erro !== "" ? `${erro.charAt(0).toUpperCase()}${erro.slice(1)}.` : "A máquina não respondeu. Tente de novo.");
};
export async function verArquivos(conv: Conversation, turno: string): Promise<ArquivosDoTurno> { const r = await backendJson(conv.host, "GET", `${ROTA}?turno=${turno}`); return ou(lerArquivosDoTurno(r), r); }
export async function diferencaDoArquivo(conv: Conversation, turno: string, caminho: string): Promise<{ texto: string; cortado: boolean }> {
  const r = await backendJson<{ texto?: unknown; cortado?: unknown }>(conv.host, "GET", `${ROTA}?turno=${turno}&arquivo=${encodeURIComponent(caminho)}`);
  return ou(typeof r?.texto === "string" ? { texto: r.texto, cortado: r.cortado === true } : null, r);
}
export async function desfazerArquivos(conv: Conversation, turno: string, refazer: boolean): Promise<Desfeito> {
  const r = await backendJson(conv.host, "POST", ROTA, { turno, refazer }, 60_000), d = ou(lerDesfeito(r), r), m = mensagemDo(conv, turno)?.mexeu;
  if (m !== undefined) { if (d.desfeito) m.desfeito = true; else delete m.desfeito; }
  return d;
}
